import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { proxyTo } from '../src/proxy.js'
import { linesTo } from '../src/socket.js'
import { covered, lineTo } from './line.js'

const serve = (t, answer, upgrade) => new Promise((done) => {
  const server = http.createServer(answer).listen(0, '127.0.0.1', () => done({ server, port: server.address().port, url: `http://127.0.0.1:${server.address().port}` }))
  if (upgrade) server.on('upgrade', upgrade)
  t.after(() => (server.closeAllConnections(), server.close()))
})
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

test('страница и сервер говорят друг с другом по одной линии', async (t) => {
  const heard = []
  const lines = linesTo((event, data) => heard.push([event, data]))
  const { url } = await serve(t, null, lines.accept)
  const [one, two] = [await lineTo(url), await lineTo(url, { origin: url })]
  assert.equal(one.answer['sec-websocket-accept'], 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=')
  one.say('here', { since: 5 })
  two.say('here')
  // A long one, one in two pieces, one that is none of ours, and a question whether the line still stands.
  const long = 'ы'.repeat(200)
  one.say('long', { long })
  const parts = covered(1, '{"event":"parts"}')
  one.socket.write(parts.subarray(0, 9))
  await wait(20)
  one.socket.write(Buffer.concat([parts.subarray(9), covered(1, 'не JSON'), covered(9, 'там?')]))
  await wait(50)
  assert.deepEqual(heard.map(([event]) => event).sort(), ['here', 'here', 'long', 'parts'])
  assert.deepEqual(heard.find(([event]) => event === 'long')[1], { long })
  assert.deepEqual(one.raw.map(({ kind, said }) => [kind, said.toString()]), [[10, 'там?']])

  lines.send('reload')
  lines.send('big', { text: 'я'.repeat(40_000) })
  await wait(50)
  assert.deepEqual([one, two].map((line) => line.heard.map(({ event, data }) => [event, data.text?.length])), Array(2).fill([['reload', undefined], ['big', 40_000]]))
  one.socket.write(covered(8, ''))
  await wait(20)
  assert.equal(one.socket.destroyed || one.socket.readableEnded, true)
  lines.close()
  await wait(20)
  assert.equal(two.raw.at(-1).kind, 8)
  await assert.rejects(lineTo(url, { origin: 'https://other.site' }), /ответ 403/, 'чужая страница не слушает')
  // Anybody may give a name of their own the address of this computer, and then the page and the server agree.
  const named = await serve(t, null, (req, socket, head) => lines.accept(req, socket, head, (host) => host.startsWith('localhost')))
  await assert.rejects(lineTo(named.url, { origin: named.url }), /ответ 403/)
})

test('запросы и линии уходят к серверу Next, а ответы приходят как есть и сразу', async (t) => {
  const lines = linesTo((event) => lines.send(`${event}!`))
  let gone = 0
  const site = await serve(t, async (req, res) => {
    res.on('close', () => !res.writableEnded && gone++)
    if (req.url === '/slow') return void res.writeHead(200, { 'content-type': 'text/html' }).write('начало')
    if (req.url === '/cut') return void (res.write('нач'), setTimeout(() => res.destroy(), 20))
    const body = []
    for await (const piece of req) body.push(piece)
    res.writeHead(201, { 'x-from': 'next', 'set-cookie': ['a=1', 'b=2'], connection: 'keep-alive' }).end(`${req.method} ${req.url} ${req.headers['x-said']} ${Buffer.concat(body)}`)
  }, lines.accept)
  let way = proxyTo(site.port)
  const front = await serve(t, (req, res) => way.request(req, res), (req, socket, head) => way.upgrade(req, socket, head))
  const res = await fetch(`${front.url}/teas?a=1`, { method: 'POST', body: 'чай', headers: { 'x-said': 'yes' } })
  assert.deepEqual([res.status, res.headers.get('x-from'), res.headers.getSetCookie(), await res.text()], [201, 'next', ['a=1', 'b=2'], 'POST /teas?a=1 yes чай'])

  // The first words of a page are there long before the last ones, and who leaves is not waited for.
  const stop = new AbortController()
  const slow = await fetch(`${front.url}/slow`, { signal: stop.signal })
  assert.equal(Buffer.from((await slow.body.getReader().read()).value).toString(), 'начало')
  stop.abort()
  await wait(50)
  assert.equal(gone, 1)
  await assert.rejects(fetch(`${front.url}/cut`).then((cut) => cut.text()))

  const line = await lineTo(`${front.url}/_next/hmr`)
  line.say('эхо')
  await wait(50)
  assert.deepEqual(line.heard, [{ event: 'эхо!', data: {} }])
  line.socket.destroy()

  way = proxyTo(1, () => 'Next.js не отвечает.')
  const none = await fetch(front.url)
  assert.deepEqual([none.status, await none.text()], [502, 'Next.js не отвечает.'])

  // What nobody has heard may be asked again, unless it was to change something.
  const again = await serve(t, (req, res) => way.request(req, res, () => ((way = proxyTo(site.port)), way.request(req, res))))
  assert.equal((await fetch(again.url, { method: 'POST', body: 'чай' })).status, 502)
  assert.equal(await fetch(`${again.url}/teas`).then((res) => res.text()), 'GET /teas undefined ')
})
