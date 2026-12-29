import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { test } from 'node:test'
import { aside } from '../src/aside.js'
import { detect, writtenIn } from '../src/config.js'
import { openDesk } from '../src/desk.js'
import { asked, own } from '../src/packages.js'
import { platformOf, PLATFORMS } from '../src/platforms/index.js'
import { temp } from './site.js'

process.env.TASWEER_OFFLINE = '1'

test('редактору хватает хозяина, который ничего не знает о Vite', async () => {
  const root = temp('desk')
  fs.mkdirSync(path.join(root, 'src'))
  fs.writeFileSync(path.join(root, 'src/Page.tsx'), 'export const Page = () => <h1 className="text-xl">Платежи</h1>\n')
  const shown = []
  let listen
  /** @type {import('../src/desk.js').Host} */
  const host = {
    platform: 'other',
    title: 'React',
    root,
    base: '/',
    logger: { info() {}, error: console.error },
    listening: new Promise((done) => (listen = done)),
    resolve: async () => null,
    refresh: async (files) => void shown.push(files),
    reload() {},
    send() {},
    modules: () => [],
    loaded: () => [],
  }
  const desk = await openDesk(host)
  const server = http.createServer((req, res) => desk.handle(req, res, () => res.writeHead(404).end('site')))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}`
  listen(`${url}/`)
  const call = async (name, body) => {
    const answer = await fetch(`${url}/__tasweer/${name}`, body && { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body: JSON.stringify(body) })
    return answer.json()
  }
  try {
    const model = await call('model')
    assert.deepEqual([model.platform, model.project.url], ['other', `${url}/`])
    const [heading] = Object.values(model.elements)
    const { edits } = await call('edit', { edit: { type: 'text', id: heading.id, index: 0, value: 'Счета' } })
    assert.deepEqual([edits.length, shown], [1, [['src/Page.tsx']]])
    await call('apply', {})
    assert.match(fs.readFileSync(path.join(root, 'src/Page.tsx'), 'utf8'), />Счета</)
    // What the desk knows nothing of is left to the site, and a site without a stage has none.
    assert.equal(await (await fetch(`${url}/about`)).text(), 'site')
    assert.equal((await fetch(`${url}/__tasweer/stage`)).status, 404)
  } finally {
    desk.close()
    server.close()
  }
})

test('пакеты проекта находятся там, где их нашёл бы его код', async () => {
  const root = temp('packages')
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  put('package.json', '{ "workspaces": ["app"] }')
  put('app/package.json', '{ "dependencies": { "one": "*" }, "devDependencies": { "two": "*" } }')
  put('node_modules/one/package.json', '{ "version": "5.4.0", "exports": { ".": { "types": "./x.d.ts", "import": "./one.mjs" }, "./part": "./part.mjs" } }')
  put('node_modules/one/one.mjs', 'export const name = "one"')
  put('node_modules/one/part.mjs', 'export const name = "part"')
  const app = path.join(root, 'app')
  const one = own(app, 'one')
  assert.deepEqual([one.version, one.major, (await one.load()).name, (await one.load('./part')).name], ['5.4.0', 5, 'one', 'part'])
  assert.equal(own(app, 'two'), null)
  assert.deepEqual(Object.keys(asked(app)).sort(), ['one', 'two'])
  assert.deepEqual(asked(path.join(root, 'nowhere')), {})
})

test('вид проекта узнаётся по его папке', () => {
  const root = temp('kind')
  assert.equal(platformOf(root), null)
  fs.writeFileSync(path.join(root, 'vite.config.mts'), '')
  assert.equal(platformOf(root).name, 'vite')
  assert.equal(new Set(PLATFORMS.map((p) => p.name)).size, PLATFORMS.length)
})

test('то, что редактор держит рядом с сайтом, не попадает в коммиты', () => {
  const root = temp('aside')
  const home = path.join(root, '.tasweer')
  assert.equal(aside(root, 'nuxt'), path.join(home, 'nuxt'))
  assert.equal(fs.readFileSync(path.join(home, '.gitignore'), 'utf8'), '*\n')
  // What the person has written there stays.
  fs.writeFileSync(path.join(home, '.gitignore'), 'drafts\n')
  assert.equal(aside(root), home)
  assert.deepEqual(fs.readdirSync(home).sort(), ['.gitignore', 'nuxt'])
  assert.equal(fs.readFileSync(path.join(home, '.gitignore'), 'utf8'), 'drafts\n')
})

test('папку с кодом может назвать фреймворк, а Nuxt приносит Vue с собой', () => {
  const root = temp('detect')
  for (const file of ['components/ui/Button.vue', 'components/ui/Card.vue', 'src/readme.md']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), '')
  }
  assert.deepEqual(detect(root), {})
  assert.deepEqual(detect(root, '.'), { src: '.', ui: 'components/ui' })
  const says = (dependencies) => {
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ dependencies }))
    return writtenIn(root)
  }
  assert.deepEqual([says({ nuxt: '^4' }), says({ vue: '^3' }), says({ vue: '^3', react: '^19' }), says({ react: '^19' })], ['vue', 'vue', 'jsx', 'jsx'])
  assert.deepEqual([says({ svelte: '^5' }), says({ '@sveltejs/kit': '^3', svelte: '^5' }), says({ svelte: '^5', react: '^19' }), says({})], ['svelte', 'svelte', 'jsx', 'jsx'])
})
