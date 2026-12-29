import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { openNext } from '../src/next.js'
import { platformOf } from '../src/platforms/index.js'
import { next, saidIn, srcOf } from '../src/platforms/next.js'
import { lineTo } from './line.js'
import { temp } from './site.js'

process.env.TASWEER_OFFLINE = '1'

function folder(files) {
  const root = temp('next')
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  for (const [name, text] of Object.entries(files)) if (text !== null) put(name, text)
  return { root, put, read: (name) => fs.readFileSync(path.join(root, name), 'utf8') }
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
/** Waits until it is so. */
async function until(check, what) {
  for (const end = Date.now() + 8000; Date.now() < end; await wait(50)) {
    const found = await check()
    if (found) return found
  }
  assert.fail(`не дождались: ${what}`)
}

test('сайт на Next узнаётся по настройкам и по папкам, а не по одному названию среди пакетов', () => {
  const kind = (files) => platformOf(folder(files).root)?.name ?? null
  const SAYS = '{ "dependencies": { "next": "^16" } }'
  assert.equal(kind({ 'next.config.mjs': '', 'vite.config.ts': '' }), 'next')
  assert.equal(kind({ 'package.json': SAYS, 'app/page.tsx': '' }), 'next')
  assert.equal(kind({ 'package.json': SAYS, 'src/pages/index.js': '' }), 'next')
  assert.equal(kind({ 'package.json': SAYS, 'src/theme.ts': '' }), null)
  assert.equal(srcOf(folder({ 'src/app/page.tsx': '' }).root), 'src')
  assert.equal(srcOf(folder({ 'src/lib/a.ts': '', 'app/page.tsx': '' }).root), '.')
})

test('папка с настройками двух платформ открывается той, которую запускают её команды', () => {
  const kind = (scripts, files = {}, said) => platformOf(folder({ 'vite.config.ts': '', 'package.json': JSON.stringify({ dependencies: { next: '^16', nuxt: '^4' }, scripts }), ...files, ...(said && { 'tasweer.json': JSON.stringify(said) }) }).root)?.name
  const LEFT = { 'next.config.js': '' }
  assert.equal(kind({ dev: 'vite', build: 'tsc && vite build' }, LEFT), 'vite')
  assert.equal(kind({ test: 'vitest', dev: 'next dev' }, LEFT), 'next')
  assert.equal(kind({ dev: 'concurrently "npm:dev:*"', 'dev:site': 'cross-env PORT=4000 vite --host' }, LEFT), 'vite')
  assert.equal(kind({ lint: 'eslint .' }, LEFT), 'next', 'команды ничего не говорят, а настройки есть у обоих')
  // A package that is only named says less than settings.
  assert.equal(kind({ build: 'tsc' }, { 'pages/index.ts': '' }), 'vite')
  assert.equal(kind({ dev: 'nuxi dev' }, { 'pages/index.vue': '' }), 'nuxt')
  assert.equal(kind({ dev: 'node server.js' }, LEFT, { platform: 'vite' }), 'vite')
})

test('как запускать сайт, видно по его собственной команде', () => {
  const said = (...lines) => {
    const { bundler, port } = saidIn(folder({ 'package.json': JSON.stringify({ scripts: Object.fromEntries(lines.map((line, i) => [i ? `more${i}` : 'dev', line])) }) }).root)
    return [bundler, port]
  }
  assert.deepEqual(said('next dev --turbopack -p 4000'), ['turbopack', 4000])
  assert.deepEqual(said('next --webpack --port=4321'), ['webpack', 4321])
  assert.deepEqual(said('next'), [null, undefined])
  assert.deepEqual(said('PORT=4000 next dev'), [null, 4000])
  assert.deepEqual(said('cross-env NODE_ENV=development PORT=4100 node_modules/.bin/next dev --turbo && echo -p 1'), ['turbopack', 4100])
  assert.deepEqual(said('next build --webpack', 'next start -p 80', 'dotenv -- next dev -p 3100'), [null, 3100])
  assert.deepEqual(said('next-sitemap --webpack'), [null, undefined])
  assert.deepEqual(saidIn(folder({}).root), { bundler: null, port: undefined })
})

test('без установленных пакетов или со старым Next сайт не открывается, и сказано почему', async () => {
  const { root, put } = folder({ 'next.config.js': '' })
  await assert.rejects(next.check(root), { code: 'install', message: /не установлены зависимости/ })
  put('node_modules/react/package.json', '{ "version": "18.3.1" }')
  put('node_modules/next/package.json', '{ "version": "14.2.35" }')
  await assert.rejects(next.check(root), /нужен Next\.js 15 или новее, а в проекте 14\.2\.35/)
  put('node_modules/next/package.json', '{ "version": "16.5.3" }')
  assert.equal((await next.check(root)).madeWith, 'Next.js 16.5.3')
})

/**
 * So much of Next as this side of it sees: settings, and pages made of the files behind them, which go through the loaders of their rule.
 * A page is what its code says between the last tags, so nothing has to run it.
 */
const NEXT = {
  'node_modules/next/constants.js': `exports.PHASE_DEVELOPMENT_SERVER = 'dev'`,
  'node_modules/next/dist/lib/verify-typescript-setup.js': 'exports.verifyTypeScriptSetup = async () => { throw new Error("пишет в tsconfig.json") }',
  'node_modules/next/dist/server/config.js': `
exports.default = async (phase, dir) => {
  delete require.cache[dir + '/next.config.js']
  return { basePath: '', pageExtensions: ['tsx', 'jsx', 'js'], images: { path: '/_next/image', loader: 'default' }, experimental: {}, ...require(dir + '/next.config.js') }
}`,
  'node_modules/next/index.js': `
const fs = require('node:fs'), path = require('node:path')
const settings = require('./dist/server/config')
require('./dist/lib/verify-typescript-setup').verifyTypeScriptSetup()
module.exports = ({ dir, turbopack }) => {
  let config
  const own = (file, code) => {
    const ofWebpack = () => {
      const { rules } = config.webpack({ module: { rules: [] }, plugins: [] }, {}).module
      // Where Next finds one for styles, it leaves all of them to the project.
      if (rules.some(({ test, include }) => [test, include].some((one) => one?.('/tmp/NEXTJS_CSS_DETECTION_FILE.css')))) throw new Error('Стили остались без Next')
      return rules.flatMap(({ resource, use }) => (resource(file) ? use : []))
    }
    const rules = turbopack ? config.turbopack.rules['*' + path.extname(file)].loaders : ofWebpack()
    return rules.reduceRight((code, { loader, options }) => code.then((code) => new Promise((done, fail) => require(loader).call({ resourcePath: file, getOptions: () => options, addDependency() {}, async: () => (error, made) => (error ? fail(error) : done(made)) }, code))), Promise.resolve(code))
  }
  const read = async (name) => { const file = path.join(dir, name); return own(file, fs.readFileSync(file, 'utf8')) }
  return {
    async prepare() {
      config = await settings.default('dev', dir)
      if (config.broken) throw new Error('Нет такой настройки')
      if (config.stays) process.on('SIGTERM', () => {})
    },
    getRequestHandler: () => async (req, res) => {
      const at = new URL(req.url, 'http://localhost').pathname.slice(config.basePath.length) || '/'
      if (at === '/end') {
        // The door is closed a little before the end is known to others.
        const { server } = req.socket
        server.close()
        server.closeAllConnections()
        return void setTimeout(() => process.exit(1), 150)
      }
      if (at === '/data') return res.end(await fetch(process.env.DATA).then((r) => r.text(), (error) => 'нет ответа: ' + error.message))
      if (at === '/how') return res.end(JSON.stringify({ pid: process.pid, cache: req.headers['cache-control'] ?? null, origins: config.allowedDevOrigins ?? [] }))
      if (at === '/words') return res.end(fs.readFileSync(path.join(dir, 'content/about.md'), 'utf8'))
      if (at !== '/') return res.writeHead(404).end()
      const home = fs.existsSync(path.join(dir, 'app')) ? 'app' : 'src/app'
      const [layout, page] = [await read(home + '/layout.jsx'), await read(home + '/page.jsx')]
      const stage = globalThis.tasweerStaged() ? fs.readFileSync(path.join(dir, '.tasweer/added/tasweer-stage.js'), 'utf8') : ''
      res.setHeader('content-type', 'text/html')
      res.end('<!doctype html><html><head></head><body data-bundler="' + (turbopack ? 'turbopack' : 'webpack') + '" data-dist="' + config.distDir + '">' + page + '<!--' + layout + '-->' + stage + '</body></html>')
    },
  }
}`,
}
const PAGE = `import { Badge } from '../ui/badge'

export default function Page() {
  return (
    <main className="p-4">
      <h1 className="text-xl">Чай</h1>
      <Badge>Новое</Badge>
    </main>
  )
}
`
const SITE = {
  ...NEXT,
  'node_modules/next/package.json': '{ "name": "next", "version": "16.5.3" }',
  'node_modules/react/package.json': '{ "name": "react", "version": "19.3.1" }',
  'package.json': '{ "dependencies": { "next": "16" }, "scripts": { "dev": "next dev" } }',
  'next.config.js': 'module.exports = {}',
  'tasweer.json': '{ "ui": "ui" }',
  'app/layout.jsx': 'export default function Layout({ children }) {\n  return <html><body>{children}</body></html>\n}\n',
  'app/page.jsx': PAGE,
  'app/shop/[id]/page.jsx': 'export default () => <p>Товар</p>\n',
  'ui/badge.jsx': 'export function Badge({ children }) {\n  return <b className="rounded">{children}</b>\n}\n',
  'content/about.md': 'Мы продаём чай с 1998 года.\n',
}

let ports = 5610 + (process.pid % 200)
async function open(t, files = {}, bundler = 'turbopack') {
  const site = folder({ ...SITE, ...files })
  const { url, close } = await openNext(site.root, { bundler, port: ports++, env: process.env })
  t.after(close)
  const origin = new URL(url).origin
  const api = async (name, body = {}) => (await fetch(`${url}__tasweer/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })).json()
  const page = async (at = '', headers = {}) => (await fetch(url + at, { headers: { accept: 'text/html', 'sec-fetch-dest': 'iframe', ...headers } })).text()
  return { ...site, url, origin, api, page }
}

test('сайт на Next открывается с редактором, и правки видны на странице до записи в файлы', async (t) => {
  const { root, url, origin, api, page, read, put } = await open(t)
  const html = await page()
  assert.match(html, /<h1 data-tsv="app\/page\.jsx:6:7"/)
  assert.match(html, /data-bundler="turbopack" data-dist="node_modules\/\.cache\/tasweer\/next"/)
  // The page gets the scripts of the editor before any of its own.
  assert.match(html, /<head>\s*<script/)
  assert.match(await (await fetch(url, { headers: { accept: 'text/html', 'sec-fetch-dest': 'document' } })).text(), /__tasweer/)

  const model = await api('model')
  assert.deepEqual([model.platform, model.drawsIcons], ['next', true])
  const h1 = Object.values(model.elements).find((e) => e.tag === 'h1')
  await api('edit', { edit: { type: 'text', id: h1.id, index: 0, value: 'Кофе' } })
  await until(async () => /Кофе/.test(await page()), 'слов на странице')
  assert.equal(read('app/page.jsx'), PAGE)
  await api('undo')
  await until(async () => /Чай/.test(await page()), 'прежних слов')
  await api('redo')
  await api('apply', { said: {} })
  assert.match(read('app/page.jsx'), /Кофе/)
  // With the last draft written down nothing lies beside the site any more.
  const left = path.join(root, '.tasweer/changed')
  await until(() => fs.readdirSync(left, { recursive: true }).filter((name) => name.endsWith('.json')).every((name) => fs.readFileSync(path.join(left, name), 'utf8') === 'null'), 'файлов без черновиков')

  // The code is changed past the editor: the page and the model have it.
  put('app/page.jsx', PAGE.replace('Чай', 'Сок'))
  await until(async () => Object.values((await api('model')).elements).some((e) => e.texts?.some(({ value }) => value === 'Сок')), 'слов из файла')
  assert.match(await page(), /Сок/)

  // A line to the page tells it when there is something new for all of it.
  const line = await lineTo(`${url}__tasweer/line`, { origin })
  t.after(() => line.socket.destroy())
  put('next.config.js', 'module.exports = { trailingSlash: true }')
  await until(() => line.heard.some(({ event }) => event === 'reload'), 'новой загрузки после перемены настроек')
  assert.match(await page(), /Сок/)
})

test('сервер сайта спрашивает данные так, как показана страница', async (t) => {
  const asked = []
  const server = (name) => new Promise((done) => {
    const made = http.createServer((req, res) => {
      asked.push(`${name} ${req.url}`)
      res.setHeader('content-type', 'application/json').end(JSON.stringify([{ from: name }]))
    }).listen(0, () => done(`http://localhost:${made.address().port}`))
    t.after(() => made.close())
  })
  const [own, other] = [await server('свой'), await server('другой')]
  process.env.DATA = `${own}/api/teas`
  t.after(() => delete process.env.DATA)
  const { url, page, api } = await open(t, { 'tasweer.json': JSON.stringify({ ui: 'ui', data: [{ url: own, paths: ['/api'] }, { url: other, paths: ['/api'] }] }) })
  const posed = (state) => page('data', { cookie: `tasweer-state-${new URL(url).port}=${state}` })
  const cache = async () => JSON.parse(await page('how')).cache

  assert.equal(await page('data'), '[{"from":"свой"}]')
  assert.equal(await cache(), null)
  assert.equal(await posed('empty'), '[]')
  assert.match(await posed('error'), /error|Internal/i)
  assert.equal(asked.length, 2, 'ошибка до сервера не доходит')
  assert.equal(await cache(), 'no-cache', 'Next мог оставить себе неправду, и больше на это не полагается')
  // Data that never come: what the server cannot show is told in its place.
  assert.match(await posed('loading'), /Пока данные не придут, сервер не показывает ничего/)
  // In a window of its own the site is as always, also what it asks for later: there only a frame of the editor says how it is to be.
  const cookie = `tasweer-state-${new URL(url).port}=empty`
  for (const dest of ['document', 'empty']) assert.equal(await page('data', { cookie, 'sec-fetch-dest': dest }), '[{"from":"свой"}]')
  assert.equal(await page('data', { 'x-tasweer-state': 'empty', 'sec-fetch-dest': 'empty' }), '[]')

  await api('data', { url: other })
  assert.equal(await page('data'), '[{"from":"другой"}]')
  assert.match(asked.at(-1), /^другой \/api\/teas$/)
})

test('тексты, которые сайт читает из файлов сам, показаны с черновиками', async (t) => {
  const { page, api, read } = await open(t)
  const was = 'Мы продаём чай с 1998 года.'
  assert.equal(await page('words'), `${was}\n`)
  const { literals: [place] } = await api('words', { text: was, files: ['app/page.jsx'], page: [was] })
  assert.equal(place?.file, 'content/about.md')
  await api('edit', { edit: { type: 'literal', file: place.file, index: place.index, was, value: 'Мы продаём кофе.' } })
  await until(async () => (await page('words')) === 'Мы продаём кофе.\n', 'новых слов')
  assert.equal(read('content/about.md'), `${was}\n`)
  await api('undo')
  await until(async () => (await page('words')) === `${was}\n`, 'прежних слов')
})

test('компоненты показаны на странице самого сайта, на месте того, что она показывает', async (t) => {
  const { page, api, read } = await open(t, { 'ui/clock.jsx': "import os from 'node:child_process'\nexport function Clock() {\n  return <i>{os.name}</i>\n}\n" })
  const html = await page('__tasweer/stage')
  assert.match(html, /tasweerStaged = \(\) => true/)
  assert.match(html, /"ui\/badge\.jsx#Badge": m0\["Badge"\]/)
  assert.doesNotMatch(html, /Clock/, 'что работает только на сервере, там не стоит')
  assert.match(html, /globalThis\.tasweerStaged\?\.\(\) \? <TasweerStage \/> : children/)
  assert.equal(read('app/layout.jsx'), SITE['app/layout.jsx'])
  assert.doesNotMatch(await page(), /data-tasweer-stage/, 'остальные страницы как были')
  assert.ok((await api('model')).components['ui/clock.jsx#Clock'])
})

test('с webpack всё то же самое', async (t) => {
  const { page, api } = await open(t, {}, 'webpack')
  assert.match(await page(), /<h1 data-tsv="app\/page\.jsx:6:7"[^]*data-bundler="webpack"|data-bundler="webpack"[^]*<h1 data-tsv="app\/page\.jsx:6:7"/)
  const h1 = Object.values((await api('model')).elements).find((e) => e.tag === 'h1')
  await api('edit', { edit: { type: 'text', id: h1.id, index: 0, value: 'Кофе' } })
  await until(async () => /Кофе/.test(await page()), 'слов на странице')
})

test('другая ветка, пока открыт черновик, ничего не ломает', async (t) => {
  const some = (dir) => Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`${dir}/part${i % 30}/one${i}.js`, `export function One${i}() {\n  return <p>Слово ${i}</p>\n}\n`]))
  const { root, page, api, put } = await open(t, some('parts'))
  const h1 = Object.values((await api('model')).elements).find((e) => e.tag === 'h1')
  await api('edit', { edit: { type: 'text', id: h1.id, index: 0, value: 'Кофе' } })
  await until(async () => /Кофе/.test(await page()), 'слов на странице')
  for (const [gone, come] of [['parts', 'blocks'], ['blocks', 'parts']]) {
    fs.rmSync(path.join(root, gone), { recursive: true })
    for (const [name, text] of Object.entries(some(come))) put(name, text)
    const isThere = ({ elements }) => Object.values(elements).filter(({ file }) => file.startsWith(`${come}/`)).length === 150
    await until(async () => isThere(await api('model')), 'файлов другой ветки')
  }
  assert.match(await page(), /Кофе/)
})

test('настройки, которые сохранили дважды подряд, и страница, которая ушла раньше ответа, ничего не ломают', async (t) => {
  const { url, page, put } = await open(t)
  const { port } = new URL(url)
  const { pid } = JSON.parse(await page('how'))
  put('next.config.js', 'module.exports = { basePath: "/tea", stays: true }')
  await wait(400)
  // Somebody asks for a line while there is no Next, and leaves at once.
  const line = net.connect(port, 'localhost', () => line.write(`GET /_next/webpack-hmr HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: a\r\n\r\n`))
  setTimeout(() => line.resetAndDestroy(), 50)
  await wait(100)
  put('next.config.js', 'module.exports = { basePath: "/shop", stays: true }')
  await until(async () => (await fetch(`${url}shop`)).status === 200, 'второго адреса')
  // The one before is gone, also when the site has its own way to take leave.
  const isAlive = (pid) => { try { return process.kill(pid, 0) } catch { return false } }
  assert.equal(isAlive(pid), false)
  const { pid: last } = JSON.parse(await page('shop/how'))
  put('next.config.js', 'module.exports = { basePath: "/shop" }')
  await until(() => !isAlive(last), 'конца прежнего Next')
})

test('порт, который занят на всех адресах компьютера, остаётся за тем, кто его занял', async (t) => {
  const other = http.createServer((req, res) => res.end('чужой'))
  const port = 5890 + (process.pid % 90)
  await new Promise((done) => other.listen(port, done))
  t.after(() => other.close())
  const { root } = folder(SITE)
  const { url, close } = await openNext(root, { bundler: 'turbopack', port, env: process.env })
  t.after(close)
  assert.ok(Number(new URL(url).port) > port)
  assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(), 'чужой')
  await assert.rejects(openNext(root, { bundler: 'turbopack', port, isOnly: true, env: process.env }), /порт \d+ занят другой программой/)
})

test('сайт открывается и по адресам, которые назвали в настройках', async (t) => {
  const here = Object.values(os.networkInterfaces()).flat().find(({ internal, family }) => !internal && family === 'IPv4')?.address
  const { url, page } = await open(t, { 'tasweer.json': JSON.stringify({ ui: 'ui', urls: [{ url: 'cms.example', mode: 'code' }, ...(here ? [{ url: `http://${here}:5173`, mode: 'code' }] : [])] }) })
  assert.deepEqual(JSON.parse(await page('how')).origins, ['cms.example', ...(here ? [here] : [])])
  if (here) assert.match(await (await fetch(`http://${here}:${new URL(url).port}/`, { headers: { accept: 'text/html' } })).text(), /<h1 data-tsv=/)
})

test('страницы находятся и тогда, когда кодом сайта в настройках назван весь проект', async (t) => {
  const inside = Object.fromEntries(Object.entries(SITE).map(([name, text]) => [/^(app|ui)\//.test(name) ? `src/${name}` : name, text]))
  const beside = Object.fromEntries(Object.keys(SITE).filter((name) => /^(app|ui)\//.test(name)).map((name) => [name, null]))
  const { api, page } = await open(t, { ...inside, ...beside, 'tasweer.json': '{ "ui": "src/ui", "src": "." }' })
  const { elements } = await api('model')
  assert.ok(Object.values(elements).some(({ file }) => file === 'src/app/page.jsx'))
  assert.match(await page(), /Чай/)
  assert.deepEqual((await api('pages')).all, ['/', '/shop/:id'])
})

test('когда весь проект это код сайта, собранное из него и открытые файлы к нему не относятся', async (t) => {
  const BLOCK = 'export function Extra() {\n  return <p>Лишнее</p>\n}\n'
  const { root, api, page } = await open(t, { 'out/a.js': BLOCK, 'made/a.js': BLOCK, 'public/widget.js': BLOCK, 'parts/a.js': BLOCK, 'next.config.js': 'module.exports = { distDir: "made/site" }' })
  const locked = path.join(root, 'base')
  fs.mkdirSync(locked, { mode: 0 })
  t.after(() => fs.chmodSync(locked, 0o700))
  const files = new Set(Object.values((await api('model')).elements).map(({ file }) => file))
  assert.deepEqual([...files].sort(), ['app/layout.jsx', 'app/page.jsx', 'app/shop/[id]/page.jsx', 'parts/a.js', 'ui/badge.jsx'])
  assert.match(await page(), /Чай/)
})

test('когда Next не запустился или закончился сам, об этом сказано, и он запускается снова', async (t) => {
  const { url, page, put } = await open(t)
  await page('end').catch(() => {})
  assert.match(await page(), /Чай/)
  put('next.config.js', 'module.exports = { broken: true }')
  await until(async () => /Сайт не запустился[^]*Нет такой настройки/.test(await page()), 'объяснения')
  put('next.config.js', 'module.exports = { basePath: "/shop" }')
  await until(async () => (await fetch(`${url}shop`)).status === 200, 'нового адреса')
})
