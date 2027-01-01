// Where a framework has a server of its own, this stands in front of it: what is asked of the editor goes to the desk, and every
// page of the site gets the scripts of the editor on its way out. Vite does the latter by itself only for an index.html.

import { mayHold } from './locales.js'
import { STATE_KEY, STATE_TOLD } from './states.js'

const fronts = new WeakMap()

/**
 * Answers the requests of a server before the server itself does. Of several that are given for one server only the last one works.
 * @param {import('node:http').Server} server one that has got its own way to answer already
 * @param {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => void} handle `next` leaves the request to the server
 */
export function standBefore(server, handle) {
  if (fronts.has(server)) return void fronts.set(server, handle)
  const own = server.listeners('request')
  server.removeAllListeners('request')
  fronts.set(server, handle)
  server.on('request', (req, res) => fronts.get(server)(req, res, () => own.forEach((answer) => answer.call(server, req, res))))
}

/** The address and the port that a request has been sent to. A site with https speaks HTTP/2, and there they go by another name. */
export const hostIn = ({ headers }) => headers[':authority'] ?? headers.host

/** Whether a request is for a page, to be shown in a window or in a frame, and not for a piece of one. */
export const isForPage = ({ headers }) => (headers['sec-fetch-dest'] ? /^(document|iframe|frame)$/.test(headers['sec-fetch-dest']) : /\btext\/html\b/.test(headers.accept ?? ''))

const HTML = /^text\/html\b/i
/** A site may forbid scripts that it does not know, and to be shown in a frame. That is for its visitors. */
const BARS = ['content-security-policy', 'content-security-policy-report-only', 'x-frame-options']
/** What may stand before the head begins, and its tag, if it has one. Each byte is one letter here, those of the mark at the start of a file too. */
const OPENS = /^(?:\xEF\xBB\xBF|\s+|<!--[^]*?-->|<!doctype[^>]*>|<html(?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?>)*(<head(?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?>)?/i

/** Where something for the head goes. Null while the page has not come so far. */
function placeIn(html, isWhole) {
  const [{ length }, head] = html.match(OPENS)
  // The head has no tag of its own when something else has begun: a browser makes one there.
  return head || isWhole || /^<(?!(?:head|html)\b)\/?[a-z][^>]*>/i.test(html.slice(length)) ? length : null
}

/**
 * Lets a page of the site go out with something more in its head.
 * @param {(html: string) => string} head what to add, given what has come of the page so far
 * @param {object} [how]
 * @param {() => string | null} [how.instead] is asked when the answer is no page: another address to go to
 * @param {(html: string) => string} [how.last] gets the page as the site has made it, and tells what to add at the end of it
 */
export function dress(req, res, head, { instead = () => null, last } = {}) {
  // The page has to come in full, as text, and with the scripts that are there now.
  for (const name of ['accept-encoding', 'if-none-match', 'if-modified-since', 'range']) delete req.headers[name]
  const own = { writeHead: res.writeHead, write: res.write, end: res.end, flushHeaders: res.flushHeaders }
  /** Pieces of the page before its head. Null when there is nothing to wait for any more. */
  let held = null
  /** All pieces of it, for whoever wants to have the whole. */
  let whole = null
  let isKnown = false
  let isGone = false
  const know = () => {
    if (isKnown) return
    isKnown = true
    const type = String(res.getHeader('content-type') ?? '')
    if (HTML.test(type) && !(res.getHeader('content-encoding') > '')) {
      held = []
      if (last) whole = []
      for (const name of ['content-length', 'etag', 'last-modified', ...BARS]) res.removeHeader(name)
      res.setHeader('cache-control', 'no-store')
      // A browser looks for the letters of a page only at its beginning, and that is where the scripts go.
      if (!/\bcharset=/i.test(type)) res.setHeader('content-type', `${type}; charset=utf-8`)
      return
    }
    const address = instead()
    if (address === null) return
    isGone = true
    for (const name of res.getHeaderNames()) res.removeHeader(name)
    own.writeHead.call(res, 302, { location: address })
    own.end.call(res)
  }
  const bytesOf = (chunk, encoding) => (typeof chunk === 'string' ? Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8') : Buffer.from(chunk))
  /** What of a page may go on now, with the addition in it. */
  const take = (chunk, encoding, isWhole) => {
    if (chunk) held.push(bytesOf(chunk, encoding))
    const bytes = Buffer.concat(held)
    // Read like this, places in the text are places in the bytes.
    const at = placeIn(bytes.toString('latin1'), isWhole)
    if (isWhole || at !== null) held = null
    // An answer that has nothing in it stays so.
    if (at === null || !bytes.length) return null
    return Buffer.concat([bytes.subarray(0, at), Buffer.from(head(bytes.toString())), bytes.subarray(at)])
  }
  const doneOf = (args) => args.findLast((one) => typeof one === 'function')

  res.writeHead = (status, ...rest) => {
    const [words, given] = typeof rest[0] === 'string' ? rest : [undefined, rest[0]]
    res.statusCode = status
    const pairs = Array.isArray(given) ? (Array.isArray(given[0]) ? given : given.flatMap((_, i) => (i % 2 ? [] : [[given[i], given[i + 1]]]))) : Object.entries(given ?? {})
    const known = new Set()
    for (const [name, value] of pairs) {
      if (value === undefined) continue
      known.has(name) ? res.appendHeader(name, value) : res.setHeader(name, value)
      known.add(name)
    }
    know()
    if (!isGone && held === null) own.writeHead.call(res, status, ...(words === undefined ? [] : [words]))
    else if (words !== undefined && !isGone) res.statusMessage = words
    return res
  }
  res.flushHeaders = () => {
    know()
    if (!isGone && held === null) own.flushHeaders.call(res)
  }
  res.write = (chunk, ...rest) => {
    know()
    const done = doneOf(rest)
    if (isGone) return void done?.() ?? true
    if (chunk) whole?.push(bytesOf(chunk, rest[0]))
    if (held === null) return own.write.call(res, chunk, ...rest)
    const ready = take(chunk, rest[0], false)
    if (ready) return own.write.call(res, ready, ...(done ? [done] : []))
    if (done) process.nextTick(done)
    return true
  }
  res.end = (...args) => {
    know()
    if (isGone) return res
    if (held === null && whole === null) return own.end.apply(res, args)
    const chunk = typeof args[0] === 'function' ? null : args[0]
    if (chunk) whole?.push(bytesOf(chunk, args[1]))
    const ready = held === null ? chunk && bytesOf(chunk, args[1]) : take(chunk, args[1], true)
    const end = whole?.length ? Buffer.from(last(Buffer.concat(whole).toString())) : null
    whole = null
    const rest = [ready, end].filter((piece) => piece?.length)
    return own.end.call(res, ...(rest.length ? [Buffer.concat(rest)] : []), ...[doneOf(args)].filter(Boolean))
  }
}

/**
 * The data of a page are to be other than they are: "empty", "error" or "loading". Whoever makes the pages has to know that. A frame of the
 * editor says it in a cookie, with the port in its name, since all sites of this computer have the same ones. A window of the site has it
 * too, and there the site is as always. So what a page asks for later says it by itself.
 */
export function stateOf(req) {
  const { headers } = req
  if (headers[STATE_TOLD]) return headers[STATE_TOLD]
  if (headers['sec-fetch-dest'] && !/^i?frame$/.test(headers['sec-fetch-dest'])) return null
  const name = `${STATE_KEY}-${hostIn(req)?.match(/:(\d+)$/)?.[1] ?? ''}`
  return headers.cookie?.split(/;\s*/).find((one) => one.startsWith(`${name}=`))?.slice(name.length + 1) || null
}

/** What the server has met on its way counts for the page. Goes into its head. */
export const metOf = ({ caught = 0, waited } = {}) => (caught || waited ? scriptsOf([{ children: `if (window.tasweerState) tasweerState.caught += ${caught}, tasweerState.waited = ${Boolean(waited)}` }]) : '')

/** The editor asks a page for samples of its components by this address. Our plugin for Vite makes them. */
const SAMPLES = '/@id/__x00__virtual:tasweer-samples'

const later = () => {
  let done
  const promise = new Promise((resolve) => (done = resolve))
  return { promise, done }
}

/**
 * The desk before a site that a framework makes. A framework may start itself anew when its settings change: then another desk
 * takes over, and until it is there whoever asks for the editor waits.
 * @param {{ base: () => string, bare?: (req: import('node:http').IncomingMessage) => void, last?: (html: string) => string, hasSamples?: boolean }} how `base` is the address of the site.
 *   `bare` asks the framework to leave the making of this page to the browser: only there other data can take the place of those that the site has.
 *   `last` gets each page as the site has made it, and tells what to add at the end of it.
 *   `hasSamples` is false where something other than Vite makes the code of the pages
 */
export function frontOf({ base, bare = () => {}, last, hasSamples = true }) {
  let next = later()
  /** @type {Parameters<import('./plugin.js').Site['opened']>[0] | null} */
  let now = null
  const handle = async (req, res, rest) => {
    const { pathname, searchParams } = new URL(req.url.replace(/^\/+/, '/'), 'http://localhost')
    const route = pathname.slice(base().replace(/\/$/, '').length)
    // Nobody here knows of it, and the framework would make a whole page to say so.
    if (!hasSamples && route === SAMPLES) return void res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }).end()
    const isOurs = route === '/__tasweer' || route.startsWith('/__tasweer/')
    const told = now ?? (isOurs ? await next.promise : null)
    if (!told) return rest()
    const turn = told.turn?.()
    // Any page of the site will do, as long as its app starts: components are shown over it, with all that the app gives them.
    if (route === '/__tasweer/stage' && !searchParams.has('plain')) {
      bare(req)
      dress(req, res, () => told.stage(turn), { instead: () => '?plain', last })
      return rest()
    }
    told.desk.handle(req, res, (error) => {
      if (error) {
        res.statusCode = 500
        return void res.end(String(error.message))
      }
      if (isForPage(req)) {
        // The words of a language the framework may take from the disk itself, while the browser gets them from the desk.
        if (told.desk.dataSource() || stateOf(req) || told.desk.project.edits.some(({ file }) => mayHold(file))) bare(req)
        dress(req, res, () => told.head(turn, res.statusCode), { last })
      }
      rest()
    })
  }
  return {
    handle,
    opened(told) {
      now = told
      next.done(told)
    },
    /** @param told one that has given its place to another already goes alone */
    closed(told = now) {
      told?.desk.close()
      if (!now || told !== now) return
      next = later()
      now = null
    },
  }
}

/** A button on the site itself that leads to the editor. */
export const launcher = (base) => `
if (window.top === window) {
  const a = document.createElement('a')
  a.textContent = 'Редактировать'
  a.href = ${JSON.stringify(base)} + '__tasweer/?path=' + encodeURIComponent(location.pathname + location.search)
  a.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:10px 16px;border-radius:8px;background:#1e1e1e;color:#fff;font:500 14px/20px system-ui;text-decoration:none'
  a.onclick = () => { a.href = ${JSON.stringify(base)} + '__tasweer/?path=' + encodeURIComponent(location.pathname + location.search) }
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', () => document.body.append(a)) : document.body.append(a)
}`

/** Scripts as text, for a page that Vite does not see. */
export const scriptsOf = (scripts) => scripts.map(({ attrs = {}, children = '' }) => `<script${Object.entries(attrs).map(([name, value]) => ` ${name}="${value}"`).join('')}>${children.replace(/<\/(?=script)/gi, '<\\/')}</script>`).join('')
