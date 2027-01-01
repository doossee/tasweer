// Приложение на Expo с редактором перед ним. Вместо самого Expo здесь то, что от него видно с этой стороны.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { test } from 'node:test'
import { addedAt } from '../src/copies.js'
import { openExpo } from '../src/expo.js'
import { HEAD, OUT } from '../src/flutter/outside.js'
import { platformOf } from '../src/platforms/index.js'
import { temp } from './site.js'

/** So much of Expo as the editor sees: a page that says what Metro has made of each file of the app. Metro keeps what it has made until somebody tells it that a file has changed. */
const EXPO = {
  'node_modules/expo/package.json': '{ "name": "expo", "version": "58.1.5", "main": "index.js" }',
  'node_modules/expo/index.js': '',
  'node_modules/react/package.json': '{ "name": "react", "version": "19.3.0" }',
  'node_modules/react-dom/package.json': '{ "name": "react-dom", "version": "19.3.0" }',
  'node_modules/react-native/package.json': '{ "name": "react-native", "version": "0.88.2" }',
  'node_modules/react-native-web/package.json': '{ "name": "react-native-web", "version": "0.21.4" }',
  'node_modules/expo-router/package.json': '{ "name": "expo-router", "version": "58.0.4" }',
  'node_modules/@expo/config/package.json': '{ "name": "@expo/config", "version": "58.0.3", "main": "index.js" }',
  'node_modules/@expo/config/index.js': `
const fs = require('node:fs'), path = require('node:path')
Object.defineProperty(exports, '__esModule', { value: true })
Object.defineProperty(exports, 'getConfig', { enumerable: true, get: () => (root) => {
  const { expo } = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'))
  return { exp: { platforms: ['ios', 'android', 'web'], ...expo } }
} })`,
  'node_modules/metro/package.json': '{ "name": "metro", "version": "0.88.2" }',
  'node_modules/metro/src/Bundler.js': `
const fs = require('node:fs')
exports.default = class Bundler {
  constructor(graph) { this._depGraph = graph }
  async transformFile(file, options, given) { return String(given ?? fs.readFileSync(file)) }
}`,
  'node_modules/metro/src/node-haste/DependencyGraph.js': `
const fs = require('node:fs'), path = require('node:path'), { EventEmitter } = require('node:events')
exports.default = class DependencyGraph {
  watcher = new EventEmitter()
  constructor(root) { this.root = root }
  getWatcher() { return this.watcher }
  resolveDependency(from, { name }) {
    const at = path.resolve(path.dirname(from), name)
    const filePath = [at, ...['.web.tsx', '.tsx', '.ts'].map((end) => at + end)].find((one) => fs.existsSync(one) && fs.statSync(one).isFile())
    if (!filePath) throw new Error('Unable to resolve "' + name + '" from "' + path.relative(this.root, from) + '"')
    return { type: 'sourceFile', filePath }
  }
}`,
  'node_modules/metro/src/HmrServer.js': 'exports.default = class HmrServer { _registerEntryPoint() {} _handleFileChange() {} onClientDisconnect() {} }',
  'node_modules/metro/src/IncrementalBundler.js': 'exports.default = class IncrementalBundler { updateGraph() {} }',
  'node_modules/@expo/cli/package.json': '{ "name": "@expo/cli", "version": "58.1.27", "main": "index.js" }',
  'node_modules/@expo/cli/build/src/start/server/platformBundlers.js': "exports.getPlatformBundlers = (root, exp) => ({ ios: 'metro', android: 'metro', web: exp.web?.bundler ?? 'metro' })",
  'node_modules/@expo/cli/build/src/start/server/metro/router.js': "exports.getRouterDirectoryModuleIdWithManifest = (root) => (require('node:fs').existsSync(root + '/src/app') ? 'src/app' : 'app')",
  'node_modules/@expo/cli/index.js': `
const fs = require('node:fs'), http = require('node:http'), path = require('node:path')
const { getConfig } = require('@expo/config')
const { default: Bundler } = require('metro/src/Bundler.js')
const { default: Graph } = require('metro/src/node-haste/DependencyGraph.js')
const root = process.cwd()
if (fs.existsSync('metro.config.js')) require(path.resolve('metro.config.js'))
const graph = new Graph(root)
const bundler = new Bundler(graph)
const kept = new Map()
let told = 0
graph.watcher.on('change', ({ changes, rootDir }) => {
  told++
  for (const file of changes.modifiedFiles.keys()) kept.delete(path.join(rootDir, file))
})
const made = async (file) => {
  if (!kept.has(file)) kept.set(file, await bundler.transformFile(file, { type: 'module' }))
  return kept.get(file)
}
/** What the page is made of, from its first file on. */
const all = async () => {
  const found = new Map()
  const follow = async (file) => {
    if (found.has(file)) return
    found.set(file, null)
    if (/\\.(png|svg)$/.test(file)) return
    const code = await made(file)
    found.set(file, code)
    for (const [, name] of code.matchAll(/(?:from|import|require\\()\\s*'(\\.[^']+)'/g)) await follow(graph.resolveDependency(file, { name }).filePath)
  }
  await follow(path.join(root, fs.existsSync('App.tsx') ? 'App.tsx' : 'src/app/index.tsx'))
  return [...found].map(([file, code]) => '<!-- ' + path.relative(root, file) + '\\n' + (code ?? '') + '-->').join('\\n')
}
const port = Number(process.argv[process.argv.indexOf('--port') + 1])
console.log('Starting Metro Bundler')
console.log('Logs of the app')
http.createServer(async (req, res) => {
  if (req.url === '/end') return process.exit(1)
  if (req.url === '/slow') await new Promise((done) => setTimeout(done, 1500))
  if (req.url === '/how') return res.end(JSON.stringify({ pid: process.pid, told, platforms: getConfig(root).exp.platforms, ci: process.env.CI ?? null, said: process.argv.slice(2) }))
  res.setHeader('content-type', 'text/html')
  try {
    res.end('<!DOCTYPE html><html><head></head><body><div id="root"></div>' + (await all()) + '</body></html>')
  } catch (error) {
    res.writeHead(500).end(error.message)
  }
}).listen(port)`,
}
const PAGE = `import { StyleSheet, View } from 'react-native'
import { Note } from './note'

export default function App() {
  return (
    <View style={styles.page}>
      <Note>Кофе</Note>
    </View>
  )
}

const styles = StyleSheet.create({ page: { padding: 16 } })
`
const NOTE = `import { Text } from 'react-native'

export function Note({ children }: { children: React.ReactNode }) {
  return <Text>{children}</Text>
}
`
const SITE = {
  ...EXPO,
  'package.json': '{ "main": "expo/AppEntry.js", "dependencies": { "expo": "~58.0.0", "react": "19.3.0", "react-dom": "19.3.0", "react-native": "0.88.2", "react-native-web": "~0.21.0" } }',
  'app.json': '{ "expo": { "name": "phone", "slug": "phone" } }',
  'App.tsx': PAGE,
  'note.tsx': NOTE,
}

function folder(files) {
  const root = temp('expo')
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  for (const [name, text] of Object.entries(files)) if (text !== null) put(name, text)
  return { root, put, read: (name) => fs.readFileSync(path.join(root, name), 'utf8') }
}
async function until(isSo, what) {
  for (let i = 0; i < 250; i++) {
    if (await isSo()) return
    await new Promise((done) => setTimeout(done, 40))
  }
  throw new Error(`Не дождались: ${what}`)
}
// Clear of 6566 and 6665: no browser goes there, and `fetch` does not either.
let ports = 7100 + (process.pid % 400)
async function open(t, files = {}) {
  const site = folder({ ...SITE, ...files })
  const clean = () => fs.rmSync(site.root, { recursive: true, force: true, maxRetries: 5 })
  const env = { ...process.env }
  delete env.CI
  const { url, close } = await openExpo(site.root, { port: ports++, env }).catch((error) => { clean(); throw error })
  t.after(() => (close(), clean()))
  const { origin } = new URL(url)
  const api = async (name, body = {}) => (await fetch(`${url}__tasweer/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })).json()
  const page = async (at = '', headers = {}) => (await fetch(url + at, { headers: { accept: 'text/html', 'sec-fetch-dest': 'iframe', ...headers } })).text()
  const how = async () => JSON.parse(await (await fetch(`${url}how`)).text())
  const model = async () => (await fetch(`${url}__tasweer/model`)).json()
  return { ...site, url, origin, api, page, how, model }
}

test('приложение на Expo открывается с редактором, и правки видны на странице до записи в файлы', async (t) => {
  const { url, api, page, how, read, model } = await open(t)
  const html = await page()
  assert.match(html, /<Note data-tsv="App\.tsx:7:7">Кофе<\/Note>/)
  assert.match(html, /<Text data-tsv="note\.tsx:4:10">\{children\}<\/Text>/)
  // Страница узнаёт и стили: каждый по своему месту в коде.
  assert.match(html, /__tsvLook\("App\.tsx#styles", StyleSheet\.create\(/)
  assert.match(html, /<head>\s*<script/)
  assert.match(await page('', { 'sec-fetch-dest': 'document' }), /__tasweer/)
  const { told, ci, said } = await how()
  assert.deepEqual([ci, said.slice(0, 2)], [null, ['start', '--port']])

  await api('edit', { edit: { type: 'text', id: 'App.tsx:7:7', index: 0, value: 'Какао' } })
  await until(async () => /Какао/.test(await page()), 'новые слова на странице')
  assert.equal(read('App.tsx'), PAGE)
  assert.ok((await how()).told > told)
  await api('undo')
  await until(async () => /Кофе/.test(await page()), 'прежние слова')

  const look = { type: 'piece', name: 'Страница', piece: '', id: 'App.tsx:6:5', changes: { '/p': { css: Object.fromEntries(['top', 'right', 'bottom', 'left'].map((side) => [`padding-${side}`, '24px'])), util: 'p-6', ways: [{ to: 'look', file: 'App.tsx', of: 'styles.page' }] } } }
  assert.equal((await api('edit', { edit: look })).error, undefined)
  await until(async () => /page: \{ padding: 24 \}/.test(await page()), 'новый вид на странице')
  await api('apply')
  assert.match(read('App.tsx'), /page: \{ padding: 24 \}/)
  assert.match(await page(), /page: \{ padding: 24 \}/)
  const { platform, theme } = await model()
  assert.deepEqual([platform, theme.native, theme.mute], ['expo', true, true])
  assert.ok(url.endsWith('/'))
})

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64')
test('приложение спрашивает чужие серверы через Tasweer, а другой сайт в браузере так не может', async (t) => {
  const { url, page } = await open(t)
  const heard = []
  const server = http.createServer((req, res) => (heard.push(`${req.method} ${req.url} ${req.headers['user-agent']}`), res.end('[1]')))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => (server.close(() => {}), server.closeAllConnections()))
  const html = await page()
  assert.ok(html.includes(OUT) && html.indexOf(OUT) < html.indexOf('tasweer-state'), 'сначала путь наружу, а состояния страницы поверх него')
  const ask = (more) => fetch(`${url.slice(0, -1)}${OUT}${encodeURIComponent(`http://127.0.0.1:${server.address().port}/orders`)}`, { headers: { [HEAD]: encodeURIComponent(JSON.stringify({ method: 'GET', headers: [] })), ...more } })
  assert.equal(await (await ask()).text(), '[1]')
  assert.equal((await ask({ 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.deepEqual(heard, ['GET /orders okhttp/4.12.0'])
})

test('новая картинка видна на странице, пока её файла в проекте ещё нет', async (t) => {
  const code = "import { Image, View } from 'react-native'\n\nexport default function App() {\n  return <View><Image source={require('./assets/tea.png')} /></View>\n}\n"
  const { root, api, page } = await open(t, { 'App.tsx': code, 'assets/tea.png': PNG })
  assert.match(await page(), /<!-- assets\/tea\.png/)
  const { kept } = await api('picture-keep', { data: Buffer.concat([PNG, Buffer.from([0])]).toString('base64') })
  const { error } = await api('edit', { edit: { type: 'picture', ids: ['App.tsx:4:16'], src: '/assets/?unstable_path=.%2Fassets%2Ftea.png', name: 'sok.png', kept, width: 2, height: 1 } })
  assert.equal(error, undefined)
  const isDrafted = async () => (await page()).includes(`<!-- ${addedAt('assets/sok.png')}`)
  await until(isDrafted, 'новая картинка на странице')
  assert.equal(fs.existsSync(path.join(root, 'assets/sok.png')), false)
  await api('apply')
  await until(async () => /<!-- assets\/sok\.png/.test(await page()), 'картинка из проекта')
  // Отменена запись, и картинка снова только в черновике. Ещё раз, и её нет совсем.
  await api('undo')
  await until(isDrafted, 'картинка из черновика')
  await api('undo')
  await until(async () => /<!-- assets\/tea\.png/.test(await page()), 'прежняя картинка')
})

test('новые классы черновиков показаны тому, кто делает стили, и таблица стилей делается заново', async (t) => {
  const css = '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n'
  const { root, api, page } = await open(t, {
    'package.json': JSON.stringify({ dependencies: { ...JSON.parse(SITE['package.json']).dependencies, nativewind: '4.2.7', tailwindcss: '3.4.19' } }),
    'node_modules/tailwindcss/package.json': '{ "name": "tailwindcss", "version": "3.4.19" }',
    'tailwind.config.js': "module.exports = { content: ['./App.tsx'] }\n", 'global.css': css,
    'App.tsx': "import './global.css'\nimport { Text } from 'react-native'\n\nexport default function App() {\n  return <Text className=\"p-4\">Кофе</Text>\n}\n",
  })
  const laid = () => fs.readFileSync(path.join(root, '.tasweer/styles/tasweer-classes.txt'), 'utf8')
  const sheet = async () => (await page()).match(/<!-- global\.css\n([^]*?)-->/)[1]
  assert.deepEqual([laid(), await sheet()], ['', css])
  const edit = (changes) => api('edit', { edit: { type: 'class', target: 'App.tsx:5:10', changes } })
  assert.equal((await edit({ '/mt': 'mt-[17px]' })).error, undefined)
  await until(async () => /mt-\[17px\]/.test(await page()), 'новый класс на странице')
  assert.equal(laid(), 'mt-[17px]')
  assert.equal(await sheet(), `${css}\n/* 1 */`)
  // Те же классы стилей не меняют.
  await api('edit', { edit: { type: 'text', id: 'App.tsx:5:10', index: 0, value: 'Какао' } })
  await until(async () => /Какао/.test(await page()), 'новые слова')
  assert.equal(await sheet(), `${css}\n/* 1 */`)
  // После записи класс стоит в самом проекте.
  await api('apply')
  await until(async () => laid() === '', 'классы без черновиков')
  await until(async () => (await sheet()) === `${css}\n/* 2 */`, 'стили по файлам проекта')
})

test('Expo запускается заново, когда меняются его настройки или когда он упал, а правки остаются', async (t) => {
  const { api, page, how, put, url } = await open(t)
  await api('edit', { edit: { type: 'text', id: 'App.tsx:7:7', index: 0, value: 'Какао' } })
  const { pid } = await how()
  put('app.json', '{ "expo": { "name": "phone", "slug": "phone", "scheme": "phone" } }')
  await until(async () => (await how()).pid !== pid, 'новый Expo')
  assert.match(await page(), /Какао/)

  // О странице спросили, пока прежний Expo ещё делал её.
  const next = (await how()).pid
  const slow = page('slow')
  await new Promise((done) => setTimeout(done, 200))
  put('.babelrc', '{}')
  assert.match(await slow, /Какао/)
  const last = (await how()).pid
  assert.notEqual(last, next)

  await fetch(`${url}end`).catch(() => {})
  assert.match(await page(), /Какао/)
  assert.notEqual((await how()).pid, last)

  put('metro.config.js', "throw new Error('В настройках Metro ошибка')\n")
  await until(async () => /Приложение не запустилось/.test(await page()), 'страница о том, что не так')
  assert.match(await page(), /Expo не запустился\. В настройках Metro ошибка/)
  put('metro.config.js', 'module.exports = {}\n')
  await until(async () => /Какао/.test(await page()), 'приложение после исправления')
})

test('Expo, который не запустился, пробует снова, когда появился пакет или исправлен код его настроек', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() })
  const { root, page, put } = await open(t)
  const starts = () => fs.readFileSync(path.join(root, '.expo/starts'), 'utf8').length
  const config = (code) => `const fs = require('node:fs')\nfs.mkdirSync('.expo', { recursive: true })\nfs.appendFileSync('.expo/starts', '.')\nmodule.exports = ${code}\n`
  put('metro.config.js', config("require('with-plugin')"))
  await until(async () => /Приложение не запустилось/.test(await page()), 'страница о том, что не так')
  assert.match(await page(), /Cannot find module 'with-plugin'/)
  assert.equal(starts(), 1)
  // Больше о странице никто не спрашивает.
  put('node_modules/with-plugin/index.js', "module.exports = require('../../plugin.js')\n")
  put('plugin.js', "throw new Error('Не дописано')\n")
  t.mock.timers.tick(12_000)
  await until(() => starts() === 2, 'новый запуск с пакетом')
  await until(async () => /Не дописано/.test(await page()), 'следующая ошибка')
  t.mock.timers.tick(12_000)
  put('plugin.js', 'module.exports = {}\n')
  await until(() => starts() === 3, 'новый запуск с исправленным кодом')
  await until(async () => /Кофе/.test(await page()), 'приложение')
  assert.equal(starts(), 3)
})

test('страница с ошибкой вместо приложения знает, что это не оно', async (t) => {
  const isMade = async ({ page }) => JSON.parse((await page()).match(/\)\((true|false), \d+, "\\nmain\{/)[1])
  assert.equal(await isMade(await open(t)), true)
  const broken = await open(t, { 'App.tsx': PAGE.replace('./note', './nothing') })
  assert.match(await broken.page(), /Unable to resolve/)
  assert.equal(await isMade(broken), false)
})

test('приложение, которое только для телефонов, тоже открывается', async (t) => {
  const { how, page } = await open(t, { 'app.json': '{ "expo": { "name": "phone", "platforms": ["ios", "android"] } }' })
  assert.deepEqual((await how()).platforms, ['ios', 'android', 'web'])
  assert.match(await page(), /Кофе/)
})

test('страницы приложения видны по папкам Expo Router', async (t) => {
  const screen = (name) => `import { Text } from 'react-native'\n\nexport default function ${name}() {\n  return <Text>${name}</Text>\n}\n`
  const { model, api } = await open(t, { 'App.tsx': null, 'note.tsx': null, 'src/app/index.tsx': screen('Home'), 'src/app/(tabs)/teas.tsx': screen('Teas'), 'src/app/tea/[id].tsx': screen('Tea'), 'src/app/_layout.tsx': screen('Layout') })
  assert.ok((await model()).elements['src/app/index.tsx:4:10'])
  const { all } = await api('pages')
  assert.deepEqual(all.toSorted(), ['/', '/tea/:id', '/teas'])
})

test('чего приложению не хватает, сказано словами', async (t) => {
  await assert.rejects(open(t, { 'app.json': '{ "expo": { "web": { "bundler": "webpack" } } }' }), /webpack.*"bundler": "metro"/)
  await assert.rejects(open(t, { 'node_modules/@expo/cli/index.js': "console.log('Starting')\nthrow new TypeError('Нет такого модуля')\n" }), /Expo не запустился\. Нет такого модуля/)
  const wrong = async (files) => { const { root } = folder({ ...SITE, ...files }); const platform = platformOf(root); const error = await platform.check(root).then(() => null, (error) => error); const how = error?.code === 'web' ? platform.web(root).args.join(' ') : null; fs.rmSync(root, { recursive: true, force: true }); return [platform.name, error?.message.replace(root, '…') ?? null, error?.code ?? null, how] }
  assert.deepEqual(await wrong({}), ['expo', null, null, null])
  assert.deepEqual(await wrong({ 'node_modules/expo/package.json': null }), ['expo', 'в … не установлены зависимости. Установите их и запустите снова.', 'install', null])
  assert.deepEqual(await wrong({ 'node_modules/expo/package.json': '{ "name": "expo", "version": "52.0.1" }' }), ['expo', 'нужен Expo 54 или новее, а в проекте 52.0.1.', null, null])
  const text = (names, all) => `Tasweer показывает приложение в браузере, а для этого в проекте нет ${names}. Выполните npx expo install ${all} и запустите снова.`
  assert.deepEqual(await wrong({ 'node_modules/react-native-web/package.json': null }), ['expo', text('пакета react-native-web', 'react-native-web'), 'web', 'expo install react-native-web'])
  assert.deepEqual(await wrong({ 'node_modules/react-native-web/package.json': null, 'node_modules/react-dom/package.json': null }), ['expo', text('пакетов react-dom и react-native-web', 'react-dom react-native-web'), 'web', 'expo install react-dom react-native-web'])
})
