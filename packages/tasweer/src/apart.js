// What a page needs when its framework runs in a process of its own: a line to the server of the editor, and some patience with news about the code.

/** The address of the line, after that of the site. */
export const LINE = '/__tasweer/line'
/** What the framework is asked with for a page that it is to leave to the browser. */
export const BARE = 'x-tasweer-bare'

/**
 * Nothing changes under the hands of somebody who types right on the page. The editor says when it is over, and until then this line of the
 * framework keeps what it hears to itself. Runs in the page, so it may use nothing from this file.
 */
export function patient(line) {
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

const plainly = (text) => text.replace(/[&<>]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign])
/** How a note looks that stands in the place of a page. `page` is what it is in. */
export const noteLook = (page) => `
${page}{margin:0;min-height:100vh;display:grid;place-content:center;gap:8px;padding:32px;box-sizing:border-box;font:15px/22px system-ui;text-align:center;color:#666;background:#fff}
b{color:#222;font-weight:600}p{margin:0;max-width:56ch;white-space:pre-wrap;overflow-wrap:anywhere}
@media(prefers-color-scheme:dark){${page}{background:#1c1c1c;color:#aaa}b{color:#eee}}
`
/** What stands in the place of a page when there is none. `script` may bring the page once there is one. */
export const notePage = (title, text, script = '') => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${plainly(title)}</title><style>${noteLook('body')}</style>${script && `<script>${script}</script>`}</head><body data-tasweer-note><b>${plainly(title)}</b><p>${plainly(text)}</p></body></html>`
