// Things that stand between brackets with commas between them: what a widget is told, and the widgets of a list.
// Puts them in and takes them out, leaving the file looking hand-written.
import { indentAt, lineStart, step } from '../layout.js'
import { lex, STRING } from './lex.js'

/** @typedef {{ open: number, end: number, items: { start: number, end: number }[] }} Row `open` is the place of the first bracket, and `end` is right after the last one */

/** @returns {Row} */
export const rowOf = (node) => ({ open: node.type === 'Args' ? node.start : node.open, end: node.end, items: node.list })

export const lineEnd = (code, at) => {
  const end = code.indexOf('\n', at)
  return end < 0 ? code.length : end
}
/** Nothing but a note and a comma may share the line with it. */
const isApart = (code, start) => !code.slice(lineStart(code, start), start).trim()

/** Where the comma after an item is, or where it would be. */
function commaAfter(code, { end }, close) {
  const rest = code.slice(end, close)
  const at = [...rest.matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|,/g)].find((m) => m[0] === ',')?.index
  return at === undefined ? null : end + at + 1
}
/** A note at the end of the line that an item ends on. */
export const noteAfter = (code, at) => code.slice(at).match(/^[ \t]*(\/\/[^\n]*|\/\*(?:(?!\*\/)[^\n])*\*\/)(?=[ \t]*\r?(?:\n|$))/)?.[0] ?? ''

/** Where an item starts when the notes above it count as part of it. */
export function startOf(mod, item) {
  let { start } = item
  if (!isApart(mod.code, start)) return start
  for (const note of [...mod.notes].reverse()) {
    if (note.e > start) continue
    if (!isApart(mod.code, note.s) || mod.code.slice(note.e, start).trim() || /\n[ \t]*\r?\n/.test(mod.code.slice(note.e, start))) break
    start = note.s
  }
  return start
}

/** Lines that begin inside a text of several lines: their blanks are a part of it. */
function fixedLines(text) {
  const lines = new Set()
  const visit = (words) => {
    for (const { t, s, e, quote, parts } of words) {
      if (t !== STRING) continue
      if (quote.length === 3) for (let at = text.indexOf('\n', s); at >= 0 && at < e; at = text.indexOf('\n', at + 1)) lines.add(text.slice(0, at + 1).split('\n').length - 1)
      for (const { words: inner } of parts) if (inner) visit(inner)
    }
  }
  if (/'''|"""/.test(text)) visit(lex(text, []).words)
  return lines
}

/** A piece of code that had such an indentation, with its first line at the margin. */
export function outdented(text, indent) {
  if (!text.includes('\n')) return text
  const fixed = fixedLines(text)
  return text.split('\n').map((line, i) => (i && !fixed.has(i) && line.startsWith(indent) ? line.slice(indent.length) : line)).join('\n')
}
/** Takes off what stands around a piece of code. Its lines go to the left as far as that has brought them to the right. */
export function bared(s, { code }, outer, inner) {
  s.remove(outer.start, inner.start)
  s.remove(inner.end, outer.end)
  const extra = indentAt(code, inner.start).length - indentAt(code, outer.start).length
  const text = code.slice(inner.start, inner.end)
  if (extra <= 0 || !text.includes('\n')) return
  const fixed = fixedLines(text)
  let at = inner.start
  for (const [i, line] of text.split('\n').entries()) {
    const has = i && !fixed.has(i) ? Math.min(extra, /^[ \t]*/.exec(line)[0].length) : 0
    if (has) s.remove(at, at + has)
    at += line.length + 1
  }
}
/** Source of a node with its own first line at the margin. */
export const cut = ({ code }, node, start = node.start) => outdented(code.slice(start, node.end), indentAt(code, start))

export function indented(text, indent) {
  if (!text.includes('\n')) return text
  const fixed = fixedLines(text)
  return text.split('\n').map((line, i) => (i && line.trim() && !fixed.has(i) ? indent + line : line)).join('\n')
}

/** The note at the end of the line that an item ends on. */
export const noteOf = ({ code }, row, item) => noteAfter(code, commaAfter(code, item, row.end - 1) ?? item.end)
/** Whether each of them has lines of its own. */
export const isTall = ({ code }, { open, items }) => items.length > 0 && /\n/.test(code.slice(open + 1, items[0].start))

/** Takes items out, each with its line when it has one of its own. */
export function remove(s, mod, row, ...gone) {
  const { code } = mod
  const { items, open } = row
  const close = row.end - 1
  const endOf = (item) => commaAfter(code, item, close) ?? item.end
  if (gone.length === items.length && !code.slice(open + 1, startOf(mod, items[0])).trim() && !code.slice(endOf(items.at(-1)), close).trim()) return void s.remove(open + 1, close)
  items.forEach((item, i) => {
    if (!gone.includes(item)) return
    const start = startOf(mod, item)
    const last = endOf(item) + noteAfter(code, endOf(item)).length
    if (isApart(code, start) && !code.slice(last, lineEnd(code, last)).trim() && lineEnd(code, last) < close) {
      // The last of them had no comma after it, and then the one before needs none either: but it does no harm.
      return void s.remove(lineStart(code, start), lineEnd(code, last) + 1)
    }
    if (items.slice(i + 1).some((next) => !gone.includes(next))) return void s.remove(start, startOf(mod, items[i + 1]))
    s.remove(i ? items[i - 1].end : start, item.end)
  })
}

/** Puts something before the item number `at`, or after all of them. `note` is what stands at the end of its line. */
export function insert(s, mod, row, at, text, note = '') {
  const { code } = mod
  const { open, items } = row
  const close = row.end - 1
  const isLong = text.includes('\n') || note.includes('//')
  if (!items.length) {
    const indent = indentAt(code, open)
    const rest = code.slice(open + 1, close)
    if (rest.trim()) return void s.appendLeft(close, `${/\n[ \t]*$/.test(rest) ? step(code) : `\n${indent}${step(code)}`}${indented(text, indent + step(code))},${note}\n${indent}`)
    if (rest) s.remove(open + 1, close)
    return void s.appendRight(close, isLong ? `\n${indent}${step(code)}${indented(text, indent + step(code))},${note}\n${indent}` : text)
  }
  const [first] = items
  const last = items.at(-1)
  if (/\n/.test(code.slice(open + 1, first.start)) || isLong) {
    // Where each of them has a line of its own, a new one gets one too.
    const isTall = /\n/.test(code.slice(open + 1, first.start))
    const indent = isTall ? indentAt(code, first.start) : indentAt(code, open) + step(code)
    const piece = `${indented(text, indent)},${note}`
    if (at < items.length) {
      const start = startOf(mod, items[at])
      if (isApart(code, start)) return void s.appendLeft(lineStart(code, start), `${indent}${piece}\n`)
      return void s.appendLeft(start, `${piece}\n${indent}`)
    }
    const comma = commaAfter(code, last, close)
    if (comma === null) s.appendLeft(last.end, ',')
    const end = comma ?? last.end
    const after = end + noteAfter(code, end).length
    return void s.appendRight(after, `\n${indent}${piece}${code.slice(after, close).includes('\n') ? '' : `\n${indentAt(code, open)}`}`)
  }
  if (at < items.length) return void s.appendLeft(items[at].start, `${text},${note} `)
  const comma = commaAfter(code, last, close)
  s.appendLeft(comma ?? last.end, comma === null ? `, ${text}${note}` : ` ${text},${note}`)
}
