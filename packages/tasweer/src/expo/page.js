// What a page of an app on React Native runs before the app: a line to the editor's server, and some patience with news about the code.
import { LINE, patient } from '../apart.js'
import { pageScroll } from '../phrases.js'

/**
 * What an edit brings back into the app is still in the page. Metro would run all of it again, and it gives up where packages need each other in a circle:
 * the page would be loaded anew. Runs in the page, so it may use nothing from this file.
 */
function unchanged(line) {
  line.addEventListener('message', (event) => {
    if (event.isHeld || event.isSifted || !/"added":\[\{/.test(event.data)) return
    const modules = window.__r?.getModules?.()
    const news = JSON.parse(event.data)
    const isNew = ({ module: [id], sourceURL }) => !/\/node_modules\//.test(sourceURL) || !modules.has(id) || modules.get(id).hasError
    if (news.type !== 'update' || !modules || news.body.added.every(isNew)) return
    event.stopImmediatePropagation()
    news.body.added = news.body.added.filter(isNew)
    line.dispatchEvent(Object.assign(new MessageEvent('message', { data: JSON.stringify(news) }), { isSifted: true }))
  })
}

/** Runs in the page, so it may use nothing from this file. `ways` are those to take care of the line on which Metro tells of changes. */
function pageLine(address, ...ways) {
  const Own = window.WebSocket
  window.WebSocket = new Proxy(Own, {
    construct(target, given, made) {
      const line = Reflect.construct(target, given, made)
      if (/\/hot\b/.test(line.url)) for (const way of ways) way(line)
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
    }
    own.onmessage = async ({ data }) => {
      if (JSON.parse(data).event !== 'reload') return
      await window.tasweerTyping
      location.reload()
    }
    own.onclose = () => setTimeout(open, 1000)
  }
  open()
}

/** Keeps where in the code each style of the app comes from, for the editor: the code tells of them as it makes them, see native/places.js. Runs in the page, so it may use nothing from this file. */
function keepLooks() {
  const known = new WeakMap()
  const keep = (key, style) => { if (style && typeof style === 'object') known.set(style, key) }
  window.__tasweerLook = Object.assign((key, made, isTable) => {
    if (isTable) for (const entry of Object.keys(made ?? {})) keep(`${key}.${entry}`, made[entry])
    else keep(key, made)
    return made
  }, { of: (style) => known.get(style) })
}

const lineAt = (base) => JSON.stringify(base.replace(/\/$/, '') + LINE)
export const pageScript = (base) => `(${pageLine})(${lineAt(base)}, ${unchanged}, ${patient});
(${keepLooks})();
(${pageScroll})((save) => addEventListener('pagehide', save))`
/** For the note that stands there while the app cannot be built: it goes as soon as that is mended. */
export const waitScript = (base) => `(${pageLine})(${lineAt(base)})`
