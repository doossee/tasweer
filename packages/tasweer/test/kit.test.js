import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import vm from 'node:vm'
import MagicString from 'magic-string'
import * as compiler from 'svelte/compiler'
import { asked } from '../src/asked.js'
import { isMeant, layAround, layAsk, layerOf, layHere } from '../src/kit/loads.js'
import { pagesOf } from '../src/kit/routes.js'
import { pluginsFor } from '../src/kit.js'
import { parseSource } from '../src/nodes.js'
import { kit } from '../src/platforms/kit.js'
import { platformOf } from '../src/platforms/index.js'
import { addressOf } from '../src/plugin.js'
import { FAILED, rulesOf } from '../src/states.js'
import { readWith } from '../src/sveltefile.js'
import { open, temp } from './site.js'

readWith(compiler)
process.env.TASWEER_OFFLINE = '1'

const folder = (files) => {
  const root = temp('kit')
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  return root
}
const SAYS = '{ "type": "module", "devDependencies": { "@sveltejs/kit": "^3", "svelte": "^5", "vite": "^8" } }'
const install = (packages) => Object.fromEntries(Object.entries(packages).map(([name, version]) => [`node_modules/${name}/package.json`, `{ "name": "${name}", "version": "${version}" }`]))

test('сайт на SvelteKit узнаётся по пакетам и настройкам, и старые версии названы', async () => {
  const kind = (files) => platformOf(folder({ 'package.json': SAYS, ...files }))?.name ?? null
  assert.equal(kind({ 'vite.config.ts': "import { sveltekit } from '@sveltejs/kit/vite'" }), 'sveltekit')
  assert.equal(kind({ 'vite.config.ts': '', 'svelte.config.js': 'export default { kit: {} }' }), 'sveltekit')
  assert.equal(kind({ 'vite.config.ts': "import { ours } from '@tea/config'", 'src/routes/+page.svelte': '' }), 'sveltekit')
  assert.equal(kind({ 'vite.config.ts': "import { svelte } from '@sveltejs/vite-plugin-svelte'", 'src/App.svelte': '' }), 'vite', 'пакет остался от другого времени')
  assert.equal(kind({ 'src/routes/+page.svelte': '' }), null)
  await assert.rejects(kit.check(folder({ 'package.json': SAYS, 'vite.config.ts': '' })), { code: 'install', message: /не установлены зависимости/ })
  const check = (packages) => kit.check(folder({ 'package.json': SAYS, ...install(packages) }))
  await assert.rejects(check({ '@sveltejs/kit': '1.30.4', svelte: '4.2.0', vite: '4.5.0' }), /нужен SvelteKit 2 или новее, а в проекте 1\.30\.4/)
  await assert.rejects(check({ '@sveltejs/kit': '2.8.0', svelte: '4.2.0', vite: '5.4.0' }), /нужен Svelte 5, а в проекте 4\.2\.0/)
  assert.equal((await check({ '@sveltejs/kit': '3.7.0', svelte: '5.63.0', vite: '8.4.6' })).madeWith, 'SvelteKit 3.7.0, Svelte 5.63.0')
})

test('адрес сайта кончается чертой, даже если в его настройках её нет', () => {
  const at = (address) => addressOf({ resolvedUrls: address && { local: [address] } })
  assert.deepEqual([at('http://localhost:5173/shop'), at('http://localhost:5173/'), at(null)], ['http://localhost:5173/shop/', 'http://localhost:5173/', null])
})

test('страницы SvelteKit известны по папкам, а вместе с ними и рамки вокруг', () => {
  const pages = pagesOf(
    [
      '+layout.svelte', '+layout.server.ts', '+error.svelte', '+page.svelte', '+page.server.ts',
      'about/+page.svelte', 'about/Card.svelte',
      '(shop)/+layout.svelte', '(shop)/teas/+page.svelte', '(shop)/teas/+page.ts', '(shop)/teas/[id=integer]/+page.svelte', '(shop)/teas/[id=integer]/+layout@.svelte',
      '(shop)/print/+page@.svelte', '(shop)/cart/pay/+page@(shop).svelte', '(shop)/cart/+layout.svelte',
      '[[lang]]/help/[...path]/+page.svelte', 'smile[x+3a]/+page.svelte', '[from]-[to]/+page.svelte',
      'api/teas/+server.ts', 'data/+page.server.ts', 'notes/+page.svx',
    ],
    { home: 'src/routes', ends: ['.svelte', '.svx'] },
  )
  const at = Object.fromEntries(pages.map((page) => [page.path, page]))
  assert.deepEqual(Object.keys(at).sort(), ['/', '/:from-to', '/about', '/cart/pay', '/help/:path*', '/notes', '/print', '/smile:', '/teas', '/teas/:id'])
  assert.equal(pages[0].path, '/')
  const frame = ['src/routes/+layout.svelte', 'src/routes/+layout.server.ts', 'src/routes/+error.svelte']
  const shop = 'src/routes/(shop)/+layout.svelte'
  assert.deepEqual(at['/'], { path: '/', own: ['src/routes/+page.svelte', 'src/routes/+page.server.ts'], around: frame })
  assert.deepEqual(at['/teas'], { path: '/teas', own: ['src/routes/(shop)/teas/+page.svelte', 'src/routes/(shop)/teas/+page.ts'], around: [shop, ...frame] })
  assert.deepEqual(at['/teas/:id'].around, ['src/routes/(shop)/teas/[id=integer]/+layout@.svelte', ...frame], 'рамка сама выходит из остальных')
  assert.deepEqual(at['/print'].around, frame)
  assert.deepEqual(at['/cart/pay'].around, [shop, ...frame])
  assert.deepEqual(at['/notes'].own, ['src/routes/notes/+page.svx'])
})

test('состояние страницы касается её данных, а не посетителя и меню', () => {
  const files = ['+page.ts', '+page.server.js', 'teas/+layout.server.ts', '[[lang]]/+layout.ts', '+layout.server.ts', '(app)/+layout.ts', '[lang]/+layout.server.ts', 'teas/+server.ts', '+page.svelte', 'teas/data.ts']
  assert.deepEqual(files.map((file) => [file, isMeant(file)]), [
    ['+page.ts', true], ['+page.server.js', true], ['teas/+layout.server.ts', true], ['[[lang]]/+layout.ts', false],
    ['+layout.server.ts', false], ['(app)/+layout.ts', false], ['[lang]/+layout.server.ts', false], ['teas/+server.ts', null], ['+page.svelte', null], ['teas/data.ts', null],
  ])
})

test('вокруг того, что приносит данные, встаёт состояние, как бы это ни было записано', async () => {
  const root = folder({ 'package.json': '{ "type": "module" }', 'from.js': 'export const load = async () => "другой файл"\nexport const get = () => "под именем"\n' })
  const laid = (code, isIts = true) => {
    const s = new MagicString(code)
    layAround(s, { ast: parseSource(code, 'load.ts'), code }, isIts)
    return s.toString()
  }
  globalThis.tasweerLoad = (load, isIts) => async (event) => ['обёрнуто', isIts, await load(event)]
  let n = 0
  const run = async (code, isIts) => {
    const file = path.join(root, `${++n}.js`)
    fs.writeFileSync(file, laid(code, isIts))
    const given = await import(pathToFileURL(file))
    return [await given.load('событие'), Object.keys(given).filter((name) => name !== 'load').sort()]
  }
  assert.deepEqual(await run('export const load = async (event) => event'), [['обёрнуто', true, 'событие'], []])
  assert.deepEqual(await run('export const load = () => 1, ssr = false', false), [['обёрнуто', false, 1], ['ssr']])
  assert.deepEqual(await run('export async function load() {\n  return helper()\n}\nfunction helper() {\n  return 2\n}'), [['обёрнуто', true, 2], []])
  assert.deepEqual((await run('const load = () => 3\nexport { load }'))[0], ['обёрнуто', true, 3])
  assert.deepEqual((await run('const get = () => 4\nexport { get as load }\nexport const prerender = true'))[0], ['обёрнуто', true, 4])
  assert.deepEqual((await run("export { load } from './from.js'"))[0], ['обёрнуто', true, 'другой файл'])
  assert.deepEqual((await run("export { get as load } from './from.js'"))[0], ['обёрнуто', true, 'под именем'])
  // Kit allows a file to give nothing but what it knows, and names that begin like this.
  for (const [, names] of [await run('const load = () => 3\nexport { load }'), await run("export { load } from './from.js'")]) assert.ok(names.every((name) => name.startsWith('_')), names.join())
  assert.match(laid('export const load = (async ({ fetch }) => fetch("/api")) satisfies PageLoad'), /^export const load = \(globalThis\.tasweerLoad \?\? .+\)\(\(async .+ satisfies PageLoad, true\)$/)
  assert.equal(laid('export type { load } from "./types"\nexport const ssr = true'), 'export type { load } from "./types"\nexport const ssr = true')
  delete globalThis.tasweerLoad
  // Without the editor the page is as it was.
  assert.deepEqual((await run('export const load = () => 5'))[0], 5)
})

const AT = 'http://localhost:5173/teas'
/** What a `load` brings when the page is to be like this. */
async function brought(wanted, load, own = async () => Response.json({ items: [1, 2], total: 2, name: 'Чай' })) {
  const told = { wanted, caught: 0 }
  const event = { url: new URL(AT), get secret() { return 'есть' }, fetch: own }
  const found = await layerOf((isIts, run) => run(isIts ? told : null), () => AT, FAILED, rulesOf)(load, true)(event).then((value) => ({ value }), (error) => ({ error: error.message }))
  return { ...found, caught: told.caught, waited: Boolean(told.waited) }
}

test('данные страницы становятся пустыми, не приходят или не дожидаются себя', async () => {
  const load = async ({ fetch, secret }) => ({ secret, own: [1, 2], late: Promise.resolve({ items: [3] }), ...(await (await fetch('/api/teas')).json()) })
  const empty = await brought('empty', load)
  assert.deepEqual([empty.value.secret, empty.value.own, empty.value.items, empty.value.total, empty.value.name], ['есть', [], [], 0, 'Чай'])
  assert.deepEqual(await empty.value.late, { items: [] }, 'и то, что приходит позже')
  assert.ok(empty.caught > 0)

  // An answer of the server is one that the page may know what to do with.
  const failed = await brought('error', async ({ fetch }) => ({ status: (await fetch('/api/teas')).status }))
  assert.deepEqual(failed, { value: { status: 500 }, caught: 1, waited: false })
  assert.equal((await brought('error', async () => ({ rows: 'из базы' }))).error, FAILED.message)

  const waiting = await brought('loading', load)
  assert.equal(await Promise.race([waiting.value.late, new Promise((done) => setTimeout(done, 20, 'ждёт'))]), 'ждёт')
  assert.deepEqual([waiting.value.items, waiting.waited], [[1, 2], false], 'то, чего страница ждёт сама, на месте')
  assert.deepEqual(await brought('loading', async () => ({ items: [1] })), { value: { items: [1] }, caught: 0, waited: true })
  assert.deepEqual((await brought(undefined, async () => [1])).value, [1])
})

test('ответ, у которого Kit запрещает спрашивать лишнее, всё равно становится пустым', async () => {
  const own = async () => {
    const answer = Response.json({ items: [1] })
    const headers = { get: (name) => { throw new Error(`Заголовок ${name} не передаётся`) } }
    return new Proxy(answer, { get: (all, name) => (name === 'headers' ? headers : typeof all[name] === 'function' ? all[name].bind(all) : all[name]) })
  }
  const read = async ({ fetch }) => {
    const answer = await fetch('/api/teas')
    return { copy: await answer.clone().json(), text: await answer.clone().text(), ok: answer.ok }
  }
  assert.deepEqual((await brought('empty', read, own)).value, { copy: { items: [] }, text: '{"items":[]}', ok: true })
  assert.deepEqual((await brought('empty', async ({ fetch }) => (await fetch('/api/teas')).status, async () => new Response('нет', { status: 404 }))).value, 404)
  // Without the visitor there would be a sign-in page.
  assert.deepEqual((await brought('error', async ({ fetch }) => [(await fetch('/api/auth/me')).status, (await fetch('/api/teas')).status])).value, [200, 500])
})

test('то, что сайт спрашивает у себя, может прийти с другого сервера', async (t) => {
  const { fetch: was, tasweerLoad, tasweerAsk } = globalThis
  t.after(() => Object.assign(globalThis, { fetch: was, tasweerLoad, tasweerAsk }))
  const got = []
  globalThis.fetch = async (input, init) => (got.push([String(input.url ?? input), init?.headers?.get('cookie')]), 'снаружи')
  layHere()
  const code = layAsk('export function create_fetch({ event }) {\n  return (input) => `сам Kit: ${input}, ${event}`\n}\n')
  const context = vm.createContext({ globalThis })
  const made = new vm.Script(`${code.replace('export const create_fetch', 'var create_fetch')}`)
  made.runInContext(context)
  const ask = (about, ...args) => asked.run(about, () => context.create_fetch({ event: 'событие' })(...args))
  const about = { source: { url: 'https://stage.tea.ru', paths: ['/api'] }, base: '/shop', at: 'http://localhost:5173/shop/teas', cookie: 'a=1' }
  assert.equal(await ask(about, '/shop/api/teas'), 'снаружи')
  assert.equal(await ask(about, 'http://localhost:5173/api/teas', { headers: { cookie: 'b=2' } }), 'снаружи')
  assert.deepEqual(got, [['http://localhost:5173/shop/api/teas', 'a=1'], ['http://localhost:5173/api/teas', 'b=2']])
  for (const address of ['/shop/teas.json', 'https://api.tea.ru/api/teas']) assert.equal(await ask(about, address), `сам Kit: ${address}, событие`)
  assert.equal(await ask({ at: AT }, '/api/teas'), 'сам Kit: /api/teas, событие')
  // Nobody has asked for a page.
  assert.equal(context.create_fetch({ event: 1 })('/api'), 'сам Kit: /api, 1')
})

const LAYOUT = '<script>\n  let { children } = $props()\n</script>\n\n<header>Лавка</header>\n<main>{@render children()}</main>\n'
const PAGE = '<script>\n  let { data } = $props()\n</script>\n\n<h1 class="text-xl">Товары</h1>\n<p>{data.slogan}</p>\n<ul>{#each data.items as item}<li>{item}</li>{/each}</ul>\n'
const DATA = "export const load = async () => ({ slogan: 'Чай с утра', items: ['Чашка', 'Чайник'] })\n"

/** As much of SvelteKit as matters here: it tells its settings, and answers for the pages from inside of Vite. */
function small(root) {
  const at = (...parts) => path.join(root, 'src', ...parts)
  return {
    name: 'vite-plugin-sveltekit-setup',
    api: { options: { files: { src: at(), routes: at('routes'), lib: at('lib'), assets: path.join(root, 'static') }, extensions: ['.svelte'] } },
    transform(code, id, options) {
      if (!id.split('?')[0].endsWith('.svelte')) return
      return compiler.compile(code, { filename: id, dev: true, css: 'injected', generate: options?.ssr ? 'server' : 'client' }).js
    },
    config: () => ({ resolve: { alias: { $lib: at('lib') } } }),
    configureServer: (server) => () => server.middlewares.use(async (req, res, next) => {
      const { pathname } = new URL(req.originalUrl, 'http://localhost')
      const [folder, isData] = [pathname.replace(/\/__data\.json$|\/$/, ''), pathname.endsWith('/__data.json')]
      if (!fs.existsSync(at('routes', folder, '+page.svelte'))) return next()
      try {
        const { load } = await server.ssrLoadModule(`/src/routes${folder}/+page.server.js`)
        const data = await load({ fetch, url: new URL(pathname, 'http://localhost') })
        res.setHeader('content-type', isData ? 'application/json' : 'text/html')
        if (isData) return res.end(JSON.stringify(data))
        const [{ default: Page }, { render }] = [await server.ssrLoadModule(`/src/routes${folder}/+page.svelte`), await server.ssrLoadModule('/src/render.js')]
        res.end(`<!doctype html><html><head><title>Лавка</title></head><body>${render(Page, { props: { data } }).body}</body></html>`)
      } catch (error) {
        res.statusCode = 500
        res.setHeader('content-type', 'text/html')
        res.end(`<!doctype html><html><head></head><body>${error.message}</body></html>`)
      }
    }),
  }
}

async function site(t, files = {}) {
  /** What the server does when a page says something. */
  const heard = {}
  const ear = {
    name: 'ear',
    enforce: 'pre',
    configureServer({ ws }) {
      const { on } = ws
      ws.on = (event, run) => ((heard[event] = run), on.call(ws, event, run))
    },
  }
  const made = await open('', {
    files: { 'package.json': SAYS, 'src/Page.tsx': '', 'src/routes/+layout.svelte': LAYOUT, 'src/routes/+page.svelte': PAGE, 'src/routes/+page.server.js': DATA, 'src/render.js': "export { render } from 'svelte/server'", ...files },
    pluginsFor(root) {
      fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true })
      fs.symlinkSync(path.join(import.meta.dirname, '../../../node_modules/svelte'), path.join(root, 'node_modules/svelte'))
      return [ear, ...pluginsFor(root), small(root)]
    },
  })
  t.after(() => made.close())
  const sent = []
  const { send } = made.server.ws
  made.server.ws.send = (...args) => (sent.push(args[0]), send.apply(made.server.ws, args))
  const page = async (at = '/', headers = {}) => (await fetch(made.url + at, { headers: { accept: 'text/html', 'sec-fetch-dest': 'iframe', ...headers } })).text()
  const state = (value) => ({ cookie: `tasweer-state-${new URL(made.url).port}=${value}` })
  return { ...made, page, state, heard, reloads: () => sent.filter((one) => one?.type === 'full-reload').length }
}

test('страница SvelteKit приходит с редактором, с метками и с черновиками', async (t) => {
  const { page, call, id, root } = await site(t)
  const model = await call('model')
  assert.equal(model.platform, 'sveltekit')
  const before = await page()
  assert.match(before, /^<!doctype html><html><head><script>window\.tasweerTurn = 0<\/script>/)
  assert.match(before, /window\.tasweerMarks = true/)
  assert.match(before, /<h1[^>]* data-tsv="src\/routes\/\+page\.svelte:5:1"[^>]*>Товары<\/h1>/)
  assert.match(before, /<li[^>]*>Чашка<\/li>/)
  await call('edit', { edit: { type: 'text', id: id('h1'), index: 0, value: 'Весь чай' } })
  const after = await page()
  assert.match(after, />Весь чай<\/h1>/)
  assert.notEqual(after.match(/tasweerTurn = (\d+)/)[1], '0', 'страница знает, какие правки в ней уже есть')
  assert.equal(fs.readFileSync(path.join(root, 'src/routes/+page.svelte'), 'utf8'), PAGE)
})

test('правка данных, которые есть только на сервере, видна сразу', async (t) => {
  const { page, call, reloads } = await site(t)
  assert.match(await page(), /Чай с утра/)
  const { literals } = await call('words', { text: 'Чай с утра' })
  const [{ file, index }] = literals
  assert.equal(file, 'src/routes/+page.server.js')
  const was = reloads()
  await call('edit', { edit: { type: 'literal', file, index, was: 'Чай с утра', value: 'Чай до вечера' } })
  assert.ok(reloads() > was, 'в браузере этого файла нет, поэтому страница берётся заново')
  assert.match(await page(), /Чай до вечера/)
})

test('страница SvelteKit показывается без данных и с ошибкой, и её данные тоже', async (t) => {
  const { page, state, url } = await site(t)
  const empty = await page('/', state('empty'))
  assert.match(empty, /Чай с утра/)
  assert.doesNotMatch(empty, /<li/)
  assert.match(empty, /tasweerState\.caught \+= 1/)
  assert.match(await page('/', state('error')), new RegExp(FAILED.message))
  assert.match(await page('/', state('loading')), /tasweerState\.waited = true/)
  assert.match(await page(), /Чашка/)
  const data = async (headers) => (await fetch(`${url}/__data.json`, { headers })).json()
  assert.deepEqual((await data({ 'x-tasweer-state': 'empty' })).items, [])
  assert.deepEqual((await data({})).items, ['Чашка', 'Чайник'])
})

test('компонент приходит на страницу так, как его подключил бы сам проект', async (t) => {
  const files = {
    'src/routes/about/+page.svelte': '<h1>О нас</h1>\n<p>Чай</p>\n', 'src/routes/about/+page.server.js': 'export const load = async () => ({})\n',
    'src/lib/ui/badge/badge.svelte': '<script lang="ts">\n  let { children } = $props()\n</script>\n\n<span class="rounded px-2">{@render children?.()}</span>\n',
    'src/lib/ui/badge/index.ts': "export { default as Badge } from './badge.svelte'\n",
    'src/routes/+page.svelte': PAGE.replace('<script>', '<script lang="ts">'), 'src/routes/+layout.svelte': LAYOUT.replace('<script>', '<script lang="ts">'),
  }
  const { page, call } = await site(t, files)
  const { elements } = await call('model')
  const heading = Object.values(elements).find((e) => e.tag === 'h1' && e.file.includes('about')).id
  await call('edit', { edit: { type: 'insert', componentKey: 'src/lib/ui/badge/badge.svelte#Badge', place: { after: heading } } })
  const { files: changed } = await call('diff')
  const [code] = changed.map(({ patch }) => patch.split('\n').filter((line) => /^\+/.test(line)).map((line) => line.slice(1)).join('\n'))
  assert.match(code, /^<script lang="ts">\n {2}import \{ Badge \} from '\$lib\/ui\/badge\/index\.js'\n<\/script>\n\n<Badge>.*<\/Badge>$/)
  assert.match(await page('/about'), /<span[^>]*rounded px-2/)
})

test('страница, собранная до последней правки, берётся заново', async (t) => {
  const { page, call, id, heard } = await site(t)
  /** The page says which edits it was made with, as soon as it can hear of the next ones. */
  const says = async (html) => {
    const got = []
    await heard['tasweer:here']({ turn: Number(html.match(/tasweerTurn = (\d+)/)[1]) }, { send: ({ type }) => got.push(type) })
    return got
  }
  const old = await page()
  assert.deepEqual(await says(old), [])
  await call('edit', { edit: { type: 'text', id: id('h1'), index: 0, value: 'Весь чай' } })
  assert.deepEqual(await says(old), ['full-reload'])
  assert.deepEqual(await says(await page()), [])
})
