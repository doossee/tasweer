// Finds out which things of one version of a file are which of another, wherever they have gone meanwhile.
import { holdersOf, unitsOf } from './outline.js'
import { isNamed, linesIn } from './tree.js'

/** What may be found in quite another place. A title or a width says too little by itself. */
const TRAVELS = new Set(['element', 'line', 'item', 'value'])
/** Words and what stands for them may take the place of each other: `Orders` and `{t("orders")}`. */
const isInline = ({ kind }) => kind === 'text' || kind === 'value'
const isKin = (x, y) => x.kind === y.kind || (isInline(x) && isInline(y)) || [x, y].every((u) => ['element', 'item'].includes(u.kind))
/** What a unit is called: a row that has been made a column is still the same one. */
const nameOf = (u) => u.kin ?? u.own
/** A function is not what it returns, however much of it that is. */
const sortOf = ({ node }) => (node.declaration ?? node).type
/** What the code does at some moment, such as `track('open')` or `if (isNew) return null`. Such a line has no name. */
const stepOf = (u) => (u.kind === 'line' && u.key === null && !u.makes?.length && !/Declaration$/.test(sortOf(u)) ? sortOf(u) : null)
/** Whom it calls. */
const callOf = (u) => {
  const { [stepOf(u)]: act } = { ExpressionStatement: u.node.expression, Do: u.node.value }
  const { callee } = act?.argument ?? (act?.type === 'Await' ? act.value : act) ?? {}
  return callee?.name ?? callee?.property?.name ?? null
}

const bags = new WeakMap()
/** What a unit is made of, piece by piece. */
function bagOf(unit) {
  let bag = bags.get(unit)
  if (bag) return bag
  bag = new Map()
  for (const piece of linesIn(unit) ?? [nameOf(unit)]) bag.set(piece, (bag.get(piece) ?? 0) + 1)
  for (const row of unit.rows) for (const u of row.units) for (const [piece, n] of u.kind === 'class' ? [[u.own, 1]] : bagOf(u)) bag.set(piece, (bag.get(piece) ?? 0) + n)
  bags.set(unit, bag)
  return bag
}
/** How much of two units is the same: nothing at 0, and all of it at 1. */
export function likeness(x, y) {
  if (x.sum === y.sum) return 1
  if (!isKin(x, y)) return 0
  const [a, b] = [bagOf(x), bagOf(y)].sort((p, q) => p.size - q.size)
  let common = 0
  for (const [piece, n] of a) common += Math.min(n, b.get(piece) ?? 0)
  const share = (2 * common) / (x.size + y.size)
  // Another tag is another thing, unless nearly all the rest is the same. Another one of its kind may be it too, but not before one with the same tag.
  return x.kind !== 'element' || x.own === y.own ? share : share * (nameOf(x) === nameOf(y) ? 0.85 : 0.7)
}
const ALIKE = 0.45
/** The same for what does not stand between the same neighbours any more. */
const SURE = 0.6
/** How much two blocks are the same in themselves, whatever is in them: that tells a block from the one around it. */
function face(x, y) {
  if (nameOf(x) !== nameOf(y)) return 0
  const [a, b] = [x, y].map((u) => new Set(u.kind === 'element' ? u.rows[0].units.flatMap(({ sum, isContent }) => (isContent ? [] : sum)) : []))
  return a.size || b.size ? [...a].filter((sum) => b.has(sum)).length / Math.max(a.size, b.size) : 1
}
/** Which block around or inside of `y` is `x` most of all: another one may have come around it. */
function core(y, x) {
  const worth = (u) => likeness(x, u) + face(x, u) / 2
  let best = { unit: y, worth: worth(y) }
  const visit = (unit) => {
    for (const row of unit.rows) {
      if (row.kind === 'classes') continue
      for (const u of row.units) {
        if (u.size < x.size * 0.3) continue
        if (u.kind === 'element' && nameOf(u) === nameOf(x) && worth(u) > best.worth) best = { unit: u, worth: worth(u) }
        visit(u)
      }
    }
  }
  if (x.kind === 'element' && isKin(x, y)) visit(y)
  return best.unit
}
/** Two long rows are not compared each with each. */
const MANY = 60_000

/** Units of two rows that say the same. In some rows they do so in any order, and what follows from the rest of the file is not counted. */
function twins(row, other) {
  if (![row, other].some((r) => r.isLoose || r.units.some((u) => u.isAside))) return row.units.map((u, i) => [u, other.units[i]])
  const left = new Set(other.units)
  return row.units.flatMap((u) => {
    const twin = [...left].find((o) => o.sum === u.sum || (u.isAside && o.isAside && u.key !== null && o.key === u.key))
    left.delete(twin)
    return twin ? [[u, twin]] : []
  })
}

const isSameRow = (r, s) => r.kind === s.kind && r.of === s.of
/** Rows of two units that stand for each other. */
export function rowsBetween(x, y, to) {
  const same = x.rows.length === y.rows.length && x.rows.every((r, i) => isSameRow(r, y.rows[i]))
  if (same) return x.rows.map((r, i) => [r, y.rows[i]])
  const free = new Set(y.rows)
  return x.rows.flatMap((row) => {
    const near = (other) => {
      if (row.kind === 'classes') return row.units.filter((u) => other.units.some((o) => o.own === u.own)).length
      return row.units.filter((u) => to.get(u)?.row === other).length
    }
    const like = [...free].filter((r) => isSameRow(r, row))
    const fit = like.map((r) => ({ r, near: near(r) })).sort((p, q) => q.near - p.near)[0]
    // An empty row says nothing about where it has gone.
    if (!fit || (!fit.near && like.length > 1)) return []
    free.delete(fit.r)
    return [[row, fit.r]]
  })
}

const met = new WeakMap()
/**
 * @param {import('./tree.js').Unit} a
 * @param {import('./tree.js').Unit} b
 * @returns {{ to: Map, from: Map }} units of the one by those of the other, both ways
 */
export function pairs(a, b) {
  if (!met.has(a)) met.set(a, new WeakMap())
  const known = met.get(a)
  if (!known.has(b)) known.set(b, compared(a, b))
  return known.get(b)
}

function compared(a, b) {
  const to = new Map()
  const from = new Map()
  const link = (x, y) => {
    to.set(x, y)
    from.set(y, x)
  }
  const isFree = (x, y) => !to.has(x) && !from.has(y)
  /** Two of the same, down to the last piece. */
  const linkAll = (x, y) => {
    if (isFree(x, y)) link(x, y)
    x.rows.forEach((row, i) => row.kind !== 'classes' && twins(row, y.rows[i]).forEach(([u, o]) => linkAll(u, o)))
  }
  const bySum = (root) => {
    const found = new Map()
    for (const u of unitsOf(root)) if (TRAVELS.has(u.kind) && u.size > 1) found.set(u.sum, [...(found.get(u.sum) ?? []), u])
    return found
  }
  link(a, b)

  // What is the same and there only once on both sides, the largest first.
  const [here, there] = [bySum(a), bySum(b)]
  for (const x of [...here.values()].filter((list) => list.length === 1).flat().sort((p, q) => q.size - p.size)) {
    const [y, more] = there.get(x.sum) ?? []
    if (y && !more && isFree(x, y)) linkAll(x, y)
  }

  // What holds them is the same too, when it holds enough. A block that has got another tag has to wait: it may have been taken out of the one that is left.
  const holders = [...unitsOf(a)].filter((x) => TRAVELS.has(x.kind) && x.rows.length)
  for (const isStrict of [true, false]) {
    for (;;) {
      // Each has to be the best one for the other: a block that has lost its wrapper looks much like the wrapper.
      const best = new Map()
      for (const x of holders) {
        if (to.has(x)) continue
        const votes = new Map()
        const count = (unit) => {
          for (const row of unit.rows) {
            if (row.kind === 'classes') continue
            for (const u of row.units) {
              const y = to.get(u)
              if (!y) count(u)
              else for (const holder of holdersOf(y)) votes.set(holder, (votes.get(holder) ?? 0) + u.size)
            }
          }
        }
        count(x)
        let near = null
        for (const [y, common] of votes) {
          const isLike = nameOf(y) === nameOf(x) && y.key === x.key
          if (from.has(y) || y.kind !== x.kind || sortOf(y) !== sortOf(x) || (isStrict && !isLike)) continue
          const share = ((2 * common) / (x.size + y.size)) * (isLike ? 1 : 0.6)
          const worth = share + face(x, y) / 4
          if (share > 0.4 && worth > (near?.worth ?? 0)) near = { x, y, worth }
        }
        if (near && near.worth > (best.get(near.y)?.worth ?? 0)) best.set(near.y, near)
      }
      if (!best.size) break
      for (const { x, y } of best.values()) link(x, y)
    }
  }

  /** The rest find each other by their names, by how much of them is the same, and by their places between those that are known. */
  const align = (one, other) => {
    const [xs, ys] = [one.units, other.units]
    if (one.kind !== 'items') {
      const named = new Map(ys.filter((y) => y.key !== null).map((y) => [y.key, y]))
      for (const x of xs) {
        const y = x.key !== null && named.get(x.key)
        if (y && isFree(x, y) && x.kind === y.kind) link(x, y)
      }
    }
    if (isNamed(one) || xs.length * ys.length > MANY) return
    const worth = (x, y) => {
      if (to.get(x) === y) return 2
      if (!isFree(x, y) || !isKin(x, y)) return 0
      if (core(y, x) !== y || core(x, y) !== x) return 0
      const sure = likeness(x, y) + (x.key !== null && x.key === y.key ? 0.5 : 0)
      return sure >= ALIKE ? sure : 0
    }
    const best = Array.from({ length: xs.length + 1 }, () => new Float64Array(ys.length + 1))
    const worths = xs.map((x) => ys.map((y) => worth(x, y)))
    for (let i = xs.length - 1; i >= 0; i--)
      for (let j = ys.length - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], worths[i][j] ? worths[i][j] + best[i + 1][j + 1] : 0)
    let gap = [[], []]
    /** Only one of its kind is left on each side between the same neighbours: it is the same place, whatever it says now. */
    const close = () => {
      // One of them stands in a new block now, or has been taken out of an old one.
      const nearest = (u, others, fits) => others.map((o) => core(o, u)).filter((o) => !others.includes(o) && likeness(u, o) >= ALIKE && fits(o)).sort((p, q) => likeness(u, q) - likeness(u, p))[0]
      for (const x of gap[0]) {
        const y = nearest(x, gap[1], (o) => isFree(x, o))
        if (y) link(x, y)
      }
      for (const y of gap[1]) {
        const x = nearest(y, gap[0], (o) => isFree(o, y))
        if (x) link(x, y)
      }
      const looks = [(u) => u.kind === 'text', (u) => (u.kind === 'element' ? nameOf(u) : null), (u) => u.kind === 'item' || u.kind === 'case', isInline, callOf, stepOf]
      for (const look of looks) {
        const [p, q] = [gap[0].filter((x) => !to.has(x) && look(x)), gap[1].filter((y) => !from.has(y) && look(y))]
        for (const x of p) if (p.filter((o) => look(o) === look(x)).length === 1 && q.filter((y) => look(y) === look(x)).length === 1) link(x, q.find((y) => look(y) === look(x)))
      }
      // An icon has nothing but its name to be known by, and gives way to another one.
      const [old, now] = [gap[0].filter((x) => x.isIcon && !to.has(x)), gap[1].filter((y) => y.isIcon && !from.has(y))]
      if (old.length === now.length) old.forEach((x, i) => link(x, now[i]))
      gap = [[], []]
    }
    for (let i = 0, j = 0; i < xs.length || j < ys.length; ) {
      if (i < xs.length && j < ys.length && worths[i][j] && best[i][j] === worths[i][j] + best[i + 1][j + 1]) {
        close()
        if (isFree(xs[i], ys[j])) link(xs[i], ys[j])
        i++
        j++
      } else if (j >= ys.length || (i < xs.length && best[i][j] === best[i + 1][j])) gap[0].push(xs[i++])
      else gap[1].push(ys[j++])
    }
    close()
    // The rest may have changed places, and something about themselves too.
    const left = xs.flatMap((x) => (to.has(x) ? [] : ys.map((y) => ({ x, y, sure: worth(x, y) })))).filter(({ sure }) => sure >= SURE)
    for (const { x, y } of left.sort((p, q) => q.sure - p.sure)) if (isFree(x, y)) link(x, y)
  }
  const settle = (x) => {
    const y = to.get(x)
    if (y?.sum === x.sum) return linkAll(x, y)
    if (y) for (const [one, other] of rowsBetween(x, y, to)) if (one.kind !== 'classes') align(one, other)
    for (const row of x.rows) if (row.kind !== 'classes') row.units.forEach(settle)
  }
  settle(a)

  // Those that are still alone may have gone somewhere else, and may have changed on the way.
  const [gone, fresh] = [[a, to], [b, from]].map(([root, known]) => [...unitsOf(root)].filter((u) => TRAVELS.has(u.kind) && u.size > 1 && !known.has(u)).sort((p, q) => q.size - p.size))
  for (const x of gone) {
    const y = !to.has(x) && fresh.find((y) => y.sum === x.sum && !from.has(y))
    if (y) linkAll(x, y)
  }
  for (const x of gone) {
    if (x.size < 4 || to.has(x)) continue
    const [near] = fresh.filter((y) => y.size >= 4 && nameOf(y) === nameOf(x) && y.kind === x.kind && !from.has(y)).map((y) => ({ y, share: likeness(x, y) })).sort((p, q) => q.share - p.share)
    if (!near || near.share < 0.7) continue
    link(x, near.y)
    settle(x)
  }
  return { to, from }
}
