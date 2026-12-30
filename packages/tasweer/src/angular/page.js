// What a page of Angular runs before the site: marks that the editor may read it by, a line to the editor's server, and some patience with news
// about the code. Those come from the Vite in Angular, by a line that goes through our server.
import { LINE, patient } from '../apart.js'
import { pageScroll } from '../phrases.js'

/** Runs in the page, so it may use nothing from this file. */
function pageLine(address, patient) {
  const Own = window.WebSocket
  window.WebSocket = new Proxy(Own, {
    construct(target, given, made) {
      const line = Reflect.construct(target, given, made)
      if (patient && [given[1]].flat().includes('vite-hmr')) patient(line)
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

const lineAt = (base) => JSON.stringify(base.replace(/\/$/, '') + LINE)
export const pageScript = (base) => `window.tasweerMarks = true;
(${pageLine})(${lineAt(base)}, ${patient});
(${pageScroll})((save) => addEventListener('pagehide', save))`
/** Tells a page that it is the one with components on their own, and what is to be around them. How it keeps the rest of the site from running is no error. */
export const stagedScript = (how) => `window.tasweerStaged = ${JSON.stringify(how)}
addEventListener('error', (event) => event.error?.isTasweer && (event.stopImmediatePropagation(), event.preventDefault()))`
/** For the note that stands there while the site cannot be built: it goes as soon as that is mended. */
export const waitScript = (base) => `(${pageLine})(${lineAt(base)}, null)`
