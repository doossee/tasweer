// Сайт на Angular с редактором перед ним. Вместо самого Angular здесь то, что от него видно с этой стороны.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { openAngular } from '../src/angular.js'
import { fileOf, saidIn, sharesOf, siteIn } from '../src/angular/workspace.js'
import { plainly } from '../src/angular/wrong.js'
import { BARE } from '../src/apart.js'
import { otherIn } from '../src/apps.js'
import { addedAt, changedAt, Copies, revOf } from '../src/copies.js'
import { platformOf } from '../src/platforms/index.js'
import { Project } from '../src/project.js'
import { standIn, temp } from './site.js'

const COMPILER = path.dirname(createRequire(import.meta.url).resolve('@angular/compiler/package.json'))
/** So much of Angular as the editor sees: a page that says what each file of the site has come to, put together anew when somebody tells of a change. */
const ANGULAR = {
  'node_modules/@angular/core/package.json': '{ "name": "@angular/core", "version": "22.3.4" }',
  'node_modules/@angular/common/package.json': '{ "name": "@angular/common", "version": "22.3.4" }',
  'node_modules/@angular/platform-browser/package.json': '{ "name": "@angular/platform-browser", "version": "22.3.4" }',
  'node_modules/@angular-devkit/core/package.json': '{ "name": "@angular-devkit/core", "version": "22.3.2" }',
  'node_modules/@angular-devkit/core/index.js': `
exports.json = { schema: { CoreSchemaRegistry: class { addPostTransform() {} }, transforms: {} } }
exports.logging = { Logger: class { subscribe(hear) { this.error = (message) => hear({ level: 'error', message }) } } }
exports.workspaces = { WorkspaceFormat: {}, createWorkspaceHost() {}, readWorkspace: async (file) => ({ workspace: { ...JSON.parse(require('node:fs').readFileSync(file)), extensions: {} } }) }`,
  'node_modules/@angular-devkit/core/node/index.js': 'exports.NodeJsSyncHost = class {}',
  'node_modules/@angular-devkit/architect/package.json': '{ "name": "@angular-devkit/architect", "version": "0.2203.2" }',
  'node_modules/@angular-devkit/architect/node/index.js': 'exports.WorkspaceNodeModulesArchitectHost = class { constructor(workspace, root) { Object.assign(this, { workspace, root }) } }',
  'node_modules/@angular-devkit/architect/index.js': `
exports.Architect = class {
  constructor(host) { this.host = host }
  async scheduleTarget(target, options, { logger }) {
    const { serve } = require('@angular/build')
    return { output: { subscribe: ({ next }) => serve({ ...this.host, target, options, logger }, next) } }
  }
}`,
  'node_modules/@angular/build/package.json': '{ "name": "@angular/build", "version": "22.3.2" }',
  'node_modules/@angular/build/watcher.js': `
exports.ChangedFiles = class {
  added = new Set()
  modified = new Set()
  removed = new Set()
  get all() { return [...this.added, ...this.modified, ...this.removed] }
}
exports.createWatcher = (dir) => {
  let [wake, changed] = [() => {}, new exports.ChangedFiles()]
  require('node:fs').watch(dir, { recursive: true }, (_, name) => (changed.modified.add(require('node:path').join(dir, name)), wake())).on('error', () => {})
  return {
    async next() {
      if (!changed.all.length) await new Promise((done) => (wake = done))
      const value = changed
      changed = new exports.ChangedFiles()
      return { done: false, value }
    },
  }
}`,
  // A program of its own, that knows nothing of what Node is told about the disk. It finds nothing at all from a folder that is not there.
  'node_modules/esbuild/package.json': '{ "name": "esbuild", "version": "0.28.1" }',
  'node_modules/esbuild/index.js': `
const fs = require('node:fs'), path = require('node:path')
const isThere = (at, what) => fs.lstatSync(at, { throwIfNoEntry: false })?.[what]() ?? false
exports.build = async () => {}
exports.context = async ({ plugins }) => {
  const known = []
  const find = (source, dir) => {
    if (!isThere(dir, 'isDirectory')) return null
    if (source.startsWith('.')) return [source, source + '.ts'].map((one) => path.resolve(dir, one)).find((at) => isThere(at, 'isFile')) ?? null
    const [name] = source.match(/^(@[^/]+\\/)?[^/]+/)
    for (let at = dir; at !== path.dirname(at); at = path.dirname(at)) if (isThere(path.join(at, 'node_modules', name), 'isDirectory')) return path.join(at, 'node_modules', source)
    return null
  }
  const build = {
    initialOptions: {},
    onLoad() {},
    onResolve: ({ filter }, call) => known.push([filter, call]),
    async resolve(source, asked) {
      for (const [filter, call] of known) {
        const said = filter.test(source) && (await call({ path: source, namespace: 'file', ...asked }))
        if (said) return { errors: [], warnings: [], ...said }
      }
      const found = find(source, asked.resolveDir)
      return found ? { path: found, errors: [], warnings: [] } : { errors: [{ text: 'Could not resolve ' + source }], warnings: [] }
    },
  }
  for (const { setup } of plugins) await setup(build)
  return build
}`,
  'node_modules/@angular/build/index.js': `
const fs = require('node:fs'), http = require('node:http'), path = require('node:path')
const esbuild = require('esbuild')
const { createWatcher } = require('./watcher')
/** What the site is made of, from its first file on. Its code is found by the bundler, and what belongs to a component by Angular itself. */
async function madeOf(main, bundler) {
  const all = new Map()
  const follow = async (file) => {
    if (all.has(file)) return
    const code = fs.readFileSync(file, 'utf8')
    all.set(file, code)
    for (const { 1: word, 2: way, index } of code.matchAll(/(\\bfrom|\\bimport\\(?|\\w+Url:)\\s*['"]([^'"]+)['"]/g)) {
      const resolveDir = path.dirname(file)
      const own = path.resolve(resolveDir, way)
      const { path: found } = !word.endsWith('Url:') ? await bundler.resolve(way, { importer: file, resolveDir, kind: 'import-statement' }) : { path: fs.statSync(own, { throwIfNoEntry: false }) && own }
      if (!found) throw Object.assign(new Error('TS2307: Cannot find module \\'' + way + '\\''), { file, line: code.slice(0, index).split('\\n').length })
      if (!found.includes('node_modules')) await follow(found)
    }
  }
  await follow(main)
  return all
}
exports.serve = async ({ root, workspace, target, options, logger }, tell) => {
  const { build } = workspace.projects[target.project].architect
  let all = null
  const make = async () => {
    try {
      all = await madeOf(path.join(root, build.options.browser), bundler)
      for (const sheet of build.options.styles ?? []) all.set(path.join(root, sheet), await fs.promises.readFile(path.join(root, sheet), 'utf8'))
    } catch ({ message, file, line }) {
      logger.error('Application bundle generation failed.\\n\\n\\u2718 [ERROR] ' + message + ' [plugin angular-compiler]\\n\\n    ' + path.relative(root, file) + ':' + line + ':7:\\n      ' + line + ' \\u2502 import\\n')
      return tell({ success: false })
    }
    if (!server.listening) await new Promise((done) => server.listen(options.port, options.host, done))
    tell({ success: true, baseUrl: 'http://localhost:' + server.address().port + (options.servePath ?? '') + '/' })
  }
  const server = http.createServer(async (req, res) => {
    const at = req.url.slice((options.servePath ?? '').length)
    if (at === '/end') return process.exit(1)
    if (at === '/how') return res.end(JSON.stringify({ pid: process.pid, options, configuration: target.configuration ?? null, cache: workspace.extensions.cli.cache }))
    if (at !== '/' && at !== '/index.html') return res.writeHead(404).end()
    res.setHeader('content-type', 'text/html')
    const page = await fs.promises.readFile(path.join(root, build.options.index ?? 'src/index.html'), 'utf8')
    res.end(page.replace('</body>', () => [...all].map(([file, code]) => '<!-- ' + path.relative(root, file) + '\\n' + code + '-->').join('\\n') + '</body>'))
  })
  const watcher = createWatcher(path.join(root, 'src'))
  const bundler = await esbuild.context({ plugins: [] })
  await make()
  for (;;) {
    const { done } = await watcher.next()
    if (done) return
    await make()
  }
}`,
}
const HOME = `<main>
  <h1>Чай</h1>
  <app-card title="Улун">С гор</app-card>
  <img src="images/tea.svg" alt="Чай">
</main>
`
const architect = { build: { builder: '@angular/build:application', options: { browser: 'src/main.ts', styles: ['src/styles.css'], assets: [{ glob: '**/*', input: 'public' }] } }, serve: { builder: '@angular/build:dev-server' } }
const SITE = {
  ...ANGULAR,
  'package.json': '{ "dependencies": { "@angular/core": "^22.0.0" }, "scripts": { "start": "ng serve" } }',
  'tasweer.json': '{ "ui": "src/app/ui" }',
  'angular.json': JSON.stringify({ projects: { shop: { projectType: 'application', root: '', sourceRoot: 'src', architect } } }),
  'src/index.html': '<!doctype html>\n<html lang="ru">\n  <head>\n    <title>Чай</title>\n    <base href="/">\n  </head>\n  <body>\n    <app-root></app-root>\n  </body>\n</html>\n',
  'src/styles.css': 'body {\n  background: url(/images/tea.svg);\n}\n',
  'src/main.ts': "import { bootstrapApplication } from '@angular/platform-browser';\nimport { Home } from './app/home';\n\nbootstrapApplication(Home);\n",
  'src/app/home.ts': "import { Component } from '@angular/core';\nimport { Card } from './ui/card';\n\n@Component({ selector: 'app-root', imports: [Card], templateUrl: './home.html' })\nexport class Home {}\n",
  'src/app/home.html': HOME,
  'src/app/ui/card.ts': `import { Component, input } from '@angular/core';

@Component({ selector: 'app-card', template: '<h3>{{ title() }}</h3><ng-content />' })
export class Card {
  readonly title = input.required<string>();
}
`,
  'public/images/tea.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><path d="M0 0h4" /></svg>\n',
}

function folder(files) {
  const root = temp('angular')
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  for (const [name, text] of Object.entries(files)) put(name, text)
  fs.mkdirSync(path.join(root, 'node_modules/@angular'), { recursive: true })
  fs.symlinkSync(COMPILER, path.join(root, 'node_modules/@angular/compiler'), 'dir')
  return { root, put, read: (name) => fs.readFileSync(path.join(root, name), 'utf8'), has: (name) => fs.existsSync(path.join(root, name)) }
}
async function until(isSo, what) {
  for (let i = 0; i < 200; i++) {
    if (await isSo()) return
    await new Promise((done) => setTimeout(done, 40))
  }
  throw new Error(`Не дождались: ${what}`)
}
// Clear of 6000 and 6566: no browser goes there, and `fetch` does not either.
let ports = 6100 + (process.pid % 400)
async function open(t, files = {}) {
  const site = folder({ ...SITE, ...files })
  const { url, close } = await openAngular(site.root, { port: ports++, env: process.env })
  t.after(() => (close(), fs.rmSync(site.root, { recursive: true, force: true, maxRetries: 5 })))
  const { origin } = new URL(url)
  const api = async (name, body = {}) => (await fetch(`${url}__tasweer/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })).json()
  const page = async (at = '', headers = {}) => (await fetch(url + at, { headers: { accept: 'text/html', 'sec-fetch-dest': 'iframe', ...headers } })).text()
  /** What stands on the page of the files of the site. */
  const made = async (at) => (await page(at)).split('</app-root>')[1] ?? ''
  return { ...site, url, origin, api, page, made }
}

test('сайт на Angular открывается с редактором, и правки видны на странице до записи в файлы', async (t) => {
  const { root, url, api, page, read } = await open(t)
  const html = await page()
  assert.match(html, /<h1 data-tsv="src\/app\/home\.html:2:3">Чай<\/h1>\n {2}<app-card data-tsv="[^"]+" title="Улун">/)
  // A template that stands in the code has them too, and a page gets the scripts of the editor before any of its own.
  assert.match(html, /template: '<h3 data-tsv="src\/app\/ui\/card\.ts:3:47">/)
  assert.match(html, /<head>\s*<script/)
  assert.match(await page('', { 'sec-fetch-dest': 'document' }), /__tasweer/)
  const { options, cache } = JSON.parse(await page('how'))
  assert.deepEqual([options.port, options.host, options.watch, options.hmr, options.servePath], [0, '127.0.0.1', true, true, undefined])
  assert.equal(path.dirname(cache.path), path.join(root, 'node_modules/.cache/tasweer/angular'), 'рядом может идти обычный ng serve, и общего у них ничего нет')

  const model = await api('model')
  assert.deepEqual([model.platform, Object.values(model.components).map((c) => c.name)], ['angular', ['Home', 'Card']])
  const h1 = Object.values(model.elements).find((e) => e.tag === 'h1')
  await api('edit', { edit: { type: 'text', id: h1.id, index: 0, value: 'Кофе' } })
  await until(async () => /<h1[^>]*>Кофе/.test(await page()), 'слов на странице')
  assert.equal(read('src/app/home.html'), HOME)
  await api('undo')
  await until(async () => /<h1[^>]*>Чай/.test(await page()), 'прежних слов')
  await api('redo')
  await api('apply', { said: {} })
  assert.equal(read('src/app/home.html'), HOME.replace('Чай<', 'Кофе<'))
  // With the last draft written down nothing lies beside the site any more.
  const left = path.join(root, '.tasweer/changed')
  await until(() => fs.readdirSync(left, { recursive: true }).filter((name) => name.endsWith('.json')).every((name) => fs.readFileSync(path.join(left, name), 'utf8') === 'null'), 'файлов без черновиков')
  // Somebody else has saved the file: the page shows that, and the editor knows of it.
  fs.writeFileSync(path.join(root, 'src/app/home.html'), HOME.replace('Чай<', 'Какао<'))
  await until(async () => /<h1[^>]*>Какао/.test(await page()), 'слов из файла')
  assert.ok(url.endsWith('/'))
})

test('новый компонент от Claude есть на странице, пока его файлов ещё нет', async (t) => {
  const claude = standIn(`
    fs.mkdirSync('src/app/price', { recursive: true })
    fs.writeFileSync('src/app/price/price.ts', "import { Component } from '@angular/core';\\nimport { Card } from '../ui/card';\\n\\n@Component({ selector: 'app-price', imports: [Card], templateUrl: './price.html', styleUrl: './price.css' })\\nexport class Price {}\\n")
    fs.writeFileSync('src/app/price/price.html', '<p>100 рублей</p>\\n<app-card title="Чай" />\\n')
    fs.writeFileSync('src/app/price/price.css', 'p { color: green }\\n')
    swap("import { Card } from './ui/card';", "import { Price } from './price/price';\\nimport { Card } from './ui/card';", 'src/app/home.ts')
    swap('[Card]', '[Card, Price]', 'src/app/home.ts')
    swap('</main>', '  <app-price />\\n</main>', 'src/app/home.html')
    say('Добавил цену.')`)
  t.after(claude.end)
  const { api, made, has, read } = await open(t)
  const { elements } = await api('model')
  await api('task-new', { id: Object.values(elements).find((e) => e.tag === 'h1').id, text: 'Добавь цену', label: 'Заголовок' })
  await until(async () => /<p data-tsv="src\/app\/price\/price\.html:[^"]+">100 рублей/.test(await made()), 'нового компонента на странице')
  const files = await made()
  for (const part of [/<app-price data-tsv="[^"]+" \/>/, /p \{ color: green \}/]) assert.match(files, part)
  assert.equal(has('src/app/price'), false)
  const model = await api('model')
  assert.ok(Object.values(model.components).some((c) => c.name === 'Price'))
  await api('undo')
  await until(async () => !/100 рублей/.test(await made()), 'страницы без него')
  await api('redo')
  await api('apply', { said: {} })
  assert.equal(read('src/app/price/price.html'), '<p>100 рублей</p>\n<app-card title="Чай" />\n')
  await until(async () => /100 рублей/.test(await made()), 'записанного компонента')
  await api('undo')
  await until(() => !has('src/app/price'), 'проекта без нового и без пустой папки от него')
})

test('сайт, который не собирается, говорит почему и открывается, когда это исправят', async (t) => {
  const { page, put, api, url } = await open(t, { 'src/app/home.ts': SITE['src/app/home.ts'].replace('./ui/card', './ui/cart') })
  const res = await fetch(url, { headers: { accept: 'text/html', 'sec-fetch-dest': 'iframe' } })
  assert.equal(res.status, 503)
  const html = await res.text()
  assert.match(html, /<b>Сайт не собрался<\/b><p>TS2307: Cannot find module '\.\/ui\/cart'\nsrc\/app\/home\.ts:2:7<\/p>/)
  // The editor is there all the same.
  assert.equal((await api('model')).platform, 'angular')
  put('src/app/home.ts', SITE['src/app/home.ts'])
  await until(async () => /<h1[^>]*>Чай/.test(await page()), 'страницы')
})

test('компоненты стоят на пустой странице сайта, и сломанный не мешает остальным', async (t) => {
  const { page, made, put } = await open(t, { 'src/app/ui/old.ts': "import { Component } from '@angular/core';\nimport { gone } from './nowhere';\n\n@Component({ selector: 'app-old', template: '<b>x</b>' })\nexport class Old { x = gone }\n" })
  assert.doesNotMatch(await made(), /tasweer-parts/)
  assert.ok((await page('__tasweer/stage')).includes('window.tasweerStaged = "inside"'))
  const inside = await made('__tasweer/stage')
  assert.match(inside, /src\/main\.ts[^]*import '\.\/tasweer-stage'/)
  assert.match(inside, /"src\/app\/ui\/card\.ts#Card": \{ type: m\d+\["Card"\], tag: "app-card"/)
  assert.doesNotMatch(inside, /ui\/old/)
  assert.ok((await page('__tasweer/stage?plain')).includes('window.tasweerStaged = "plain"'))
  // A component that has been saved is there right away.
  put('src/app/ui/old.ts', "import { Component } from '@angular/core';\n\n@Component({ selector: 'app-old', template: '<b>x</b>' })\nexport class Old {}\n")
  await until(async () => /ui\/old\.ts#Old/.test(await made('__tasweer/stage')), 'исправленного компонента')
})

test('Angular запускается снова, когда закончился сам и когда сменились настройки', async (t) => {
  const { page, read, put } = await open(t)
  const pid = async () => JSON.parse(await page('how')).pid
  const first = await pid()
  await page('end').catch(() => {})
  await until(async () => (await page()).includes('Чай<'), 'страницы')
  const second = await pid()
  assert.notEqual(second, first)
  put('tsconfig.json', '{ "compilerOptions": { "strict": true } }')
  await until(async () => (await pid().catch(() => second)) !== second, 'другого Angular')
  assert.match(await page(), /<h1[^>]*>Чай/)
  // What is wrong with the settings stands on the page, and not only in the log.
  const was = read('angular.json')
  put('angular.json', was.slice(0, -5))
  await until(async () => /<b>Сайт не запустился<\/b><p>файл angular\.json не прочитать: /.test(await page()), 'слов о настройках')
  put('angular.json', was)
  await until(async () => /<h1[^>]*>Чай/.test(await page()), 'страницы с исправленными настройками')
})

test('настройки меняются, пока редактор открыт: он знает и о новых папках, и о новых адресах', async (t) => {
  const { root, url, api, page, put, read } = await open(t)
  const how = async () => JSON.parse(await page('how'))
  const first = await how()
  assert.deepEqual(first.options.allowedHosts, ['localhost'])
  const all = JSON.parse(read('angular.json'))
  const { build, serve } = all.projects.shop.architect
  build.options.assets = [{ glob: '**/*', input: 'static' }]
  serve.options = { allowedHosts: ['tea.local'], proxyConfig: 'src/api/addresses.json' }
  put('src/api/addresses.json', '{}')
  put('static/images/tea.svg', SITE['public/images/tea.svg'])
  put('angular.json', JSON.stringify(all))
  await until(async () => (await how().catch(() => first)).pid !== first.pid, 'другого Angular')
  const second = await how()
  assert.deepEqual(second.options.allowedHosts, ['tea.local', 'localhost'])
  await until(async () => (await api('model').catch(() => ({}))).elements, 'редактора')
  // Tailwind reads its settings only once, and their name begins with a dot.
  put('.postcssrc.json', '{ "plugins": {} }')
  await until(async () => (await how().catch(() => second)).pid !== second.pid, 'Angular с новыми настройками стилей')
  await until(async () => (await api('model').catch(() => ({}))).elements, 'редактора')
  // Where those of Tailwind 3 are it finds out only then too, and what is in them Tailwind sees by itself.
  const third = await how()
  put('tailwind.config.js', 'module.exports = {}')
  await until(async () => (await how().catch(() => third)).pid !== third.pid, 'Angular с настройками Tailwind')
  await until(async () => (await api('model').catch(() => ({}))).elements, 'редактора')
  const fourth = await how()
  put('tailwind.config.js', 'module.exports = { content: [] }')
  await new Promise((done) => setTimeout(done, 800))
  assert.equal((await how()).pid, fourth.pid)
  // The addresses that the site hands on to a server may be written in any file.
  put('src/api/addresses.json', '{ "/api": { "target": "http://localhost:3000" } }')
  await until(async () => (await how().catch(() => fourth)).pid !== fourth.pid, 'Angular с адресами сервера')
  await until(async () => (await api('model').catch(() => ({}))).elements, 'редактора')
  const { id } = Object.values((await api('model')).elements).find((e) => e.tag === 'img')
  const { kept } = await api('picture-keep', { data: PNG.toString('base64') })
  const { edits } = await api('edit', { edit: { type: 'picture', src: '/images/tea.svg', ids: [id], name: 'Кофе.png', kept, width: 8, height: 4 } })
  assert.equal(edits[0].picture.file, 'static/images/kofe.png', 'новый файл ложится туда, откуда сайт отдаёт их теперь')
  assert.ok(url.endsWith('/') && fs.existsSync(root))
})

/** The same Angular with something else in it. */
const otherwise = (...changes) => {
  const name = 'node_modules/@angular/build/index.js'
  const change = (code, [from, to]) => {
    assert.ok(code.includes(from), from)
    return code.replace(from, () => to)
  }
  return { [name]: changes.reduce(change, ANGULAR[name]) }
}

test('настройки сохранили, пока сайт ещё запускается: он запускается с ними', async (t) => {
  const LATE = `  await make()
  for`
  // The first one takes its time, and tells that it is there.
  const site = folder({ ...SITE, ...otherwise([LATE, `  if (!fs.existsSync('first')) fs.writeFileSync('first', ''), await new Promise((done) => setTimeout(done, 5000))\n${LATE}`]) })
  t.after(() => fs.rmSync(site.root, { recursive: true, force: true, maxRetries: 5 }))
  const coming = openAngular(site.root, { port: ports++, env: process.env })
  await until(() => site.has('first'), 'первого Angular')
  site.put('tsconfig.json', '{ "compilerOptions": { "strict": true } }')
  const { url, close } = await coming
  t.after(close)
  const html = await (await fetch(url, { headers: { accept: 'text/html', 'sec-fetch-dest': 'iframe' } })).text()
  assert.match(html, /<h1[^>]*>Чай/)
})

const START = '  let all = null'
test('Angular, который закончился, пока сайт не собирался, запускается снова', async (t) => {
  const { page, put, read } = await open(t, { 'src/app/home.ts': SITE['src/app/home.ts'].replace('./ui/card', './ui/cart'), ...otherwise([START, `  fs.writeFileSync(path.join(root, 'pid'), String(process.pid))\n${START}`]) })
  assert.match(await page(), /Сайт не собрался/)
  const first = read('pid')
  process.kill(Number(first))
  put('src/app/home.ts', SITE['src/app/home.ts'])
  await until(async () => /<h1[^>]*>Чай/.test(await page()), 'страницы')
  assert.notEqual(read('pid'), first)
})

test('Angular не забывает того, чего не нашёл, и начинает сначала, когда правку отменили', async (t) => {
  const claude = standIn(`
    fs.writeFileSync('src/app/note.ts', "import { Component } from '@angular/core';\\n\\n@Component({ selector: 'app-note', template: '<i>заметка</i>' })\\nexport class Note {}\\n")
    swap("import { Card }", "import { Note } from './note';\\nimport { Card }", 'src/app/home.ts')
    swap('[Card]', '[Card, Note]', 'src/app/home.ts')
    swap('</main>', '  <app-note />\\n</main>', 'src/app/home.html')
    say('Добавил заметку.')`)
  t.after(claude.end)
  const SHEETS = '      for (const sheet of build.options.styles'
  // This one asks again for all that it has ever put together.
  const { api, page, made } = await open(t, otherwise(
    [START, `  const ever = new Set()\n${START}`],
    [SHEETS, `      for (const file of all.keys()) ever.add(file)
      for (const file of ever) if (!fs.existsSync(file)) throw Object.assign(new Error('Could not resolve "' + file.replace(/\\.ts$/, '') + '"'), { file: path.join(root, 'src/main.ts'), line: 1 })
${SHEETS}`],
  ))
  const pid = async () => JSON.parse(await page('how')).pid
  const first = await pid()
  const { elements } = await api('model')
  await api('task-new', { id: Object.values(elements).find((e) => e.tag === 'h1').id, text: 'Добавь заметку', label: 'Заголовок' })
  await until(async () => /<i[^>]*>заметка/.test(await made()), 'заметки')
  assert.equal(await pid(), first)
  await api('undo')
  await until(async () => (await pid().catch(() => first)) !== first, 'другого Angular')
  await until(async () => /<h1[^>]*>Чай/.test(await page()), 'страницы')
  assert.doesNotMatch(await made(), /заметка/)
  // That was once: this one goes on.
  const second = await pid()
  await new Promise((done) => setTimeout(done, 600))
  assert.equal(await pid(), second)
})

test('Angular, который не слышит о черновиках, не притворяется, что всё в порядке', async (t) => {
  const site = folder({ ...SITE, 'node_modules/@angular/build/index.js': ANGULAR['node_modules/@angular/build/index.js'].replace('./watcher', './changes'), 'node_modules/@angular/build/changes.js': ANGULAR['node_modules/@angular/build/watcher.js'] })
  t.after(() => fs.rmSync(site.root, { recursive: true, force: true, maxRetries: 5 }))
  await assert.rejects(openAngular(site.root, { port: ports++, env: process.env }), /Эта версия Angular ждёт изменений иначе/)
})

test('сайт, который стоит в папке, получает верные адреса страниц и картинок', async (t) => {
  const shop = JSON.parse(SITE['angular.json'])
  shop.projects.shop.architect = { ...architect, serve: { builder: '@angular/build:dev-server', options: { servePath: '/shop' } } }
  const { url, page, api, made } = await open(t, { 'angular.json': JSON.stringify(shop) })
  assert.equal(new URL(url).pathname, '/shop/')
  assert.equal(JSON.parse(await page('how')).options.servePath, '/shop')
  assert.match(await made(), /<h1[^>]*>Чай/)
  const { elements } = await api('model')
  // Addresses count from the place of the site, and so the page needs to know nothing of it.
  const { id } = Object.values(elements).find((e) => e.tag === 'img')
  const { kept } = await api('picture-keep', { data: PNG.toString('base64') })
  const { edits } = await api('edit', { edit: { type: 'picture', src: '/shop/images/tea.svg', ids: [id], name: 'Кофе.png', kept, width: 8, height: 4 } })
  assert.deepEqual([edits[0].code, edits[0].picture.file], ['"images/kofe.png"', 'public/images/kofe.png'])
})

/** Only the first bytes tell what a picture is. */
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 0, 255, 254])
test('картинка меняется в шаблоне и в стилях, а её файл виден до записи', async (t) => {
  const { url, api, made, has, read } = await open(t)
  const { elements } = await api('model')
  const { id } = Object.values(elements).find((e) => e.tag === 'img')
  const { kept } = await api('picture-keep', { data: PNG.toString('base64') })
  assert.deepEqual((await api('image', { ids: [id], src: '/images/tea.svg' })).places, [{ file: 'src/app/home.html', line: 4, name: 'src', about: null }])
  await api('edit', { edit: { type: 'picture', src: '/images/tea.svg', ids: [id], name: 'Кофе.png', kept, width: 8, height: 4 } })
  await until(async () => (await made()).includes('src="images/kofe.png"'), 'новой картинки')
  assert.equal(has('public/images/kofe.png'), false)
  // The address says where Angular itself will find it, but nobody has saved it yet.
  assert.deepEqual(Buffer.from(await (await fetch(`${url}images/kofe.png`)).arrayBuffer()), PNG)
  // One that a style sheet shows is known by the place where it stands there.
  const { places } = await api('image', { ids: [], src: '/images/tea.svg', sheet: true })
  assert.deepEqual(places.map(({ file, line }) => [file, line]), [['src/styles.css', 2]])
  await api('edit', { edit: { type: 'picture', src: '/images/tea.svg', sheet: true, ids: [], name: 'Фон.png', kept, width: 8, height: 4 } })
  // It is the very same picture, and the site needs it only once.
  await until(async () => (await made()).includes('url(/images/kofe.png)'), 'новой картинки в стилях')
  await api('apply', { said: {} })
  assert.match(read('src/app/home.html'), /<img src="images\/kofe\.png" alt="Чай">/)
  assert.ok(has('public/images/kofe.png'))
})

test('у картинки в классе, в данных и в стилях компонента есть своё место в коде', async (t) => {
  const hero = `import { Component } from '@angular/core';

@Component({
  selector: 'app-hero',
  template: '<div class="bg-[url(/images/tea.svg)]"></div><p [style.background-image]="picture">Чай</p><img [src]="logo" alt="Лавка">',
  styles: '.sky { background: url("/images/sky.svg") } .tea { background: url(/images/tea.svg) }',
})
export class Hero {
  protected readonly logo = 'images/logo.svg';
  protected readonly picture = 'url(images/tea.svg)';
}
`
  const svg = SITE['public/images/tea.svg']
  const { api, read } = await open(t, { 'src/app/ui/hero.ts': hero, 'public/images/sky.svg': svg.replace('M0', 'M1'), 'public/images/logo.svg': svg.replace('M0', 'M2') })
  const { elements } = await api('model')
  const id = (tag) => Object.values(elements).find((e) => e.file === 'src/app/ui/hero.ts' && e.tag === tag).id
  const at = async (src, ids, more) => (await api('image', { src, ids, ...more })).places.map(({ file, line }) => `${file}:${line}`)
  // A style sheet inside of the component counts before that of the whole site, which shows the same picture.
  assert.deepEqual(await at('/images/tea.svg', [id('p')], { sheet: true }), ['src/app/ui/hero.ts:6'])
  assert.deepEqual(await at('/images/logo.svg', [id('img')]), ['src/app/ui/hero.ts:9'])
  const { kept } = await api('picture-keep', { data: PNG.toString('base64') })
  const change = (src, ids, more) => api('edit', { edit: { type: 'picture', src, ids, name: 'Кофе.png', kept, width: 8, height: 4, ...more } })
  await change('/images/sky.svg', [id('div')], { sheet: true })
  await change('/images/tea.svg', [id('div')])
  await change('/images/logo.svg', [id('img')])
  await api('apply', { said: {} })
  const others = [['bg-[url(/images/tea.svg)]', 'bg-[url(/images/kofe.png)]'], ['"/images/sky.svg"', '"/images/kofe.png"'], ["'images/logo.svg'", "'images/kofe.png'"]]
  assert.equal(read('src/app/ui/hero.ts'), others.reduce((code, [from, to]) => code.replace(from, to), hero))
})

/** What `made` gives out to somebody who asks for an address. */
const asked = (handle, url, headers = {}) =>
  new Promise((done, fail) => {
    const server = http.createServer((req, res) => handle(req, res, (error) => res.writeHead(error ? 500 : 404).end(String(error?.message ?? 'дальше'))))
    server.listen(0, '127.0.0.1', async () => {
      const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { headers: { accept: 'text/html', ...headers } }).catch(fail)
      const body = await res?.text()
      server.close()
      server.closeAllConnections()
      done({ status: res.status, body, headers: res.headers })
    })
  })

test('страница, которую сервер Angular сделать не смог, собирается в браузере и говорит, что случилось', async (t) => {
  const { error } = console
  t.after(() => (console.error = error))
  console.error = () => {}
  const { leaving } = await import('../src/angular/making.js')
  const files = new Map([['/index.html', {}]])
  const anew = []
  /** What Angular says of a page. Its mistakes are told in the log, and what it has all the same comes in pieces. */
  const own = async (req, res, next) => {
    if (req.url === '/lost') return next()
    if (req.url === '/long' && anew.length < 2) return next(new Error('transport invoke timed out after 60000ms (data: {})'))
    if (req.url === '/refused') return res.writeHead(403).end('нельзя')
    const why = { '/bad': new Error('Нет такого </script> поля'), '/half': new Error('Нет ответа'), '/later': Object.assign(new Error('устарело'), { code: 'ERR_OUTDATED_OPTIMIZED_DEP' }) }[req.url]
    if (why) console.error('ERROR', why)
    if (why && req.url !== '/half') return next()
    Object.assign(res, { statusCode: why ? 500 : 200 }).setHeader('x-own', '1')
    res.flushHeaders()
    for (const piece of ['с сервера: ', req.url]) {
      res.write(piece)
      await new Promise((done) => setTimeout(done, 5))
    }
    res.end()
  }
  for (const isOld of [true, false]) {
    const made = leaving({
      createAngularAssetsMiddleware: (server, assets, all) => all,
      createAngularIndexHtmlMiddleware: (server, all, again, transform) => async (req, res) => (again(), res.setHeader('x-page', '1'), res.end(await transform(`<head></head>${req.url}`))),
      createAngularSsrInternalMiddleware: () => own,
      createAngularSsrExternalMiddleware: async () => own,
    })
    const server = { environments: { ssr: { moduleGraph: { invalidateAll: () => anew.push('всё') } } } }
    const make = (name) => made[name](server, ...(isOld ? [] : [() => {}]), async (html) => html.replace('<head>', '<head><!-- Vite -->'))
    const handle = make('createAngularSsrInternalMiddleware')
    // Before the files are known all is left to Angular.
    assert.equal((await asked(handle, '/')).body, 'с сервера: /')
    made.createAngularAssetsMiddleware({}, null, files)
    for (const one of [handle, await make('createAngularSsrExternalMiddleware')]) {
      assert.equal((await asked(one, '/')).body, 'с сервера: /')
      assert.deepEqual([(await asked(one, '/lost')).status, (await asked(one, '/refused')).status], [404, 403])
      assert.equal((await asked(one, '/bad')).body, '<head><!-- Vite --><script>window.tasweerTell?.("Нет такого \\u003c/script> поля")</script></head>/index.html')
      const half = await asked(one, '/half')
      assert.deepEqual([half.status, half.headers.get('x-own'), half.headers.get('x-page')], [200, null, '1'])
      assert.equal(half.body, '<head><!-- Vite --><script>window.tasweerTell?.("Нет ответа")</script></head>/index.html')
      // A package that is only being put together is no mistake of the site.
      assert.equal((await asked(one, '/later')).body, '<head><!-- Vite --></head>/index.html')
      assert.equal((await asked(one, '/', { [BARE]: '1' })).body, '<head><!-- Vite --></head>/index.html')
      assert.equal((await asked(one, '/half', { accept: 'application/json' })).status, 500, 'данные остаются как есть')
      // Vite waits for a minute only, and the packages of a large site may take longer for the first time.
      for (const accept of ['text/html', '*/*']) {
        anew.length = 0
        assert.deepEqual([(await asked(one, '/long', { accept })).body, anew.length], ['с сервера: /long', 2])
      }
    }
  }
})

test('на странице с сервера остаётся вход: и куки, и то, что сервер делает с последними словами', async (t) => {
  const { error } = console
  t.after(() => (console.error = error))
  console.error = () => {}
  // It listens to the log from the moment that it is there.
  const { leaving } = await import('../src/angular/making.js?session')
  const kept = []
  /** The way that packages of Express do it: `on-headers` for the cookie, and the session is kept when the page ends. */
  const own = async (req, res) => {
    const { writeHead, end } = res
    res.writeHead = function (...said) {
      res.writeHead = writeHead
      res.setHeader('set-cookie', 'sid=1; Path=/')
      return res.writeHead(...said)
    }
    res.end = function (...said) {
      kept.push(req.url)
      return end.apply(this, said)
    }
    if (req.url === '/half') console.error('ERROR', new Error('Нет ответа'))
    res.statusCode = req.url === '/half' ? 500 : 200
    if (req.url !== '/once') res.write('с сервера: ')
    await new Promise((done) => setTimeout(done, 5))
    res.end(req.url)
  }
  const made = leaving({ createAngularAssetsMiddleware() {}, createAngularIndexHtmlMiddleware: () => (req, res) => res.end('из браузера'), createAngularSsrExternalMiddleware: async () => own })
  made.createAngularAssetsMiddleware({}, null, new Map([['/index.html', {}]]))
  const handle = await made.createAngularSsrExternalMiddleware({}, () => {}, undefined)
  const [page, once, half] = [await asked(handle, '/'), await asked(handle, '/once'), await asked(handle, '/half')]
  assert.deepEqual([page.body, page.headers.get('set-cookie')], ['с сервера: /', 'sid=1; Path=/'])
  assert.deepEqual([once.body, once.headers.get('set-cookie')], ['/once', 'sid=1; Path=/'])
  assert.deepEqual([half.status, half.body], [200, 'из браузера'])
  await until(() => kept.join() === '/,/once,/half', 'сессии, которую сервер сохраняет в конце')
})

/** Runs some code in a site the way that Angular is run there, and gives back what it says. */
const inside = (root, code, more = {}) => {
  const [hook, script] = [fileURLToPath(new URL('../src/angular/hook.cjs', import.meta.url)), path.join(temp('inside'), 'script.cjs')]
  fs.writeFileSync(script, `const fs = require('node:fs'), path = require('node:path')\nconst at = (name) => path.join(${JSON.stringify(root)}, name)\nconst say = (what) => process.stdout.write(JSON.stringify(what))\n${code}`)
  const settings = { root, homes: [root], configs: ['tsconfig.json'], index: 'src/index.html', assets: ['public'], classFile: path.join(root, 'classes.txt'), touchFile: path.join(root, 'touch.css') }
  try {
    return JSON.parse(execFileSync(process.execPath, ['--require', hook, script], { env: { ...process.env, TASWEER_SITE: JSON.stringify(settings) }, ...more }))
  } finally {
    fs.rmSync(path.dirname(script), { recursive: true })
  }
}

test('файлы и папки, которые есть только в черновиках, видит всё, что собирает сайт', (t) => {
  const { root, put } = folder({ 'src/styles/_hero.scss': 'h1 {}\n', 'src/styles/old.scss': '', 'src/tea.png': 'картинка' })
  t.after(() => fs.rmSync(root, { recursive: true }))
  const copies = new Copies(root, { isExact: true })
  copies.keep(new Map([['src/styles/_buttons.scss', 'b {}\n'], ['src/look/_index.scss', ''], ['src/look/deep/a.scss', ''], ['src/tea.png', 'другая']].map(([name, text]) => [addedAt(name), text])))
  put('.tasweer/added/src/styles/.half.scss.half', '')
  const seen = inside(root, `
    const kinds = (dir) => fs.readdirSync(at(dir), { withFileTypes: true }).map((e) => [e.name, e.isDirectory(), path.relative(at(''), path.join(e.parentPath, e.name))])
    say({ names: fs.readdirSync(at('src/styles')), src: kinds('src'), look: kinds('src/look'), there: ['src/look', 'src/look/_index.scss', 'src/look/none'].map((name) => fs.existsSync(at(name))), dir: fs.statSync(at('src/look')).isDirectory(), picture: fs.readFileSync(at('src/tea.png'), 'utf8') })`)
  assert.deepEqual(seen.names, ['_hero.scss', 'old.scss', '_buttons.scss'])
  assert.deepEqual(seen.src, [['styles', true, 'src/styles'], ['tea.png', false, 'src/tea.png'], ['look', true, 'src/look']])
  assert.deepEqual(seen.look, [['_index.scss', false, 'src/look/_index.scss'], ['deep', true, 'src/look/deep']])
  assert.deepEqual([seen.there, seen.dir, seen.picture], [[true, true, false], true, 'другая'])

  // Nothing stays of a folder that is not needed any more: somebody would find it in the place of `look.ts`.
  const left = () => fs.readdirSync(path.join(root, '.tasweer/added'), { recursive: true }).filter((name) => !name.endsWith('.half')).sort()
  fs.rmSync(path.join(root, '.tasweer/added/src/styles/.half.scss.half'))
  copies.keep(new Map([[addedAt('src/tea.png'), 'другая']]))
  assert.deepEqual(left(), ['src', 'src/tea.png'])
  fs.mkdirSync(path.join(root, '.tasweer/added/src/empty/deep'), { recursive: true })
  new Copies(root, { isExact: true }).keep(new Map())
  assert.deepEqual(left(), [])
})

test('пока сайт собирается, черновик не исчезает у него из-под рук', (t) => {
  const { root } = folder({ 'src/app.ts': 'на диске', 'src/tea.png': 'картинка' })
  t.after(() => fs.rmSync(root, { recursive: true }))
  const copies = new Copies(root, { isExact: true })
  const has = (name) => fs.existsSync(path.join(root, name))
  const wanted = new Map([[addedAt('src/new.ts'), 'новый'], [addedAt('src/tea.png'), 'другая'], [changedAt('src/app.ts'), '{}']])
  assert.deepEqual(copies.keep(wanted), ['src/new.ts', 'src/tea.png', 'src/app.ts'])
  // What the project has itself is there in any case.
  assert.deepEqual(copies.keep(new Map(), { isBusy: true }), ['src/tea.png', 'src/app.ts'])
  assert.deepEqual([has(addedAt('src/new.ts')), copies.leaving.size, copies.dropped.size], [true, 1, 0])
  assert.deepEqual(copies.keep(wanted, { isBusy: true }), ['src/tea.png', 'src/app.ts'])
  assert.equal(copies.leaving.size, 0)
  copies.keep(new Map(), { isBusy: true })
  assert.deepEqual(copies.keep(new Map()), ['src/new.ts'])
  assert.deepEqual([has(addedAt('src/new.ts')), copies.leaving.size, [...copies.dropped]], [false, 0, ['src/new.ts']])
})

test('фоновый код сайта собирается с черновиками, хотя спросить о них тогда некого', (t) => {
  const { root } = folder({
    'src/count.worker.ts': 'disk',
    'src/same.worker.ts': 'same',
    // All that esbuild does here is to tell what it has been given. When it may not be asked, it takes no plugins.
    'node_modules/esbuild/package.json': '{ "name": "esbuild", "version": "0.28.1" }',
    'node_modules/esbuild/index.js': `
const fs = require('node:fs')
exports.context = async (options) => {
  for (const { setup } of options.plugins) await setup({ initialOptions: options, onResolve() {}, onLoad() {}, esbuild: exports })
}
const outOf = (options, inputs, text) => ({ errors: [], warnings: [], metafile: { inputs }, outputFiles: [{ path: 'worker.js', contents: new Uint8Array(Buffer.from(text)), hash: 'x', get text() { return text } }] })
exports.buildSync = (options) => {
  if (options.plugins) throw new Error('Cannot use plugins in synchronous API calls')
  const [file] = options.entryPoints
  // It is a program of its own.
  const at = [file, file + '.ts'].find((one) => fs.lstatSync(one, { throwIfNoEntry: false }))
  if (!at) throw Object.assign(new Error('Build failed'), { errors: [{ text: 'Could not resolve ' + file }], warnings: [] })
  return outOf(options, { [require('node:path').relative(options.absWorkingDir, at)]: {} }, 'сразу')
}
exports.build = async (options) => {
  const [resolves, loads] = [[], []]
  for (const { setup } of options.plugins) await setup({ initialOptions: options, onResolve: (_, call) => resolves.push(call), onLoad: (_, call) => loads.push(call) })
  const [entry] = options.entryPoints
  const { path: file } = (await resolves[0]({ path: entry, kind: 'entry-point', resolveDir: options.absWorkingDir, importer: '', namespace: 'file' })) ?? { path: entry + '.ts' }
  const got = await loads[0]({ path: file, namespace: 'file', with: {} })
  if (!got) throw Object.assign(new Error('Build failed'), { errors: [{ text: 'Could not resolve ' + entry }], warnings: [] })
  return outOf(options, {}, got.loader + ': ' + got.contents)
}`,
  })
  t.after(() => fs.rmSync(root, { recursive: true }))
  const ask = `
    const esbuild = require('node:module').createRequire(at('x.js'))('esbuild')
    const told = {}
    const angular = { name: 'angular-compiler', setup(build) {
      for (const name of ['count.worker', 'same.worker', 'new.worker', 'gone.worker']) {
        try {
          const { outputFiles: [{ text, contents }] } = build.esbuild.buildSync({ absWorkingDir: at(''), entryPoints: [at('src/' + name)], write: false, metafile: true, plugins: undefined })
          told[name] = [text, Buffer.from(contents).toString() === text]
        } catch (error) { told[name] = error.errors?.map(({ text }) => path.basename(text)) ?? String(error) }
      }
    } }
    esbuild.context({ plugins: [angular] }).then(() => say(told))`
  const without = inside(root, ask)
  assert.deepEqual(without, { 'count.worker': ['сразу', true], 'same.worker': ['сразу', true], 'new.worker': ['new.worker'], 'gone.worker': ['gone.worker'] })
  new Copies(root, { isExact: true }).keep(new Map([[addedAt('src/new.worker.ts'), 'draft'], [changedAt('src/count.worker.ts'), JSON.stringify({ rev: revOf('disk'), code: 'with drafts' })]]))
  assert.deepEqual(inside(root, ask), { 'count.worker': ['default: with drafts', true], 'same.worker': ['сразу', true], 'new.worker': ['default: draft', true], 'gone.worker': ['gone.worker'] })
})

test('простые стили приходят к сборщику с черновиками, и на странице видно, из какого они файла', (t) => {
  const note = "import { Component } from '@angular/core';\n\n@Component({ selector: 'app-note', template: 'Чай', styles: '.note { color: red }' })\nexport class Note {}\n"
  const { root } = folder({
    'src/styles.css': 'body { margin: 0 }\n', 'src/look.module.css': '.a { gap: 0 }\n', 'src/theme.scss': '$gap: 4px;\n', 'src/note.ts': note, 'src/shop.html': '<p>Чай</p>\n', 'src/shop.ts': note.replace("template: 'Чай'", "templateUrl: './shop.html'"), 'node_modules/kit/kit.css': '.kit { gap: 0 }\n',
    'node_modules/esbuild/package.json': '{ "name": "esbuild", "version": "0.28.1" }',
    // It asks one plugin after the other, and reads by itself what none of them has given to it.
    'node_modules/esbuild/index.js': `
exports.context = async ({ plugins }) => {
  const loads = []
  for (const { setup } of plugins) await setup({ initialOptions: {}, onResolve() {}, onLoad: ({ filter }, call) => loads.push([filter, call]) })
  return async (file) => {
    for (const [filter, call] of loads) {
      const got = filter.test(file) && (await call({ path: file, namespace: 'file', with: {} }))
      if (got) return got.loader + ': ' + got.contents
    }
    return null
  }
}`,
  })
  t.after(() => fs.rmSync(root, { recursive: true }))
  const ask = `
    require('node:module').createRequire(at('x.js'))('esbuild').context({ plugins: [] }).then(async (load) =>
      say([...(await Promise.all(['src/styles.css', 'src/look.module.css', 'node_modules/kit/kit.css'].map((name) => load(at(name))))), ...['src/theme.scss', 'src/note.ts', 'src/shop.ts'].map((name) => fs.readFileSync(at(name), 'utf8'))]))`
  const sign = (file, called = 'tasweer-sheet') => `\n${called} { --tasweer-file: "${file}"; }\n`
  const [common, own, kit, values, ...classes] = inside(root, ask)
  assert.deepEqual([common, own, kit, values], [`css: body { margin: 0 }\n${sign('src/styles.css')}`, `local-css: .a { gap: 0 }\n${sign('src/look.module.css', '.tasweer-sheet')}`, null, '$gap: 4px;\n'])
  assert.deepEqual(classes.map((code) => code.match(/styles: '(.*)'/)[1]), ['note', 'shop'].map((name) => `.note { color: red } tasweer-sheet { --tasweer-file: "src/${name}.ts"; }`))
  new Copies(root, { isExact: true }).keep(new Map([[changedAt('src/styles.css'), JSON.stringify({ rev: revOf('body { margin: 0 }\n'), code: 'body { margin: 8px }\n' })]]))
  assert.equal(inside(root, ask)[0], `css: body { margin: 8px }\n${sign('src/styles.css')}`)
})

test('с новой загрузкой страницы прежние быстрые правки больше не нужны', async () => {
  const { leaving } = await import('../src/angular/making.js')
  const sent = []
  const server = { ws: { send: (...said) => sent.push(said) } }
  const updates = new Map([['home', 'прежний вид']])
  const made = leaving({ createAngularComponentMiddleware: (server, updates) => () => updates.get('home') })
  const page = made.createAngularComponentMiddleware(server, updates)
  server.ws.send({ type: 'update', updates: [] })
  server.ws.send('angular:component-update', { id: 'home' })
  assert.equal(page(), 'прежний вид')
  server.ws.send({ type: 'full-reload', path: '*' })
  assert.deepEqual([page(), sent.length], [undefined, 3])
})

const said = (line, builder) => {
  const { root } = folder({ ...(builder && BUILDER), 'package.json': JSON.stringify({ scripts: { build: 'ng build', start: line } }) })
  try {
    return saidIn(root, builder)
  } finally {
    fs.rmSync(root, { recursive: true })
  }
}
/** What a builder says of its flags. */
const BUILDER = {
  'node_modules/@angular/build/package.json': '{ "name": "@angular/build", "version": "22.3.2", "builders": "builders.json" }',
  'node_modules/@angular/build/builders.json': '{ "builders": { "dev-server": { "schema": "./dev-server/schema.json" } } }',
  'node_modules/@angular/build/dev-server/schema.json': JSON.stringify({ properties: { proxyConfig: { type: 'string' }, prebundle: { oneOf: [{ type: 'boolean' }, { type: 'object' }] }, verbose: { type: 'boolean' }, port: { type: 'number' }, define: { type: 'object', additionalProperties: { type: 'string' } } } }),
}
test('как запускать сайт на Angular, видно по его собственной команде', () => {
  const usual = [{ given: {} }]
  assert.deepEqual(said('ng serve'), usual)
  assert.deepEqual(said('vite'), [])
  assert.deepEqual(said('ng serve shop -c staging --port 4300 --open'), [{ name: 'shop', configuration: 'staging', port: 4300, given: {} }])
  assert.deepEqual(said('npm run icons && ng s --project=shop --configuration production,ru --host 0.0.0.0 --serve-path /shop'), [{ name: 'shop', configuration: 'production,ru', given: { servePath: '/shop' } }])
  assert.deepEqual(said('NODE_OPTIONS=--max-old-space-size=8192 ng run shop:serve:staging --no-hmr --prebundle=false'), [{ name: 'shop', configuration: 'staging', heap: 8192, given: { prebundle: false } }])
  assert.deepEqual(said('node --max_old_space_size=4096 ./node_modules/@angular/cli/bin/ng.js serve > log.txt 2>&1'), [{ heap: 4096, given: {} }])
  assert.deepEqual(said('ng run shop:extract-i18n'), [])
  // One of several that run at once stands in quotes, and what follows is not its own.
  assert.deepEqual(said('concurrently -k "npm run api" "ng serve --configuration=development"'), [{ configuration: 'development', given: {} }])
  assert.deepEqual(said("concurrently 'ng serve admin -c local' 'node api.js --port 1'"), [{ name: 'admin', configuration: 'local', given: {} }])
  assert.deepEqual(said('wait-on tcp:3000 && ng serve --proxy-config "my proxy.json" & npm run api'), [{ given: { proxyConfig: 'my proxy.json' } }])
  // A flag that is only on or off says nothing of the word after it.
  assert.deepEqual(said('ng serve --open admin'), [{ name: 'admin', given: {} }])
  assert.deepEqual(said('ng serve --verbose admin --no-prebundle --port 0', '@angular/build:dev-server'), [{ name: 'admin', given: { verbose: true, prebundle: false } }])
  assert.deepEqual(said('ng serve --define "A=\'b=1\'" --define C=true --allowed-hosts tea.local --allowed-hosts=.tea.ru', '@angular/build:dev-server'), [{ allowed: ['tea.local', '.tea.ru'], given: { define: { A: "'b=1'", C: 'true' } } }])
})

test('команда, которая зовёт другую, говорит о сайте то же, что и та', (t) => {
  const { root, put } = folder({ 'package.json': '{}' })
  t.after(() => fs.rmSync(root, { recursive: true }))
  const first = (scripts) => (put('package.json', JSON.stringify({ scripts })), saidIn(root)[0])
  const serve = 'ng serve admin -c local'
  for (const start of ['npm run serve', 'npm run serve --', 'pnpm serve', 'yarn run serve', 'bun run serve', 'npm --silent run -s serve', 'concurrently "npm run api" "npm run serve"', "concurrently 'npm:api' 'yarn serve'"]) assert.deepEqual(first({ start, api: 'node api.js', serve }), { name: 'admin', configuration: 'local', given: {} }, start)
  // What it gives to the other one stands after it.
  assert.deepEqual(first({ start: 'npm run serve -- admin --port 4301', serve: 'ng serve --configuration staging' }), { name: 'admin', configuration: 'staging', port: 4301, given: {} })
  assert.deepEqual(first({ start: 'npm run one', one: 'npm run two -- -c ru', two: 'ng serve shop' }), { name: 'shop', configuration: 'ru', given: {} })
  // Of others, those that it names come first.
  assert.deepEqual(first({ shop: 'ng serve shop', dev: 'run-p api serve:admin', api: 'node api.js', 'serve:admin': serve }).name, 'admin')
  // A script that runs itself, or one that is not there.
  assert.deepEqual(first({ start: 'npm run start && ng serve shop' })?.name, 'shop')
  assert.deepEqual(first({ start: 'npm run gone', serve })?.name, 'admin')
})

test('файлы, которые сайт читает только при запуске, известны', (t) => {
  const { root, put } = folder({ 'package.json': '{}' })
  t.after(() => fs.rmSync(root, { recursive: true }))
  put('angular.json', JSON.stringify({ projects: { shop: { root: '', sourceRoot: 'src', architect: { serve: { builder: '@angular/build:dev-server', options: { proxyConfig: './src/proxy.conf.json' } }, build: { builder: '@angular/build:application', options: { browser: 'src/main.ts', tsConfig: 'src/tsconfig.app.json' } } } } } }))
  assert.deepEqual(siteIn(root).read, ['src/tsconfig.app.json', 'src/proxy.conf.json'])
})

test('что сайт отдаёт, где стоит и из чего собран, сказано в angular.json', (t) => {
  const { root, put } = folder({ 'package.json': '{}' })
  t.after(() => fs.rmSync(root, { recursive: true }))
  const site = (projects, chosen) => (put('angular.json', JSON.stringify({ projects })), siteIn(root, chosen))
  const serve = { builder: '@angular/build:dev-server', configurations: { production: { buildTarget: 'shop:build:production' }, development: { buildTarget: 'shop:build:development' } }, defaultConfiguration: 'development' }
  const build = { builder: '@angular/build:application', options: { browser: 'src/main.ts', tsConfig: 'tsconfig.app.json', styles: ['src/styles.scss', { input: 'src/print.css', inject: false }], outputPath: { base: 'out', media: 'pictures' } }, configurations: { development: { baseHref: '/shop/' } } }
  const shop = site({ shop: { root: '', sourceRoot: 'src', architect: { serve, build } } })
  assert.deepEqual([shop.name, shop.base, shop.relative, shop.main, shop.styles, shop.media, shop.made, shop.types], ['shop', '/shop/', true, 'src/main.ts', ['src/styles.scss', 'src/print.css'], 'pictures', ['out'], 'tsconfig.app.json'])
  // A library beside it may be where its components are, and of two sites one may be named.
  const kit = { projectType: 'library', root: 'projects/kit', architect: { build: {} } }
  const inside = (name) => ({ projectType: 'application', root: `projects/${name}`, sourceRoot: `projects/${name}/src`, architect: { serve: { builder: '@angular/build:dev-server' }, build: { ...build, options: { browser: `projects/${name}/src/main.ts` } } } })
  assert.equal(site({ kit, shop: inside('shop') }).src, '.')
  const two = { shop: inside('shop'), admin: inside('admin') }
  assert.deepEqual([site(two).src, site(two, 'admin').src, site(two, 'gone').name], ['projects/shop/src', 'projects/admin/src', 'shop'])
  put('package.json', '{ "scripts": { "start": "ng serve admin -c ru" } }')
  assert.deepEqual([site(two).name, site(two).configuration, site(two, 'shop').name, site(two, 'shop').configuration], ['admin', 'ru', 'shop', undefined])
  // Each script speaks of its own site.
  put('package.json', '{ "scripts": { "start": "ng serve shop", "admin": "ng serve admin -c local --port 4301" } }')
  assert.deepEqual([site(two).name, site(two, 'admin').configuration, site(two, 'admin').port], ['shop', 'local', 4301])
  // Folders may be named in other ways too, and one site may stand in the project itself.
  const plain = (sourceRoot, more) => site({ shop: { ...inside('shop'), root: '', sourceRoot, architect: { serve: { builder: '@angular/build:dev-server', options: { port: 0, allowedHosts: true } }, build: { ...build, options: { browser: 'main.ts', assets: ['src/pictures/'] } } } }, ...more })
  assert.deepEqual([plain('./src/'), plain('')].map(({ src, index, port, allowed }) => [src, index, port, allowed]), [['src', 'src/index.html', undefined, true], ['.', 'index.html', undefined, true]])
  assert.deepEqual(plain('src/').assets, [{ glob: '**/*', input: 'src/pictures', output: 'pictures', ignore: [] }])
  // A library is a part of the site when its code is taken in as it is, and not what has been built of it.
  assert.equal(plain('src', { kit }).src, 'src')
  put('tsconfig.json', '{ "compilerOptions": { "paths": { "kit": ["./dist/kit"] } } }')
  assert.equal(plain('src', { kit }).src, 'src')
  put('tsconfig.json', '{ "compilerOptions": { "paths": { "kit": ["./projects/kit/src/public-api.ts"] } } }')
  assert.equal(plain('src', { kit }).src, '.')
  assert.throws(() => site({ kit }), /нет сайта: ни у одного проекта нет команды serve/)
  put('angular.json', '{ projects')
  assert.throws(() => siteIn(root), /файл angular\.json не прочитать/)
  fs.rmSync(path.join(root, 'angular.json'))
  assert.throws(() => siteIn(root), /файл angular\.json не прочитать/)
})

test('у файлов, которые сайт отдаёт сам, есть адреса', (t) => {
  const { root, put } = folder({ 'package.json': '{}', 'src/assets/a.png': '', 'src/favicon.ico': '' })
  t.after(() => fs.rmSync(root, { recursive: true }))
  const site = (assets) => {
    put('angular.json', JSON.stringify({ projects: { shop: { root: '', sourceRoot: 'src', architect: { serve: { builder: 'x:y' }, build: { builder: 'x:z', options: { assets } } } } } }))
    return siteIn(root)
  }
  const plain = (shares) => shares.map(({ folder, at, fits }) => (fits ? { folder, at, some: true } : { folder, at }))
  const old = site(['src/favicon.ico', 'src/assets', { glob: '**/*', input: 'public' }, { glob: '**/*', input: './node_modules/kit/icons', output: '/icons/' }, { glob: 'robots.txt', input: 'src', output: '/' }, { glob: '**/*', input: 'src/files', output: 'files' }])
  assert.deepEqual(plain(sharesOf(old)), [{ folder: 'public', at: '' }, { folder: 'src/files', at: '/files' }, { folder: 'src/assets', at: '/assets' }, { folder: 'src', at: '', some: true }, { folder: 'src', at: '', some: true }])
  assert.deepEqual(['/favicon.ico', '/robots.txt', '/assets/a.png', '/x'].map((at) => fileOf(old, at)), ['src/favicon.ico', 'src/robots.txt', null, null])

  // Not all of a folder has to go out.
  const given = (assets) => new Project({ root, resolve: async () => null, known: { shares: sharesOf(site(assets)) } })
  const some = given(['src/favicon.ico', { glob: '**/*.{json,svg,p[mn]g}', input: 'public', ignore: ['**/*.draft.*', 'own/**'] }, { glob: '*.json', input: 'src/i18n', output: '/i18n' }, { glob: 'a,b?.txt', input: 'src/words', output: 'words' }, { glob: '*.{x', input: 'src/odd' }])
  const files = { 'src/favicon.ico': '/favicon.ico', 'public/a.png': '/a.png', 'public/img/tea/a.svg': '/img/tea/a.svg', 'src/i18n/ru.json': '/i18n/ru.json', 'src/words/a,b1.txt': '/words/a,b1.txt' }
  for (const [file, address] of Object.entries(files)) {
    assert.equal(some.addressAt(file), address)
    assert.ok(some.givenAt(address).includes(file))
  }
  for (const file of ['src/app.ts', 'public/a.jpg', 'public/a.draft.png', 'public/own/a.png', 'src/i18n/old/ru.json', 'src/words/a', 'src/odd/a.x']) assert.equal(some.addressAt(file), null, file)
  assert.deepEqual(['png', 'jpg', 'json'].map((kind) => some.sharedFor(kind)), ['public', null, 'public'])
})

test('сайт на Angular узнаётся по настройкам, а со старым Angular не открывается, и сказано почему', async (t) => {
  const { root, put } = folder({ 'package.json': '{ "dependencies": { "@angular/core": "20" } }' })
  t.after(() => fs.rmSync(root, { recursive: true }))
  assert.equal(platformOf(root), null)
  assert.match(otherIn(root), /^проект на Angular без файла angular\.json, а такой Tasweer пока не открывает\. Подходят /)
  put('angular.json', JSON.stringify({ projects: { shop: { architect } } }))
  const platform = platformOf(root)
  assert.equal(platform.name, 'angular')
  await assert.rejects(platform.check(root), /не установлены зависимости/)
  put('node_modules/@angular/core/package.json', '{ "name": "@angular/core", "version": "19.2.4" }')
  await assert.rejects(platform.check(root), /нужен Angular 20 или новее, а в проекте 19\.2\.4/)
  put('node_modules/@angular/core/package.json', '{ "name": "@angular/core", "version": "20.3.1" }')
  assert.equal((await platform.check(root)).madeWith, 'Angular 20.3.1')
  put('angular.json', JSON.stringify({ projects: { shop: { architect: { ...architect, build: { builder: '@angular-devkit/build-angular:browser' } } } } }))
  await assert.rejects(platform.check(root), /старым способом \(@angular-devkit\/build-angular:browser\)/)
})

test('об ошибках Angular сказано коротко: что не так и где', () => {
  const error = (what, where) => `\u2718 [ERROR] ${what} [plugin angular-compiler]\n\n    ${where}:\n      3 \u2502 <app-x />\n        \u2575 ~~~\n\n`
  const text = (...list) => `Application bundle generation failed. [0.2 seconds]\n\n${list.map(([what, where]) => error(what, where)).join('')}`
  assert.equal(plainly(text(["NG8001: 'app-x' is not a known element:\n1. If 'app-x' is an Angular component", '/home/me/shop/src/app/home.html:3:2']), '/home/me/shop'), "NG8001: 'app-x' is not a known element:\n1. If 'app-x' is an Angular component\nsrc/app/home.html:3:2")
  const many = text(...['a', 'b', 'a', 'c', 'd', 'e'].map((name) => [`TS1: ${name}`, `src/${name}.ts:1:1`]))
  assert.equal(plainly(many, '/x'), 'TS1: a\nsrc/a.ts:1:1\n\nTS1: b\nsrc/b.ts:1:1\n\nTS1: c\nsrc/c.ts:1:1\n\nИ ещё ошибок: 2.')
  assert.equal(plainly('  Port is in use \n', '/x'), 'Port is in use')
})
