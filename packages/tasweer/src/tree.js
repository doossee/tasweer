// What the outline of a file is made of, whatever language it is in: units, which are changed one by one, and the rows that they stand in.
import { createHash } from 'node:crypto'

/**
 * A thing that is changed on its own. `own` is what it says itself, without what stands in its rows, and `sum` is all of
 * it: two units with the same sum differ in nothing but blanks. `key` tells a unit from its neighbours, where something does.
 * `lead` is what stands before it, blanks and notes, and `after` is a note at the end of its line. `isIcon` is there for a tag that comes from a set of icons,
 * and `isRaw` for one whose words are told line by line, such as `<style>`, and for these words.
 * What the last line lists is told by the reader of Dart: see `Told` in dart/outline.js.
 * @typedef {{ kind: string, key: string | null, own: string, sum: string, size: number, start: number, end: number, node: object, tag?: string, isIcon?: boolean, isRaw?: boolean,
 *   lead: string, after: string, notes: string, gap: boolean, rows: Row[], row: Row | null } & import('./dart/outline.js').Told} Unit
 * `of` is what is told by the units of a row, where only the same thing takes them, and in a row that is `isLoose` they say the same in any order.
 * `isEnded` is there when each of them says itself where it ends, and `isNeeded` when the row cannot be empty.
 * @typedef {{ kind: string, start: number, end: number, units: Unit[], tail: string, comma: boolean, sum: string, holder: Unit, of?: string, isLoose?: boolean, isEnded?: boolean, isNeeded?: boolean }} Row
 */

/** Rows with a comma between their units. */
export const hasCommas = ({ kind }) => ['properties', 'items', 'names', 'choices'].includes(kind)
/** Rows where every unit has a name of its own, and the order says nothing. */
export const isNamed = ({ kind }) => ['properties', 'names', 'attributes', 'members'].includes(kind)

const digest = (text) => createHash('sha1').update(text).digest('base64url').slice(0, 16)

/** `{" "}`: a space that a line break would have taken away. */
const SPACE = /\{\s*(["'`])\s+\1\s*\}/
/** The notes of what stands between two units. */
export const notesOf = (blank) => blank.replace(new RegExp(SPACE, 'g'), '').replace(/\s+/g, ' ').trim()
/** A note at the end of the line it is about. */
const NOTE = /^[^\S\n]*(?:\/\/[^\n]*|\/\*(?:(?!\*\/)[^\n])*\*\/)(?=[^\S\n]*\r?\n)/
/** The first comma that is not a part of a note. */
const commaIn = (text) => [...text.matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|,/g)].find((m) => m[0] === ',')?.index ?? -1

/** A unit that nothing is known of yet but its place. */
export const unitAt = (node, kind, key) => ({ kind, key, node, own: '', sum: '', size: 1, start: node.start, end: node.end, lead: '', after: '', notes: '', gap: false, rows: [], row: null })

/**
 * Seats units one after another between two places of the code. The mark that comes back says that there is a row here.
 * @param {Unit} holder
 * @param {Partial<Row>} [more]
 */
export function seated(code, holder, kind, units, start, end, more) {
  const row = { kind, start, end, units, tail: '', comma: false, sum: '', holder, ...more }
  let at = start
  /** What is between two units: a note about the former and the rest, which goes to the latter. */
  const between = (last, to) => {
    let blank = code.slice(at, to)
    const comma = last && hasCommas(row) ? commaIn(blank) : -1
    if (comma >= 0) blank = blank.slice(0, comma) + blank.slice(comma + 1)
    const [note] = (last && !['children', 'attributes', 'slot'].includes(kind) && blank.match(NOTE)) || ['']
    if (note) last.after = note
    return { blank: blank.slice(note.length), comma: comma >= 0 }
  }
  units.forEach((unit, i) => {
    unit.lead = between(units[i - 1], unit.start).blank
    unit.notes = notesOf(unit.lead)
    unit.gap = kind === 'children' && (SPACE.test(unit.lead) || /^[^\S\n]+$/.test(unit.lead))
    unit.row = row
    at = unit.end
  })
  const { blank, comma } = between(units.at(-1), end)
  Object.assign(row, { tail: blank, comma })
  // A name that is there twice tells nothing.
  const keys = units.map((u) => u.key)
  for (const unit of units) if (unit.key !== null && keys.indexOf(unit.key) !== keys.lastIndexOf(unit.key)) unit.key = null
  holder.rows.push(row)
  return `▢${kind}`
}

/** Notes inside of a unit that no blank between two others holds. */
export function noted(root, comments) {
  for (const { start, end, value } of comments) {
    let unit = root
    for (;;) {
      const row = unit.rows.find((r) => r.start <= start && end <= r.end)
      if (!row) {
        unit.own += `/*${value.replace(/\s+/g, ' ').trim()}*/`
        break
      }
      const inner = row.units.find((u) => u.start <= start && end <= u.end)
      if (!inner) break
      unit = inner
    }
  }
}

/** The lines that such words are made of, whatever their margins are. */
export const linesIn = (unit) => (unit.isRaw && unit.kind === 'text' ? unit.own.split('\n').flatMap((line) => line.trim() || []) : null)

export function summed(unit) {
  unit.size = linesIn(unit)?.length || 1
  for (const row of unit.rows) {
    if (row.kind !== 'classes') row.units.forEach(summed)
    const said = row.units.filter((u) => !u.isAside).map((u) => `${u.notes}${u.gap ? '␣' : ''}|${u.sum}|${notesOf(u.after)}`)
    row.sum = digest(`${(row.isLoose ? said.sort() : said).join('\n')}|${notesOf(row.tail)}`)
    unit.size += row.units.reduce((n, u) => n + u.size, 0)
  }
  unit.sum = digest(`${unit.kind}\n${unit.own}\n${unit.rows.map((r) => r.kind + r.sum).join('\n')}`)
}
