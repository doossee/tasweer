// Typing right on the page, over the words that are there.
import { line } from './tree'

type Field = HTMLInputElement | HTMLTextAreaElement
/** What the page says: a piece of text, or the hint of a field. */
export type Words = Text | Field

const isField = (words: Words): words is Field => 'placeholder' in words
export const saidBy = (words: Words) => line(isField(words) ? words.placeholder : words.nodeValue)

/** The words at a point, or the nearest ones. A field gives its hint while there is nothing else in it. */
export function wordsAt(d: Document, x: number, y: number): Words | null {
  const at = d.elementFromPoint(x, y)
  if (at?.matches('input, textarea') && (at as Field).placeholder && !(at as Field).value) return at as Field
  const found = d.caretRangeFromPoint(x, y)?.startContainer
  return found?.nodeType === 3 ? (found as Text) : null
}

/** The place of the words on the page. */
export function rangeOf(words: Words): Range {
  const range = words.ownerDocument.createRange()
  isField(words) ? range.selectNode(words) : range.selectNodeContents(words)
  return range
}

/** A piece of a text: words, or a part that the code puts in. */
export type Part = string | { code: string; shown: string }

const SLOT = /\{\{?[^}]+\}\}?/g
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** "Осталось {{n}} мест" where the page says "Осталось 5 мест". Nothing where the page says something else. */
export function partsOf(phrase: string, shown: string): Part[] | null {
  const said = line(phrase)
  const words = said.split(SLOT)
  const codes = said.match(SLOT) ?? []
  const found = said ? shown.match(new RegExp(`^${words.map(escape).join('(.+)')}$`)) : null
  return found && words.flatMap((word, i): Part[] => [...(i ? [{ code: codes[i - 1], shown: found[i] }] : []), ...(word ? [word] : [])])
}

/** A hint is no text of the page, so the box is laid over its field, and looks like it. In a window it has to be inside: many of them take the keyboard back. */
function layOver(field: Field, box: HTMLElement) {
  const d = field.ownerDocument
  const view = d.defaultView!
  const look = view.getComputedStyle(field)
  const { left, top, width, height } = field.getBoundingClientRect()
  const { padding, borderWidth, font, letterSpacing, textAlign } = look
  Object.assign(box.style, { position: 'absolute', left: 0, top: 0, zIndex: 9999, boxSizing: 'border-box', width: `${width}px`, height: `${height}px`, overflow: 'hidden', border: 'solid transparent', padding, borderWidth, font, letterSpacing, textAlign })
  box.style.color = view.getComputedStyle(field, '::placeholder').color
  // One line stands in the middle of its field.
  if (field.matches('input')) Object.assign(box.style, { whiteSpace: 'pre', lineHeight: `${field.clientHeight - Number.parseFloat(look.paddingTop) - Number.parseFloat(look.paddingBottom)}px` })
  ;(field.closest('dialog, [role=dialog]') ?? d.body).append(box)
  const at = box.getBoundingClientRect()
  Object.assign(box.style, { left: `${left - at.left}px`, top: `${top - at.top}px` })
}

/**
 * Puts a box to type in in place of the words. The page goes back to what React rendered before the new ones arrive,
 * and `onDone` gets them, or nothing when they are the same.
 */
export function typeOver(words: Words, parts: Part[], onDone: (next: string | null) => void) {
  const d = words.ownerDocument
  const box = d.createElement('span')
  box.contentEditable = 'plaintext-only'
  box.style.cssText = 'outline:none;cursor:text;white-space:pre-wrap;min-width:1ch;user-select:text'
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
  const hint = isField(words) ? words.placeholder : ''
  if (isField(words)) {
    layOver(words, box)
    words.placeholder = ''
  } else words.replaceWith(box)
  box.focus()
  const selection = d.getSelection()
  selection?.selectAllChildren(box)
  // The parts of the code would be gone with the first letter.
  if (parts.length > 1) selection?.collapseToEnd()
  let done = false
  const finish = (save: boolean) => {
    if (done) return
    done = true
    const next = said()
    if (isField(words)) {
      box.remove()
      words.placeholder = hint
    } else box.replaceWith(words)
    onDone(save && next && next !== was ? next : null)
  }
  box.addEventListener('blur', () => finish(true))
  box.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') finish(true)
    if (e.key === 'Escape') finish(false)
  })
  // A button would otherwise swallow the space key and submit its form.
  box.addEventListener('keyup', (e) => e.key === ' ' && e.preventDefault())
  box.addEventListener('click', (e) => e.preventDefault())
}
