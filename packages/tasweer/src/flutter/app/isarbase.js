// The database isar, for an app that is made for phones and runs in a page. On a phone it is an engine in Rust that the package of it calls by itself, and there is none for browsers. This one keeps the same objects,
// places and links, says the same when something goes wrong, and lies in a file of the app: see isar.js for how the package asks it, and book.js for the file. All of it is in the memory of the page, in tables
// that nobody changes who only reads, so that who reads goes on seeing what was there when they began.
import { Book, DONE } from './book.js'
import { elementOf, firstPart, fromJson, idOf, idOfLink, illegal, keysOf, kindOf, notJson, sizeOf, Thing, Wrong } from './isarobject.js'
import { LAST } from './longs.js'
import { Sorted } from './sorted.js'
import { whole } from './sqlite.js'

/** @typedef {import('./isarobject.js').Property} Property */
/** @typedef {import('./shelf.js').Shelf} Files */
/** @typedef {{ name: string | null, type: string, target?: string }} Field one that is not there any more has no name, and keeps its place */
/** @typedef {{ name: string, properties: { name: string, type: string, caseSensitive: boolean }[], unique: boolean, replace: boolean }} Place */
/** @typedef {{ name: string, isInside: boolean, fields: Field[], indexes: Place[], links: { name: string, target: string }[] }} Kind */

const { SCHEMA, PUT, DROP, LINK, UNLINK, CLEAR } = DONE
/** An object may have so many bytes. */
const MOST = 2 ** 25

const misfit = (message) => new Wrong(`SchemaError: ${message}`)
const TYPES = /^(Bool|Byte|Int|Float|Long|Double|String|Object)(List)?$/
const hasTwice = (list) => new Set(list.map(({ name }) => name)).size < list.length

/** What kinds of objects there are, as the package tells it. @returns {Kind[]} */
function told(text) {
  let list
  try {
    list = JSON.parse(text).map(({ name, embedded = false, properties, indexes = [], links = [] }) => ({
      name, isInside: embedded,
      fields: properties.map(({ name, type, target }) => ({ name, type: kindOf(type), ...(target && { target }) })),
      indexes: indexes.map(({ name, properties, unique, replace = false }) => ({ name, properties: properties.map(({ name, type, caseSensitive }) => ({ name, type, caseSensitive })), unique, replace })),
      links: links.map(({ name, target }) => ({ name, target })),
    }))
    if (!list.every(({ fields }) => fields.every(({ type }) => TYPES.test(type)))) throw new Error()
  } catch {
    throw misfit('Could not deserialize schema JSON')
  }
  if (hasTwice(list)) throw misfit('Duplicate collection name')
  for (const kind of list) check(kind, list)
  return list
}
function checkName(name) {
  if (!name) throw misfit('Empty names are not allowed.')
  if (name.startsWith('_')) throw misfit('Names must not begin with an underscore.')
}
/** @param {Kind} kind @param {Kind[]} all */
function check({ name, isInside, fields, indexes, links }, all) {
  checkName(name)
  if (isInside && (links.length || indexes.length)) throw misfit('Embedded objects must not have Links or Indexes.')
  const checkTarget = (target, isInside) => {
    if (!all.some((one) => one.name === target && one.isInside === isInside)) throw misfit('Target collection does not exist.')
  }
  for (const { name, type, target } of fields) {
    checkName(name)
    if (type.startsWith('Object')) {
      if (!target) throw misfit('Object property must have a target collection.')
      checkTarget(target, true)
    } else if (target) throw misfit('Target collection can only be set for object properties.')
  }
  for (const { name, target } of links) {
    checkName(name)
    checkTarget(target, false)
  }
  if (hasTwice(fields)) throw misfit('Duplicate property name')
  if (hasTwice(indexes)) throw misfit('Duplicate index name')
  if (hasTwice(links)) throw misfit('Duplicate link name')
  for (const index of indexes) checkIndex(index, fields)
}
function checkIndex({ properties, unique, replace }, fields) {
  if (!properties.length) throw misfit('At least one property needs to be added to a valid index')
  if (properties.length > 3) throw misfit('No more than three properties may be used as a composite index')
  if (!unique && replace) throw misfit('Only unique indexes can replace')
  properties.forEach(({ name, type: how, caseSensitive }, i) => {
    const type = fields.find((field) => field.name === name)?.type
    const isLast = i === properties.length - 1
    if (!type) throw misfit('IsarIndex property does not exist')
    if (type.startsWith('Object')) throw misfit('Object and ObjectList cannot be indexed.')
    if (/^(Float|Double)/.test(type)) {
      if (how === 'Hash') throw misfit('Float values cannot be hashed.')
      if (!isLast) throw misfit('Float indexes must only be at the end of a composite index.')
    }
    if (elementOf(type)) {
      if (properties.length > 1 && how !== 'Hash') throw misfit('Composite list indexes are not supported.')
    } else if (type === 'String' && !isLast && how !== 'Hash') throw misfit('Non-hashed string indexes must only be at the end of a composite index.')
    if (type !== 'String' && !elementOf(type) && how === 'Hash') throw misfit('Only string and list indexes may be hashed')
    if (type !== 'StringList' && how === 'HashElements') throw misfit('Only string list indexes may be use hash elements')
    if (!type.startsWith('String') && caseSensitive) throw misfit('Only String and StringList indexes may be case sensitive.')
  })
}

/** The same bytes may be taken for both. */
const lying = (type) => type.replace('Bool', 'Byte')
/** @param {Field} one @param {Field} other */
const isSame = (one, other) => one.name === other.name && lying(one.type) === lying(other.type) && one.target === other.target
const hasSame = (list, one) => list.some((other) => JSON.stringify(other) === JSON.stringify(one))
/**
 * A kind of objects as it is now, when there are objects of it from before. What they have keeps its place in them, and what is new comes after all that. Says also which places they do not have yet.
 * @param {Kind} kind
 * @param {Kind | undefined} was
 * @returns {{ kind: Kind, isNew: (index: Place) => boolean }}
 */
function joined(kind, was) {
  if (!was) return { kind, isNew: () => false }
  const gone = was.fields.filter((field) => field.name && !kind.fields.some((one) => isSame(one, field)))
  const kept = was.fields.map((field) => (gone.includes(field) ? { ...field, name: null } : field))
  const isNew = (index) => !hasSame(was.indexes, index) || index.properties.some(({ name }) => gone.some((field) => field.name === name))
  return { kind: { ...kind, fields: [...kept, ...kind.fields.filter((field) => !kept.some((one) => isSame(one, field)))] }, isNew }
}
/** @param {Kind} kind @returns {Property[]} in the order of their names, which is how the package counts them */
function propertiesOf({ fields }) {
  let next = 2
  const all = fields.map(({ name, type, target }) => ({ name, type, at: (next += sizeOf(type)) - sizeOf(type), ...(target && { target: idOf(target) }) }))
  return all.filter(({ name }) => name !== null).sort((one, other) => (one.name < other.name ? -1 : 1))
}

const byId = (one, other) => one.id - other.id
const byEnds = (one, other) => one[0] - other[0] || one[1] - other[1]
/** The lowest byte first. */
const turned = (word) => ((word << 24) | ((word & 0xff00) << 8) | ((word >>> 8) & 0xff00) | (word >>> 24)) >>> 0
const HALF = 2 ** 32
/** Objects at the same place of an index lie in the order of the bytes of their ids, the lowest one first. */
function byKey(one, other) {
  if (one.key !== other.key) return one.key < other.key ? -1 : 1
  if (one.id === other.id) return 0
  const [high, next] = [Math.floor(one.id / HALF), Math.floor(other.id / HALF)]
  return turned(one.id - high * HALF) - turned(other.id - next * HALF) || turned(high ^ (1 << 31)) - turned(next ^ (1 << 31))
}

/** What goes from some objects to others, seen from one side: `there` are the ids that it begins at with those that it goes to, and `back` the same the other way round. */
class Link {
  constructor(about) {
    Object.assign(this, about)
  }
  /** Hands over where it goes to from an object, until `take` says no. */
  each(tables, id, take) {
    tables[this.there].forward(([from]) => from < id, ([from, to]) => from === id && take(to))
  }
  all(tables, id) {
    const all = []
    this.each(tables, id, (to) => all.push(to))
    return all
  }
}

/** All objects of one kind. */
class Collection {
  /** The greatest id up to now. What has been written and is taken back counts as well. */
  last = 0
  /** @type {any[]} */
  indexes = []
  /** @type {Link[]} */
  links = []
  /** The links of others to these. @type {Link[]} */
  backs = []

  constructor(about) {
    Object.assign(this, about)
  }
  index(id) {
    const index = this.indexes.find((one) => one.id === id)
    if (!index) throw new Wrong('Index could not be found.')
    return index
  }
  link(id) {
    const link = this.links.find((one) => one.id === id) ?? this.backs.find((one) => one.id === id)
    if (!link) throw illegal('IsarLink does not exist')
    return link
  }
  /** @returns {Property} */
  property(number, inside = 0) {
    const all = inside ? this.inner.get(inside) : this.properties
    if (!all) throw illegal('Embedded collection does not exist.')
    if (!all[number]) throw illegal('Property does not exist.')
    return all[number]
  }

  /** @param {Transaction} txn @returns {Uint8Array | null} */
  get(txn, id) {
    return txn.read(this, (tables) => tables[this.table].get({ id })?.bytes ?? null)
  }
  /** The object at a place of an index, with its id. @param {Transaction} txn */
  getBy(txn, indexId, key) {
    const index = this.index(indexId)
    return txn.read(this, (tables) => {
      const id = this.#at(tables, index, key)
      return id === undefined ? null : { id, bytes: tables[this.table].get({ id }).bytes }
    })
  }
  #at(tables, index, key) {
    let found
    tables[index.table].forward((line) => line.key < key, (line) => {
      if (line.key === key) found = line.id
      return false
    })
    return found
  }
  /** @param {Transaction} txn @param {number | null} id of a new one there is none yet @returns {number} */
  put(txn, id, bytes) {
    return txn.write(this, () => this.#put(txn, id, bytes))
  }
  /** Takes the place of the object that is at the same place of an index. */
  putBy(txn, indexId, bytes) {
    const index = this.index(indexId)
    if (index.isEach) throw illegal('Cannot put by a multi-entry index')
    return txn.write(this, () => this.#put(txn, this.#at(txn.tables, index, keysOf(Thing.of(bytes), index.parts, false)[0]) ?? null, bytes))
  }
  #put(txn, id, bytes) {
    if (bytes.length > MOST) throw illegal('Object is bigger than 16MB')
    if (id !== null) this.#drop(txn, id, true)
    const own = id ?? this.#next()
    this.last = Math.max(this.last, own)
    const thing = Thing.of(bytes)
    for (const index of this.indexes) this.place(txn, index, own, thing)
    txn.own(this.table).put({ id: own, bytes })
    txn.note([PUT, this.store, own, bytes])
    txn.changed(this, own, thing)
    return own
  }
  /** The id of a new object. Of the great numbers a page does not have all, and it takes the next one that it has. */
  #next() {
    let next = this.last + 1
    for (let step = 2; next <= this.last; step *= 2) next = this.last + step
    if (next > LAST) throw new Wrong('Auto increment id cannot be generated because the limit is reached.')
    return next
  }
  /** Puts an object where it belongs in an index. */
  place(txn, index, id, thing) {
    for (const key of keysOf(thing, index.parts, index.isEach)) {
      if (index.isUnique) {
        const other = this.#at(txn.tables, index, key)
        if (other !== undefined && (!index.isReplacing || other === id)) throw new Wrong('Unique index violated.')
        if (other !== undefined) this.#drop(txn, other)
      }
      txn.own(index.table).put({ key, id })
    }
  }
  /** Whether there was one. @param {Transaction} txn */
  drop(txn, id) {
    return txn.write(this, () => this.#drop(txn, id))
  }
  dropBy(txn, indexId, key) {
    const index = this.index(indexId)
    return txn.write(this, () => {
      const id = this.#at(txn.tables, index, key)
      return id !== undefined && this.#drop(txn, id)
    })
  }
  /** One that comes again in another shape keeps its links. */
  #drop(txn, id, isComing = false) {
    const line = txn.tables[this.table].get({ id })
    if (!line) return false
    const thing = Thing.of(line.bytes)
    for (const { table, parts, isEach } of this.indexes) for (const key of keysOf(thing, parts, isEach)) txn.own(table).drop({ key, id })
    if (!isComing) for (const link of [...this.links, ...this.backs]) for (const to of link.all(txn.tables, id)) this.#part(txn, link, id, to)
    txn.changed(this, id, thing)
    txn.own(this.table).drop({ id })
    if (!isComing) txn.note([DROP, this.store, id])
    return true
  }
  clear(txn) {
    txn.write(this, () => {
      for (const { table } of this.indexes) txn.own(table).clear()
      for (const { there, back, store } of [...this.links, ...this.backs]) {
        for (const table of [there, back]) txn.own(table).clear()
        txn.note([CLEAR, store])
      }
      txn.own(this.table).clear()
      txn.note([CLEAR, this.store])
      this.last = 0
      txn.changed(this)
    })
  }
  count(txn) {
    return txn.read(this, (tables) => tables[this.table].size)
  }
  /** How much it takes, more or less, in bytes. */
  size(txn, withIndexes, withLinks) {
    return txn.read(this, (tables) => {
      let size = 0
      for (const { bytes } of tables[this.table]) size += bytes.length + 8
      if (withIndexes) for (const { table } of this.indexes) for (const { key } of tables[table]) size += key.length + 8
      if (withLinks) for (const { there } of this.links) size += tables[there].size * 16
      return size
    })
  }

  /** Lets a link go from one object to another. Where one of them is not there, nothing is done. */
  tie(txn, linkId, from, to) {
    const link = this.link(linkId)
    txn.write(this, () => {
      if (!txn.tables[this.table].get({ id: from }) || !txn.tables[link.target].get({ id: to })) return
      txn.own(link.there).put([from, to])
      txn.own(link.back).put([to, from])
      txn.note([LINK, link.store, ...(link.isBack ? [to, from] : [from, to])])
    })
  }
  untie(txn, linkId, from, to) {
    const link = this.link(linkId)
    txn.write(this, () => this.#part(txn, link, from, to))
  }
  untieAll(txn, linkId, from) {
    const link = this.link(linkId)
    txn.write(this, () => link.all(txn.tables, from).forEach((to) => this.#part(txn, link, from, to)))
  }
  #part(txn, link, from, to) {
    if (!txn.own(link.there).drop([from, to])) return
    txn.own(link.back).drop([to, from])
    txn.note([UNLINK, link.store, ...(link.isBack ? [to, from] : [from, to])])
  }

  /** Objects that come as JSON. @param {Transaction} txn @param {string | null} idName what their ids are called there */
  import(txn, idName, text) {
    let list
    try {
      list = JSON.parse(text)
    } catch {
      throw notJson()
    }
    txn.write(this, () => {
      if (!Array.isArray(list)) throw notJson()
      for (const json of list) {
        const own = fromJson(json, this.properties, this.inner)
        const isNew = idName === null || !Object.hasOwn(json, idName)
        if (!isNew && !Number.isInteger(json[idName])) throw notJson()
        this.#put(txn, isNew ? null : json[idName], own)
      }
    })
  }
  /** Where the properties lie in an object, and how long its first part is. */
  places(inside = 0) {
    const properties = inside ? this.inner.get(inside) : this.properties
    return [...properties.map(({ at }) => at), firstPart(properties) || 2]
  }
}

/** Somebody who reads, or the one who writes. */
export class Transaction {
  #base
  #isWriting
  /** Tables that this one may change. */
  #own = new Set()
  #isOver = false
  /** @type {import('./book.js').Change[]} */
  #changes = []
  #watching
  #heard = new Set()

  /** @param {Base} base */
  constructor(base, isWriting, isSilent) {
    this.#base = base
    this.#isWriting = isWriting
    /** @type {Sorted<any>[]} */
    this.tables = isWriting ? [...base.tables] : base.tables
    this.#watching = isSilent ? [] : [...base.watching]
  }

  #check(collection) {
    if (collection.base !== this.#base) throw new Wrong('InstanceMismatch: The transaction is from a different instance.')
  }
  /** @template Result @param {Collection} collection @param {(tables: Sorted<any>[]) => Result} run @returns {Result} */
  read(collection, run) {
    this.#check(collection)
    if (this.#isOver) throw new Wrong('Transaction closed.')
    return run(this.tables)
  }
  /** When something goes wrong in here, all that has been written is lost. @template Result @param {Collection} collection @param {() => Result} run @returns {Result} */
  write(collection, run) {
    this.#check(collection)
    if (!this.#isWriting) throw new Wrong('Write transaction required.')
    if (this.#isOver) throw new Wrong('Transaction closed.')
    try {
      return run()
    } catch (error) {
      this.#isOver = true
      throw error
    }
  }
  /** A table, to be changed. */
  own(number) {
    if (!this.#own.has(number)) this.tables[number] = this.tables[number].copy()
    this.#own.add(number)
    return this.tables[number]
  }
  /** @param {import('./book.js').Change} change */
  note(change) {
    this.#changes.push(change)
  }
  /** Somebody may want to know of it. Without an object it is about all of the collection. */
  changed(collection, id, thing) {
    for (const one of this.#watching) {
      if (one.collection !== collection || this.#heard.has(one)) continue
      if (!thing || (one.query ? one.query.mayHave(thing, id) : one.id === undefined || one.id === id)) this.#heard.add(one)
    }
  }
  end(isKept) {
    const isLost = this.#isOver
    this.#isOver = true
    if (this.#isWriting) this.#base.free(this)
    if (this.#isWriting && (isLost || !isKept)) this.#base.undo()
    if (!isKept) return
    if (isLost) throw new Wrong('Transaction closed.')
    if (!this.#isWriting) return
    this.#base.take(this.tables, this.#changes)
    for (const { hear } of this.#heard) hear()
  }
}

export class Base {
  /** How often it is open. */
  users = 1
  /** @type {Sorted<any>[]} */
  tables = []
  /** Who wants to know of changes. @type {{ collection: Collection, id?: number, query?: import('./isarquery.js').Query, hear: () => void }[]} */
  watching = []
  /** @type {Collection[]} */
  collections = []
  /** @type {Transaction | null} */
  #writer = null
  /** @type {(() => void)[]} */
  #waiting = []
  #kinds
  #book

  /**
   * Opens a database, or makes one.
   * @param {Files} files
   * @param {{ name: string, dir: string, schema: string }} about
   */
  constructor(files, { name, dir, schema }) {
    Object.assign(this, { name, dir, files, path: whole(`${dir}/${name}.isar`) })
    const kinds = told(schema)
    this.#book = new Book(files, this.path, { head: 'Tasweer: isar 1\n', strange: () => new Wrong('Cannot open Environment: Tasweer cannot read a database file that was made on a phone.') })
    const was = this.#book.read()
    const all = kinds.map((kind) => joined(kind, was?.schema.find(({ name }) => name === kind.name)))
    this.#kinds = all.map(({ kind }) => kind)
    this.#make(was)
    const isSame = was && JSON.stringify(was.schema) === JSON.stringify(this.#kinds)
    this.#fill(this.collections.map(({ name }) => all.find(({ kind }) => kind.name === name).isNew))
    if (!isSame) this.#book.write(this.all())
    files.known(`${this.path}.lock`) ?? files.write(`${this.path}.lock`)
  }

  /** The stores of a schema, by their numbers in the file: objects, and links. */
  static #stores = (kinds) => kinds.filter(({ isInside }) => !isInside).flatMap(({ name, links }) => [name, ...links.map((link) => JSON.stringify([name, link.name, link.target]))])

  /** Makes the collections with what was there. */
  #make(was) {
    const names = Base.#stores(this.#kinds)
    const before = was ? Base.#stores(was.schema) : []
    const held = (name) => was?.stores[before.indexOf(name)] ?? new Map()
    const add = (table) => this.tables.push(table) - 1
    const kindBy = new Map(this.#kinds.map((kind) => [idOf(kind.name), kind]))
    /** All kinds that lie in others, by their ids. */
    const innerOf = (properties, inner = new Map()) => {
      for (const { target } of properties) {
        if (target === undefined || inner.has(target)) continue
        inner.set(target, propertiesOf(kindBy.get(target)))
        innerOf(inner.get(target), inner)
      }
      return inner
    }
    for (const kind of this.#kinds) {
      if (kind.isInside) continue
      const properties = propertiesOf(kind)
      const lines = [...held(kind.name)].map(([id, bytes]) => ({ id, bytes })).sort(byId)
      const collection = new Collection({ base: this, name: kind.name, id: idOf(kind.name), properties, inner: innerOf(properties), store: names.indexOf(kind.name), table: add(Sorted.of(byId, lines)) })
      collection.last = Math.max(0, lines.at(-1)?.id ?? 0)
      collection.indexes = kind.indexes.map(({ name, properties: parts, unique, replace }) => ({
        name, id: idOf(name), isUnique: unique, isReplacing: replace, table: add(new Sorted(byKey)),
        parts: parts.map(({ name, type, caseSensitive }) => ({ property: properties.find((one) => one.name === name), how: type, isExact: caseSensitive })),
        isEach: elementOf(properties.find((one) => one.name === parts[0].name).type) !== null && parts[0].type !== 'Hash',
      }))
      this.collections.push(collection)
    }
    for (const kind of this.#kinds) {
      const source = this.#named(kind.name)
      for (const { name, target } of kind.links) {
        const [to, label] = [this.#named(target), JSON.stringify([kind.name, name, target])]
        const ends = [...held(label)].flatMap(([from, all]) => [...all].map((to) => [from, to]))
        const [there, back] = [ends, ends.map(([from, to]) => [to, from])].map((lines) => add(Sorted.of(byEnds, lines.sort(byEnds))))
        const store = names.indexOf(label)
        source.links.push(new Link({ id: idOfLink(kind.name, name, false), there, back, store, target: to.table, isBack: false }))
        to.backs.push(new Link({ id: idOfLink(kind.name, name, true), there: back, back: there, store, target: source.table, isBack: true }))
      }
    }
  }
  #named = (name) => this.collections.find((one) => one.name === name)

  /** Brings all objects to their places in the indexes. Of several at the same place of a new one that lets only one be there, the last one stays. @param {((index: Place) => boolean)[]} isNew for each collection */
  #fill(isNew) {
    const txn = new Transaction(this, true, true)
    this.collections.forEach((collection, i) => {
      const places = this.#kinds.find(({ name }) => name === collection.name).indexes
      const late = collection.indexes.filter((index, k) => index.isUnique && isNew[i](places[k]))
      for (const index of collection.indexes) {
        if (late.includes(index)) continue
        const lines = [...this.tables[collection.table]].flatMap(({ id, bytes }) => keysOf(Thing.of(bytes), index.parts, index.isEach).map((key) => ({ key, id }))).sort(byKey)
        this.tables[index.table] = txn.tables[index.table] = Sorted.of(byKey, lines.filter((line, k) => !k || byKey(lines[k - 1], line)))
      }
      if (!late.length) return
      for (const { id, bytes } of [...this.tables[collection.table]]) {
        if (txn.tables[collection.table].get({ id })) txn.write(collection, () => late.forEach((index) => collection.place(txn, index, id, Thing.of(bytes))))
      }
    })
    this.tables = txn.tables
  }

  /** @returns {Generator<import('./book.js').Change>} all that there is, as if it had just been done */
  *all() {
    yield [SCHEMA, this.#kinds]
    for (const { table, store, links } of this.collections) {
      for (const { id, bytes } of this.tables[table]) yield [PUT, store, id, bytes]
      for (const link of links) for (const [from, to] of this.tables[link.there]) yield [LINK, link.store, from, to]
    }
  }

  /** Only one may write at a time. */
  begin(isWriting, isSilent = false) {
    if (isWriting && this.#writer) throw new Wrong('MdbxError (-30778): MDBX_BUSY: Another write transaction is running')
    const txn = new Transaction(this, isWriting, isSilent)
    if (isWriting) this.#writer = txn
    return txn
  }
  /** Does it as soon as nobody writes. */
  whenFree(run) {
    if (this.#writer) this.#waiting.push(run)
    else run()
  }
  free(txn) {
    if (this.#writer === txn) this.#writer = null
  }
  /** All is as it was, so who has been cleared does not begin anew. A phone forgets that, and gives ids then that there are already. */
  undo() {
    for (const one of this.collections) one.last = Math.max(one.last, this.tables[one.table].last()?.id ?? 0)
  }
  /** What has been written is there for everybody from now on. */
  take(tables, changes) {
    this.tables = tables
    if (changes.length) this.#book.add(changes, () => this.all())
  }
  /** The next one may write. */
  next() {
    if (!this.#writer) this.#waiting.shift()?.()
  }

  /** @returns {Collection} */
  collection(id) {
    const found = this.collections.find((one) => one.id === id)
    if (!found) throw illegal('Collection id is invalid.')
    return found
  }
  copyTo(path) {
    if (this.files.known(whole(path))) throw new Wrong('MdbxError (17): File exists')
    this.files.write(whole(path), this.#book.whole(this.all()))
  }
  drop() {
    for (const path of [this.path, `${this.path}.lock`]) this.files.drop(path)
  }
}
