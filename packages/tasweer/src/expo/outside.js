// What an app on React Native asks of other servers. Made for phones, it counts on answers that a browser would keep from it: see ../flutter/outside.js, which goes out in its place.
import { HEAD, OUT } from '../flutter/outside.js'

/** So long a server that nobody reaches is left alone. */
const REST = 10_000

/**
 * Sends what is meant for another server by way of Tasweer, where that server does not let pages have its answers. All else the browser does by itself.
 * Runs in the page before the app, so it may use nothing from this file.
 */
function askOutside(OUT, HEAD, REST) {
  const pack = (data) => encodeURIComponent(JSON.stringify(data))
  const unpack = (text) => (text ? JSON.parse(decodeURIComponent(text)) : null)
  const { fetch: ask } = window
  const proto = XMLHttpRequest.prototype

  const outside = (address) => {
    const url = URL.canParse(address, document.baseURI) ? new URL(address, document.baseURI) : null
    return url && /^https?:$/.test(url.protocol) && url.origin !== location.origin ? url : null
  }
  const known = new Map()
  /** Servers that have let a page have an answer, and those that have not. */
  const [open, shut] = [new Set(), new Set()]
  /** Whether Tasweer is to ask there. */
  async function isOurs({ origin, pathname }, about) {
    // A server seldom lets pages have a part of what it has, and then the first answer tells.
    if (shut.has(origin) && !open.has(origin)) return true
    const key = `${origin}${pathname} ${pack({ ...about, headers: about.headers.map(([name, value]) => (/^content-type$/i.test(name) ? value : name)) })}`
    if (!known.has(key)) known.set(key, ask(`${OUT}?to=${encodeURIComponent(origin + pathname)}`, { headers: { [HEAD]: pack(about) } }).then((res) => (res.ok ? res.json() : 'far'), () => 'far'))
    const way = await known.get(key)
    if (way === 'far') setTimeout(() => known.delete(key), REST)
    else (way === 'open' ? open : shut).add(origin)
    return way === 'near'
  }
  const isPlain = (method, body) => /^(GET|HEAD)$/.test(method) && (body ?? null) === null
  /** A phone says by itself where the parts of a form end, and so does a browser, but only when nobody has said what it is. */
  const toldWith = (headers, body) => (body instanceof FormData ? headers.filter(([name, value]) => !/^content-type$/i.test(name) || /boundary=/.test(value)) : headers)

  window.fetch = async function (what, how = {}) {
    const from = what instanceof Request ? what : null
    const url = outside(from ? from.url : String(what))
    const one = (name) => how?.[name] ?? from?.[name]
    if (!url || one('mode') === 'no-cors') return ask.call(window, what, how)
    const method = (one('method') ?? 'GET').toUpperCase()
    const headers = toldWith([...new Headers(one('headers'))], how?.body)
    if (!(await isOurs(url, { method, headers, isKnown: one('credentials') === 'include' }))) return ask.call(window, what, how)
    const body = how?.body ?? (from?.body ? await from.blob() : null)
    const res = await ask(OUT + encodeURIComponent(url.href), {
      method: isPlain(method, body) ? method : 'POST', body, signal: one('signal'), credentials: 'omit',
      headers: { [HEAD]: pack({ method, headers, stays: (one('redirect') ?? 'follow') !== 'follow' }) },
    })
    const told = unpack(res.headers.get(HEAD))
    if (!told || told.failed) throw new TypeError('Failed to fetch')
    const answer = new Response([204, 205, 304].includes(told.status) ? null : res.body, { status: told.status, statusText: told.said })
    return Object.defineProperties(answer, { url: { value: told.url }, redirected: { value: told.url !== url.href }, headers: { value: new Headers(told.headers) } })
  }

  /** What has been asked with each of them. */
  const asked = new WeakMap()
  const { open: begin, setRequestHeader, send, abort, getResponseHeader, getAllResponseHeaders } = proto
  const own = (name) => Object.getOwnPropertyDescriptor(proto, name)
  const stateOf = own('readyState').get
  /** What the other server has said. */
  const toldBy = (request) => {
    const about = asked.get(request)
    if (about?.isSent && !about.told && stateOf.call(request) >= 2) about.told = unpack(getResponseHeader.call(request, HEAD))
    return about?.told?.failed ? null : about?.told
  }
  async function go(request, about, body) {
    const { method, url } = about
    const headers = toldWith(about.headers, body)
    const isMine = await isOurs(url, { method, headers, isKnown: request.withCredentials })
    // It may have been given up by now, or begun anew.
    if (asked.get(request) !== about) return
    if (isMine) {
      begin.call(request, isPlain(method, body) ? method : 'POST', OUT + encodeURIComponent(url.href), true)
      setRequestHeader.call(request, HEAD, pack({ method, headers }))
      about.isSent = true
    } else {
      asked.delete(request)
      for (const [name, value] of headers) setRequestHeader.call(request, name, value)
    }
    send.call(request, body)
  }
  Object.assign(proto, {
    open(method, address, isLater = true, ...rest) {
      const url = isLater ? outside(String(address)) : null
      url ? asked.set(this, { url, method: String(method).toUpperCase(), headers: [], isSent: false, told: null }) : asked.delete(this)
      begin.call(this, method, address, isLater, ...rest)
    },
    setRequestHeader(name, value) {
      const about = asked.get(this)
      about && !about.isSent ? about.headers.push([name, String(value)]) : setRequestHeader.call(this, name, value)
    },
    send(body = null) {
      const about = asked.get(this)
      about ? void go(this, about, body) : send.call(this, body)
    },
    abort() {
      if (!asked.get(this)?.isSent) asked.delete(this)
      abort.call(this)
    },
    getAllResponseHeaders() {
      return toldBy(this)?.headers.map(([name, value]) => `${name}: ${value}\r\n`).join('') ?? getAllResponseHeaders.call(this)
    },
    getResponseHeader(name) {
      const told = toldBy(this)
      if (!told) return getResponseHeader.call(this, name)
      const all = told.headers.flatMap(([one, value]) => (one === String(name).toLowerCase() ? [value] : []))
      return all.length ? all.join(', ') : null
    },
  })
  for (const [name, its] of [['status', 'status'], ['statusText', 'said'], ['responseURL', 'url']]) {
    const plain = own(name)
    Object.defineProperty(proto, name, { ...plain, get() { const said = plain.get.call(this); return (said && toldBy(this)?.[its]) || said } })
  }

  // An emulator of Android knows the computer that it runs on by these names.
  const home = (address) => String(address).replace(/^(\w+:\/\/)(10\.0\.2\.2|10\.0\.3\.2)(?=[:/]|$)/, '$1localhost')
  window.WebSocket = new Proxy(window.WebSocket, { construct: (target, [address, ...rest], made) => Reflect.construct(target, [home(address), ...rest], made) })
}

export const outsideScript = `(${askOutside})(${[OUT, HEAD, REST].map((one) => JSON.stringify(one)).join(', ')})`
