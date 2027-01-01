// What an app asks the database objectbox for, see boxbase.js: conditions, others for what the objects lead to, an order, and what is nearest to something. All of it answers as the database of a phone does, where
// that is odd too, and says in the same words what it looks for.
import { idsAt } from './boxbase.js'
import { CODE, has, FLAG, inWords, isBytes, kindOf, lowered, unsigned, Wrong } from './boxobject.js'
import { inBytes, letters, textOf } from './bytes.js'

/** @typedef {import('./boxobject.js').Property} Property */
/** @typedef {import('./boxobject.js').Thing} Thing */
/** @typedef {import('./boxbase.js').Base} Base */
/** @typedef {import('./boxbase.js').Entity} Entity */
/** @typedef {import('./boxbase.js').Relation} Relation */
/** @typedef {import('./boxbase.js').Tables} Tables */
/**
 * @typedef {object} Condition
 * @property {string} sign as the database writes it
 * @property {Property} [property] of a condition on others: the one by which they lead here
 * @property {any[]} values numbers, or lines of bytes
 * @property {boolean} [isExact] whether capital letters are others than small ones
 * @property {number} [most] so many of the nearest ones
 * @property {Entity} [from] the kind of those others
 * @property {Condition[]} [parts] conditions that are put together
 * @property {string} [alias] the app calls it so when it gives it other values
 */

// --- Values ---------------------------------------------------------------------------------------------------------------------------

const elementOf = ({ type }) => kindOf(type).of ?? kindOf(type)
/** Whether numbers of this property are compared as ones without a sign. Those of letters are, but not where they are to lie between two. In a list they all have one. */
function isPlain(property, sign) {
  const { name } = elementOf(property)
  return !sign.endsWith('in') && (has(property, FLAG.UNSIGNED) || name === 'Bool' || (name === 'Char' && sign !== 'between'))
}
const own = (value, property, sign) => (isPlain(property, sign) ? unsigned(value, elementOf(property).size) : value)
/** A number that stands in a condition, as the property has it. Too great ones lose what they have too much. */
function cut(value, property, sign) {
  const { size, isWhole } = elementOf(property)
  if (!isWhole) return size === 4 ? Math.fround(value) : value
  const whole = Number.isFinite(value) ? Math.trunc(value) : 0
  if (size === 8) return own(whole, property, sign)
  return Number((isPlain(property, sign) ? BigInt.asUintN : BigInt.asIntN)(8 * size, BigInt(whole)))
}
/** The same where nothing may be lost. */
function exact(value, property, sign) {
  const made = cut(value, property, sign)
  if (elementOf(property).isWhole && elementOf(property).size < 8 && made !== value) throw new Wrong(CODE.OVERFLOW, `Numeric overflow: ${value} can not be cast to the target type because it would result in ${made}`)
  return made
}

/** Where a line of bytes has another one in it, or -1. */
function placeOf(part, line) {
  for (let from = 0; from + part.length <= line.length; from++) {
    let i = 0
    while (i < part.length && line[from + i] === part[i]) i++
    if (i === part.length) return from
  }
  return -1
}
/** What is asked for the nearest ones. */
const NEAR = 'nearest neighbors'
/** What a value has to be like. Of a list one of its values has to be. */
const SIGNS = {
  '==': (order) => order === 0, '!=': (order) => order !== 0, '<': (order) => order < 0, '<=': (order) => order <= 0, '>': (order) => order > 0, '>=': (order) => order >= 0,
}
const PARTS = {
  'starts with': (line, part) => line.length >= part.length && placeOf(part, line.subarray(0, part.length)) === 0,
  'ends with': (line, part) => line.length >= part.length && placeOf(part, line.subarray(line.length - part.length)) === 0,
  contains: (line, part) => placeOf(part, line) >= 0,
}
/** What is no number is neither less nor more than any, nor the same. */
const inNumbers = (one, other) => (one < other ? -1 : one > other ? 1 : one === other ? 0 : NaN)

/** @param {Condition} condition @returns {(value: number) => boolean} */
function numberTest({ sign, values }) {
  if (sign === 'between') return (value) => value >= Math.min(...values) && value <= Math.max(...values)
  if (sign === 'in') return ((all) => (value) => all.has(value))(new Set(values))
  const isSo = SIGNS[sign]
  return (value) => isSo(inNumbers(value, values[0]))
}
/** @param {Condition} condition @returns {(line: Uint8Array) => boolean} */
function lineTest({ sign, property, values, isExact }) {
  const as = isExact || isBytes(property.type) ? (line) => line : lowered
  const all = values.map(as)
  if (sign === 'in') return ((known) => (line) => known.has(letters(as(line))))(new Set(all.map(letters)))
  if (kindOf(property.type).of && sign === 'contains') return (line) => inBytes(as(line), all[0]) === 0
  const isSo = PARTS[sign] ?? ((line, other) => SIGNS[sign](inBytes(line, other)))
  return (line) => isSo(as(line), all[0])
}
/** @param {Condition} condition @returns {(thing: Thing) => boolean} */
function valueTest(condition) {
  const { sign, property } = condition
  if (sign === 'is null') return (thing) => !thing.place(property)
  if (sign === 'is not null') return (thing) => !!thing.place(property)
  // This one alone finds those without a value, too.
  if (sign === 'not in') return ((is) => (thing) => !is(thing))(valueTest({ ...condition, sign: 'in' }))
  const isList = !!kindOf(property.type).of && !isBytes(property.type)
  if (elementOf(property).size && !isBytes(property.type)) {
    const is = numberTest(condition)
    const isHere = isPlain(property, sign) ? (value) => is(own(value, property, sign)) : is
    if (isList) return (thing) => (thing.numbers(property) ?? []).some(isHere)
    return (thing) => {
      const value = thing.number(property)
      return value !== null && isHere(value)
    }
  }
  const is = lineTest(condition)
  if (isList) return (thing) => (thing.lines(property) ?? []).some(is)
  return (thing) => {
    const line = thing.line(property)
    return line !== null && is(line)
  }
}

// --- What is nearest ------------------------------------------------------------------------------------------------------------------

const { fround } = Math
/** A sum as it comes out of numbers of four bytes, as on a phone. */
const summed = (one, other, of) => one.reduce((sum, value, i) => fround(sum + fround(of(value, other[i]))), 0)
const product = (one, other) => summed(one, other, (a, b) => a * b)
const turns = (degrees) => (degrees * Math.PI) / 180
/** In kilometers. */
const EARTH = 6371
/** Something small for a number above zero, however great it is. */
function stepOf(value) {
  const power = Math.floor(Math.log2(value))
  return (power + value / 2 ** power - 1) / 256
}
/** How far two places are from each other, by the number of the way to reckon that. */
const DISTANCES = {
  1: (one, other) => summed(one, other, (a, b) => fround(a - b) ** 2),
  2(one, other) {
    const size = Math.sqrt(product(one, one)) * Math.sqrt(product(other, other))
    return size ? Math.max(0, Math.min(1 - fround(product(one, other) / size), 2)) : 2
  },
  // Both should have the length of one. What comes of others is odd, but that is what a phone says.
  3(one, other) {
    const near = product(one, other)
    return near > 2 ? 2 : Math.max(0, 1 - near)
  },
  6([north, east], [northOf, eastOf]) {
    const [a, b] = [turns(north), turns(northOf)]
    const half = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(turns(eastOf - east) / 2) ** 2
    return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(half)))
  },
  10(one, other) {
    const near = product(one, other)
    if (!near) return 1
    return near > 0 ? 0.5 - stepOf(near) : 1.5 + stepOf(-near)
  },
}
/** How far it is from one list of numbers to the other. @param {number} way @param {number[]} one @param {number[]} other */
export const distance = (way, one, other) => fround(DISTANCES[way]?.(one, other) ?? NaN)
/** The same as a number between zero, that is very far, and one. @param {number} way @param {number} far */
export function relevance(way, far) {
  if (way === 1) return fround(far <= 0 ? 1 : far ? 0.5 - stepOf(far) : 0)
  return way === 6 ? NaN : fround(Math.min(1, Math.max(0, 1 - far / 2)))
}
/** The nearest objects and how far they are. One with fewer numbers than the others is not found. @param {Condition} condition @param {Iterable<Thing>} things @returns {Map<number, number>} */
function nearest({ property, values, most }, things) {
  const { size, distance: way } = property.near
  const count = Math.min(size, values.length)
  const far = []
  for (const thing of things) {
    const place = thing.numbers(property)
    if (place && place.length >= size) far.push([thing.id, distance(way, place.slice(0, count), values)])
  }
  return new Map(far.sort(([a, one], [b, other]) => one - other || a - b).slice(0, most))
}

// --- Words ----------------------------------------------------------------------------------------------------------------------------

/** So many bytes of a line are shown. */
const SHOWN = 10
const plainWords = (value) => String(value < 2 ** 64 ? BigInt(value) : 2n ** 64n - 1n)
function numberWords(value, property) {
  if (elementOf(property).isWhole) return plainWords(value)
  if (!Number.isFinite(value)) return String(value).replace('Infinity', 'inf').replace('NaN', 'nan')
  return `${Object.is(value, -0) ? '-' : ''}${Math.abs(value) < 1e21 ? value.toFixed(6) : `${BigInt(value)}.000000`}`
}
function lineWords(line, { type }) {
  if (!isBytes(type)) return `"${textOf(line)}"`
  const shown = [...line.subarray(0, SHOWN)].map((one) => one.toString(16).toUpperCase().padStart(2, '0')).join('')
  return `byte[${line.length}]${shown ? `{0x${shown}}` : '""'}`
}
/** What a condition is, in the words of the database. @param {Condition} condition @returns {string} */
function words(condition) {
  const { sign, property, values, isExact, most, parts } = condition
  if (parts) return `(${parts.map(words).join(`\n ${sign} `)})`
  if (sign === 'count') return `Has ${values[0]} related objects via ${property.name}`
  if (sign === NEAR) return `${property.name} ${sign} ${values.length} dims, ${plainWords(most)} max`
  const isNumber = elementOf(property).size && !isBytes(property.type)
  // It has them in the order in which it finds them, and that is mostly the other way round.
  const all = [...new Map(values.map((one) => [isNumber ? one : letters(isExact ? one : lowered(one)), one])).values()].reverse()
  const said = (one) => (isNumber ? numberWords(one, property) : lineWords(one, property))
  const how = `${property.name} ${sign}`
  if (sign.startsWith('is ')) return how
  if (sign === 'between') return `${how} ${said(Math.min(...values))} and ${said(Math.max(...values))}`
  if (isNumber) return sign.endsWith('in') ? `${how} [${all.map(said).join('|')}]` : `${how} ${said(values[0])}`
  const loose = isExact || isBytes(property.type) ? how : `${how}(i)`
  return sign === 'in' ? `${loose} [${all.map((one) => said(isExact ? one : lowered(one))).join(', ')}]` : `${loose} ${said(values[0])}`
}

// --- What is looked for ---------------------------------------------------------------------------------------------------------------

/** So many times more there have to be of all objects than of those that an index has found. Then only these are looked at. */
const MORE = 8
/** @typedef {{ level: Level, property?: Property, relation?: Relation, isBack: boolean }} Link what the objects lead to, or what leads to them, and is asked for more */

/** What is asked of one kind of objects, and of others that they lead to. */
export class Level {
  /** In the order in which the app has told them, those that are parts of others too. @type {Condition[]} */
  conditions = []
  /** @type {Link[]} */
  links = []
  /** What has gone wrong in the building of this, if anything. @type {Wrong | undefined} */
  wrong

  /** @param {Base} base @param {Entity} entity */
  constructor(base, entity) {
    this.base = base
    this.entity = entity
  }
  /** Another one that may be given other values. */
  copy() {
    const next = new Level(this.base, this.entity)
    const made = new Map(this.conditions.map((one) => [one, { ...one, values: [...one.values] }]))
    next.conditions = [...made.values()]
    for (const one of next.conditions) one.parts &&= one.parts.map((part) => made.get(part))
    next.links = this.links.map((link) => ({ ...link, level: link.level.copy() }))
    return next
  }

  property(id) {
    const found = this.entity.properties.find((one) => one.id === id)
    if (!found) throw new Wrong(CODE.ARGUMENT, `Property ID ${id} not found in entity ${this.entity.name}`)
    return found
  }
  /** The same for what hangs on this, too. A phone looks no deeper than that, and then asks for the rest. */
  get trouble() {
    return (this.wrong ??= this.links.find(({ level }) => level.wrong)?.level.wrong)
  }
  /** One on numbers. Those of a list are not looked at closely, those of the others have to go into the property. @returns {number} the number of the condition, by which the app puts several together */
  numbers(id, sign, values) {
    const property = this.property(id)
    return this.conditions.push({ sign, property, values: values.map((value) => (sign.endsWith('in') ? cut : exact)(value, property, sign)) })
  }
  /** One on texts or other lines of bytes. */
  lines = (id, sign, values, isExact = true) => this.conditions.push({ sign, property: this.property(id), values, isExact })
  none = (id, isNone) => this.conditions.push({ sign: isNone ? 'is null' : 'is not null', property: this.property(id), values: [] })
  near(id, values, most) {
    const property = this.property(id)
    if (!property.near) throw new Wrong(CODE.ARGUMENT, `Property "${property.name}" of ${this.entity.name} is expected to have an HNSW index`)
    return this.conditions.push({ sign: NEAR, property, values, most })
  }
  /** So many others lead to an object by this property. */
  count(from, id, count) {
    const entity = this.base.entity(from)
    return this.conditions.push({ sign: 'count', from: entity, property: entity.properties.find((one) => one.id === id), values: [count] })
  }
  /** @param {boolean} isAll @param {number[]} numbers */
  together(isAll, numbers) {
    const parts = numbers.map((number) => this.conditions[number - 1])
    if (parts.includes(undefined)) throw new Wrong(CODE.OTHER, 'Condition unavailable in builder')
    return this.conditions.push({ sign: isAll ? 'AND' : 'OR', values: [], parts })
  }
  call(alias) {
    const last = this.conditions.at(-1)
    if (!last) throw new Wrong(CODE.STATE, 'State condition failed: "builder->lastCondition_" (L505)')
    if (last.sign === 'count') throw new Wrong(CODE.STATE, 'State condition failed: "condition.withProperty()" (L507)')
    last.alias = alias
  }
  /** Asks something of what the objects lead to. @param {{ entity: number, property?: Property, relation?: Relation, isBack: boolean }} way @returns {Level} */
  lead({ entity, ...way }) {
    const level = new Level(this.base, this.base.entity(entity))
    this.links.push({ ...way, level })
    return level
  }

  /** Those that are no parts of others. All of them have to fit. */
  get roots() {
    const parts = new Set(this.conditions.flatMap(({ parts }) => parts ?? []))
    return this.conditions.filter((one) => !parts.has(one))
  }
  /** What finds out whether an object fits. @param {Condition} condition @param {Tables} tables @param {Map<Condition, Map<number, number>>} near what is nearest, for those conditions that count */
  #test(condition, tables, near) {
    const { sign, property, values, parts, from } = condition
    if (parts) {
      const all = parts.map((one) => this.#test(one, tables, near))
      return sign === 'AND' ? (thing) => all.every((is) => is(thing)) : (thing) => all.some((is) => is(thing))
    }
    // Within a choice a phone takes what is nearest for true, whatever it is.
    if (sign === NEAR) return ((found) => (thing) => !found || found.has(thing.id))(near.get(condition))
    if (sign === 'count') {
      const { table } = from.places.find((place) => place.property === property)
      return ({ id }) => idsAt(tables[table], id).length === values[0]
    }
    return valueTest(condition)
  }
  #placeOf = (property) => this.entity.places.find((one) => one.property === property)
  /** The ids of all objects that can fit a condition, where an index has them. @param {Condition} condition @param {Tables} tables @returns {number[] | null} */
  #indexed({ sign, property, values, isExact = true }, tables) {
    if (!/^(==|in)$/.test(sign) || !isExact || isPlain(property, sign)) return null
    if (property === this.entity.own) return values
    const place = this.#placeOf(property)
    // One that leads to nobody is in no index.
    if (!place || (property.target && values.includes(0))) return null
    // In its index a phone never finds a number below zero that has one or two bytes.
    if (kindOf(property.type).size < 4 && values[0] < 0) return []
    return values.flatMap((value) => idsAt(tables[place.table], typeof value === 'number' ? value : letters(value)))
  }
  /** @param {Link} link @param {Tables} tables @returns {{ is(thing: Thing): boolean, ids: number[] | null }} whether an object leads to what is asked for, and which ones can */
  #leads({ level, property, relation, isBack }, tables) {
    const others = level.find(tables).things
    if (property && !isBack) {
      const all = new Set(others.map(({ id }) => id))
      const isLittle = all.size * MORE < tables[this.entity.table].size
      return { is: (thing) => all.has(thing.number(property)), ids: isLittle ? [...all].flatMap((id) => idsAt(tables[this.#placeOf(property).table], id)) : null }
    }
    const ids = others.flatMap((other) => (relation ? idsAt(tables[isBack ? relation.there : relation.back], other.id) : other.number(property)))
    const all = new Set(ids)
    return { is: (thing) => all.has(thing.id), ids }
  }
  /** All that fit, by their ids, and how far they are when that has been asked. @param {Tables} tables @returns {{ things: Thing[], scores: Map<number, number> | null }} */
  find(tables) {
    const { roots } = this
    const sure = []
    for (const one of [...roots]) {
      const inner = (condition) => (condition.sign === 'AND' ? condition.parts.forEach(inner) : sure.push(condition))
      inner(one)
    }
    const all = tables[this.entity.table]
    const nears = sure.filter(({ sign }) => sign === NEAR)
    // Since the sixth edition the first of them only looks among the objects that fit all the rest. Before, those that are the nearest of all had to fit the rest.
    const last = this.base.edition > 5 ? nears.shift() : undefined
    const near = new Map(nears.map((one) => [one, nearest(one, all)]))
    const leads = this.links.map((link) => this.#leads(link, tables))
    const tests = [...roots.map((one) => this.#test(one, tables, near)), ...leads.map(({ is }) => is)]
    const [few] = [...sure.map((one) => this.#indexed(one, tables)), ...leads.map(({ ids }) => ids)].filter((ids) => ids && ids.length * MORE < all.size).sort((one, other) => one.length - other.length)
    const those = few ? [...new Set(few)].sort((one, other) => one - other).flatMap((id) => all.get({ id }) ?? []) : all
    const things = []
    for (const thing of those) if (tests.every((is) => is(thing))) things.push(thing)
    if (!last) return { things, scores: [...near.values()].at(-1) ?? null }
    const scores = nearest(last, things)
    return { things: things.filter(({ id }) => scores.has(id)), scores }
  }

  /** All levels from this one on, in the order in which the database goes through them. @returns {Generator<Level>} */
  *through() {
    yield this
    for (const { level } of this.links) yield* level.through()
  }
  /** What is asked, in the words of the database. */
  words(depth = 0) {
    const { roots } = this
    const own = roots.length > 1 ? words({ sign: 'AND', values: [], parts: roots }) : roots.length ? words(roots[0]) : 'TRUE'
    const links = this.links.map(({ level, property, relation, isBack }) => {
      const way = relation ? `standalone Relation ${relation.id} (${relation.name}) (from entity ${relation.source} to ${relation.target})` : property.name
      return `\n${'|'.repeat(depth + 1)} ${isBack ? 'Backlink' : 'Link'} ${level.entity.name} via ${way} with conditions: ${level.words(depth + 1)}`
    })
    return own + links.join('')
  }
}

/** How an order may be asked for. */
const [DOWN, CASE, PLAIN, LAST, ZERO] = [1, 2, 4, 8, 16]
const [LEAST, MOST] = [{ 4: 1.1754943508222875e-38, 8: 2.2250738585072014e-308 }, { 4: 3.4028234663852886e38, 8: Number.MAX_VALUE }]
/** The least or the greatest number that a property may have. It is what stands for none in an order. Before the sixth edition of the database that was the least one above zero where a number has a fraction. */
function edge({ size, isWhole }, isSigned, isMost, edition) {
  if (!isWhole) return isMost ? MOST[size] : edition > 5 ? -MOST[size] : LEAST[size]
  if (isSigned) return isMost ? 2 ** (8 * size - 1) - 1 : -(2 ** (8 * size - 1))
  return isMost ? 2 ** (8 * size) - 1 : 0
}
/** @param {Thing[]} things @param {{ property: Property, flags: number }} order @param {number} edition */
function sorted(things, { property, flags }, edition) {
  const kind = kindOf(property.type)
  const turn = flags & DOWN ? -1 : 1
  const compare = (one, other) => (one < other ? -turn : one > other ? turn : 0)
  if (kind.name === 'String') {
    const edge = flags & LAST ? 1 : -1
    const lines = things.map((thing) => {
      const line = thing.line(property)
      return { thing, key: line && letters(flags & CASE ? line : lowered(line)) }
    })
    return lines.sort(({ key: one }, { key: other }) => (one === null || other === null ? edge * ((one === null) - (other === null)) : compare(one, other))).map(({ thing }) => thing)
  }
  const isSigned = !(flags & PLAIN) && !has(property, FLAG.UNSIGNED) && kind.name !== 'Bool'
  const none = flags & ZERO ? 0 : edge(kind, isSigned, flags & LAST, edition)
  const lines = things.map((thing) => {
    const value = thing.number(property)
    return { thing, isNone: value === null, key: value === null ? none : Number.isNaN(value) ? Infinity : isSigned || !kind.isWhole ? value : unsigned(value, kind.size) }
  })
  const nones = flags & ZERO ? [] : lines.filter(({ isNone }) => isNone)
  const rest = nones.length ? lines.filter(({ isNone }) => !isNone) : lines
  return (flags & LAST ? [...rest, ...nones] : [...nones, ...rest]).sort(({ key: one }, { key: other }) => compare(one, other)).map(({ thing }) => thing)
}

const misfit = () => new Wrong(CODE.ARGUMENT, 'Parameter type does not match with condition')

/** What is known by now of what an app looks for. It may be given other values, and asked again and again. */
export class Query {
  offset = 0
  /** None when it is 0. */
  limit = 0

  /** @param {Level} level @param {{ property: Property, flags: number }[]} orders */
  constructor(level, orders) {
    this.level = level
    this.orders = orders
    for (const { property, flags } of orders.toReversed()) {
      const { name, size } = kindOf(property.type)
      if ((!size && name !== 'String') || name === 'Relation') throw new Wrong(CODE.OTHER, `Order: Unsupported type for property ${property.name}`)
      if (!size && flags & ZERO) throw new Wrong(CODE.ARGUMENT, 'NULLS_ZERO order flag is not supported for strings')
      if (flags & LAST && flags & ZERO) throw new Wrong(CODE.ARGUMENT, 'Only one of the NULLS order flags may be used')
    }
    const called = [...level.through()].flatMap(({ conditions }) => conditions.flatMap(({ alias }) => alias ?? []))
    const twice = called.find((alias, i) => called.indexOf(alias) < i)
    if (twice !== undefined) throw new Wrong(CODE.ARGUMENT, `Query parameter alias is not unique: ${twice}`)
  }
  copy() {
    return Object.assign(new Query(this.level.copy(), this.orders), { offset: this.offset, limit: this.limit })
  }

  #part(all) {
    if (this.offset < 0) throw new Wrong(CODE.OVERFLOW, 'Numeric overflow: 18446744073709551615 + 18446744073709551615')
    return all.slice(this.offset, this.limit > 0 ? this.offset + this.limit : undefined)
  }
  /** @param {Tables} tables @returns {Thing[]} */
  find(tables) {
    const { things } = this.level.find(tables)
    return this.#part(this.orders.reduceRight((all, order) => sorted(all, order, this.level.base.edition), things))
  }
  /** What is nearest comes first. @param {Tables} tables @returns {{ thing: Thing, score: number }[]} */
  scored(tables) {
    const { things, scores } = this.level.find(tables)
    if (!scores) return []
    return this.#part(things.map((thing) => ({ thing, score: scores.get(thing.id) })).sort((one, other) => one.score - other.score || one.thing.id - other.thing.id))
  }
  count(tables) {
    if (this.offset) throw new Wrong(CODE.OTHER, 'Query offset is not supported by count() at this moment.')
    const { length } = this.level.find(tables).things
    return this.limit > 0 ? Math.min(length, this.limit) : length
  }
  /** What is asked, for something that is only done with all that is found. @param {string} what */
  whole(what) {
    if (this.offset || this.limit) throw new Wrong(CODE.STATE, `Query limit/offset are not supported by ${what}() at this moment.`)
    return this.level
  }

  /** The condition that is given other values: the first one on a property, or the one that the app calls so. @param {{ entity?: number, property?: number, alias?: string }} which */
  #which({ entity, property, alias }) {
    for (const { entity: kind, conditions } of this.level.through()) {
      const found = conditions.find((one) => (alias === undefined ? kind.id === entity && !one.from && one.property?.id === property : one.alias === alias))
      if (found) return found
    }
    throw new Wrong(CODE.ARGUMENT, alias === undefined ? `Query condition not found for entity ${entity} property ${property}` : `Parameter alias unavailable: ${alias}`)
  }
  /** A whole number. For what is nearest it is how many are looked for. This is the only one that is looked at closely. */
  setNumber(which, value) {
    const condition = this.#which(which)
    if (condition.sign === NEAR) condition.most = unsigned(value, 8)
    else this.setNumbers(which, [value], 0, exact)
  }
  /** One number, two that others lie between, or a list. @param {object} which @param {number[]} values @param {number} [size] how many bytes each number of a list has */
  setNumbers(which, values, size = 0, as = cut) {
    const condition = this.#which(which)
    const { sign, property } = condition
    const kind = elementOf(property)
    if (!kind.size) throw new Wrong(CODE.ARGUMENT, `Property type expected to be a scalar or a scalar vector: ${inWords(property)}`)
    const count = sign.endsWith('in') ? 0 : sign === 'between' ? 2 : 1
    if (count !== (size ? 0 : values.length) || sign.startsWith('is ') || sign === NEAR || isBytes(property.type)) throw misfit()
    if (size && size !== kind.size) throw new Wrong(CODE.ARGUMENT, `The given integer values are of size ${size} but the condition expects values of size ${kind.size}`)
    condition.values = values.map((value) => as(value, property, sign))
  }
  /** @param {object} which @param {Uint8Array} value */
  setText(which, value) {
    const condition = this.#which(which)
    const { sign, property } = condition
    if (elementOf(property).name !== 'String' || sign === 'in' || sign.startsWith('is ')) throw new Wrong(CODE.ARGUMENT, `Property condition does not expect parameter of type string (op: ${sign.replace('not in', 'in')})`)
    condition.values = [value]
  }
  /** What goes only for properties of one type. @param {object} which @param {string} type @param {(sign: string) => boolean} isFit */
  #setFor(which, type, isFit, values) {
    const condition = this.#which(which)
    const { sign, property } = condition
    const { name } = kindOf(property.type)
    if (name !== type) throw new Wrong(CODE.KIND, `Wrong query parameter type. Property "${property.name}" is of type ${name}, but we expected a property of type ${type} in this context.`)
    if (!isFit(sign)) throw misfit()
    condition.values = values
  }
  setTexts = (which, values) => this.#setFor(which, 'String', (sign) => sign === 'in', values)
  setBytes = (which, value) => this.#setFor(which, 'ByteVector', (sign) => !sign.startsWith('is '), [value])
  setPlace = (which, values) => this.#setFor(which, 'FloatVector', (sign) => sign === NEAR, values)

  describe() {
    const { level } = this
    // Each group counts as a condition too, also the one that nobody has written.
    const count = level.conditions.length + (level.roots.length > 1)
    // What comes last stands first, and that goes for what comes of each link too. A phone looks for all of them among the properties of the first kind.
    const seen = ({ conditions, links }) => [...new Set([...conditions.flatMap(({ sign, property }) => (property && sign !== 'count' ? property : [])), ...links.flatMap((link) => seen(link.level))])].reverse()
    const names = seen(level).map(({ id }) => level.entity.properties.find((one) => one.id === id)?.name ?? id)
    const { length } = level.links
    return `Query for entity ${level.entity.name} with ${count || 1} conditions${names.length ? ` with properties ${names.join(', ')}` : ''}${length ? ` with ${length} links` : ''}`
  }
}

/** Adds numbers up as the database does (by Neumaier): what is small is not lost beside something great that goes again. */
function added(all) {
  let [sum, rest] = [0, 0]
  for (const one of all) {
    const next = sum + one
    rest += Math.abs(sum) < Math.abs(one) ? one - next + sum : sum - next + one
    sum = next
  }
  return Number.isFinite(rest) ? sum + rest : sum
}

/** What is reckoned of one property of all that a query finds. */
export class Reckoned {
  isOnce = false
  isExact = true

  /** @param {Query} query @param {Property} property */
  constructor(query, property) {
    this.query = query
    this.property = property
  }
  /** All values. One that is the same as another comes only once when that is asked for. @param {Tables} tables @param {any} [none] what stands where there is no value */
  values(tables, none = null) {
    const { property, isOnce, isExact } = this
    const isText = !kindOf(property.type).size
    const all = this.query.level.find(tables).things.map((thing) => (isText ? thing.line(property) : thing.number(property)) ?? none).filter((value) => value !== null)
    if (!isOnce) return all
    const once = new Map()
    for (const value of all) {
      const key = isText ? letters(isExact ? value : lowered(value)) : value
      if (!once.has(key)) once.set(key, value)
    }
    return [...once.values()].reverse()
  }
  /** @param {Tables} tables */
  #numbers(tables) {
    const { property } = this
    const { size } = kindOf(property.type)
    const isPlain = has(property, FLAG.UNSIGNED)
    return this.values(tables).map((value) => (isPlain ? unsigned(value, size) : value))
  }
  /** The least or the greatest one. What is no number is passed over. */
  edge(tables, isMost) {
    const all = this.#numbers(tables)
    const numbers = all.filter((value) => !Number.isNaN(value))
    const value = numbers.length ? numbers.reduce((best, one) => (isMost ? one > best : one < best) ? one : best) : kindOf(this.property.type).isWhole ? 0 : NaN
    return { value, count: all.length }
  }
  /** Adding up what objects lead to is refused. @param {string} [why] */
  #addable(why = '') {
    const { property } = this
    if (kindOf(property.type).name === 'Relation') throw new Wrong(CODE.STATE, `Cannot calculate sum. ${why}This operation is not supported for ${inWords(property)}`)
  }
  sum(tables) {
    const all = this.#numbers(tables)
    this.#addable('This function is for integer types only. ')
    const { property } = this
    const isSafe = !kindOf(property.type).isWhole || Number.isSafeInteger(all.reduce((sum, one) => sum + Math.abs(one), 0))
    if (isSafe) return { value: added(all), count: all.length }
    // Beyond 2^53 a page has only the nearest whole numbers, and adding those one by one goes astray. Only those of eight bytes come here.
    const isPlain = has(property, FLAG.UNSIGNED)
    let sum = 0n
    for (const thing of this.query.level.find(tables).things) {
      const at = thing.place(property)
      const one = at ? thing.view[isPlain ? 'getBigUint64' : 'getBigInt64'](at, true) : 0n
      if (isPlain && sum + one >= 2n ** 64n) throw new Wrong(CODE.OVERFLOW, `Numeric overflow: ${sum} + ${one}`)
      sum += one
    }
    if (BigInt.asIntN(64, sum) !== sum) throw new Wrong(CODE.OVERFLOW, `Numeric overflow: ${isPlain ? `${sum} conversion to signed int 64` : `${BigInt.asUintN(64, sum)} high: ${BigInt.asUintN(64, sum >> 64n)}`}`)
    return { value: Number(sum), count: all.length }
  }
  middle(tables) {
    const all = this.#numbers(tables)
    this.#addable()
    return { value: all.length ? added(all) / all.length : NaN, count: all.length }
  }
}
