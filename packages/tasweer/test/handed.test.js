import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { TOLD, toldOf } from '../src/answers.js'
import { handOut } from '../src/handed.js'

/** As much of Vite as it takes to give modules out. */
function vite(names) {
  const mods = new Map(names.map((id) => [id, { id, url: `/${id}`, transformResult: null, lastHMRTimestamp: 0, lastInvalidationTimestamp: 0 }]))
  let now = 0
  const read = (mod) => (mod.transformResult ??= { code: `${mod.id} ${now}` })
  const sent = []
  const env = {
    moduleGraph: { getModuleByUrl: async (url) => mods.get(url.replace(/^\//, '')) },
    hot: { send: (...said) => void sent.push(said) },
    async fetchModule(url, importer, { cached } = {}) {
      const mod = mods.get(url.replace(/^\/(@id\/)?/, '').replace('__x00__', '\0'))
      const isThere = Boolean(mod.transformResult)
      if (cached && isThere) return { cache: true }
      return { id: mod.id, code: read(mod).code, invalidate: !isThere }
    },
  }
  const change = (id) => Object.assign(mods.get(id), { transformResult: null, lastHMRTimestamp: ++now })
  return { env, sent, change, read: (id) => read(mods.get(id)) }
}

test('кто выполняет код страниц, получает новое, даже если его уже прочёл другой', async () => {
  const { env, sent, change, read } = vite(['a.js', '\0b'])
  const coming = new Set()
  let again = 0
  handOut(env, { coming, again: () => again++ })
  const ask = env.fetchModule('/a.js')
  assert.equal(coming.size, 1)
  assert.equal((await ask).code, 'a.js 0')
  assert.equal(coming.size, 0)
  assert.deepEqual(await env.fetchModule('/a.js', undefined, { cached: true }), { cache: true })
  change('a.js')
  read('a.js')
  assert.deepEqual(await env.fetchModule('/a.js', undefined, { cached: true }), { id: 'a.js', code: 'a.js 1', invalidate: true }, 'Vite сам сказал бы, что ничего не изменилось')
  assert.deepEqual(await env.fetchModule('/a.js', undefined, { cached: true }), { cache: true })
  await env.fetchModule('/@id/__x00__b')
  change('\0b')
  read('\0b')
  assert.equal((await env.fetchModule('/@id/__x00__b', undefined, { cached: true })).code, '\0b 2')

  env.hot.send({ type: 'full-reload' })
  env.hot.send({ type: 'update', updates: [] })
  env.hot.send('own', 1)
  assert.deepEqual([again, sent], [1, [[{ type: 'update', updates: [] }], ['own', 1]]])
})

test('страницы, которые делаются не в этом процессе, показывают состояния и чужие данные', async (t) => {
  const heard = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const piece of req) body += piece
    if (req.url === '/heard') heard.push(JSON.parse(body))
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify([req.url, req.headers.host]))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${server.address().port}`
  const { fetch } = globalThis
  t.after(() => {
    globalThis.fetch = fetch
    delete globalThis.tasweerFetch
    server.close()
  })
  const { ours } = await import('../src/astro/away.js')
  const seen = []
  const site = {
    async fetch(request, env) {
      seen.push([request.headers.get(TOLD), request.headers.get('cookie'), env])
      return globalThis.fetch(`${origin}/api/teas`, { method: request.method }).then((answer) => answer.text(), (error) => error.message)
    },
    scheduled: () => 'по часам',
  }
  const mine = ours(site)
  const about = { id: 4, caught: 0, heard: `${origin}/heard` }
  const ask = (more, method) => mine.fetch(new Request(`${origin}/`, { method, headers: { cookie: 'a=1', ...(more && { [TOLD]: toldOf({ ...about, ...more }) }) } }), 'env')
  const own = JSON.stringify(['/api/teas', new URL(origin).host])
  assert.deepEqual([await ask(), await ask({ state: 'empty' }), await ask({ waits: true })], [own, '[]', own])
  assert.match(await ask({ state: 'error' }), /так выглядит ошибка сервера/)
  assert.deepEqual(heard, [{ caught: 4, id: 4 }, { waited: true, id: 4 }, { caught: 4, id: 4 }])
  assert.deepEqual(seen, Array(4).fill([null, 'a=1', 'env']), 'сайт ничего лишнего не видит')
  assert.match(await ask({ source: { url: 'http://127.0.0.1:1' }, own: [origin] }, 'POST'), /запросы, которые меняют данные, выключены/)
  assert.deepEqual(heard.at(-1), { blocked: { method: 'POST', path: '/api/teas' }, id: 4 })
  assert.equal(mine.scheduled(), 'по часам')

  class Entry {
    constructor(name) {
      this.name = name
    }
    async fetch(request) {
      return `${this.name} ${await site.fetch(request)}`
    }
  }
  const Mine = ours(Entry)
  assert.equal(await new Mine('класс').fetch(new Request(origin, { headers: { [TOLD]: toldOf({ ...about, state: 'empty' }) } })), 'класс []')
  const without = { scheduled: () => 1 }
  assert.equal(ours(without), without)
})
