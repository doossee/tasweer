// What a page of an app on React Native runs before the app: a line to the editor's server, and some patience with news about the code.
import { LINE, noteLook, patient } from '../apart.js'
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
 * then it has to be loaded anew. Only when something has changed: an app that fails from the start would be loaded on and on. Runs in the page, so it may use nothing from this file.
 */
function mended(line, reload) {
  const isGone = () => [document, ...document.querySelectorAll('body, body > *')].some((one) => {
    const top = one[Object.keys(one).find((key) => key.startsWith('__reactContainer$'))]?.stateNode?.current
    return top && !top.child
  })
  let wasGone = false
  let isNew = false
  line.addEventListener('message', ({ data }) => {
    if (/^\{"type":"update-start"/.test(data)) wasGone = isGone()
    if (/^\{"type":"update"/.test(data)) isNew = /"(added|modified|deleted)":\[[^\]]/.test(data)
    if (wasGone && isNew && /^\{"type":"update-done"/.test(data)) setTimeout(() => isGone() && reload(), 200)
  })
}

/**
 * React makes those parts of a page anew that have caught an error, as soon as the code is another one. But it takes note of them only from the first change on, and what a page has been loaded with
 * would stay broken. Runs in the page, so it may use nothing from this file.
 */
function noteBroken() {
  let count = 0
  /** The line between React and the tools of its makers. Whoever comes first makes it. */
  const hook = (window.__REACT_DEVTOOLS_GLOBAL_HOOK__ ??= { renderers: new Map(), supportsFiber: true, inject: () => count++, onScheduleFiberRoot() {}, onCommitFiberRoot() {}, onCommitFiberUnmount() {} })
  const { inject } = hook
  hook.inject = function (react) {
    react.setRefreshHandler?.(() => undefined)
    return inject.apply(this, arguments)
  }
}

/**
 * What Metro cannot make of the code. The editor is told of it, see complaints.ts there. An app that is open goes on with what it has, and one that has nothing to show says what is wrong and is
 * back once that is mended: Expo leaves the page white. Runs in the page, so it may use nothing from this file. `isMade` is false where Expo has answered with an error, and shows it there by itself.
 * `at` counts the edits that are in the page.
 */
function mistakes(isMade, at, look) {
  const { fetch } = window
  const tell = (fault, isStale = false) => {
    Object.assign(window, { tasweerFault: fault, tasweerStale: isStale })
    dispatchEvent(new Event('tasweer-fault'))
  }
  /** What is wrong, and the piece of the code that stands under that. */
  const partsOf = (message) => {
    const text = message.replace(/\x1b\[[\d;]*m/g, '')
    const at = text.search(/^[ >]*\d+ \|/m)
    return at < 0 ? [text.trim(), ''] : [text.slice(0, at).trim(), text.slice(at).trimEnd()]
  }
  let note = null
  const show = (message) => {
    const [words, code] = partsOf(message)
    if (!note) {
      const place = document.createElement('div')
      place.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646'
      note = place.attachShadow({ mode: 'open' })
      note.innerHTML = `<style>${look}</style><main><b>Приложение не собралось</b><p></p><pre></pre></main>`
      document.body.append(place)
    }
    note.querySelector('p').textContent = words
    note.querySelector('pre').textContent = code
    tell(words)
  }

  /** Asks once more for what could not be made, and gives what is wrong with it. Null when the page would be another one now. */
  let ask = null
  const isBack = async () => {
    const said = await ask().catch(() => undefined)
    if (said === null) location.reload()
    else if (said !== undefined && isMade) show(said)
    return said === null
  }
  let turn = 0
  /** Something has changed, and Metro may hear of it a moment later. `count` is how many edits there are now, when it was one of them. */
  const again = async (count = Infinity) => {
    if (!ask || count <= at) return
    const mine = ++turn
    for (const after of [300, 700, 2000]) {
      await new Promise((done) => setTimeout(done, after))
      if (mine !== turn || (await isBack())) return
    }
  }

  addEventListener('error', ({ target }) => {
    if (ask || target?.localName !== 'script' || !/\.bundle\b/.test(target.src)) return
    const { src } = target
    ask = async () => {
      const answer = await fetch(src)
      if (answer.ok) return null
      const text = await answer.text()
      try {
        return String(JSON.parse(text).message)
      } catch {
        return /\bhtml\b/.test(answer.headers.get('content-type')) ? '' : text
      }
    }
    isBack()
  }, true)
  const saidIn = (page) => {
    try {
      const told = JSON.parse(page.getElementById('_expo-static-error').textContent)
      // In older ones it is a text that stands in a text.
      return (told.logs ?? JSON.parse(told).logs)[0].message.content
    } catch {
      return page.body?.textContent ?? ''
    }
  }
  if (!isMade) addEventListener('DOMContentLoaded', () => {
    const mine = saidIn(document)
    tell(partsOf(mine)[0])
    ask = async () => {
      const answer = await fetch(location.href, { headers: { accept: 'text/html' } })
      return answer.ok || saidIn(new DOMParser().parseFromString(await answer.text(), 'text/html')) !== mine ? null : mine
    }
    // The last ones of Expo 54 cannot read what they have put into that page themselves, and leave it white.
    addEventListener('load', () => setTimeout(() => {
      const root = document.getElementById('root')
      if (root && !root.shadowRoot && !root.childElementCount) show(mine)
    }, 300))
  })

  return { again, hear: (line) => line.addEventListener('message', ({ data }) => {
    const kind = /^\{"type":"([\w-]+)"/.exec(data)?.[1]
    if (kind === 'update' && window.tasweerStale) tell(undefined)
    if (kind !== 'error') return
    const { type, message } = JSON.parse(data).body
    // With these a page has only lost its Metro.
    if (!/^(Graph|Revision)NotFoundError$/.test(type)) tell(partsOf(String(message))[0], true)
  }) }
}

/** Runs in the page, so it may use nothing from this file. `again` hears that something has changed, and `ways` take care of the line on which Metro tells of changes. */
function pageLine(address, isOld, again, ...ways) {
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
      if (event === 'reload') return reload()
      if (event !== 'changes') return again()
      isOld(about, reload)
      again(about)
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
const LOOK = `${noteLook('main')}pre{margin:8px 0 0;padding:12px;overflow:auto;border-radius:8px;font:12px/18px ui-monospace,monospace;text-align:left;background:#8881}pre:empty{display:none}`
/**
 * @param {number} at how many edits the page has in it
 * @param {boolean} [isMade] whether it is the page itself, and not the one that Expo shows in the place of it
 */
export const pageScript = (base, at, isMade = true) => `((mistakes) => (${pageLine})(${lineAt(base)}, (${oldPage})(${at}), mistakes.again, (${knowing})(${JSON.stringify(HAS)}), ${unchanged}, ${patient}, ${mended}, mistakes.hear))((${mistakes})(${isMade}, ${at}, ${JSON.stringify(LOOK)}));
(${noteBroken})();
(${keepLooks})();
(${noSigns})();
(${pageScroll})((save) => addEventListener('pagehide', save))`
/** For the note that stands there while the app cannot be built: it goes as soon as that is mended. */
export const waitScript = (base) => `(${pageLine})(${lineAt(base)}, () => {}, () => {})`
