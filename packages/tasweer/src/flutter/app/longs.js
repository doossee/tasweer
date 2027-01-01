// Whole numbers of eight bytes. Dart in a page has those up to 2^53 exactly and the nearest ones from there on, but it neither reads nor writes any where they lie as bytes, and only says so. An app that is
// made for phones counts on them: files, messages and databases are full of such numbers. See longs.dart for lists of them.

const HALF = 2 ** 32
/** The greatest one that a page and a phone both have. Here it stands for all that a phone has above it, and comes back as the greatest of those: see browser.js for the ones in the code. */
export const LAST = 2 ** 63 - 1024
export const FIRST = -(2 ** 63)

/** @param {DataView} view */
export function readLong(view, at, isLittle = true) {
  const high = view.getInt32(isLittle ? at + 4 : at, isLittle)
  return Math.min(high * HALF + view.getUint32(isLittle ? at : at + 4, isLittle), LAST)
}

/** One that is too great for its place becomes the greatest there. @param {DataView} view */
export function writeLong(view, at, value, isLittle = true, isSigned = true) {
  const isMost = value >= (isSigned ? LAST : HALF * HALF)
  const near = Math.max(value, FIRST)
  const high = isMost ? (isSigned ? 0x7fffffff : 0xffffffff) : Math.floor(near / HALF)
  const low = isMost ? 0xffffffff : near - high * HALF
  // The last of the eight bytes first: where there is no room for them, nothing is written.
  view.setUint32(at + 4, isLittle ? high : low, isLittle)
  view.setUint32(at, isLittle ? low : high, isLittle)
}

/**
 * What Dart asks of some bytes for these numbers, by its names for it. One without a sign that is too great for a phone is below zero there as well.
 * @param {(order: unknown) => boolean} isLittle whether the least of the bytes comes first
 */
export const membersFor = (isLittle) => ({
  getInt64: (bytes, at, order) => readLong(bytes, at, isLittle(order)),
  getUint64: (bytes, at, order) => readLong(bytes, at, isLittle(order)),
  setInt64: (bytes, at, value, order) => writeLong(bytes, at, value, isLittle(order)),
  setUint64: (bytes, at, value, order) => writeLong(bytes, at, value, isLittle(order), false),
})

/** What an object has by a name, wherever that comes from. @returns {PropertyDescriptor | undefined} */
const memberOf = (one, name) => one && (Object.getOwnPropertyDescriptor(one, name) ?? memberOf(Object.getPrototypeOf(one), name))
/**
 * Has Dart take all lists of a class for a kind of its own, `Int64List`. It knows that by a mark, and what it asks of such a list it asks by names which the lists of the browser have.
 * @param {object} list one of them
 * @param {string} kind
 * @param {{ typeTagSymbol(type: string): symbol }} dart
 */
export function passFor(list, kind, dart) {
  const all = Object.getPrototypeOf(list)
  for (const one of [kind, '_TypedIntList', 'TypedDataList', 'TypedData']) all[dart.typeTagSymbol(`typed_data|${one}`)] = true
  for (const key of Object.getOwnPropertySymbols(Int32Array.prototype)) {
    const [, name] = /^dartx\.(\w+)$/.exec(key.description) ?? []
    // An empty list has no first one, and would say so here.
    const own = name && !(key in all) && memberOf(list, name)
    if (own) Object.defineProperty(all, key, typeof own.value === 'function' ? { value(...told) { return this[name](...told) } } : { get() { return this[name] } })
  }
}
