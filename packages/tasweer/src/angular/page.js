// What a page of Angular runs before the site: marks that the editor may read it by, a line to the editor's server, some patience with news about
// the code, and a note of what the site could not make. The news come from the Vite in Angular, by a line that goes through our server.
import { LINE, patient } from '../apart.js'
import { pageScroll } from '../phrases.js'

/** Runs in the page, so it may use nothing from this file. */
function pageLine(address, patient) {
  const Own = window.WebSocket
  window.WebSocket = new Proxy(Own, {
    construct(target, given, made) {
      const line = Reflect.construct(target, given, made)
      if (patient && [given[1]].flat().includes('vite-hmr')) {
        patient(line)
        // What was broken is made anew. If it is no better, that is told once more.
        line.addEventListener('message', ({ data }) => String(data).includes('"angular:component-update"') && window.tasweerTell(undefined))
      }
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

/**
 * Notes that a part of the page could not be made: Angular tells of that only in the log, and goes on without the part. What a click has
 * stumbled over is told there too, but leaves the page as it is. Runs in the page, so it may use nothing from this file.
 */
function pageFault() {
  const MAKING = /\b(executeTemplate|refreshView|renderView|createRootComponent|createComponentRef|getNodeInjectable|instantiateAllDirectives|\w+_Factory)\b/
  /** Only those who work on the site are told that a value has changed too late. The page has it all the same. */
  const LATE = /\bNG0?100\b/
  const { error } = console
  window.tasweerTell = (fault) => {
    if (window.tasweerFault === fault) return
    window.tasweerFault = fault
    dispatchEvent(new Event('tasweer-fault'))
  }
  console.error = function (...said) {
    const fault = said[0] === 'ERROR' && said.find((part) => part?.stack)
    if (fault && MAKING.test(fault.stack) && !LATE.test(fault.message)) window.tasweerTell(String(fault.message))
    return error.apply(this, said)
  }
}

const lineAt = (base) => JSON.stringify(base.replace(/\/$/, '') + LINE)
export const pageScript = (base) => `window.tasweerMarks = true;
(${pageFault})();
(${pageLine})(${lineAt(base)}, ${patient});
(${pageScroll})((save) => addEventListener('pagehide', save))`
/** Tells a page that it is the one with components on their own, and what is to be around them. How it keeps the rest of the site from running is no error. */
export const stagedScript = (how) => `window.tasweerStaged = ${JSON.stringify(how)}
addEventListener('error', (event) => event.error?.isTasweer && (event.stopImmediatePropagation(), event.preventDefault()))`
/** For the note that stands there while the site cannot be built: it goes as soon as that is mended. */
export const waitScript = (base) => `(${pageLine})(${lineAt(base)}, null)`
