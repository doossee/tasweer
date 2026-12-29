import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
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
  for (const [name, text] of Object.entries(files)) put(name, text)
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
    const rules = turbopack ? config.turbopack.rules['*' + path.extname(file)].loaders : (() => { const made = config.webpack({ module: { rules: [] }, plugins: [] }, {}); return made.module.rules.flatMap(({ test, use }) => (test(file) ? use : [])) })()
    return rules.reduceRight((code, { loader, options }) => code.then((code) => new Promise((done, fail) => require(loader).call({ resourcePath: file, getOptions: () => options, addDependency() {}, async: () => (error, made) => (error ? fail(error) : done(made)) }, code))), Promise.resolve(code))
  }
  const read = async (name) => { const file = path.join(dir, name); return own(file, fs.readFileSync(file, 'utf8')) }
  return {
    async prepare() {
      config = await settings.default('dev', dir)
      if (config.broken) throw new Error('Нет такой настройки')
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
      if (at === '/words') return res.end(fs.readFileSync(path.join(dir, 'content/about.md'), 'utf8'))
      if (at !== '/') return res.writeHead(404).end()
      const [layout, page] = [await read('app/layout.jsx'), await read('app/page.jsx')]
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
  const { page, api } = await open(t, { 'tasweer.json': JSON.stringify({ ui: 'ui', data: [{ url: own, paths: ['/api'] }, { url: other, paths: ['/api'] }] }) })
  const posed = (state) => page('data', { cookie: `tasweer-state=${state}` })

  assert.equal(await page('data'), '[{"from":"свой"}]')
  assert.equal(await posed('empty'), '[]')
  assert.match(await posed('error'), /error|Internal/i)
  assert.equal(asked.length, 2, 'ошибка до сервера не доходит')
  // Data that never come: what the server cannot show is told in its place.
  assert.match(await posed('loading'), /Пока данные не придут, сервер не показывает ничего/)
  // In a window of its own the site is as always.
  assert.equal(await page('data', { cookie: 'tasweer-state=empty', 'sec-fetch-dest': 'document' }), '[{"from":"свой"}]')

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

test('когда Next не запустился или закончился сам, об этом сказано, и он запускается снова', async (t) => {
  const { url, page, put } = await open(t)
  await page('end').catch(() => {})
  assert.match(await page(), /Чай/)
  put('next.config.js', 'module.exports = { broken: true }')
  await until(async () => /Сайт не запустился[^]*Нет такой настройки/.test(await page()), 'объяснения')
  put('next.config.js', 'module.exports = { basePath: "/shop" }')
  await until(async () => (await fetch(`${url}shop`)).status === 200, 'нового адреса')
})
