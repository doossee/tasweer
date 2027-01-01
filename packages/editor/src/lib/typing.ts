// Typing right on the page, over the words that are there.
import { piecesOf } from 'tasweer/slots'

import { painted } from './corners'
import { isMirrored, mirrorOf } from './flutter'
import { isOnText, seenAt, textAt } from './seen'
import { line } from './tree'

type Field = HTMLInputElement | HTMLTextAreaElement
/** What the page says: a piece of text, or the hint of a field. */
export type Words = Text | Field

const isField = (words: Words): words is Field => 'placeholder' in words
export const saidBy = (words: Words) => line(isField(words) ? words.placeholder : words.nodeValue)

/** Whether a point is on the words themselves: the browser finds the nearest text, even when it is far from the pointer. */
export const isOn = (words: Words, x: number, y: number) => isOnText(rangeOf(words), x, y)

const PICTURES = 'img, svg, svg *, video, canvas, iframe'
/** Words that something see-through is laid over: the empty field of a list to choose from, or a link the size of its card. */
function below(d: Document, x: number, y: number): Text | null {
  for (const el of d.elementsFromPoint(x, y)) {
    const text = textAt(el, x, y)
    if (text) return text
    const look = d.defaultView!.getComputedStyle(el)
    if (look.opacity !== '0' && (el.matches(PICTURES) || painted(look))) return null
  }
  return null
}

/** The words at a point, or the nearest ones. A field gives its hint while there is nothing else in it. */
export function wordsAt(d: Document, x: number, y: number): Words | null {
  const at = seenAt(d, x, y)
  const own = at && textAt(at, x, y)
  if (own) return own
  if (at?.matches('input, textarea') && (at as Field).placeholder && !(at as Field).value) return at as Field
  const found = d.caretRangeFromPoint(x, y)?.startContainer
  if (found?.nodeType !== 3) return below(d, x, y)
  return isOn(found as Text, x, y) ? (found as Text) : (below(d, x, y) ?? (found as Text))
}

/** The place of the words on the page. */
export function rangeOf(words: Words): Range {
  const range = words.ownerDocument.createRange()
  isField(words) ? range.selectNode(words) : range.selectNodeContents(words)
  return range
}

/** A piece of a text: words, or a part that the code puts in. */
export type Part = string | { code: string; shown: string }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** "Осталось {{n}} мест" where the page says "Осталось 5 мест". Nothing where the page says something else. With `isTurned` it may say so in other letters, "ОСТАЛОСЬ 5 МЕСТ". */
export function partsOf(phrase: string, shown: string, isTurned = false): Part[] | null {
  const pieces = piecesOf(line(phrase))
  const found = pieces.join('') ? shown.match(new RegExp(`^${pieces.map((piece, i) => (i % 2 ? '(.+)' : escape(piece))).join('')}$`, isTurned ? 'iu' : '')) : null
  // What the page says as it is written was no name for something else: "Пишите @tasweer".
  const isWords = (piece: string, i: number) => i % 2 === 0 || found![(i + 1) / 2] === piece
  return found && pieces.reduce((parts: Part[], piece, i) => {
    const last = parts.at(-1)
    if (!isWords(piece, i)) return [...parts, { code: piece, shown: found[(i + 1) / 2] }]
    return typeof last === 'string' ? [...parts.slice(0, -1), last + piece] : piece ? [...parts, piece] : parts
  }, [])
}

const wordOf = (part: Part) => (typeof part === 'string' ? part : part.shown)
/** How the page turns the letters of words that the code puts there: as large ones in `title.toUpperCase()`. Nothing where it shows them as they are written. */
function lettersOf(parts: Part[], shown: string) {
  const said = parts.map(wordOf).join('')
  if (said === shown) return ''
  if (said.toUpperCase() === shown) return 'uppercase'
  if (said.toLowerCase() === shown) return 'lowercase'
  const large = (letter: string) => letter.toUpperCase()
  if (said.replace(/^\p{L}/u, large) === shown) return 'first'
  return said.replace(/(?<=^|[\s-])\p{L}/gu, large) === shown ? 'capitalize' : ''
}

/** Lays the box over the page. In a window it has to be inside: many of them take the keyboard back. */
function layAt({ left, top }: { left: number; top: number }, box: HTMLElement, by: Element) {
  Object.assign(box.style, { position: 'absolute', left: 0, top: 0, zIndex: 9999 })
  ;(by.closest('dialog, [role=dialog]') ?? by.ownerDocument.body).append(box)
  const at = box.getBoundingClientRect()
  Object.assign(box.style, { left: `${left - at.left}px`, top: `${top - at.top}px` })
}

/** A hint is no text of the page, so the box is laid over its field, and looks like it. Returns how the hint comes back. */
function layOver(field: Field, box: HTMLElement) {
  const d = field.ownerDocument
  const view = d.defaultView!
  const look = view.getComputedStyle(field)
  const place = field.getBoundingClientRect()
  const { padding, borderWidth, font, letterSpacing, textAlign } = look
  Object.assign(box.style, { boxSizing: 'border-box', width: `${place.width}px`, height: `${place.height}px`, overflow: 'hidden', border: 'solid transparent', padding, borderWidth, font, letterSpacing, textAlign })
  box.style.color = view.getComputedStyle(field, '::placeholder').color
  // One line stands in the middle of its field.
  if (field.matches('input')) Object.assign(box.style, { whiteSpace: 'pre', lineHeight: `${field.clientHeight - Number.parseFloat(look.paddingTop) - Number.parseFloat(look.paddingBottom)}px` })
  layAt(place, box, field)
  const hint = field.placeholder
  field.placeholder = ''
  return () => (box.remove(), (field.placeholder = hint))
}

/** Words of a drawing have no room for a box among them. */
const isDrawn = (words: Text) => words.parentElement?.closest('svg, foreignObject')?.localName === 'svg'
/** It is laid over them too, and they are out of sight meanwhile. */
function layOverDrawn(words: Text, box: HTMLElement) {
  const by = words.parentElement as Element as SVGTextContentElement
  const { fontFamily, fontWeight, fontStyle, fontSize, fill, textAnchor } = words.ownerDocument.defaultView!.getComputedStyle(by)
  const place = rangeOf(words).getBoundingClientRect()
  const { a, b } = by.getScreenCTM()!
  Object.assign(box.style, { fontFamily, fontWeight, fontStyle, fontSize: `${Number.parseFloat(fontSize) * Math.hypot(a, b)}px`, lineHeight: `${place.height}px`, width: 'max-content', whiteSpace: 'pre' })
  if (!fill.startsWith('url')) box.style.color = fill
  // They grow to where they would grow in the drawing.
  box.style.transform = { middle: 'translateX(-50%)', end: 'translateX(-100%)' }[textAnchor] ?? ''
  layAt(place, box, by)
  by.style.visibility = 'hidden'
  return () => {
    box.remove()
    by.style.visibility = ''
    if (!by.getAttribute('style')) by.removeAttribute('style')
  }
}

/** It takes the place of the words. The spaces around them stay, or the line would move as soon as the typing begins. */
function standFor(words: Text, box: HTMLElement) {
  const spaces = [/^\s*/, /\s*$/].map((at) => words.ownerDocument.createTextNode(words.nodeValue!.match(at)![0]))
  words.replaceWith(spaces[0], box, spaces[1])
  return () => {
    for (const space of spaces) space.remove()
    box.replaceWith(words)
  }
}

/** Words that stand for those on a canvas are out of sight, and only where the next letter goes is to be seen. */
function standOver(words: Text, box: HTMLElement) {
  const back = standFor(words, box)
  const end = mirrorOf(words.ownerDocument)!.lift(box.parentElement!)
  return (isSaved: boolean) => (back(), end(isSaved))
}

const PRESS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu']
const KEYS = ['keydown', 'keypress', 'keyup']
const LOST = ['blur', 'focusout']

/**
 * Puts a box to type in in place of the words. The page goes back to what React rendered before the new ones arrive,
 * and `onDone` gets them, or nothing when they are the same, and the press on the site that has ended the typing.
 */
export function typeOver(words: Words, parts: Part[], onDone: (next: string | null, press?: MouseEvent) => void) {
  const d = words.ownerDocument
  const win = d.defaultView!
  const box = d.createElement('span')
  box.contentEditable = 'plaintext-only'
  // What lies over the words would take the presses.
  box.style.cssText = 'position:relative;z-index:1;outline:none;cursor:text;white-space:pre-wrap;min-width:1ch;user-select:text'
  // They are written the way that the code has them, and look as they are going to.
  const letters = lettersOf(parts, saidBy(words))
  if (letters) box.dataset.letters = letters
  // A style cannot say that only the first letter is a large one.
  if (letters !== 'first') box.style.textTransform = letters
  for (const part of parts) {
    if (typeof part === 'string') {
      box.append(part)
      continue
    }
    const slot = d.createElement('span')
    slot.contentEditable = 'false'
    slot.dataset.code = part.code
    slot.title = 'Это подставляет код. Можно передвинуть или убрать, но не изменить'
    slot.style.cssText = 'cursor:default;border-radius:.2em;background:color-mix(in srgb,currentColor 16%,transparent)'
    slot.textContent = part.shown
    box.append(slot)
  }
  const said = () => line([...box.childNodes].map((n) => (n as HTMLElement).dataset?.code ?? n.textContent).join(''))
  const was = said()
  const back = isField(words) ? layOver(words, box) : isDrawn(words) ? layOverDrawn(words, box) : isMirrored(words.parentElement!) ? standOver(words, box) : standFor(words, box)
  let done = false
  let release = () => {}
  const over = new Promise<void>((done) => (release = done))
  // Vite waits for these: with a reload from the start, with a change of the code from the first letter. See packages/tasweer/src/phrases.js.
  Object.assign(win, { tasweerTyping: over })
  box.addEventListener('input', () => Object.assign(win, { tasweerTyped: over }), { once: true })
  const finish = (save: boolean, press?: MouseEvent, byKey = false) => {
    if (done) return
    done = true
    const next = said()
    gone.disconnect()
    win.removeEventListener('pagehide', leave)
    if (!press) free()
    // The key that ends the typing is still down, and it is not for the site either.
    if (!byKey) KEYS.forEach((type) => win.removeEventListener(type, onKey, true))
    back(save && next !== was)
    LOST.forEach((type) => win.removeEventListener(type, onLost, true))
    onDone(save && next !== was ? next : null, press)
    release()
  }
  const leave = () => finish(true)
  const free = () => PRESS.forEach((type) => win.removeEventListener(type, onPress, true))
  /** The words may stand in a link or a button, and beside them are others: until the press that ends the typing is over, the site hears nothing of it. */
  const onPress = (e: Event) => {
    const inside = !done && box.contains(e.target as Node)
    // The press before was let go outside of the site.
    if (done && e.type === 'pointerdown') return free()
    e.stopImmediatePropagation()
    if (!inside || e.type === 'click') e.preventDefault()
    // One that has begun in the box may end beside it: that is how words are selected.
    if (!inside && e.type === 'pointerdown') finish(true, e as MouseEvent)
    if (done && e.type === 'pointerup') setTimeout(free)
  }
  for (const type of PRESS) win.addEventListener(type, onPress, true)
  win.addEventListener('pagehide', leave)
  // The site has closed the window that the words are in.
  const gone = new MutationObserver(() => box.isConnected || leave())
  gone.observe(d, { childList: true, subtree: true })
  /** Nor does it hear the keys: a window of the site would close with Escape, and a button would take the space key and submit its form. */
  function onKey(event: Event) {
    const e = event as KeyboardEvent
    if (done) KEYS.forEach((type) => win.removeEventListener(type, onKey, true))
    if (done && e.type !== 'keyup') return
    e.stopImmediatePropagation()
    if (e.type === 'keyup' && e.key === ' ') e.preventDefault()
    // These keys belong to a word that is still being put together from several.
    if (e.type !== 'keydown' || e.isComposing) return
    if (e.key === 'Enter') finish(true, undefined, true)
    if (e.key === 'Escape') finish(false, undefined, true)
  }
  for (const type of KEYS) win.addEventListener(type, onKey, true)
  /** Nor that a field of its own has lost the keyboard: its list would close, and the words may be one of the rows. */
  function onLost(e: Event) {
    e.stopImmediatePropagation()
    if (e.target === box) leave()
  }
  for (const type of LOST) win.addEventListener(type, onLost, true)
  box.focus()
  const selection = d.getSelection()
  selection?.selectAllChildren(box)
  // The parts of the code would be gone with the first letter.
  if (parts.length > 1) selection?.collapseToEnd()
}
