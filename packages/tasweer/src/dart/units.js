// What the sizes of an app are counted in: pixels, or something that grows with the screen, as `16.w` of the package flutter_screenutil does.
import { changeClasses, classKey, countOf, inUnit, isShare, listed, sizeKind, sizesOf, tokens, unitFor } from '../classes.js'

/** What stands behind a number of each kind, where nobody has written one yet. */
const USUAL = { across: 'w', along: 'h', all: 'w', text: 'sp', radius: 'r', icon: 'r' }

/** @typedef {Partial<Record<import('../classes.js').SizeKind, Record<string, number>>>} Counts how often each unit stands behind a size, by its kind */

/** @param {string[]} looks @returns {Counts} */
export function countsIn(looks) {
  const counts = {}
  for (const classes of looks) {
    for (const cls of tokens(classes)) {
      const count = countOf(cls)
      // A share of the screen is meant for one place, and says nothing of the others.
      const kind = count?.n && !isShare(count.unit) && sizeKind(classKey(cls)?.slice(1), classes)
      if (kind) (counts[kind] ??= {})[count.unit] = (counts[kind][count.unit] ?? 0) + 1
    }
  }
  return counts
}
const known = new WeakMap()
/** @returns {Counts} what the looks of a file have */
export function countsOf(mod) {
  if (!known.has(mod)) known.set(mod, countsIn([...mod.elements.values()].map(({ className }) => className?.classes ?? '')))
  return known.get(mod)
}
/** @param {Counts[]} all @returns {Counts} */
export function sumOf(all) {
  const sum = {}
  for (const counts of all) for (const [kind, units] of Object.entries(counts)) for (const [unit, n] of Object.entries(units)) (sum[kind] ??= {})[unit] = (sum[kind][unit] ?? 0) + n
  return sum
}

const isScaled = (counts) => Object.values(counts).some((units) => Object.keys(units).some(Boolean))
const most = (units) => Object.entries(units).sort((a, b) => b[1] - a[1])[0][0]
/** Whether more of all the sizes grow with the screen than not. */
const isMostly = (counts) => Object.values(counts).flatMap(Object.entries).reduce((sum, [unit, n]) => sum + (unit ? n : -n), 0) > 0
/**
 * What a new size is counted in, by its kind: as most of the others in the file are. A file without sizes goes by the rest of the project.
 * @param {Counts} own
 * @param {Counts} [others]
 * @returns {Partial<Record<import('../classes.js').SizeKind, string>> | null} null where all is in pixels
 */
export function habitOf(own, others = {}) {
  const isBare = !Object.keys(own).length
  if (!isScaled(isBare ? others : own)) return null
  const isUsual = isMostly(isBare ? others : own)
  const habit = Object.entries(USUAL).flatMap(([kind, usual]) => {
    const units = own[kind] ?? others[kind]
    const unit = units ? most(units) : isUsual ? usual : ''
    return unit ? [[kind, unit]] : []
  })
  return habit.length ? Object.fromEntries(habit) : null
}

/**
 * How a size of some kind is written. One that has a name says itself how large it is.
 * @param {string} size
 * @param {import('../classes.js').SizeKind} kind
 * @param {ReturnType<typeof habitOf>} units
 */
export const sizedAs = (size, kind, units) => (units?.[kind] && /^\d/.test(size) ? `${size}.${units[kind]}` : size)

/** A change of a look says how many, and not of what. Of several sizes each takes the place of another one, and those that stay are counted as before. */
export function counted(classes, changes, units) {
  const now = new Map(tokens(classes).map((cls) => [classKey(cls), cls]))
  const next = changeClasses(classes, changes)
  return Object.fromEntries(Object.entries(changes).map(([key, util]) => {
    const [was, each] = [sizesOf(now.get(key)), sizesOf(util)]
    const unit = unitFor(key.slice(1), now.get(key), units, next)
    const unitAt = (i) => (countOf(was[i])?.n ? countOf(was[i]).unit : unit)
    return [key, util && (each && each.length === was?.length ? listed(each.map((one, i) => inUnit(one, unitAt(i)))) : inUnit(util, unit))]
  }))
}
