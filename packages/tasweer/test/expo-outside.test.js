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

class ProgressEvent extends Event {}
/** What hears of events. As in a browser, whoever asks to be first is told before all others. */
class Target {
  #all = []
  addEventListener(name, run, how) { this.#all.push({ name, run, isFirst: how === true || Boolean(how?.capture), isOnce: Boolean(how?.once) }) }
  removeEventListener(name, run, isFirst = false) { this.#all = this.#all.filter((one) => one.name !== name || one.run !== run || one.isFirst !== isFirst) }
  dispatchEvent(event) {
    let isOver = false
    event.stopImmediatePropagation = () => (isOver = true)
    const all = this.#all.filter(({ name }) => name === event.type)
    for (const one of [...all.filter(({ isFirst }) => isFirst), { run: this[`on${event.type}`] }, ...all.filter(({ isFirst }) => !isFirst)]) {
      if (isOver) return
      if (one.isOnce) this.removeEventListener(one.name, one.run, one.isFirst)
      one.run?.call(this, event)
    }
  }
}
/** A request of a browser as far as it is needed here. */
const requestBy = (ask) =>
  class XMLHttpRequest extends Target {
    #sent = null
    #got = null
    #state = 0
    #time = 0
    withCredentials = false
    get timeout() { return this.#time }
    set timeout(time) { this.#time = time }
    get readyState() { return this.#state }
    get status() { return this.#got?.status ?? 0 }
    get statusText() { return this.#got?.statusText ?? '' }
    get responseURL() { return this.#got?.url ?? '' }
    get responseText() { return this.#got?.text ?? '' }
    #goTo(state) { this.#state = state; this.dispatchEvent(new Event('readystatechange')) }
    open(method, address) {
      [this.#sent, this.#got] = [{ method, address, headers: [], gone: new AbortController() }, null]
      if (this.#state !== 1) this.#goTo(1)
    }
    setRequestHeader(name, value) {
      if (!/^[\w-]+$/.test(name) || /[^\0-\xff]/.test(value)) throw new SyntaxError('a header')
      this.#sent.headers.push([name, value])
    }
    getResponseHeader(name) { return this.#got?.headers.get(name) ?? null }
    getAllResponseHeaders() { return [...(this.#got?.headers ?? [])].map(([name, value]) => `${name}: ${value}\r\n`).join('') }
    #end(how) {
      this.#goTo(4)
      for (const name of [how, 'loadend']) this.dispatchEvent(new ProgressEvent(name))
    }
    abort() {
      if (!this.#sent?.isGone || this.#state === 4) return
      this.#sent.gone.abort()
      this.#end('abort')
      this.#state = 0
    }
    async send(body = null) {
      const sent = Object.assign(this.#sent, { isGone: true })
      const { method, address, headers, gone } = sent
      const timer = this.#time && setTimeout(() => { sent.isLate = true; gone.abort() }, this.#time)
      this.dispatchEvent(new ProgressEvent('loadstart'))
      let how = 'load'
      try {
        const answer = await ask(address, { method, headers, body, signal: gone.signal })
        const got = { status: answer.status, statusText: answer.statusText, url: answer.url, headers: answer.headers, text: await answer.text() }
        if (this.#sent !== sent) return
        this.#got = got
        this.#goTo(2)
      } catch {
        if (gone.signal.aborted && !sent.isLate) return
        how = sent.isLate ? 'timeout' : 'error'
      }
      clearTimeout(timer)
      if (this.#sent === sent) this.#end(how)
    }
  }
/** A page of an app that has our script in it. `own` are the requests that the browser has sent to other servers by itself, and `later` what waits for its time. Like a browser it gives no answer of a server that does not let pages have it. */
async function pageOf(t, { cookies = new Cookies() } = {}) {
  const front = await serve(t, (req, res) => goOut(req, res, { by: 'okhttp/4.12.0', cookies }))
  const [own, later] = [[], []]
  const ask = async (what, how) => {
    const url = new URL(what instanceof Request ? what.url : what, front)
    if (url.origin === front) return fetch(what instanceof Request ? what : url, how)
    own.push(url.href)
    const answer = await fetch(what instanceof Request ? what : url, how)
    if (/^http/.test(url.protocol) && !answer.headers.has('access-control-allow-origin') && how?.mode !== 'no-cors') throw new TypeError('Failed to fetch')
    return answer
  }
  const page = { fetch: ask, XMLHttpRequest: requestBy(ask), WebSocket: class { constructor(address) { this.url = address } } }
  // What has to wait for a long time does not hold up a test.
  const wait = (run, time) => (time < 5000 ? setTimeout(run, time) : void later.push(run))
  new Function('window', 'document', 'location', 'XMLHttpRequest', 'setTimeout', 'ProgressEvent', outsideScript)(page, { baseURI: `${front}/` }, new URL(front), page.XMLHttpRequest, wait, ProgressEvent)
  /** What becomes of a request: `events` are those that the app hears of. */
  const request = (method, address, { headers = {}, body, ...more } = {}) =>
    new Promise((done) => {
      const one = Object.assign(new page.XMLHttpRequest(), more, { events: [] })
      one.open(method, address)
      for (const [name, value] of Object.entries(headers)) one.setRequestHeader(name, value)
      for (const name of ['loadstart', 'load', 'error', 'timeout', 'abort']) one[`on${name}`] = () => one.events.push(name)
      one.onreadystatechange = () => one.events.push(one.readyState)
      one.onloadend = () => done(one)
      one.send(body)
    })
  return { front, own, later, cookies, ask: page.fetch, request, Request: page.XMLHttpRequest, Socket: page.WebSocket }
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

test('из сервера, который отвечает и страницам, браузер читает сам, а остальное идёт как с телефона', async (t) => {
  const { at, heard, asked } = await serverOf(t, undefined, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,PUT' })
  const { own, ask, request } = await pageOf(t)
  await ask(`${at}/a`, { headers: JSON_TYPE })
  await ask(`${at}/a`, { headers: JSON_TYPE })
  await ask(new Request(`${at}/b`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'a' }))
  await request('PUT', `${at}/c`, { headers: JSON_TYPE, body: '1' })
  assert.deepEqual([own, asked()], [[`${at}/a`, `${at}/a`], ['OPTIONS /a', 'GET /a', 'GET /a', 'OPTIONS /b', 'POST /b', 'OPTIONS /c', 'PUT /c']])
  assert.deepEqual(heard.filter(({ method }) => /^P/.test(method)).map(({ body, headers }) => [body, headers['user-agent'], headers.authorization]), [['a', 'okhttp/4.12.0', undefined], ['1', 'okhttp/4.12.0', 'Bearer 1']])
  // Of these it has said nothing, and a browser would keep the answer to itself.
  assert.equal((await ask(`${at}/a`, { method: 'DELETE' })).status, 200)
  assert.equal((await ask(`${at}/a`, { headers: { 'x-own': '1' } })).status, 200)
  assert.equal((await ask(`${at}/a`, { credentials: 'include' })).status, 200)
  assert.equal((await request('GET', `${at}/a`, { withCredentials: true })).status, 200)
  assert.equal(own.length, 2)
})

test('ошибку, которую сервер не даёт прочитать странице, приложение всё равно узнаёт', async (t) => {
  // So does a gateway that lets pages in, and forgets about it where the key is too old.
  const { at, asked } = await serverOf(t, (req, res) => res.writeHead(req.url === '/a' ? 200 : 401, req.url === '/a' ? { 'access-control-allow-origin': '*' } : {}).end(req.url))
  const open = http.createServer((req, res) => (req.method === 'OPTIONS' ? res.writeHead(204, { 'access-control-allow-origin': '*' }).end() : http.request(at + req.url, { method: req.method }, (answer) => { res.writeHead(answer.statusCode, answer.headers); answer.pipe(res) }).end()))
  await new Promise((done) => open.listen(0, '127.0.0.1', done))
  t.after(() => (open.close(), open.closeAllConnections()))
  const gate = `http://127.0.0.1:${open.address().port}`
  const { own, ask } = await pageOf(t)
  assert.equal(await (await ask(`${gate}/a`)).text(), '/a')
  const late = await ask(`${gate}/orders`)
  assert.deepEqual([late.status, late.url, await late.text()], [401, `${gate}/orders`, '/orders'])
  // From now on nothing is tried twice there.
  assert.equal((await ask(`${gate}/a`)).status, 200)
  assert.deepEqual([own, asked()], [[`${gate}/a`, `${gate}/orders`], ['GET /a', 'GET /orders', 'GET /orders', 'GET /a']])
  // What changes something is never sent twice, and goes at once where its answer can be read.
  const other = await pageOf(t)
  const sent = await other.ask(`${gate}/login`, { method: 'POST', body: '1' })
  assert.deepEqual([sent.status, other.own, asked().slice(4)], [401, [], ['POST /login']])
  // So it is with the other way to ask. The app hears of one answer, and of nothing before that.
  const me = await other.request('GET', `${gate}/me`)
  assert.deepEqual([me.status, me.responseURL, me.events, other.own], [401, `${gate}/me`, ['loadstart', 2, 4, 'load'], [`${gate}/me`]])
  assert.deepEqual((await other.request('GET', `${gate}/a`)).events, ['loadstart', 2, 4, 'load'])
  assert.deepEqual([other.own.length, asked().slice(5)], [1, ['GET /me', 'GET /me', 'GET /a']])
  // When nobody answers there, that is how it ends.
  await assert.rejects(ask('http://127.0.0.1:1/'), TypeError)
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

test('слова в заголовке любые: телефон шлёт их как есть, а лишний конец строки у ключа ничего не ломает', async (t) => {
  for (const open of [null, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' }]) {
    const { at, heard } = await serverOf(t, undefined, open)
    const { front, ask, request } = await pageOf(t)
    const headers = { 'X-City': 'Москва', Authorization: 'Bearer 1\n' }
    const said = async (run) => { assert.equal((await run()).status, 200); const { 'x-city': city, authorization } = heard.at(-1).headers; return [Buffer.from(city, 'latin1').toString(), authorization] }
    assert.deepEqual(await said(() => ask(`${at}/a`, { headers })), ['Москва', 'Bearer 1'])
    assert.deepEqual(await said(() => ask(`${at}/a`, { headers: Object.entries(headers) })), ['Москва', 'Bearer 1'])
    assert.deepEqual(await said(() => request('GET', `${at}/a`, { headers })), ['Москва', 'Bearer 1'])
    // One that nobody can send is a mistake that the app hears of, and Tasweer goes on.
    const { status, events } = await request('GET', `${at}/a`, { headers: { 'x city': '1' } })
    assert.deepEqual([status, events.slice(-2)], [0, [4, 'error']])
    const told = encodeURIComponent(JSON.stringify({ method: 'GET', headers: [['x-city', 'Москва']] }))
    assert.equal((await fetch(`${front}/__tasweer/flutter/out/${encodeURIComponent(at)}`, { headers: { 'x-tasweer-out': told } })).status, 502)
    assert.equal((await ask(`${at}/a`)).status, 200)
  }
})

test('запрос, который приложение отменило, больше никому не нужен: сервер узнаёт об этом сразу и второй раз его не слышит', async (t) => {
  let waiting = 0
  const { at, asked } = await serverOf(t, (req, res) => {
    if (!req.url.startsWith('/news')) return res.end('ok')
    waiting++
    res.on('close', () => waiting--)
  })
  const { ask } = await pageOf(t)
  const until = async (is) => { for (let i = 0; i < 100 && !is(); i++) await new Promise((done) => setTimeout(done, 10)) }
  for (let i = 0; i < 3; i++) {
    // The line that this one has opened is kept, and the next one goes over it.
    await (await ask(`${at}/a`)).text()
    const gone = new AbortController()
    const news = ask(`${at}/news?${i}`, { method: i ? 'GET' : 'DELETE', signal: gone.signal })
    await until(() => waiting === 1)
    gone.abort(new Error('enough'))
    await assert.rejects(news, /enough/)
    await until(() => waiting === 0)
    assert.equal(waiting, 0)
  }
  await new Promise((done) => setTimeout(done, 50))
  assert.deepEqual(asked().filter((one) => one.includes('news')), ['DELETE /news?0', 'GET /news?1', 'GET /news?2'])
})

test('время, которое приложение дало запросу, идёт и пока Tasweer ищет дорогу', async (t) => {
  // It lets everybody in, and says nothing to one who asks whether a page may.
  const mute = await serve(t, () => {})
  const { ask, request, Request: Asking } = await pageOf(t)
  const since = Date.now()
  await assert.rejects(ask(`${mute}/a`, { signal: AbortSignal.timeout(60) }), { name: 'TimeoutError' })
  await assert.rejects(ask(`${mute}/a`, { signal: AbortSignal.abort() }), { name: 'AbortError' })
  const late = await request('GET', `${mute}/a`, { timeout: 60 })
  assert.deepEqual([late.status, late.readyState, late.events], [0, 4, [4, 'timeout']])
  const one = Object.assign(new Asking(), { events: [] })
  for (const name of ['readystatechange', 'abort', 'error', 'loadend']) one.addEventListener(name, () => one.events.push(`${name} ${one.readyState}`))
  one.open('GET', `${mute}/a`)
  one.abort()
  assert.deepEqual(one.events.splice(0), ['readystatechange 1'], 'it has not been sent')
  one.send()
  assert.throws(() => one.send(), { name: 'InvalidStateError' })
  one.abort()
  assert.deepEqual([one.events, one.readyState], [['readystatechange 4', 'abort 4', 'loadend 4'], 0])
  assert.ok(Date.now() - since < 2000)
  // The same one may ask for something else then, and has all of its time again.
  const { at, heard } = await serverOf(t, (req, res) => setTimeout(() => res.end('ok'), req.url === '/slow' ? 400 : 0))
  const again = (path) => new Promise((done) => { one.onloadend = () => done([one.status, one.timeout]); one.timeout = 150; one.open('GET', at + path); one.setRequestHeader('x-own', '1'); one.send() })
  assert.deepEqual([await again('/a'), heard.at(-1).headers['x-own'], await again('/slow')], [[200, 150], '1', [0, 150]])
})

test('ответ сервера – полноценный: вид, копия и то, что сказано о содержимом', async (t) => {
  const { at, heard } = await serverOf(t, (req, res) => {
    if (req.url === '/odd') return res.writeHead(999).end('odd')
    if (req.url === '/long') return res.writeHead(200, Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`x-${i}`, 'a'.repeat(1000)]))).end('long')
    res.writeHead(200, { 'content-type': 'image/png', 'set-cookie': 'a=1' }).end('photo')
  })
  const { front, ask } = await pageOf(t)
  const answer = await ask(`${at}/photo`)
  const copy = answer.clone()
  assert.deepEqual([copy.url, copy.clone().url, copy.headers.get('set-cookie'), (await copy.blob()).type, (await answer.blob()).type], [`${at}/photo`, `${at}/photo`, 'a=1', 'image/png', 'image/png'])
  const odd = await ask(`${at}/odd`)
  assert.deepEqual([odd.status, odd.ok, await odd.text()], [999, false, 'odd'])
  const told = encodeURIComponent(JSON.stringify({ method: 'GET', headers: [] }))
  const long = await new Promise((done) => http.get(`${front}/__tasweer/flutter/out/${encodeURIComponent(`${at}/long`)}`, { headers: { 'x-tasweer-out': told }, maxHeaderSize: 2 ** 18 }, done))
  assert.deepEqual([long.statusCode, JSON.parse(decodeURIComponent(long.headers['x-tasweer-out'])).headers.filter(([name]) => /^x-/.test(name)).length], [200, 60])
  long.resume()
  // What the app wants anew is not to come from a store on the way.
  await ask(`${at}/photo`, { cache: 'no-store' })
  assert.equal(heard.at(-1).headers['cache-control'], 'no-cache')
  // Firefox does not tell of the body in a request.
  const made = Object.defineProperty(new Request(`${at}/made`, { method: 'POST', body: '{"a":1}' }), 'body', { value: undefined })
  await ask(made)
  assert.equal(heard.at(-1).body, '{"a":1}')
})

test('на другом адресе ключа приложения нет, а адрес самого приложения достаётся ему', async (t) => {
  const store = await serverOf(t)
  const { at, heard } = await serverOf(t, (req, res) => {
    const [, name, count] = req.url.match(/^\/(\w+)\/?(\d*)/) ?? []
    const to = { store: `${store.at}/file`, back: 'myapp://signed-in?code=1', none: 'http://[', tea: Buffer.from('/чай').toString('latin1'), round: `/round/${Number(count) + 1}`, loop: '/loop' }[name]
    to && !(name === 'round' && Number(count) >= 20) ? res.writeHead(302, { location: to }).end() : res.end(decodeURI(req.url))
  })
  const { ask } = await pageOf(t)
  const headers = { Authorization: 'Bearer 1', 'x-own': '1' }
  await ask(`${at}/store`, { headers })
  assert.deepEqual([store.heard.at(-1).headers.authorization, store.heard.at(-1).headers['x-own']], [undefined, '1'])
  assert.equal(await (await ask(`${at}/tea`, { headers })).text(), '/чай')
  assert.equal(heard.at(-1).headers.authorization, 'Bearer 1')
  for (const [name, to] of [['back', 'myapp://signed-in?code=1'], ['none', 'http://[']]) {
    const { status, headers, url } = await ask(`${at}/${name}`)
    assert.deepEqual([status, headers.get('location'), url], [302, to, `${at}/${name}`])
  }
  assert.equal(await (await ask(`${at}/round/0`)).text(), '/round/20')
  await assert.rejects(ask(`${at}/loop`), TypeError)
  await assert.rejects(ask(`${at}/tea`, { redirect: 'error' }), TypeError)
})

test('сервер помнит приложение по cookie и тогда, когда отвечает любым страницам', async (t) => {
  const { at, heard } = await serverOf(t, (req, res) => res.writeHead(200, req.url === '/login' ? { 'set-cookie': 'sid=1; Path=/' } : {}).end(req.headers.cookie ?? 'никто'), { 'access-control-allow-origin': '*' })
  const { ask, request, own, cookies } = await pageOf(t)
  const said = async (path, how) => (await ask(at + path, how)).text()
  assert.deepEqual([await said('/me'), own.length], ['никто', 1])
  await said('/login', { method: 'POST' })
  assert.deepEqual([await said('/me'), (await request('GET', `${at}/me`)).responseText, own.length], ['sid=1', 'sid=1', 1])
  // Whoever says that nobody is to know who asks gets that.
  assert.equal(await said('/me', { credentials: 'omit' }), 'никто')
  await said('/login', { method: 'POST', credentials: 'omit' })
  assert.equal(heard.at(-1).headers.cookie, undefined)
  // A page that is loaded anew is the same app.
  const again = await pageOf(t, { cookies })
  assert.deepEqual([await (await again.ask(`${at}/me`)).text(), again.own], ['sid=1', []])
})
