// The file that a database is kept in, see isarbase.js and boxbase.js. It has all that has been done to it, one thing after another: so a change only goes to its end, and nothing before that is written again.
// When it has become twice as long by that, it is written anew with what is still there. A phone has another kind of file, and only its own engine can read that one.
import { bytesOf, textOf } from './bytes.js'

/** What has been done, by its first byte. Each store of objects has a number, and so has each link. */
export const DONE = { SCHEMA: 0, PUT: 1, DROP: 2, LINK: 3, UNLINK: 4, CLEAR: 5 }
const { SCHEMA, PUT, DROP, LINK, UNLINK, CLEAR } = DONE
/** So much is never too much, in bytes. */
const LITTLE = 1 << 20
/** What the file takes for an object beside its bytes, and for where a link goes to. */
const [PUT_SIZE, LINK_SIZE] = [15, 19]

/** Writes one thing after another. */
class Pen {
  #bytes = new Uint8Array(1 << 12)
  #view = new DataView(this.#bytes.buffer)
  #at = 0

  /** Makes room for so many bytes, and lets them be written there. */
  #put(size, write) {
    const from = this.#at
    this.#at += size
    if (this.#at > this.#bytes.length) {
      const next = new Uint8Array(Math.max(this.#at, this.#bytes.length * 2))
      next.set(this.#bytes)
      this.#bytes = next
      this.#view = new DataView(next.buffer)
    }
    write(from)
  }
  byte = (value) => this.#put(1, (at) => this.#view.setUint8(at, value))
  store = (value) => this.#put(2, (at) => this.#view.setUint16(at, value))
  count = (value) => this.#put(4, (at) => this.#view.setUint32(at, value))
  id = (value) => this.#put(8, (at) => this.#view.setFloat64(at, value))
  bytes = (bytes) => this.#put(bytes.length, (at) => this.#bytes.set(bytes, at))
  /** @returns {Uint8Array} */
  done = () => this.#bytes.slice(0, this.#at)
}
/** @typedef {[what: number, store: any, id?: number, more?: any]} Change */
/** @param {Iterable<Change>} changes */
function written(pen, changes) {
  for (const [what, store, id, more] of changes) {
    pen.byte(what)
    if (what === SCHEMA) {
      const bytes = bytesOf(JSON.stringify(store))
      pen.count(bytes.length)
      pen.bytes(bytes)
      continue
    }
    pen.store(store)
    if (what !== CLEAR) pen.id(id)
    if (what === LINK || what === UNLINK) pen.id(more)
    if (what !== PUT) continue
    pen.count(more.length)
    pen.bytes(more)
  }
  return pen.done()
}

/** What is there after all that has been done. @param {Uint8Array} bytes @param {number} at where that begins */
function read(bytes, at) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  /** For objects their bytes by their ids, and for links all that they go to by what they begin at. @type {Map<number, any>[]} */
  const stores = []
  let schema = null
  const count = () => view.getUint32((at += 4) - 4)
  const id = () => view.getFloat64((at += 8) - 8)
  const part = (size) => bytes.subarray((at += size) - size, at)
  while (at < bytes.length) {
    const what = bytes[at++]
    if (what === SCHEMA) {
      schema = JSON.parse(textOf(part(count())))
      continue
    }
    const store = (stores[view.getUint16((at += 2) - 2)] ??= new Map())
    if (what === CLEAR) store.clear()
    else if (what === PUT) store.set(id(), part(count()))
    else if (what === DROP) store.delete(id())
    else {
      const from = id()
      if (!store.has(from)) store.set(from, new Set())
      if (what === LINK) store.get(from).add(id())
      else store.get(from).delete(id())
    }
  }
  return { schema, stores }
}
/** How long a file with only what is there would be, more or less. */
function sizeOf(stores) {
  let size = 0
  for (const store of stores) for (const one of store?.values() ?? []) size += one instanceof Set ? one.size * LINK_SIZE : one.length + PUT_SIZE
  return size
}

export class Book {
  #files
  #path
  #head
  #strange
  /** Who has a file open goes on with it, also when its name is gone. */
  #file
  /** How long it was when there was nothing in it that is of no use. */
  #size = 0

  /**
   * @param {import('./shelf.js').Shelf} files
   * @param {string} path
   * @param {object} about
   * @param {string} about.head the line that the file begins with
   * @param {() => Error} about.strange what goes wrong when it begins with something else
   */
  constructor(files, path, { head, strange }) {
    this.#files = files
    this.#path = path
    this.#head = bytesOf(head)
    this.#strange = strange
    this.#file = files.known(path)
  }

  /** What was there the last time, if anything was. */
  read() {
    if (!this.#file?.size) return null
    const bytes = this.#file.bytes.subarray(0, this.#file.size)
    if (this.#head.some((one, i) => bytes[i] !== one)) throw this.#strange()
    const was = read(bytes, this.#head.length)
    this.#size = sizeOf(was.stores)
    return was
  }
  /** All that there is, as such a file. @param {Iterable<Change>} all */
  whole(all) {
    const pen = new Pen()
    pen.bytes(this.#head)
    return written(pen, all)
  }
  /** Writes the file anew. @param {Iterable<Change>} all */
  write(all) {
    const bytes = this.whole(all)
    this.#size = bytes.length
    this.#file ??= this.#files.write(this.#path)
    this.#files.cutOff(this.#file, 0)
    this.#files.putIn(this.#file, 0, bytes)
  }
  /** @param {Iterable<Change>} changes @param {() => Iterable<Change>} all */
  add(changes, all) {
    const bytes = written(new Pen(), changes)
    if (this.#file.size + bytes.length > 2 * this.#size + LITTLE) this.write(all())
    else this.#files.putIn(this.#file, this.#file.size, bytes)
  }
}
