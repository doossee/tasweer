// What the app asks of other servers. A page may read an answer only when the server has agreed to that, and many of them have never heard of
// it, because nobody asks on a phone. So such requests come here from the page (see app/phone.js), and go out the way they do from a phone.
// An app on React Native has its own half of this in the page (see ../expo/outside.js).
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import tls from 'node:tls'

/** The address follows it. */
export const OUT = '/__tasweer/flutter/out/'
/** What the page has to say of a request, and what it hears of the answer, apart from the bodies. Another site cannot send it. */
export const HEAD = 'x-tasweer-out'
const pack = (data) => encodeURIComponent(JSON.stringify(data))
const unpack = (text) => JSON.parse(decodeURIComponent(text))
async function read(stream) {
  const all = []
  for await (const part of stream) all.push(part)
  return Buffer.concat(all)
}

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

/** A page says these things without asking first, and sends what has such a type. */
const [PLAIN, PLAIN_TYPE] = [/^(accept|accept-language|content-language|range)$/, /^(application\/x-www-form-urlencoded|multipart\/form-data|text\/plain)\b/i]
const listIn = (said = '') => said.toLowerCase().split(',').map((one) => one.trim())
/** Whether a server lets a page at `origin` have its answers. It is asked in the very words that a browser has for that, and those change nothing there. */
async function isOpen(url, { method, headers, isKnown }, origin) {
  const names = headers.flatMap(([name, value]) => (PLAIN.test(name.toLowerCase()) || (/^content-type$/i.test(name) && PLAIN_TYPE.test(value)) ? [] : [name.toLowerCase()])).sort()
  const asked = [['origin', origin], ['access-control-request-method', method], ...(names.length ? [['access-control-request-headers', names.join(',')]] : [])]
  let upstream
  const timer = setTimeout(() => upstream.destroy(new Error('no answer')), PATIENCE)
  try {
    const answer = await send(url, { method: 'OPTIONS', headers: asked }, { begun: (one) => (upstream = one) })
    answer.on('error', () => {}).resume()
    const said = (what) => answer.headers[`access-control-allow-${what}`]
    const takes = (what, one) => listIn(said(what)).some((name) => name === one || (name === '*' && !isKnown && one !== 'authorization'))
    const isForUs = said('origin') === origin ? !isKnown || said('credentials') === 'true' : said('origin') === '*' && !isKnown
    return answer.statusCode >= 200 && answer.statusCode < 300 && isForUs && (/^(GET|HEAD|POST)$/.test(method) || takes('methods', method.toLowerCase())) && names.every((name) => takes('headers', name))
  } finally {
    clearTimeout(timer)
  }
}
/** Which way a request goes: the browser does all by itself where a server is `open` to pages. One that is not may be `near`, and is asked from here. */
async function wayTo(url, asked, origin) {
  if (!HOME.has(url.hostname) && (await isOpen(url, asked, origin).catch(() => false))) return 'open'
  return (await isNear(url)) ? 'near' : 'far'
}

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

/** What servers have given an app on a phone to show it again. The phone keeps that, and the app never sees to it. */
export class Cookies {
  #all = new Map()

  keep({ hostname, pathname }, lines = []) {
    for (const line of lines) {
      const [[name, value], ...more] = line.split(';').map((part) => { const [key, ...its] = part.split('='); return [key.trim(), its.length ? its.join('=').trim() : null] })
      const told = Object.fromEntries(more.map(([key, its]) => [key.toLowerCase(), its ?? '']))
      const domain = told.domain?.replace(/^\./, '').toLowerCase()
      if (!name || value === null || (domain && !isWithin(hostname, domain))) continue
      const path = told.path?.startsWith('/') ? told.path : pathname.slice(0, pathname.lastIndexOf('/')) || '/'
      const [age, date] = [Number(told['max-age'] || NaN), Date.parse(told.expires)]
      const until = !Number.isNaN(age) ? Date.now() + age * 1000 : Number.isNaN(date) ? Infinity : date
      const key = JSON.stringify([domain || hostname, path, name])
      if (until <= Date.now()) this.#all.delete(key)
      else this.#all.set(key, { name, value, host: domain || hostname, isWide: Boolean(domain), path, isSecure: 'secure' in told, until })
    }
  }
  /** What goes along with a request there. */
  for(url) {
    const isHere = ({ host, isWide, path, isSecure: needs, until }) =>
      (isWide ? isWithin(url.hostname, host) : url.hostname === host) && (url.pathname === path || url.pathname.startsWith(path.replace(/\/?$/, '/'))) && (!needs || isSecure(url)) && until > Date.now()
    return [...this.#all.values()].filter(isHere).sort((a, b) => b.path.length - a.path.length).map(({ name, value }) => `${name}=${value}`).join('; ')
  }
}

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
    if (body?.pipe) body.pipe(upstream)
    else upstream.end(body ?? undefined)
  })

/** Goes to other addresses the way `dart:io` does. With `cookies` it is the phone that does it, and then what has been sent goes along, or something is only to be read there. */
async function answerOf(url, asked, sent, cookies) {
  let { method, headers } = asked
  for (let step = 0; ; step++) {
    const kept = headers.some(([name]) => /^cookie$/i.test(name)) ? '' : cookies?.for(url)
    const answer = await send(url, { method, headers: kept ? [...headers, ['cookie', kept]] : headers }, sent)
    const { statusCode: status, headers: { location, 'set-cookie': given } } = answer
    cookies?.keep(url, given)
    const goes = location && !asked.stays && (cookies || /^(GET|HEAD)$/.test(method) ? MOVED.has(status) : method === 'POST' && status === 303)
    if (!goes) return { answer, url }
    answer.resume()
    if (step === MOST) throw new Error('too many addresses')
    const next = new URL(location, url)
    if (!isWithin(next.hostname, url.hostname)) headers = headers.filter(([name]) => !SECRET.test(name))
    url = next
    if (cookies && (method === 'HEAD' || (status !== 303 && !(method === 'POST' && /^30[12]$/.test(status))))) continue
    if (cookies) headers = headers.filter(([name]) => !/^content-/i.test(name))
    if (cookies || status === 303) method = 'GET'
    sent = { begun: sent.begun }
  }
}

/** What the browser itself has to know of an answer. The rest is for the app alone: a cookie, for one, would become one of the editor. */
const KEPT = ['content-type', 'content-encoding', 'content-length', 'etag', 'last-modified', 'expires']
const pairsOf = (list) => Array.from({ length: list.length / 2 }, (_, i) => [list[i * 2].toLowerCase(), list[i * 2 + 1]])

/** Gives an answer of another server to the page. `by` is what an app says of itself when it says nothing, and `cookies` are kept for one that leaves that to the phone. */
export async function goOut(req, res, { by, cookies }) {
  const refuse = (status) => void res.writeHead(status, { 'content-type': 'text/plain' }).end()
  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin') return refuse(403)
  let url, asked
  try {
    const at = new URL(req.url, 'http://localhost')
    const to = at.searchParams.get('to')
    url = new URL(to ?? decodeURIComponent(at.pathname.slice(OUT.length)))
    if (!/^https?:$/.test(url.protocol)) return refuse(400)
    const way = async () => (req.headers[HEAD] ? wayTo(url, unpack(req.headers[HEAD]), `http://${req.headers.host}`) : isNear(url))
    if (to !== null) return void res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(await way()))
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
    // A phone may have to send it once more, to another address.
    const body = !hasBody ? null : cookies ? await read(req) : req
    const found = await answerOf(url, { ...asked, headers: all }, { ...(body && { body, size: cookies ? body.length : req.headers['content-length'] }), begun: (one) => (upstream = one) }, cookies)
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
