// Pages that Angular makes itself, before the browser gets them. Some go out the way they would without that: only in the browser other data can
// take the place of those that the site has, and a page that could not be made shows there what there is of it.
import { BARE } from '../apart.js'

const PLAIN_PAGE = '/index.html'

/** How often something has gone wrong while the site made pages, and what it was the last time. For Angular that is only a line in the log. */
const wrong = { times: 0, why: '' }
const { error } = console
console.error = function (...said) {
  if (said[0] === 'ERROR') {
    const { code, message } = said.find((part) => part?.stack) ?? { message: said[1] }
    // A package that the site has only begun to use is put together at the first page that needs it. The next one comes from the server again.
    Object.assign(wrong, { times: wrong.times + 1, why: code === 'ERR_OUTDATED_OPTIMIZED_DEP' ? '' : String(message) })
  }
  return error.apply(this, said)
}

/**
 * Holds back what is said to the browser until it is known whether that is the page. If it is not, `instead` has the say, and what the others go on
 * with is for nobody.
 * @param {(status: number) => boolean} isLost
 * @param {(res: { setHeader(name: string, value: string): void, end(page: string): void }, next: (error?: Error) => void) => void} instead
 * @returns {() => void} for the one that says nothing at all
 */
function orElse(res, next, isLost, instead) {
  const own = { writeHead: res.writeHead, write: res.write, end: res.end, flushHeaders: res.flushHeaders }
  const had = new Set(res.getHeaderNames())
  /** Null until it is known, then whether what is said goes on to the browser. */
  let isHeard = null
  // Who the visitor is may have been found out all the same.
  const start = () => {
    for (const name of res.getHeaderNames()) if (!had.has(name) && name !== 'set-cookie') res.removeHeader(name)
    Object.assign(res, { statusCode: 200, statusMessage: '' })
  }
  const turn = () => {
    isHeard = false
    const headers = {}
    const say = (page) => {
      start()
      own.writeHead.call(res, 200, headers)
      own.end.call(res, page)
    }
    instead({ setHeader: (name, value) => (headers[name] = value), end: say }, (error) => (start(), (isHeard = true), next(error)))
  }
  const lets = (status = res.statusCode) => {
    if (isHeard !== null) return isHeard
    if (!isLost(status)) return (isHeard = true)
    turn()
    return false
  }
  // These stay where they are. The server of the site may put its own over them, to send a cookie along with the first words and to keep the session after the last ones.
  res.writeHead = (status, ...rest) => (lets(status) ? own.writeHead.call(res, status, ...rest) : res)
  res.write = (...said) => !lets() || own.write.apply(res, said)
  res.end = (...said) => (lets() ? own.end.apply(res, said) : res)
  res.flushHeaders = () => void (lets() && own.flushHeaders.call(res))
  return turn
}

/**
 * What the server of Angular is put together from, with pages that are left to the browser.
 * @param {Record<string, Function>} made
 */
export function leaving(made) {
  let files = null
  const unless = (make) => (server, ...rest) => {
    // Older versions have no way to tell that a page starts from the beginning.
    const [again, transform] = rest.length > 1 ? rest : [() => {}, ...rest]
    const leave = (req, res, next, why) => {
      const told = async (html) => {
        const page = (await transform?.(html)) ?? html
        return why ? page.replace('</head>', () => `<script>window.tasweerTell?.(${JSON.stringify(why).replaceAll('<', '\\u003c')})</script></head>`) : page
      }
      made.createAngularIndexHtmlMiddleware(server, files, again, told)(Object.create(req, { url: { value: PLAIN_PAGE } }), res, next)
    }
    // Vite gives up on code for the server after a minute, and for good. For the first time the packages of a large site may take longer.
    const patient = (own) =>
      function ask(req, res, next) {
        own(req, res, (error) => {
          if (res.destroyed || !/^transport invoke timed out\b/.test(error?.message)) return next(error)
          server.environments.ssr.moduleGraph.invalidateAll()
          ask(req, res, next)
        })
      }
    const choose = (own) => (req, res, next) => {
      if (!files?.has(PLAIN_PAGE)) return own(req, res, next)
      if (req.headers[BARE]) return leave(req, res, next)
      if (req.method !== 'GET' || !/\btext\/html\b/.test(req.headers.accept)) return own(req, res, next)
      const { times } = wrong
      const isWrong = () => wrong.times > times
      const turn = orElse(res, next, (status) => status >= 400 && isWrong(), (res, next) => leave(req, res, next, wrong.why))
      own(req, res, (error) => (!error && isWrong() ? turn() : next(error)))
    }
    const own = make(server, ...rest)
    return own.then ? own.then((own) => choose(patient(own))) : choose(patient(own))
  }
  return {
    createAngularAssetsMiddleware: (server, assets, all, ...rest) => made.createAngularAssetsMiddleware(server, assets, (files = all), ...rest),
    createAngularComponentMiddleware(server, updates, ...rest) {
      const { send } = server.ws
      server.ws.send = (...said) => {
        // Angular 20 and 21 go on laying the last quick change of a component over its code. Once the page starts anew that has it all, and may be newer.
        if (said[0]?.type === 'full-reload') updates.clear()
        return send.apply(server.ws, said)
      }
      return made.createAngularComponentMiddleware(server, updates, ...rest)
    },
    createAngularSsrInternalMiddleware: unless(made.createAngularSsrInternalMiddleware),
    createAngularSsrExternalMiddleware: unless(made.createAngularSsrExternalMiddleware),
  }
}
