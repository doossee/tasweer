// What a page of an app on React Native runs before the app: a line to the editor's server, and some patience with news about the code.
import { LINE, patient } from '../apart.js'
import { pageScroll } from '../phrases.js'
import { HAS } from './news.js'

/**
 * What an edit brings into the app may be in the page already: another part of it uses the same, or it was there before. Metro would run all of a package again. Two parts of the page would not
 * know each other then, and it gives up where packages need each other in a circle. What Expo makes up by itself has a name with a zero in front. Runs in the page, so it may use nothing from this file.
 */
function unchanged(line) {
  line.addEventListener('message', (event) => {
    if (event.isHeld || event.isSifted || !/"added":\[\{/.test(event.data)) return
    const modules = window.__r?.getModules?.()
    const news = JSON.parse(event.data)
    const isNew = ({ module: [id], sourceURL }) => !/\/node_modules\/|\/%00/.test(sourceURL) || !modules.has(id) || modules.get(id).hasError
    if (news.type !== 'update' || !modules || news.body.added.every(isNew)) return
    event.stopImmediatePropagation()
    news.body.added = news.body.added.filter(isNew)
    line.dispatchEvent(Object.assign(new MessageEvent('message', { data: JSON.stringify(news) }), { isSifted: true }))
  })
}

/** Says what the page has got of each bundle that it wants to hear about, see news.js. Runs in the page, so it may use nothing from this file. */
const knowing = (mark) => (line) => {
  const { send } = line
  const pathOf = (address) => new URL(address, location.href).pathname
  const nameOf = (address) => {
    const got = performance.getEntriesByType('resource').flatMap(({ name, serverTiming = [] }) => (pathOf(name) === pathOf(address) ? serverTiming : []))
    return got.findLast(({ name }) => name === 'tasweer')?.description
  }
  line.send = (data) => {
    const told = /^\{"type":"register-entrypoints"/.test(data) ? JSON.parse(data) : null
    send.call(line, told ? JSON.stringify({ ...told, entryPoints: told.entryPoints.map((address) => `${address}${mark}${nameOf(address) ?? ''}`) }) : data)
  }
}

/**
 * An error while the app draws itself takes all of it from the page. React brings that back with the next change of the code, but not where the server had written the page:
 * then it has to be loaded anew. Runs in the page, so it may use nothing from this file.
 */
function mended(line, reload) {
  const isGone = () => [document, ...document.querySelectorAll('body, body > *')].some((one) => {
    const top = one[Object.keys(one).find((key) => key.startsWith('__reactContainer$'))]?.stateNode?.current
    return top && !top.child
  })
  let wasGone = false
  line.addEventListener('message', ({ data }) => {
    if (/^\{"type":"update-start"/.test(data)) wasGone = isGone()
    if (wasGone && /^\{"type":"update-done"/.test(data)) setTimeout(() => isGone() && reload(), 200)
  })
}

/** Runs in the page, so it may use nothing from this file. `ways` are those to take care of the line on which Metro tells of changes. */
function pageLine(address, isOld, ...ways) {
  const Own = window.WebSocket
  const reload = async () => {
    await window.tasweerTyping
    location.reload()
  }
  window.WebSocket = new Proxy(Own, {
    construct(target, given, made) {
      const line = Reflect.construct(target, given, made)
      if (/\/hot\b/.test(line.url)) for (const way of ways) way(line, reload)
      return line
    },
  })
  let isReady = false
  const open = () => {
    const own = new Own(Object.assign(new URL(address, location.href), { protocol: location.protocol.replace('http', 'ws') }))
    own.onopen = () => {
      // The server has started anew: what the page has may be old.
      if (isReady) location.reload()
      isReady = true
      own.send(JSON.stringify({ event: 'changes' }))
    }
    own.onmessage = ({ data }) => {
      const { event, data: about } = JSON.parse(data)
      if (event === 'reload') reload()
      if (event === 'changes') isOld(about, reload)
    }
    own.onclose = () => setTimeout(open, 1000)
  }
  open()
}

/**
 * A page that the server has written is taken over by React, and that one does not look whether the code says something else by now. So it has to come anew when there
 * was an edit before React has got that far. `at` counts the edits that are in the page. Runs in the page, so it may use nothing from this file.
 */
const oldPage = (at) => {
  let timer
  /** What React has not taken over yet waits in the tree that it makes: the page as a whole, or a part that it holds back. */
  const waits = (fiber) => {
    for (let one = fiber; one; one = one.sibling) if (one.memoizedState?.isDehydrated || ([13, 31].includes(one.tag) && one.memoizedState?.dehydrated) || waits(one.child)) return true
    return false
  }
  const isTaken = () => {
    for (const one of [document, ...document.querySelectorAll('body, body > *')]) {
      const top = one[Object.keys(one).find((key) => key.startsWith('__reactContainer$'))]?.stateNode?.current
      if (top) return !waits(top)
    }
    return false
  }
  return (count, reload) => {
    if (!timer && (count <= at || isTaken())) return
    clearTimeout(timer)
    // One who moves something makes many edits in a row. An app that makes its page in the browser hears of them by itself.
    timer = setTimeout(() => window.__EXPO_ROUTER_HYDRATE__ && reload(), 300)
  }
}

/** Keeps where in the code each style of the app comes from, for the editor: the code tells of them as it makes them, see native/places.js. Runs in the page, so it may use nothing from this file. */
function keepLooks() {
  const known = new WeakMap()
  /** The last style that has been made there. Some tags make one of all that they get, and then only the code tells what was in it. */
  const made = new Map()
  const keep = (key, style) => { if (style && typeof style === 'object') known.set(style, key), made.set(key, style) }
  window.__tasweerLook = Object.assign((key, its, isTable) => {
    if (isTable) for (const entry of Object.keys(its ?? {})) keep(`${key}.${entry}`, its[entry])
    else keep(key, its)
    return its
  }, { of: (style) => known.get(style), by: (key) => made.get(key) })
}

/** Each edit is news for the app, and Expo would put its sign of that on the page every time. Runs in the page, so it may use nothing from this file. */
function noSigns() {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync('.__expo_fast_refresh { display: none !important }')
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
}

const lineAt = (base) => JSON.stringify(base.replace(/\/$/, '') + LINE)
/** @param {number} at how many edits the page has in it */
export const pageScript = (base, at) => `(${pageLine})(${lineAt(base)}, (${oldPage})(${at}), (${knowing})(${JSON.stringify(HAS)}), ${unchanged}, ${patient}, ${mended});
(${keepLooks})();
(${noSigns})();
(${pageScroll})((save) => addEventListener('pagehide', save))`
/** For the note that stands there while the app cannot be built: it goes as soon as that is mended. */
export const waitScript = (base) => `(${pageLine})(${lineAt(base)}, () => {})`
