// Lines that an app opens to servers itself: a page has only a web socket for each, and Tasweer holds the other end.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import dns from 'node:dns'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import tls from 'node:tls'
import zlib from 'node:zlib'
import { holdLine, LINE } from '../src/flutter/lines.js'
import { PageSocket } from '../src/flutter/socket.js'

const [TEXT, BYTES, CLOSE] = [1, 2, 8]

async function serve(t, server) {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const all = new Set()
  server.on('connection', (one) => all.add(one))
  t.after(() => {
    server.close()
    for (const one of all) one.destroy()
  })
  return server.address().port
}
/** What a browser does with a web socket, as much of it as there is to try. */
async function browser(t, port, { url = LINE, origin = `http://127.0.0.1:${port}` } = {}) {
  const socket = net.connect(port, '127.0.0.1')
  t.after(() => socket.destroy())
  const key = randomBytes(16).toString('base64')
  socket.write(`GET ${url} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: ${origin}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`)
  let rest = Buffer.alloc(0)
  let first = null
  const heard = []
  const waits = []
  const take = (message) => (waits.length ? waits.shift()(message) : heard.push(message))
  socket.on('data', (data) => {
    rest = Buffer.concat([rest, data])
    if (!first) {
      const end = rest.indexOf('\r\n\r\n')
      if (end < 0) return
      first = rest.subarray(0, end).toString()
      rest = rest.subarray(end + 4)
      take(first)
    }
    while (rest.length >= 2) {
      let [length, at] = [rest[1] & 127, 2]
      if (length === 126) [length, at] = [rest.readUInt16BE(2), 4]
      else if (length === 127) [length, at] = [Number(rest.readBigUInt64BE(2)), 10]
      if (rest.length < at + length) return
      const [kind, data] = [rest[0] & 15, rest.subarray(at, at + length)]
      rest = rest.subarray(at + length)
      take(kind === TEXT ? JSON.parse(data.toString()) : kind === CLOSE ? 'closed' : data)
    }
  })
  const frame = (kind, data, { isLast = true, isMasked = true } = {}) => {
    const mask = randomBytes(4)
    const head = Buffer.alloc(data.length < 126 ? 2 : data.length < 65536 ? 4 : 10)
    head[0] = (isLast ? 128 : 0) | kind
    if (data.length < 126) head[1] = data.length
    else if (data.length < 65536) head.writeUInt16BE(data.length, 2), (head[1] = 126)
    else head.writeBigUInt64BE(BigInt(data.length), 2), (head[1] = 127)
    if (!isMasked) return Buffer.concat([head, data])
    head[1] |= 128
    return Buffer.concat([head, mask, data.map((byte, i) => byte ^ mask[i & 3])])
  }
  const next = () => (heard.length ? Promise.resolve(heard.shift()) : new Promise((done) => waits.push(done)))
  return {
    key, socket, frame, next, first: await next(),
    say: (what) => socket.write(Buffer.isBuffer(what) ? frame(BYTES, what) : frame(TEXT, Buffer.from(JSON.stringify(what)))),
    /** The next message of text, whatever has come before it. */
    async words() {
      for (;;) {
        const one = await next()
        if (!Buffer.isBuffer(one)) return one
      }
    },
    /** What has come until there are as many letters. */
    async read(length) {
      let text = ''
      while (text.length < length) text += (await next()).toString()
      return text
    },
  }
}
const lines = (t, isOurs = () => true) => serve(t, http.createServer().on('upgrade', (req, socket, head) => holdLine(req, socket, head, isOurs)))

test('веб-сокет страницы: сообщения любой длины, по частям, туда и обратно', async (t) => {
  const heard = []
  let page
  const port = await serve(t, http.createServer().on('upgrade', (req, socket, head) => {
    page = new PageSocket(req, socket, head, { heard: (message) => (heard.push(message), page.say(message)), ended: () => heard.push('ended') })
  }))
  const one = await browser(t, port)
  assert.match(one.first, /^HTTP\/1\.1 101 /)
  assert.ok(one.first.includes(`Sec-WebSocket-Accept: ${createHash('sha1').update(`${one.key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}`))
  for (const length of [0, 125, 126, 65535, 65536, 300_000]) {
    const data = randomBytes(length)
    one.say(data)
    let back = await one.next()
    while (back.length < length) back = Buffer.concat([back, await one.next()])
    assert.deepEqual(back, data)
  }
  // A message in three parts, with the question whether anybody is there between them.
  const text = Buffer.from(JSON.stringify('привет, сервер'))
  one.socket.write(Buffer.concat([one.frame(TEXT, text.subarray(0, 4), { isLast: false }), one.frame(9, Buffer.from('?')), one.frame(0, text.subarray(4, 9), { isLast: false }), one.frame(0, text.subarray(9))]))
  assert.equal((await one.next()).toString(), '?')
  assert.equal(await one.next(), 'привет, сервер')
  // Only a page speaks here, and a page masks what it says.
  one.socket.write(one.frame(TEXT, Buffer.from('1'), { isMasked: false }))
  await new Promise((done) => one.socket.once('close', done))
  assert.equal(heard.at(-1), 'ended')
})

test('через страницу идёт обычная линия к серверу, и каждый конец закрывается сам', async (t) => {
  const port = await lines(t)
  const server = await serve(t, net.createServer({ allowHalfOpen: true }, (socket) => {
    let all = ''
    socket.write('hello')
    socket.on('data', (data) => (all += data)).on('end', () => socket.end(`all ${all}`))
  }))
  const one = await browser(t, port)
  one.say({ to: { host: '127.0.0.1', port: server } })
  const { open } = await one.words()
  assert.deepEqual([open.address, open.port, open.from.address, open.protocol, open.certificate], ['127.0.0.1', server, '127.0.0.1', null, null])
  assert.equal(await one.read(5), 'hello')
  one.say(Buffer.from('чай '))
  one.say(Buffer.from('кофе'))
  one.say({ end: true })
  assert.equal(await one.read(12), 'all чай кофе')
  assert.deepEqual(await one.words(), { ended: true })
  assert.equal(await one.words(), 'closed')
})

test('когда до сервера не дойти, приложение слышит, почему, а имя сервера находится отдельно', async (t) => {
  const port = await lines(t)
  const gone = net.createServer()
  await new Promise((done) => gone.listen(0, '127.0.0.1', done))
  const { port: nobody } = gone.address()
  await new Promise((done) => gone.close(done))
  const one = await browser(t, port)
  one.say({ to: { host: '127.0.0.1', port: nobody } })
  const said = await one.words()
  assert.equal(said.failed, 'ECONNREFUSED')
  assert.equal(await one.words(), 'closed')

  const other = await browser(t, port)
  other.say({ find: 'localhost', family: 4 })
  assert.deepEqual(await other.words(), { found: ['127.0.0.1'] })
  // The computer that an emulator of Android runs on.
  const home = await browser(t, port)
  home.say({ find: '10.0.2.2', family: 4 })
  assert.deepEqual(await home.words(), { found: ['127.0.0.1'] })

  // A computer may have a name twice in its own list.
  t.mock.method(dns, 'lookup', (host, how, done) => done(null, ['127.0.0.1', '127.0.0.1', '127.0.0.2'].map((address) => ({ address, family: 4 }))))
  const twice = await browser(t, port)
  twice.say({ find: 'localhost', family: 4 })
  assert.deepEqual(await twice.words(), { found: ['127.0.0.1', '127.0.0.2'] })
})

test('линии открывает только страница самого Tasweer', async (t) => {
  const port = await lines(t, (host) => host.startsWith('127.0.0.1:'))
  assert.match((await browser(t, port, { origin: 'https://example.com' })).first, /^HTTP\/1\.1 403 /)
  const strict = await lines(t, () => false)
  assert.match((await browser(t, strict)).first, /^HTTP\/1\.1 403 /)
})

const hasOpenssl = (() => {
  try {
    return Boolean(execFileSync('openssl', ['version'], { stdio: ['ignore', 'pipe', 'ignore'] }))
  } catch {
    return false
  }
})()
/** Certificates for a day: one that vouches for others, one of a server, and one of an app. */
function certificates(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-lines-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const run = (...args) => execFileSync('openssl', args, { cwd: dir, stdio: 'ignore' })
  const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8')
  run('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-keyout', 'ca.key', '-out', 'ca.pem', '-subj', '/O=Lab/CN=Lab CA')
  fs.writeFileSync(path.join(dir, 'names'), 'subjectAltName=DNS:localhost,IP:127.0.0.1\n')
  for (const [name, who] of [['server', 'localhost'], ['app', 'The app']]) {
    run('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/O=Lab/CN=${who}`)
    run('x509', '-req', '-in', `${name}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-days', '1', '-extfile', 'names', '-out', `${name}.pem`)
  }
  return { ca: read('ca.pem'), server: { cert: read('server.pem'), key: read('server.key') }, app: { chain: read('app.pem'), key: read('app.key') } }
}

test('безопасная линия: приложение само решает о чужом сертификате и приносит свои', { skip: !hasOpenssl && 'нет openssl' }, async (t) => {
  const { ca, server, app } = certificates(t)
  const port = await lines(t)
  const heard = []
  const at = await serve(t, tls.createServer({ ...server, ca, requestCert: true, rejectUnauthorized: false, ALPNProtocols: ['lab'] }, (socket) => {
    heard.push(socket.getPeerCertificate()?.subject?.CN ?? null)
    socket.on('error', () => {}).on('data', (data) => socket.write(`heard ${data}`))
  }))
  const to = { host: '127.0.0.1', port: at }
  const safe = { name: 'localhost' }

  const no = await browser(t, port)
  no.say({ to, safe })
  const { doubt } = await no.words()
  assert.deepEqual([doubt.subject, doubt.issuer, doubt.sha1.length], ['/O=Lab/CN=localhost', '/O=Lab/CN=Lab CA', 40])
  assert.ok(doubt.since <= Date.now() && doubt.until > Date.now())
  no.say({ isGood: false })
  assert.deepEqual(await no.words(), { failed: 'UNSAFE', said: 'CERTIFICATE_VERIFY_FAILED: self signed certificate in certificate chain(handshake.cc:393)' })

  const yes = await browser(t, port)
  yes.say({ to, safe: { ...safe, protocols: ['lab'] } })
  await yes.words()
  yes.say({ isGood: true })
  const { open } = await yes.words()
  assert.deepEqual([open.protocol, open.certificate.subject], ['lab', '/O=Lab/CN=localhost'])
  yes.say(Buffer.from('чай'))
  assert.equal(await yes.read(9), 'heard чай')

  // The app knows who vouches for the server, and says who it is itself.
  const known = await browser(t, port)
  known.say({ to, safe: { ...safe, trusted: [ca], isOnly: true, own: app } })
  assert.ok((await known.words()).open)
  known.say(Buffer.from('я'))
  assert.equal(await known.read(7), 'heard я')
  assert.equal(heard.at(-1), 'The app')
  const other = await browser(t, port)
  other.say({ to, safe: { name: 'example.com', trusted: [ca], isOnly: true } })
  assert.ok((await other.words()).doubt)
  other.say({ isGood: false })
  assert.match((await other.words()).said, /Hostname mismatch/)
  // Nobody speaks of safety at the other end.
  const plain = await serve(t, net.createServer((socket) => socket.on('error', () => {}).end('220 not here\r\n')))
  const wrong = await browser(t, port)
  wrong.say({ to: { host: '127.0.0.1', port: plain }, safe })
  assert.equal((await wrong.words()).failed, 'UNSAFE')
})

test('открытая линия становится безопасной посреди разговора, как у почтового сервера', { skip: !hasOpenssl && 'нет openssl' }, async (t) => {
  const { ca, server } = certificates(t)
  const port = await lines(t)
  const at = await serve(t, net.createServer((socket) => {
    socket.on('error', () => {}).write('220 lab\n')
    socket.once('data', () => {
      socket.write('220 go\n')
      const safe = new tls.TLSSocket(socket, { isServer: true, ...server })
      safe.on('error', () => {}).on('data', (data) => safe.write(`safely ${data}`))
    })
  }))
  const one = await browser(t, port)
  one.say({ to: { host: '127.0.0.1', port: at } })
  assert.ok((await one.words()).open)
  assert.equal(await one.read(8), '220 lab\n')
  one.say(Buffer.from('STARTTLS\n'))
  assert.equal(await one.read(7), '220 go\n')
  one.say({ safe: { name: 'localhost', trusted: [ca] } })
  assert.equal((await one.words()).open.certificate.subject, '/O=Lab/CN=localhost')
  one.say(Buffer.from('hello'))
  assert.equal(await one.read(12), 'safely hello')
})

test('если компьютер выходит в сеть через прокси, линия идёт через него', async (t) => {
  const port = await lines(t)
  const asked = []
  const proxy = await serve(t, http.createServer().on('connect', (req, socket) => {
    asked.push([req.url, req.headers['proxy-authorization']])
    socket.write('HTTP/1.1 200 OK\r\n\r\nhello')
    socket.on('error', () => {}).on('data', (data) => socket.write(`by proxy ${data}`))
  }))
  const { https_proxy: was, no_proxy: apart } = process.env
  t.after(() => {
    for (const [name, value] of Object.entries({ https_proxy: was, no_proxy: apart })) value === undefined ? delete process.env[name] : (process.env[name] = value)
  })
  Object.assign(process.env, { https_proxy: `http://me:se%40cret@127.0.0.1:${proxy}`, no_proxy: 'localhost,.near.test' })
  const one = await browser(t, port)
  one.say({ to: { host: 'far.test', port: 443 } })
  assert.ok((await one.words()).open)
  assert.equal(await one.read(5), 'hello')
  one.say(Buffer.from('чай'))
  assert.equal(await one.read(12), 'by proxy чай')
  assert.deepEqual(asked, [['far.test:443', `Basic ${Buffer.from('me:se@cret').toString('base64')}`]])
  // Where it is only the proxy knows, and one that is near is asked for right away.
  const find = await browser(t, port)
  find.say({ find: 'far.test', family: 0 })
  assert.deepEqual(await find.words(), { found: ['192.0.2.1'] })
  const near = await browser(t, port)
  near.say({ find: 'one.near.test', family: 0 })
  assert.deepEqual(await near.words(), { found: [] })
  assert.equal(asked.length, 1)
})

test('приложение само упаковывает и распаковывает так же, как zlib', async () => {
  globalThis.window ??= {}
  await import('../src/flutter/app/flate.js')
  const { unpacker, packer } = window.tasweerFlate
  const through = (filter, data, step) => {
    const out = []
    const take = (isEnd) => {
      for (let part; (part = filter.processed(isEnd, isEnd)); ) out.push(typeof part === 'string' ? assert.fail(part) : part)
    }
    for (let at = 0; at < data.length; at += step) {
      filter.process(new Uint8Array(data.subarray(at, at + step)))
      take(false)
    }
    take(true)
    return Buffer.concat(out)
  }
  const texts = [Buffer.alloc(0), Buffer.from('чай'), Buffer.from('чай с лимоном, '.repeat(4000)), randomBytes(70_000), Buffer.alloc(200_000)]
  for (const text of texts) for (const [pack, unpack, isRaw, isGzip] of [[zlib.gzipSync, zlib.gunzipSync, false, true], [zlib.deflateSync, zlib.inflateSync, false, false], [zlib.deflateRawSync, zlib.inflateRawSync, true, false]]) {
    for (const [level, step] of [[0, 1e9], [1, 1000], [9, 7]]) assert.ok(through(unpacker(isRaw), pack(text, { level }), step).equals(text))
    assert.ok(unpack(through(packer(isRaw, isGzip), text, 10_000)).equals(text))
  }
  // One pack after another, and one that is none.
  assert.equal(through(unpacker(false), Buffer.concat([zlib.gzipSync('чай '), zlib.gzipSync('кофе')]), 3).toString(), 'чай кофе')
  const wrong = unpacker(false)
  wrong.process(new Uint8Array(Buffer.from('это не gzip')))
  assert.equal(typeof wrong.processed(true, true), 'string')
})
