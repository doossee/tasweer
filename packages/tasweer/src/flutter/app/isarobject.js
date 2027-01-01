// An object of the database isar, see isarbase.js. The app writes it by itself as a line of bytes: how long its first part is, in that part each number at the place of its property and for longer values the
// place where they begin, and after it those longer values. What reads, compares and sums them here does it as the database of a phone does, down to the order of its bytes.
import { FIRST, LAST, readLong, writeLong } from './longs.js'
import { xxh3 } from './xxh3.js'

/** What goes wrong. Apps show these words and look into them, so they are those of the database of a phone. */
export class Wrong extends Error {}
export const illegal = (message) => new Wrong(`IllegalArg: ${message}.`)

/**
 * @typedef {object} Property
 * @property {string} name
 * @property {string} type
 * @property {number} at its place in the bytes
 * @property {number} [target] the kind of the objects that lie in it, by its number
 */

/** What is a number there: how many bytes it takes, and what stands for none. */
const NUMBERS = {
  Bool: { size: 1, none: 0, read: (view, at) => view.getUint8(at), write: (view, at, value) => view.setUint8(at, value) },
  Byte: { size: 1, none: 0, read: (view, at) => view.getUint8(at), write: (view, at, value) => view.setUint8(at, value) },
  Int: { size: 4, none: -(2 ** 31), read: (view, at) => view.getInt32(at, true), write: (view, at, value) => view.setInt32(at, value, true) },
  Float: { size: 4, none: NaN, read: (view, at) => view.getFloat32(at, true), write: (view, at, value) => view.setFloat32(at, value, true) },
  Long: { size: 8, none: FIRST, read: readLong, write: writeLong },
  Double: { size: 8, none: NaN, read: (view, at) => view.getFloat64(at, true), write: (view, at, value) => view.setFloat64(at, value, true) },
}
/** The places of longer values, and how long they are. */
const PLACE = 3
const MOST_FLOAT = 3.4028234663852886e38
/** Texts are in an index with so many of their bytes. */
const LONGEST = 1024

export const sizeOf = (type) => NUMBERS[type]?.size ?? PLACE
/** What a list is made of. */
export const elementOf = (type) => (type.endsWith('List') ? type.slice(0, -4) : null)
/** The database keeps a time as a number. */
export const kindOf = (type) => type.replace('DateTime', 'Long')
export const isNumber = (type) => type in NUMBERS
/** The nearest number that has room in four bytes. */
export const asFloat = (value) => (Number.isFinite(value) ? Math.fround(Math.max(-MOST_FLOAT, Math.min(value, MOST_FLOAT))) : value)

/** The number that the database has for a name out of its sum, as the code of the app has it there: a page knows the great ones only nearly. */
const asId = (sum) => Math.min(Number(BigInt.asIntN(64, sum)), LAST)
export const idOf = (name) => asId(xxh3(bytesOf(name)))
/** The one of a link: the same name may be there from both sides. @param {string} from the collection that has it */
export const idOfLink = (from, name, isBack) => asId(xxh3(bytesOf(name), xxh3(bytesOf(from), isBack ? 1n : 0n)))

const writer = new TextEncoder()
const reader = new TextDecoder('utf-8', { ignoreBOM: true })
export const textOf = (bytes) => reader.decode(bytes)
export const bytesOf = (text) => writer.encode(text)
/** A text in small letters. Most have none of those outside of English. */
export function lowered(bytes) {
  if (bytes.some((one) => one > 127)) return bytesOf(textOf(bytes).toLowerCase())
  return bytes.map((one) => (one > 64 && one < 91 ? one + 32 : one))
}

export class Thing {
  /**
   * @param {DataView} view
   * @param {number} [from] where it begins: it may lie inside of another one
   */
  constructor(view, from = 0) {
    this.view = view
    this.from = from
    this.size = view.getUint16(from, true)
  }
  /** @param {Uint8Array} bytes */
  static of = (bytes) => new Thing(new DataView(bytes.buffer, bytes.byteOffset, bytes.length))

  #count(at) {
    return this.view.getUint16(at, true) | (this.view.getUint8(at + 2) << 16)
  }
  #bytes(from, size) {
    return new Uint8Array(this.view.buffer, this.view.byteOffset + from, size)
  }
  /** Where a longer value begins, and its length: in bytes, for a list in its elements. An object that was written before there was such a property has none. */
  place(at) {
    const to = at < this.size ? this.#count(this.from + at) : 0
    return to ? { from: this.from + to + PLACE, count: this.#count(this.from + to) } : null
  }
  /** A number, the bytes of a text, an object or a list of those. @param {Property} property */
  value({ type, at }) {
    const number = NUMBERS[type]
    if (number) return at < this.size ? number.read(this.view, this.from + at) : number.none
    const place = this.place(at)
    if (!place) return null
    const { from, count } = place
    if (type === 'String') return this.#bytes(from, count)
    if (type === 'Object') return new Thing(this.view, from)
    const kind = elementOf(type)
    const element = NUMBERS[kind]
    if (element) return Array.from({ length: count }, (_, i) => element.read(this.view, from + i * element.size))
    let next = from + count * PLACE
    return Array.from({ length: count }, (_, i) => {
      // One more than it has, for there are empty ones too.
      const size = this.#count(from + i * PLACE) - 1
      if (size < 0) return null
      next += size
      return kind === 'String' ? this.#bytes(next - size, size) : new Thing(this.view, next - size)
    })
  }
  /** The bytes of a text or of a list of numbers, as they lie there. @param {Property} property */
  raw({ type, at }) {
    const place = this.place(at)
    return place && this.#bytes(place.from, place.count * (NUMBERS[elementOf(type)]?.size ?? 1))
  }
  /** Whether nothing is there. Of a byte nobody can say that. @param {Property} property */
  lacks(property) {
    const { type } = property
    if (type === 'Byte') return false
    if (!NUMBERS[type]) return !this.place(property.at)
    const value = this.value(property)
    return Number.isNaN(value) || value === NUMBERS[type].none
  }
}

/** Which of two lines of bytes comes first. */
export function inBytes(one, other) {
  const count = Math.min(one.length, other.length)
  for (let i = 0; i < count; i++) if (one[i] !== other[i]) return one[i] - other[i]
  return one.length - other.length
}
/** What is no number, which stands for nothing, comes before all of them, and the zero below zero before the other one. */
const inNumbers = (one, other) => one - other || Number.isNaN(other) - Number.isNaN(one) || Object.is(other, -0) - Object.is(one, -0)
/** Which of two values comes first. Nothing comes before all, and of objects none does. */
export function inOrder(type) {
  if (NUMBERS[type]) return inNumbers
  return type === 'String' ? (one, other) => (one && other ? inBytes(one, other) : Number(!!one) - Number(!!other)) : () => 0
}

const spare = new DataView(new ArrayBuffer(8))
/** One letter for each byte, so that the order of two is that of their letters. */
function letters(bytes) {
  let all = ''
  for (let i = 0; i < bytes.length; i += LONGEST) all += String.fromCharCode(...bytes.subarray(i, i + LONGEST))
  return all
}
const spared = (size) => letters(new Uint8Array(spare.buffer, 0, size))
/** What a broken number is in an index: from the least to the greatest, and before all what is none. */
function broken(value, size) {
  if (Number.isNaN(value)) spare.setBigUint64(0, 0n)
  else if (size === 4) spare.setFloat32(0, value)
  else spare.setFloat64(0, value)
  const head = spare.getInt32(0)
  if (head < 0) for (let at = 0; at < size; at += 4) spare.setInt32(at, ~spare.getInt32(at))
  else if (!Number.isNaN(value)) spare.setInt32(0, head | (1 << 31))
  return spared(size)
}
/** What values are in an index. */
export const KEYS = {
  Bool: (value) => String.fromCharCode(value),
  Byte: (value) => String.fromCharCode(value),
  Int(value) {
    spare.setInt32(0, value ^ (1 << 31))
    return spared(4)
  },
  Float: (value) => broken(asFloat(value), 4),
  Long(value) {
    writeLong(spare, 0, value, false)
    spare.setUint8(0, spare.getUint8(0) ^ 128)
    return spared(8)
  },
  Double: (value) => broken(value, 8),
  /** @param {Uint8Array | null} value */
  String(value, isExact) {
    if (!value) return '\0'
    const bytes = isExact ? value : lowered(value)
    if (bytes.length < LONGEST) return letters(bytes) || '\x01'
    spare.setBigUint64(0, xxh3(bytes), true)
    return letters(bytes.subarray(0, LONGEST)) + spared(8)
  },
}
/** What a sum is in an index. */
export function keyOfSum(sum) {
  spare.setBigUint64(0, sum)
  return spared(8)
}
/** The sum of a text goes on from the one of what came before it. Where there is no text, nothing is added. */
export const sumOfText = (bytes, isExact, before = 0n) => (bytes ? xxh3(isExact ? bytes : lowered(bytes), before) : before)
export const sumOfTexts = (list, isExact, before = 0n) => (list ?? []).reduce((sum, bytes) => sumOfText(bytes, isExact, sum), before)
/** @param {Thing} thing @param {Property} property */
function sumOf(thing, property, isExact) {
  if (property.type === 'StringList') return sumOfTexts(thing.value(property), isExact)
  const raw = thing.raw(property)
  if (property.type === 'String') return sumOfText(raw, isExact)
  return raw ? xxh3(raw) : 0n
}
/**
 * The places of an object in an index: one, or one for each element of a list.
 * @param {Thing} thing
 * @param {{ property: Property, how: string, isExact: boolean }[]} parts
 * @param {boolean} isEach
 */
export function keysOf(thing, parts, isEach) {
  if (!isEach) return [parts.map(({ property, how, isExact }) => (how === 'Hash' ? keyOfSum(sumOf(thing, property, isExact)) : KEYS[property.type](thing.value(property), isExact))).join('')]
  const [{ property, how, isExact }] = parts
  return (thing.value(property) ?? []).map((value) => (how === 'HashElements' ? keyOfSum(sumOfText(value, isExact)) : KEYS[elementOf(property.type)](value, isExact)))
}
/** A number in words that no other one has. */
const exact = (value) => (Object.is(value, -0) ? '-0' : String(value))
/** What tells objects with other values of a property apart. Where there is none nothing is added, so some that are not the same are taken for that, as on a phone. */
export function marksOf(thing, property, isExact) {
  const { type } = property
  if (NUMBERS[type]) return [exact(thing.value(property))]
  const values = type === 'StringList' ? (thing.value(property) ?? []) : [thing.raw(property)]
  return values.flatMap((bytes) => (bytes ? letters(isExact || !type.startsWith('String') ? bytes : lowered(bytes)) : []))
}

export const notJson = () => new Wrong('Invalid JSON.')
const isIn = (value, from, to) => Number.isInteger(value) && value >= from && value <= to
/** What JSON may have for a value, and what it is here. */
const FROM_JSON = {
  Bool: (value) => (typeof value === 'boolean' ? 1 + value : undefined),
  Byte: (value) => (isIn(value, 0, 255) ? value : undefined),
  Int: (value) => (isIn(value, -(2 ** 31), 2 ** 31 - 1) ? value : undefined),
  Float: (value) => (typeof value === 'number' && Math.abs(value) <= MOST_FLOAT ? value : undefined),
  Long: (value) => (Number.isInteger(value) ? value : undefined),
  Double: (value) => (typeof value === 'number' ? value : undefined),
  String: (value) => (typeof value === 'string' ? bytesOf(value) : undefined),
}
function read(kind, value, more) {
  if (value === null || value === undefined) return NUMBERS[kind]?.none ?? null
  const made = kind === 'Object' ? fromJson(value, ...more) : FROM_JSON[kind](value)
  if (made === undefined) throw notJson()
  return made
}
/**
 * The bytes of an object that came as JSON.
 * @param {any} json
 * @param {Property[]} properties
 * @param {Map<number, Property[]>} inner the kinds of objects that lie in others
 * @returns {Uint8Array}
 */
export function fromJson(json, properties, inner) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw notJson()
  const size = firstPart(properties)
  const parts = []
  let end = size
  const add = (bytes) => {
    parts.push([end, bytes])
    end += bytes.length
  }
  const counted = (count) => Uint8Array.of(count, count >> 8, count >> 16)
  const head = new DataView(new ArrayBuffer(Math.max(size, 2)))
  head.setUint16(0, size, true)
  const point = (at) => new Uint8Array(head.buffer).set(counted(end), at)
  for (const { name, type, at, target } of properties) {
    const value = Object.hasOwn(json, name) ? json[name] : null
    const more = [inner.get(target) ?? [], inner]
    if (NUMBERS[type]) {
      NUMBERS[type].write(head, at, read(type, value, more))
      continue
    }
    if (value === null) continue
    const kind = elementOf(type)
    if (!kind) {
      const bytes = read(type, value, more)
      point(at)
      add(counted(bytes.length))
      add(bytes)
      continue
    }
    if (!Array.isArray(value)) throw notJson()
    const items = value.map((one) => read(kind, one, more))
    point(at)
    add(counted(items.length))
    if (NUMBERS[kind]) {
      const all = new DataView(new ArrayBuffer(items.length * NUMBERS[kind].size))
      items.forEach((one, i) => NUMBERS[kind].write(all, i * NUMBERS[kind].size, one))
      add(new Uint8Array(all.buffer))
      continue
    }
    for (const one of items) add(counted(one ? one.length + 1 : 0))
    for (const one of items) if (one) add(one)
  }
  const bytes = new Uint8Array(Math.max(end, 2))
  bytes.set(new Uint8Array(head.buffer))
  for (const [from, part] of parts) bytes.set(part, from)
  return bytes
}
/** How long the first part of such an object is. */
export const firstPart = (properties) => properties.reduce((most, { at, type }) => Math.max(most, at + sizeOf(type)), 0)

/** A broken number is one in JSON as well, also when nothing is behind its point. Very big and very small ones are written in short, by another measure than that of a page. */
const pointed = (value) => {
  const short = value.toExponential()
  const places = Number(short.slice(short.indexOf('e') + 1))
  if (places < -5 || places > 15) return short
  const text = exact(value)
  return text.includes('.') ? text : `${text}.0`
}
const TO_JSON = {
  Bool: (value) => (value ? String(value === 2) : 'null'),
  Byte: String,
  Int: String,
  Long: String,
  Float: (value) => (Number.isFinite(value) ? pointed(value) : 'null'),
  Double: (value) => (Number.isFinite(value) ? pointed(value) : 'null'),
  String: (value) => JSON.stringify(textOf(value)),
}
const isNone = (kind, value) => value === null || Number.isNaN(value) || (kind !== 'Byte' && value === NUMBERS[kind]?.none)
/**
 * An object as JSON.
 * @param {Thing} thing
 * @param {Property[]} properties
 * @param {Map<number, Property[]>} inner
 * @param {[string, string][]} [more] what else it has, as JSON
 */
export function toJson(thing, properties, inner, more = []) {
  const all = new Map(properties.map((property) => {
    const { name, type, target } = property
    const said = (kind, value) => {
      if (isNone(kind, value)) return 'null'
      return kind === 'Object' ? toJson(value, inner.get(target), inner) : TO_JSON[kind](value)
    }
    const value = thing.value(property)
    return [name, Array.isArray(value) ? `[${value.map((one) => said(elementOf(type), one))}]` : said(type, value)]
  }))
  for (const [name, value] of more) all.set(name, value)
  const names = [...all.keys()].map((name) => [name, bytesOf(name)]).sort(([, one], [, other]) => inBytes(one, other))
  return `{${names.map(([name]) => `${JSON.stringify(name)}:${all.get(name)}`)}}`
}
