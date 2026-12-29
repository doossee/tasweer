// Runs in the page before the app of Flutter does. An app that is made for phones counts on things that a browser does not have or does not let it do,
// and here it gets them. See phone.dart for those of Dart.
(() => {
  // --- What the app asks of other servers ---------------------------------------------------------------------------------------------

  // A browser gives the answer to a page only when the server has agreed to that, and many servers of apps have never heard of it. So Tasweer asks them,
  // the way that a phone does. See outside.js.
  const OUT = '/__tasweer/flutter/out/'
  const HEAD = 'x-tasweer-out'
  const pack = (data) => encodeURIComponent(JSON.stringify(data))
  const unpack = (text) => (text ? JSON.parse(decodeURIComponent(text)) : null)
  /** From here come the letters and the parts of Flutter itself. Any page may read them, and the browser keeps them. */
  const OPEN = /^((fonts|www)\.gstatic|fonts\.googleapis)\.com$/
  const mine = document.currentScript.src
  /** Whether the app itself asks. Scripts of other servers, such as those of Firebase or of maps, know what a browser is. */
  const isOurs = () => {
    const from = (new Error().stack?.match(/https?:\/\/[^\s)]+/g) ?? []).find((address) => !address.startsWith(mine))
    return !from || new URL(from).origin === location.origin
  }
  const outside = (address) => {
    if (!URL.canParse(address, document.baseURI)) return null
    const url = new URL(address, document.baseURI)
    return /^https?:$/.test(url.protocol) && url.origin !== location.origin && !OPEN.test(url.hostname) && isOurs() ? url : null
  }
  const known = new Map()
  /** Whether Tasweer reaches that server. If not, the browser may: it goes by the settings of the computer. */
  const isNear = ({ origin }) => {
    if (!known.has(origin)) {
      const asked = ask(`${OUT}?to=${encodeURIComponent(origin)}`).then((res) => res.ok && res.json(), () => false)
      known.set(origin, asked)
      void asked.then((is) => is || setTimeout(() => known.delete(origin), 10_000))
    }
    return known.get(origin)
  }
  const isPlain = (method, body) => /^(GET|HEAD)$/.test(method) && (body ?? null) === null

  const { fetch: ask, XMLHttpRequest: Asking } = window
  window.fetch = function (what, how = {}) {
    const from = what instanceof Request ? what : null
    const url = outside(from ? from.url : String(what))
    return url ? askOut(url, from, what, how) : ask.call(window, what, how)
  }
  async function askOut(url, from, what, how) {
    if (how.mode === 'no-cors') return ask(what, how)
    const method = (how.method ?? from?.method ?? 'GET').toUpperCase()
    const body = how.body ?? (from?.body ? await from.blob() : null)
    if (!(await isNear(url))) {
      const got = method === 'GET' ? await askApp(url, [...new Headers(how.headers ?? from?.headers)]) : null
      return got ? new Response(got.bytes, { status: got.status, headers: { 'content-type': got.kind } }) : ask(what, how)
    }
    const redirect = how.redirect ?? from?.redirect ?? 'follow'
    const res = await ask(OUT + encodeURIComponent(url.href), {
      method: isPlain(method, body) ? method : 'POST', body, signal: how.signal ?? from?.signal, credentials: 'omit',
      headers: { [HEAD]: pack({ method, headers: [...new Headers(how.headers ?? from?.headers)], stays: redirect !== 'follow' }) },
    })
    const told = unpack(res.headers.get(HEAD))
    if (!told || told.failed) throw new TypeError('Failed to fetch')
    const headers = new Headers(told.headers)
    const all = Map.groupBy(told.headers, ([name]) => name)
    // Two cookies are one line for an app, and two for a page.
    headers.forEach = (run) => all.forEach((list, name) => run(list.map(([, value]) => value).join(','), name, headers))
    const answer = new Response([204, 205, 304].includes(told.status) ? null : res.body, { status: told.status, statusText: told.said })
    return Object.defineProperties(answer, { url: { value: told.url }, redirected: { value: told.url !== url.href }, headers: { value: headers } })
  }

  /** A picture on a phone comes the way of all requests. So where the app has said whom to trust, it is the one that gets there. */
  const askApp = async (url, headers) => (await window.tasweerPhone.bring?.(url.href, headers.flat())) ?? null

  window.XMLHttpRequest = class XMLHttpRequest extends Asking {
    #out = null
    #told = null

    open(method, address, isLater = true, ...rest) {
      const url = isLater ? outside(String(address)) : null
      this.#told = null
      this.#out = url && { url, method: method.toUpperCase(), headers: [], isOver: false }
      super.open(method, address, isLater, ...rest)
    }
    setRequestHeader(name, value) {
      if (this.#out) this.#out.headers.push([name, String(value)])
      else super.setRequestHeader(name, value)
    }
    send(body = null) {
      if (this.#out) void this.#go(this.#out, body)
      else super.send(body)
    }
    async #go(out, body) {
      const { method, headers, url } = out
      const isThere = await isNear(url)
      const got = isThere || method !== 'GET' ? null : await askApp(url, headers)
      // It may have been given up by now, or begun anew.
      if (this.#out !== out || out.isOver) return
      if (isThere) {
        super.open(isPlain(method, body) ? method : 'POST', OUT + encodeURIComponent(url.href))
        super.setRequestHeader(HEAD, pack({ method, headers }))
      } else if (got) {
        this.#told = { status: got.status, said: '', url: url.href, headers: [['content-type', got.kind]] }
        const kept = URL.createObjectURL(new Blob([got.bytes], { type: got.kind }))
        this.addEventListener('loadend', () => URL.revokeObjectURL(kept), { once: true })
        super.open('GET', kept)
      } else {
        this.#out = null
        for (const [name, value] of headers) super.setRequestHeader(name, value)
      }
      super.send(body)
    }
    abort() {
      if (this.#out) this.#out.isOver = true
      super.abort()
    }

    /** What the other server has said. */
    #said() {
      if (this.#out && !this.#told && super.readyState >= 2) this.#told = unpack(super.getResponseHeader(HEAD))
      return this.#told?.failed ? null : this.#told
    }
    get status() {
      return this.#said() && super.status ? this.#told.status : super.status
    }
    get statusText() {
      return this.#said() && super.status ? this.#told.said : super.statusText
    }
    get responseURL() {
      return this.#said() && super.responseURL ? this.#told.url : super.responseURL
    }
    getAllResponseHeaders() {
      return this.#said() ? this.#told.headers.map(([name, value]) => `${name}: ${value}\r\n`).join('') : super.getAllResponseHeaders()
    }
    getResponseHeader(name) {
      if (!this.#said()) return super.getResponseHeader(name)
      const all = this.#told.headers.filter(([one]) => one === name.toLowerCase())
      return all.length ? all.map(([, value]) => value).join(', ') : null
    }
  }

  /** An emulator of Android knows the computer that it runs on by these names. */
  const home = (address) => String(address).replace(/^(\w+:\/\/)(10\.0\.2\.2|10\.0\.3\.2)(?=[:/]|$)/, '$1localhost')
  const { WebSocket: Socket } = window
  window.WebSocket = class WebSocket extends Socket {
    constructor(address, ...rest) {
      super(home(address), ...rest)
    }
  }

  // --- What Dart asks of a phone ------------------------------------------------------------------------------------------------------

  /**
   * The files of the app, by their places. A folder is one with a slash at the end. They are there for as long as the page is, however often the app starts anew.
   * `bytes` may be longer than the file, for it to grow.
   */
  const kept = new Map()
  const files = {
    size: (path) => kept.get(path)?.size ?? -1,
    read(path, from = 0, to = Infinity) {
      const one = kept.get(path)
      return one ? one.bytes.slice(from, Math.min(to, one.size)) : null
    },
    write: (path, bytes) => void kept.set(path, { bytes, size: bytes.length, at: Date.now() }),
    /** Puts some of it at a place in the file. */
    put(path, at, part) {
      const one = kept.get(path)
      const size = Math.max(one.size, at + part.length)
      if (size > one.bytes.length) {
        const next = new Uint8Array(Math.max(size, one.bytes.length * 2))
        next.set(one.bytes.subarray(0, one.size))
        one.bytes = next
      }
      one.bytes.set(part, at)
      Object.assign(one, { size, at: Date.now() })
    },
    /** Makes it as long as that. */
    cut(path, size) {
      const one = kept.get(path)
      const next = new Uint8Array(size)
      next.set(one.bytes.subarray(0, Math.min(size, one.size)))
      Object.assign(one, { bytes: next, size, at: Date.now() })
    },
    drop: (path) => void kept.delete(path),
    since: (path) => kept.get(path)?.at ?? 0,
    names: () => [...kept.keys()],
  }
  const libraryOf = (name) => window.dartDevEmbedder?.importLibrary(name)

  window.tasweerPhone = {
    home,
    files,
    get isOnline() {
      return navigator.onLine
    },
    get language() {
      return navigator.language
    },
    stand(library, owner, name, [run], isRead) {
      const home = libraryOf(library)?.[owner]
      if (!home) return
      if (isRead) Object.defineProperty(home, name, { configurable: true, get: () => run() })
      else home[name] = run
    },
    /** Some packages stop an app only because it is in a browser. */
    allow() {
      const dart = libraryOf('dart:_runtime')
      const stop = dart?.assertFailed
      if (!stop || stop.isMild) return
      dart.assertFailed = Object.assign((...said) => (/^!\s*_?kIsWeb\w*$/.test(said[4] ?? '') ? undefined : stop(...said)), { isMild: true })
    },
  }
})()
