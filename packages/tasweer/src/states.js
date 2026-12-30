// Shows a page the way it looks without data, with a failed request, or while it waits.
// Only the page inside the editor is affected: the chosen state lives in the editor's tab.

export const STATE_KEY = 'tasweer-state'
/** What a page tells its server in, when that one makes a part of it anew. */
export const STATE_TOLD = 'x-tasweer-state'
export const FAILED = { error: 'Tasweer: так выглядит ошибка сервера', message: 'Tasweer: так выглядит ошибка сервера' }

/**
 * What a state means for the requests of a site. It runs in the page as well as on a server, so it may use nothing from this file.
 * @param {'empty' | 'error' | 'loading'} state
 */
export function rulesOf(state) {
  /** Without the visitor and the settings of the site there would be a sign-in page instead of the state. */
  const SERVICE = /\/(auth|oauth2?|sessions?|me|self|whoami|current[-_]?user|user|login|log-?in|sign-?in|refresh|token|csrf|csrf-?token|config|features?|flags|locales?|i18n|translations)(\/v\d+)?\/?$|\/(auth|oauth2?|locales?|i18n)\//i
  const READS = /^(GET|HEAD)$/i
  const ASKS = /\/(graphql|gql|query|search|list|filter)\/?$/i
  const TOTAL = /^(total|count)$|(total|count)$|^total/i
  const MORE = /^has(Next|More|Previous)/i
  const empty = (value, name = '') => {
    if (Array.isArray(value)) return []
    // Data that a framework has got by itself may hold more than what JSON does.
    if (typeof value?.then === 'function') return value.then((one) => empty(one, name))
    if (value instanceof Map || value instanceof Set) return new value.constructor()
    if (value && typeof value === 'object') return [Object.prototype, null].includes(Object.getPrototypeOf(value)) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, empty(v, k)])) : value
    if (typeof value === 'number' && TOTAL.test(name)) return 0
    if (value === true && MORE.test(name)) return false
    return value
  }
  return {
    empty,
    emptyText(text) {
      try {
        return JSON.stringify(empty(JSON.parse(text)))
      } catch {
        return text
      }
    },
    /** Sending something always reaches the server when there is nothing to show instead. */
    concerns: ({ protocol, pathname }, method = 'GET') => /^https?:$/.test(protocol) && !SERVICE.test(pathname) && (state !== 'empty' || READS.test(method) || ASKS.test(pathname)),
  }
}

/** Runs in the page before the app, so it may use nothing from this file. */
function pageStates(key, told, failed, failing, rulesOf, later) {
  if (window.parent === window) return
  let state = null
  try {
    state = sessionStorage.getItem(key)
  } catch {}
  if (!['empty', 'error', 'loading'].includes(state)) return
  const seen = (window.tasweerState = { state, caught: 0 })
  const { empty, emptyText, concerns: isMeant } = rulesOf(state)

  /** Code and files of the site. Data may be called like a file too: `/api/teas.json`. */
  const OWN = /^\/(@|src\/|node_modules\/|__tasweer\/(?!data\/))|\/__tasweer\/(?!data\/)|\.(?!json$)\w{2,5}$|^(?!.*\/api\/).*\.json$/
  /** Next and SvelteKit ask their own server for the pieces of a page and for what stands in them, and that one makes them as the state wants. */
  const isPiece = (url, headers) => url.origin === location.origin && (url.searchParams.has('_rsc') || /\/_next\/data\/|\/__data\.json$/.test(url.pathname) || ['rsc', 'next-action'].some((name) => new Headers(headers).has(name)))
  /** A part of the page that comes after the rest. The server makes it like the page, but until it is there something else stands in its place. */
  const isLate = (url) => later !== null && url.origin === location.origin && url.pathname.startsWith(later)
  const urlOf = (input) => {
    try {
      return new URL(input, location.href)
    } catch {
      return null
    }
  }
  const concerns = (url, method) => {
    if (!url || !isMeant(url, method) || (url.origin === location.origin && OWN.test(url.pathname))) return false
    seen.caught++
    return true
  }

  const { fetch } = window
  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null
    const [url, headers] = [urlOf(request ? request.url : input), init?.headers ?? request?.headers]
    if (url && (isPiece(url, headers) || isLate(url))) {
      const more = new Headers(headers)
      more.set(told, state)
      if (!isLate(url)) return fetch(input, { ...init, headers: more })
      seen.caught++
      if (state === 'loading') return new Promise(() => {})
      // A hint in the page may have had the browser get it already, and that has said nothing of the state.
      url.search += `&${told}=${state}`
      return fetch(request ? new Request(url, request) : url, { ...init, headers: more })
    }
    if (!concerns(url, init?.method ?? request?.method)) return fetch(input, init)
    const signal = init?.signal ?? request?.signal
    if (state === 'loading') return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason)))
    if (state === 'error') return new Response(JSON.stringify(failed), { status: 500, statusText: 'Internal Server Error', headers: { 'content-type': 'application/json' } })
    const answer = await fetch(input, init)
    if (!/json/.test(answer.headers.get('content-type') ?? '')) return answer
    const own = new Headers(answer.headers)
    for (const h of ['content-length', 'content-encoding']) own.delete(h)
    const next = new Response(emptyText(await answer.text()), { status: answer.status, statusText: answer.statusText, headers: own })
    Object.defineProperty(next, 'url', { value: answer.url })
    return next
  }

  const proto = XMLHttpRequest.prototype
  const { open, send } = proto
  const own = (name) => Object.getOwnPropertyDescriptor(proto, name).get
  const text = own('responseText')
  const response = own('response')
  const held = new WeakSet()
  proto.open = function (method, url, ...rest) {
    if (!concerns(urlOf(url), method)) return open.call(this, method, url, ...rest)
    if (state === 'error') return open.call(this, method, failing, ...rest)
    if (state === 'loading') held.add(this)
    else {
      const done = () => this.readyState === 4
      Object.defineProperty(this, 'responseText', { configurable: true, get: () => (done() ? emptyText(text.call(this)) : text.call(this)) })
      Object.defineProperty(this, 'response', {
        configurable: true,
        get: () => {
          const value = response.call(this)
          return !done() ? value : typeof value === 'string' ? emptyText(value) : this.responseType === 'json' ? empty(value) : value
        },
      })
    }
    return open.call(this, method, url, ...rest)
  }
  proto.send = function (body) {
    if (!held.has(this)) send.call(this, body)
  }
}

/** @param {string | null} [later] what the addresses begin with that a page asks for parts of itself at which come after the rest */
export const states = (base, later = null) => `(${pageStates})(${JSON.stringify(STATE_KEY)}, ${JSON.stringify(STATE_TOLD)}, ${JSON.stringify(FAILED)}, ${JSON.stringify(`${base.replace(/\/$/, '')}/__tasweer/failing`)}, ${rulesOf}, ${JSON.stringify(later)})`
