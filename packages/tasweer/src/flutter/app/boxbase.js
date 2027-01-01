// The database objectbox, for an app that is made for phones and runs in a page. On a phone it is an engine in C++ that the package of it calls by itself, and there is none for browsers that it could call. This one
// keeps the same objects and relations, says the same when something goes wrong, and lies in a file of the app: see objectbox.js for how the package asks it, boxquery.js for how something is looked for, and
// book.js for the file. All of it is in the memory of the page, in tables that nobody changes who only reads.
import { Book, DONE } from './book.js'
import { refusal } from './boxmodel.js'
import { change, CODE, FLAG, has, kindOf, Thing, Wrong } from './boxobject.js'
import { letters } from './bytes.js'
import { Sorted } from './sorted.js'

/** @typedef {import('./boxobject.js').Property} Property */
/** @typedef {Sorted<any>[]} Tables all tables of the database as they are for whoever asks */

const { SCHEMA, PUT, DROP, LINK, UNLINK } = DONE
/** How an object may be put: in any case, only when there is none with its id, or only when there is one. */
const MODE = { ANY: 1, INSERT: 2, UPDATE: 3 }
/** What is put a moment later is put by no thread of the app. */
const QUEUE = -1
/** What a new object has for an id, as the numbers of a phone have it. */
export const isNew = (id) => id === 0 || id === -1

const byId = (one, other) => one.id - other.id
/** Lines of an index: what somebody looks for, and the object that has it. Relations are such lines as well, in both directions. */
const byKey = (one, other) => (one.key < other.key ? -1 : one.key > other.key ? 1 : one.id - other.id)
/** The ids of all that have this in an index. @param {Sorted<{ key: number | string, id: number }>} table @returns {number[]} */
export function idsAt(table, key) {
  const ids = []
  table.forward((line) => line.key < key, (line) => line.key === key && !!ids.push(line.id))
  return ids
}
/** What an object has in the index of a property. One that leads to nobody has nothing there. @param {Thing} thing @param {Property} property */
function keyOf(thing, property) {
  const value = kindOf(property.type).size ? thing.number(property) : thing.line(property)
  if (value === null || (property.target && !value)) return null
  return typeof value === 'number' ? value : letters(value)
}

/**
 * A kind of objects.
 * @typedef {object} Entity
 * @property {number} id
 * @property {string} name
 * @property {Property[]} properties
 * @property {Property} own the one with the id
 * @property {boolean} isAssignable whether the app may give ids by itself
 * @property {number} last the highest id that there has been
 * @property {number} table the number of the table with the objects
 * @property {number} store its number in the file
 * @property {{ property: Property, table: number, isUnique: boolean, isReplacing: boolean }[]} places its indexes
 */
/** @typedef {{ id: number, name: string, source: number, target: number, there: number, back: number, store: number }} Relation the objects that one leads to, and those that lead to it */

/** All that is done until the outermost transaction ends. Those inside of it count only when that one does. */
class Transaction {
  #own = new Set()
  /** @type {import('./book.js').Change[]} */
  changes = []
  /** The kinds of objects that have changed, in the order in which that began. @type {Set<number>} */
  touched = new Set()
  /** Something inside of it has gone wrong, and nothing of it is kept. */
  isLost = false
  /** How many go on, each inside of the one before. */
  depth = 0

  /** @param {number} number @param {Tables} tables @param {boolean} isWriting @param {number} thread */
  constructor(number, tables, isWriting, thread) {
    this.number = number
    this.thread = thread
    this.tables = isWriting ? [...tables] : tables
    this.isWriting = isWriting
  }
  /** A table to write into. */
  own(at) {
    if (!this.#own.has(at)) this.tables[at] = this.tables[at].copy()
    this.#own.add(at)
    return this.tables[at]
  }
}

export class Base {
  /** How often it is open. */
  users = 1
  /** @type {Tables} */
  tables = []
  /** @type {Entity[]} */
  entities = []
  /** @type {Relation[]} */
  relations = []
  /** Who wants to know of changes: of one kind of objects, or of all. @type {{ entity?: number, hear: (touched: number[]) => void }[]} */
  watching = []
  /** Those that go on now, by the threads that have begun them. One of them may read for as long as it likes while another one writes. @type {Map<number, Transaction>} */
  #going = new Map()
  #count = 0
  #book
  /** Objects that are put a moment later. @type {{ entity: Entity, bytes: Uint8Array, mode: number, id: number, hear?: (wrong: string | null) => void }[]} */
  #queue = []
  #timer

  /**
   * Opens a database, or makes one.
   * @param {import('./shelf.js').Shelf} files
   * @param {{ id: number, dir: string, model: import('./boxmodel.js').Told, thread: () => number, edition: number }} about `edition` is the one that the package goes with: some things are others since the sixth
   */
  constructor(files, { id, dir, model, thread, edition }) {
    Object.assign(this, { id, dir, thread, edition })
    this.model = model
    this.#book = new Book(files, `${dir}/data.mdb`, { head: 'Tasweer: objectbox 1\n', strange: () => new Wrong(CODE.STORAGE, 'Tasweer cannot read a database file that was made on a phone') })
    const was = this.#book.read()
    const wrong = was && refusal(was.schema, model)
    if (wrong) console.warn(`The model of the database in ${dir} does not go with what is there, and a phone would not open it: ${wrong}. Tasweer keeps what goes with it.`)
    this.#make(was)
    if (JSON.stringify(was?.schema) !== JSON.stringify(model)) this.#book.write(this.all())
    for (const path of [`${dir}/`, `${dir}/lock.mdb`]) files.known(path) ?? files.write(path)
  }

  /** The numbers of objects and of relations in the file. */
  static #stores = { entity: ({ id }) => 2 * id, relation: ({ id }) => 2 * id + 1 }
  /** Makes all tables with what was there. */
  #make(was) {
    const add = (lines, compare) => this.tables.push(Sorted.of(compare, lines.sort(compare))) - 1
    for (const { id, uid, name, properties, relations } of this.model.entities) {
      const before = was?.schema.entities.find((one) => one.uid === uid)
      const held = before && was.stores[Base.#stores.entity(before)]
      const things = [...(held ?? [])].map(([id, bytes]) => new Thing(id, bytes))
      // What another property has left at the place of one is of no use to that.
      for (const old of before?.properties ?? []) if (properties.some((one) => one.id === old.id && (one.uid !== old.uid || one.type !== old.type))) for (const thing of things) thing.forget(old)
      const own = properties.find((one) => has(one, FLAG.ID))
      const indexed = properties.filter((one) => one.target || ((has(one, FLAG.INDEXED) || has(one, FLAG.UNIQUE)) && !one.near))
      const places = indexed.map((property) => ({
        property, isUnique: has(property, FLAG.UNIQUE), isReplacing: has(property, FLAG.REPLACE),
        table: add(things.map((thing) => ({ key: keyOf(thing, property), id: thing.id })).filter(({ key }) => key !== null), byKey),
      }))
      const table = add(things, byId)
      this.entities.push({ id, name, properties, own, isAssignable: has(own, FLAG.ASSIGNABLE), last: this.tables[table].last()?.id ?? 0, table, store: Base.#stores.entity({ id }), places })
      for (const relation of relations) {
        const old = before?.relations.find((one) => one.uid === relation.uid && one.target === relation.target)
        const store = Base.#stores.relation(relation)
        const ends = [...((old && was.stores[store]) ?? [])].flatMap(([from, all]) => [...all].map((to) => [from, to]))
        const [there, back] = [ends, ends.map(([from, to]) => [to, from])].map((lines) => add(lines.map(([key, id]) => ({ key, id })), byKey))
        this.relations.push({ id: relation.id, name: relation.name, source: id, target: relation.target, there, back, store })
      }
    }
  }
  /** @returns {Generator<import('./book.js').Change>} all that there is, as if it had just been done */
  *all() {
    yield [SCHEMA, this.model]
    for (const { table, store } of this.entities) for (const { id, bytes } of this.tables[table]) yield [PUT, store, id, bytes]
    for (const { there, store } of this.relations) for (const { key, id } of this.tables[there]) yield [LINK, store, key, id]
  }

  /** @returns {Entity} */
  entity(id) {
    const found = this.entities.find((one) => one.id === id)
    if (!found) throw new Wrong(CODE.ARGUMENT, `Entity type ID not found in schema: ${id}`)
    return found
  }
  /** One that goes from objects of this kind to others. */
  relation(id, { id: source, name }) {
    const found = this.relations.find((one) => one.id === id && one.source === source)
    if (!found) throw new Wrong(CODE.STATE, `No relation for relation ID ${id} in Entity ${name} (${source})`)
    return found
  }

  // --- Transactions -------------------------------------------------------------------------------------------------------------------

  /** Begins one, within the one that goes on in the same thread when there is any. */
  begin(isWriting, thread = this.thread()) {
    const around = this.#going.get(thread)
    if (isWriting && around && !around.isWriting) throw new Wrong(CODE.STATE, 'Cannot start a write transaction inside a read only transaction')
    const all = around ?? new Transaction(++this.#count, this.tables, isWriting, thread)
    this.#going.set(thread, all)
    all.depth++
    return { all, isWriting }
  }
  /** Ends the one that has begun last. @param {{ all: Transaction, isWriting: boolean }} one */
  end({ all, isWriting }, isKept) {
    if (isWriting && !isKept) all.isLost = true
    if (--all.depth) return
    this.#going.delete(all.thread)
    if (!all.isWriting || all.isLost) return
    this.tables = all.tables
    if (all.changes.length) this.#book.add(all.changes, () => this.all())
    for (const { entity, hear } of [...this.watching]) if (entity === undefined ? all.touched.size : all.touched.has(entity)) hear([...all.touched])
  }
  /** Does something in a transaction of its own. @template T @param {boolean} isWriting @param {(all: Transaction) => T} run @param {number} [thread] @returns {T} */
  within(isWriting, run, thread) {
    const one = this.begin(isWriting, thread)
    let isKept = false
    try {
      if (one.all.isLost) throw new Wrong(CODE.STATE, `TX is not active anymore: #${one.all.number}`)
      const made = run(one.all)
      isKept = true
      return made
    } finally {
      this.end(one, isKept)
    }
  }

  // --- Objects ------------------------------------------------------------------------------------------------------------------------

  /** The id that an object is put with. Once given, it is never given again. @param {Entity} entity @param {number} told the one that the object has */
  idFor(entity, told, isUpdate = false) {
    if (told === 0) return ++entity.last
    if (told > 0 && (told <= entity.last || (entity.isAssignable && !isUpdate))) return (entity.last = Math.max(entity.last, told)) && told
    throw new Wrong(isUpdate ? CODE.UNKNOWN : CODE.ARGUMENT, `ID is higher or equal to internal ID sequence: ${BigInt.asUintN(64, BigInt(told))} (vs. ${entity.last + 1}). Use ID 0 (zero) to insert new objects.`)
  }
  /** The same for an object that comes as its bytes. */
  #idIn(entity, bytes, mode) {
    const told = new Thing(0, bytes).number(entity.own) ?? 0
    if (isNew(told) && mode === MODE.UPDATE) throw new Wrong(CODE.ARGUMENT, 'Putting object failed because ID is not set (zero) for object to update')
    return this.idFor(entity, isNew(told) ? 0 : told, mode === MODE.UPDATE)
  }
  /**
   * Puts an object. What does not go is found out before anything has been changed.
   * @param {Transaction} all
   * @param {Entity} entity
   * @param {Uint8Array} bytes
   * @param {number} mode
   * @returns {number} its id, or 0 when there is one with that id already, or none, and the mode is against it
   */
  put(all, entity, bytes, mode = MODE.ANY, id = this.#idIn(entity, bytes, mode)) {
    const was = all.tables[entity.table].get({ id })
    if (mode === MODE.INSERT ? was : mode === MODE.UPDATE && !was) return 0
    const thing = new Thing(id, bytes)
    change(thing, entity.own, id)
    const away = []
    for (const { property, table, isUnique, isReplacing } of entity.places) {
      const key = isUnique ? keyOf(thing, property) : null
      // There may be as many empty texts as one likes.
      const other = key === null || key === '' ? undefined : idsAt(all.tables[table], key).find((one) => one !== id)
      if (other === undefined) continue
      if (!isReplacing) throw new Wrong(CODE.UNIQUE, `Unique constraint for ${entity.name}.${property.name} would be violated by putting object with ID ${id} because same property value already exists in object with ID ${other}`)
      away.push(other)
    }
    for (const other of away) this.remove(all, entity, other)
    this.#write(all, entity, was, thing)
    return id
  }
  /** Puts one in the place of another. @param {Thing | undefined} was */
  #write(all, entity, was, thing) {
    this.#index(all, entity, was, thing)
    all.own(entity.table).put(thing)
    all.changes.push([PUT, entity.store, thing.id, thing.bytes])
    all.touched.add(entity.id)
  }
  /** @param {Thing | undefined} was @param {Thing | undefined} now */
  #index(all, entity, was, now) {
    for (const { property, table } of entity.places) {
      const [before, after] = [was, now].map((thing) => (thing ? keyOf(thing, property) : null))
      if (before === after) continue
      if (before !== null) all.own(table).drop({ key: before, id: was.id })
      if (after !== null) all.own(table).put({ key: after, id: now.id })
    }
  }
  /** Takes an object away, with all that leads to it. @param {Transaction} all @param {Entity} entity @returns {boolean} whether it was there */
  remove(all, entity, id) {
    if (!all.tables[entity.table].get({ id })) return false
    this.#free(all, entity, id)
    this.#drop(all, entity, id)
    return true
  }
  /** Nobody leads to an object any more, and it to nobody. @param {number} [id] when there is none, that goes for all of its kind, and for those that are not there as well */
  #free(all, entity, id) {
    const lines = (at) => (id === undefined ? [...all.tables[at]] : idsAt(all.tables[at], id).map((other) => ({ key: id, id: other })))
    for (const other of this.entities) {
      for (const { property, table } of other.places) {
        if (property.target !== entity.id) continue
        for (const { id: from } of lines(table)) {
          const was = all.tables[other.table].get({ id: from })
          const thing = new Thing(from, was.bytes.slice())
          change(thing, property, 0)
          this.#write(all, other, was, thing)
        }
      }
    }
    for (const relation of this.relations) {
      if (relation.source === entity.id) for (const { key, id: to } of lines(relation.there)) this.unlink(all, relation, key, to)
      if (relation.target === entity.id) for (const { key, id: from } of lines(relation.back)) this.unlink(all, relation, from, key)
    }
  }
  #drop(all, entity, id) {
    this.#index(all, entity, all.tables[entity.table].get({ id }), undefined)
    all.own(entity.table).drop({ id })
    all.changes.push([DROP, entity.store, id])
    all.touched.add(entity.id)
  }
  /** @returns {number} how many there were */
  removeAll(all, entity) {
    const ids = [...all.tables[entity.table]].map(({ id }) => id)
    this.#free(all, entity)
    for (const id of ids) this.#drop(all, entity, id)
    // A phone says that something has changed here when there was nothing, too.
    all.touched.add(entity.id)
    return ids.length
  }
  /** @param {Transaction} all @param {Relation} relation */
  link(all, { there, back, store }, from, to) {
    if (all.tables[there].get({ key: from, id: to })) return
    all.own(there).put({ key: from, id: to })
    all.own(back).put({ key: to, id: from })
    all.changes.push([LINK, store, from, to])
  }
  /** @param {Transaction} all @param {Relation} relation @returns {boolean} whether there was such a one */
  unlink(all, { there, back, store }, from, to) {
    if (!all.own(there).drop({ key: from, id: to })) return false
    all.own(back).drop({ key: to, id: from })
    all.changes.push([UNLINK, store, from, to])
    return true
  }

  // --- What is put a moment later -----------------------------------------------------------------------------------------------------

  /** Puts an object as soon as the app has time for that. @param {(wrong: string | null) => void} [hear] @returns {number} the id that it has then */
  later(entity, bytes, mode, hear) {
    const id = this.#idIn(entity, bytes, mode)
    this.#queue.push({ entity, bytes, mode, id, hear })
    this.#timer ??= setTimeout(() => this.settle())
    return id
  }
  /** Puts all that waits. One that does not go is left out. @returns {boolean} whether nothing waits any more */
  settle() {
    if ([...this.#going.values()].some(({ isWriting }) => isWriting)) return false
    clearTimeout(this.#timer)
    this.#timer = undefined
    const all = this.#queue.splice(0)
    if (!all.length) return true
    const said = this.within(true, (going) => all.map(({ entity, bytes, mode, id }) => {
      try {
        if (this.put(going, entity, bytes, mode, id)) return null
        return mode === MODE.INSERT ? "Can't insert - object with the given ID already exists" : "Can't update - object with the given ID not found"
      } catch (wrong) {
        return wrong.message
      }
    }), QUEUE)
    all.forEach(({ hear }, i) => hear?.(said[i]))
    return true
  }
  close() {
    this.settle()
    this.stop()
  }
  /** Nothing of it goes on any more. */
  stop() {
    clearTimeout(this.#timer)
    this.#queue = []
    this.watching = []
  }
}
