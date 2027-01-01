// The attributes of one tag: where they stand, and how another one is written beside them.
import { markOf } from './dart/lex.js'
import { dialectOf } from './dialect.js'
import { MARK } from './parse.js'

export const attrNode = (element, name) =>
  element.node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name)

export const nameEnd = ({ node: { openingElement: open } }) => (open.typeArguments ?? open.typeParameters ?? open.name).end
/** Adds the id every element carries while it is a draft. Before spreads, so the page's instance wins. */
export const mark = (s, element, id, name = MARK) => (element.thing ? s.appendLeft((element.node.types ?? element.node.args).start, markOf(id)) : s.appendLeft(nameEnd(element), ` ${name}="${id}"`))

/** @param {import('./dialect.js').Kind} [kind] what the tag is, where that is known better than from its file alone */
export function setAttr(s, mod, element, name, value, kind = element.node.isComponent) {
  const existing = attrNode(element, name)
  const text = () => dialectOf(mod).attr(name, value, kind)
  // Vue may have `class` and `:class` in one tag, and what is written here takes the place of both.
  if (mod.sfc && existing) for (const other of element.node.openingElement.attributes) if (other !== existing && other.type === 'JSXAttribute' && other.name.name === name) s.remove(other.start - mod.code.slice(0, other.start).match(/\s*$/)[0].length, other.end)
  if (existing && value === null) {
    let start = existing.start
    while (/\s/.test(mod.code[start - 1])) start--
    s.remove(start, existing.end)
  } else if (existing) s.overwrite(existing.start, existing.end, text())
  else if (value !== null) putAttr(s, mod, element, text())
}
/** Writes an attribute that a tag has not got yet, before all the others. One attribute per line stays one attribute per line. */
export function putAttr(s, mod, element, text) {
  const start = element.mark?.end ?? nameEnd(element)
  const first = element.node.openingElement.attributes.find((a) => a !== element.mark)
  const gap = first ? mod.code.slice(start, first.start).match(/\s*$/)[0] : ''
  s.appendLeft(start, `${gap.includes('\n') ? gap : ' '}${text}`)
}
