// Local code with data from another server: chosen requests go there, and those that would
// change something are stopped until the developer allows them.
import http from 'node:http'
import https from 'node:https'
import { FORBIDDEN, isFrom, isHarmless, READS, SIGN_IN } from './answers.js'

const read = async (req) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks)
}

/** Cookies of the other server must be accepted from a local address. */
const localCookie = (cookie) => cookie.replace(/;\s*domain=[^;]*/i, '').replace(/;\s*secure/i, '').replace(/;\s*samesite=none/i, '; SameSite=Lax').replace(/;\s*partitioned/i, '')

/**
 * @param {{ url: string, paths?: string[] }} source
 * @param {{ writes: boolean, onBlocked(request: { method: string, path: string }): void }} options
 * @returns {Promise<boolean>} false when the request is not for the other server
 */
export async function forward(req, res, route, source, { writes, onBlocked }) {
  const DATA = '/__tasweer/data'
  const direct = route.startsWith(`${DATA}/`)
  const target = new URL(direct ? route.slice(DATA.length) : route, source.url)
  if (!direct && !isFrom(source, target.pathname)) return false
  // A "//host" path must not lead anywhere else.
  if (target.origin !== new URL(source.url).origin) return false

  const body = READS.has(req.method) ? null : await read(req)
  if (body && !writes && !isHarmless(req.method, target.pathname, body.toString())) {
    onBlocked({ method: req.method, path: target.pathname })
    res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: FORBIDDEN }))
    return true
  }
  // Over HTTP/2 the request itself stands among them.
  const headers = { ...Object.fromEntries(Object.entries(req.headers).filter(([name]) => !name.startsWith(':'))), host: target.host }
  if (headers.origin) headers.origin = target.origin
  if (headers.referer) headers.referer = `${target.origin}/`
  if (body) headers['content-length'] = String(body.length)
  delete headers['transfer-encoding']
  delete headers.connection
  await new Promise((resolve) => {
    const fail = (error) => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: `Tasweer: ${target.host} не отвечает (${error.code ?? error.message})` }))
      resolve()
    }
    const out = (target.protocol === 'https:' ? https : http).request(target, { method: req.method, headers }, (answer) => {
      const back = { ...answer.headers }
      if (back['set-cookie']) back['set-cookie'] = back['set-cookie'].map(localCookie)
      if (back.location?.startsWith(target.origin)) back.location = back.location.slice(target.origin.length) || '/'
      for (const h of ['connection', 'keep-alive', 'transfer-encoding', 'strict-transport-security', 'access-control-allow-origin']) delete back[h]
      res.writeHead(answer.statusCode, back)
      answer.pipe(res)
      answer.on('end', resolve)
      answer.on('error', fail)
    })
    out.on('error', fail)
    res.on('close', () => out.destroy())
    out.end(body ?? undefined)
  })
  return true
}

/** Runs in the page before the app: sends absolute addresses of the server the same way and stops other writes. */
export const shim = (base, source, writes) => `(() => {
  const remote = ${JSON.stringify(new URL(source.url).origin)}, base = ${JSON.stringify(`${base.replace(/\/$/, '')}/__tasweer/data`)}, writes = ${Boolean(writes)}
  const signIn = ${SIGN_IN}
  const reroute = (input, method) => {
    const url = new URL(input, location.href)
    if (url.origin === remote) return base + url.pathname + url.search
    if (!writes && url.origin !== location.origin && !/^(GET|HEAD|OPTIONS)$/i.test(method || 'GET') && !signIn.test(url.pathname)) throw new TypeError(${JSON.stringify(FORBIDDEN)})
    return null
  }
  const { fetch } = window
  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null
    const next = reroute(request ? request.url : input, init?.method ?? request?.method)
    return next === null ? fetch(input, init) : fetch(request ? new Request(next, request) : next, init)
  }
  const { open } = XMLHttpRequest.prototype
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    return open.call(this, method, reroute(url, method) ?? url, ...rest)
  }
  const { sendBeacon } = navigator
  navigator.sendBeacon = (url, data) => writes ? sendBeacon.call(navigator, url, data) : true
})()`
