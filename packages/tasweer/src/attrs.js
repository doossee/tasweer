// The attributes of one tag: where they stand, and how another one is written beside them.
import { markOf } from './dart/lex.js'
import { dialectOf } from './dialect.js'
import { EditError } from './errors.js'
import { MARK } from './parse.js'
import { said } from './selectors.js'

export const attrNode = (element, name) =>
  element.node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name)

export const nameEnd = ({ node: { openingElement: open } }) => (open.typeArguments ?? open.typeParameters ?? open.name).end
/** Adds the id every element carries while it is a draft. Before spreads, so the page's instance wins. The tag that a component of Angular stands in has its id in the settings of that. */
export function mark(s, element, id, name = MARK) {
  const { node, thing } = element
  if (thing) s.appendLeft((node.types ?? node.args).start, markOf(id))
  else if (node.isHost) s.appendLeft(node.markAt, ` /* ${name}="${id}" */`)
  else s.appendLeft(nameEnd(element), ` ${name}="${id}"`)
}

/** What a component of Angular says of the tag that it stands in: `host: { class: 'block' }`. */
function setHost(s, mod, { node }, name, value) {
  const { code } = mod
  const { settings, by } = node
  const existing = attrNode({ node }, name)
  if (existing) throw new EditError('Это свойство задано в настройках компонента, здесь его не изменить. Попросите Claude.')
  if (value === null) return
  const object = settings && said(settings, 'host')
  if (!settings || (object && object.type !== 'ObjectExpression')) throw new EditError(`Настройки ${by} собираются в коде, здесь их не изменить. Попросите Claude.`)
  const text = `${name === 'className' ? 'class' : JSON.stringify(name)}: '${String(value).replace(/[\\']/g, '\\$&')}'`
  const [first] = object?.properties ?? []
  if (first) return void s.appendLeft(first.start, `${text}, `)
  if (object) return void s.overwrite(object.start, object.end, `{ ${text} }`)
  const last = settings.properties.at(-1)
  if (!last) return void s.appendLeft(settings.start + 1, ` host: { ${text} } `)
  const start = code.lastIndexOf('\n', last.start) + 1
  s.appendLeft(last.end, `,${code.slice(start, last.start).trim() ? ' ' : `\n${code.slice(start, last.start)}`}host: { ${text} }`)
}

/** @param {import('./dialect.js').Kind} [kind] what the tag is, where that is known better than from its file alone */
export function setAttr(s, mod, element, name, value, kind = element.node.isComponent) {
  if (element.node.isHost) return setHost(s, mod, element, name, value)
  const existing = attrNode(element, name)
  const text = () => (value.code ? dialectOf(mod).bound(name, value.code, kind) : typeof value === 'string' ? s.typed(element.node.start, dialectOf(mod).attr(name, value, kind)) : dialectOf(mod).attr(name, value, kind))
  // Vue may have `class` and `:class` in one tag, and what is written here takes the place of both.
  if (mod.sfc && existing) for (const other of element.node.openingElement.attributes) if (other !== existing && other.type === 'JSXAttribute' && other.name.name === name) s.remove(other.start - mod.code.slice(0, other.start).match(/\s*$/)[0].length, other.end)
  if (existing && value === null) {
    let start = existing.start
    while (/\s/.test(mod.code[start - 1])) start--
    s.remove(start, existing.end)
  } else if (existing) s.overwrite(existing.start, existing.end, text())
  else if (value !== null) putAttr(s, mod, element, text())
}

/** Where the attributes end that a component of Angular is known by: `<button appButton`. All others stand after them. */
const ownEnd = ({ node, mark: own }) => {
  const [first] = node.openingElement.attributes.filter((a) => a !== own)
  return node.known?.includes(first?.name?.name) ? first.end : null
}
/** Writes an attribute that a tag has not got yet, before all the others. One attribute per line stays one attribute per line. */
export function putAttr(s, mod, element, text) {
  const start = ownEnd(element) ?? element.mark?.end ?? nameEnd(element)
  const first = element.node.openingElement.attributes.find((a) => a !== element.mark)
  const gap = first ? mod.code.slice(start, first.start).match(/\s*$/)[0] : ''
  s.appendLeft(start, `${gap.includes('\n') ? gap : ' '}${text}`)
}
