// The files of the app, its databases among them. Much of what an app asks of its phone it wants to know at once, so they are in the memory of the page. A moment after a change they are in
// the browser as well, and from there they come when the page is opened again, as on a phone.

const NAME = 'tasweer-phone'
const STORE = 'files'
/** What is known of all of them together comes before the first of them. */
const HEAD = 0
/** A file is kept in parts of this size, and only those that have changed are written again. */
const PART = 1 << 16
/** So many parts are read at a time. */
const MANY = 500
/**
 * After a change it waits so long for the next ones, in milliseconds. When there is much to write it waits longer: the app has four fifths of the time for itself. How long the browser then writes does not hold the app up,
 * and does not count: who opens the page again finds what was changed a moment ago.
 */
const SOON = 20
const SHARE = 4
/** So long the browser may think about giving out what it has. */
const PATIENCE = 5000

/** @typedef {{ bytes: Uint8Array, size: number, at: number, touched: Set<number> }} Kept a file. `bytes` may be longer than it is, for it to grow, and `touched` are its parts that have changed */

/** @returns {Kept} */
export const empty = () => ({ bytes: new Uint8Array(0), size: 0, at: Date.now(), touched: new Set() })
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
/** @returns {Promise<any>} */
const told = (asked) => new Promise((done, failed) => Object.assign(asked, { onsuccess: () => done(asked.result), onerror: () => failed(asked.error) }))
/** All that there is of a file, or its parts from this one on. */
const partsOf = (path, first) => IDBKeyRange.bound(first === undefined ? [path] : [path, first], [path, []])

export class Shelf {
  /** By their places. A folder is one with a slash at the end. @type {Map<string, Kept>} */
  #all = new Map()
  /** What the browser has at each place: that file, or one that was there before it, and the number of its parts. @type {Map<string, { one: Kept, parts: number }>} */
  #there = new Map()
  #find
  /** @type {IDBDatabase | null} */
  #db = null
  /** Whoever writes gives a new name to what is there then. This is the last one that the page has seen. */
  #name
  /** Another page has written since, and a person has not come back to this one. */
  #isLate = false
  #isChanged = false
  /** @type {Promise<void> | null} */
  #writing = null
  /** When a person has last done something in the app. */
  #used = 0

  /** @param {(path: string) => Uint8Array | null} [find] looks for one that is not here: a person may have picked it */
  constructor(find = () => null) {
    this.#find = find
  }

  /** @returns {Kept | undefined} */
  known(path) {
    const bytes = this.#all.has(path) ? null : this.#find(path)
    if (bytes) this.write(path, bytes)
    return this.#all.get(path)
  }
  /** Below zero when there is no such file. */
  size(path) {
    return this.known(path)?.size ?? -1
  }
  read(path, from = 0, to = Infinity) {
    const one = this.known(path)
    return one ? one.bytes.slice(from, Math.min(to, one.size)) : null
  }
  since(path) {
    return this.#all.get(path)?.at ?? 0
  }
  names() {
    return [...this.#all.keys()]
  }

  /** Who has a file open goes on with the same one. @returns {Kept} */
  write(path, bytes = new Uint8Array(0)) {
    const one = this.#all.get(path) ?? empty()
    Object.assign(one, { bytes, size: bytes.length, at: Date.now() })
    this.#all.set(path, one)
    this.#touch(one, 0, one.size)
    return one
  }
  /** Puts some of it at a place in the file. */
  put(path, at, part) {
    this.putIn(this.known(path), at, part)
  }
  putIn(one, at, part) {
    const [was, size] = [one.size, Math.max(one.size, at + part.length)]
    if (size > one.bytes.length) {
      const next = new Uint8Array(Math.max(size, one.bytes.length * 2))
      next.set(one.bytes.subarray(0, was))
      one.bytes = next
    }
    one.bytes.set(part, at)
    Object.assign(one, { size, at: Date.now() })
    // What lies between its old end and this is new as well.
    this.#touch(one, Math.min(was, at), at + part.length)
  }
  /** Makes it as long as that. */
  cut(path, size) {
    this.cutOff(this.known(path), size)
  }
  cutOff(one, size) {
    const next = new Uint8Array(size)
    const was = Math.min(size, one.size)
    next.set(one.bytes.subarray(0, was))
    Object.assign(one, { bytes: next, size, at: Date.now() })
    this.#touch(one, was, size)
  }
  /** Who has it open keeps it all the same. */
  move(path, to) {
    const one = this.known(path)
    if (path === to || !one) return
    this.#all.delete(path)
    this.#all.set(to, one)
    this.#change()
  }
  drop(path) {
    if (this.#all.delete(path)) this.#change()
  }

  #touch(one, from, to) {
    for (let i = Math.floor(from / PART); i <= Math.floor(Math.max(from, to - 1) / PART); i++) one.touched.add(i)
    this.#change()
  }
  #change() {
    this.#isChanged = true
    if (this.#db && !this.#isLate) this.#writing ??= this.#follow()
  }

  /** Brings what was here the last time, and keeps what comes from now on. Where the browser does not let it, the files are there for as long as the page is. */
  async open(name = NAME) {
    const asked = indexedDB.open(name, 1)
    asked.onupgradeneeded = () => asked.result.createObjectStore(STORE)
    const db = await Promise.race([told(asked), wait(PATIENCE)])
    if (!db) throw new Error('the browser does not answer')
    try {
      await this.#read(db.transaction(STORE).objectStore(STORE))
    } catch (error) {
      // A part of them is worse than none.
      this.#all.clear()
      this.#there.clear()
      db.close()
      throw error
    }
    this.#db = db
    // Somebody wants all of this to be gone.
    db.onversionchange = db.onclose = () => this.#close()
  }
  #close() {
    this.#db?.close()
    this.#db = null
  }
  async #read(store) {
    for (let last = null, isMore = true; isMore; ) {
      const rest = last && IDBKeyRange.lowerBound(last, true)
      const [places, parts] = await Promise.all([told(store.getAllKeys(rest, MANY)), told(store.getAll(rest, MANY))])
      places.forEach((place, i) => (place === HEAD ? (this.#name = parts[i].name) : this.#take(place, parts[i])))
      last = places.at(-1)
      isMore = places.length === MANY
    }
  }
  /** A file comes before its parts. */
  #take([path, i], part) {
    if (i !== undefined) return void this.#all.get(path)?.bytes.set(part, i * PART)
    const one = { bytes: new Uint8Array(part.size), size: part.size, at: part.at, touched: new Set() }
    this.#all.set(path, one)
    this.#there.set(path, { one, parts: Math.ceil(one.size / PART) })
  }

  /** A person does something in the app. */
  use() {
    this.#used = Date.now()
    if (!this.#isLate) return
    this.#isLate = false
    this.#change()
  }
  /** Resolves when the browser has all that is new here. */
  async settled() {
    await this.#writing
  }

  async #follow() {
    for (let pause = SOON; this.#db && this.#isChanged && !this.#isLate; ) {
      await wait(pause)
      this.#isChanged = false
      let spent = 0
      try {
        spent = await this.#save()
      } catch (error) {
        // There is no room left, or the browser does not want to any more. The app goes on, and its next page begins with what was there before.
        console.warn(`Tasweer cannot keep the files of the app: ${error?.message}`)
        this.#close()
      }
      pause = Math.max(SOON, SHARE * spent)
    }
    this.#writing = null
  }
  /**
   * Writes what has changed. The same app may be open in another page, with files that have become others there. Half of a database from here and half from there is no database, so when that one has written since,
   * nothing of this is kept. But once a person comes back to this page it is this one that counts, with all that it has. Resolves with the time that the app could do nothing else meanwhile.
   */
  async #save() {
    const work = this.#db.transaction(STORE, 'readwrite', { durability: 'relaxed' })
    const store = work.objectStore(STORE)
    let spent = 0
    const write = async () => {
      const head = await told(store.get(HEAD))
      if (head && head.name !== this.#name) {
        if (this.#used <= head.at) return (this.#isLate = true)
        store.clear()
        this.#there.clear()
      }
      this.#name = Math.random()
      store.put({ name: this.#name, at: Date.now() }, HEAD)
      const from = performance.now()
      this.#put(store)
      spent = performance.now() - from
    }
    await Promise.all([new Promise((done, failed) => Object.assign(work, { oncomplete: done, onabort: () => failed(work.error) })), write()])
    return spent
  }
  #put(store) {
    for (const path of [...this.#there.keys()].filter((path) => !this.#all.has(path))) {
      store.delete(partsOf(path))
      this.#there.delete(path)
    }
    for (const [path, one] of this.#all) {
      const was = this.#there.get(path)
      const isSame = was?.one === one
      if (isSame && !one.touched.size) continue
      const parts = Math.ceil(one.size / PART)
      store.put({ size: one.size, at: one.at }, [path])
      for (const i of isSame ? one.touched : Array(parts).keys()) if (i < parts) store.put(one.bytes.slice(i * PART, Math.min((i + 1) * PART, one.size)), [path, i])
      if (was && was.parts > parts) store.delete(partsOf(path, parts))
      one.touched.clear()
      this.#there.set(path, { one, parts })
    }
  }
}
