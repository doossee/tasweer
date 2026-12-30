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

/** Holds back what is said to the browser until it is known whether it is the page, or only word of there being none. */
function orElse(res, isLost, instead) {
  const { writeHead, write, end } = res
  const had = new Set(res.getHeaderNames())
  const lets = (status = res.statusCode) => {
    Object.assign(res, { writeHead, write, end })
    if (!isLost(status)) return true
    for (const name of res.getHeaderNames()) if (!had.has(name)) res.removeHeader(name)
    Object.assign(res, { statusCode: 200, statusMessage: '' })
    instead()
    return false
  }
  res.writeHead = (status, ...rest) => (lets(status) ? res.writeHead(status, ...rest) : res)
  res.write = (...said) => !lets() || res.write(...said)
  res.end = (...said) => (lets() ? res.end(...said) : res)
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
      made.createAngularIndexHtmlMiddleware(server, files, again, told)(Object.assign(req, { url: PLAIN_PAGE }), res, next)
    }
    const choose = (own) => (req, res, next) => {
      if (!files?.has(PLAIN_PAGE)) return own(req, res, next)
      if (req.headers[BARE]) return leave(req, res, next)
      if (req.method !== 'GET' || !/\btext\/html\b/.test(req.headers.accept)) return own(req, res, next)
      const { times } = wrong
      const isWrong = () => wrong.times > times
      const instead = () => leave(req, res, next, wrong.why)
      orElse(res, (status) => status >= 400 && isWrong(), instead)
      own(req, res, (error) => (!error && isWrong() ? instead() : next(error)))
    }
    const own = make(server, ...rest)
    return own.then ? own.then(choose) : choose(own)
  }
  return {
    createAngularAssetsMiddleware: (server, assets, all, ...rest) => made.createAngularAssetsMiddleware(server, assets, (files = all), ...rest),
    createAngularSsrInternalMiddleware: unless(made.createAngularSsrInternalMiddleware),
    createAngularSsrExternalMiddleware: unless(made.createAngularSsrExternalMiddleware),
  }
}
