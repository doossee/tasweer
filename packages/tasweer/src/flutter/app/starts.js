// Runs in the page of a Flutter app that is open in Tasweer. An app that starts again is another one in the same page, and the tool of Flutter
// leaves the former one there: what it draws with, what it listens to, its lines to servers and all of its code, some twenty megabytes each time.
// On a phone a start ends with all that it has. Here it does too, or after a few of them the page would be busy with nothing but the past.
(() => {
  /** How often the app has started again. The number is another one as soon as the new code is there, and before any of it runs. */
  const now = () => window.dartDevEmbedder?.hotRestartGeneration ?? 0

  // --- What a start has open ----------------------------------------------------------------------------------------------------------

  const OWN = new URL('.', document.currentScript.src).href
  /** Whether the app itself does what is done now. The tool of Flutter and scripts of other servers, those of Firebase for instance, live on. */
  const isByApp = () => /\.dart\.lib\.js|\/dart_sdk\.js/.test(new Error().stack.match(/https?:\/\/[^\s)]+/g)?.find((address) => !address.startsWith(OWN)) ?? '')
  const open = new Set()
  /** @returns what is to be called when the app has closed it itself */
  const hold = (end) => {
    const one = { end, start: now() }
    open.add(one)
    return () => open.delete(one)
  }

  const { WebSocket: Socket, XMLHttpRequest: Asking, fetch: ask } = window
  window.WebSocket = class WebSocket extends Socket {
    constructor(...told) {
      super(...told)
      if (isByApp()) this.addEventListener('close', hold(() => this.close()))
    }
  }
  window.XMLHttpRequest = class XMLHttpRequest extends Asking {
    send(...told) {
      if (isByApp()) this.addEventListener('loadend', hold(() => this.abort()), { once: true })
      super.send(...told)
    }
  }
  /** By this all requests of a start hear that it is over. */
  let last
  const over = () => {
    if (last?.start !== now()) {
      const control = new AbortController()
      last = { start: now(), signal: control.signal }
      hold(() => control.abort())
    }
    return last.signal
  }
  window.fetch = (what, how) => {
    if (!isByApp()) return ask.call(window, what, how)
    const own = how?.signal ?? what?.signal
    return ask.call(window, what, { ...how, signal: own ? AbortSignal.any([own, over()]) : over() })
  }
  const { play } = HTMLMediaElement.prototype
  HTMLMediaElement.prototype.play = function () {
    if (isByApp()) this.addEventListener('pause', hold(() => this.pause()), { once: true })
    return play.call(this)
  }

  /** Through these the browser calls what Dart has given it: for a frame, with an answer that comes late, with news from a server. */
  const CALLS = [['dart:js_util', /^_callDartFunctionFast\d$/], ['dart:_runtime', /^dcall$/]]
  /** A library of Dart as the app has it now. A Flutter that is still to come may have another one there. */
  const libraryOf = (name) => {
    try {
      return window.dartDevEmbedder.importLibrary(name)
    } catch {
      return {}
    }
  }
  let bound = -1
  /** Each start has its own of these, and from now on they do something only for as long as it is the one that runs. */
  const bind = () => {
    if (bound === now()) return
    const start = (bound = now())
    for (const [name, isCall] of CALLS) {
      const library = libraryOf(name)
      for (const one of Object.getOwnPropertyNames(library).filter((one) => isCall.test(one))) {
        const run = library[one]
        library[one] = (...told) => (start === now() ? run(...told) : undefined)
      }
    }
  }

  // --- What it draws with and listens to ----------------------------------------------------------------------------------------------

  /** What the engine draws with. A browser gives a page sixteen of these at a time, and for one more it takes the oldest away. */
  let drawing = []
  /** What the app listens to that stays when it goes. An engine does not take all of that back, and each listener holds all of its app. */
  let listening = []
  /** Functions that come from Dart have names of Dart on them. */
  const isOfDart = (run) => typeof run === 'function' && Object.getOwnPropertySymbols(run).length > 0
  const follow = (home, isMeant = () => true) => {
    const { addEventListener, removeEventListener } = home
    home.addEventListener = function (type, run, how) {
      if (isMeant(type) && isOfDart(run)) listening.push({ thing: this, type, run, how, start: now() })
      return addEventListener.call(this, type, run, how)
    }
    home.removeEventListener = function (type, run, how) {
      if (isMeant(type)) listening = listening.filter((one) => one.thing !== this || one.type !== type || one.run !== run)
      return removeEventListener.call(this, type, run, how)
    }
  }
  for (const { prototype } of [HTMLCanvasElement, OffscreenCanvas]) {
    const { getContext } = prototype
    prototype.getContext = function (kind, ...how) {
      const context = getContext.call(this, kind, ...how)
      if (context && kind.startsWith('webgl') && new Error().stack.includes('canvaskit')) drawing.push({ context, start: now() })
      return context
    }
    // An engine that hears of a loss asks for another one. Those of former starts would fight for them for ever.
    follow(prototype, (type) => type.startsWith('webglcontext'))
  }
  for (const thing of [window, document, window.visualViewport, screen.orientation, document.fonts, navigator.connection, navigator.mediaDevices, navigator.serviceWorker]) if (thing) follow(thing)

  // --- What it has written on the page ------------------------------------------------------------------------------------------------

  /** Dart gives the things of the browser names of its own, `[dartx.toString]` for instance, and each start gives them other ones, which hold its code. */
  const NAME = /^(dartx\.|\$is_|sig[A-Z]|extensionType$|_)/
  /** A thing that Dart has been at has one of these. Libraries of others may have names with a dash in front too. */
  const MARK = /^(sigMethod|extensionType)$/
  const namesNow = () => Object.values(Object.getOwnPropertyDescriptors(window)).flatMap(({ value }) => {
    if (typeof value !== 'function' || !value.prototype) return []
    const found = [value, value.prototype].map((thing) => [thing, Object.getOwnPropertySymbols(thing).filter(({ description }) => NAME.test(description))])
    return found.some(([, names]) => names.some(({ description }) => MARK.test(description))) ? found : []
  })
  // This one Dart puts on the page when nobody has, and it would hold the first start for ever.
  if (performance.memory) window.MemoryInfo ??= Object.assign(function () {}, { prototype: Object.getPrototypeOf(performance.memory) })

  /** What was there before the app began again: the names, and elements of the engine beside its page. */
  let there = { start: -1, names: [], elements: [] }
  /** Takes away what there was in a start that is over, until it has taken so long. */
  const forget = (most) => {
    if (there.start === now()) return
    for (const element of there.elements.splice(0)) element.remove()
    for (const until = performance.now() + most; there.names.length && performance.now() < until;) {
      const [thing, names] = there.names.pop()
      for (const name of names) delete thing[name]
    }
  }
  /** It is a fifth of a second for one start, so it is done bit by bit while the app rests, or beside it when it never does. */
  const later = () => requestIdleCallback((idle) => {
    forget(Math.max(8, idle.timeRemaining()))
    if (there.start !== now() && there.names.length) later()
  }, { timeout: 100 })

  /** Letters and pictures of former starts stay in the memory of what draws, and nobody can take them out of there. It has room for four times as much. */
  const FULL = 1 << 30

  /** Ends what is still there of former starts. Nothing of the app hears of that any more. */
  const end = () => {
    const isLeft = ({ start }) => start < now()
    for (const one of [...open].filter(isLeft)) {
      open.delete(one)
      one.end()
    }
    for (const { thing, type, run, how } of listening.filter(isLeft)) thing.removeEventListener(type, run, how)
    for (const { context } of drawing.filter(isLeft)) context.getExtension('WEBGL_lose_context')?.loseContext()
    drawing = drawing.filter((one) => !isLeft(one))
  }

  window.tasweerStarts = {
    /** The app is about to begin again. The new code is still being made, so there is time for what is left of the start before. */
    look() {
      // The last one may have been stopped before it has come up. Of the first one there may be no code yet.
      if (now() > 0) bind()
      end()
      forget(Infinity)
      there = { start: now(), names: namesNow(), elements: [...document.body.children].filter(({ localName }) => localName.startsWith('flt-')) }
    },
    /** The app is there, and nothing of the former one is needed any more. */
    leave() {
      bind()
      end()
      // The tools of the browser show the things of Dart by the code of the first start otherwise.
      if (window.devtoolsFormatters && now() > 0) window.dartDevEmbedder.debugger.registerDevtoolsFormatter?.()
      later()
    },
    get isFull() {
      return window.flutterCanvasKit?.HEAPU8?.length > FULL
    },
  }
})()
