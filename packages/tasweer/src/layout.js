// Takes blocks out of the markup and puts them elsewhere, leaving the file looking hand-written.
import { children, isComment, parseSource, unitsOf } from './parse.js'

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

/** Source of a node with its own first line at the margin. */
export function cut(mod, node, start = node.start) {
  const indent = indentAt(mod.code, start)
  const fixed = fixedLines(node)
  const first = node.loc.start.line - (mod.code.slice(start, node.start).split('\n').length - 1)
  return mod.code.slice(start, node.end).split('\n')
    .map((line, i) => (i && !fixed.has(first + i) && line.startsWith(indent) ? line.slice(indent.length) : line))
    .join('\n')
}

export function indented(text, indent) {
  if (!text.includes('\n')) return text
  // The block is parsed on its own only to find template literals.
  const fixed = text.includes('`') ? fixedLines(parseSource(`(<>${text}</>)`).program) : new Set()
  return text.split('\n').map((line, i) => (i && line.trim() && !fixed.has(i + 1) ? indent + line : line)).join('\n')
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
  if (!ownLines(code, start, node.end)) return void s.remove(start, node.end)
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

/** Put `text` (first line at the margin) next to a block. */
export function beside(s, mod, list, node, side, text) {
  const { code } = mod
  const start = startOf(mod, list, node)
  if (!ownLines(code, start, node.end)) {
    return void (side === 'before' ? s.appendLeft(node.start, text) : s.appendRight(node.end, text))
  }
  const indent = indentAt(code, start)
  const gap = spaced(list) ? '\n\n' : '\n'
  const block = indent + indented(text, indent)
  if (side === 'before') s.appendLeft(lineStart(code, start), block + gap)
  else s.appendRight(lineEnd(code, node.end), gap + block)
}

/** Put `text` next to all that an attribute shows: `actions={<Button />}`. The two need something to hold them together. */
export function pair(s, mod, { whole, slot: { attr } }, side, text) {
  const { code } = mod
  const indent = indentAt(code, attr.start)
  const inner = indent + step(code)
  const block = inner + step(code)
  const both = [cut(mod, whole), text]
  if (side === 'before') both.reverse()
  s.overwrite(attr.value.start, attr.value.end, `{\n${inner}<>\n${both.map((part) => `${block}${indented(part, block)}\n`).join('')}${inner}</>\n${indent}}`)
}

/** Put `text` inside an element, as its first or last block. */
export function inside(s, mod, node, side, text) {
  const { code } = mod
  const units = node.closingElement ? unitsOf(node) : []
  if (units.length) return beside(s, mod, node, side === 'first' ? units[0] : units.at(-1), side === 'first' ? 'before' : 'after', text)
  const note = node.children.findLast(isComment)
  if (note) return beside(s, mod, node, note, 'after', text)
  const indent = indentAt(code, node.start)
  const inner = indent + step(code)
  const body = `\n${inner}${indented(text, inner)}\n${indent}`
  if (node.closingElement) {
    if (node.openingElement.end < node.closingElement.start) s.remove(node.openingElement.end, node.closingElement.start)
    return void s.appendLeft(node.closingElement.start, body)
  }
  const slash = code.slice(node.start, node.end).match(/\s*\/>$/)[0]
  const { name } = node.openingElement
  s.overwrite(node.end - slash.length, node.end, `>${body}</${code.slice(name.start, name.end)}>`)
}

/** Replace a block by something that holds it. */
export function around(s, mod, node, open, close) {
  const { code } = mod
  const indent = indentAt(code, node.start)
  if (!ownLines(code, node.start, node.end)) {
    s.prependRight(node.start, open)
    s.appendLeft(node.end, close)
    return
  }
  const inner = indent + step(code)
  s.overwrite(node.start, node.end, `${open}\n${inner}${indented(cut(mod, node), inner)}\n${indent}${close}`)
}
