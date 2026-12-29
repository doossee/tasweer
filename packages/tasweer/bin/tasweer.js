#!/usr/bin/env node
// tasweer [folder]        open a project in the editor
// tasweer init [folder]   only look at the project and write tasweer.json
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { findApps, otherIn } from '../src/apps.js'
import { CONFIG, detect, writeConfig } from '../src/config.js'
import tasweer from '../src/plugin.js'
import { adoptProject } from '../src/legacy.js'
import { Project } from '../src/project.js'
import { editorOf } from '../src/registry.js'
import { demoOf, startDemo } from '../src/self.js'

const args = process.argv.slice(2)
const onlyInit = args[0] === 'init'
const folder = args.filter((a) => !a.startsWith('-'))[onlyInit ? 1 : 0] ?? '.'
class Stop extends Error {}
process.on('uncaughtException', (error) => {
  if (error instanceof Stop) return
  console.error(error)
  process.exit(1)
})
// Whoever started this server is gone: nobody could stop it any more.
if (process.send) process.on('disconnect', () => process.exit())
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit())

const fail = (text, code = null) => {
  console.error(`\n  Tasweer: ${text}\n`)
  // Started from the home screen of another project: the answer goes there.
  if (process.send) process.send({ error: text, code }, () => process.exit(1))
  else process.exit(1)
  throw new Stop()
}

/** The project's own copy of a package. */
async function own(root, name) {
  const require = createRequire(path.join(root, 'package.json'))
  try {
    const { version } = JSON.parse(fs.readFileSync(findPackage(require, name), 'utf8'))
    return { version, load: () => import(pathToFileURL(entry(findPackage(require, name)))) }
  } catch {
    return null
  }
}
/** Not every package lets others read its package.json by name, so look in the folders Node would. */
function findPackage(require, name) {
  return require.resolve.paths(name).map((dir) => path.join(dir, name, 'package.json')).find((f) => fs.existsSync(f))
}
function entry(file) {
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'))
  const pick = (e) => (typeof e === 'string' ? e : e && pick(e.import ?? e.default))
  return path.join(path.dirname(file), pick(pkg.exports?.['.'] ?? pkg.exports) ?? pkg.module ?? pkg.main)
}

// npm runs scripts from the folder of package.json; INIT_CWD is where the person stands.
const asked = path.resolve(process.env.INIT_CWD || process.cwd(), folder.replace(/^~(?=\/|$)/, process.env.HOME ?? '~'))
if (!fs.existsSync(asked)) fail(`папки ${asked} нет.`)
const apps = findApps(asked)
if (!apps.length) fail(`в ${asked} ${otherIn(asked) ?? 'не найден проект на Vite. Другие сборщики пока не поддерживаются.'}`)
if (apps.length > 1) fail(`в ${asked} несколько проектов, укажите один:\n${apps.map((a) => `    ${a}`).join('\n')}`)
const [root] = apps
const open = onlyInit ? null : await editorOf(root)
if (open) fail(`проект уже открыт: ${open}\n  Откройте этот адрес или закройте Tasweer там, где он запущен, и повторите.`)

const [vite, react, vue, tailwind] = await Promise.all(['vite', 'react', 'vue', 'tailwindcss'].map((name) => own(root, name)))
if (!vite) fail(`в ${root} не установлены зависимости. Установите их и запустите снова.`, 'install')
if (!react && !vue) fail('поддерживаются проекты на React и на Vue 3.')
if (!react && Number(vue.version.split('.')[0]) < 3) fail(`нужен Vue 3, а в проекте ${vue.version}.`)
if (Number(vite.version.split('.')[0]) < 5) fail(`нужен Vite 5 или новее, а в проекте ${vite.version}.`)

adoptProject(root)
if (!fs.existsSync(path.join(root, CONFIG))) {
  const found = detect(root)
  const project = new Project({ root, options: found, resolve: async () => null })
  await project.loadPalette()
  const css = project.cssFile()
  if (css) found.css = project.rel(css)
  writeConfig(root, found)
  const colors = Object.keys(project.colors()).length
  console.log(`
  Проект:      ${path.basename(root)} (${react ? `React ${react.version}` : `Vue ${vue.version}`}, Vite ${vite.version}${tailwind ? `, Tailwind ${tailwind.version}` : ''})
  Компоненты:  ${found.ui ?? 'папка дизайн-системы не найдена, укажите её в поле "ui"'}
  Стили:       ${found.css ?? 'файл с Tailwind не найден, укажите его в поле "css"'}
  Цвета:       ${colors || 'токены не найдены'}
  Настройки записаны в ${path.join(root, CONFIG)}`)
  if (!tailwind) console.log('  Tailwind не найден: текст, варианты и порядок менять можно, вид – нет.')
}

if (!onlyInit) {
  // Configs often count on being started from the project's own folder.
  process.chdir(root)
  const { createServer } = await vite.load()
  const { TASWEER_BASE: base, TASWEER_PORT: port } = process.env
  delete process.env.TASWEER_BASE
  delete process.env.TASWEER_PORT
  const demo = demoOf(root)
  if (demo) await startDemo(demo).catch((error) => fail(`не запустился демо-сайт, который показывает редактор. ${error.message}`))
  // The site often runs already on the port that its config insists on. The next free one does as well.
  const server = await createServer({ root, ...(base && { base }), plugins: [tasweer({}, true)], server: { ...(port && { port: Number(port) }), strictPort: Boolean(port), open: process.env.CI || process.send ? false : '/__tasweer/' } })
  await server.listen()
  server.printUrls()
  process.send?.({ url: server.resolvedUrls.local[0] })
}
