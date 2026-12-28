// Typing right on the page, over a text that is there.
import { line } from './tree'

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

/**
 * Puts a field in place of the text. The page goes back to what React rendered before the new words arrive,
 * and `onDone` gets them, or nothing when they are the same.
 */
export function typeOver(text: Text, parts: Part[], onDone: (next: string | null) => void) {
  const d = text.ownerDocument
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
  text.replaceWith(box)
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
    box.replaceWith(text)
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
