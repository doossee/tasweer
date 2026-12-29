// What the code of a site asks for on the server. In the browser the scripts of the editor see to it that a page is shown empty, failing or
// waiting, or with the data of another server. A page that a framework makes on its server gets most of its data before that.
import { AsyncLocalStorage } from 'node:async_hooks'
import { FORBIDDEN, isFrom, isHarmless, routeIn } from './remote.js'
import { FAILED, rulesOf } from './states.js'

/** How the one that stands in front tells what the page behind a request is to be like. */
export const TOLD = 'x-tasweer'
/** What Next itself is after while it puts a page together. */
const OF_NEXT = /^(fonts\.(googleapis|gstatic)\.com|registry\.npmjs\.org|telemetry\.nextjs\.org)$/
/** Next keeps an answer for the next time only when it is a usual one, and this one is not the truth. */
const NOT_KEPT = 203

/**
 * @typedef {object} About
 * @property {number} [id] of the page, where the news of it have a long way to go
 * @property {'empty' | 'error' | 'loading'} [state]
 * @property {boolean} [waits] nothing of the page can be shown while it waits for its data, so it only tells whether it does
 * @property {{ url: string, paths?: string[] }} [source] the server that the data are to come from
 * @property {string[]} [own] the site itself, by the addresses that it may call itself
 * @property {string} [base] the place that the site has there, `/shop`
 * @property {string[]} [others] servers that the source takes the place of
 * @property {boolean} [writes] whether something may be changed there
 * @property {boolean} [stage] components on their own are to stand in the place of the page
 * @property {AbortSignal} [gone] tells when nobody waits for the page any more
 */
/** @type {AsyncLocalStorage<About>} */
export const asked = new AsyncLocalStorage()

/** Answers a request with all that is known of its page. */
export function within(req, res, run) {
  const said = req.headers[TOLD]
  if (said === undefined) return run()
  delete req.headers[TOLD]
  const gone = new AbortController()
  // By this name Next knows that nobody waits any more, and says nothing of it.
  res.on('close', () => gone.abort(new DOMException('Страницу больше никто не ждёт.', 'AbortError')))
  return asked.run({ ...JSON.parse(decodeURIComponent(said)), gone: gone.signal }, run)
}
export const toldOf = (about) => encodeURIComponent(JSON.stringify(about))

/**
 * Stands before whatever the code asks others with. A framework puts its own way around it, so this has to be there first.
 * @param {(news: { caught: number } | { waited: true } | { blocked: { method: string, path: string } }) => void} say
 */
export function standBefore(say) {
  // Asked by what is laid around the pages of Next, see next/stage.js.
  globalThis.tasweerStaged = () => Boolean(asked.getStore()?.stage)
  const own = globalThis.fetch
  globalThis.fetch = async function fetch(input, init) {
    const about = asked.getStore()
    const request = input instanceof Request ? input : null
    const url = about && urlOf(request ? request.url : input)
    if (!url || OF_NEXT.test(url.hostname)) return own(input, init)
    const method = init?.method ?? request?.method ?? 'GET'
    const { state, waits, source, own: site = [], base, others = [], writes } = about
    if (waits && rulesOf('loading').concerns(url, method)) say({ waited: true })
    if (state && rulesOf(state).concerns(url, method)) {
      say({ caught: about.id ?? 0 })
      // Next lets others who ask for the same wait together with this one, also when they are asked for a page as it is.
      const ends = [init?.signal ?? request?.signal, about.gone].filter(Boolean)
      if (state === 'loading') return new Promise((_, reject) => ends.forEach((one) => (one.aborted ? reject(one.reason) : one.addEventListener('abort', () => reject(one.reason)))))
      if (state === 'error') return Response.json(FAILED, { status: 500, statusText: 'Internal Server Error' })
      return emptied(await go(), rulesOf(state))
    }
    return go()

    async function go() {
      if (!source) return own(input, init)
      const isOurs = site.includes(url.origin)
      const route = isOurs ? routeIn(base, url.pathname) : url.pathname
      const goes = others.includes(url.origin) || (isOurs && isFrom(source, route))
      if (!writes && (goes || !isOurs) && !isHarmless(method, route, init?.body ?? undefined)) {
        say({ blocked: { method, path: route } })
        throw new TypeError(FORBIDDEN)
      }
      if (!goes) return own(input, init)
      const there = new URL(route + url.search, source.url)
      return own(request ? new Request(there, request) : there, init)
    }
  }
}

function urlOf(input) {
  try {
    return new URL(input)
  } catch {
    return null // The framework says better what is wrong with it.
  }
}

async function emptied(answer, { emptyText }) {
  if (!answer.ok || !/json/.test(answer.headers.get('content-type') ?? '')) return answer
  const headers = new Headers(answer.headers)
  for (const name of ['content-length', 'content-encoding']) headers.delete(name)
  const next = new Response(emptyText(await answer.text()), { status: NOT_KEPT, headers })
  Object.defineProperty(next, 'url', { value: answer.url })
  return next
}
