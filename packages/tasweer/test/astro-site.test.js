// The way of a page of Astro from the server to the browser. Astro itself is not here: a server of Vite with pages stands in for it.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { createServer } from 'vite'
import { settingsFor } from '../src/astro.js'
import { writtenIn } from '../src/config.js'
import { astro } from '../src/platforms/astro.js'
import { platformOf } from '../src/platforms/index.js'
import { call } from '../src/registry.js'
import { temp } from './site.js'

process.env.TASWEER_OFFLINE = '1'

const PAGE = `---
const teas = await fetch(Astro.site + 'teas.json').then((answer) => answer.json())
---

<html>
  <head><title>Лавка</title></head>
  <body>
    <h1 class="text-xl">Чай</h1>
    <p>{teas.join()}</p>
  </body>
</html>
`
const ABOUT = `---
import { readFileSync } from 'node:fs'
const words = readFileSync('ROOT/src/content/about.md', 'utf8')
---

<main>{words}</main>
`

/** As much of the compiler of Astro as matters here: a component is a function that gives its text. */
const compiled = (code) => {
  const [, front, html] = code.match(/^---\n([^]*?)---\n\s*([^]*)$/)
  const taken = front.match(/^import .*$/gm)?.join('\n') ?? ''
  return `${taken}\nexport default async (Astro) => {\n${front.replace(/^import .*$/gm, '')}\nreturn \`${html.replace(STYLED, '').replace(/[`\\]/g, '\\$&').replace(/\{/g, '${')}\`\n}`
}
const STYLED = /<style>([^]*?)<\/style>/g
const stylesIn = (code) => [...code.matchAll(STYLED)].map(([, css]) => css)

/** A site of the project that is made for a test, the way Astro starts one. */
async function open(t, settled = {}, files = {}) {
  const root = temp('astro')
  for (const [file, text] of Object.entries({
    'package.json': '{ "type": "module", "dependencies": { "astro": "^7" } }',
    'src/pages/index.astro': PAGE,
    'src/pages/about.astro': ABOUT.replace('ROOT', root),
    'src/content/about.md': 'Мы везём чай с 2020 года.\n',
    ...files,
  })) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  const far = http.createServer((req, res) => res.setHeader('content-type', 'application/json').end('["Улун","Пуэр"]'))
  await new Promise((done) => far.listen(0, '127.0.0.1', done))

  const { settings, address } = settingsFor(root)
  const config = {
    base: '/', trailingSlash: 'ignore', image: { endpoint: { route: '/_image' } }, srcDir: pathToFileURL(`${root}/src/`), publicDir: pathToFileURL(`${root}/public/`),
    ...settled,
  }
  const routes = ['index', 'about'].map((name) => ({ type: 'page', origin: 'project', pattern: name === 'index' ? '/' : `/${name}`, entrypoint: `src/pages/${name}.astro` }))
  const injected = []
  for (const { hooks } of settings.integrations) {
    hooks['astro:config:setup']({ config, injectRoute: (route) => injected.push(route) })
    hooks['astro:config:done']({ config })
    hooks['astro:routes:resolved']({ routes })
  }
  const site = `http://127.0.0.1:${far.address().port}/`
  /** The styles of a file are those of its last compilation. Astro does it anew by itself, from what is on the disk, when nothing but them has changed there. */
  const styles = new Map()
  const astro = {
    name: 'astro',
    load(id) {
      const [file, n] = id.split('?astro&type=style&index=')
      return n && styles.get(file)[parseInt(n)]
    },
    async handleHotUpdate({ file, modules, read, server }) {
      if (!styles.has(file)) return
      const code = await read()
      // Meanwhile somebody may ask for the page.
      await server.environments.ssr.transformRequest(file)
      styles.set(file, stylesIn(code))
      return modules.filter((mod) => mod.id?.includes('type=style'))
    },
    transform(code, id) {
      if (!id.endsWith('.astro')) return
      if (this.environment.name !== 'client') styles.set(id, stylesIn(code))
      return { code: compiled(code), map: null }
    },
    configureServer: (server) => () =>
      void server.middlewares.use(async (req, res, next) => {
        const [route] = req.url.replace(config.base.replace(/\/$/, ''), '').split('?')
        const name = { '/': 'index', '/_server-islands/Teas': 'index', '/about': 'about', '/about/': 'about' }[route]
        if (!name) return next()
        const { default: draw } = await server.ssrLoadModule(`/src/pages/${name}.astro`)
        res.setHeader('content-type', 'text/html').end(await draw({ site }).catch((error) => `<p>${error.message}</p>`))
      }),
  }
  const server = await createServer({
    root, configFile: false, logLevel: 'silent', appType: 'custom', plugins: [...settings.vite.plugins, astro], cacheDir: settings.vite.cacheDir,
    server: { port: 0, host: '127.0.0.1' }, optimizeDeps: { noDiscovery: true },
  })
  await server.listen()
  t.after(async () => {
    far.close()
    await server.close()
  })
  /** What the pages are told. */
  const told = []
  const { send } = server.ws
  server.ws.send = (...said) => (told.push(said[0]), send.apply(server.ws, said))
  const url = `http://127.0.0.1:${server.httpServer.address().port}`
  const get = (at, headers = {}) => fetch(url + at, { headers, redirect: 'manual' })
  return {
    root, url, get, told, injected, address,
    text: async (at, headers) => (await get(at, headers)).text(),
    ask: (name, body) => call(url + config.base, name, { body }),
    async heard(name) {
      for (let i = 0; i < 200 && !told.includes(name); i++) await new Promise((done) => setTimeout(done, 10))
      return told.includes(name)
    },
  }
}
const HTML = { accept: 'text/html' }

test('сайт на Astro узнаётся среди других, а без пакетов или со старым Astro не открывается', async () => {
  const folder = (files) => {
    const root = temp('kind')
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      fs.writeFileSync(path.join(root, file), text)
    }
    return root
  }
  const says = (packages, scripts = {}) => ({ 'package.json': JSON.stringify({ dependencies: packages, scripts }) })
  const kind = (files) => platformOf(folder(files))?.name ?? null
  assert.equal(kind({ ...says({ astro: '^7' }), 'astro.config.mjs': '' }), 'astro')
  // It may do without any settings, and have those of Vite for its tests.
  assert.equal(kind({ ...says({ astro: '^7', react: '^19' }, { dev: 'astro dev', test: 'vitest' }), 'src/pages/index.astro': '', 'vite.config.ts': '' }), 'astro')
  assert.equal(kind({ ...says({ astro: '^7' }), 'index.ts': '' }), null)
  assert.equal(kind({ ...says({ astro: '^7', vite: '^8' }, { dev: 'vite', docs: 'astro dev' }), 'astro.config.mjs': '', 'vite.config.ts': '' }), 'vite')
  // Its own files are the ones to write in, whatever else it can show.
  const root = folder({ ...says({ astro: '^7', react: '^19', vue: '^3' }), 'astro.config.ts': '' })
  assert.equal(writtenIn(root), 'astro')

  await assert.rejects(astro.check(root), { code: 'install', message: /не установлены зависимости/ })
  const put = (name, version) => {
    fs.mkdirSync(path.join(root, 'node_modules', name), { recursive: true })
    fs.writeFileSync(path.join(root, 'node_modules', name, 'package.json'), JSON.stringify({ version }))
  }
  put('astro', '4.16.0')
  await assert.rejects(astro.check(root), /нужен Astro 5 или новее, а в проекте 4\.16\.0/)
  put('astro', '7.5.4')
  put('tailwindcss', '4.3.5')
  const found = await astro.check(root)
  assert.deepEqual([found.madeWith, found.tailwind.version], ['Astro 7.5.4', '4.3.5'])
})

test('страница Astro приходит с метками и помнит, из чего она сделана', async (t) => {
  const { text, ask, heard, root, injected } = await open(t)
  const page = await text('/', HTML)
  assert.match(page, /<h1 class="text-xl" data-tsv="src\/pages\/index\.astro:8:5">Чай<\/h1>|<h1 data-tsv="src\/pages\/index\.astro:8:5" class="text-xl">Чай<\/h1>/)
  assert.match(page, /<head><script data-tasweer="">[^]*virtual:tasweer-patch/)
  assert.match(page, /tasweerMade[^]*\}\)\(1\)<\/script>$/)
  // The text of the page is without anything of the editor.
  const own = await text('/__tasweer/text/?1')
  assert.match(own, /^<html[^>]*>\s*<head[^>]*><title[^>]*>Лавка/)
  assert.doesNotMatch(own, /data-tasweer/)
  assert.equal((await text('/__tasweer/text/')).trim(), own.trim())
  assert.match(await text('/@id/__x00__virtual:tasweer-patch'), /start\(import\.meta\.hot, \{"news":"tasweer:page"/)

  const { elements } = await ask('model')
  const { id } = Object.values(elements).find(({ tag }) => tag === 'h1')
  await ask('edit', { edit: { type: 'text', id, index: 0, value: 'Кофе' } })
  assert.ok(await heard('tasweer:page'), 'страница узнаёт, что сервер сделал бы её теперь иначе')
  assert.match(await text('/__tasweer/text/'), /Кофе/)
  assert.match(await text('/__tasweer/text/?1'), /Чай/)
  assert.equal(fs.readFileSync(path.join(root, 'src/pages/index.astro'), 'utf8'), PAGE)
  // Components on their own have a page of the site as well.
  assert.deepEqual(injected.map(({ pattern }) => pattern), ['/__tasweer/parts'])
})

test('состояния доходят до данных, которые сервер берёт для страницы и для блоков после неё', async (t) => {
  const { text } = await open(t)
  const teas = async (at, state) => (await text(at, { ...HTML, 'sec-fetch-dest': 'empty', ...(state && { 'x-tasweer-state': state }) })).match(/<p[^>]*>([^<]*)<\/p>/)[1]
  for (const at of ['/__tasweer/text/', '/_server-islands/Teas']) {
    assert.equal(await teas(at), 'Улун,Пуэр')
    assert.equal(await teas(at, 'empty'), '')
    assert.notEqual(await teas(at, 'error'), 'Улун,Пуэр')
  }
})

test('статья, которую сайт читает с диска сам, приходит к нему с правками', async (t) => {
  const { text, ask, root } = await open(t)
  const file = path.join(root, 'src/content/about.md')
  assert.match(await text('/__tasweer/text/about'), /Мы везём чай/)
  const { literals } = await ask('words', { text: 'Мы везём чай с 2020 года.' })
  await ask('edit', { edit: { type: 'literal', file: literals[0].file, index: literals[0].index, was: 'Мы везём чай с 2020 года.', value: 'Мы везём кофе.' } })
  assert.match(await text('/__tasweer/text/about'), /Мы везём кофе/)
  assert.equal(fs.readFileSync(file, 'utf8'), 'Мы везём кофе.\n')
  assert.equal(fs.readFileSync(file).toString(), 'Мы везём кофе.\n')
  assert.equal(await fs.promises.readFile(file, 'utf8'), 'Мы везём кофе.\n')
  assert.equal(execFileSync('cat', [file]).toString(), 'Мы везём чай с 2020 года.\n')
})

test('стили компонента Astro приходят с последними правками и тогда, когда файл только что изменили в редакторе кода', async (t) => {
  const file = 'src/pages/index.astro'
  const page = `${PAGE}\n<style>\n  h1 {\n    color: red;\n  }\n</style>\n`
  const { text, ask, root } = await open(t, {}, { [file]: page })
  const sheet = async () => (await text(`/${file}?astro&type=style&index=0&lang.css`)).match(/h1 \{[^}]*\}/)[0].replaceAll('\\n', '\n')
  await text('/', HTML)
  assert.match(await sheet(), /color: red/)
  const color = (value) => ask('edit', { edit: { type: 'piece', name: 'Лавка', piece: 'Заголовок', changes: { '/color': { css: { color: value }, ways: [{ to: 'rule', file, selector: 'h1' }] } } } })
  for (const value of ['blue', 'green']) {
    await color(value)
    assert.match(await sheet(), new RegExp(`color: ${value}`))
  }
  await ask('undo', {})
  assert.match(await sheet(), /color: blue/)
  fs.writeFileSync(path.join(root, file), page.replace('    color: red;\n', '    color: red;\n\n    margin: 1px;\n'))
  let said = ''
  for (let i = 0; i < 100 && !said.includes('margin'); i++) {
    await new Promise((done) => setTimeout(done, 40))
    said = await sheet()
  }
  assert.match(said, /color: blue;\n\n    margin: 1px;/)
  await ask('clear', {})
  assert.match(await sheet(), /color: red;\n\n    margin: 1px;/)
})

test('редактор попадает на страницу, как бы сайт ни писал её адрес', async (t) => {
  const editor = (url) => ({ ...HTML, referer: `${url}/__tasweer/?path=/about` })
  const never = await open(t, { trailingSlash: 'never', base: '/lavka' })
  const sent = await never.get('/lavka/about/?a=1', editor(`${never.url}/lavka`))
  assert.deepEqual([sent.status, sent.headers.get('location')], [302, '/lavka/about?a=1'])
  // Whoever comes by themselves gets what the site has for such an address.
  assert.equal((await never.get('/lavka/about/', HTML)).status, 200)
  assert.equal(never.address(), `${never.url}/lavka/`)

  const always = await open(t, { trailingSlash: 'always' })
  assert.equal((await always.get('/about', editor(always.url))).headers.get('location'), '/about/')
  for (const at of ['/about/', '/logo.svg', '/']) assert.notEqual((await always.get(at, editor(always.url))).status, 302, at)
})

const PHOTOS = `---
import { Image } from 'astro:assets'
import tea from '../assets/tea.jpg'
import cup from '../assets/cup.jpg'
---

<main>
  <Image src={tea} alt="Чай" />
  <img src={cup.src} alt="Чашка" />
  <img src="/images/shop.jpg" alt="Лавка" />
</main>
`
const jpg = (n) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 0, 255, 254])

test('картинка на странице Astro меняется там, откуда страница её берёт, а новая встаёт как своя', async (t) => {
  const files = { 'src/pages/photos.astro': PHOTOS, 'src/assets/tea.jpg': jpg(1), 'src/assets/cup.jpg': jpg(2), 'public/images/shop.jpg': jpg(3) }
  const { ask } = await open(t, {}, files)
  const { elements } = await ask('model')
  const at = (tag, n = 0) => Object.values(elements).filter((e) => e.file === 'src/pages/photos.astro' && e.tag === tag)[n].id
  const picture = async (name, n) => ({ kept: (await ask('picture-keep', { data: jpg(n).toString('base64') })).kept, name, width: 800, height: 600 })
  const swap = async (src, id, name, n) => ask('edit', { edit: { type: 'picture', src, ids: [id], ...(await picture(name, n)) } })
  // The service of the site makes another file of each, and the browser knows nothing but that one.
  const small = `/_image?href=${encodeURIComponent('/src/assets/tea.jpg?origWidth=640&origHeight=480&origFormat=jpg')}&w=320&h=240&f=webp`
  assert.deepEqual((await ask('image', { ids: [at('Image')], src: small })).places, [{ file: 'src/pages/photos.astro', line: 8, name: 'src', about: null }])
  await swap(small, at('Image'), 'Улун.jpg', 4)
  await swap('/src/assets/cup.jpg', at('img'), 'Пиала.jpg', 5)
  await swap('/images/shop.jpg', at('img', 1), 'Витрина.jpg', 6)
  await ask('edit', { edit: { type: 'insert', place: { after: at('img', 1) }, look: {}, pictures: [await picture('Новый.jpg', 7)] } })
  const { files: changed } = await ask('diff')
  const lines = changed.filter((f) => f.patch).flatMap((f) => f.patch.split('\n').filter((line) => /^[-+](?![-+])/.test(line)))
  assert.equal(lines.join('\n'), `-import tea from '../assets/tea.jpg'
-import cup from '../assets/cup.jpg'
+import novyy from '../assets/novyy.jpg'
+import piala from '../assets/piala.jpg'
+import ulun from '../assets/ulun.jpg'
-  <Image src={tea} alt="Чай" />
-  <img src={cup.src} alt="Чашка" />
-  <img src="/images/shop.jpg" alt="Лавка" />
+  <Image src={ulun} alt="Чай" />
+  <img src={piala.src} alt="Чашка" />
+  <img src="/images/vitrina.jpg" alt="Лавка" />
+  <Image src={novyy} alt="" />`)
  assert.deepEqual(changed.filter((f) => f.picture).map((f) => f.file).sort(), ['public/images/vitrina.jpg', 'src/assets/novyy.jpg', 'src/assets/piala.jpg', 'src/assets/ulun.jpg'])
})
