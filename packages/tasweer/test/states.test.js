import assert from 'node:assert/strict'
import { test } from 'node:test'
import vm from 'node:vm'
import { asked as askedFor, standBefore } from '../src/asked.js'
import { metOf } from '../src/front.js'
import { rulesOf, states, STATE_KEY } from '../src/states.js'

/** A page with the script in it, whose server always has two records. */
function page(state, { framed = true, later } = {}) {
  const asked = []
  const told = []
  class XMLHttpRequest {
    get responseText() { return '' }
    get response() { return '' }
    open() {}
    send() {}
  }
  const window = {
    parent: null,
    fetch: async (url, init) => (asked.push(url), told.push(new Headers(init?.headers).get('x-tasweer-state')), Response.json({ total: 2, hasMore: true, items: [{ id: 1 }, { id: 2 }], owner: { name: 'A', roles: ['x'] } })),
  }
  window.parent = framed ? {} : window
  vm.runInNewContext(states('/', later), {
    window, XMLHttpRequest, Response, Request, Headers, URL,
    location: { href: 'http://localhost:5173/list', origin: 'http://localhost:5173' },
    sessionStorage: { getItem: (key) => (key === STATE_KEY ? state : null) },
  })
  return { window, asked, told }
}

test('пустое состояние: списки без записей, остальное на месте', async () => {
  const { window } = page('empty')
  assert.deepEqual(await (await window.fetch('/api/items')).json(), { total: 0, hasMore: false, items: [], owner: { name: 'A', roles: [] } })
  assert.equal(window.tasweerState.caught, 1)
})

test('ошибка не доходит до сервера, даже когда форму отправляют', async () => {
  const { window, asked } = page('error')
  assert.equal((await window.fetch('/api/items', { method: 'POST' })).status, 500)
  assert.deepEqual(asked, [])
})

test('загрузка не кончается, но её можно прервать', async () => {
  const { window } = page('loading')
  const stop = new AbortController()
  const wait = window.fetch('https://api.example.com/items', { signal: stop.signal })
  assert.equal(await Promise.race([wait, new Promise((done) => setTimeout(done, 20, 'ждём'))]), 'ждём')
  stop.abort(new Error('стоп'))
  await assert.rejects(wait, /стоп/)
})

test('вход, файлы сайта и страница вне редактора не затронуты', async () => {
  for (const url of ['/api/auth/me', '/api/v1/session', '/src/main.tsx', '/locales/ru.json', '/logo.svg', '/__tasweer/model']) {
    const { window, asked } = page('error')
    await window.fetch(url)
    assert.deepEqual(asked, [url])
  }
  const { window, asked } = page('error', { framed: false })
  await window.fetch('/api/items')
  assert.equal(asked.length, 1)
})

test('часть страницы, которая приходит после неё, тоже знает о состоянии', async () => {
  const later = '/_server-islands/'
  const { window, asked, told } = page('empty', { later })
  await window.fetch(`${later}Basket?p=1`)
  // The browser may have got the same address already, and has said nothing of the state then.
  assert.deepEqual([asked.map(String), told], [[`http://localhost:5173${later}Basket?p=1&x-tasweer-state=empty`], ['empty']])
  const waiting = page('loading', { later })
  assert.equal(await Promise.race([waiting.window.fetch(`${later}Basket?p=1`), new Promise((done) => setTimeout(done, 20, 'ждём'))]), 'ждём')
  assert.deepEqual([waiting.asked, waiting.window.tasweerState.caught], [[], 1])
})

test('данные могут называться как файл', async () => {
  const { window, asked } = page('empty')
  assert.deepEqual((await (await window.fetch('/lavka/api/teas.json')).json()).items, [])
  assert.deepEqual([asked, window.tasweerState.caught], [['/lavka/api/teas.json'], 1])
})

test('сервер сайта сам берёт данные с тем же состоянием, а о том, что страница их ждёт, только говорит', async (t) => {
  const own = globalThis.fetch
  t.after(() => (globalThis.fetch = own))
  const items = () => Response.json({ items: [{ id: 1 }] })
  globalThis.fetch = async () => items()
  const told = []
  standBefore((news) => told.push(news))
  const ask = (about) => askedFor.run(about, () => fetch('http://api.example.com/api/items'))
  assert.deepEqual(await (await ask({ state: 'empty' })).json(), { items: [] })
  assert.equal((await ask({ state: 'error' })).status, 500)
  assert.deepEqual(await (await ask({ waits: true })).json(), { items: [{ id: 1 }] }, 'пока сервер ждёт, показать нечего, поэтому он не ждёт')
  assert.deepEqual(await (await ask({})).json(), { items: [{ id: 1 }] })
  assert.deepEqual(told, [{ caught: 0 }, { caught: 0 }, { waited: true }])
  assert.equal(metOf({ caught: 0 }), '')
  assert.match(metOf({ caught: 2 }), /tasweerState\.caught \+= 2, tasweerState\.waited = false/)
  assert.match(metOf({ caught: 0, waited: true }), /tasweerState\.waited = true/)
})

test('куски страницы, которые собирает сервер сайта, он собирает с тем же состоянием', async () => {
  const { window, told } = page('empty')
  const answers = [
    await window.fetch('/teas?_rsc=1a2b', { headers: { rsc: '1' } }),
    await window.fetch('/_next/data/development/teas.json'),
    await window.fetch(new Request('http://localhost:5173/teas', { method: 'POST', headers: { 'next-action': 'a1' } })),
  ]
  assert.deepEqual(told, ['empty', 'empty', 'empty'])
  assert.equal((await answers[1].json()).items.length, 2, 'и второй раз их никто не меняет')
  assert.equal(window.tasweerState.caught, 0)
  await window.fetch('/logo.svg')
  await window.fetch('https://other.example/teas?_rsc=1a2b')
  assert.deepEqual(told.slice(3), [null, null], 'остальным об этом знать незачем')
})

test('данные, которые сайт взял без запроса, тоже становятся пустыми, что бы в них ни лежало', async () => {
  const { empty } = rulesOf('empty')
  class Money {
    count = 3
  }
  const [day, money] = [new Date(0), new Money()]
  const given = { rows: [1], total: 5, day, money, byId: new Map([[1, 'чай']]), tags: new Set(['чёрный']), bare: Object.assign(Object.create(null), { count: 2 }), later: Promise.resolve({ items: [1], hasMore: true }) }
  const { later, ...rest } = empty(given)
  assert.deepEqual(rest, { rows: [], total: 0, day, money, byId: new Map(), tags: new Set(), bare: { count: 0 } })
  assert.deepEqual(await later, { items: [], hasMore: false })
  assert.equal(given.byId.size, 1, 'у самого сайта всё осталось')
})
