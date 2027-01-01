// Takes blocks out of the markup and puts them elsewhere, leaving the file looking hand-written.
import { langOf } from './dialect.js'
import { readMarkup } from './nodes.js'
import { children, isComment, unitsOf } from './parse.js'

export const lineStart = (code, at) => code.lastIndexOf('\n', at - 1) + 1
const lineEnd = (code, at) => {
  const end = code.indexOf('\n', at)
  return end < 0 ? code.length : end
}
export const indentAt = (code, at) => code.slice(lineStart(code, at)).match(/^[ \t]*/)[0]

/** New lines end the way all lines of the file did. */
export const sameEnds = (code, before) => (/\r\n/.test(before) && !/(^|[^\r])\n/.test(before) ? code.replace(/(^|[^\r])(?=\n)/g, '$1\r') : code)

/** One level of indentation, as this file has it. */
export const step = (code) => (/^\t/m.test(code) ? '\t' : /^ {2}\S/m.test(code) ? '  ' : /^ {4}\S/m.test(code) ? '    ' : '  ')

/** True when nothing else shares the lines this range is on. */
const ownLines = (code, start, end) => !code.slice(lineStart(code, start), start).trim() && !code.slice(end, lineEnd(code, end)).trim()

/** Lines that begin inside a template literal: their spaces are part of the text. */
function fixedLines(node) {
  const lines = new Set()
  const visit = (n) => {
    if (n.type === 'TemplateElement') for (let l = n.loc.start.line + 1; l <= n.loc.end.line; l++) lines.add(l)
    for (const child of children(n)) visit(child)
  }
  visit(node)
  return lines
}

/** Source of a node with its own first line at the margin, or for a place with another indentation, `to`. */
export function cut(mod, node, start = node.start, to = '') {
  const indent = indentAt(mod.code, start)
  const fixed = fixedLines(node)
  const first = node.loc.start.line - (mod.code.slice(start, node.start).split('\n').length - 1)
  const text = mod.code.slice(start, node.end).split('\n')
    .map((line, i) => (i && !fixed.has(first + i) && line.startsWith(indent) && !(to && !line.trim()) ? to + line.slice(indent.length) : line))
    .join('\n')
  return node.isBare ? `{${text}}` : text
}

/** Where a node begins and ends together with the brackets around it: `return (<p />)`. */
export function brackets(code, { start, end, extra }) {
  return extra?.parenthesized ? [extra.parenStart, code.indexOf(')', end) + 1] : [start, end]
}

/** @param {import('./dialect.js').Lang} lang how the markup is written */
export function indented(text, indent, lang) {
  if (!text.includes('\n')) return text
  // The block is parsed on its own only to find template literals.
  const fixed = text.includes('`') ? fixedLines(readMarkup(text, lang).program) : new Set()
  return text.split('\n').map((line, i) => (i && line.trim() && !fixed.has(i + 1) ? indent + line : line)).join('\n')
}

/** A block from elsewhere with its levels as deep as those of this file. @param {import('./dialect.js').Lang} lang how the markup is written */
export function stepped(text, code, lang) {
  const [from, to] = [step(text), step(code)]
  if (from === to || !/\n[ \t]/.test(text)) return text
  const fixed = text.includes('`') ? fixedLines(readMarkup(text, lang).program) : new Set()
  return text.split('\n').map((line, i) => {
    if (!i || fixed.has(i + 1)) return line
    let depth = 0
    while (line.startsWith(from, depth * from.length)) depth++
    return to.repeat(depth) + line.slice(depth * from.length)
  }).join('\n')
}

/** Where a block starts when the comment above it counts as part of it. */
export function startOf(mod, list, node) {
  if (!list) return node.start
  const before = list.children.slice(0, list.children.indexOf(node)).reverse()
  let start = node.start
  for (const c of before) {
    if (isComment(c) && ownLines(mod.code, c.start, c.end)) start = c.start
    else if (c.type !== 'JSXText' || c.value.trim() || /\n[ \t]*\n/.test(c.value)) break
  }
  return start
}

export function remove(s, mod, list, node) {
  const { code } = mod
  const start = startOf(mod, list, node)
  const rest = list.children.filter((c) => c !== node && !(c.start >= start && c.end <= node.start) && !(c.type === 'JSXText' && !c.value.trim()))
  const [open, close] = [list.openingElement ?? list.openingFragment, list.closingElement ?? list.closingFragment]
  if (!rest.length) return void s.remove(open.end, close.start)
  if (!ownLines(code, start, node.end)) {
    // The blank that set it apart from the rest of the line would be at the edge of the line.
    const [before, after] = [code.slice(lineStart(code, start), start), code.slice(node.end, lineEnd(code, node.end))]
    const [lead, tail] = [after.trim() ? 0 : before.match(/[ \t]*$/)[0].length, before.trim() ? 0 : after.match(/^[ \t]*/)[0].length]
    return void s.remove(start - lead, node.end + tail)
  }
  let from = lineStart(code, start)
  let to = Math.min(lineEnd(code, node.end) + 1, code.length)
  // Of two blank lines that would meet, one stays; none stays at the edge of the parent.
  const blank = /^[ \t]*\r?\n/
  const last = !rest.some((c) => c.start > node.end)
  while (blank.test(code.slice(lineStart(code, from - 1), from)) && (last || blank.test(code.slice(to)))) from = lineStart(code, from - 1)
  if (!rest.some((c) => c.end < start)) while (blank.test(code.slice(to))) to += code.slice(to).match(blank)[0].length
  s.remove(from, to)
}

/** Blocks of this list are set apart by blank lines. */
const spaced = (list) => list?.children.some((c) => c.type === 'JSXText' && /\n[ \t]*\n/.test(c.value)) ?? false

/** Where a node begins and ends for the page: a line break at the edge of a text is there for the code only. */
function edges(code, { type, start, end }) {
  if (type !== 'JSXText') return [start, end]
  const raw = code.slice(start, end)
  const [lead, tail] = [/^[ \t\r\n]*\n[ \t]*/, /[ \t\r]*\n[ \t\r\n]*$/].map((blank) => raw.match(blank)?.[0].length ?? 0)
  return [start + lead, end - tail]
}

/** Put `text` next to something that shares its lines. A piece of several lines gets lines of its own where the page loses no space with that. */
function among(s, mod, list, node, side, text) {
  const { code } = mod
  const isBefore = side === 'before'
  const at = edges(code, node)[isBefore ? 0 : 1]
  const put = (piece) => void (isBefore ? s.appendLeft(at, piece) : s.appendRight(at, piece))
  const isLong = text.includes('\n')
  const indent = indentAt(code, at)
  const into = (margin) => indented(text, margin, langOf(mod))
  const isEdge = !(isBefore ? code.slice(lineStart(code, at), at) : code.slice(at, lineEnd(code, at))).trim()
  if (isEdge && (isLong || node.type === 'JSXText')) return put(isBefore ? `${into(indent)}\n${indent}` : `\n${indent}${into(indent)}`)
  const [{ end: from }, { start: to }] = [list.openingElement ?? list.openingFragment, list.closingElement ?? list.closingFragment]
  if (!isLong || at !== (isBefore ? from : to) || !/^\S(.*\S)?$/.test(code.slice(from, to))) return put(into(indent))
  // The parent is all in one line, and opens up.
  const inner = indent + step(code)
  const parts = [into(inner), '']
  if (!isBefore) parts.reverse()
  s.appendLeft(from, `\n${inner}${parts[0] && `${parts[0]}\n${inner}`}`)
  s.appendRight(to, `${parts[1] && `\n${inner}${parts[1]}`}\n${indent}`)
}

/** Put `text` (first line at the margin) next to a block. */
export function beside(s, mod, list, node, side, text) {
  const { code } = mod
  const start = startOf(mod, list, node)
  if (!ownLines(code, start, node.end)) return among(s, mod, list, node, side, text)
  const indent = indentAt(code, start)
  const gap = spaced(list) ? '\n\n' : '\n'
  const block = indent + indented(text, indent, langOf(mod))
  if (side === 'before') s.appendLeft(lineStart(code, start), block + gap)
  else s.appendRight(lineEnd(code, node.end), gap + block)
}

/** Put `text` next to a block that has its place for itself: `actions={<Button />}`, `render: () => <Badge />`. The two need something to hold them together. */
export function pair(s, mod, { whole, slot: { attr, seat } }, side, text) {
  const { code } = mod
  const [start, end] = attr ? [attr.value.start, attr.value.end] : brackets(code, seat)
  const indent = indentAt(code, attr?.start ?? start)
  const inner = indent + step(code)
  const block = inner + step(code)
  const both = [cut(mod, whole), text]
  if (side === 'before') both.reverse()
  const [open, close] = attr ? '{}' : '()'
  s.overwrite(start, end, `${open}\n${inner}<>\n${both.map((part) => `${block}${indented(part, block, langOf(mod))}\n`).join('')}${inner}</>\n${indent}${close}`)
}

/** Put `text` inside an element, as its first or last block. */
export function inside(s, mod, node, side, text) {
  const { code } = mod
  const [open, close] = [node.openingElement ?? node.openingFragment, node.closingElement ?? node.closingFragment]
  const units = close ? unitsOf(node) : []
  if (units.length) return beside(s, mod, node, side === 'first' ? units[0] : units.at(-1), side === 'first' ? 'before' : 'after', text)
  const note = node.children.findLast(isComment)
  if (note) return beside(s, mod, node, note, 'after', text)
  const indent = indentAt(code, open.start)
  const inner = indent + step(code)
  const body = `\n${inner}${indented(text, inner, langOf(mod))}\n${indent}`
  if (close) {
    if (open.end < close.start) s.remove(open.end, close.start)
    return void s.appendLeft(close.start, body)
  }
  const slash = code.slice(node.start, node.end).match(/\s*\/>$/)[0]
  const { name } = node.openingElement
  s.overwrite(node.end - slash.length, node.end, `>${body}</${code.slice(name.start, name.end)}>`)
}

/** Replace a block by something that holds it. @param {(text: string) => string} [alter] what is to be another in the block itself */
export function around(s, mod, node, open, close, alter = (text) => text) {
  const { code } = mod
  const indent = indentAt(code, node.start)
  if (!ownLines(code, node.start, node.end)) return void s.overwrite(node.start, node.end, open + alter(code.slice(node.start, node.end)) + close)
  const inner = indent + step(code)
  s.overwrite(node.start, node.end, `${open}\n${inner}${indented(alter(cut(mod, node)), inner, langOf(mod))}\n${indent}${close}`)
}
