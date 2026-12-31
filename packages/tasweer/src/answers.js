// What the code of a site gets for an answer when a page is to be shown empty, failing or waiting, or with the data of another server. This is
// also laid beside that code where it runs in another place than this process, so there is nothing here that only Node has.
import { FAILED, rulesOf } from './states.js'

/** How the one that stands in front tells what the page behind a request is to be like. */
export const TOLD = 'x-tasweer'
export const toldOf = (about) => encodeURIComponent(JSON.stringify(about))
/** @returns {About} */
export const toldIn = (said) => JSON.parse(decodeURIComponent(said))
/** What Next itself is after while it puts a page together. */
const OF_NEXT = /^(fonts\.(googleapis|gstatic)\.com|registry\.npmjs\.org|telemetry\.nextjs\.org)$/
/** Next keeps an answer for the next time only when it is a usual one, and this one is not the truth. */
const NOT_KEPT = 203

export const READS = new Set(['GET', 'HEAD', 'OPTIONS'])
/** Signing in changes nothing but the visitor's own session, and nothing is visible without it. */
export const SIGN_IN = /\/(login|log-in|signin|sign-in|refresh|refresh-token|logout|sign-out|(auth|oauth2?|connect)(\/v\d+)?\/token)\/?$/i

const isQuery = (body) => {
  try {
    const all = [JSON.parse(body)].flat()
    return all.length > 0 && all.every((b) => typeof b.query === 'string' && !/\b(mutation|subscription)\b/.test(b.query))
  } catch {
    return false
  }
}

/** Whether a request changes nothing that others see. A question to GraphQL is sent like something new. */
export const isHarmless = (method, pathname, body) => READS.has(method.toUpperCase()) || SIGN_IN.test(pathname) || (/^post$/i.test(method) && typeof body === 'string' && isQuery(body))
/** Whether an address of the site is one that the other server answers. */
export const isFrom = ({ paths = ['/api'] }, pathname) => paths.some((p) => pathname === p || pathname.startsWith(`${p.replace(/\/$/, '')}/`))
/** What an address of the site is without the place that the site has on its server. The other server knows nothing of that place. */
export const routeIn = (base = '', pathname) => (base && pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname)
export const FORBIDDEN = 'Tasweer: запросы, которые меняют данные, выключены'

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

/**
 * The `fetch` that a site gets in the place of its own.
 * @param {typeof fetch} own
 * @param {() => About | null | undefined} aboutNow the page that is being made
 * @param {(news: { caught: number } | { waited: true } | { blocked: { method: string, path: string } }) => unknown} say
 */
export const fetchAs = (own, aboutNow, say) =>
  async function fetch(input, init) {
    const about = aboutNow()
    const request = input instanceof Request ? input : null
    const url = about && urlOf(request ? request.url : input)
    if (!url || OF_NEXT.test(url.hostname)) return own(input, init)
    const method = init?.method ?? request?.method ?? 'GET'
    const { state, waits, source, own: site = [], base, others = [], writes } = about
    if (waits && rulesOf('loading').concerns(url, method)) await say({ waited: true })
    if (state && rulesOf(state).concerns(url, method)) {
      await say({ caught: about.id ?? 0 })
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
        await say({ blocked: { method, path: route } })
        throw new TypeError(FORBIDDEN)
      }
      if (!goes) return own(input, init)
      const there = new URL(route + url.search, source.url)
      return own(request ? new Request(there, request) : there, init)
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
