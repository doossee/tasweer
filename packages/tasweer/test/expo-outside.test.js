// Что приложение на React Native спрашивает у других серверов: телефону они отвечают, а странице браузер их ответ может не показать.
import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { outsideScript } from '../src/expo/outside.js'
import { Cookies, goOut } from '../src/flutter/outside.js'

/** A server on this computer. */
async function serve(t, handler) {
  const server = http.createServer(handler)
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => (server.close(() => {}), server.closeAllConnections()))
  return `http://127.0.0.1:${server.address().port}`
}
/** A server of an app, with all that it has heard. `open` is what it says to pages of any site. */
async function serverOf(t, answer = (req, res) => res.end('ok'), open = null) {
  const heard = []
  const at = await serve(t, async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    heard.push({ method: req.method, url: req.url, headers: req.headers, body })
    for (const [name, value] of Object.entries(open ?? {})) res.setHeader(name, value)
    if (req.method === 'OPTIONS') res.writeHead(open ? 204 : 404).end()
    else answer(req, res, body)
  })
  return { at, heard, asked: () => heard.map(({ method, url }) => `${method} ${url}`) }
}

/** A request of a browser as far as it is needed here. */
const requestBy = (ask) =>
  class XMLHttpRequest {
    #sent = { headers: [] }
    #got = null
    #state = 0
    withCredentials = false
    get readyState() { return this.#state }
    get status() { return this.#got?.status ?? 0 }
    get statusText() { return this.#got?.statusText ?? '' }
    get responseURL() { return this.#got?.url ?? '' }
    get responseText() { return this.#got?.text ?? '' }
    open(method, address) { [this.#sent, this.#got, this.#state] = [{ method, address, headers: [] }, null, 1] }
    setRequestHeader(name, value) { this.#sent.headers.push([name, value]) }
    getResponseHeader(name) { return this.#got?.headers.get(name) ?? null }
    getAllResponseHeaders() { return [...(this.#got?.headers ?? [])].map(([name, value]) => `${name}: ${value}\r\n`).join('') }
    abort() { [this.#got, this.#state] = [null, 0] }
    async send(body = null) {
      const { method, address, headers } = this.#sent
      try {
        const answer = await ask(address, { method, headers, body })
        ;[this.#got, this.#state] = [{ status: answer.status, statusText: answer.statusText, url: answer.url, headers: answer.headers, text: await answer.text() }, 4]
      } catch {
        ;[this.#got, this.#state] = [null, 4]
      }
      this.onloadend?.()
    }
  }
/** A page of an app that has our script in it. `own` are the requests that the browser has sent to other servers by itself, and `later` what waits for its time. */
async function pageOf(t) {
  const cookies = new Cookies()
  const front = await serve(t, (req, res) => goOut(req, res, { by: 'okhttp/4.12.0', cookies }))
  const [own, later] = [[], []]
  const ask = (what, how) => {
    const url = new URL(what instanceof Request ? what.url : what, front)
    if (url.origin !== front) own.push(url.href)
    return fetch(what instanceof Request ? what : url, how)
  }
  const page = { fetch: ask, XMLHttpRequest: requestBy(ask), WebSocket: class { constructor(address) { this.url = address } } }
  new Function('window', 'document', 'location', 'XMLHttpRequest', 'setTimeout', outsideScript)(page, { baseURI: `${front}/` }, new URL(front), page.XMLHttpRequest, (run) => later.push(run))
  const request = (method, address, { headers = {}, body, ...more } = {}) =>
    new Promise((done) => {
      const one = Object.assign(new page.XMLHttpRequest(), more)
      one.open(method, address)
      for (const [name, value] of Object.entries(headers)) one.setRequestHeader(name, value)
      one.onloadend = () => done(one)
      one.send(body)
    })
  return { front, own, later, ask: page.fetch, request, Request: page.XMLHttpRequest, Socket: page.WebSocket }
}
const JSON_TYPE = { 'Content-Type': 'application/json', Authorization: 'Bearer 1' }

test('сервер, который знает только телефоны, слышит приложение как с телефона, а приложение получает ответ целиком', async (t) => {
  const { at, heard, asked } = await serverOf(t, (req, res, body) => (req.url === '/none' ? res.writeHead(404, 'Not here').end('{}') : res.writeHead(200, { 'x-total': '2', 'set-cookie': ['a=1', 'b=2'] }).end(body || '[1,2]')))
  const { own, ask, request } = await pageOf(t)
  const list = await ask(`${at}/orders?page=1`, { headers: JSON_TYPE })
  assert.deepEqual([list.status, list.ok, list.url, list.headers.get('x-total'), list.headers.get('set-cookie'), await list.json()], [200, true, `${at}/orders?page=1`, '2', 'a=1, b=2', [1, 2]])
  const { headers } = heard.at(-1)
  assert.deepEqual([headers.origin, headers.authorization, headers['user-agent'], headers['x-tasweer-out']], [undefined, 'Bearer 1', 'okhttp/4.12.0', undefined])
  const none = await ask(`${at}/none`)
  assert.deepEqual([none.status, none.ok, none.statusText], [404, false, 'Not here'])
  // So does axios in a browser.
  const sent = await request('PUT', `${at}/orders/1`, { headers: JSON_TYPE, body: '{"a":1}' })
  assert.deepEqual([sent.status, sent.responseURL, sent.responseText, sent.getResponseHeader('X-Total'), sent.getResponseHeader('x-own')], [200, `${at}/orders/1`, '{"a":1}', '2', null])
  assert.match(sent.getAllResponseHeaders(), /x-total: 2\r\n/)
  const lost = await request('GET', `${at}/none`)
  assert.deepEqual([lost.status, lost.statusText], [404, 'Not here'])
  // The server has been asked once whether pages may have its answers, and nothing has gone there twice.
  assert.deepEqual(asked(), ['OPTIONS /orders', 'GET /orders?page=1', 'GET /none', 'PUT /orders/1', 'GET /none'])
  assert.deepEqual(own, [])
})

test('сервер, который отвечает и страницам, браузер спрашивает сам', async (t) => {
  const { at, asked } = await serverOf(t, undefined, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,PUT' })
  const { own, ask, request } = await pageOf(t)
  await ask(`${at}/a`, { headers: JSON_TYPE })
  await ask(`${at}/a`, { headers: JSON_TYPE })
  await ask(new Request(`${at}/b`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'a' }))
  await request('PUT', `${at}/c`, { headers: JSON_TYPE, body: '1' })
  assert.deepEqual([own, asked()], [[`${at}/a`, `${at}/a`, `${at}/b`, `${at}/c`], ['OPTIONS /a', 'GET /a', 'GET /a', 'OPTIONS /b', 'POST /b', 'OPTIONS /c', 'PUT /c']])
  // Of these it has said nothing, and a browser would keep the answer to itself.
  assert.equal((await ask(`${at}/a`, { method: 'DELETE' })).status, 200)
  assert.equal((await ask(`${at}/a`, { headers: { 'x-own': '1' } })).status, 200)
  assert.equal((await ask(`${at}/a`, { credentials: 'include' })).status, 200)
  assert.equal((await request('GET', `${at}/a`, { withCredentials: true })).status, 200)
  assert.equal(own.length, 4)
})

test('сервер, который знает адрес этой страницы, отвечает ей и вместе со входом', async (t) => {
  const open = { 'access-control-allow-headers': '*', 'access-control-allow-credentials': 'true' }
  const { at } = await serverOf(t, undefined, open)
  const { front, own, ask } = await pageOf(t)
  open['access-control-allow-origin'] = front
  await ask(`${at}/a`, { credentials: 'include' })
  assert.equal(own.length, 1)
  // A star means every header only for whoever comes without a name, and never the one with the key.
  await ask(`${at}/b`, { credentials: 'include', headers: { 'x-own': '1' } })
  await ask(`${at}/b`, { headers: { authorization: 'Bearer 1' } })
  assert.equal(own.length, 1)
  await ask(`${at}/b`, { headers: { 'x-own': '1' } })
  assert.equal(own.length, 2)
})

test('вход, который сервер помнит по cookie, работает, как на телефоне', async (t) => {
  const { at, heard } = await serverOf(t, (req, res) => {
    if (req.url === '/login') return res.writeHead(302, { location: '/me', 'set-cookie': ['session=abc; Path=/; HttpOnly', 'old=1; Max-Age=0', 'deep=1; Path=/me/more', 'far=1; Domain=example.com'] }).end()
    if (req.url === '/out') return res.writeHead(200, { 'set-cookie': 'session=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/' }).end()
    res.end(/session=abc/.test(req.headers.cookie ?? '') ? 'Анна' : 'никто')
  })
  const { ask } = await pageOf(t)
  const said = async (path, how) => (await ask(at + path, how)).text()
  assert.equal(await said('/me'), 'никто')
  assert.equal(await said('/login', { method: 'POST', body: '{}', headers: JSON_TYPE }), 'Анна')
  // What has been sent is read at the other address, and has no type there.
  const { method, headers, body } = heard.at(-1)
  assert.deepEqual([method, body, headers['content-type'], headers.cookie], ['GET', '', undefined, 'session=abc'])
  assert.equal(await said('/me/more/1'), 'Анна')
  assert.equal(heard.at(-1).headers.cookie, 'deep=1; session=abc')
  await said('/me', { headers: { Cookie: 'own=1' } })
  assert.equal(heard.at(-1).headers.cookie, 'own=1')
  await said('/out')
  assert.equal(await said('/me'), 'никто')
})

test('cookie уходит только туда, для чего она есть', () => {
  const cookies = new Cookies()
  cookies.keep(new URL('https://api.shop.test/v1/login'), ['a=1=2; Secure', 'b=2; Domain=.Shop.test; Path=/; Expires=some day', 'c=3; Domain=other.test', 'd=4; Path=/v2', '=5', 'e'])
  const at = (address) => cookies.for(new URL(address))
  assert.equal(at('https://api.shop.test/v1/orders'), 'a=1=2; b=2')
  assert.equal(at('http://api.shop.test/v1'), 'b=2')
  assert.equal(at('https://api.shop.test/v11'), 'b=2')
  assert.equal(at('https://shop.test/v2/a'), 'b=2')
  assert.equal(at('https://api.shop.test/v2/a'), 'd=4; b=2')
  assert.equal(at('https://myshop.test/'), '')
})

test('компьютер, который эмулятор Android зовёт 10.0.2.2, – это этот компьютер', async (t) => {
  // The browser would not find it, though the server is open to pages.
  const { at, heard } = await serverOf(t, undefined, { 'access-control-allow-origin': '*' })
  const { port } = new URL(at)
  const { own, ask, Socket } = await pageOf(t)
  assert.equal((await ask(`http://10.0.2.2:${port}/a`)).url, `http://10.0.2.2:${port}/a`)
  assert.deepEqual([own, heard.map(({ url, headers }) => [url, headers.host])], [[], [['/a', `10.0.2.2:${port}`]]])
  assert.deepEqual([new Socket('ws://10.0.2.2:3000/live').url, new Socket('ws://10.0.2.20/live').url], ['ws://localhost:3000/live', 'ws://10.0.2.20/live'])
})

test('когда сервер переводит запрос на другой адрес, отправленное идёт туда же, а вид формы сервер понимает', async (t) => {
  const { at, heard, asked } = await serverOf(t, (req, res, body) => (req.url === '/orders' ? res.writeHead(307, { location: '/orders/' }).end() : res.end(body)))
  const { ask, request } = await pageOf(t)
  const moved = await ask(`${at}/orders`, { method: 'POST', headers: JSON_TYPE, body: '{"a":1}' })
  assert.deepEqual([moved.status, moved.redirected, moved.url, await moved.text(), heard.at(-1).method], [200, true, `${at}/orders/`, '{"a":1}', 'POST'])
  const stays = await ask(`${at}/orders`, { redirect: 'manual' })
  assert.deepEqual([stays.status, stays.headers.get('location')], [307, '/orders/'])
  // On a phone it is no mistake to say only that it is a form.
  const form = new FormData()
  form.append('name', 'Чай')
  const type = { 'Content-Type': 'multipart/form-data' }
  for (const send of [() => ask(`${at}/form`, { method: 'POST', headers: type, body: form }), () => request('POST', `${at}/form`, { headers: type, body: form })]) {
    await send()
    const [, end] = heard.at(-1).headers['content-type'].match(/^multipart\/form-data; boundary=(.+)$/)
    assert.ok(heard.at(-1).body.includes(`--${end}`) && heard.at(-1).body.includes('Чай'))
  }
  assert.equal(asked().filter((one) => one.startsWith('OPTIONS')).length, 1)
})

test('сервер, до которого Tasweer не дошёл, ищет сам браузер, а потом Tasweer пробует снова', async (t) => {
  const { at, heard } = await serverOf(t)
  const { own, later, ask, request } = await pageOf(t)
  const nobody = 'http://127.0.0.1:1/a'
  await assert.rejects(ask(nobody))
  assert.equal((await request('GET', nobody)).status, 0)
  assert.deepEqual([own, later.length], [[nobody, nobody], 2])
  // Its own addresses and those that are none are no matter of other servers.
  await ask('/__tasweer/flutter/out/?to=x')
  await ask('data:text/plain,a')
  assert.equal(own.length, 3)
  // A request that is given up before it has left never does.
  const { Request } = await pageOf(t)
  const one = new Request()
  one.open('GET', `${at}/late`)
  one.send()
  one.abort()
  await ask(`${at}/now`)
  assert.ok(!heard.some(({ method, url }) => method === 'GET' && url === '/late'))
})
