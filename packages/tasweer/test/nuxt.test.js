import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { test } from 'node:test'
import { createServer } from 'vite'
import { findApps, otherIn } from '../src/apps.js'
import { aside, built } from '../src/aside.js'
import { StartError } from '../src/errors.js'
import { moduleFor } from '../src/nuxt.js'
import { nuxt, srcOf } from '../src/platforms/nuxt.js'
import { platformOf } from '../src/platforms/index.js'
import { temp } from './site.js'

process.env.TASWEER_OFFLINE = '1'

/** A folder with these files. */
function folder(files) {
  const root = temp('nuxt')
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  for (const [name, text] of Object.entries(files)) put(name, text)
  return { root, put }
}
const SAYS = '{ "type": "module", "dependencies": { "nuxt": "^4" } }'

test('сайт на Nuxt узнаётся по настройкам и по папкам, а не по одному названию среди пакетов', () => {
  const kind = (files) => platformOf(folder(files).root)?.name ?? null
  assert.equal(kind({ 'nuxt.config.ts': '', 'vite.config.ts': '' }), 'nuxt')
  assert.equal(kind({ 'package.json': SAYS, 'app/app.vue': '' }), 'nuxt')
  assert.equal(kind({ 'package.json': SAYS, 'pages/index.vue': '' }), 'nuxt')
  assert.equal(kind({ 'package.json': SAYS, 'src/module.ts': '' }), null)
  const { root } = folder({ 'package.json': SAYS, 'sites/tea/nuxt.config.ts': '', 'sites/shop/vite.config.js': '' })
  assert.deepEqual(findApps(root).map((dir) => path.relative(root, dir)).sort(), ['sites/shop', 'sites/tea'])
  assert.match(otherIn(root), /^нет проекта, .+ React, Vue 3 и Svelte 5 .+, Next\.js 15 или новее, Nuxt 3 или новее, React Native с Expo 54 или новее, Flutter 3\.\d+ или новее\.$/)
  assert.match(otherIn(folder({ 'package.json': '{ "dependencies": { "astro": "6" } }' }).root), /^проект на Astro, а его Tasweer пока не открывает\. Подходят /)
})

test('без установленных пакетов или со старым Nuxt сайт не открывается, и сказано почему', async () => {
  const { root, put } = folder({ 'nuxt.config.ts': '', 'package.json': SAYS })
  await assert.rejects(nuxt.check(root), { code: 'install', message: /не установлены зависимости/ })
  put('node_modules/nuxt/package.json', '{ "version": "2.18.1" }')
  await assert.rejects(nuxt.check(root), /нужен Nuxt 3 или новее, а в проекте 2\.18\.1/)
  put('node_modules/nuxt/package.json', '{ "version": "4.7.1" }')
  put('node_modules/tailwindcss/package.json', '{ "version": "4.3.5" }')
  const found = await nuxt.check(root)
  assert.deepEqual([found.madeWith, found.tailwind.version], ['Nuxt 4.7.1', '4.3.5'])
})

test('что собрано для редактора, лежит там, куда не смотрят ни git, ни проверки кода', () => {
  const { root } = folder({ 'package.json': SAYS })
  assert.equal(path.relative(root, built(root, 'nuxt')), 'node_modules/.cache/tasweer/nuxt')
  assert.equal(path.relative(root, aside(root, 'files')), '.tasweer/files')
  assert.equal(fs.readFileSync(path.join(root, '.tasweer/.gitignore'), 'utf8'), '*\n')
  for (const dir of [built(root, 'nuxt'), aside(root, 'files')]) assert.equal(fs.existsSync(dir), true)
})

test('код сайта лежит там, где его держит Nuxt, а со слоями это весь проект', () => {
  const at = (srcDir, ...layers) => srcOf({ srcDir, _layers: layers.map((dir) => ({ cwd: dir, config: { rootDir: dir } })) }, '/site')
  assert.equal(at('/site/app', '/site'), 'app')
  assert.equal(at('/site', '/site'), '.')
  assert.equal(at('/site/app', '/site', '/site/layers/base'), '.')
  assert.equal(at('/site/app', '/site', '/site/node_modules/theme', '/elsewhere'), 'app')
})

/** Enough of the plugin of Vue for a server: what comes out tells what has gone in. */
const vue = { name: 'vue', transform: (code, id) => (id.endsWith('.vue') ? { code: `export default ${JSON.stringify(code)}`, map: null } : undefined) }

/** A site that Nuxt would start, but for Nuxt itself: what a module sees of it, a server with its pages, and Vite with their modules. */
async function start(t, files, { pages = [], components = [], ...given } = {}) {
  const { root } = folder({ 'package.json': SAYS, 'nuxt.config.ts': '', ...files })
  const full = (file) => path.join(root, file)
  const hooks = new Map()
  const call = async (name, ...args) => {
    for (const fn of hooks.get(name) ?? []) await fn(...args)
  }
  const site = {
    options: { srcDir: full('app'), buildDir: full('.tasweer/nuxt'), builder: '@nuxt/vite-builder', app: { baseURL: '/shop/' }, dir: { public: '../public' }, vite: {}, serverHandlers: [], ...given },
    apps: { default: { mainComponent: full('app/app.vue'), layouts: { default: { file: full('app/layouts/default.vue') } } } },
    hook: (name, fn) => hooks.set(name, [...(hooks.get(name) ?? []), fn]),
  }
  const module = moduleFor(root)
  module({}, site)
  const list = []
  await call('components:extend', list)
  list.push(...components.map(([pascalName, file]) => ({ pascalName, filePath: path.resolve(root, file), export: 'default' })))
  await call('pages:extend', pages)
  await call('nitro:init')
  const vite = await createServer({ root: full('app'), base: '/shop/_nuxt/', configFile: false, logLevel: 'silent', plugins: [vue, ...site.options.vite.plugins], server: { middlewareMode: true, ws: false, hmr: false }, optimizeDeps: { noDiscovery: true } })
  const asked = []
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/shop/_nuxt/')) return vite.middlewares(req, res)
    asked.push(req)
    res.writeHead(200, { 'content-type': 'text/html;charset=utf-8' }).end('<!DOCTYPE html><html><head></head><body><div id="__nuxt"></div></body></html>')
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}`
  await call('listen', server, { url: `${url}/` })
  await call('build:done')
  t.after(async () => {
    await call('close')
    await vite.close()
    server.close()
  })
  const read = (at, headers) => fetch(`${url}/shop/${at}`, { headers }).then((answer) => answer.text())
  return {
    root, site, module, vite, url, asked, pages, call,
    page: (at = '') => read(at, { accept: 'text/html' }),
    code: (file) => read(`_nuxt/${file}`),
    has: (file) => fs.existsSync(full(file)),
    ask: async (name, body) => {
      const answer = await fetch(`${url}/shop/__tasweer/${name}`, body && { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body: JSON.stringify(body) })
      const data = await answer.json()
      if (!answer.ok) throw new Error(data.error)
      return data
    },
  }
}

const SITE = {
  'app/app.vue': '<template>\n  <NuxtLayout><NuxtPage /></NuxtLayout>\n</template>\n',
  'app/layouts/default.vue': '<template>\n  <div><AppHeader /><slot /></div>\n</template>\n',
  'app/pages/index.vue': '<template>\n  <main>\n    <h1 class="text-xl">Чай</h1>\n    <LazyTeaList />\n  </main>\n</template>\n',
  'app/pages/teas/[id].vue': '<template>\n  <p>Сорт</p>\n</template>\n',
  'app/components/AppHeader.vue': '<template>\n  <header>Чайная</header>\n</template>\n',
  'app/components/TeaList.vue': '<template>\n  <ul><li>Сенча</li></ul>\n</template>\n',
  'app/components/ui/Button.vue': '<script setup lang="ts">\ndefineProps<{ size?: "sm" | "lg" }>()\n</script>\n\n<template>\n  <button class="rounded-md px-4"><slot /></button>\n</template>\n',
  'app/components/ui/Card.vue': '<template>\n  <div class="rounded-xl border p-4"><slot /></div>\n</template>\n',
}
const COMPONENTS = [['AppHeader', 'app/components/AppHeader.vue'], ['TeaList', 'app/components/TeaList.vue'], ['UiButton', 'app/components/ui/Button.vue'], ['UiCard', 'app/components/ui/Card.vue'], ['NuxtLink', 'node_modules/nuxt/link.js'], ['Told', '../elsewhere/Told.vue']]
const pagesIn = (root) => [
  { path: '/', file: path.join(root, 'app/pages/index.vue') },
  { path: '/teas/:id()', file: path.join(root, 'app/pages/teas/[id].vue') },
]

test('сайт на Nuxt правится на странице: редактор знает его компоненты и страницы', async (t) => {
  const pages = []
  const site = await start(t, SITE, { components: COMPONENTS, pages })
  // Nuxt tells of its pages again whenever a file comes or goes.
  await site.call('pages:extend', pages.splice(0, pages.length, ...pagesIn(site.root)) && pages)
  assert.equal(site.module.address, `${site.url}/shop/`)
  const model = await site.ask('model')
  assert.deepEqual([model.platform, model.project.url], ['nuxt', `${site.url}/shop/`])
  const by = (tag, file = 'index') => Object.values(model.elements).find((e) => e.tag === tag && e.file.includes(file))
  assert.equal(by('LazyTeaList').component, 'app/components/TeaList.vue#TeaList')
  assert.equal(by('AppHeader', 'default').component, 'app/components/AppHeader.vue#AppHeader')

  // A component that every file has under a name of its own comes without an import.
  const { edits } = await site.ask('edit', { edit: { type: 'insert', componentKey: 'app/components/ui/Button.vue#Button', place: { after: by('h1').id } } })
  await site.ask('edit', { edit: { type: 'text', id: by('h1').id, index: 0, value: 'Свежий чай' } })
  const [{ patch }] = (await site.ask('diff')).files
  assert.match(patch, /\+ +<h1 class="text-xl">Свежий чай<\/h1>\n\+ +<UiButton size="sm">.*<\/UiButton>/)
  assert.doesNotMatch(patch, /import|script/)
  assert.equal(edits.length, 1)
  assert.match(await site.code('pages/index.vue'), /Свежий чай/)

  assert.deepEqual((await site.ask('pages', {})).pages, ['/', '/teas/:id'])
  assert.deepEqual((await site.ask('pages', { file: 'app/components/TeaList.vue' })).pages, ['/'])
  assert.deepEqual((await site.ask('pages', { file: 'app/components/AppHeader.vue' })).pages.sort(), ['/', '/teas/:id'])

  // The page has the scripts of the editor, and the module of the drafts comes from Vite.
  const [, address] = (await site.page()).match(/<head>[^]*src="([^"]+tasweer-page[^"]*)"/)
  assert.equal((await fetch(site.url + address)).status, 200)
  await site.ask('apply', {})
  assert.match(fs.readFileSync(path.join(site.root, 'app/pages/index.vue'), 'utf8'), /Свежий чай<\/h1>\n +<UiButton /)
})

test('компоненты стоят на пустой странице сайта, которую делает браузер', async (t) => {
  const pages = []
  const site = await start(t, SITE, { pages })
  assert.deepEqual(pages, [])
  pages.push(...pagesIn(site.root))
  await site.call('pages:extend', pages)
  assert.deepEqual(pages.slice(2).map(({ path: at, meta }) => [at, meta]), [['/__tasweer/stage', { layout: false }]])
  assert.match(fs.readFileSync(pages[2].file, 'utf8'), /^import \{ h \} from 'vue'/)
  assert.match(await site.page('__tasweer/stage'), /<head>.*tasweer-stage-inside/)
  assert.equal(site.asked.at(-1).headers['x-nuxt-no-ssr'], '1')
  await site.page()
  assert.equal(site.asked.at(-1).headers['x-nuxt-no-ssr'], undefined)
  // Nuxt does not know such a page by the header alone.
  const { default: leave } = await import(site.site.options.serverHandlers[0].handler)
  const event = (headers) => ({ node: { req: { headers } }, context: {} })
  const [bare, plain] = [event({ 'x-nuxt-no-ssr': '1' }), event({})]
  leave(bare)
  leave(plain)
  const web = { req: new Request('http://localhost', { headers: { 'x-nuxt-no-ssr': '1' } }), context: { nuxt: { own: true } } }
  leave(web)
  assert.deepEqual([bare.context, plain.context, web.context], [{ nuxt: { noSSR: true } }, {}, { nuxt: { own: true, noSSR: true } }])
})

test('у сайта из одной страницы её адрес – корень', async (t) => {
  const site = await start(t, { 'app/app.vue': '<template>\n  <main><h1>Чай</h1></main>\n</template>\n' })
  assert.deepEqual([site.pages, (await site.ask('pages', {})).pages], [[], ['/']])
})

test('вложенные страницы получают адреса целиком', async (t) => {
  const root = {}
  const file = (name) => path.join(root.dir, 'app/pages', name)
  const site = await start(t, { ...SITE, 'app/pages/docs.vue': '<template><NuxtPage /></template>', 'app/pages/docs/index.vue': '<template><p>Начало</p></template>', 'app/pages/docs/[...slug].vue': '<template><p>Статья</p></template>', 'app/pages/me.vue': '<template><NuxtPage /></template>', 'app/pages/me/[[tab]].vue': '<template><p>Вкладка</p></template>' })
  root.dir = site.root
  await site.call('pages:extend', site.pages)
  site.pages.push(
    { path: '/docs', file: file('docs.vue'), children: [{ path: '', file: file('docs/index.vue') }, { path: ':slug(.*)*', file: file('docs/[...slug].vue') }] },
    { path: '/me', file: file('me.vue'), children: [{ path: ':tab?', file: file('me/[[tab]].vue') }] },
    { path: '/old', redirect: '/docs' },
  )
  const { pages } = await site.ask('pages', {})
  assert.deepEqual(pages.sort(), ['/docs', '/docs/:slug*', '/me'])
  assert.deepEqual((await site.ask('pages', { file: 'app/pages/docs/[...slug].vue' })).pages, ['/docs/:slug*'])
})

test('модуль Tailwind 3 узнаёт о классах из черновиков, а чужой сборщик назван', async (t) => {
  const site = await start(t, SITE, { pages: [] })
  assert.equal((await site.ask('model')).theme.on, false)
  for (const content of [['./a.vue'], { files: ['./a.vue'] }]) {
    const config = { content }
    await site.call('tailwindcss:config', config)
    const files = Array.isArray(config.content) ? config.content : config.content.files
    assert.deepEqual([files[0], path.relative(site.root, files[1])], ['./a.vue', 'node_modules/.cache/tasweer/tasweer-classes.txt'])
  }
  assert.equal((await site.ask('model')).theme.on, true)
  const [heading] = Object.values((await site.ask('model')).elements).filter((e) => e.tag === 'h1')
  await site.ask('edit', { edit: { type: 'class', id: heading.id, target: heading.className.target, changes: { rounded: 'rounded-3xl' } } })
  assert.match(fs.readFileSync(path.join(site.root, 'node_modules/.cache/tasweer/tasweer-classes.txt'), 'utf8'), /rounded-3xl/)

  const module = moduleFor(site.root)
  assert.throws(() => module({}, { options: { builder: '@nuxt/rspack-builder' } }), /@nuxt\/rspack-builder, а Tasweer умеет открывать Nuxt только с Vite/)
  assert.ok(module.failure instanceof StartError)
})

test('страницы, которые Nuxt делает сам, узнают о правке, а редактор не слышит самого себя', async (t) => {
  const site = await start(t, SITE, { components: COMPONENTS })
  const heard = []
  site.vite.watcher.on('all', (event, file) => heard.push([event, path.relative(site.root, file)]))
  const model = await site.ask('model')
  const heading = Object.values(model.elements).find((e) => e.tag === 'h1')
  await site.code('pages/index.vue')
  await site.ask('edit', { edit: { type: 'text', id: heading.id, index: 0, value: 'Свежий чай' } })
  assert.deepEqual(heard, [['change', 'app/pages/index.vue']])
  assert.equal((await site.ask('model')).edits.length, 1)
})
