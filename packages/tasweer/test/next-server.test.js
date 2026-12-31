import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { changedAt, Copies, revOf } from '../src/next/copies.js'
import { readDrafts } from '../src/next/files.js'
import { TOLD, toldOf } from '../src/answers.js'
import { asked, standBefore, within } from '../src/asked.js'
import { temp } from './site.js'

// What the code of the site asks with stands before that of Next, so it is changed for the whole process. This is one of its own.
const got = []
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  got.push(`${request.method} ${request.url}`)
  if (new URL(request.url).pathname === '/page') return new Response('<p>1</p>', { headers: { 'content-type': 'text/html' } })
  return Response.json({ items: [1, 2], total: 2, name: 'Чай' })
}
const said = []
standBefore((news) => said.push(news))

/** Runs it as the code of a page about which this is known. */
const as = (about, run, res = new EventEmitter()) => {
  const req = { headers: about ? { [TOLD]: toldOf({ id: 7, ...about }) } : {} }
  return within(req, res, async () => {
    assert.equal(TOLD in req.headers, false, 'сайту об этом знать незачем')
    return run()
  })
}
const json = async (...args) => (await fetch(...args)).json()

test('код сервера получает данные такими, какой показана страница', async () => {
  const URL_ = 'https://api.tea.ru/teas'
  assert.deepEqual(await as(null, () => json(URL_)), { items: [1, 2], total: 2, name: 'Чай' })
  assert.deepEqual(await as({ state: 'empty' }, () => json(URL_)), { items: [], total: 0, name: 'Чай' })
  assert.equal((await as({ state: 'empty' }, () => fetch(URL_))).status, 203, 'Next не оставит себе такой ответ на следующий раз')
  assert.equal(await as({ state: 'empty' }, async () => (await fetch('https://tea.ru/page')).text()), '<p>1</p>')
  got.length = said.length = 0
  assert.equal((await as({ state: 'error' }, () => fetch(URL_))).status, 500)
  const stop = new AbortController()
  setTimeout(() => stop.abort(new Error('долго')), 20)
  await assert.rejects(as({ state: 'loading' }, () => fetch(URL_, { signal: stop.signal })), /долго/)
  assert.deepEqual([got, said], [[], [{ caught: 7 }, { caught: 7 }]], 'до сервера не дошло ничего')
  // Others may wait for the same data, so it ends with the page that nobody waits for any more.
  const page = new EventEmitter()
  const waits = as({ state: 'loading' }, () => fetch(URL_), page)
  assert.equal(await Promise.race([waits, new Promise((done) => setTimeout(done, 20, 'ждёт'))]), 'ждёт')
  page.emit('close')
  await assert.rejects(waits, { name: 'AbortError' })
  // Without the visitor there would be a sign-in page, and without its fonts Next would not make the page at all.
  await as({ state: 'error' }, () => json('https://api.tea.ru/auth/me'))
  await as({ state: 'error' }, () => fetch('https://fonts.googleapis.com/css2?family=Inter'))
  assert.equal(got.length, 2)
  await assert.rejects(as({ state: 'error' }, () => fetch('без адреса')), /Invalid URL|Failed to parse/)
})

test('данные приходят с другого сервера, а менять там ничего нельзя, пока не разрешат', async () => {
  const about = { source: { url: 'https://stage.tea.ru', paths: ['/api'] }, own: ['http://localhost:3000'], others: ['https://api.tea.ru'] }
  const goes = async (more, ...args) => {
    got.length = said.length = 0
    await as({ ...about, ...more }, () => fetch(...args)).catch((error) => got.push(error.message))
    return [...got, ...said.map((one) => JSON.stringify(one))]
  }
  assert.deepEqual(await goes({}, 'http://localhost:3000/api/teas?page=2'), ['GET https://stage.tea.ru/api/teas?page=2'])
  assert.deepEqual(await goes({}, new Request('https://api.tea.ru/v1/teas')), ['GET https://stage.tea.ru/v1/teas'])
  assert.deepEqual(await goes({}, 'http://localhost:3000/other'), ['GET http://localhost:3000/other'])
  assert.deepEqual(await goes({}, 'https://cdn.tea.ru/a.json'), ['GET https://cdn.tea.ru/a.json'])
  const blocked = ['Tasweer: запросы, которые меняют данные, выключены', '{"blocked":{"method":"POST","path":"/api/teas"}}']
  assert.deepEqual(await goes({}, 'http://localhost:3000/api/teas', { method: 'POST', body: '{}' }), blocked)
  assert.deepEqual(await goes({}, 'https://mail.ru/send', { method: 'POST', body: '{}' }), [blocked[0], '{"blocked":{"method":"POST","path":"/send"}}'], 'и нигде больше')
  assert.deepEqual(await goes({}, 'http://localhost:3000/other', { method: 'POST', body: '{}' }), ['POST http://localhost:3000/other'], 'сайт у себя может всё')
  assert.deepEqual(await goes({}, 'https://api.tea.ru/graphql', { method: 'POST', body: '{"query":"{ teas }"}' }), ['POST https://stage.tea.ru/graphql'])
  assert.deepEqual(await goes({ writes: true }, 'http://localhost:3000/api/teas', { method: 'POST', body: '{}' }), ['POST https://stage.tea.ru/api/teas'])
  // The other server knows nothing of the place that the site has here.
  const base = { base: '/shop' }
  assert.deepEqual(await goes(base, 'http://localhost:3000/shop/api/teas?page=2'), ['GET https://stage.tea.ru/api/teas?page=2'])
  assert.deepEqual(await goes(base, 'http://localhost:3000/shopping/api/teas'), ['GET http://localhost:3000/shopping/api/teas'])
  assert.deepEqual(await goes(base, 'https://api.tea.ru/shop/api/teas'), ['GET https://stage.tea.ru/shop/api/teas'], 'у другого сервера это часть его адреса')
  assert.deepEqual(await goes(base, 'http://localhost:3000/shop/api/teas', { method: 'POST', body: '{}' }), blocked)
})

test('то, что код вокруг страниц спрашивает о компонентах, известно по запросу', async () => {
  assert.equal(globalThis.tasweerStaged(), false)
  assert.equal(await as({ stage: true }, () => globalThis.tasweerStaged()), true)
  assert.equal(await as({}, () => globalThis.tasweerStaged()), false)
})

test('код сайта читает с диска тексты с черновиками, а сам Next файлы как есть', async () => {
  const root = temp('files')
  const put = (name, text) => (fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }), fs.writeFileSync(path.join(root, name), text))
  put('content/about.md', 'О нас')
  put('content/data.json', '{"a":1}')
  put('src/page.tsx', 'код')
  new Copies(root).keep(new Map([['content/about.md', 'О нас'], ['src/page.tsx', 'код']].map(([file, was]) => [changedAt(file), JSON.stringify({ rev: revOf(was), code: `${was} с черновиком` })])))
  const read = []
  readDrafts(root, () => Boolean(asked.getStore()), (file) => read.push(file))
  const at = path.join(root, 'content/about.md')
  assert.equal(fs.readFileSync(at, 'utf8'), 'О нас')
  await as({}, async () => {
    const all = [fs.readFileSync(at, 'utf8'), fs.readFileSync(at).toString(), fs.readFileSync(pathToFileURL(at), { encoding: 'utf8' }), await readFile(at, 'utf8'), await fs.promises.readFile(at, { encoding: 'utf8' })]
    all.push(await new Promise((done) => fs.readFile(at, 'utf8', (_, text) => done(text))), await new Promise((done) => fs.readFile(at, (_, bytes) => done(bytes.toString()))))
    assert.deepEqual(new Set(all), new Set(['О нас с черновиком']))
    assert.equal(await readFile(path.join(root, 'content/data.json'), 'utf8'), '{"a":1}')
    assert.equal(fs.readFileSync(path.join(root, 'src/page.tsx'), 'utf8'), 'код', 'код проходит через сборщик, и там у него черновики есть')
    await assert.rejects(readFile(path.join(root, 'content/none.md')), { code: 'ENOENT' })
    // The file has changed, and the drafts have not found their places in it yet.
    put('content/about.md', 'О нас и о чае')
    assert.equal(await readFile(at, 'utf8'), 'О нас и о чае')
  })
  assert.deepEqual(read, ['content/about.md', 'content/data.json', 'content/none.md'])
})
