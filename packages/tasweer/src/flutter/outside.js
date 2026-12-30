// What the app asks of other servers. A page may read an answer only when the server has agreed to that, and many of them have never heard of
// it, because nobody asks on a phone. So such requests come here from the page (see app/phone.js), and go out the way they do from a phone.
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import tls from 'node:tls'

/** The address follows it. */
export const OUT = '/__tasweer/flutter/out/'
/** What the page has to say of a request, and what it hears of the answer, apart from the bodies. Another site cannot send it. */
const HEAD = 'x-tasweer-out'
const pack = (data) => encodeURIComponent(JSON.stringify(data))
const unpack = (text) => JSON.parse(decodeURIComponent(text))

/** By these names an emulator of Android knows the computer that it runs on. */
const HOME = new Set(['10.0.2.2', '10.0.3.2'])
export const homeOf = (host) => (HOME.has(host) ? 'localhost' : host)
const isSecure = ({ protocol }) => protocol === 'https:'
const placeOf = (url) => ({ hostname: homeOf(url.hostname).replace(/^\[|\]$/g, ''), port: Number(url.port) || (isSecure(url) ? 443 : 80) })

const PATIENCE = 5000
/** Whether a server can be reached from here. If not, a browser may still know a way: it goes by the settings of the computer. */
export const isNear = (url) =>
  new Promise((done) => {
    const { hostname: host, port } = placeOf(url)
    const socket = isSecure(url) ? tls.connect({ host, port, ...(net.isIP(host) ? {} : { servername: host }) }) : net.connect({ host, port })
    const end = (is) => {
      socket.destroy()
      done(is)
    }
    socket.setTimeout(PATIENCE, () => end(false))
    socket.once(isSecure(url) ? 'secureConnect' : 'connect', () => end(true)).once('error', () => end(false))
  })

/** An answer with such a number is another address. */
const MOVED = new Set([301, 302, 303, 307, 308])
const MOST = 5
/** Not for a server that the first one points to. */
const SECRET = /^(authorization|cookie|www-authenticate)$/i
/** Of these the connection takes care itself. */
const OWN = /^(connection|content-length|keep-alive|transfer-encoding|upgrade)$/i
const isWithin = (one, other) => one === other || one.endsWith(`.${other}`)

/**
 * @typedef {object} Asked
 * @property {string} method
 * @property {[string, string][]} headers those that the app has given, and no others
 * @property {boolean} [stays] whether another address is the answer, and nobody goes there
 */

/** Sends one request. @returns {Promise<http.IncomingMessage>} */
const send = (url, { method, headers }, { body = null, size, begun }) =>
  new Promise((done, failed) => {
    // A connection that was open before may close just now. What has a body is sent only once, so it gets one of its own.
    const upstream = (isSecure(url) ? https : http).request(url, { ...placeOf(url), method, ...(body && { agent: false }) })
    begun(upstream)
    upstream.setHeader('host', url.host)
    for (const [name, value] of headers) if (!OWN.test(name)) upstream.setHeader(name, value)
    if (size) upstream.setHeader('content-length', size)
    upstream.once('response', done)
    upstream.once('error', (error) => (!body && upstream.reusedSocket && error.code === 'ECONNRESET' ? send(url, { method, headers }, { begun }).then(done, failed) : failed(error)))
    if (body) body.pipe(upstream)
    else upstream.end()
  })

/** Goes to other addresses the way `dart:io` does. */
async function answerOf(url, asked, sent) {
  let { method, headers } = asked
  for (let step = 0; ; step++) {
    const answer = await send(url, { method, headers }, sent)
    const { statusCode: status, headers: { location } } = answer
    const goes = location && !asked.stays && (/^(GET|HEAD)$/.test(method) ? MOVED.has(status) : method === 'POST' && status === 303)
    if (!goes) return { answer, url }
    answer.resume()
    if (step === MOST) throw new Error('too many addresses')
    const next = new URL(location, url)
    if (!isWithin(next.hostname, url.hostname)) headers = headers.filter(([name]) => !SECRET.test(name))
    if (status === 303) method = 'GET'
    ;[url, sent] = [next, { begun: sent.begun }]
  }
}

/** What the browser itself has to know of an answer. The rest is for the app alone: a cookie, for one, would become one of the editor. */
const KEPT = ['content-type', 'content-encoding', 'content-length', 'etag', 'last-modified', 'expires']
const pairsOf = (list) => Array.from({ length: list.length / 2 }, (_, i) => [list[i * 2].toLowerCase(), list[i * 2 + 1]])

/** Gives an answer of another server to the page. `by` is what an app says of itself when it says nothing. */
export async function goOut(req, res, { by }) {
  const refuse = (status) => void res.writeHead(status, { 'content-type': 'text/plain' }).end()
  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin') return refuse(403)
  let url, asked
  try {
    const at = new URL(req.url, 'http://localhost')
    const to = at.searchParams.get('to')
    url = new URL(to ?? decodeURIComponent(at.pathname.slice(OUT.length)))
    if (!/^https?:$/.test(url.protocol)) return refuse(400)
    if (to !== null) return void res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(await isNear(url)))
    if (!req.headers[HEAD]) return refuse(403)
    asked = unpack(req.headers[HEAD])
  } catch {
    return refuse(400)
  }
  const { method, headers } = asked
  const has = (name) => headers.some(([one]) => one.toLowerCase() === name)
  const hasBody = Number(req.headers['content-length']) > 0 || 'transfer-encoding' in req.headers
  const all = [...headers]
  if (!has('user-agent')) all.push(['user-agent', by])
  if (!has('accept-encoding')) all.push(['accept-encoding', 'gzip'])
  if (hasBody && !has('content-type') && req.headers['content-type']) all.push(['content-type', req.headers['content-type']])
  // The browser asks whether what it has kept is still the same.
  const again = ['if-none-match', 'if-modified-since'].filter((name) => req.headers[name] && !has(name))
  for (const name of again) all.push([name, req.headers[name]])
  let upstream
  res.once('close', () => upstream?.destroy())
  try {
    const found = await answerOf(url, { ...asked, headers: all }, { ...(hasBody && { body: req, size: req.headers['content-length'] }), begun: (one) => (upstream = one) })
    const { answer } = found
    const { statusCode: status, statusMessage: said } = answer
    const isSame = status === 304 && again.length > 0
    const told = { status, said, url: found.url.href, headers: pairsOf(answer.rawHeaders) }
    const kept = Object.fromEntries(KEPT.flatMap((name) => (answer.headers[name] ? [[name, answer.headers[name]]] : [])))
    // Where the server has not said how long an answer is good, a browser would think of something.
    const good = answer.headers['cache-control'] ?? (answer.headers.expires ? null : 'no-cache')
    // The page would never hear of an answer that the browser acts on itself.
    res.writeHead(isSame || (status >= 200 && status !== 304 && !MOVED.has(status)) ? status : 200, { ...kept, ...(good && { 'cache-control': good }), vary: HEAD, ...(!isSame && { [HEAD]: pack(told) }) })
    res.flushHeaders()
    answer.once('error', () => res.destroy())
    answer.pipe(res)
  } catch (error) {
    if (res.headersSent || res.destroyed) return void res.destroy()
    // A connection that ends without a word the browser would try once more, and then the server would hear the same twice.
    res.writeHead(502, { [HEAD]: pack({ failed: error.code ?? error.message }), 'cache-control': 'no-store', 'content-length': 1 })
    res.flushHeaders()
    setImmediate(() => res.destroy())
  }
}
