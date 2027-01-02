import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { adoptProject } from '../src/legacy.js'
import { forward } from '../src/remote.js'
import { Delta } from '../src/delta.js'
import { Project } from '../src/project.js'
import { Sessions } from '../src/sessions.js'
import { Pictures } from '../src/pictures.js'
import { DIRECTIONS, Tasks, plainTask, prompt } from '../src/tasks.js'
import { open } from './site.js'

const listen = (handler) =>
  new Promise((resolve) => {
    const server = http.createServer(handler)
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }))
  })

test('данные другого сервера открыты для чтения, а запись закрыта', async () => {
  const seen = []
  const blocked = []
  const remote = await listen((req, res) => {
    seen.push(`${req.method} ${req.url}`)
    res.setHeader('set-cookie', 'sid=1; Domain=example.com; Secure; SameSite=None')
    res.end('ok')
  })
  let writes = false
  const local = await listen(async (req, res) => {
    const done = await forward(req, res, req.url, { url: remote.url }, { writes, onBlocked: (r) => blocked.push(`${r.method} ${r.path}`) })
    if (!done) res.end('local')
  })
  const ask = (route, method = 'GET', body) => fetch(local.url + route, { method, body })
  try {
    const read = await ask('/api/items?page=2')
    assert.equal(await read.text(), 'ok')
    assert.equal(read.headers.get('set-cookie'), 'sid=1; SameSite=Lax')
    assert.equal(await (await ask('/src/main.tsx')).text(), 'local')
    assert.equal(await (await ask('/apix')).text(), 'local')
    assert.equal((await ask('/api/items/1', 'DELETE')).status, 403)
    assert.equal((await ask('/api/user/token', 'POST', '{}')).status, 403)
    assert.equal((await ask('/api/graphql', 'POST', '{"query":"mutation { drop }"}')).status, 403)
    assert.equal((await ask('/api/graphql', 'POST', '{"query":"{ items { id } }"}')).status, 200)
    assert.equal((await ask('/api/auth/login', 'POST', '{}')).status, 200)
    assert.deepEqual(blocked, ['DELETE /api/items/1', 'POST /api/user/token', 'POST /api/graphql'])
    assert.deepEqual(seen, ['GET /api/items?page=2', 'POST /api/graphql', 'POST /api/auth/login'])
    writes = true
    assert.equal((await ask('/api/items/1', 'DELETE')).status, 200)
  } finally {
    for (const { server } of [remote, local]) {
      server.closeAllConnections()
      server.close()
    }
  }
})

test('адрес, который не прочитать, не останавливает сервер', async () => {
  const site = await open('')
  try {
    for (const target of ['/img/50%.png', '//']) {
      const status = await new Promise((done, fail) => http.get(site.url, { path: target, signal: AbortSignal.timeout(3000) }, (res) => done(res.resume().statusCode)).on('error', fail))
      assert.ok(status < 500, `${target}: ${status}`)
    }
    assert.equal((await site.call('ping')).root, site.root)
  } finally {
    await site.close()
  }
})

/** Runs one task with a stand-in for Claude Code that does what the script says. */
async function runTask(script, { pictures = [], picture, more = [], host: own = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-test-'))
  const file = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  file('src/Page.tsx', 'export const Page = () => <h1>На диске</h1>\n')
  file('.env', 'SECRET=1')
  const bin = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-bin-')), 'claude')
  fs.writeFileSync(bin, `#!/usr/bin/env node\nimport('node:fs').then(({ default: fs }) => {\n  const result = (r) => console.log(JSON.stringify({ type: 'result', ...r }))\n${script}\n})\n`, { mode: 0o755 })
  const before = process.env.TASWEER_CLAUDE
  process.env.TASWEER_CLAUDE = bin
  try {
    return await new Promise((resolve) => {
      const drafted = [{ file: 'src/Page.tsx', code: 'export const Page = () => <h1>Черновик</h1>\n' }]
      let left = [...more]
      const host = {
        root, picture, uiDir: () => 'src/ui', drafted: () => drafted,
        changed() {
          if (!['review', 'answered', 'failed'].includes(task.status)) return
          if (left.length) return tasks.say(task, left.shift(), [])
          resolve({ task, root, disk: fs.readFileSync(path.join(root, 'src/Page.tsx'), 'utf8') })
        },
        ...own,
      }
      const tasks = new Tasks(host)
      const task = tasks.create({ file: 'src/Page.tsx', line: 1, label: 'Заголовок', code: '<h1>', text: 'Измени', pictures })
      tasks.start(task)
    })
  } finally {
    if (before === undefined) delete process.env.TASWEER_CLAUDE
    else process.env.TASWEER_CLAUDE = before
  }
}

test('Claude правит копию с черновиками, а файлы проекта не меняются', async () => {
  const { task, disk } = await runTask(`
    if (fs.existsSync('.env')) return result({ is_error: true, result: 'секреты попали в копию' })
    fs.writeFileSync('src/Page.tsx', fs.readFileSync('src/Page.tsx', 'utf8').replace('Черновик', 'Готово'))
    fs.writeFileSync('src/New.tsx', 'export const New = 1\\n')
    result({ is_error: false, result: 'Сделано' })`)
  assert.equal(task.status, 'review', task.problem)
  const [{ answer, patches }] = task.turns
  assert.equal(answer, 'Сделано')
  assert.match(disk, /На диске/)
  assert.deepEqual(patches.map((p) => p.file).sort(), ['src/New.tsx', 'src/Page.tsx'])
  assert.match(patches.find((p) => p.file === 'src/Page.tsx').patch, /-.*Черновик[^]*\+.*Готово/)
  // The editor gets the sizes, and the code only when it is asked for.
  assert.deepEqual(plainTask(task).turns[0].files.find((f) => f.file === 'src/Page.tsx'), { file: 'src/Page.tsx', added: 1, removed: 1 })
})

test('компонент, который переехал в другой файл, узнаётся и там', async () => {
  const site = await open('', { files: {
    'src/Page.tsx': 'import { Card } from "./Card"\nexport function Page() {\n  return <main><Card /></main>\n}\n',
    'src/Card.tsx': 'export function Card() {\n  return <p>Платежи</p>\n}\n',
  } })
  const cardOf = (m) => Object.values(m.elements).find((e) => e.tag === 'Card').component
  try {
    assert.equal(cardOf(await site.call('model')), 'src/Card.tsx#Card')
    fs.mkdirSync(path.join(site.root, 'src/Card'))
    fs.renameSync(path.join(site.root, 'src/Card.tsx'), path.join(site.root, 'src/Card/index.tsx'))
    await site.until((m) => cardOf(m) === 'src/Card/index.tsx#Card')
    // What moves while the server is starting, its watcher does not tell about.
    await site.server.watcher.close()
    fs.renameSync(path.join(site.root, 'src/Card/index.tsx'), path.join(site.root, 'src/Card.tsx'))
    await site.until((m) => cardOf(m) === 'src/Card.tsx#Card')
  } finally {
    await site.close()
  }
})

test('копия проекта для Claude не остаётся, когда Tasweer закрывают', () => {
  const [root, tmp] = ['site', 'tmp'].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), `tasweer-${name}-`)))
  fs.writeFileSync(path.join(root, 'page.js'), 'код')
  const script = `
    import { Tasks } from '${new URL('../src/tasks.js', import.meta.url)}'
    const heard = ({ step }) => step === 'Думает' && process.exit()
    const tasks = new Tasks({ root: '${root}', uiDir: () => 'src/ui', drafted: () => [], heard, changed() {} })
    tasks.start(tasks.create({ text: 'Крупнее', pictures: [] }))`
  execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TMPDIR: tmp, TASWEER_CLAUDE: '/nowhere/claude' } })
  assert.deepEqual(fs.readdirSync(tmp), [])
})

test('ошибка Claude видна в задаче, ответ без изменений тоже', async () => {
  const failed = await runTask(`result({ is_error: true, result: 'Нужно войти' })`)
  assert.equal(failed.task.status, 'failed')
  assert.equal(failed.task.problem, 'Нужно войти')
  assert.equal(failed.task.turns[0].answer, '')
  const answered = await runTask(`result({ is_error: false, result: 'Так нельзя' })`)
  assert.equal(answered.task.status, 'answered')
})

test('черновики и настройки под старым именем находятся', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-old-'))
  fs.mkdirSync(path.join(root, '.tasveer'))
  const session = { id: 'shapka', name: 'Шапка', branch: 'tasveer/shapka', edits: [{ uid: '1', type: 'text' }] }
  fs.writeFileSync(path.join(root, '.tasveer/sessions.json'), JSON.stringify({ current: 'shapka', list: [session] }))
  fs.writeFileSync(path.join(root, 'tasveer.json'), '{"ui":"src/ui"}')
  adoptProject(root)
  const { current } = new Sessions(root)
  assert.equal(current.branch, 'tasveer/shapka')
  assert.equal(current.edits.length, 1)
  assert.equal(fs.readFileSync(path.join(root, 'tasweer.json'), 'utf8'), '{"ui":"src/ui"}')
  // What is already there is never replaced.
  fs.writeFileSync(path.join(root, 'tasveer.json'), '{}')
  adoptProject(root)
  assert.equal(fs.readFileSync(path.join(root, 'tasweer.json'), 'utf8'), '{"ui":"src/ui"}')
})

test('набор правок называется сам и переименовывается вместе с веткой', () => {
  const sessions = new Sessions(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-names-')))
  const first = sessions.create()
  assert.match(first.name, /^Правки \d+ /)
  const second = sessions.create()
  assert.notEqual(first.branch, second.branch)
  sessions.rename(first.id, 'Новая шапка')
  assert.equal(first.branch, 'tasweer/novaya-shapka')
  sessions.rename(second.id, 'Новая шапка')
  assert.equal(second.branch, 'tasweer/novaya-shapka-2')
  // The branch already exists in git, so only the name changes.
  first.saved = { commit: 'abc', edits: '' }
  sessions.rename(first.id, 'Шапка и меню')
  assert.equal(first.branch, 'tasweer/novaya-shapka')
  assert.throws(() => sessions.rename(first.id, ' '))
})

test('набор без имени называется первым, что в нём сделано', () => {
  const sessions = new Sessions(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-title-')))
  sessions.create()
  sessions.entitle('Сделай кнопку «Экспорт» крупнее и поставь её первой, а потом выровняй заголовок')
  assert.equal(sessions.current.name, 'Сделай кнопку «Экспорт» крупнее и поставь её первой, а…')
  // The first thing was taken back, and another is done instead of it.
  sessions.entitle('Главная: «Скачать»')
  assert.equal(sessions.current.name, 'Главная: «Скачать»')
  // A name that a person has given stays.
  sessions.rename(sessions.current.id, 'Кнопки')
  sessions.entitle('Главная: «Выгрузить»')
  assert.equal(sessions.current.name, 'Кнопки')
  sessions.create('Шапка')
  sessions.entitle('Главная: «Выгрузить»')
  assert.equal(sessions.current.name, 'Шапка')
})

test('правка текста не трогает стили, новый класс добавляет только себя', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-css-'))
  fs.mkdirSync(path.join(root, 'src'))
  fs.writeFileSync(path.join(root, 'src/Page.tsx'), 'export function Page() {\n  return <h1 className="text-xl hover:underline">Привет</h1>\n}\n')
  const project = new Project({ root, resolve: async () => null })
  const id = Object.keys((await project.model()).elements)[0]
  await project.stage({ type: 'text', id, index: 0, value: 'Пока' })
  assert.deepEqual(project.draftClasses(), [])
  const { target } = (await project.model()).elements[id].className
  await project.stage({ type: 'class', target, changes: { text: 'text-3xl' } })
  assert.ok(!project.draftClasses().includes('text-xl'))
  assert.equal(project.draftClasses().length, 1)
})

test('после первого ответа приходит только то, что изменилось', () => {
  const delta = new Delta()
  const model = (text) => ({
    edits: [],
    elements: { 'a:1:1': { file: 'a', text }, 'b:1:1': { file: 'b' } },
    components: { 'a#A': { usages: [] }, ...(text === 'раз' && { 'a#B': {} }) },
  })
  const first = JSON.parse(delta.pack(model('раз'), 0))
  assert.deepEqual(Object.keys(first.delta.files), ['a', 'b'])
  const second = JSON.parse(delta.pack(model('два'), 1))
  assert.deepEqual(second, { delta: { number: 2, base: 1, gone: ['components a#B'], files: { a: { 'a:1:1': { file: 'a', text: 'два' } } }, components: {} }, edits: [] })
  // An editor that has missed an answer gets everything.
  assert.equal(JSON.parse(delta.pack(model('два'), 1)).delta.base, 0)
})

test('у каждого варианта своё направление', () => {
  const task = { label: 'Заголовок', file: 'src/Page.tsx', line: 1, code: '<h1>', turns: [{ text: 'Сделай лучше', pictures: [], answer: '', patches: [] }] }
  const texts = DIRECTIONS.map((_, i) => prompt({ ...task, variant: i + 1 }, { uiDir: 'src/ui' }))
  DIRECTIONS.forEach((direction, i) => assert.deepEqual(texts.map((t) => t.includes(direction)), DIRECTIONS.map((_, j) => i === j)))
  assert.doesNotMatch(prompt(task, { uiDir: 'src/ui' }), /вариант/)
})

test('картинки доходят до Claude и не считаются правками', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-pictures-'))
  const pictures = new Pictures(root)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  const [name] = pictures.keep([png.toString('base64')])
  assert.match(name, /\.png$/)
  assert.throws(() => pictures.keep([Buffer.from('<svg onload="x"/>').toString('base64')]), /PNG/)
  assert.throws(() => pictures.keep(Array(7).fill(png.toString('base64'))), /не больше/)
  const { task } = await runTask(
    `const [shown] = fs.readdirSync('.tasweer'); result({ is_error: false, result: shown + ' ' + fs.statSync('.tasweer/' + shown).size })`,
    { pictures: [name], picture: (file) => pictures.file(file) }
  )
  assert.equal(task.turns[0].answer, `${name} ${png.length}`)
  assert.equal(task.status, 'answered')
  const text = prompt({ ...task, turns: [{ ...task.turns[0], answer: '' }] }, { uiDir: 'src/ui' })
  assert.match(text, new RegExp(`\\.tasweer/${name}`))
  assert.match(text, /инструментом Read/)
  pictures.sweep([task])
  assert.ok(fs.existsSync(pictures.file(name)))
  pictures.sweep([])
  assert.ok(!fs.existsSync(pictures.file(name)))
})

test('сервер, который запустился заново из-за записанного файла, помнит о ней, и повторённый запрос ничего не делает дважды', async () => {
  const site = await open('')
  try {
    const { elements } = await site.call('model')
    const title = Object.values(elements).find((el) => el.tag === 'h1')
    await site.call('edit', { edit: { type: 'text', id: title.id, index: 0, value: 'Возвраты' }, title: 'Текст' })
    const ask = (name, number) => {
      const url = `http://127.0.0.1:${site.server.httpServer.address().port}`
      return fetch(`${url}/__tasweer/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: url, 'x-tasweer-id': number }, body: '{}' })
    }
    // The connection is lost before the answer has come.
    const lost = ask('apply', 'one').catch(() => null)
    await new Promise((done) => setTimeout(done, 5))
    await site.server.restart()
    await lost
    const answer = await (await ask('apply', 'one')).json()
    assert.deepEqual([answer.applied, answer.edits.length], [['src/Page.tsx'], 0])
    const model = await (await fetch(`http://127.0.0.1:${site.server.httpServer.address().port}/__tasweer/model`)).json()
    assert.deepEqual([model.edits.length, model.written], [0, ['src/Page.tsx']])
    assert.match(fs.readFileSync(path.join(site.root, 'src/Page.tsx'), 'utf8'), /Возвраты/)
  } finally {
    await site.close()
  }
})

test('стили на SCSS тоже узнают классы, которые пока есть только в черновиках', async () => {
  const says = (text) => `module.exports = ${text}`
  const site = await open('', {
    files: {
      'src/site.scss': "@use 'vars';\n@tailwind utilities;\n",
      'tailwind.config.js': says('{ content: ["./src/**/*.tsx"] }'),
      'package.json': '{}',
      'node_modules/tailwindcss/package.json': '{ "name": "tailwindcss", "version": "3.4.19", "main": "index.js" }',
      'node_modules/tailwindcss/index.js': says('(config) => config'),
      'node_modules/tailwindcss/loadConfig.js': says('(file) => require(file)'),
    },
  })
  await site.call('edit', { edit: { type: 'class', id: site.id('h1'), target: Object.values((await site.call('model')).elements).find((el) => el.tag === 'h1').className.target, changes: { '/size': 'text-[31px]' } } })
  const { transform } = site.server.config.plugins.find(({ name }) => name === 'tasweer')
  const { code } = await transform.handler(fs.readFileSync(path.join(site.root, 'src/site.scss'), 'utf8'), path.join(site.root, 'src/site.scss'))
  const [, config] = code.match(/^@use 'vars';\n@tailwind utilities;\n\n@config "(.+)";\n$/)
  const { content } = createRequire(import.meta.url)(path.resolve(site.root, 'src', config))
  assert.equal(content.files[0], './src/**/*.tsx')
  assert.match(fs.readFileSync(path.resolve(process.cwd(), content.files[1]), 'utf8'), /text-\[31px\]/)
  await site.close()
})

test('страница узнаёт о записанном файле и тогда, когда за его папкой никто не следит', async () => {
  const deaf = { config: () => ({ server: { watch: { ignored: ['**/src/**'] } } }) }
  const react = { name: 'react', enforce: 'pre', ...deaf, resolveId: (id) => (id.startsWith('react/') ? '\0react' : null), load: (id) => (id === '\0react' ? 'export const jsxDEV = null' : null) }
  const site = await open('', { plugins: [react] })
  try {
    const places = async () => [...(await (await fetch(`${site.url}/src/Page.tsx`)).text()).matchAll(/"data-tsv": "([^"]+)"/g)].map(([, id]) => id)
    await site.call('edit', { edit: { type: 'duplicate', id: site.id('h1'), name: 'Заголовок' } })
    assert.ok((await places()).some((id) => id.includes(':+')), 'копия есть только в черновиках')
    await site.call('apply', { said: {} })
    const known = Object.keys((await site.call('model')).elements)
    let now = []
    for (let i = 0; i < 100 && !(now.length && now.every((id) => known.includes(id))); i++) {
      await new Promise((done) => setTimeout(done, 40))
      now = await places()
    }
    assert.deepEqual(now, known)
  } finally {
    await site.close()
  }
})

test('роутер даёт страницу двумя частями, а другой плагин помечает код раньше всех: правки и места на ней те же', async () => {
  const react = { name: 'react', enforce: 'pre', resolveId: (id) => (id.startsWith('react/') ? '\0react' : null), load: (id) => (id === '\0react' ? 'export const jsxDEV = null' : null) }
  // As the tools of TanStack do, and its router after them.
  const marks = { name: 'marks', enforce: 'pre', transform: { order: 'pre', handler: (code, id) => (/\.tsx(?!\?raw)/.test(id) ? { code: code.replace(/<(?=[a-z])[a-z\d]+/g, '$& data-at="here"'), map: null } : undefined) } }
  const parts = { name: 'parts', enforce: 'pre', transform: (code, id) => (/\.tsx\?part=/.test(id) ? { code: code.replace('function Page', 'function Part'), map: null } : undefined) }
  const site = await open('', { files: { 'src/Page.tsx': 'export function Page() {\n  return <main><h1>Чай <b>и <i>кофе</i></b></h1></main>\n}\n' }, plugins: [react, marks, parts] })
  try {
    const part = async (ask = '?part=page') => (await fetch(`${site.url}/src/Page.tsx${ask}`)).text()
    const places = (code) => [...code.matchAll(/"data-tsv": "([^"]+)"/g)].map(([, id]) => id)
    await site.call('edit', { edit: { type: 'text', id: site.id('i'), index: 0, value: 'какао' } })
    const known = Object.keys((await site.call('model')).elements)
    for (const code of [await part(), await part('')]) assert.deepEqual([places(code), /какао/.test(code), /кофе/.test(code), /data-at/.test(code)], [known, true, false, true])
    assert.match(await part(), /function Part\b/)
    assert.match(await part('?raw'), /^export default .*кофе/, 'кто просит сам текст, получает его как есть')
  } finally {
    await site.close()
  }
})

test('новые классы есть и в стилях, которые страница подключает ссылкой', async () => {
  const tailwind = { name: 'tailwind', enforce: 'pre', transform: (code, id) => (/\.css\b/.test(id) ? { code: `.got { content: ${JSON.stringify(JSON.stringify(code))} }`, map: null } : undefined) }
  const site = await open('', { files: { 'src/index.css': '@import "tailwindcss";\n' }, plugins: [tailwind] })
  try {
    const ask = async (query, accept = '*/*') => (await fetch(`${site.url}/src/index.css${query}`, { headers: { accept } })).text()
    assert.match(await ask('', 'text/css,*/*;q=0.1'), /@source [^;]*tasweer-classes\.txt/)
    for (const query of ['', '?inline']) assert.match(await ask(query), /@source [^;]*tasweer-classes\.txt/)
    assert.doesNotMatch(await ask('?raw'), /@source/)
  } finally {
    await site.close()
  }
})

test('первые стили компонента Vue уходят вместе с ним, и Vue о них больше не спрашивают', async () => {
  const file = 'src/Card.vue'
  const told = []
  const vue = {
    name: 'vue', load: (id) => (id.includes('type=style') ? '' : null), transform: (_, id) => (id.endsWith('.vue') ? { code: 'export default 1', map: null } : undefined),
    configureServer({ environments: { client } }) {
      const { send } = client.hot
      client.hot.send = (...said) => { told.push(...(said[0]?.updates ?? []).map(({ path }) => path)); return send.apply(client.hot, said) }
    },
  }
  const site = await open('', { files: { 'package.json': '{ "type": "module", "dependencies": { "vue": "3" } }', [file]: '<template>\n  <p class="card">Кофе</p>\n</template>\n' }, plugins: [vue] })
  try {
    const color = (color) => site.call('edit', { edit: { type: 'piece', name: 'Card', piece: 'Карточка', changes: { '/color': { css: { color }, ways: [{ to: 'new', file, selector: '.card' }] } } } })
    const style = `/${file}?vue&type=style&index=0&scoped=1&lang.css`
    await color('blue')
    await fetch(`${site.url}/${file}`)
    assert.match(await (await fetch(site.url + style)).text(), /color: blue/)
    told.length = 0
    await color('red')
    assert.ok(told.includes(style), 'другой вид приходит сразу')
    told.length = 0
    for (let i = 0; i < 2; i++) await site.call('undo', {})
    assert.equal(told.filter((one) => one === style).length, 1, 'после второй отмены стилей уже нет')
  } finally {
    await site.close()
  }
})

test('стили компонента Vue приходят с правками и тогда, когда файл только что изменили в редакторе кода', async () => {
  const file = 'src/Card.vue'
  const card = '<template>\n  <p class="card">Кофе</p>\n</template>\n<style>\n</style>\n<style src="./card.css"></style>\n<style scoped>\n.card {\n  color: red;\n}\n</style>\n'
  // The plugin of Vue reads the file by itself.
  const vue = { name: 'vue', load: (id) => (id.includes('type=style') ? '.disk { order: 1 }' : null), transform: (_, id) => (id.endsWith('.vue') ? { code: 'export default 1', map: null } : undefined) }
  const site = await open('', { files: { 'package.json': '{ "type": "module", "dependencies": { "vue": "3" } }', [file]: card }, plugins: [vue] })
  try {
    const sheet = async (n) => (await fetch(`${site.url}/${file}?vue&type=style&index=${n}&scoped=1&lang.css`)).text()
    assert.match(await sheet(1), /\.disk/)
    await site.call('edit', { edit: { type: 'piece', name: 'Card', piece: 'Карточка', changes: { '/color': { css: { color: 'blue' }, ways: [{ to: 'rule', file, selector: '.card' }] } } } })
    assert.match(await sheet(1), /\.card \{\\n  color: blue;/)
    assert.match(await sheet(0), /\.disk/, 'стили из своего файла Vue берёт сама')
    fs.writeFileSync(path.join(site.root, file), card.replace('  color: red;\n', '  color: red;\n\n  margin: 1px;\n'))
    let text = ''
    for (let i = 0; i < 100 && !text.includes('margin'); i++) {
      await new Promise((done) => setTimeout(done, 40))
      text = await sheet(1)
    }
    assert.match(text, /\.card \{\\n  color: blue;\\n\\n  margin: 1px;/)
  } finally {
    await site.close()
  }
})
