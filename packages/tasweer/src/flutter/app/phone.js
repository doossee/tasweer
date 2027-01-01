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
  /** The scripts of Tasweer itself. */
  const mine = new URL('.', document.currentScript.src).href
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
  const isRead = (method) => /^(GET|HEAD)$/.test(method)
  const isPlain = (method, body) => isRead(method) && (body ?? null) === null
  /** The same, unless the app gives up before that. */
  const unless = (signal, work) => {
    if (!signal) return work
    signal.throwIfAborted()
    return new Promise((done, failed) => {
      const stop = () => failed(signal.reason)
      signal.addEventListener('abort', stop, { once: true })
      work.then(done, failed).finally(() => signal.removeEventListener('abort', stop))
    })
  }

  const { fetch: ask, XMLHttpRequest: Asking } = window
  window.fetch = function (what, how = {}) {
    const from = what instanceof Request ? what : null
    const file = shelved(from ? from.url : String(what))
    if (file) return Promise.resolve(new Response(file))
    const url = outside(from ? from.url : String(what))
    return url ? askOut(url, from, what, how) : ask.call(window, what, how)
  }
  async function askOut(url, from, what, how) {
    const one = (name) => how?.[name] ?? from?.[name]
    if (one('mode') === 'no-cors') return ask(what, how)
    const [method, signal, headers] = [(one('method') ?? 'GET').toUpperCase(), one('signal'), [...new Headers(one('headers'))]]
    if (!(await unless(signal, isNear(url)))) {
      const got = method === 'GET' ? await unless(signal, askApp(url, headers)) : null
      return got ? Object.defineProperty(new Response(got.bytes, { status: got.status, headers: { 'content-type': got.kind } }), 'url', { value: url.href }) : ask(what, how)
    }
    // Firefox does not say whether a request has a body.
    const body = how?.body ?? (from && !isRead(method) ? await from.blob() : null)
    const res = await ask(OUT + encodeURIComponent(url.href), {
      method: isPlain(method, body) ? method : 'POST', body, signal, cache: one('cache'), credentials: 'omit',
      headers: { [HEAD]: pack({ method, headers, stays: (one('redirect') ?? 'follow') !== 'follow' }) },
    })
    const told = unpack(res.headers.get(HEAD))
    if (!told || told.failed) throw new TypeError('Failed to fetch')
    const given = new Headers(told.headers)
    // Two cookies are one line for an app, and two for a page.
    const valueOf = (name) => told.headers.flatMap(([one, value]) => (one === name ? [value] : [])).join(',')
    given.forEach = (run) => new Set(told.headers.map(([name]) => name)).forEach((name) => run(valueOf(name), name, given))
    const answer = new Response([204, 205, 304].includes(told.status) ? null : res.body, { status: told.status, statusText: told.said })
    return Object.defineProperties(answer, { url: { value: told.url }, redirected: { value: told.url !== url.href }, headers: { value: given } })
  }

  /** A picture on a phone comes the way of all requests. So where the app has said whom to trust, it is the one that gets there. */
  const askApp = async (url, headers) => (await window.tasweerPhone.bring?.(url.href, headers.flat())) ?? null

  window.XMLHttpRequest = class XMLHttpRequest extends Asking {
    #out = null
    #told = null

    open(method, address, isLater = true, ...rest) {
      const file = shelved(String(address))
      const url = isLater && !file ? outside(String(address)) : null
      this.#told = null
      this.#out = url && { url, method: method.toUpperCase(), headers: [], isOver: false }
      super.open(method, file ? this.#lend(file) : address, isLater, ...rest)
    }
    /** An address for some bytes, for as long as they are asked for. */
    #lend(bytes) {
      const address = URL.createObjectURL(bytes)
      this.addEventListener('loadend', () => URL.revokeObjectURL(address), { once: true })
      return address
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
      // The time that the app has for it runs already.
      const [since, { timeout }] = [performance.now(), this]
      const isThere = await isNear(url)
      const got = isThere || method !== 'GET' ? null : await askApp(url, headers)
      // It may have been given up by now, or begun anew.
      if (this.#out !== out || out.isOver) return
      if (timeout) this.timeout = Math.max(1, Math.round(timeout - (performance.now() - since)))
      if (isThere) {
        super.open(isPlain(method, body) ? method : 'POST', OUT + encodeURIComponent(url.href))
        super.setRequestHeader(HEAD, pack({ method, headers }))
      } else if (got) {
        this.#told = { status: got.status, said: '', url: url.href, headers: [['content-type', got.kind]] }
        super.open('GET', this.#lend(new Blob([got.bytes], { type: got.kind })))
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

  // A film and a sound that lie on the phone are asked for by their place as well.
  const source = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src')
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    ...source,
    set(address) {
      const file = shelved(String(address))
      source.set.call(this, file ? URL.createObjectURL(file) : address)
    },
  })

  // --- What Dart asks of a phone ------------------------------------------------------------------------------------------------------

  /** The files of the app, once they are there. See shelf.js. */
  let files = null
  /** A file that a person has picked is known to a page by an address, `blob:http://…`, and an app takes that for its place. */
  const picked = (path) => {
    const address = path.replace(/^\/blob:(https?):\//, 'blob:$1://')
    if (address === path) return null
    const asking = new Asking()
    try {
      asking.open('GET', address, false)
      asking.overrideMimeType('text/plain; charset=x-user-defined')
      asking.send()
    } catch {
      return null
    }
    return Uint8Array.from(asking.responseText, (one) => one.charCodeAt(0))
  }
  /** The other way around, a file of the phone may be asked for by its place, `/phone/cache/photo.png`, as if that were an address. */
  function shelved(address) {
    const url = URL.canParse(address, document.baseURI) ? new URL(address, document.baseURI) : null
    const one = (url?.origin === location.origin || url?.protocol === 'file:') && url.pathname.startsWith('/phone/') ? files?.known(decodeURIComponent(url.pathname)) : null
    return one ? new Blob([one.bytes.subarray(0, one.size)]) : null
  }

  /** By this the editor says that the app is to begin as if it had just been installed. */
  const FORGET = 'tasweer-forget'
  /** What the editor keeps for itself lies beside what the app does. */
  const isApps = (key) => !key.startsWith('tasweer-')
  const later = (ms) => new Promise((done) => setTimeout(done, ms))
  async function forget() {
    for (const key of Object.keys(localStorage).filter(isApps)) localStorage.removeItem(key)
    const gone = ({ name }) => new Promise((done) => Object.assign(indexedDB.deleteDatabase(name), { onsuccess: done, onerror: done }))
    // One that is open in another page may stay until that is closed.
    await Promise.race([Promise.all((await indexedDB.databases()).map(gone)), later(3000)])
    for (const name of await caches.keys()) await caches.delete(name)
  }
  /** Whether the app has been here before and has left something. It may be that which it stumbles over now. */
  let hasPast = false
  async function openFiles() {
    // Two pages of the app may begin at once, and what the first of them has kept by then is not what has to go.
    if (sessionStorage.getItem(FORGET)) {
      await navigator.locks.request(FORGET, async () => {
        if (!sessionStorage.getItem(FORGET)) return
        await forget()
        sessionStorage.removeItem(FORGET)
      })
    }
    const { Shelf } = await import('/__tasweer/flutter/shelf.js')
    files = new Shelf(picked)
    const bases = await indexedDB.databases()
    hasPast = bases.length > 0 || Object.keys(localStorage).some(isApps)
    await files.open()
  }
  /** How numbers of eight bytes are read and written. */
  let longs = null
  const ready = Promise.all([
    openFiles().catch((error) => console.warn(`Tasweer cannot keep the files of the app: ${error.message}`)),
    import('/__tasweer/flutter/longs.js').then((all) => (longs = all)),
  ])
  for (const what of ['pointerdown', 'keydown']) addEventListener(what, ({ isTrusted }) => isTrusted && files?.use(), true)

  /** What is done as soon as all that goes on now is done. Timers would do as well, but a browser makes those wait that are set by others, and threads that have much to tell each other took long for it then. */
  const turns = []
  /** @type {MessagePort} */
  let cord
  function soon(run) {
    if (!cord) {
      const { port1: bell, port2 } = new MessageChannel()
      bell.onmessage = () => turns.shift()()
      cord = port2
    }
    turns.push(run)
    cord.postMessage(null)
  }

  const libraryOf = (name) => window.dartDevEmbedder?.importLibrary(name)
  /** Gives Dart another member of something that the browser has itself. Each start of the app has marks of its own for these, and those of the last one are still there. */
  const lend = (owner, name, run) => {
    const all = window[owner].prototype
    for (const key of Object.getOwnPropertySymbols(all)) {
      if (key.description === `dartx.${name}`) Object.defineProperty(all, key, { configurable: true, writable: true, value(...told) { return run(this, ...told) } })
    }
  }

  /** The database engine that every phone has. It is brought when an app first asks for it. See sqlite.js. */
  let engine
  const engineOf = () => (engine ??= import('/__tasweer/flutter/sqlite.js').then(({ begin }) => begin(files)))
  /** What plugins have open, by the names of their channels. They go on with that when the app starts anew. */
  const bases = new Map()

  let brief
  /** Words that a phone shows over an app for a moment: with round ends on Android, and with small corners on an iPhone. */
  function sayBriefly(words, ground, color, size, place, seconds, isRound) {
    brief?.remove()
    if (!words) return
    const one = (brief = document.body.appendChild(Object.assign(document.createElement('div'), { textContent: words })))
    const at = place === 'top' ? { top: '64px' } : place === 'center' ? { top: '50%', translate: '0 -50%' } : { bottom: isRound ? '64px' : '44px' }
    Object.assign(one.style, {
      position: 'fixed', left: '50px', right: '50px', width: 'fit-content', margin: '0 auto', padding: isRound ? '12px 16px' : '10px', borderRadius: isRound ? '40px' : '10px', zIndex: 2147483000,
      pointerEvents: 'none', background: ground, color, font: `${size}px/1.3 system-ui, sans-serif`, textAlign: isRound ? 'center' : 'start', overflowWrap: 'anywhere', ...at,
    })
    one.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.1, 0.9, 1] }, seconds * 1000).onfinish = () => one.remove()
  }

  window.tasweerPhone = {
    home,
    /** Resolves when `files` are there. */
    ready,
    get files() {
      return files
    },
    get hasPast() {
      return hasPast
    },
    sayBriefly,
    soon,
    get isOnline() {
      return navigator.onLine
    },
    get language() {
      return navigator.language
    },
    /**
     * `how` is `read` for a name that is read and not called. `each` is for what all objects of a class have, and `readOfEach` is both: the object comes first then. And `before` is
     * done before an object does what it has always done. `native` is like `each`, for what the browser has itself. What is in no class has no owner.
     */
    stand(library, owner, name, [run], how) {
      if (how === 'native') return lend(owner, name, run)
      const its = libraryOf(library)
      const home = owner ? its?.[owner] : its
      if (!home) return
      const all = home.prototype
      const key = name.startsWith('_') && how !== '' ? Object.getOwnPropertySymbols(all).find((one) => one.description === name) ?? name : name
      const put = (where, what) => Object.defineProperty(where, key, { configurable: true, ...what })
      if (how === 'read') put(home, { get: () => run() })
      else if (how === 'readOfEach') put(all, { get() { return run(this) } })
      else if (how === 'each') put(all, { writable: true, value(...told) { return run(this, ...told) } })
      else if (how === 'before') {
        const was = all[key]
        put(all, { writable: true, value(...told) { run(this); return was.apply(this, told) } })
      } else home[name] = function (...told) { return run(...told) }
    },
    /** Bytes that one thread hands to another. Dart has a class for them of which nobody can make one. */
    handed: (materialize) => Object.assign(Object.create(libraryOf('dart:isolate').TransferableTypedData.prototype), { materialize }),
    /** Asks the database of a plugin, in its own words. @returns {Promise<{ said?: unknown, failed?: { code: string, message: string, details: unknown } }>} */
    async askBase(channel, name, told) {
      try {
        const [{ Sqflite }, sqlite] = await Promise.all([import('/__tasweer/flutter/sqflite.js'), engineOf()])
        if (!bases.has(channel)) bases.set(channel, new Sqflite(sqlite, files))
        return { said: await bases.get(channel).ask(name, told) }
      } catch ({ code = 'error', message, details = null }) {
        return { failed: { code: String(code), message, details } }
      }
    },
    /**
     * Brings what stands for the libraries that the app calls by itself, see native.js. An app that begins anew gets a new one, as with a program of a phone.
     * @param {string[]} names those that are written for the page
     */
    async haveMachine(names) {
      const [{ machineOf }, { begin }, ...more] = await Promise.all(['native', 'sqlite', ...names].map((name) => import(`/__tasweer/flutter/${name}.js`)))
      window.tasweerPhone.machine?.end()
      window.tasweerPhone.machine = machineOf(await begin(files), more.map(({ libraryOn }) => libraryOn), files, () => this.threadNow())
    },
    /** Lets Dart read and write numbers of eight bytes. See longs.js. */
    openLongs() {
      for (const [name, run] of Object.entries(longs.membersFor((order) => order === libraryOf('dart:typed_data')?.Endian.little))) lend('DataView', name, run)
    },
    passFor: (list, kind) => longs.passFor(list, kind, libraryOf('dart:_runtime')),
    /** Some packages stop an app only because it is in a browser. */
    allow() {
      const dart = libraryOf('dart:_runtime')
      const stop = dart?.assertFailed
      if (!stop || stop.isMild) return
      dart.assertFailed = Object.assign((...said) => (/^!\s*_?kIsWeb\w*$/.test(said[4] ?? '') ? undefined : stop(...said)), { isMild: true })
    },
  }
})()
