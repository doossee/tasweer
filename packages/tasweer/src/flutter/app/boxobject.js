// An object of the database objectbox, see boxbase.js. The app writes it by itself as a table of FlatBuffers: that has a list of places, one for each property by its number, and what has no place there has no value.
// What reads and compares these values here does it as the database of a phone does, where that is odd too.
import { readLong, writeLong } from './longs.js'

/** What goes wrong. The package makes an error of its own for each of these numbers, and apps show the words, so both are those of the database of a phone. */
export class Wrong extends Error {
  /** @param {number} code @param {string} message */
  constructor(code, message) {
    super(message)
    this.code = code
  }
}
export const CODE = { MISSING: 404, STATE: 10001, ARGUMENT: 10002, OVERFLOW: 10004, OTHER: 10098, STORAGE: 10199, UNIQUE: 10201, KIND: 10203, UNKNOWN: 10211 }

/**
 * @typedef {object} Kind
 * @property {string} name what the database calls it
 * @property {number} [size] how many bytes a number takes
 * @property {(view: DataView, at: number) => number} [read]
 * @property {boolean} [isWhole]
 * @property {Kind} [of] what a list is made of
 */
/** @returns {Kind} */
const whole = (name, size, read) => ({ name, size, read, isWhole: true })
const LONG = whole('Long', 8, readLong)
const KINDS = {
  1: whole('Bool', 1, (view, at) => view.getInt8(at)),
  2: whole('Byte', 1, (view, at) => view.getInt8(at)),
  3: whole('Short', 2, (view, at) => view.getInt16(at, true)),
  4: whole('Char', 2, (view, at) => view.getInt16(at, true)),
  5: whole('Int', 4, (view, at) => view.getInt32(at, true)),
  6: LONG,
  7: { name: 'Float', size: 4, read: (view, at) => view.getFloat32(at, true) },
  8: { name: 'Double', size: 8, read: (view, at) => view.getFloat64(at, true) },
  9: { name: 'String' },
  10: { ...LONG, name: 'Date' },
  11: { ...LONG, name: 'Relation' },
  12: { ...LONG, name: 'DateNano' },
  13: { name: 'Flex' },
}
for (const at of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]) KINDS[at < 11 ? at + 21 : 32] = { name: `${KINDS[at].name}Vector`, of: KINDS[at] }
/** What is no kind of its own here may still lie in an object. @returns {Kind} */
export const kindOf = (type) => KINDS[type] ?? { name: 'Unknown' }
/** Lines of bytes, which are compared as such. */
export const isBytes = (type) => type === 13 || type === 23

/** What the makers of an app have said of a property. */
export const FLAG = { ID: 1, INDEXED: 8, UNIQUE: 32, ASSIGNABLE: 128, UNSIGNED: 8192, REPLACE: 32768 }
/**
 * @typedef {object} Property
 * @property {number} id
 * @property {number} uid
 * @property {string} name
 * @property {number} type
 * @property {number} flags
 * @property {number} [target] the kind of objects that it leads to
 * @property {{ size: number, distance: number }} [near] what the nearest ones are found by
 */
export const has = ({ flags }, flag) => (flags & flag) !== 0
/** @param {Property} property */
export const inWords = ({ id, name, type }) => `Property ${name} (${id}, ${kindOf(type).name})`

export class Thing {
  #root
  #list
  #size
  /** @param {number} id @param {Uint8Array} bytes */
  constructor(id, bytes) {
    this.id = id
    this.bytes = bytes
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
    this.#root = this.view.getUint32(0, true)
    this.#list = this.#root - this.view.getInt32(this.#root, true)
    this.#size = this.view.getUint16(this.#list, true)
  }

  /** Where the value of a property is, or 0 when it has none. @param {Property} property */
  place({ id }) {
    const at = 2 + 2 * id
    const step = at < this.#size ? this.view.getUint16(this.#list + at, true) : 0
    return step && this.#root + step
  }
  /** It has no value from now on. @param {Property} property */
  forget({ id }) {
    const at = 2 + 2 * id
    if (at < this.#size) this.view.setUint16(this.#list + at, 0, true)
  }
  /** Where something longer begins that this place leads to, and how many parts it has. */
  #part(at) {
    const from = at + this.view.getUint32(at, true)
    return { from: from + 4, count: this.view.getUint32(from, true) }
  }
  #bytes(at) {
    const { from, count } = this.#part(at)
    return this.bytes.subarray(from, from + count)
  }
  /** @param {Property} property @returns {number | null} */
  number(property) {
    const at = this.place(property)
    return at ? kindOf(property.type).read(this.view, at) : null
  }
  /** A text, or another line of bytes. @returns {Uint8Array | null} */
  line(property) {
    const at = this.place(property)
    return at ? this.#bytes(at) : null
  }
  /** @returns {number[] | null} */
  numbers(property) {
    const at = this.place(property)
    if (!at) return null
    const { of } = kindOf(property.type)
    const { from, count } = this.#part(at)
    return Array.from({ length: count }, (_, i) => of.read(this.view, from + i * of.size))
  }
  /** @returns {Uint8Array[] | null} */
  lines(property) {
    const at = this.place(property)
    if (!at) return null
    const { from, count } = this.#part(at)
    return Array.from({ length: count }, (_, i) => this.#bytes(from + 4 * i))
  }
}
/** Puts a number of eight bytes in the place of the one that is there. @param {Thing} thing */
export function change(thing, property, value) {
  const at = thing.place(property)
  if (at) writeLong(thing.view, at, value)
}

/** What a number is when its first bit is no sign. It is asked of each object, so it is not reckoned with more than is needed. */
export const unsigned = (value, size) => (value < 0 ? value + 2 ** (8 * size) : value)

const SMALL = (one) => (one > 64 && one < 91 ? one + 32 : one)
/** A text in small letters. Those outside of English stay as they are. @param {Uint8Array} bytes */
export const lowered = (bytes) => bytes.map(SMALL)
