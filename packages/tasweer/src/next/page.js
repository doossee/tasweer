// What a page of Next runs before the site: a line to the editor's server, and some patience with news about the code.
import { pageScroll } from '../phrases.js'

/** The address of the line, after that of the site. */
export const LINE = '/__tasweer/line'

/** Runs in the page, so it may use nothing from this file. */
function pageLine(address) {
  const Own = window.WebSocket
  let own
  const say = (event) => {
    const words = JSON.stringify({ event, data: { since: performance.timeOrigin } })
    own.readyState === Own.OPEN ? own.send(words) : own.addEventListener('open', () => own.send(words))
  }
  const SYNC = /"(action|type)":"sync"/
  /** Whether the code of the browser is the newest, whatever has happened on the way. */
  let isMended = false
  /**
   * Next tells of a change those who listen. A page that was only coming then has asked for the old code or got the old words of the server, and
   * would stay with them. The first thing that it hears later is which code is the newest one. With webpack Next leaves it at that, but does what
   * has to be done when it hears that this code has just been made. All the rest is known to our server.
   */
  const catchUp = (line) =>
    line.addEventListener('message', function first({ data }) {
      if (typeof data !== 'string' || !SYNC.test(data)) return
      line.removeEventListener('message', first)
      window.tasweerStands.then(() => {
        isMended = Boolean(JSON.parse(data).hash)
        if (isMended) line.dispatchEvent(new MessageEvent('message', { data: data.replace(SYNC, '"$1":"built"') }))
        say('listening')
      })
    })
  /** Nothing changes under the hands of somebody who types right on the page. The editor says when it is over. */
  const patient = (line) => {
    const held = []
    let isWaiting = false
    line.addEventListener('message', (event) => {
      if (event.isHeld || (!isWaiting && !window.tasweerTyped)) return
      event.stopImmediatePropagation()
      held.push(event.data)
      if (isWaiting) return
      isWaiting = true
      Promise.resolve(window.tasweerTyped).then(() => {
        isWaiting = false
        for (const data of held.splice(0)) line.dispatchEvent(Object.assign(new MessageEvent('message', { data }), { isHeld: true }))
      })
    })
  }
  window.WebSocket = new Proxy(Own, {
    construct(target, given, made) {
      const line = Reflect.construct(target, given, made)
      if (/\/_next\/(webpack-)?hmr\b/.test(line.url)) patient(line), catchUp(line)
      return line
    },
  })

  /** Only what the server makes of the page is made anew, and the rest of it stays as it is. */
  const again = () => {
    const { appDir, router } = window.next ?? {}
    appDir && router?.refresh ? router.refresh() : location.reload()
  }
  let isReady = false
  const open = () => {
    own = new Own(Object.assign(new URL(address, location.href), { protocol: location.protocol.replace('http', 'ws') }))
    own.onopen = () => {
      // The server has started anew: what the page has may be old.
      if (isReady) return location.reload()
      isReady = true
      say('here')
    }
    own.onmessage = async ({ data: words }) => {
      const { event, data } = JSON.parse(words)
      if (event === 'caught' && window.tasweerState) window.tasweerState.caught++
      const { appDir } = window.next ?? {}
      const late = event === 'moved' ? data.at - performance.timeOrigin : -Infinity
      const isOld = late > 0 && !(appDir && isMended)
      // It takes a moment until a change has got to what the server makes. To ask once more for that costs nothing where the page stays as it is.
      if (event !== 'reload' && event !== 'again' && !isOld && !(appDir && late > -3000)) return
      await window.tasweerTyping
      event === 'reload' || isOld ? location.reload() : again()
    }
    own.onclose = () => setTimeout(open, 1000)
  }
  open()

  // A page comes in pieces, and the last of them may take long, or never come. Its frame would tell of it only then.
  const frame = window.parent === window ? null : window.frameElement
  const look = frame && setInterval(() => {
    if (document.readyState !== 'loading') return clearInterval(look)
    if (performance.now() < 700 || !document.body?.childElementCount) return
    clearInterval(look)
    frame.dispatchEvent(new Event('load'))
  }, 100)
}

/**
 * Notes that a part of the site has caught an error: React tells of that only in the log, and Next keeps the log's function as it finds it.
 * Such a part stays as it is until it is made anew. React does that after the code of the browser has changed, and never for an error that has come from the server.
 */
function pageFault() {
  const { error } = console
  const tell = (fault) => {
    window.tasweerFault = fault
    dispatchEvent(new Event('tasweer-fault'))
  }
  console.error = (...said) => {
    if (said.some((part) => typeof part === 'string' && part.includes('The above error occurred in'))) tell(String(said.find((part) => part?.message)?.message ?? ''))
    error.apply(console, said)
  }

  let count = 0
  /** The line between React and the tools of its makers. Whoever comes first makes it. */
  const hook = (window.__REACT_DEVTOOLS_GLOBAL_HOOK__ ??= { renderers: new Map(), supportsFiber: true, inject: () => count++, onScheduleFiberRoot() {}, onCommitFiberRoot() {}, onCommitFiberUnmount() {} })
  const { inject } = hook
  /** There once React has taken over the page as it came. What Next itself lays over the page is React's too. */
  window.tasweerStands = new Promise((done) => {
    const { onCommitFiberRoot } = hook
    hook.onCommitFiberRoot = function (_, root) {
      if (root?.containerInfo === document || root?.containerInfo?.id === '__next') done()
      return onCommitFiberRoot?.apply(this, arguments)
    }
  })
  const reacts = []
  hook.inject = function (react) {
    reacts.push(react)
    // It keeps no account of the broken parts until somebody can tell it which code is new.
    react.setRefreshHandler?.(() => undefined)
    return inject.apply(this, arguments)
  }
  const mend = () => {
    if (window.tasweerFault === undefined) return
    tell(undefined)
    for (const place of [document, document.getElementById('__next')]) {
      const key = place && Object.keys(place).find((name) => name.startsWith('__reactContainer$'))
      if (key) for (const react of reacts) react.scheduleRefresh?.(place[key].stateNode, { staleFamilies: new Set(), updatedFamilies: new Set() })
    }
  }
  // What the server has made anew stands on the page a moment after it has come.
  new PerformanceObserver((list) => list.getEntries().some(({ name }) => /[?&]_rsc=/.test(name)) && [150, 1000].forEach((wait) => setTimeout(mend, wait))).observe({ type: 'resource' })
}

export const pageScript = (base) => `(${pageFault})();
(${pageLine})(${JSON.stringify(base.replace(/\/$/, '') + LINE)});
(${pageScroll})((save) => addEventListener('pagehide', save))`

const plainly = (text) => text.replace(/[&<>]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign])
/** What stands in the place of a page when there is none. */
export const notePage = (title, text) => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${plainly(title)}</title><style>
body{margin:0;min-height:100vh;display:grid;place-content:center;gap:8px;padding:32px;box-sizing:border-box;font:15px/22px system-ui;text-align:center;color:#666;background:#fff}
b{color:#222;font-weight:600}p{margin:0;max-width:56ch;white-space:pre-wrap}
@media(prefers-color-scheme:dark){body{background:#1c1c1c;color:#aaa}b{color:#eee}}
</style></head><body data-tasweer-note><b>${plainly(title)}</b><p>${plainly(text)}</p></body></html>`
