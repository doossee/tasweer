// What an app on React Native asks of other servers. Made for phones, it counts on answers that a browser would keep from it: see ../flutter/outside.js, which goes out in its place.
import { HEAD, OUT } from '../flutter/outside.js'

/** So long a server that nobody reaches is left alone. */
const REST = 10_000

/**
 * Sends what is meant for another server by way of Tasweer, as a phone would. The browser does by itself only what nothing can get lost of: it reads from a server that lets pages
 * have its answers, or goes where only its own settings lead. Runs in the page before the app, so it may use nothing from this file.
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
  /** Those that Tasweer asks from now on. Something of what they say a browser would have kept from the app. */
  const ours = new Set()
  /** Which way leads there: a server that Tasweer reaches is `near`, it is `open` when a page may have its answers as well, and if only the browser may know a way it is `far`. */
  async function wayTo({ origin, pathname }, about) {
    // A server seldom lets pages have a part of what it has, and then the first answer tells.
    if (ours.has(origin) || (shut.has(origin) && !open.has(origin))) return 'near'
    const key = `${origin}${pathname} ${pack({ ...about, headers: about.headers.map(([name, value]) => (/^content-type$/i.test(name) ? value : name)) })}`
    if (!known.has(key)) known.set(key, ask(`${OUT}?to=${encodeURIComponent(origin + pathname)}`, { headers: { [HEAD]: pack(about) } }).then((res) => (res.ok ? res.json() : 'far'), () => 'far'))
    const way = await known.get(key)
    if (way === 'far') setTimeout(() => known.delete(key), REST)
    else (way === 'open' ? open : shut).add(origin)
    return way
  }
  /** What a server has said. Once it has given something to be shown to it again, only Tasweer can do that, and the same may be so at others that belong to it. */
  const toldIn = (text, { origin }) => {
    const told = unpack(text)
    if (told?.isKept && !ours.has(origin)) ours.add(origin), known.clear()
    return told
  }
  const isRead = (method) => /^(GET|HEAD)$/.test(method)
  const isPlain = (method, body) => isRead(method) && (body ?? null) === null
  /** A phone says by itself where the parts of a form end, and so does a browser, but only when nobody has said what it is. */
  const toldWith = (headers, body) => (body instanceof FormData ? headers.filter(([name, value]) => !/^content-type$/i.test(name) || /boundary=/.test(value)) : headers)
  /** A phone sends letters of any language in a header, each as its bytes, and a browser takes nothing but bytes. Nobody means to begin another line there: a key that was read from a file often ends with one. */
  const inBytes = (value) => Array.from(new TextEncoder().encode(String(value)), (byte) => String.fromCharCode(byte)).join('').replace(/[\0\r\n]+/g, ' ').trim()
  const inHeaders = (how) => {
    const given = how?.headers
    if (!given || given instanceof Headers) return how
    return { ...how, headers: [...(Symbol.iterator in given ? given : Object.entries(given))].map(([name, value]) => [name, inBytes(value)]) }
  }

  /** The same, unless the app gives up before that. */
  const unless = (signal, work) =>
    signal
      ? new Promise((done, failed) => {
          const stop = () => failed(signal.reason)
          if (signal.aborted) return stop()
          signal.addEventListener('abort', stop, { once: true })
          work.then(done, failed).finally(() => signal.removeEventListener('abort', stop))
        })
      : work
  /** The answer as the app gets it from that server. A page cannot make one that has an address, a cookie or a number like 999. */
  function answerWith(body, { status, said, headers, url }, asked) {
    const isOdd = status < 200 || status > 599
    const dressed = (answer) => Object.defineProperties(answer, {
      ...(isOdd && { status: { value: status } }), url: { value: url }, redirected: { value: url !== asked }, headers: { value: new Headers(headers) }, clone: { value: () => dressed(Response.prototype.clone.call(answer)) },
    })
    return dressed(new Response([204, 205, 304].includes(status) ? null : body, { status: isOdd ? 500 : status, statusText: said, headers }))
  }
  window.fetch = async function (what, given = {}) {
    const from = what instanceof Request ? what : null
    const url = outside(from ? from.url : String(what))
    const how = url ? inHeaders(given) : given
    const one = (name) => how?.[name] ?? from?.[name]
    if (!url || one('mode') === 'no-cors') return ask.call(window, what, how)
    const [method, signal, isKnown] = [(one('method') ?? 'GET').toUpperCase(), one('signal'), one('credentials') === 'include']
    const headers = toldWith([...new Headers(one('headers'))], how?.body)
    const way = await unless(signal, wayTo(url, { method, headers, isKnown }))
    if (way === 'far' || (way === 'open' && isKnown)) return ask.call(window, what, how)
    const isFirst = way === 'open' && isRead(method)
    if (isFirst) {
      try {
        return await ask.call(window, what, how)
      } catch (error) {
        // A server may forget to let pages have what it says of a mistake, and the browser does not tell either.
        if (signal?.aborted) throw error
      }
    }
    // Firefox does not tell whether a request has a body.
    const body = how?.body ?? (from && !isRead(method) ? await unless(signal, from.blob()) : null)
    const res = await ask(OUT + encodeURIComponent(url.href), {
      method: isPlain(method, body) ? method : 'POST', body: body instanceof ReadableStream ? await unless(signal, new Response(body).blob()) : body, signal, cache: one('cache'), keepalive: one('keepalive'), credentials: 'omit',
      headers: { [HEAD]: pack({ method, headers, stays: (one('redirect') ?? 'follow') !== 'follow', omits: one('credentials') === 'omit' }) },
    })
    const told = toldIn(res.headers.get(HEAD), url)
    if (!told || told.failed || (one('redirect') === 'error' && /^30[12378]$/.test(told.status))) throw new TypeError('Failed to fetch')
    if (isFirst) ours.add(url.origin)
    return answerWith(res.body, told, url.href)
  }

  /**
   * What has been asked with each of them, and how far it is: it is being written (`begun`), looks for its way (`waits`), the browser tries it (`tried`), Tasweer asks (`sent`), or it is `over` before it has left.
   * One that the browser sees through by itself is not among them.
   */
  const asked = new WeakMap()
  const { open: begin, setRequestHeader, send, abort, getResponseHeader, getAllResponseHeaders } = proto
  const own = (name) => Object.getOwnPropertyDescriptor(proto, name)
  const stateOf = own('readyState').get
  /** How long the app would wait for each. The browser knows how much of that is left. */
  const [given, patience] = [new WeakMap(), own('timeout')]
  const late = () => new DOMException('The request has been sent already.', 'InvalidStateError')
  /** What the other server has said. */
  const toldBy = (request) => {
    const about = asked.get(request)
    if (about?.stage === 'sent' && !about.told && stateOf.call(request) >= 2) {
      about.told = toldIn(getResponseHeader.call(request, HEAD), about.url)
      if (about.isSecond && about.told && !about.told.failed) ours.add(about.url.origin)
    }
    return about?.told?.failed ? null : about?.told
  }
  /** Ends one that has never left. The browser has nothing to tell of that, and the app may wait for it. */
  function end(request, about, how) {
    asked.set(request, Object.assign(about, { stage: 'over', state: 4 }))
    for (const event of [new Event('readystatechange'), new ProgressEvent(how), new ProgressEvent('loadend')]) asked.get(request) === about && request.dispatchEvent(event)
    if (how === 'abort') about.state = 0
  }
  /** Sends what is ready to go, with the time that is left for it. */
  function leave(request, { since, timeout, body }) {
    if (timeout) {
      patience.set.call(request, Math.max(1, Math.round(timeout - (performance.now() - since))))
      given.set(request, timeout)
    }
    send.call(request, body)
  }
  function askOurs(request, about) {
    const { method, url, headers, body } = about
    begin.call(request, isPlain(method, body) ? method : 'POST', OUT + encodeURIComponent(url.href), true)
    setRequestHeader.call(request, HEAD, pack({ method, headers }))
    about.stage = 'sent'
    leave(request, about)
  }
  /** A server may forget to let pages have what it says of a mistake, and the browser does not tell either. Then Tasweer asks once more, and the app never hears that there was something before. */
  function tryOwn(request, about) {
    const names = ['readystatechange', 'error', 'timeout', 'loadend']
    const hide = (event) => event.stopImmediatePropagation()
    const heard = (event) => {
      if (event.type === 'readystatechange' && stateOf.call(request) < 4) return about.stop()
      if (event.type === 'timeout') return about.stop(), void request.dispatchEvent(new Event('readystatechange'))
      hide(event)
      if (event.type !== 'loadend') return
      about.stop()
      for (const name of ['readystatechange', 'loadstart']) request.addEventListener(name, hide, { capture: true, once: true })
      asked.set(request, about)
      askOurs(request, Object.assign(about, { isSecond: true }))
    }
    about.stop = () => {
      for (const name of names) request.removeEventListener(name, heard, true)
      if (asked.get(request) === about) asked.delete(request)
    }
    // Whoever listens this way is told before all others.
    for (const name of names) request.addEventListener(name, heard, true)
  }
  async function go(request, about, body) {
    const { method, url } = about
    // The time that the app has for it runs already.
    Object.assign(about, { stage: 'waits', body, headers: toldWith(about.headers, body), timeout: request.timeout, since: performance.now() })
    const timer = about.timeout && setTimeout(() => end(request, about, 'timeout'), about.timeout)
    const isKnown = request.withCredentials
    const way = await wayTo(url, { method, headers: about.headers, isKnown })
    clearTimeout(timer)
    // It may have been given up by now, or begun anew.
    if (asked.get(request) !== about || about.stage !== 'waits') return
    try {
      if (way === 'near' || (way === 'open' && !isKnown && !isRead(method))) return askOurs(request, about)
      about.stage = 'tried'
      for (const [name, value] of about.headers) setRequestHeader.call(request, name, value)
      way === 'open' && !isKnown ? tryOwn(request, about) : asked.delete(request)
      leave(request, about)
    } catch {
      end(request, about, 'error')
    }
  }
  Object.assign(proto, {
    open(method, address, isLater = true, ...rest) {
      const url = isLater ? outside(String(address)) : null
      asked.get(this)?.stop?.()
      url ? asked.set(this, { url, method: String(method).toUpperCase(), headers: [], stage: 'begun' }) : asked.delete(this)
      begin.call(this, method, address, isLater, ...rest)
    },
    setRequestHeader(name, value) {
      const about = asked.get(this)
      if (about?.stage === 'waits') throw late()
      about?.stage === 'begun' ? about.headers.push([String(name), inBytes(value)]) : setRequestHeader.call(this, name, value)
    },
    send(body = null) {
      const about = asked.get(this)
      if (about?.stage === 'waits') throw late()
      about?.stage === 'begun' ? void go(this, about, body) : send.call(this, body)
    },
    abort() {
      const about = asked.get(this)
      about?.stop?.()
      about?.stage === 'waits' ? end(this, about, 'abort') : abort.call(this)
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
  Object.defineProperty(proto, 'timeout', { ...patience, get() { return given.get(this) ?? patience.get.call(this) }, set(time) { given.delete(this); patience.set.call(this, time) } })
  Object.defineProperty(proto, 'readyState', { ...own('readyState'), get() { const about = asked.get(this); return about?.stage === 'over' ? about.state : stateOf.call(this) } })

  // An emulator of Android knows the computer that it runs on by these names.
  const home = (address) => String(address).replace(/^(\w+:\/\/)(10\.0\.2\.2|10\.0\.3\.2)(?=[:/]|$)/, '$1localhost')
  window.WebSocket = new Proxy(window.WebSocket, { construct: (target, [address, ...rest], made) => Reflect.construct(target, [home(address), ...rest], made) })
}

export const outsideScript = `(${askOutside})(${[OUT, HEAD, REST].map((one) => JSON.stringify(one)).join(', ')})`
