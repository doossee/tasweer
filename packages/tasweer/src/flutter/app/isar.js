// The library of the database isar, as its package for phones calls it: functions that are told numbers, and places in the memory where texts, objects and what comes of them lie. What they do is in isarbase.js and
// isarquery.js. What is asked within a transaction that the app waits for is done at once, and the answer comes over a line; what is asked in another one is answered right there. An answer is 0, or the number of
// what went wrong, and the package asks for its words.
import { bytesOf, textOf } from './bytes.js'
import { Base, Transaction } from './isarbase.js'
import { elementOf, illegal, KEYS, keyOfSum, sumOfText, sumOfTexts, Thing, toJson, Wrong } from './isarobject.js'
import { clauses, filters, Query, reckon } from './isarquery.js'
import { FIRST, LAST, readLong, writeLong } from './longs.js'
import { xxh3 } from './xxh3.js'

/** The package takes this for its own version. */
const VERSION = 'debug'
/** So much is asked at once for what has been found, in bytes. */
const ROOM = 1 << 16
/** An object as it is handed over: its id, where its bytes are and how many. Of several there is the place of the first one and their number. */
const OBJECT = { size: 16, id: 0, bytes: 8, count: 12 }
/** How many of the last errors are known. */
const KNOWN = 11
/** The app has the place of a database that it opens only until the next one is there, so the next waits for that, in milliseconds. */
const PAUSE = 20

const LETTER = /\p{Alphabetic}|\p{N}/u
/** Chrome ends a word at a point, and a phone only where no letter stands right before or right behind it. */
const POINT = /^[.\uff0e]$/
/** Words of these letters are not told apart on a phone: each letter is a word. */
const ALONE = ['Han', 'Hiragana', 'Thai', 'Lao', 'Khmer', 'Myanmar'].map((name) => `\\p{Script=${name}}`).join('')
const PARTS = new RegExp(`[${ALONE}][\\p{M}\\u200d]*|[^${ALONE}]+`, 'gu')
const [ENDS, BEGINS] = [`[^${ALONE}\\P{L}]\\p{M}*$`, `^[^${ALONE}\\P{L}]`].map((line) => new RegExp(line, 'u'))
/** The words of a text, with the places where they begin. @returns {{ word: string, at: number }[]} */
export function wordsOf(text) {
  const parts = [...new Intl.Segmenter('en', { granularity: 'word' }).segment(text)].flatMap(({ segment, index: at }) => [...segment.matchAll(PARTS)].map(({ 0: word, index }) => ({ word, at: at + index })))
  for (let i = parts.length - 2; i > 0; i--) {
    const [before, { word }, behind] = parts.slice(i - 1, i + 2)
    if (POINT.test(word) && ENDS.test(before.word) && BEGINS.test(behind.word)) parts.splice(i - 1, 3, { word: before.word + word + behind.word, at: before.at })
  }
  return parts.filter(({ word }) => LETTER.test(word))
}

/** Memory that is given back all at once. */
class Room {
  #floor
  #all = []
  #next = 0
  #end = 0
  constructor(floor) {
    this.#floor = floor
  }
  /** The place of a copy of these bytes. */
  keep(bytes) {
    const size = (bytes.length + 7) & ~7
    if (this.#next + size > this.#end) {
      const whole = Math.max(size, ROOM)
      this.#next = this.#floor.alloc(whole)
      this.#end = this.#next + whole
      this.#all.push(this.#next)
    }
    const at = this.#next
    this.#next += size
    this.#floor.bytes().set(bytes, at)
    return at
  }
  end() {
    for (const at of this.#all.splice(0)) this.#floor.free(at)
  }
}

/** @param {import('./native.js').Floor} floor @returns {import('./native.js').Library} */
export function libraryOn(floor) {
  const { files, bytes, view, alloc, free, tell, hangUp } = floor
  /** What the app has the numbers of. */
  const things = new Map()
  let last = 0
  const give = (thing) => {
    things.set(++last, thing)
    return last
  }
  /** What is used up by being told. */
  const use = (at) => {
    const thing = things.get(at)
    things.delete(at)
    return thing
  }
  /** Databases that are open, by their names. @type {Map<string, Base>} */
  const open = new Map()
  let isOver = false

  const point = (at, to) => view().setUint32(at, to, true)
  const pointed = (at) => view().getUint32(at, true)
  const many = (from, count) => Array.from({ length: count }, (_, i) => pointed(from + 4 * i))
  const part = (from, count) => bytes().slice(from, from + count)
  /** The bytes of a text, or `null`. Its end is a zero. */
  const said = (at) => (at ? part(at, bytes().indexOf(0, at) - at) : null)
  const text = (at) => (at ? textOf(said(at)) : null)
  const write = (words) => {
    const all = bytesOf(`${words}\0`)
    const at = alloc(all.length)
    bytes().set(all, at)
    return at
  }

  /** What has gone wrong, by its number. */
  const errors = new Map()
  let error = 0
  function numbered(wrong) {
    if (!(wrong instanceof Wrong)) console.error(wrong)
    errors.set(++error, wrong.message)
    errors.delete(error - KNOWN)
    return error
  }
  /** Does something and says how it went. */
  function done(run) {
    try {
      run()
      return 0
    } catch (wrong) {
      return numbered(wrong)
    }
  }

  /**
   * A transaction. The app waits for the answers of one that has a line, and what it asks before that has begun is done then.
   * @typedef {{ own: Transaction | null, base: Base, line: number | null, later: (() => void)[] | null, room: Room }} Asked
   */
  /** Does something within a transaction. @param {number} at @param {(txn: Transaction, room: Room) => void} run */
  function within(at, run) {
    const { line, later, ...asked } = things.get(at)
    if (line === null) return done(() => run(asked.own, asked.room))
    const answer = () => tell(line, done(() => run(things.get(at).own, asked.room)))
    if (later) later.push(answer)
    else answer()
    return 0
  }
  function begin(base, to, isNow, isWriting, isSilent, line) {
    /** @type {Asked} */
    const asked = { own: null, base, line: isNow ? null : line, later: null, room: new Room(floor) }
    if (isNow) {
      return done(() => {
        asked.own = base.begin(isWriting, isSilent)
        point(to, give(asked))
      })
    }
    asked.later = []
    point(to, give(asked))
    const start = () => {
      asked.own = base.begin(isWriting, isSilent)
      tell(line, 0)
      const { later } = asked
      asked.later = null
      for (const run of later) run()
    }
    if (isWriting) base.whenFree(start)
    else start()
    return 0
  }
  function finish(at, isKept) {
    const asked = things.get(at)
    /** Ends it, says how that went, and lets the next one write. */
    const end = (say) => {
      things.delete(at)
      asked.room.end()
      const how = done(() => asked.own.end(isKept))
      say(how)
      asked.base.next()
      return how
    }
    if (asked.line === null) return end(() => {})
    const answer = () => end((how) => {
      tell(asked.line, how)
      hangUp(asked.line)
    })
    if (asked.later) asked.later.push(answer)
    else answer()
    return 0
  }

  // Objects.
  const idAt = (at) => readLong(view(), at + OBJECT.id)
  const bytesAt = (at) => part(pointed(at + OBJECT.bytes), pointed(at + OBJECT.count))
  const nameIt = (at, id) => writeLong(view(), at + OBJECT.id, id)
  /** Hands an object over, or says that there is none. */
  function handOver(at, own, room) {
    point(at + OBJECT.bytes, own ? room.keep(own) : 0)
    point(at + OBJECT.count, own?.length ?? 0)
  }
  function handOverBy(at, found, room) {
    if (found) nameIt(at, found.id)
    handOver(at, found?.bytes, room)
  }
  const allOf = (set) => Array.from({ length: pointed(set + 4) }, (_, i) => pointed(set) + OBJECT.size * i)
  const asGiven = (id) => (id === FIRST ? null : id)

  // Places in an index. What is told to them becomes longer from the end.
  const adding = (make) => (key, ...value) => void (things.get(key).letters += make(...value))
  const sumOfList = (size) => adding((from, count) => keyOfSum(from ? xxh3(part(from, count * size)) : 0n))
  const keyAt = (at) => use(at).letters
  /** The next one, or the one before. Says whether there is one. */
  function step(key, by) {
    const thing = things.get(key)
    const all = [...thing.letters].map((one) => one.charCodeAt(0))
    const at = all.findLastIndex((one) => (by > 0 ? one < 255 : one > 0))
    if (at < 0) return false
    thing.letters = String.fromCharCode(...all.map((one, i) => (i < at ? one : i === at ? one + by : by > 0 ? 0 : 255)))
    return true
  }

  // Filters.
  const filter = (to, make) => done(() => point(to, give(make())))
  const textFilter = (make) => (collection, to, value, isExact, inside, property) => filter(to, () => make(things.get(collection).property(property, inside), said(value), isExact))

  /** What a query is made of. */
  const building = (at) => things.get(at)
  const finding = (query, txn, take) => txn.read(query.collection, (tables) => query.walk(tables, take))
  const watch = (base, about, line) => {
    const one = { ...about, hear: () => tell(line, 1) }
    base.watching.push(one)
    return give({ base, one })
  }

  function create(to, name, dir, schema) {
    const known = open.get(name)
    if (known) known.users++
    else {
      if (dir === null) throw illegal('Please provide a valid directory.')
      open.set(name, new Base(files, { name, dir, schema }))
    }
    point(to, give(open.get(name)))
  }
  /** Databases are opened one after another. */
  let opening = Promise.resolve()
  function close(at, isGone) {
    const base = use(at)
    if (!base || --base.users) return false
    open.delete(base.name)
    if (isGone) base.drop()
    return true
  }

  const functions = {
    isar_version: () => write(VERSION),
    isar_connect_dart_api() {},
    isar_get_error: (number) => (errors.has(number) ? write(errors.get(number)) : 0),
    isar_free_string: free,

    isar_instance_create: (to, name, dir, schema) => done(() => create(to, text(name), text(dir), text(schema))),
    isar_instance_create_async(to, name, dir, schema, ...more) {
      const told = [text(name), text(dir), text(schema)]
      const line = more.at(-1)
      opening = opening.then(() => {
        if (isOver) return
        tell(line, done(() => create(to, ...told)))
        hangUp(line)
        return new Promise((next) => setTimeout(next, PAUSE))
      })
    },
    isar_instance_close: (at) => close(at, false),
    isar_instance_close_and_delete: (at) => close(at, true),
    isar_instance_get_path: (at) => write(things.get(at).dir),
    isar_instance_get_collection: (at, to, id) => done(() => point(to, give(things.get(at).collection(id)))),
    isar_instance_get_size: (at, txn, withIndexes, withLinks, to) => within(txn, (own) => {
      writeLong(view(), to, things.get(at).collections.reduce((all, one) => all + one.size(own, withIndexes, withLinks), 0))
    }),
    isar_instance_copy_to_file(at, path, line) {
      const to = text(path)
      tell(line, done(() => things.get(at).copyTo(to)))
      hangUp(line)
    },
    isar_instance_verify: (_, txn) => within(txn, () => {}),
    isar_get_offsets(at, inside, to) {
      const places = things.get(at).places(inside)
      places.slice(0, -1).forEach((place, i) => point(to + 4 * i, place))
      return places.at(-1)
    },

    isar_txn_begin: (at, to, ...told) => begin(things.get(at), to, ...told),
    isar_txn_finish: finish,

    isar_get: (at, txn, object) => within(txn, (own, room) => handOver(object, things.get(at).get(own, idAt(object)), room)),
    isar_get_by_index(at, txn, index, key, object) {
      const letters = keyAt(key)
      return within(txn, (own, room) => handOverBy(object, things.get(at).getBy(own, index, letters), room))
    },
    isar_get_all: (at, txn, set) => within(txn, (own, room) => allOf(set).forEach((object) => handOver(object, things.get(at).get(own, idAt(object)), room))),
    isar_get_all_by_index(at, txn, index, keys, set) {
      const all = many(keys, pointed(set + 4)).map(keyAt)
      return within(txn, (own, room) => allOf(set).forEach((object, i) => handOverBy(object, things.get(at).getBy(own, index, all[i]), room)))
    },
    isar_put: (at, txn, object) => within(txn, (own) => nameIt(object, things.get(at).put(own, asGiven(idAt(object)), bytesAt(object)))),
    isar_put_by_index: (at, txn, index, object) => within(txn, (own) => nameIt(object, things.get(at).putBy(own, index, bytesAt(object)))),
    isar_put_all: (at, txn, set) => within(txn, (own) => allOf(set).forEach((object) => nameIt(object, things.get(at).put(own, asGiven(idAt(object)), bytesAt(object))))),
    isar_put_all_by_index: (at, txn, index, set) => within(txn, (own) => allOf(set).forEach((object) => nameIt(object, things.get(at).putBy(own, index, bytesAt(object))))),
    isar_delete: (at, txn, id, to) => within(txn, (own) => view().setUint8(to, Number(things.get(at).drop(own, id)))),
    isar_delete_by_index(at, txn, index, key, to) {
      const letters = keyAt(key)
      return within(txn, (own) => view().setUint8(to, Number(things.get(at).dropBy(own, index, letters))))
    },
    isar_delete_all: (at, txn, ids, count, to) => within(txn, (own) => {
      const all = Array.from({ length: count }, (_, i) => readLong(view(), ids + 8 * i))
      point(to, all.filter((id) => things.get(at).drop(own, id)).length)
    }),
    isar_delete_all_by_index(at, txn, index, keys, count, to) {
      const all = many(keys, count).map(keyAt)
      return within(txn, (own) => point(to, all.filter((letters) => things.get(at).dropBy(own, index, letters)).length))
    },
    isar_clear: (at, txn) => within(txn, (own) => things.get(at).clear(own)),
    isar_count: (at, txn, to) => within(txn, (own) => writeLong(view(), to, things.get(at).count(own))),
    isar_get_size: (at, txn, withIndexes, withLinks, to) => within(txn, (own) => writeLong(view(), to, things.get(at).size(own, withIndexes, withLinks))),
    isar_json_import(at, txn, idName, from, count) {
      const [name, json] = [text(idName), textOf(part(from, count))]
      return within(txn, (own) => things.get(at).import(own, name, json))
    },
    isar_verify: (_, txn) => within(txn, () => {}),

    isar_link: (at, txn, link, from, to) => within(txn, (own) => things.get(at).tie(own, link, from, to)),
    isar_link_unlink: (at, txn, link, from, to) => within(txn, (own) => things.get(at).untie(own, link, from, to)),
    isar_link_unlink_all: (at, txn, link, from) => within(txn, (own) => things.get(at).untieAll(own, link, from)),
    isar_link_update_all: (at, txn, link, from, ids, ties, unties, isAnew) => within(txn, (own) => {
      const collection = things.get(at)
      const all = Array.from({ length: ties + unties }, (_, i) => readLong(view(), ids + 8 * i))
      if (isAnew) collection.untieAll(own, link, from)
      all.forEach((to, i) => (i < ties ? collection.tie(own, link, from, to) : collection.untie(own, link, from, to)))
    }),
    isar_link_verify: (_, txn) => within(txn, () => {}),

    isar_key_create: (to) => point(to, give({ letters: '' })),
    isar_key_increase: (key) => step(key, 1),
    isar_key_decrease: (key) => step(key, -1),
    isar_key_add_byte: adding(KEYS.Byte),
    isar_key_add_int: adding(KEYS.Int),
    isar_key_add_long: adding(KEYS.Long),
    isar_key_add_float: adding(KEYS.Float),
    isar_key_add_double: adding(KEYS.Double),
    isar_key_add_string: adding((at, isExact) => KEYS.String(said(at), isExact)),
    isar_key_add_string_hash: adding((at, isExact) => keyOfSum(sumOfText(said(at), isExact))),
    isar_key_add_string_list_hash: adding((from, count, isExact) => keyOfSum(from ? sumOfTexts(many(from, count).map(said), isExact) : 0n)),
    isar_key_add_byte_list_hash: sumOfList(1),
    isar_key_add_int_list_hash: sumOfList(4),
    isar_key_add_long_list_hash: sumOfList(8),

    isar_filter_static: (to, isSo) => void filter(to, () => filters.always(isSo)),
    isar_filter_and_or_xor: (to, isAnd, isOnlyOne, from, count) => void filter(to, () => filters[isAnd ? 'and' : isOnlyOne ? 'xor' : 'or'](many(from, count).map(use))),
    isar_filter_not: (to, one) => void filter(to, () => filters.not(use(one))),
    isar_filter_id: (to, ...told) => void filter(to, () => filters.id(...told)),
    isar_filter_long: (at, to, from, isFrom, end, isTo, inside, property) => filter(to, () => filters.whole(things.get(at).property(property, inside), from, isFrom, end, isTo)),
    isar_filter_double: (at, to, from, end, inside, property) => filter(to, () => filters.broken(things.get(at).property(property, inside), from, end)),
    isar_filter_string: (at, to, from, isFrom, end, isTo, isExact, inside, property) => filter(to, () => filters.between(things.get(at).property(property, inside), said(from), isFrom, said(end), isTo, isExact)),
    isar_filter_string_starts_with: textFilter(filters.starts),
    isar_filter_string_ends_with: textFilter(filters.ends),
    isar_filter_string_contains: textFilter(filters.contains),
    isar_filter_string_matches: textFilter(filters.like),
    isar_filter_list_length: (at, to, from, end, inside, property) => filter(to, () => filters.count(things.get(at).property(property, inside), from, end)),
    isar_filter_null: (at, to, inside, property) => filter(to, () => filters.none(things.get(at).property(property, inside))),
    isar_filter_object: (at, to, one, inside, property) => filter(to, () => filters.inside(things.get(at).property(property, inside), one ? use(one) : null)),
    isar_filter_link: (at, to, one, link) => filter(to, () => filters.linked(things.get(at).link(link), use(one))),
    isar_filter_link_length: (at, to, from, end, link) => filter(to, () => filters.links(things.get(at).link(link), from, end)),

    isar_qb_create: (at) => give({ collection: things.get(at), clauses: null, filter: () => true, order: [], marks: [], from: 0, most: Infinity }),
    isar_qb_add_id_where_clause: (at, first, end) => done(() => (building(at).clauses ??= []).push(clauses.ids(building(at).collection, first, end))),
    isar_qb_add_index_where_clause(at, index, least, most, isForward, isOnce) {
      const [low, high] = [keyAt(least), keyAt(most)]
      return done(() => (building(at).clauses ??= []).push(clauses.index(building(at).collection.index(index), low, high, isForward, isOnce)))
    },
    isar_qb_add_link_where_clause: (at, source, link, id) => done(() => (building(at).clauses ??= []).push(clauses.link(things.get(source).link(link), id))),
    isar_qb_set_filter: (at, one) => void (building(at).filter = use(one)),
    isar_qb_add_sort_by: (at, number, isForward) => done(() => {
      const property = building(at).collection.property(number)
      if (elementOf(property.type)) throw illegal('Only scalar types may be used for sorting.')
      building(at).order.push({ property, isForward })
    }),
    isar_qb_add_distinct_by: (at, number, isExact) => done(() => building(at).marks.push({ property: building(at).collection.property(number), isExact })),
    isar_qb_set_offset_limit: (at, from, most) => void Object.assign(building(at), { from: Math.max(from, 0), most: most < 0 ? Infinity : most }),
    isar_qb_build(at) {
      const { collection, ...about } = use(at)
      return give(Object.assign(new Query(collection, { ...about, clauses: about.clauses ?? [clauses.ids(collection, FIRST, LAST)] }), { collection }))
    },
    isar_q_free: (at) => void use(at),
    isar_q_find: (at, txn, to, most) => within(txn, (own, room) => {
      const all = []
      finding(things.get(at), own, (found) => all.push(found) < most)
      const from = alloc(all.length * OBJECT.size)
      all.forEach((found, i) => handOverBy(from + i * OBJECT.size, found, room))
      point(to, from)
      point(to + 4, all.length)
    }),
    isar_free_c_object_set(at) {
      free(pointed(at))
      point(at, 0)
      point(at + 4, 0)
    },
    isar_q_delete: (at, collection, txn, most, to) => within(txn, (own) => {
      const all = []
      finding(things.get(at), own, ({ id }) => all.push(id) <= most)
      point(to, all.length)
      for (const id of all) things.get(collection).drop(own, id)
    }),
    isar_q_export_json(at, source, txn, idName, to, count) {
      const name = text(idName)
      return within(txn, (own) => {
        const { properties, inner } = things.get(source)
        const all = []
        finding(things.get(at), own, ({ id, thing }) => !!all.push(toJson(thing, properties, inner, name === null ? [] : [[name, String(id)]])))
        const json = bytesOf(`[${all}]`)
        const from = alloc(json.length)
        bytes().set(json, from)
        point(to, from)
        point(count, json.length)
      })
    },
    isar_free_json: (at) => free(at),
    isar_q_aggregate: (at, query, txn, what, property, to) => within(txn, (own) => {
      const { collection } = things.get(query)
      const found = own.read(collection, (tables) => reckon(things.get(query), tables, what, what === 4 ? null : things.get(at).property(property)))
      point(to, give(found))
    }),
    isar_q_aggregate_long_result: (at) => (things.get(at).value === null ? FIRST : Math.trunc(things.get(at).value) || 0),
    isar_q_aggregate_double_result: (at) => things.get(at).value ?? NaN,

    isar_watch_collection: (at, collection, line) => watch(things.get(at), { collection: things.get(collection) }, line),
    isar_watch_object: (at, collection, id, line) => watch(things.get(at), { collection: things.get(collection), id }, line),
    isar_watch_query: (at, collection, query, line) => watch(things.get(at), { collection: things.get(collection), query: things.get(query) }, line),
    isar_stop_watching(at) {
      const { base, one } = use(at)
      base.watching = base.watching.filter((other) => other !== one)
    },

    isar_find_word_boundaries(from, length, count) {
      const own = textOf(part(from, length))
      const words = wordsOf(own)
      const to = alloc(words.length * 8)
      let [read, at] = [0, 0]
      words.forEach(({ word, at: index }, i) => {
        at += bytesOf(own.slice(read, index)).length
        read = index
        point(to + 8 * i, at)
        point(to + 8 * i + 4, at + bytesOf(word).length)
      })
      point(count, words.length)
      return to
    },
    isar_free_word_boundaries: (at) => free(at),
  }

  return {
    names: /isar/i,
    functions,
    end() {
      isOver = true
      open.clear()
      things.clear()
    },
  }
}
