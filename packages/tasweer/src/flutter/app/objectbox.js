// The library of the database objectbox, as its package for phones calls it: functions that are told numbers, and places in the memory where objects, texts and what comes of them lie. What they do is in boxbase.js
// and boxquery.js. A function that gives nothing, or the number of what went wrong, has its words kept for whoever asks for them next.
import { Base, idsAt, isNew } from './boxbase.js'
import { Model } from './boxmodel.js'
import { CODE, FLAG, has, Wrong } from './boxobject.js'
import { distance, Level, Query, Reckoned, relevance } from './boxquery.js'
import { bytesOf, textOf } from './bytes.js'
import { readLong, writeLong } from './longs.js'
import { Shelf } from './shelf.js'
import { whole } from './sqlite.js'

/** The package asks for the one that it was made with, or a later one. */
const VERSION = '9.9.9-2099-12-31'
/** What the engine of a phone has beside the plain things, by the numbers of these: lists of results, files, and what is nearest. */
const FEATURES = [1, 13, 14]
/** The file of a database takes so much room at least, and always whole pages. */
const [PAGE, PAGES] = [4096, 6]
/** A database that is nowhere but in the memory, by how its place begins. */
const MEMORY = 'memory:'
/** A list is the place of what is in it, and how much that is. So it is handed over in one piece with that. */
const LIST = 8
/** An object and how far it is: the place of its bytes or its id, their number, and that. */
const SCORED = { size: 16, count: 4, score: 8 }

/** How much is said of what goes on, when nobody has asked for more or less. */
const LOUD = 4
/** How closely a phone looks for what is nearest. It does not look at all objects, and a page does. */
const SEARCH = ['search_level', 'brute_force_max_candidates', 'filtered_search_max_nodes', 'oversample_factor', 'rescore_factor', 'rescore', 'quantization_oversample']
/** Functions that have nothing to do in a page. */
const idle = (about, names) => Object.fromEntries(names.map((name) => [`obx_${about}_${name}`, () => 0]))

/** Memory that objects are handed over in, one after another: whoever reads one is done with the one before. */
class Room {
  #floor
  #at = 0
  #size = 0
  constructor(floor) {
    this.#floor = floor
  }
  /** The place of a copy of these bytes. */
  put(bytes) {
    if (bytes.length > this.#size) {
      this.end()
      this.#size = Math.max(bytes.length, 2 * this.#size)
      this.#at = this.#floor.alloc(this.#size)
    }
    this.#floor.bytes().set(bytes, this.#at)
    return this.#at
  }
  end() {
    if (this.#at) this.#floor.free(this.#at)
    this.#at = this.#size = 0
  }
}

/** @param {import('./native.js').Floor} floor @returns {import('./native.js').Library} */
export function libraryOn(floor) {
  const { files, bytes, view, alloc, free, tell, hangUp, call, thread } = floor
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
  const get = (at) => things.get(at)
  /** Databases that are open, by their places. @type {Map<string, Base>} */
  const open = new Map()
  let opened = 0
  /** The package says which one it needs at least, before anything else. */
  let edition = 0
  /** How much it would say of what it does. It says nothing here. */
  let loud = LOUD
  /** The files of those that are only in the memory. They are there until somebody takes them away. */
  const memory = new Shelf()

  const pointed = (at) => view().getUint32(at, true)
  const many = (from, count, size, read) => Array.from({ length: count }, (_, i) => read(from + i * size))
  const part = (from, count) => bytes().slice(from, from + count)
  /** The bytes of a text. Its end is a zero. */
  const said = (at) => part(at, bytes().indexOf(0, at) - at)
  const text = (at) => textOf(said(at))
  const ints = (from, count) => many(from, count, 4, (at) => view().getInt32(at, true))
  const longs = (from, count) => many(from, count, 8, (at) => readLong(view(), at))
  const floats = (from, count) => many(from, count, 4, (at) => view().getFloat32(at, true))
  const texts = (from, count) => many(from, count, 4, (at) => said(pointed(at)))
  /** The ids of a list that the app tells. */
  const idsIn = (at) => longs(pointed(at), pointed(at + 4))
  const write = (words) => {
    const all = bytesOf(`${words}\0`)
    const at = alloc(all.length)
    bytes().set(all, at)
    return at
  }
  const flag = (at, is) => view().setUint8(at, is ? 1 : 0)

  // --- What goes wrong ----------------------------------------------------------------------------------------------------------------

  /** What has gone wrong last in each thread, and the place of its words when somebody has asked for them. @type {Map<number, { code: number, message: string, at?: number }>} */
  const errors = new Map()
  function fails(wrong) {
    if (!(wrong instanceof Wrong)) console.error(wrong)
    clear()
    const { code = CODE.OTHER, message } = wrong
    errors.set(thread(), { code, message })
    return code
  }
  function clear() {
    const error = errors.get(thread())
    if (error?.at) free(error.at)
    errors.delete(thread())
  }
  /** Does something and gives the number of what went wrong, or what it says itself. */
  function done(run) {
    try {
      return run() ?? 0
    } catch (wrong) {
      return fails(wrong)
    }
  }
  /** Makes something, and gives nothing when that goes wrong. */
  function made(run) {
    try {
      return run()
    } catch (wrong) {
      return fails(wrong) && 0
    }
  }
  /** Words that stay there for as long as the thing that they are about. The last ones are given back. */
  const words = new Map()
  const keep = (at, line) => {
    if (words.has(at)) free(words.get(at))
    words.set(at, write(line))
    return words.get(at)
  }
  const forget = (at) => {
    if (words.has(at)) free(words.get(at))
    words.delete(at)
    return use(at)
  }

  // --- Lists --------------------------------------------------------------------------------------------------------------------------

  /** The place of a list. @param {number} size of each element @param {(at: number, one: any) => void} put */
  function listOf(all, size, put) {
    const at = alloc(LIST + all.length * size)
    view().setUint32(at, at + LIST, true)
    view().setUint32(at + 4, all.length, true)
    all.forEach((one, i) => put(at + LIST + i * size, one))
    return at
  }
  const idList = (ids) => listOf(ids, 8, (at, id) => writeLong(view(), at, id))
  /** Texts come behind the list of their places. */
  function textList(all) {
    let size = 0
    for (const { length } of all) size += length + 1
    const at = alloc(LIST + 4 * all.length + size)
    view().setUint32(at, at + LIST, true)
    view().setUint32(at + 4, all.length, true)
    let to = at + LIST + 4 * all.length
    all.forEach((line, i) => {
      view().setUint32(at + LIST + 4 * i, to, true)
      bytes().set(line, to)
      to += line.length + 1
    })
    return at
  }

  // --- Databases ----------------------------------------------------------------------------------------------------------------------

  const placeOf = (path) => (path.startsWith(MEMORY) ? path : whole(path))
  const filesOf = (path) => (path.startsWith(MEMORY) ? memory : files)
  function sizeOf(dir) {
    const size = filesOf(dir).size(`${dir}/data.mdb`)
    return size < 0 ? 0 : PAGE * Math.max(PAGES, Math.ceil(size / PAGE))
  }
  function openOne({ path = 'objectbox', model, most = Infinity, mostData = 0 }) {
    const dir = placeOf(path)
    if (open.has(dir)) throw new Wrong(CODE.STATE, `Cannot open store: another store is still open using the same path: "${dir}"`)
    if (mostData > most) throw new Wrong(CODE.ARGUMENT, 'Maximum data size option must not exceed the maximum DB size')
    if (!model) throw new Wrong(CODE.STATE, 'No DB catalog present')
    const base = new Base(filesOf(dir), { id: ++opened, dir, model, thread, edition })
    open.set(dir, base)
    return give({ base })
  }
  /** The same database once more. */
  function share(base) {
    if (!base) return 0
    base.users++
    return give({ base })
  }
  const baseOf = (store) => get(store).base
  /** A kind of objects as the app asks it. It has the same number each time. */
  const boxes = new WeakMap()
  function boxOf(base, id) {
    if (!boxes.has(base)) boxes.set(base, new Map())
    const own = boxes.get(base)
    if (!own.has(id)) own.set(id, give({ base, entity: base.entity(id) }))
    return own.get(id)
  }
  /** Reads what is there for whoever asks. @template T @param {Base} base @param {(tables: import('./boxbase.js').Tables) => T} run @returns {T} */
  const reading = (base, run) => base.within(false, ({ tables }) => run(tables))

  /** No object has such an id. */
  const sure = (id) => {
    if (isNew(id)) throw new Wrong(CODE.ARGUMENT, `Illegal ID value: ${id}`)
    return id
  }
  const put = (at, from, size, mode) => made(() => {
    const { base, entity } = get(at)
    const bytes = part(from, size)
    return base.within(true, (all) => base.put(all, entity, bytes, mode))
  })
  /** Hands an object over, or says that there is none. @param {import('./boxobject.js').Thing | undefined} thing */
  function hand({ room }, thing, data, size) {
    if (!thing) return CODE.MISSING
    const at = room.put(thing.bytes)
    view().setUint32(data, at, true)
    view().setUint32(size, thing.bytes.length, true)
    return 0
  }
  /** The first object behind this id. */
  const after = ({ base, entity }, id) => reading(base, (tables) => {
    let found
    tables[entity.table].forward((one) => one.id <= id, (thing) => void (found = thing))
    return found
  })
  /** The relation between objects that are asked for from one of its two sides. */
  function relationOf({ base, entity }, id, side) {
    const found = base.relations.find((one) => one.id === id && [one.source, one.target].includes(entity.id))
    if (!found) throw new Wrong(CODE.ARGUMENT, `The given relation with ID ${id} does not include this box type (${entity.name})`)
    if (found[side] !== entity.id) throw new Wrong(CODE.ARGUMENT, `Wrong relation direction (source vs. target) for the given relation with ID ${id} and this box type (${entity.name}). Solutions: 1) if you expect results for this box, use the other relation direction; 2) or, use the box of the other relation type.`)
    return found
  }
  /** Puts two objects into a relation, or takes them out. */
  const relate = (box, id, from, to, run) => done(() => {
    const { base, entity } = get(box)
    const relation = base.relation(id, entity)
    for (const one of [from, to]) if (isNew(one)) throw new Wrong(CODE.ARGUMENT, `Illegal entity ID: ${one}`)
    return base.within(true, (all) => run(base, all, relation))
  })

  // --- Queries ------------------------------------------------------------------------------------------------------------------------

  /** Adds something to what is being built. When something has gone wrong there, that stays, and nothing more is added. @param {(level: Level, ...told: any[]) => number} run */
  const building = (run) => (at, ...told) => {
    const { level } = get(at)
    if (level.trouble) return 0
    try {
      return run(level, ...told)
    } catch (wrong) {
      level.wrong = new Wrong(fails(wrong), wrong.message)
      return 0
    }
  }
  /** A condition on a number, and the others of its kind. */
  const number = (sign) => building((level, id, value) => level.numbers(id, sign, [value]))
  const line = (sign) => building((level, id, from, isExact) => level.lines(id, sign, [said(from)], isExact))
  const raw = (sign) => building((level, id, from, size) => level.lines(id, sign, [part(from, size)]))
  const between = building((level, id, one, other) => level.numbers(id, 'between', [one, other]))
  const listed = (sign, read) => building((level, id, from, count) => level.numbers(id, sign, read(from, count)))
  const signs = { equals: '==', not_equals: '!=', greater_than: '>', greater_or_equal: '>=', less_than: '<', less_or_equal: '<=' }
  const compared = Object.fromEntries(Object.entries(signs).flatMap(([name, sign]) => [
    [`obx_qb_${name}_int`, number(sign)], [`obx_qb_${name}_double`, number(sign)], [`obx_qb_${name}_string`, line(sign)], [`obx_qb_${name}_bytes`, raw(sign)],
  ]))
  /** @param {(level: Level, ...told: number[]) => Parameters<Level['lead']>[0]} find */
  const lead = (find) => building((level, ...told) => give({ level: level.lead(find(level, ...told)) }))
  /** Other values for a condition: each of these is there for one that is told by its property, and for one that the app has a name for. */
  const values = {
    string: (query, which, at) => query.setText(which, said(at)),
    strings: (query, which, at, count) => query.setTexts(which, texts(at, count)),
    bytes: (query, which, at, size) => query.setBytes(which, part(at, size)),
    int: (query, which, value) => query.setNumber(which, value),
    '2ints': (query, which, one, other) => query.setNumbers(which, [one, other]),
    int32s: (query, which, at, count) => query.setNumbers(which, ints(at, count), 4),
    int64s: (query, which, at, count) => query.setNumbers(which, longs(at, count), 8),
    double: (query, which, value) => query.setNumbers(which, [value]),
    '2doubles': (query, which, one, other) => query.setNumbers(which, [one, other]),
    vector_float32: (query, which, at, count) => query.setPlace(which, floats(at, count)),
  }
  const changed = Object.fromEntries(Object.entries(values).flatMap(([name, set]) => [
    [`obx_query_param_${name}`, (at, entity, property, ...told) => done(() => set(get(at).query, { entity, property }, ...told))],
    [`obx_query_param_alias_${name}`, (at, alias, ...told) => done(() => set(get(at).query, { alias: text(alias) }, ...told))],
  ]))
  /** Goes through all that a query finds until the app has enough. What the app reads meanwhile is what is there now, and it may not write. */
  function visit(at, find, show) {
    const { query } = get(at)
    const room = new Room(floor)
    return done(() => {
      try {
        reading(query.level.base, (tables) => void find(query, tables).every((one) => show(one, room)))
      } finally {
        room.end()
      }
    })
  }

  /** What is reckoned of a property. @param {(reckoned: Reckoned, tables: import('./boxbase.js').Tables) => { value: number, count: number }} run */
  const reckon = (run, isWhole) => (at, out, count) => done(() => {
    const reckoned = get(at)
    if (reckoned.isOnce) throw new Wrong(CODE.ARGUMENT, "This method doesn't support 'distinct'")
    const { value, count: many } = reading(reckoned.query.level.base, (tables) => run(reckoned, tables))
    if (isWhole) writeLong(view(), out, value, true, !has(reckoned.property, FLAG.UNSIGNED))
    else view().setFloat64(out, value, true)
    if (count) writeLong(view(), count, many)
  })
  /** All values of a property. @param {string} kind how the memory has them @param {number} size */
  const found = (kind, size) => (at, none) => made(() => {
    const reckoned = get(at)
    const isLong = kind === 'Int64'
    const other = none ? (isLong ? readLong(view(), none) : view()[`get${kind}`](none, true)) : null
    const all = reading(reckoned.query.level.base, (tables) => reckoned.values(tables, other))
    return listOf(all, size, (to, value) => (isLong ? writeLong(view(), to, value) : view()[`set${kind}`](to, value, true)))
  })
  const edges = { min: false, max: true }

  return {
    names: /objectbox|^$/i,
    end() {
      for (const base of open.values()) base.stop()
      open.clear()
    },
    functions: {
      // --- The library itself ---------------------------------------------------------------------------------------------------------

      obx_version(...places) {
        VERSION.split(/[.-]/).slice(0, 3).forEach((one, i) => places[i] && view().setInt32(places[i], Number(one), true))
      },
      obx_version_string: () => keep('version', VERSION),
      obx_version_core_string: () => keep('version', VERSION),
      obx_version_is_at_least: (major) => !!(edition = major),
      obx_has_feature: (feature) => FEATURES.includes(feature),
      obx_dart_init_api: () => 0,
      obx_last_error_code: () => errors.get(thread())?.code ?? 0,
      obx_last_error_message() {
        const error = errors.get(thread())
        return error ? (error.at ??= write(error.message)) : 0
      },
      obx_last_error_clear: clear,
      obx_posix_sem_prefix_set: () => 0,
      obx_sync_close: () => 0,
      obx_log_level_get: () => loud,
      obx_log_level_set: (level) => void (loud = level),
      obx_vector_distance_float32: (way, one, other, size) => distance(way, floats(one, size), floats(other, size)),
      obx_vector_distance_to_relevance: relevance,

      // --- The model -----------------------------------------------------------------------------------------------------------------

      obx_model: () => give(new Model()),
      obx_model_free: (at) => void use(at),
      obx_model_error_code: () => 0,
      obx_model_error_message: () => 0,
      obx_model_entity: (at, name, id, uid) => done(() => get(at).entity(text(name), id, uid)),
      obx_model_entity_flags: () => 0,
      obx_model_entity_external_name: () => 0,
      obx_model_entity_last_property_id: (at, id) => done(() => get(at).lastProperty(id)),
      obx_model_property: (at, name, type, id, uid) => done(() => get(at).property(text(name), type, id, uid)),
      obx_model_property_flags: (at, flags) => done(() => get(at).more({ flags })),
      obx_model_property_relation: (at, target) => done(() => get(at).more({ target: text(target) })),
      obx_model_property_index_id: () => 0,
      obx_model_property_index_hnsw_dimensions: (at, size) => done(() => get(at).near({ size })),
      obx_model_property_index_hnsw_distance_type: (at, distance) => done(() => get(at).near({ distance })),
      ...idle('model_property_index_hnsw', ['neighbors_per_node', 'indexing_search_count', 'flags', 'reparation_backlink_probability', 'vector_cache_hint_size_kb', 'build_level', 'random_seed', 'quantization', 'quantization_rescore_factor', ...SEARCH]),
      obx_model_property_external_name: () => 0,
      obx_model_property_external_type: () => 0,
      obx_model_relation: (at, id, uid, target) => done(() => get(at).relation(id, uid, target)),
      obx_model_relation_name: (at, name) => done(() => get(at).relationName(text(name))),
      obx_model_relation_external_name: () => 0,
      obx_model_relation_external_type: () => 0,
      obx_model_last_entity_id: (at, id) => void (get(at).told.lastEntity = id),
      obx_model_last_index_id: (at, id) => void (get(at).told.lastIndex = id),
      obx_model_last_relation_id: (at, id) => void (get(at).told.lastRelation = id),

      // --- Databases -----------------------------------------------------------------------------------------------------------------

      obx_opt: () => give({}),
      obx_opt_free: (at) => void use(at),
      obx_opt_model: (at, model) => done(() => void (get(at).model = use(model).done())),
      obx_opt_directory: (at, path) => done(() => void (get(at).path = text(path))),
      obx_opt_max_db_size_in_kb: (at, size) => void (get(at).most = size),
      obx_opt_max_data_size_in_kb: (at, size) => void (get(at).mostData = size),
      ...idle('opt', ['file_mode', 'max_readers', 'debug_flags', 'read_only', 'use_previous_commit', 'validate_on_open_kv', 'validate_on_open_pages']),
      obx_store_open: (at) => made(() => openOne(use(at))),
      obx_store_attach: (path) => share(open.get(placeOf(text(path)))),
      obx_store_attach_id: (id) => share([...open.values()].find((base) => base.id === id)),
      obx_store_clone: (at) => share(baseOf(at)),
      obx_store_id: (at) => baseOf(at).id,
      obx_store_is_open: (path) => open.has(placeOf(text(path))),
      obx_store_close: (at) => done(() => {
        const { base } = use(at)
        if (--base.users) return
        base.close()
        open.delete(base.dir)
        for (const box of boxes.get(base)?.values() ?? []) use(box)
      }),
      obx_store_await_async_completion: (at) => baseOf(at).settle(),
      obx_store_await_async_submitted: () => true,
      obx_store_prepare_to_close: () => 0,
      obx_store_opened_with_previous_commit: () => false,
      obx_store_size: (at) => sizeOf(baseOf(at).dir),
      obx_store_size_on_disk: (at) => (baseOf(at).dir.startsWith(MEMORY) ? 0 : sizeOf(baseOf(at).dir)),
      obx_db_file_size: (path) => sizeOf(placeOf(text(path))),
      obx_remove_db_files: (path) => done(() => {
        const dir = placeOf(text(path))
        for (const name of ['data', 'lock']) filesOf(dir).drop(`${dir}/${name}.mdb`)
      }),

      // --- Transactions --------------------------------------------------------------------------------------------------------------

      obx_txn_write: (at) => made(() => give({ base: baseOf(at), one: baseOf(at).begin(true) })),
      obx_txn_read: (at) => made(() => give({ base: baseOf(at), one: baseOf(at).begin(false) })),
      obx_txn_success: (at) => done(() => {
        const { base, one } = use(at)
        base.end(one, true)
      }),
      obx_txn_close: (at) => done(() => {
        const txn = use(at)
        txn?.base.end(txn.one, false)
      }),

      // --- Objects one by one --------------------------------------------------------------------------------------------------------

      obx_cursor: (txn, id) => made(() => {
        const { base } = get(txn)
        return give(reading(base, () => ({ base, entity: base.entity(id), at: 0, room: new Room(floor) })))
      }),
      obx_cursor_close: (at) => done(() => use(at)?.room.end()),
      obx_cursor_get: (at, id, data, size) => done(() => {
        const cursor = get(at)
        return hand(cursor, reading(cursor.base, (tables) => tables[cursor.entity.table].get({ id: sure(id) })), data, size)
      }),
      obx_cursor_first: (at, data, size) => done(() => {
        const cursor = get(at)
        const thing = after(cursor, 0)
        cursor.at = thing?.id ?? 0
        return hand(cursor, thing, data, size)
      }),
      obx_cursor_next: (at, data, size) => done(() => {
        const cursor = get(at)
        const thing = after(cursor, cursor.at)
        cursor.at = thing?.id ?? cursor.at
        return hand(cursor, thing, data, size)
      }),
      obx_cursor_put_object4: put,

      // --- Boxes ---------------------------------------------------------------------------------------------------------------------

      obx_box: (store, id) => made(() => boxOf(baseOf(store), id)),
      // What is put a moment later goes by the same number.
      obx_async: (box) => box,
      obx_box_put_object4: put,
      obx_box_id_for_put: (at, id) => made(() => get(at).base.idFor(get(at).entity, id)),
      obx_async_put_object4: (at, from, size, mode) => made(() => get(at).base.later(get(at).entity, part(from, size), mode)),
      obx_dart_async_put_object: (at, to, from, size, mode) => made(() => get(at).base.later(get(at).entity, part(from, size), mode, (wrong) => tell(to, wrong))),
      obx_box_contains: (at, id, out) => done(() => {
        const { base, entity } = get(at)
        flag(out, reading(base, (tables) => tables[entity.table].get({ id: sure(id) })))
      }),
      obx_box_contains_many: (at, list, out) => done(() => {
        const { base, entity } = get(at)
        flag(out, reading(base, (tables) => idsIn(list).every((id) => tables[entity.table].get({ id: sure(id) }))))
      }),
      obx_box_count: (at, most, out) => done(() => {
        const { base, entity } = get(at)
        const { size } = reading(base, (tables) => tables[entity.table])
        writeLong(view(), out, most ? Math.min(size, most) : size)
      }),
      obx_box_is_empty: (at, out) => done(() => {
        const { base, entity } = get(at)
        flag(out, !reading(base, (tables) => tables[entity.table]).size)
      }),
      obx_box_remove: (at, id) => done(() => {
        const { base, entity } = get(at)
        return base.within(true, (all) => base.remove(all, entity, sure(id))) ? 0 : CODE.MISSING
      }),
      obx_box_remove_many: (at, list, out) => done(() => {
        const { base, entity } = get(at)
        const count = base.within(true, (all) => idsIn(list).filter((id) => base.remove(all, entity, sure(id))).length)
        if (out) writeLong(view(), out, count)
      }),
      obx_box_remove_all: (at, out) => done(() => {
        const { base, entity } = get(at)
        const count = base.within(true, (all) => base.removeAll(all, entity))
        if (out) writeLong(view(), out, count)
      }),
      obx_box_rel_put: (at, id, from, to) => relate(at, id, from, to, (base, all, relation) => base.link(all, relation, from, to)),
      obx_box_rel_remove: (at, id, from, to) => relate(at, id, from, to, (base, all, relation) => (base.unlink(all, relation, from, to) ? 0 : CODE.MISSING)),
      obx_box_rel_get_ids: (at, id, from) => made(() => {
        const { there } = relationOf(get(at), id, 'target')
        return idList(reading(get(at).base, (tables) => idsAt(tables[there], from)))
      }),
      obx_box_rel_get_backlink_ids: (at, id, to) => made(() => {
        const { back } = relationOf(get(at), id, 'source')
        return idList(reading(get(at).base, (tables) => idsAt(tables[back], to)))
      }),
      obx_box_get_backlink_ids: (at, id, to) => made(() => {
        const { base, entity } = get(at)
        const { property, table } = entity.places.find((place) => place.property.id === id)
        // Those that lead to nobody are in no index.
        return idList(reading(base, (tables) => (to ? idsAt(tables[table], to) : [...tables[entity.table]].filter((thing) => !thing.number(property)).map((thing) => thing.id))))
      }),
      obx_id_array_free: free,

      // --- Who wants to know of changes ----------------------------------------------------------------------------------------------

      obx_dart_observe: (store, to) => watch(baseOf(store), to, undefined, (touched) => Uint32Array.from(touched)),
      obx_dart_observe_single_type: (store, entity, to) => watch(baseOf(store), to, entity, () => null),
      obx_observer_close: (at) => done(() => use(at)?.end()),

      // --- Building queries ----------------------------------------------------------------------------------------------------------

      obx_query_builder: (store, id) => made(() => give({ level: new Level(baseOf(store), baseOf(store).entity(id)), orders: [] })),
      obx_qb_close: (at) => done(() => void forget(at)),
      obx_qb_error_code: (at) => get(at).level.wrong?.code ?? 0,
      obx_qb_error_message: (at) => keep(at, get(at).level.wrong?.message ?? ''),
      ...compared,
      obx_qb_null: building((level, id) => level.none(id, true)),
      obx_qb_not_null: building((level, id) => level.none(id, false)),
      obx_qb_contains_string: line('contains'),
      obx_qb_contains_element_string: line('contains'),
      obx_qb_starts_with_string: line('starts with'),
      obx_qb_ends_with_string: line('ends with'),
      obx_qb_between_2ints: between,
      obx_qb_between_2doubles: between,
      obx_qb_in_strings: building((level, id, from, count, isExact) => level.lines(id, 'in', texts(from, count), isExact)),
      obx_qb_in_int32s: listed('in', ints),
      obx_qb_in_int64s: listed('in', longs),
      obx_qb_not_in_int32s: listed('not in', ints),
      obx_qb_not_in_int64s: listed('not in', longs),
      obx_qb_any: building((level, from, count) => level.together(false, ints(from, count))),
      obx_qb_all: building((level, from, count) => level.together(true, ints(from, count))),
      obx_qb_param_alias: (at, name) => done(() => get(at).level.call(text(name))),
      obx_qb_order: (at, id, flags) => done(() => void get(at).orders.push({ property: get(at).level.property(id), flags })),
      obx_qb_nearest_neighbors_f32: building((level, id, from, most) => level.near(id, floats(from, level.property(id).near?.size ?? 0), most)),
      ...idle('qb_vector', SEARCH),
      obx_qb_relation_count_property: building((level, entity, property, count) => level.count(entity, property, count)),
      obx_qb_link_property: lead((level, id) => ({ property: level.property(id), entity: level.property(id).target, isBack: false })),
      obx_qb_backlink_property: lead(({ base }, entity, id) => ({ property: base.entity(entity).properties.find((one) => one.id === id), entity, isBack: true })),
      obx_qb_link_standalone: lead((level, id) => {
        const relation = relationOf(level, id, 'source')
        return { relation, entity: relation.target, isBack: false }
      }),
      obx_qb_backlink_standalone: lead((level, id) => {
        const relation = relationOf(level, id, 'target')
        return { relation, entity: relation.source, isBack: true }
      }),

      // --- Queries -------------------------------------------------------------------------------------------------------------------

      obx_query: (at) => made(() => {
        const { level, orders } = get(at)
        // What is wrong has been said when it came.
        return level.trouble ? 0 : give({ query: new Query(level, orders) })
      }),
      obx_query_clone: (at) => made(() => give({ query: get(at).query.copy() })),
      obx_query_close: (at) => done(() => void forget(at)),
      obx_query_offset: (at, offset) => done(() => void (get(at).query.offset = offset)),
      obx_query_limit: (at, limit) => done(() => void (get(at).query.limit = limit)),
      obx_query_describe: (at) => made(() => keep(at, get(at).query.describe())),
      obx_query_describe_params: (at) => made(() => keep(at, get(at).query.level.words())),
      obx_query_count: (at, out) => done(() => {
        const { query } = get(at)
        writeLong(view(), out, reading(query.level.base, (tables) => query.count(tables)))
      }),
      obx_query_remove: (at, out) => done(() => {
        const { query } = get(at)
        const { base, entity } = query.level
        // What is wrong with the question does no harm to what goes on.
        const level = query.whole('remove')
        const count = base.within(true, (all) => level.find(all.tables).things.filter(({ id }) => base.remove(all, entity, id)).length)
        if (out) writeLong(view(), out, count)
      }),
      obx_query_find_ids: (at) => made(() => {
        const { query } = get(at)
        return idList(reading(query.level.base, (tables) => query.find(tables)).map(({ id }) => id))
      }),
      obx_query_find_ids_with_scores: (at) => made(() => {
        const { query } = get(at)
        return listOf(reading(query.level.base, (tables) => query.scored(tables)), SCORED.size, (to, { thing, score }) => {
          writeLong(view(), to, thing.id)
          view().setFloat64(to + SCORED.score, score, true)
        })
      }),
      obx_id_score_array_free: free,
      obx_query_visit: (at, visitor, data) => visit(at, (query, tables) => query.find(tables), (thing, room) => call(visitor, room.put(thing.bytes), thing.bytes.length, data)),
      obx_query_visit_with_score(at, visitor, data) {
        const head = alloc(SCORED.size)
        const code = visit(at, (query, tables) => query.scored(tables), ({ thing, score }, room) => {
          const from = room.put(thing.bytes)
          view().setUint32(head, from, true)
          view().setUint32(head + SCORED.count, thing.bytes.length, true)
          view().setFloat64(head + SCORED.score, score, true)
          return call(visitor, head, data)
        })
        free(head)
        return code
      },
      ...changed,
      ...idle('query_param_vector', SEARCH),
      ...idle('query_param_alias_vector', SEARCH),

      // --- What is reckoned of a property --------------------------------------------------------------------------------------------

      obx_query_prop: (at, id) => made(() => {
        const { query } = get(at)
        return give(new Reckoned(query, query.whole('prop').property(id)))
      }),
      obx_query_prop_close: (at) => done(() => void use(at)),
      obx_query_prop_distinct: (at, isOnce) => done(() => void Object.assign(get(at), { isOnce })),
      obx_query_prop_distinct_case: (at, isOnce, isExact) => done(() => void Object.assign(get(at), { isOnce, isExact })),
      obx_query_prop_count: (at, out) => done(() => {
        const reckoned = get(at)
        writeLong(view(), out, reading(reckoned.query.level.base, (tables) => reckoned.values(tables)).length)
      }),
      obx_query_prop_avg: reckon((one, tables) => one.middle(tables)),
      obx_query_prop_sum: reckon((one, tables) => one.sum(tables)),
      obx_query_prop_sum_int: reckon((one, tables) => one.sum(tables), true),
      ...Object.fromEntries(Object.entries(edges).flatMap(([name, isMost]) => [
        [`obx_query_prop_${name}`, reckon((one, tables) => one.edge(tables, isMost))],
        [`obx_query_prop_${name}_int`, reckon((one, tables) => one.edge(tables, isMost), true)],
      ])),
      obx_query_prop_find_int8s: found('Int8', 1),
      obx_query_prop_find_int16s: found('Int16', 2),
      obx_query_prop_find_int32s: found('Int32', 4),
      obx_query_prop_find_int64s: found('Int64', 8),
      obx_query_prop_find_floats: found('Float32', 4),
      obx_query_prop_find_doubles: found('Float64', 8),
      obx_query_prop_find_strings: (at, none) => made(() => {
        const reckoned = get(at)
        return textList(reading(reckoned.query.level.base, (tables) => reckoned.values(tables, none ? said(none) : null)))
      }),
      ...Object.fromEntries(['int8', 'int16', 'int32', 'int64', 'float', 'double', 'string'].map((name) => [`obx_${name}_array_free`, free])),
    },
  }

  /** @param {Base} base @param {number} to a line to the app @param {number | undefined} entity @param {(touched: number[]) => unknown} say */
  function watch(base, to, entity, say) {
    const one = { entity, hear: (touched) => tell(to, say(touched)) }
    base.watching.push(one)
    return give({
      end() {
        base.watching = base.watching.filter((other) => other !== one)
        hangUp(to)
      },
    })
  }
}
