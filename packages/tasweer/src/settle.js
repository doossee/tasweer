// Joins what two sides have made of one file. What only one of them has touched goes in by itself. Where both have
// changed the same thing in different ways, there is a dispute, and it is for the person to say what stays.
import { createHash } from 'node:crypto'
import MagicString from 'magic-string'
import { looksOf, mendDart } from './dart/merge.js'
import { isDart } from './dart/module.js'
import { addImports, dropImports } from './imports.js'
import { indentAt, sameEnds } from './layout.js'
import { joinLines } from './lines.js'
import { freeNames, namesOf, topNames } from './names.js'
import { holdersOf, isData, outline, unitsOf } from './outline.js'
import { pairs, rowsBetween } from './pairs.js'
import { parseSource } from './parse.js'
import { isText, sentencesOf } from './prose.js'
import { recent } from './recent.js'
import { hasCommas, isNamed, notesOf } from './tree.js'

/**
 * `mine`, `theirs` and `base` are units of the three versions, or runs of them for what both have added or put in order. Nothing stands for what one of them does not have.
 * What both have added has a `base` where it has come in the place of something.
 * @typedef {{
 *   key: string, kind: 'text' | 'value' | 'class' | 'tag' | 'code' | 'order' | 'gone' | 'added' | 'lines' | 'file', side: 'mine' | 'theirs' | 'both' | null,
 *   by?: 'mine' | 'theirs', base: object | null, mine: object | null, theirs: object | null, changes?: Record<'base' | 'mine' | 'theirs', Record<string, string | null>>,
 * }} Dispute
 */

/** New things of both sides next to each other do no harm: they stay, unless the person says something else. */
export const isHarmless = ({ kind, base }) => kind === 'added' && !base

/** Properties of one box: whoever has set all of its sides has an opinion about each of them. */
const FAMILIES = [...['p', 'm'].map((box) => ['', 'x', 'y', 't', 'r', 'b', 'l'].map((side) => box + side)), ['gap', 'gapX', 'gapY'], ['size', 'w', 'h'], ['borderWidth', 'borderT', 'borderR', 'borderB', 'borderL']]
const familyOf = (key) => {
  const cut = key.lastIndexOf('/')
  const family = cut < 0 ? null : FAMILIES.find((names) => names.includes(key.slice(cut + 1)))
  return family ? family.map((name) => key.slice(0, cut + 1) + name) : [key]
}

/** The same lines at another margin. Those of a text that is written over several lines stay. */
const shift = (text, from, to) => (from === to || !text.includes('\n') || /`[^`]*\n[^`]*`|'''|"""/.test(text) ? text : text.split('\n').map((line, i) => (i && line.startsWith(from) ? to + line.slice(from.length) : line)).join('\n'))

/** A place in the code where something has to be one thing, and is none or two. */
const TANGLE = Symbol('tangle')
/** Something would be lost with the version that is not taken: the question has to be about more. */
const WIDER = Symbol('wider')
/** There would be a question where nobody has to be asked. */
const LOUD = Symbol('loud')

/** Units of a row that stand in another order than before: as few of them as possible, and the smaller ones. */
function strayIn(row, other, from) {
  const at = new Map(row.units.map((u, i) => [u, i]))
  const line = other.units.flatMap((u) => (at.has(from.get(u)) ? [{ b: from.get(u), at: at.get(from.get(u)), weight: u.size }] : []))
  if (line.every((u, i) => !i || line[i - 1].at < u.at)) return []
  const best = []
  line.forEach((u, i) => {
    const before = best.filter((_, j) => line[j].at < u.at).sort((p, q) => q.weight - p.weight)[0]
    best[i] = { u, before, weight: u.weight + (before?.weight ?? 0) }
  })
  const stay = new Set()
  for (let step = best.toSorted((p, q) => q.weight - p.weight)[0]; step; step = step.before) stay.add(step.u.b)
  return line.filter(({ b }) => !stay.has(b)).map(({ b }) => b)
}

/**
 * The order of a row that both sides have changed. Where two things stand the other way round than before, somebody has moved one past the other, and so they stay.
 * Null when all of that together makes no row.
 */
function inOrder(row, first, second) {
  const [was, mine, theirs] = [row.units, first, second].map((line) => new Map(line.map((b, i) => [b, i])))
  const isAfter = (x, y) => {
    const [a, b] = [mine, theirs].map((at) => at.get(x) > at.get(y))
    return a === b ? a : was.has(x) && was.has(y) ? was.get(x) < was.get(y) : null
  }
  const line = []
  for (const x of first) {
    const after = first.map((y) => x !== y && isAfter(x, y))
    if (after.includes(null)) return null
    line[after.filter(Boolean).length] = x
  }
  return line.length === first.length && !line.includes(undefined) ? line : null
}

/**
 * One try to join three versions. `keep` are units of the base that stay although one of the sides has dropped them,
 * `whole` are those that can only be taken as one side has left them, and `bound` are units of the person's own that go together with what they stand in.
 */
function weave({ file, texts, trees, M, T, keep, whole, bound, pick, looks }) {
  const [B] = trees
  const MINE = { code: texts.mine, ...M }
  const THEIRS = { code: texts.theirs, ...T }
  const codeOf = (u, side) => side.code.slice(u.start, u.end)
  const indentOf = (u, side) => indentAt(side.code, u.start)
  const [inMine, inTheirs] = [M, T].map(({ to }) => new Map([...unitsOf(B)].flatMap((b) => (to.has(b) ? rowsBetween(b, to.get(b), to) : []))))
  const [ofMine, ofTheirs] = [inMine, inTheirs].map((rows) => new Map([...rows].map(([b, x]) => [x, b])))
  const isFlow = (row) => !isNamed(row) && row.kind !== 'classes'

  // What stands elsewhere than it did.
  const [movedMine, movedTheirs] = [[M, inMine], [T, inTheirs]].map(([{ to, from }, rows]) => {
    const moved = new Set([...unitsOf(B)].filter((b) => b.row && to.has(b) && rows.get(b.row) !== to.get(b).row))
    for (const [row, other] of rows) if (isFlow(row)) for (const b of strayIn(row, other, from)) moved.add(b)
    return moved
  })
  const disputes = []
  const asked = new Map()
  let isQuiet = false
  const ask = (kind, { base = null, mine = null, theirs = null, ...more }) => {
    if (isQuiet) throw LOUD
    // A look is that of a whole widget in Dart, and a question about it stays the same whatever becomes of the rest of it.
    const said = more.changes && theirs?.kind === 'element' ? JSON.stringify(more.changes.theirs) : [theirs ?? base].flat().map((u) => u?.sum).join()
    const about = `${kind}|${more.by ?? ''}|${Object.keys(more.changes?.mine ?? {})}|${said}`
    const n = asked.get(about) ?? 0
    asked.set(about, n + 1)
    const key = createHash('sha1').update(`${about}|${n}`).digest('base64url').slice(0, 12)
    const side = pick(key, kind) ?? null
    disputes.push({ key, kind, side, base, mine, theirs, ...more })
    return side ?? (isHarmless({ kind, base }) ? 'both' : 'theirs')
  }

  const askLines = askingLines(pick, disputes)
  /** Styles and the like in a component go together the way they do in a file of their own. */
  const lined = (b, m, t) => {
    const [was = '', own, now] = [b, m, t].map((u) => u?.own)
    if (own === now || own === was) return now
    if (now === was) return own
    const from = texts.mine.slice(0, m.start).split('\n').length - 1
    return joinLines(own, was, now, (part) => {
      if (isQuiet) throw LOUD
      return askLines({ ...part, line: part.line + from })
    })
  }

  const isIn = (u, holder) => Boolean(u && holder) && [...holdersOf(u)].includes(holder)
  /** The closest block that holds all of these in every version, and `m` and `t` in those of the two sides. */
  const holding = (units, m = null, t = null) => [...holdersOf(units[0])].find((h) => [[M, m], [T, t]].every(([{ to }, x]) => to.has(h) && (!x || isIn(x, to.get(h))) && units.every((b) => isIn(b, h) && (!to.has(b) || isIn(to.get(b), to.get(h)))))) ?? B
  /** Both have rebuilt a block so that no part of the one fits into the other. */
  const tangle = (b) => whole.add(holding([b]))
  /** Each side has put them elsewhere. */
  const torn = new Set()
  for (const b of movedMine) {
    const home = ofMine.get(M.to.get(b).row)
    if (movedTheirs.has(b) && (!home || home !== ofTheirs.get(T.to.get(b).row))) {
      torn.add(b)
      tangle(b)
    }
  }

  /** Units of the others in the order that the person has given to them, by their row. */
  const orders = new Map()
  for (const [row, own] of inMine) {
    const now = inTheirs.get(row)
    if (!now || !isFlow(row)) continue
    const [first, second] = [[own, M], [now, T]].map(([line, { from }]) => line.units.map((u) => from.get(u)).filter((b) => b && b.kind !== 'import' && M.to.get(b)?.row === own && T.to.get(b)?.row === now))
    if (!first.some((b) => movedMine.has(b)) || first.every((b, i) => b === second[i])) {
      first.forEach((b) => movedMine.delete(b))
      continue
    }
    const both = first.filter((b) => movedMine.has(b) && movedTheirs.has(b))
    /** Each of them after the one that it stands by. */
    const seats = (line) => line.flatMap((b, i) => (both.includes(b) ? [line.slice(0, i).findLast((o) => !both.includes(o)), b] : []))
    let line = inOrder(row, first, second)
    const isLost = !line || line.every((b, i) => b === second[i]) || seats(first).some((b, i) => b !== seats(second)[i])
    // The order of lines of code says nothing to a person.
    if (isLost && ['children', 'items'].includes(row.kind)) line = ask('order', { base: row.units, mine: own.units, theirs: now.units, within: row }) === 'mine' ? first : second
    first.forEach((b) => movedMine.delete(b))
    if (line) orders.set(now, line.map((b) => T.to.get(b)))
  }
  /** The units of a row the way they go now. What the others have put there stays behind the one it stands after. */
  const lineOf = (row) => {
    const order = orders.get(row)
    if (!order) return row.units
    const behind = new Map([[null, []]])
    let last = null
    for (const t of row.units) order.includes(t) ? behind.set((last = t), [t]) : behind.get(last).push(t)
    return [null, ...order].flatMap((t) => behind.get(t))
  }

  /** Units of the person's own that stand among those of the others, by the row they have come to. */
  const guests = new Map()
  const housed = new Set()
  /** Units that cannot be taken as they are: something in them has come from elsewhere, or has gone. */
  const stirred = new Set()
  const stir = (unit) => {
    for (let u = unit; u && !stirred.has(u); u = u.row?.holder) stirred.add(u)
  }
  /** Something has been noted down about it. */
  const hasNews = (b, x) => (x.notes !== b.notes && x.notes !== '') || (notesOf(x.after) !== notesOf(b.after) && x.after !== '')
  /** Whether something that one side has done to a unit would be lost together with it. */
  const isTouched = (b, x, { from }, other, rows) => {
    if (hasNews(b, x)) return true
    if (x.sum === b.sum) return false
    if (x.own !== b.own) return true
    return b.rows.some((row) => {
      const now = rows.get(row)
      if (!now || row.kind === 'classes') return row.sum !== now?.sum
      return notesOf(row.tail) !== notesOf(now.tail) || (isFlow(row) && strayIn(row, now, from).length > 0) || now.units.some((u) => {
        const c = from.get(u)
        if (housed.has(u)) return false
        return !c || c.row !== row || (other.to.has(c) ? hasNews(c, u) : isTouched(c, u, { from }, other, rows))
      })
    })
  }
  /** It went together with what it was in, so whatever is said about that is said about it. */
  const wentWith = (b, x, { to }, other) => !to.has(b.row.holder) && isIn(x, other.to.get(b.row.holder))
  const survives = (b, { to }) => [...unitsOf(b)].some((c) => c !== b && to.has(c))
  const alive = (m) => {
    const b = M.from.get(m)
    let t = (b && !movedMine.has(b) && T.to.get(b)) || null
    // An expression has room for one block only: the others stand next to all of it.
    while (t?.row?.kind === 'slot' || (t?.isContent && t.row.kind !== m.row.kind)) t = t.row.holder
    return t?.row?.kind === m.row.kind ? t : null
  }
  /** Whether a block has come around another one, or out of it, without going anywhere: it has a neighbour that the other one had. */
  const isInPlace = (row, i, b) => [-1, 1].some((step) => {
    const [own, was] = [row.units[i + step], b.row.units[b.row.units.indexOf(b) + step]]
    return own ? Boolean(was) && M.from.get(own) === was : !was
  })
  /** Next to the neighbours it has, wherever those are now. `last` is the place of the one that stands before it. */
  const placeFor = (row, i, goal, last) => {
    const before = row.units.slice(0, i).reverse().map(alive).find(Boolean)
    const after = row.units.slice(i + 1).map(alive).find(Boolean)
    const near = [before && { row: before.row, after: before }, after && { row: after.row, before: after }].filter(Boolean)
    const here = near.find((place) => place.row === goal)
    // What has come around a block stands where that block is, and what has been taken out of one stands where that one was.
    const own = M.from.get(row.units[i])
    const core = goal && [...[...unitsOf(row.units[i])].map((u) => M.from.get(u)), ...(own ? holdersOf(own) : [])].map((b) => T.to.get(b)).find((t) => t?.row === goal)
    if (here && !(core && isInPlace(row, i, T.from.get(core)))) return here
    return (core ? { row: goal, before: core } : near[0]) ?? (goal ? (last?.row === goal ? last : { row: goal }) : null)
  }
  for (const [row, own] of [...inMine].reverse()) {
    if (!isFlow(row)) continue
    let place = null
    own.units.forEach((m, i) => {
      if (m.kind === 'import' || bound.has(m)) return
      const b = M.from.get(m) ?? null
      const isHere = b && !movedMine.has(b)
      if (isHere && T.to.has(b)) return
      const isGone = Boolean(b) && !T.to.has(b) && !keep.has(b)
      if (isHere && isGone && !isTouched(b, m, M, T, inMine)) return
      if (isGone && survives(b, T)) return tangle(b)
      place = placeFor(own, i, inTheirs.get(row), place)
      if (!place) return
      const { row: home, after = null, before = null } = place
      const last = home.units.findLast((t) => t.kind === 'import')
      guests.set(home, [...(guests.get(home) ?? []), { m, b, isGone, after: after?.kind === 'import' ? last : after, before }])
      housed.add(m)
      stir(home.holder)
    })
  }
  for (const [b, t] of T.to) {
    if (!b.row) continue
    const m = M.to.get(b)
    if (movedMine.has(b) || (!m && !wentWith(b, t, M, T))) stir(t.row.holder)
    if (movedTheirs.has(b) && m?.sum !== b.sum) stir(t.row.holder)
    if (!m && !keep.has(b) && isFlow(b.row) && (movedTheirs.has(b) || isTouched(b, t, T, M, inTheirs)) && survives(b, M)) tangle(b)
  }
  for (const b of movedMine) {
    if (T.to.get(b)?.sum !== b.sum) stir(M.to.get(b).row.holder)
  }

  /** What a version of a block has got from elsewhere, and what of the block is in another place now. */
  const cameInto = (b, x, { from }) => [...unitsOf(x)].map((u) => from.get(u)).filter((c) => c && c !== b && !isIn(c, b))
  const wentFrom = (b, x, { to }) => (b ? [...unitsOf(b)].filter((c) => c !== b && to.has(c) && !isIn(to.get(c), x)) : [])
  /** One of the versions is to be taken as it is. What the other one has moved over its border would be gone with it, or there twice: then the question is about all of that. */
  const enclose = (b, m, t) => {
    if (isQuiet) throw LOUD
    // What the person has put into it has got a place outside of it, because the others have none for it here.
    const outside = m && t ? [...guests].flatMap(([home, came]) => (home.holder === t || isIn(home.holder, t) ? [] : came.filter((g) => (!g.b || g.isGone) && isIn(g.m, m)))) : []
    if (outside.length) {
      for (const g of outside) bound.add(g.m)
      throw WIDER
    }
    const strangers = [[M, m], [T, t]].flatMap(([side, x]) => [...(x ? cameInto(b, x, side) : []), ...(!x || (m && t) ? wentFrom(b, x, side) : [])])
    if (!strangers.length) return
    const more = holding([...(b ? [b] : []), ...strangers], m, t)
    whole.add(whole.has(more) ? B : more)
    throw WIDER
  }
  /** The code of a unit with other contents in its rows. */
  const compose = (u, side, rows, open) => {
    const { code } = side
    const head = open ?? code.slice(u.start, u.rows[0]?.start ?? u.end)
    if (u.kind === 'element' && u.rows.length > 1) {
      const [attributes, children] = u.rows
      // A template of Angular among the settings of its class stands between two quotes, and a block of a template ends in a way of its own: `{/if}`, `}`.
      const [, quote, tag] = head.match(/^(?:(["'`])|<([^\s<>/]*))/) ?? []
      const end = quote ?? (tag === undefined ? code.slice(children.end, u.end) : `</${tag}>`)
      // `<Icon />` gets something to hold.
      if (children.start === u.end) return rows[1].trim() ? `${head}${rows[0].trimEnd()}>${rows[1]}${end}` : head + rows[0] + code.slice(attributes.end, u.end)
      return `${head}${rows[0]}${code.slice(attributes.end, children.start)}${rows[1]}${end}`
    }
    let at = u.rows[0]?.end ?? u.end
    return u.rows.reduce((out, row, i) => {
      const next = out + (i ? code.slice(at, row.start) : '') + rows[i]
      at = row.end
      return next
    }, head) + code.slice(at, u.end)
  }
  const rawOf = (row, side) => side.code.slice(row.start, row.end)
  /** Something that only one side has. */
  const fresh = (u, side) => {
    if (!stirred.has(u)) return codeOf(u, side)
    return compose(u, side, u.rows.map((row) => (row.kind === 'classes' ? rawOf(row, side) : side === THEIRS && isFlow(row) ? flowRow(row) : ownRow(row, side))))
  }

  const isNoteAtEnd = (text) => /\/\/[^\n]*$/.test(text)
  /** Whether something in a file without a tag around all of it is a part of what is shown: a block, words, a value. */
  const isShown = ({ kind, node }) => kind === 'element' || /^JSX/.test(node.expression?.type)
  /** Puts a row together. `at` is the margin of its units. */
  const lay = (row, items, tail, comma, at) => {
    let out = ''
    const isTall = items.some(({ lead }) => lead.includes('\n'))
    items.forEach(({ lead, text, after, unit }, i) => {
      // An empty line above it belonged to what stood there before.
      let blank = i || lead === row.units[0]?.lead ? lead : lead.replace(/^[^\S\n]*\n(?:[^\S\n]*\r?\n)+/, '\n')
      // The first of a list in one line begins it the way that the one before did: `[Card]`, `{ size: 1 }`.
      if (!i && hasCommas(row) && [lead, row.units[0]?.lead ?? '\n'].every((text) => /^[^\S\n]*$/.test(text))) blank = row.units[0].lead
      const former = i ? items[i - 1].unit : null
      const inMarkup = row.kind === 'children' || row.kind === 'slot' || (row.kind === 'lines' && i && isShown(unit) && isShown(former))
      // What was the first of a row, and has come to stand after another block, had no line before it to take along.
      const isLate = (isTall || row.kind === 'lines') && [unit, former].every((u) => u?.kind === 'element') && unit.row.units[0] === unit
      if (i && !blank) blank = row.kind === 'attributes' ? ' ' : hasCommas(row) ? ' ' : inMarkup && !isLate ? '' : `\n${at}`
      if (isNoteAtEnd(out) && !/^[^\S\n]*\r?\n/.test(blank)) blank = `\n${at}${blank.trimStart()}`
      // `{ a: string; b: number }` and `{ open(); close() }` stand in one line.
      const ends = { members: /[;,}]$/, lines: /;$/ }[row.kind]
      if (ends && !row.isEnded && i && !inMarkup && !blank.includes('\n') && !ends.test(items[i - 1].text)) out += ';'
      out += blank + text + (hasCommas(row) && (i < items.length - 1 || comma) ? ',' : '') + after
    })
    return out + (isNoteAtEnd(out) && !/^[^\S\n]*\r?\n/.test(tail) ? `\n${tail}` : tail)
  }
  /** The margin of the units of a row, or of those that would come to it. */
  const marginOf = (row, side, near = null) => {
    if (row.kind === 'slot') return indentAt(side.code, row.start)
    const own = row.units.find((u) => u.lead.includes('\n'))
    if (own) return indentOf(own, side)
    if (row.holder.kind === 'file') return ''
    const base = indentOf(row.holder, side)
    const like = near?.row.units.find((u) => u.lead.includes('\n'))
    return like ? base + (indentOf(like, near.side).slice(indentOf(near.row.holder, near.side).length) || '  ') : base
  }

  /** What stands before a unit: blanks and notes. The notes of both stay. */
  const leadOf = (b, m, t) => {
    if (!m || !b || (m.notes === b.notes && m.gap === b.gap) || (m.notes === t.notes && m.gap === t.gap)) return t.lead
    const own = shift(m.lead, indentOf(m, MINE), indentOf(t, THEIRS))
    return (t.notes === b.notes && t.gap === b.gap) || !m.notes ? own : t.lead.trimEnd() + (own.startsWith('\n') ? own : `\n${indentOf(t, THEIRS)}${own.trimStart()}`)
  }
  const noteOf = (b, m, t) => (m && b && m.after !== b.after && t.after === b.after ? m.after : t.after)
  const plain = (text) => text.replace(/\s+/g, ' ').trim()
  const tailOf = (row, own, theirs, items) => {
    if (!own) return theirs.tail
    const mine = () => shift(own.tail, indentOf(own.holder, MINE), indentOf(theirs.holder, THEIRS))
    if (row && plain(own.tail) !== plain(row.tail) && plain(theirs.tail) === plain(row.tail)) return mine()
    return !theirs.tail.includes('\n') && !theirs.tail.trim() && items.at(-1)?.lead.includes('\n') ? mine() : theirs.tail
  }

  /** Expressions that had a block and have none any more. */
  const empty = new Set()
  /** There is one block in an expression, or `null` in its place. */
  const only = (row, items) => {
    if (row.kind !== 'slot' || items.length === 1) return
    if (items.length || row.isNeeded) throw TANGLE
    empty.add(row)
    return 'null'
  }
  /** `{isNew && null}` is not worth keeping. */
  const isEmpty = (u) => (u.isShell || (u.row?.kind === 'children' && u.kind === 'value')) && u.rows.some((row) => empty.has(row)) && u.rows.every((row) => row.kind !== 'slot' || empty.has(row))
  /** Neither is `child: null`, whoever has taken out what was there. */
  const isHollow = (...units) => units.some((u) => u?.isShell && isEmpty(u))

  /** A block together with the condition that has come around it. */
  const around = (u) => (u.row.kind === 'slot' && u.row.holder.kind === 'value' && u.row.holder.rows.length === 1 ? u.row.holder : u)
  /** One side has dropped a unit, and the other one has changed it. */
  const stays = (b, { mine, theirs }) => {
    enclose(b, mine, theirs)
    return mine ? ask('gone', { by: 'theirs', base: b, mine: around(mine) }) === 'mine' : ask('gone', { by: 'mine', base: b, theirs: around(theirs) }) === 'theirs'
  }

  /** A row of a unit that came with one side, where nothing of the others belongs. */
  const ownRow = (row, side) => {
    const items = row.units.flatMap((u) => {
      const b = side.from.get(u)
      const other = side === MINE && b ? T.to.get(b) : null
      const item = { lead: u.lead, after: u.after, unit: u }
      if (other) {
        const text = shift(join(b, u, other), indentOf(other, THEIRS), indentOf(u, side))
        return isHollow(u, other) ? [] : { ...item, text }
      }
      if (side === MINE && b && !keep.has(b) && !wentWith(b, u, T, M) && !stays(b, { mine: u })) return []
      const text = fresh(u, side)
      return isEmpty(u) ? [] : { ...item, text }
    })
    return only(row, items) ?? lay(row, items, row.tail, row.comma, marginOf(row, side))
  }

  /** Rows that have been put together, and not taken with a block as a whole. */
  const laid = new Set()
  /** Neighbours in an order that means something: blocks, lines of code, items of a list. */
  const flowRow = (row) => {
    const base = ofTheirs.get(row)
    laid.add(base)
    const own = base && inMine.get(base)
    const came = guests.get(row) ?? []
    const margin = marginOf(row, THEIRS, own && { row: own, side: MINE })
    let line = []
    const seat = (fits) => line.push(...came.filter(fits).map((g) => ({ ...g, by: 'mine', isNew: !g.b && !survives(g.m, { to: M.from }) })))
    seat((g) => !g.after && !g.before)
    for (const t of lineOf(row)) {
      seat((g) => g.before === t)
      const b = T.from.get(t) ?? null
      const m = b && M.to.get(b)
      if (!b || t.kind === 'import') line.push({ by: 'theirs', t, isNew: !b && !survives(t, { to: T.from }) })
      else if (m) movedMine.has(b) || line.push({ b, m, t })
      else if (keep.has(b) || wentWith(b, t, M, T)) line.push({ by: 'theirs', t })
      else if (movedTheirs.has(b) || isTouched(b, t, T, M, inTheirs) || !M.to.has(b.row.holder)) line.push({ by: 'theirs', b, t, isGone: true })
      seat((g) => g.after === t)
    }
    // Both have made the same thing.
    for (const g of line.filter((e) => e.by === 'mine' && e.isNew)) {
      const twin = row.kind === 'lines' && line.find((e) => e.by === 'theirs' && e.isNew && (e.t.sum === g.m.sum || (e.t.key !== null && e.t.key === g.m.key)))
      if (!twin) continue
      Object.assign(twin, { by: undefined, isNew: false, b: null, m: g.m })
      line = line.filter((e) => e !== g)
    }

    const items = []
    const itemOf = ({ by, b = null, m, t, isGone }) => {
      if (!by) {
        const text = join(b, m, t)
        return isHollow(m, t) ? null : { lead: leadOf(b, m, t), after: noteOf(b, m, t), text, unit: t }
      }
      if (by === 'theirs') {
        if (isGone && !stays(b, { theirs: t })) return null
        const text = fresh(t, THEIRS)
        return isEmpty(t) ? null : { lead: t.lead, after: t.after, text, unit: t }
      }
      if (isGone && !stays(b, { mine: m })) return null
      const [from, there] = [indentOf(m, MINE), T.to.get(b)]
      const at = m.isRaw ? from : margin
      const text = there ? shift(join(b, m, there), indentOf(there, THEIRS), at) : shift(fresh(m, MINE), from, at)
      return !there && isEmpty(m) ? null : { lead: shift(m.lead, from, at), after: m.after, text, unit: m }
    }
    const isThing = (u) => row.kind === 'children' || (row.kind === 'items' && (u.kind === 'element' || u.size > 1))
    /** What stood in a place of the row before both have put something else there. */
    const goneFrom = (line, start, end) => {
      const [before, after] = [line.slice(0, start).findLast((e) => e.b), line.slice(end).find((e) => e.b)].map((e) => e?.b)
      const gone = base?.units.slice(before ? base.units.indexOf(before) + 1 : 0, after ? base.units.indexOf(after) : undefined).filter((b) => b.kind !== 'import' && !M.to.has(b) && !T.to.has(b))
      return gone?.length ? gone : null
    }
    for (let i = 0; i < line.length; ) {
      let to = i
      while (line[to]?.isNew) to++
      const [mine, theirs] = ['mine', 'theirs'].map((side) => line.slice(i, to).filter((e) => e.by === side))
      let run = line.slice(i, Math.max(to, i + 1))
      if (mine.length && theirs.length) {
        // What is the same at both ends is there once.
        while (mine.length && mine[0]?.m.sum === theirs[0]?.t.sum) mine.shift(), theirs.shift()
        while (mine.length && mine.at(-1)?.m.sum === theirs.at(-1)?.t.sum) mine.pop(), theirs.pop()
        const added = { mine: mine.map((e) => e.m), theirs: theirs.map((e) => e.t) }
        const side = mine.length && theirs.length && [...added.mine, ...added.theirs].every(isThing) ? ask('added', { ...added, base: goneFrom(line, i, to) }) : 'both'
        run = run.filter((e) => (e.by === 'mine' ? mine.includes(e) && side !== 'theirs' : side !== 'mine' || !theirs.includes(e)))
      }
      for (const e of run) items.push(itemOf(e))
      i = Math.max(to, i + 1)
    }
    const kept = items.filter(Boolean)
    return only(row, kept) ?? lay(row, kept, tailOf(base, own, row, kept), row.comma || Boolean(own?.comma && !row.units.length), margin)
  }

  /**
   * Attributes, properties and the like: each has a name, and there is no more than one of it.
   * Of those that are in `skip` the others have the last word, and `takes` tells which of them can be there at all.
   */
  const namedRow = (base, own, row, { skip, takes } = {}) => {
    const line = row.units.flatMap((t) => {
      if (skip?.has(t.key)) return { t }
      const b = T.from.get(t) ?? null
      if (b) {
        const m = M.to.get(b)
        if (m) return { b, m, t }
        return keep.has(b) || wentWith(b, t, M, T) ? { t } : isTouched(b, t, T, M, inTheirs) ? { b, t, isGone: true } : []
      }
      const m = t.key !== null && own?.units.find((u) => !M.from.has(u) && u.key === t.key)
      return m ? { b, m, t } : { t }
    })
    own?.units.forEach((m, i) => {
      const b = M.from.get(m) ?? null
      if (skip?.has(m.key) || line.some((e) => e.m === m) || (b && T.to.has(b))) return
      const isGone = Boolean(b) && !keep.has(b)
      if (isGone && !isTouched(b, m, M, T, inMine)) return
      const before = own.units.slice(0, i).reverse().map((u) => line.findIndex((e) => e.m === u)).find((at) => at >= 0) ?? -1
      line.splice(before + 1, 0, { b, m, isGone })
    })
    if (takes && !line.every(({ m, t }) => takes((m ?? t).key))) throw TANGLE
    const margin = marginOf(row, THEIRS, own && { row: own, side: MINE })
    const items = line.flatMap(({ b = null, m, t, isGone }) => {
      if (isGone && !stays(b, m ? { mine: m } : { theirs: t })) return []
      const text = m && t ? join(b, m, t) : t ? fresh(t, THEIRS) : shift(fresh(m, MINE), indentOf(m, MINE), margin)
      if (isHollow(m, t)) return []
      if (m && t) return { lead: leadOf(b, m, t), after: noteOf(b, m, t), text, unit: t }
      if (t) return { lead: t.lead, after: t.after, text, unit: t }
      const lead = row.units.some((u) => u.lead.includes('\n')) || !row.units.length ? shift(m.lead, indentOf(m, MINE), margin) : m.lead.trim() ? m.lead : ' '
      return { lead, after: m.after, text, unit: m }
    })
    return lay(row, items, tailOf(base, own, row, items), row.comma || Boolean(own?.comma && !row.units.length), margin)
  }

  /**
   * What the person's side brings to the classes of the others, by what they are about: two may set the same margin, but not two margins.
   * @param {Map<string, string>[]} versions classes by their keys: those before both sides, those of the person and those of the others
   */
  const bringing = ([was, mine, now], about) => {
    const change = (list, key) => (list.get(key) === was.get(key) ? undefined : (list.get(key) ?? null))
    const brought = new Map()
    const done = new Set()
    for (const key of new Set([...was.keys(), ...mine.keys(), ...now.keys()])) {
      const [ours, others] = [change(mine, key), change(now, key)]
      if (done.has(key) || ours === undefined) continue
      if (others === undefined) {
        brought.set(key, ours)
        continue
      }
      if (ours === others) continue
      const family = familyOf(key).filter((k) => change(mine, k) !== undefined || change(now, k) !== undefined)
      family.forEach((k) => done.add(k))
      const told = (from) => Object.fromEntries(family.map((k) => [k, from.get(k) ?? null]))
      if (ask('class', { ...about, changes: { base: told(was), mine: told(mine), theirs: told(now) } }) === 'mine') for (const k of family) brought.set(k, mine.get(k) ?? null)
      else for (const k of family) if (change(now, k) === undefined && change(mine, k) !== undefined) done.add(k)
    }
    return brought
  }
  const classRow = (base, own, row) => {
    const raw = rawOf(row, THEIRS)
    if (!own || own.sum === (base ?? row).sum) return raw
    let list = row.units.map((u) => ({ key: u.key, cls: u.own }))
    const unit = (r) => r?.holder
    for (const [key, cls] of bringing([base, own, row].map((r) => new Map(r?.units.map((u) => [u.key, u.own]))), { base: unit(base), mine: unit(own), theirs: unit(row) })) {
      const at = list.findLastIndex((c) => c.key === key)
      if (cls === null) list = list.filter((c) => c.key !== key)
      else if (at >= 0) list[at] = { key, cls }
      else list.push({ key, cls })
    }
    const next = list.map((c) => c.cls).join(' ')
    return next === row.units.map((u) => u.own).join(' ') ? raw : raw.match(/^\s*/)[0] + next + (raw.trim() ? raw.match(/\s*$/)[0] : '')
  }

  const rowText = (base, own, row, how) => (row.kind === 'classes' ? classRow(base, own, row) : isFlow(row) ? flowRow(row) : namedRow(base, own, row, how))

  /** Whether lines of both sides together have something twice, or make no code. */
  const isDoubled = (b, m, t, text) => {
    const tree = outline(file, texts.theirs.slice(0, t.start) + text + texts.theirs.slice(t.end))
    if (!tree) return true
    const inside = [...unitsOf(tree)].filter((u) => u.start >= t.start && u.end <= t.start + text.length)
    return [...unitsOf(b)].some((c) => {
      if (!(torn.has(c) || ['element', 'item'].includes(c.kind)) || c === b || !M.to.has(c) || !T.to.has(c)) return false
      const sums = new Set([M, T].map(({ to }) => to.get(c).sum))
      const [now, ...own] = [inside, [...unitsOf(m)], [...unitsOf(t)]].map((units) => units.filter((u) => sums.has(u.sum)).length)
      return now > Math.max(...own)
    })
  }
  /** The same thing changed in two ways, and nothing smaller to choose from. */
  const clash = (b, m, t) => {
    // `max(a, b)`: by itself the second of them says nothing to a person.
    if (t.isNameless) throw TANGLE
    enclose(b, m, t)
    const lines = [b && codeOf(b, { code: texts.base }), codeOf(m, MINE), codeOf(t, THEIRS)]
    // Code in several lines may have been changed in different ones.
    const isText = [m, t].some((u) => u.kind === 'text' || u.isWords)
    const joined = b && !isText && t.kind !== 'attribute' && lines.every((text) => text.includes('\n')) ? joinLines(lines[1], lines[0], lines[2]) : null
    if (joined !== null && !isDoubled(b, m, t, joined)) return joined
    const kind = isText ? 'text' : ['attribute', 'property'].includes(t.kind) && !t.isContent ? 'value' : 'code'
    return ask(kind, { base: b, mine: m, theirs: t }) === 'mine' ? shift(lines[1], indentOf(m, MINE), indentOf(t, THEIRS)) : lines[2]
  }

  /** A widget of Flutter. What it holds is told to it like all the rest. */
  const widget = (b, m, t, isApart) => {
    if (isApart) return another(b, m, t)
    const side = !b || m.own === b.own || m.own === t.own ? THEIRS : MINE
    const open = side === MINE ? MINE.code.slice(m.start, m.rows[0].start) : THEIRS.code.slice(t.start, t.rows[0].start)
    const before = disputes.length
    try {
      const look = b && looks?.between(b, m, t)
      const brought = look && bringing([look.was, look.mine, look.now], { base: b, mine: m, theirs: t })
      const row = rowText(b?.rows[0], m.rows[0], t.rows[0], { skip: look?.skip, takes: m.own === t.own ? undefined : (side === MINE ? m : t).takes })
      return compose(t, THEIRS, [row], brought?.size ? looks.note(open, brought) : open)
    } catch (error) {
      if (error !== TANGLE) throw error
      disputes.length = before
      return clash(b, m, t)
    }
  }
  /** Both have made another widget of it. What these two are told has nothing in common, and only what they hold is that of both. */
  const another = (b, m, t) => {
    const heldBy = (u) => u.rows[0].units.filter((arg) => arg.isContent)
    const [was, own, now] = [b, m, t].map(heldBy)
    const isMine = () => ask('tag', { base: b, mine: m, theirs: t }) === 'mine'
    if (!was.length || ![own, now].every((held) => held.length === was.length && held.every(({ key }) => was.some((arg) => arg.key === key)))) {
      enclose(b, m, t)
      return isMine() ? shift(codeOf(m, MINE), indentOf(m, MINE), indentOf(t, THEIRS)) : codeOf(t, THEIRS)
    }
    const [unit, side] = isMine() ? [m, MINE] : [t, THEIRS]
    const holds = (arg) => {
      const [one, other, last] = [was, own, now].map((held) => held.find(({ key }) => key === arg.key))
      return shift(join(one, other, last), indentOf(last, THEIRS), indentOf(arg, side))
    }
    const [row] = unit.rows
    const text = lay(row, row.units.map((arg) => ({ lead: arg.lead, after: arg.after, text: arg.isContent ? holds(arg) : codeOf(arg, side) })), row.tail, row.comma, marginOf(row, side))
    return shift(compose(unit, side, [text]), indentOf(unit, side), indentOf(t, THEIRS))
  }

  /** One unit of the three versions. The base is not there for what both have added. */
  const join = (b, m, t) => {
    if (m.sum === t.sum && !stirred.has(m) && !stirred.has(t)) return codeOf(t, THEIRS)
    if (b && whole.has(b)) return clash(b, m, t)
    if ([b ?? t, m, t].every((u) => u.kind === 'text' && u.isRaw)) return lined(b, m, t)
    if (b && m.sum === b.sum && !stirred.has(t)) return codeOf(t, THEIRS)
    if (b && t.sum === b.sum && !stirred.has(m) && !hasLost(t)) return rewritten(b, m, t) ?? shift(codeOf(m, MINE), indentOf(m, MINE), indentOf(t, THEIRS))
    return merged(b, m, t)
  }
  /** The others have only written it in another way: with a `const`, or in shorter lines. That stays wherever the person has changed nothing. */
  const rewritten = (b, m, t) => {
    if (m.kind !== b.kind || shift(codeOf(t, THEIRS), indentOf(t, THEIRS), indentAt(texts.base, b.start)) === texts.base.slice(b.start, b.end)) return null
    const was = isQuiet
    isQuiet = true
    try {
      return merged(b, m, t)
    } catch (error) {
      if (error !== LOUD && error !== TANGLE) throw error
      return null
    } finally {
      isQuiet = was
    }
  }
  /** `imports: [Card, Button]`: what a class of Angular takes. Both may have begun such a list, and all of it is needed then. */
  const isTaken = ({ kind, key, rows }) => kind === 'property' && key === 'imports' && rows.length === 1 && rows[0].kind === 'items' && rows[0].units.every(({ node }) => node.type === 'Identifier')
  const merged = (b, m, t) => {
    if (m.kind !== t.kind || (b && b.kind !== t.kind)) return clash(b, m, t)
    if (!b && isTaken(m) && isTaken(t)) {
      const [{ units: own }, row] = [m.rows[0], t.rows[0]]
      const items = [...row.units.map((u) => [u, THEIRS]), ...own.filter((u) => !row.units.some((one) => one.sum === u.sum)).map((u) => [u, MINE])]
      return compose(t, THEIRS, [lay(row, items.map(([unit, side], i) => ({ lead: side === THEIRS || !i ? unit.lead : (row.units.at(-1)?.lead || ' '), after: unit.after, text: codeOf(unit, side), unit })), row.tail, row.comma, marginOf(row, THEIRS))])
    }
    // Both have begun the styles of a component.
    if (!b && m.isRaw && t.isRaw && m.own === t.own && [m, t].every(({ rows }) => rows[1]?.units.length === 1)) {
      const [own, row] = [m.rows[1].units[0], t.rows[1]]
      const [{ lead, after }] = row.units
      return compose(t, THEIRS, [namedRow(undefined, m.rows[0], t.rows[0]), lay(row, [{ lead, after, text: lined(null, own, row.units[0]), unit: row.units[0] }], row.tail, false, '')])
    }
    // Without a version before them nobody can say what in a list of the one stands for what in that of the other.
    if (!b && (m.own !== t.own || t.rows.some((row, i) => isFlow(row) && row.sum !== m.rows[i].sum))) return clash(b, m, t)
    if (t.kind === 'element') {
      const isApart = b && m.own !== b.own && t.own !== b.own && m.own !== t.own
      if (t.rows.length === 1) return widget(b, m, t, isApart)
      const side = !b || m.own === b.own || m.own === t.own ? THEIRS : !isApart || ask('tag', { base: b, mine: m, theirs: t }) === 'mine' ? MINE : THEIRS
      const head = side === MINE ? MINE.code.slice(m.start, m.rows[0].start) : undefined
      // Two other components have nothing in common in what they are told. Tags of the page have, and icons too.
      const isStrange = isApart && [m, t].some((u) => /^[A-Z]/.test(u.tag) && !u.isIcon)
      return compose(t, THEIRS, t.rows.map((row, i) => (isStrange && !i ? rawOf(side === MINE ? m.rows[0] : row, side) : rowText(b?.rows[i], m.rows[i], row))), head)
    }
    const side = m.own === t.own || (b && m.own === b.own) ? THEIRS : b && t.own === b.own ? MINE : null
    if (!side) return clash(b, m, t)
    const before = disputes.length
    try {
      if (side === MINE) {
        // The code around has changed on this side, and the others may have changed what is in it.
        const lost = b.rows.some((row) => !ofMine.has([...m.rows].find((r) => ofMine.get(r) === row)) && inTheirs.get(row)?.sum !== row.sum)
        if (lost) return clash(b, m, t)
        const texts = m.rows.map((row) => {
          const base = ofMine.get(row)
          const theirs = base && inTheirs.get(base)
          return theirs ? shift(rowText(base, row, theirs), indentAt(THEIRS.code, theirs.start), indentAt(MINE.code, row.start)) : ownRow(row, MINE)
        })
        return shift(compose(m, MINE, texts), indentOf(m, MINE), indentOf(t, THEIRS))
      }
      const ownOf = (row, i) => {
        if (!b) return [undefined, m.rows[i]]
        const base = ofTheirs.get(row)
        return [base, base && inMine.get(base)]
      }
      const taken = t.rows.map(ownOf)
      const lost = m.rows.some((row) => !taken.some(([, own]) => own === row) && (!b || row.sum !== ofMine.get(row)?.sum))
      if (lost) return clash(b, m, t)
      return compose(t, THEIRS, t.rows.map((row, i) => rowText(...taken[i], row)))
    } catch (error) {
      if (error !== TANGLE) throw error
      disputes.length = before
      return clash(b, m, t)
    }
  }
  /** Something of the others has come here from a place that is gone. */
  const hasLost = (t) => stirred.has(t) && [...unitsOf(t)].some((u) => u.rows.some((row) => guests.get(row)?.some((g) => !isIn(g.m, M.to.get(T.from.get(t))))))

  // What stands around all of it, such as the break at the end of a dictionary, is that of the others.
  const [, , root] = trees
  const text = texts.theirs.slice(0, root.start) + join(...trees) + texts.theirs.slice(root.end)
  return { text: looks ? looks.put(text) : text, disputes: disputes.filter((d) => !d.within || laid.has(d.within)) }
}

/** What a file is made of at its top, for work on its imports. */
export const moduleOf = recent((file, code) => {
  const ast = parseSource(code, file)
  const importNodes = ast.program.body.filter((n) => n.type === 'ImportDeclaration')
  const imports = importNodes.flatMap((n) => n.specifiers.map((s) => ({
    local: s.local.name, source: n.source.value, typeOnly: n.importKind === 'type' || s.importKind === 'type',
    imported: s.type === 'ImportDefaultSpecifier' ? 'default' : s.type === 'ImportNamespaceSpecifier' ? '*' : (s.imported.name ?? s.imported.value),
  })))
  const names = topNames(ast)
  // A class of Angular stands here as a function, and `imports: [RouterLink]` is in the class itself.
  const classes = ast.program.body.map((n) => (n.declaration ?? n).whole).filter(Boolean)
  return { file, code, ast, importNodes, imports, names, missing: new Set([ast.program, ...classes].flatMap(freeNames).filter((name) => !names.has(name))) }
})
const same = (a, b) => a?.source === b?.source && a?.imported === b?.imported

/**
 * Whether a file that two sides have been joined in line by line is still good, when it was so on both of them: half of a tag may be left,
 * or a `const` of Dart around what is not the same for the whole app any more.
 * @param {{ base: string, mine: string, theirs: string }} texts
 */
export function isSound(file, text, { base, mine, theirs }) {
  const sides = [mine, theirs].map((code) => outline(file, code))
  if (sides.includes(null)) return true
  if (!outline(file, text)) return false
  const was = isDart(file) ? outline(file, base) : null
  if (!was) return true
  const mended = mendDart(file, text, [was, ...sides].map(({ mod }) => mod))
  return mended.text === text && !mended.missing.length
}

/** The lines of imports follow from what the code uses. Returns the names that nobody makes any more, too. */
function mend(file, text, [base, mine, theirs]) {
  const woven = moduleOf(file, text)
  const importOf = (mod, name) => mod.imports.find((i) => i.local === name)
  const wanted = new Map()
  for (const own of mine.imports) {
    const now = importOf(woven, own.local)
    // Where it comes from has been changed by one side only, or by both: then the others know better.
    if (now && !same(now, own) && same(now, importOf(base, own.local))) wanted.set(own.local, own)
  }
  const s = new MagicString(text)
  const replaced = woven.importNodes.flatMap((n) => n.specifiers).filter((x) => wanted.has(x.local.name))
  if (replaced.length) {
    // They leave first, and come back from the new place.
    const without = { ...woven, ast: { program: { type: 'Program', body: [] } } }
    dropImports(s, without, { ast: parseSource(replaced.map((x) => `${x.local.name};`).join('\n'), file), imports: woven.imports })
    const left = moduleOf(file, s.toString())
    return mend(file, withImports(left, [...wanted.values()]), [base, mine, theirs])
  }
  for (const name of woven.missing) {
    const from = [mine, theirs, base].map((mod) => importOf(mod, name)).find(Boolean)
    if (from) wanted.set(name, from)
  }
  let next = wanted.size ? withImports(woven, [...wanted.values()]) : text
  // Styles and the like have no name, and are there for their own sake.
  const bare = (mod) => mod.importNodes.filter((n) => !n.specifiers.length).map((n) => n.source.value)
  const sources = bare(mine).filter((source) => !bare(base).includes(source) && !bare(woven).includes(source))
  if (sources.length) next = withImports(moduleOf(file, next), [], sources)
  const now = moduleOf(file, next)
  const out = new MagicString(next)
  dropImports(out, now, theirs)
  const done = moduleOf(file, out.toString())
  return { text: out.toString(), missing: [...done.missing].filter((name) => !mine.missing.has(name) && !theirs.missing.has(name)) }
}

/** A module with more imports in it. */
function withImports(mod, wanted, sources = []) {
  const s = new MagicString(mod.code)
  // Whatever uses these names is waiting for them, so they are not taken.
  if (wanted.length) addImports(s, mod, wanted.map((i) => ({ component: i.local, imported: i.imported, importPath: i.source, typeOnly: i.typeOnly })), undefined, new Set())
  if (sources.length) {
    const quote = /from\s+'|import\s+'/.test(mod.code) ? "'" : '"'
    const semi = /import\s[^\n]*;/.test(mod.code) ? ';' : ''
    const lines = sources.map((source) => `import ${quote}${source}${quote}${semi}`).join('\n')
    const last = mod.importNodes.at(-1)
    last ? s.appendRight(last.end, `\n${lines}`) : s.prepend(`${lines}\n`)
  }
  return s.toString()
}

/** Lines of the base that make a name and that one of the sides has dropped. */
const makersOf = (name, [B], M, T) => [...unitsOf(B)].filter((b) => !(M.to.has(b) && T.to.has(b)) && (() => {
  if (b.kind !== 'line' || b.makes) return b.makes?.includes(name)
  const made = b.node.declaration ?? b.node
  return made.id?.name === name || made.declarations?.some((d) => namesOf(d.id).has(name))
})())

/**
 * @param {string} file its name tells the language
 * @param {{ base: string, mine: string, theirs: string }} texts
 * @param {(key: string, kind: string) => 'mine' | 'theirs' | 'both' | undefined} pick what the person has said about a dispute
 * @returns {{ text: string, disputes: Dispute[] }} where nothing has been said yet the text has the side of the others
 */
export function settle(file, texts, pick = () => undefined) {
  const { base, mine, theirs } = texts
  if (mine === theirs || mine === base) return { text: theirs, disputes: [] }
  if (theirs === base) return { text: mine, disputes: [] }
  const isJson = isData(file)
  const trees = [base, mine, theirs].map((code) => outline(file, code))
  if (!trees.includes(null)) {
    const [M, T] = [pairs(trees[0], trees[1]), pairs(trees[0], trees[2])]
    const [keep, whole, bound] = [new Set(), new Set(), new Set()]
    let isPlain = !isDart(file)
    const tried = () => {
      try {
        return weave({ file, texts, trees, M, T, keep, whole, bound, pick, looks: isPlain ? null : looksOf(file, trees[0]) })
      } catch (error) {
        if (error !== WIDER) throw error
        return tried()
      }
    }
    try {
      const mods = isJson ? null : isDart(file) ? trees.map((tree) => tree.mod) : [base, mine, theirs].map((code) => moduleOf(file, code))
      for (let round = 0; round < 6; round++) {
        const woven = tried()
        if (woven.disputes.some((d) => d.base === trees[0])) break
        if (woven.text === null) {
          // A look that cannot be put on is left to the code that says it.
          isPlain = true
          continue
        }
        const { text, missing } = isJson ? { ...woven, missing: [] } : isDart(file) ? mendDart(file, woven.text, mods) : mend(file, woven.text, mods)
        if (!missing.length && outline(file, text)) return { text: sameEnds(text, theirs), disputes: woven.disputes }
        const makers = missing.flatMap((name) => makersOf(name, trees, M, T)).filter((b) => !keep.has(b))
        if (!makers.length) break
        makers.forEach((b) => keep.add(b))
      }
    } catch (error) {
      // What was put together is no code any more. The file is left to the person as a whole.
      if (!(error instanceof SyntaxError)) throw error
    }
    const [b, m, t] = trees
    const key = createHash('sha1').update(`file|${t.sum}`).digest('base64url').slice(0, 12)
    const side = pick(key) ?? null
    return { text: side === 'mine' ? mine : theirs, disputes: [{ key, kind: 'file', side, base: b, mine: m, theirs: t }] }
  }
  return settleLines(texts, pick, isText(file))
}

/** A file about which only one thing can be said: which of the versions stays. */
export const fileKey = (file, by, content) => createHash('sha1').update(`${file}|${by}|`).update(content).digest('base64url').slice(0, 12)

/** The same change in two files is two questions. */
export const keyIn = (file, key) => createHash('sha1').update(`${file}|${key}`).digest('base64url').slice(0, 12)

/** What new lines bring, by name: properties, rules, headings. What stands in braces belongs to the thing before them. Null for half of a thing. */
function broughtBy(text) {
  let code = text
  for (let next; (next = code.replace(/\{[^{}]*\}/g, '\0')) !== code; ) code = next
  return /[{}]/.test(code) ? null : code.split('\n').map((line) => (line.includes('\0') ? line : line.split(/[:=]/)[0]).trim()).filter(Boolean)
}
/** Whether both have written something new in one place, and it is not about the same. */
function isApart({ base, mine, theirs }) {
  const [one, other] = [mine, theirs].map((text) => !base.trim() && broughtBy(text))
  return Boolean(one?.length && other?.length && !one.some((name) => other.includes(name)))
}

/**
 * A paragraph that both have changed. What they have done to different sentences goes together, and the question is only about one that both have changed.
 * Null when one of them has left little of it: then it is taken as a whole.
 */
function bySentences(part, ask) {
  const join = (say) => joinLines(part.mine, part.base, part.theirs, say, sentencesOf)
  const found = []
  const text = join((one) => (found.push(one), 'theirs'))
  if (!found.length) return { text }
  const [was, ...now] = [part.base, part.mine, part.theirs].map((text) => sentencesOf(text).flatMap((one) => (one.trim() ? [one.split(/\s+/)] : [])))
  const isAlike = (one) => (other) => one.filter((word) => other.includes(word)).length * 2 >= Math.max(one.length, other.length)
  const isSame = now.every((own) => was.filter((one) => own.some(isAlike(one))).length * 2 >= was.length)
  const isOne = (text) => Boolean(text.trim()) && sentencesOf(text).length === 1
  if (!isSame || !found.every((one) => isApart(one) || [one.base, one.mine, one.theirs].every(isOne))) return null
  return { text: join((one) => ask({ ...one, line: part.line + one.line - 1 })) }
}

/** Asks about lines that both have changed. The questions go to `disputes`. */
function askingLines(pick, disputes) {
  const asked = new Map()
  return (part) => {
    const n = asked.get(part.theirs) ?? 0
    asked.set(part.theirs, n + 1)
    const key = createHash('sha1').update(`lines|${part.base}|${part.theirs}|${n}`).digest('base64url').slice(0, 12)
    const what = isApart(part) ? { kind: 'added', base: null } : { kind: 'lines' }
    const side = pick(key, what.kind) ?? null
    disputes.push({ key, side, ...part, ...what })
    return side ?? (isHarmless(what) ? 'both' : 'theirs')
  }
}

/** Styles, notes and whatever else is not read as code: line by line. */
function settleLines({ base, mine, theirs }, pick, isProse) {
  const disputes = []
  const ask = askingLines(pick, disputes)
  const text = joinLines(mine, base, theirs, (part) => (isProse && part.base.trim() && bySentences(part, ask)) || ask(part))
  return { text, disputes }
}
