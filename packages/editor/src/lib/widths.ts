// Opens the page out of sight and looks how it holds at every common width.
import { isAsleep, readTree } from './tree'

export type Problem = { width: number; kind: 'wide' | 'cut'; id: string | null; text: string }

export const WIDTHS = [320, 390, 768, 1024, 1280, 1536]

/** Narrower than any phone, and wider than any display. */
export const NARROWEST = 280
const WIDEST = 3840
/** A width as it is typed or kept, held within what makes sense. Null when it is no width at all. */
export function readWidth(text: string) {
  const width = Math.round(Number(text.replace(/px|\s/g, '')))
  return width > 0 ? Math.min(WIDEST, Math.max(NARROWEST, width)) : null
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** The element or its closest ancestor known to the source. */
function idOf(ids: Map<Element, string>, el: Element | null) {
  for (let e = el; e; e = e.parentElement) if (ids.has(e)) return ids.get(e)!
  return null
}

const ownText = (el: Element) =>
  [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue ?? '').join(' ').replace(/\s+/g, ' ').trim()

function look(doc: Document, width: number): Problem[] {
  const win = doc.defaultView!
  const ids = new Map([...readTree(doc).byDom].map(([dom, node]) => [dom, node.id]))
  const found: Problem[] = []
  const name = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
  const page = doc.documentElement
  if (page.scrollWidth > page.clientWidth + 1) {
    const sticksOut = (el: Element) => el.getBoundingClientRect().right > page.clientWidth + 1
    const scrolled = (el: Element) => {
      for (let e = el.parentElement; e && e !== doc.body; e = e.parentElement) if (win.getComputedStyle(e).overflowX !== 'visible') return true
      return false
    }
    // The outermost block that sticks out is the one to fix; what is in it only follows.
    const all = [...doc.body.querySelectorAll('*')].filter((el) => !scrolled(el))
    const boxes = all.filter((el) => sticksOut(el) && !(el.parentElement !== doc.body && sticksOut(el.parentElement!)))
    // A long word leaves its box without making the box any wider.
    const words = (el: Element) => {
      const range = doc.createRange()
      range.selectNodeContents(el)
      return ownText(el) !== '' && range.getBoundingClientRect().right > page.clientWidth + 1
    }
    const guilty = boxes.length ? boxes : all.filter(words)
    const seen = new Set<string | null>()
    for (const el of guilty) {
      const id = idOf(ids, el)
      if (!seen.has(id)) found.push({ width, kind: 'wide', id, text: name(el) })
      seen.add(id)
    }
    if (!guilty.length) found.push({ width, kind: 'wide', id: null, text: '' })
  }
  for (const el of doc.body.querySelectorAll('*')) {
    const text = ownText(el)
    if (!text || el.scrollWidth <= el.clientWidth + 1 || !el.clientWidth) continue
    const style = win.getComputedStyle(el)
    // One-pixel boxes are texts for screen readers; an ellipsis is a decision.
    if (style.display === 'inline' || !/hidden|clip/.test(style.overflowX) || style.textOverflow === 'ellipsis' || el.clientWidth < 4) continue
    found.push({ width, kind: 'cut', id: idOf(ids, el), text: text.slice(0, 40) })
  }
  return found
}

export const problemKey = (p: Problem) => `${p.width} ${p.kind} ${p.id ?? p.text}`

const sizeOf = (doc: Document) => doc.body.querySelectorAll('*').length

/** `open` is the same page the way it is on the screen, with its data. */
export async function checkWidths(path: string, open?: Document): Promise<Problem[]> {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = `position:fixed;left:-10000px;top:0;border:0;height:900px;width:${open?.documentElement.clientWidth || WIDTHS[0]}px;visibility:hidden`
  const loaded = new Promise((done) => frame.addEventListener('load', done, { once: true }))
  frame.src = path
  document.body.append(frame)
  try {
    // A picture or a font may never come.
    await Promise.race([loaded.then(() => frame.contentDocument!.fonts.ready), wait(8000)])
    const doc = frame.contentDocument!
    // The app draws after the page has loaded, and its data comes later still: wait until there is as much as on the screen, and for it to calm down.
    const most = open ? sizeOf(open) * 0.9 : 0
    // Some blocks may never be known to the app: those that the site puts on the page as ready markup.
    const wakes = !open || !isAsleep(open, readTree(open))
    for (let i = 0, size = -1; i < 15; i++) {
      const next = sizeOf(doc)
      if (next === size && i > 2 && next >= most && !(wakes && isAsleep(doc, readTree(doc)))) break
      size = next
      await wait(150)
    }
    const found: Problem[] = []
    for (const width of WIDTHS) {
      frame.style.width = `${width}px`
      await wait(120)
      found.push(...look(doc, width))
    }
    return found
  } finally {
    frame.remove()
  }
}
