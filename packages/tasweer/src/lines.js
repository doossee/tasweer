// Joins two versions of a text line by line, the way git does.
import { diffArrays } from 'diff'

const linesOf = (text) => text.match(/[^\n]*\n|[^\n]+$/g) ?? []

/** Runs of lines that differ: from where to where in the one and in the other. */
function changes(a, b) {
  const found = []
  let [i, j] = [0, 0]
  let last = null
  for (const { added, removed, count } of diffArrays(a, b)) {
    if (!added && !removed) {
      i += count
      j += count
      last = null
      continue
    }
    if (!last) found.push((last = { from: i, to: i, at: j, end: j }))
    if (removed) last.to = i += count
    else last.end = j += count
  }
  return found
}

/**
 * @param {(part: { base: string, mine: string, theirs: string, line: number }) => 'mine' | 'theirs' | 'both'} [ask]
 *   says what to do with lines that both have changed, `line` is where they are in the person's text. Without it such a text is not joined, and neither is one with changes right next to each other: together they may make no sense
 * @returns {string | null}
 */
export function joinLines(mine, base, theirs, ask) {
  const [a, b, c] = [mine, base, theirs].map(linesOf)
  const sides = [a, c].map((side) => changes(b, side))
  const all = sides.flatMap((list, side) => list.map((change) => ({ ...change, side }))).sort((x, y) => x.from - y.from || x.to - y.to)
  const groups = []
  for (const change of all) {
    const group = groups.at(-1)
    const isSameSpot = group && change.from === change.to && change.from === group.to && group.from === group.to
    if (group && (change.from < group.to || isSameSpot || (!ask && change.from <= group.to))) {
      group.to = Math.max(group.to, change.to)
      group.changes.push(change)
    } else groups.push({ from: change.from, to: change.to, changes: [change] })
  }
  let out = ''
  let at = 0
  /** How far each side has run ahead of the base. */
  const ahead = [0, 0]
  for (const { from, to, changes: list } of groups) {
    out += b.slice(at, from).join('')
    const parts = [a, c].map((side, i) => {
      const own = list.filter((x) => x.side === i)
      const start = from + ahead[i]
      ahead[i] += own.reduce((n, x) => n + (x.end - x.at) - (x.to - x.from), 0)
      return { text: side.slice(start, to + ahead[i]).join(''), isTouched: own.length > 0, start }
    })
    const [one, other] = parts
    if (!other.isTouched || one.text === other.text) out += one.text
    else if (!one.isTouched) out += other.text
    else {
      if (!ask) return null
      const side = ask({ base: b.slice(from, to).join(''), mine: one.text, theirs: other.text, line: one.start + 1 })
      out += side === 'mine' ? one.text : side === 'both' ? other.text.replace(/([^\n])$/, '$1\n') + one.text : other.text
    }
    at = to
  }
  return out + b.slice(at).join('')
}
