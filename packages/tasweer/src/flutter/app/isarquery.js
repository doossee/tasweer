// What an app asks the database isar for, see isarbase.js: places to look at, filters and an order. All of it answers as the database of a phone does, where that is odd too.
import { inBytes, textOf } from './bytes.js'
import { asFloat, elementOf, illegal, inOrder, keysOf, lowered, marksOf, Thing } from './isarobject.js'
import { FIRST } from './longs.js'

/** @typedef {import('./isarobject.js').Property} Property */
/** @typedef {import('./sorted.js').Sorted<any>[]} Tables all tables of the database as they are for whoever asks */
/** @typedef {(thing: Thing, id: number, tables: Tables | null) => boolean} Filter Without the tables nothing is known of links, and they are taken for right */

/** What a filter of numbers may be told for each kind of them. */
const RANGES = { Bool: [0, 255], Byte: [0, 255], Int: [-(2 ** 31), 2 ** 31 - 1], Long: [-Infinity, Infinity] }

/** A filter of what a property has. Of a list it is enough when one of its elements is like that. @returns {Filter} */
function valued(property, kinds, isSo) {
  const element = elementOf(property.type)
  if (!kinds.includes(element ?? property.type)) throw illegal('Property does not support this filter.')
  return element ? (thing) => (thing.value(property) ?? []).some(isSo) : (thing) => isSo(thing.value(property))
}
const wild = { any: 42, one: 63 }
/** Whether a text is like a pattern, where a star is anything and a question mark is one byte. */
function isLike(text, pattern) {
  let [i, j, star, from] = [0, 0, -1, 0]
  while (i < text.length) {
    if (pattern[j] === wild.any) [star, from] = [++j, i]
    else if (pattern[j] === text[i] || pattern[j] === wild.one) [i, j] = [i + 1, j + 1]
    else if (star < 0) return false
    else [j, i] = [star, ++from]
  }
  while (pattern[j] === wild.any) j++
  return j === pattern.length
}

export const filters = {
  /** @returns {Filter} */
  always: (isSo) => () => isSo,
  /** @param {Filter[]} all @returns {Filter} */
  and: (all) => (...told) => all.every((is) => is(...told)),
  /** @param {Filter[]} all @returns {Filter} */
  or: (all) => (...told) => all.some((is) => is(...told)),
  /** @param {Filter[]} all @returns {Filter} */
  xor: (all) => (...told) => {
    let count = 0
    return all.every((is) => !is(...told) || ++count < 2) && count === 1
  },
  /** @param {Filter} is @returns {Filter} */
  not: (is) => (...told) => !is(...told),
  /** @returns {Filter} */
  id: (from, isFrom, to, isTo) => (_, id) => (isFrom ? id >= from : id > from) && (isTo ? id <= to : id < to),
  /** Whole numbers between two others. */
  whole(property, from, isFrom, to, isTo) {
    const [least, most] = RANGES[elementOf(property.type) ?? property.type] ?? []
    const held = (value) => Math.max(least, Math.min(value, most))
    const [low, high] = [held(from), held(to)]
    return valued(property, Object.keys(RANGES), (value) => (isFrom ? value >= low : value > low) && (isTo ? value <= high : value < high))
  },
  /** Broken ones. What is none is less than all of them here. */
  broken(property, from, to) {
    const isShort = property.type.startsWith('Float')
    const [low, high] = isShort ? [asFloat(from), asFloat(to)] : [from, to]
    return valued(property, ['Float', 'Double'], (value) => (low <= value || Number.isNaN(low)) && (high >= value || Number.isNaN(value) || high === Infinity))
  },
  /**
   * Texts between two others.
   * @param {Uint8Array | null} from
   * @param {Uint8Array | null} to
   */
  between(property, from, isFrom, to, isTo, isExact) {
    const own = (bytes) => bytes && (isExact ? bytes : lowered(bytes))
    const low = isFrom ? own(from) : after(own(from))
    // Without its end a phone takes the empty text for it, whatever was asked.
    const high = isTo ? own(to) : to?.length ? new Uint8Array(0) : null
    if (!isTo && !to) return valued(property, ['String'], () => false)
    return valued(property, ['String'], (value) => {
      if (!value) return !low
      const bytes = own(value)
      return (!low || inBytes(low, bytes) <= 0) && !!high && inBytes(high, bytes) >= 0
    })
  },
  starts: (...told) => holding(...told, (text, part) => text.startsWith(part)),
  ends: (...told) => holding(...told, (text, part) => text.endsWith(part)),
  contains: (...told) => holding(...told, (text, part) => text.includes(part)),
  /** @param {Uint8Array} pattern @param {boolean} isExact */
  like(property, pattern, isExact) {
    const own = isExact ? pattern : lowered(pattern)
    return valued(property, ['String'], (value) => !!value && isLike(isExact ? value : lowered(value), own))
  },
  /** How many elements a list has. */
  count(property, from, to) {
    if (!elementOf(property.type)) throw illegal('Property does not support this filter.')
    return (thing) => {
      const place = thing.place(property.at)
      return !!place && place.count >= from && place.count <= to
    }
  },
  none: (property) => (thing) => thing.lacks(property),
  /** An object that lies inside, or whether there is none. @param {Filter | null} is */
  inside(property, is) {
    if (property.type === 'Object') return is ? (thing) => found(thing.value(property), is, FIRST) : filters.none(property)
    if (property.type !== 'ObjectList') throw illegal('Property does not support this filter.')
    return (thing) => (thing.value(property) ?? []).some((one) => (is ? found(one, is, 0) : !one))
  },
  /** One that a link goes to. */
  linked: (link, is) => (_, id, tables) => {
    if (!tables) return true
    let isFound = false
    link.each(tables, id, (to) => !(isFound = is(Thing.of(tables[link.target].get({ id: to }).bytes), to, tables)))
    return isFound
  },
  links: (link, from, to) => (_, id, tables) => {
    if (!tables) return true
    let count = 0
    link.each(tables, id, () => ++count)
    return count >= from && count <= to
  },
}
const found = (one, is, id) => !!one && is(one, id, null)
function holding(property, part, isExact, holds) {
  const own = textOf(isExact ? part : lowered(part))
  return valued(property, ['String'], (value) => !!value && holds(textOf(isExact ? value : lowered(value)), own))
}
/** The first text after this one, as a phone has it. */
function after(bytes) {
  if (!bytes) return new Uint8Array(0)
  const last = bytes.at(-1)
  if (last === undefined) return new Uint8Array(1)
  return Uint8Array.from(last < 255 ? [...bytes.subarray(0, -1), last + 1] : [...bytes, 0])
}

/**
 * Where a query looks.
 * @typedef {object} Clause
 * @property {(tables: Tables, look: (id: number, bytes?: Uint8Array) => boolean) => void} walk hands over the objects there, until `look` says no
 * @property {(thing: Thing, id: number) => boolean} mayHave
 * @property {(other: Clause) => boolean} meets whether another one may have the same objects
 * @property {unknown} [index]
 * @property {any} [least]
 * @property {any} [most]
 * @property {boolean} [isTwice] whether it may have an object more than once
 */
const isAround = (one, other) => one.least <= other.least && one.most >= other.most
const meets = (one, other) => one.index !== other.index || one.index === undefined || isAround(one, other) || isAround(other, one)
export const clauses = {
  /** The objects with these ids. When the first is the greater one they come backwards. @returns {Clause} */
  ids({ table }, first, last) {
    const [least, most] = [Math.min(first, last), Math.max(first, last)]
    return {
      index: 'id', least, most,
      meets: (other) => meets({ index: 'id', least, most }, other),
      mayHave: (_, id) => id >= least && id <= most,
      walk(tables, look) {
        if (first > last) tables[table].backward(({ id }) => id <= most, ({ id, bytes }) => id >= least && look(id, bytes))
        else tables[table].forward(({ id }) => id < least, ({ id, bytes }) => id <= most && look(id, bytes))
      },
    }
  },
  /** What lies between two places of an index, for each place only one object when that is asked for. @returns {Clause} */
  index(index, least, most, isForward, isOnce) {
    return {
      index, least, most, isTwice: index.isEach,
      meets: (other) => meets({ index, least, most }, other),
      mayHave: (thing) => keysOf(thing, index.parts, index.isEach).some((key) => key >= least && key <= most),
      walk(tables, look) {
        if (most < least) return
        let last
        const take = ({ key, id }) => {
          if (isForward ? key > most : key < least) return false
          if (isOnce && key === last) return true
          last = key
          return look(id)
        }
        if (isForward) tables[index.table].forward(({ key }) => key < least, take)
        else tables[index.table].backward(({ key }) => key <= most, take)
      },
    }
  },
  /** What a link goes to from this object. @returns {Clause} */
  link: (link, id) => ({
    meets: () => true,
    mayHave: () => true,
    walk: (tables, look) => link.each(tables, id, (to) => look(to)),
  }),
}

/** @typedef {{ id: number, bytes: Uint8Array, thing: Thing }} Found */

export class Query {
  #table
  #isTwice

  /**
   * @param {{ table: number }} collection
   * @param {object} about
   * @param {Clause[]} about.clauses
   * @param {Filter} about.filter
   * @param {{ property: Property, isForward: boolean }[]} about.order
   * @param {{ property: Property, isExact: boolean }[]} about.marks objects that are the same in all of these come only once
   * @param {number} about.from so many of the first ones are left out
   * @param {number} about.most
   */
  constructor({ table }, { clauses, filter, order, marks, from, most }) {
    Object.assign(this, { clauses, filter, order, marks, from, most })
    this.#table = table
    this.#isTwice = clauses.some((one, i) => one.isTwice || clauses.slice(i + 1).some((other) => one.meets(other)))
  }

  /** @param {Tables} tables @param {(found: Found) => boolean} take */
  #through(tables, take) {
    const seen = this.#isTwice ? new Set() : null
    let isOver = false
    const look = (id, bytes = tables[this.#table].get({ id }).bytes) => {
      if (seen?.has(id)) return true
      seen?.add(id)
      const thing = Thing.of(bytes)
      if (this.filter(thing, id, tables)) isOver = !take({ id, bytes, thing })
      return !isOver
    }
    for (const clause of this.clauses) {
      clause.walk(tables, look)
      if (isOver) return
    }
  }
  /** Says of each object whether it is the first of its kind. @returns {(found: Found) => boolean} */
  #firsts() {
    if (!this.marks.length) return () => true
    const seen = new Set()
    return ({ thing }) => {
      const mark = this.marks.flatMap(({ property, isExact }) => marksOf(thing, property, isExact)).map((one) => `${one.length}:${one}`).join('')
      return !seen.has(mark) && !!seen.add(mark)
    }
  }
  /** Hands over what it finds, one after another, until `take` says no. @param {Tables} tables @param {(found: Found) => boolean} take */
  walk(tables, take) {
    const isFirst = this.#firsts()
    if (!this.order.length) {
      let count = 0
      // A phone counts here before it leaves out what is there already.
      return this.#through(tables, (found) => ++count <= this.from + this.most && (count <= this.from || !isFirst(found) || take(found)))
    }
    const all = []
    this.#through(tables, (found) => !!all.push({ ...found, values: this.order.map(({ property }) => found.thing.value(property)) }))
    const ways = this.order.map(({ property, isForward }, i) => {
      const inThis = inOrder(property.type)
      return isForward ? (one, other) => inThis(one.values[i], other.values[i]) : (one, other) => inThis(other.values[i], one.values[i])
    })
    all.sort((one, other) => {
      for (const way of ways) {
        const first = way(one, other)
        if (first) return first
      }
      return 0
    })
    all.filter(isFirst).slice(this.from, this.from + this.most).every(take)
  }
  /** Whether an object may be among what it finds, for who wants to know of changes. */
  mayHave(thing, id) {
    return this.clauses.some((clause) => clause.mayHave(thing, id)) && this.filter(thing, id, null)
  }
}

/** What may be reckoned of all that a query finds, by the numbers that it has in the database. */
const [LEAST, MOST, SUM, MIDDLE, COUNT, IS_EMPTY] = [0, 1, 2, 3, 4, 5]
/**
 * @param {Query} query
 * @param {Tables} tables
 * @param {number} what
 * @param {Property | null} property
 * @returns {{ value: number | null, isWhole: boolean }}
 */
export function reckon(query, tables, what, property) {
  if (what === COUNT || what === IS_EMPTY) {
    let count = 0
    query.walk(tables, () => ++count > 0 && what === COUNT)
    return { value: what === COUNT ? count : Number(!count), isWhole: true }
  }
  const isWhole = property.type === 'Int' || property.type === 'Long'
  const values = []
  query.walk(tables, ({ thing }) => thing.lacks(property) || !!values.push(thing.value(property)))
  if (!isWhole && property.type !== 'Float' && property.type !== 'Double') return { value: null, isWhole }
  // Beyond 2^53 a page has only the nearest whole numbers, and adding those one by one goes astray.
  const isExact = !isWhole || Number.isSafeInteger(values.reduce((all, one) => all + Math.abs(one), 0))
  const sum = () => (isExact ? values.reduce((all, one) => all + one, 0) : Number(BigInt.asIntN(64, values.reduce((all, one) => all + BigInt(one), 0n))))
  if (what === SUM) return { value: sum(), isWhole }
  if (!values.length) return { value: null, isWhole }
  if (what === MIDDLE) return { value: sum() / values.length, isWhole: false }
  const isBefore = inOrder(property.type)
  return { value: values.reduce((best, one) => ((what === LEAST ? isBefore(one, best) : isBefore(best, one)) < 0 ? one : best)), isWhole }
}
export const WAYS = { LEAST, MOST, SUM, MIDDLE, COUNT, IS_EMPTY }
