// The database objectbox in the page. Its package calls an engine by numbers and by places in the memory, and the one of Tasweer answers in the words of the one on a phone: what is expected here has been asked there too.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import bring from '@sqlite.org/sqlite-wasm'
import { Thing } from '../src/flutter/app/boxobject.js'
import { readLong, writeLong } from '../src/flutter/app/longs.js'
import { machineOf } from '../src/flutter/app/native.js'
import { libraryOn } from '../src/flutter/app/objectbox.js'
import { Shelf } from '../src/flutter/app/shelf.js'
import { begin } from '../src/flutter/app/sqlite.js'

const DIR = '/phone/documents/objectbox'
const KIND = { bool: 1, byte: 2, short: 3, char: 4, int: 5, long: 6, float: 7, double: 8, text: 9, date: 10, relation: 11, bytes: 23, floats: 28, texts: 30 }
const FLAG = { id: 1, indexed: 8, unique: 32, assignable: 128, unsigned: 8192, replace: 32768 }
const ORDER = { down: 1, exact: 2, unsigned: 4, last: 8, zero: 16 }
/** A property as `name: [kind, { flags, target, near }]`. Their numbers go on by themselves. */
const TEA = {
  id: 1, name: 'Tea', relations: [[1, 'tags', 3]],
  properties: {
    id: ['long', { flags: FLAG.id }], name: ['text', { flags: FLAG.indexed }], count: ['int'], price: ['double'], isOpen: ['bool'], grade: ['char'], shopId: ['relation', { target: 'Shop' }], notes: ['texts'],
    photo: ['bytes'], place: ['floats', { near: { size: 2, distance: 1 } }], large: ['long', { flags: FLAG.unsigned }], light: ['float'],
  },
}
const SHOP = { id: 2, name: 'Shop', properties: { id: ['long', { flags: FLAG.id | FLAG.assignable }], code: ['text', { flags: FLAG.indexed | FLAG.unique }], town: ['text'] } }
const TAG = { id: 3, name: 'Tag', properties: { id: ['long', { flags: FLAG.id }], label: ['text', { flags: FLAG.indexed | FLAG.unique | FLAG.replace }] } }
const MODEL = [TEA, SHOP, TAG]
const list = (entity) => Object.entries(entity.properties).map(([name, [kind, more = {}]], i) => ({ id: i + 1, uid: entity.id * 100 + i + 1, name, type: KIND[kind], kind, flags: 0, ...more }))

/** An object as the generated code of an app writes it: a table of FlatBuffers. What has no value is not in it. */
function bytesOf(entity, values) {
  const properties = list(entity)
  const all = new DataView(new ArrayBuffer(4096))
  const [slots, root] = [4, 8 + 2 * properties.length + ((2 * properties.length) % 4)]
  let end = root + 4 + 8 * properties.length
  const line = (at, one) => {
    const part = typeof one === 'string' ? new TextEncoder().encode(one) : one
    all.setUint32(at, end - at, true)
    all.setUint32(end, part.length, true)
    new Uint8Array(all.buffer).set(part, end + 4)
    end += 5 + part.length
  }
  const many = (at, count, size, put) => {
    all.setUint32(at, end - at, true)
    all.setUint32(end, count, true)
    const from = end + 4
    end = from + count * size
    for (let i = 0; i < count; i++) put(from + i * size, i)
  }
  all.setUint32(0, root, true)
  all.setUint16(slots, 4 + 2 * properties.length, true)
  all.setInt32(root, root - slots, true)
  properties.forEach(({ id, name, kind }, i) => {
    const value = name === 'id' ? (values.id ?? 0) : values[name]
    if (value === undefined || value === null) return
    const at = root + 4 + 8 * i
    all.setUint16(slots + 2 + 2 * id, at - root, true)
    if (kind === 'text' || kind === 'bytes') line(at, value)
    else if (kind === 'texts') many(at, value.length, 4, (to, i) => line(to, value[i]))
    else if (kind === 'floats') many(at, value.length, 4, (to, i) => all.setFloat32(to, value[i], true))
    else if (kind === 'double') all.setFloat64(at, value, true)
    else if (kind === 'float') all.setFloat32(at, value, true)
    else if (kind === 'int') all.setInt32(at, value, true)
    else if (kind === 'char' || kind === 'short') all.setInt16(at, value, true)
    else if (kind === 'bool' || kind === 'byte') all.setInt8(at, Number(value))
    else writeLong(all, at, value)
  })
  return new Uint8Array(all.buffer, 0, end)
}
/** And the other way round. */
function objectOf(entity, bytes) {
  const thing = new Thing(0, bytes)
  const texts = (line) => new TextDecoder().decode(line)
  const read = { text: (one) => texts(thing.line(one)), bytes: (one) => [...thing.line(one)], texts: (one) => thing.lines(one).map(texts), floats: (one) => thing.numbers(one), bool: (one) => thing.number(one) !== 0 }
  return Object.fromEntries(list(entity).filter((one) => thing.place(one)).map((one) => [one.name, (read[one.kind] ?? ((one) => thing.number(one)))(one)]))
}

/** The engine with some files, and short ways to ask it what the package asks. */
async function engine(files = new Shelf()) {
  let thread = 0
  const machine = machineOf(await begin(files, async () => ({ default: bring })), [libraryOn], files, () => thread)
  const inThread = (number, run) => {
    thread = number
    try {
      return run()
    } finally {
      thread = 0
    }
  }
  const ask = (name, ...told) => machine.run(machine.find(`obx_${name}`), '() => Void', told)
  const view = () => new DataView(machine.buffer)
  const kept = (bytes) => {
    const at = machine.alloc(bytes.length)
    new Uint8Array(machine.buffer).set(bytes, at)
    return at
  }
  const words = (text) => kept(new TextEncoder().encode(`${text}\0`))
  const read = (at, end = new Uint8Array(machine.buffer).indexOf(0, at)) => new TextDecoder().decode(new Uint8Array(machine.buffer).slice(at, end))
  const out = machine.alloc(16)
  const told = (at = out) => view().getUint32(at, true)
  const long = (at = out) => readLong(view(), at)
  /** What has gone wrong comes as the package makes it out of the two: its number and the words. */
  const fail = () => {
    const error = `${ask('last_error_code')} ${read(ask('last_error_message') || words(''))}`
    ask('last_error_clear')
    throw new Error(error.trim())
  }
  const well = (code) => (code ? fail() : code)
  const made = (at) => at || fail()
  const longs = (all) => {
    const at = machine.alloc(8 * all.length || 1)
    all.forEach((one, i) => writeLong(view(), at + 8 * i, one))
    return at
  }
  const listOf = (all, put, size) => {
    const at = machine.alloc(size * all.length || 1)
    all.forEach((one, i) => put(at + size * i, one))
    return at
  }
  /** What the app hands over as a list: where it is, and how long. */
  const listAt = (from, count) => {
    const at = machine.alloc(8)
    view().setUint32(at, from, true)
    view().setUint32(at + 4, count, true)
    return at
  }
  const ints = (all) => listOf(all, (at, one) => view().setInt32(at, one, true), 4)
  const floats = (all) => listOf(all, (at, one) => view().setFloat32(at, one, true), 4)
  const places = (all) => ints(all.map(words))
  /** All of a list that the engine gives. */
  const all = (at, size, take) => Array.from({ length: told(at + 4) }, (_, i) => take(told(at) + i * size))
  const ids = (at) => all(made(at), 8, long)
  /** The engine asks the app for each object whether it wants the next one. */
  let seen
  const visitor = machine.put('(Pointer<Uint8>, Size, Pointer<Void>) => Bool', ([at, size]) => seen(new Uint8Array(machine.buffer).slice(at, at + size)))
  const scoring = machine.put('(Pointer<OBX_bytes_score>, Pointer<Void>) => Bool', ([at]) => seen(new Uint8Array(machine.buffer).slice(told(at), told(at) + told(at + 4)), view().getFloat64(at + 8, true)))

  function modelOf(entities, { lastEntity = 9, lastIndex = 9, lastRelation = 9 } = {}) {
    const model = ask('model')
    for (const entity of entities) {
      well(ask('model_entity', model, words(entity.name), entity.id, entity.uid ?? entity.id + 1000))
      for (const { id, uid, name, type, flags, target, near } of list(entity)) {
        well(ask('model_property', model, words(name), type, id, entity.uids?.[name] ?? uid))
        if (flags) well(ask('model_property_flags', model, flags))
        if (target) well(ask('model_property_relation', model, words(target), id, uid))
        if (near) well(ask('model_property_index_hnsw_dimensions', model, near.size))
        if (near) well(ask('model_property_index_hnsw_distance_type', model, near.distance))
      }
      well(ask('model_entity_last_property_id', model, entity.last ?? list(entity).length, 1))
      for (const [id, name, target] of entity.relations ?? []) {
        well(ask('model_relation', model, id, 500 + id, target, target + 1000))
        well(ask('model_relation_name', model, words(name)))
      }
    }
    for (const [name, id] of Object.entries({ entity: lastEntity, index: lastIndex, relation: lastRelation })) ask(`model_last_${name}_id`, model, id, 1)
    return model
  }

  /** Opens a database. What is in it is asked by the names of its kinds of objects. */
  function open(entities = MODEL, { dir = DIR, last, ...more } = {}) {
    const options = ask('opt')
    well(ask('opt_model', options, modelOf(entities, last)))
    well(ask('opt_directory', options, words(dir)))
    for (const [name, value] of Object.entries(more)) ask(`opt_${name}`, options, value)
    return baseAt(made(ask('store_open', options)), entities)
  }
  function baseAt(store, entities) {
    const kind = (name) => entities.find((one) => one.name === name)
    const number = (name, property) => list(kind(name)).find((one) => one.name === property)?.id ?? property
    const box = (name) => made(ask('box', store, kind(name)?.id ?? name))
    const within = (isWriting, run) => {
      const txn = made(ask(`txn_${isWriting ? 'write' : 'read'}`, store))
      let gives
      try {
        gives = run(txn)
      } catch (error) {
        well(ask('txn_close', txn))
        throw error
      }
      well(ask('txn_success', txn))
      return gives
    }
    const cursor = (name, run) => within(false, (txn) => {
      const at = made(ask('cursor', txn, kind(name).id))
      const thing = () => objectOf(kind(name), new Uint8Array(machine.buffer).slice(told(), told() + told(out + 4)))
      const gives = run((what, ...more) => {
        const code = ask(`cursor_${what}`, at, ...more, out, out + 4)
        return code === 404 ? null : well(code) || thing()
      })
      well(ask('cursor_close', at))
      return gives
    })
    const put = (name, values, mode = 1) => {
      const bytes = bytesOf(kind(name), values)
      return made(ask('box_put_object4', box(name), kept(bytes), bytes.length, mode))
    }
    /** @param {(level: ReturnType<typeof levelAt>) => void} [ask] */
    function query(name, build = () => {}) {
      const at = made(ask('query_builder', store, kind(name).id))
      build(levelAt(at, name))
      const one = ask('query', at)
      if (!one) {
        const error = `${ask('qb_error_code', at)} ${read(ask('qb_error_message', at))}`
        if (error !== '0 ') throw new Error(error)
        fail()
      }
      return queryAt(one, name)
    }
    function levelAt(at, name) {
      const isNumber = (value) => typeof value !== 'string'
      const level = {
        at,
        /** A condition by the words of the database for it. */
        on: (property, sign, ...told) => {
          const id = number(name, property)
          const one = told[0]
          if (Array.isArray(one)) return isNumber(one[0]) ? ask(`qb_${sign}_int64s`, at, id, longs(one), one.length) : ask(`qb_${sign}_strings`, at, id, places(one), one.length, told[1] ?? true)
          if (one instanceof Uint8Array) return ask(`qb_${sign}_bytes`, at, id, kept(one), one.length)
          if (!told.length) return ask(`qb_${sign}`, at, id)
          const type = isNumber(one) ? (['price', 'light'].includes(property) ? 'double' : 'int') : 'string'
          return ask(`qb_${sign}_${told.length > 1 && isNumber(one) ? `2${type}s` : type}`, at, id, ...told.map((each) => (typeof each === 'string' ? words(each) : each)), ...(type === 'string' && told.length < 2 ? [true] : []))
        },
        any: (...all) => ask('qb_any', at, ints(all), all.length),
        all: (...all) => ask('qb_all', at, ints(all), all.length),
        called: (alias) => well(ask('qb_param_alias', at, words(alias))),
        order: (property, flags = 0) => ask('qb_order', at, number(name, property), flags),
        near: (property, values, most) => ask('qb_nearest_neighbors_f32', at, number(name, property), floats(values), most),
        count: (from, property, count) => ask('qb_relation_count_property', at, kind(from).id, number(from, property), count),
        /** What the objects lead to, or what leads to them. */
        link: (property, to) => levelAt(ask('qb_link_property', at, number(name, property)), to),
        linkBack: (from, property) => levelAt(ask('qb_backlink_property', at, kind(from).id, number(from, property)), from),
        linkMany: (id, to) => levelAt(ask('qb_link_standalone', at, id), to),
        linkManyBack: (id, from) => levelAt(ask('qb_backlink_standalone', at, id), from),
      }
      return level
    }
    function queryAt(at, name) {
      const one = {
        at,
        ids: () => ids(ask('query_find_ids', at)),
        find(most = Infinity) {
          const found = []
          seen = (bytes) => found.push(objectOf(kind(name), bytes)) < most
          well(ask('query_visit', at, visitor, 0))
          return found
        },
        scores: () => all(made(ask('query_find_ids_with_scores', at)), 16, (to) => [long(to), view().getFloat64(to + 8, true)]),
        findScored() {
          const found = []
          seen = (bytes, score) => found.push([objectOf(kind(name), bytes).id, score]) > 0
          well(ask('query_visit_with_score', at, scoring, 0))
          return found
        },
        count: () => well(ask('query_count', at, out)) || long(),
        remove: () => well(ask('query_remove', at, out)) || long(),
        part: (offset, limit) => {
          well(ask('query_offset', at, offset))
          well(ask('query_limit', at, limit))
          return one
        },
        set: (property, how, ...told) => well(ask(`query_param_${how}`, at, kind(name).id, number(name, property), ...told.map((one) => (typeof one === 'string' ? words(one) : one)))),
        setCalled: (alias, how, ...told) => well(ask(`query_param_alias_${how}`, at, words(alias), ...told.map((one) => (typeof one === 'string' ? words(one) : one)))),
        words: () => read(ask('query_describe_params', at)),
        about: () => read(ask('query_describe', at)),
        copy: () => queryAt(made(ask('query_clone', at)), name),
        close: () => well(ask('query_close', at)),
        /** One property of all that is found. */
        property(what) {
          const prop = made(ask('query_prop', at, number(name, what)))
          const reckoned = (name, isWhole) => {
            well(ask(`query_prop_${name}`, prop, out, out + 8))
            return [isWhole ? long() : view().getFloat64(out, true), long(out + 8)]
          }
          return {
            once: (isExact) => well(isExact === undefined ? ask('query_prop_distinct', prop, true) : ask('query_prop_distinct_case', prop, true, isExact)),
            texts: (none) => all(made(ask('query_prop_find_strings', prop, none === undefined ? 0 : words(none))), 4, (at) => read(told(at))),
            ints: (none) => all(made(ask('query_prop_find_int32s', prop, none === undefined ? 0 : ints([none]))), 4, (at) => view().getInt32(at, true)),
            count: () => well(ask('query_prop_count', prop, out)) || long(),
            min: () => reckoned('min_int', true), max: () => reckoned('max_int', true), sum: () => reckoned('sum_int', true), middle: () => reckoned('avg'), //
            leastOf: () => reckoned('min'), sumOf: () => reckoned('sum'),
          }
        },
      }
      return one
    }
    return {
      store, kind, number, box, within, cursor, put, query,
      get: (name, id) => cursor(name, (go) => go('get', id)),
      all: (name) => cursor(name, (go) => {
        const found = []
        for (let one = go('first'); one; one = go('next')) found.push(one)
        return found
      }),
      later: (name, values, mode = 1) => {
        const bytes = bytesOf(kind(name), values)
        return made(ask('async_put_object4', made(ask('async', box(name))), kept(bytes), bytes.length, mode))
      },
      remove: (name, id) => ask('box_remove', box(name), id),
      count: (name, most = 0) => well(ask('box_count', box(name), most, out)) || long(),
      tie: (id, from, to) => well(ask('box_rel_put', box('Tea'), id, from, to)),
      tagsOf: (id) => ids(ask('box_rel_get_ids', box('Tag'), 1, id)),
      teasWith: (id) => ids(ask('box_rel_get_backlink_ids', box('Tea'), 1, id)),
      teasIn: (id) => ids(ask('box_get_backlink_ids', box('Tea'), number('Tea', 'shopId'), id)),
      close: () => well(ask('store_close', store)),
    }
  }
  return { machine, ask, floats, well, made, words, read, out, told, long, longs, listAt, open, baseAt, files, inThread }
}

const names = (all) => all.map(({ name }) => name)
/** Some teas, and the shops that have them. */
function filled(base) {
  for (const [id, code, town] of [[10, 'msk', 'Москва'], [20, 'spb', 'Петербург'], [30, 'kzn', null]]) base.put('Shop', { id, code, town })
  for (const values of [
    { name: 'Да Хун Пао', count: 5, price: 12.5, isOpen: true, shopId: 10, notes: ['дым', 'мёд'] },
    { name: 'Assam', count: 3, price: 4, isOpen: false, shopId: 20, notes: ['malt'] },
    { name: 'assam gold', count: 8, price: 7.25, shopId: 10, grade: 65 },
    { name: 'Сенча', count: null, price: 9, isOpen: true, shopId: 0, notes: [] },
    { name: null, count: -2, shopId: 20, grade: -1 },
  ]) base.put('Tea', values)
  for (const label of ['зимний', 'летний', 'любой']) base.put('Tag', { label })
  return base
}

test('объекты получают номера, лежат как есть и берутся по одному и все', async () => {
  const { open, ask, files, well, read, out, longs, listAt } = await engine()
  const base = filled(open())
  assert.deepEqual(base.get('Tea', 1), { id: 1, name: 'Да Хун Пао', count: 5, price: 12.5, isOpen: true, shopId: 10, notes: ['дым', 'мёд'] })
  assert.equal(base.get('Tea', 9), null)
  assert.deepEqual(names(base.all('Tea')), ['Да Хун Пао', 'Assam', 'assam gold', 'Сенча', undefined])
  assert.deepEqual([base.count('Tea'), base.count('Tea', 2), base.count('Shop')], [5, 2, 3])
  const isSo = (name, ...told) => well(ask(name, ...told, out)) === 0 && read(out, out + 1) === '\x01'
  const idsOf = (all) => listAt(longs(all), all.length)
  assert.deepEqual([isSo('box_contains', base.box('Tea'), 5), isSo('box_contains', base.box('Tea'), 9), isSo('box_contains_many', base.box('Tea'), idsOf([1, 5])), isSo('box_contains_many', base.box('Tea'), idsOf([1, 9]))], [true, false, true, false])
  assert.deepEqual(['Tea', 'Shop'].map((name) => isSo('box_is_empty', base.box(name))), [false, false])
  // An object without an id gets the next one, also when the last one is gone by then. One with an id takes the place of that.
  assert.deepEqual([base.remove('Tea', 5), base.remove('Tea', 5)], [0, 404])
  assert.equal(base.put('Tea', { name: 'Пуэр' }), 6)
  assert.equal(base.put('Tea', { id: 2, name: 'Ассам' }), 2)
  assert.deepEqual(base.get('Tea', 2), { id: 2, name: 'Ассам' })
  assert.equal(base.put('Tea', { id: 5, name: 'снова' }), 5)
  assert.throws(() => base.put('Tea', { id: 77 }), /^Error: 10002 ID is higher or equal to internal ID sequence: 77 \(vs\. 7\)\. Use ID 0 \(zero\) to insert new objects\.$/)
  for (const id of [0, -1]) assert.throws(() => base.get('Tea', id), new RegExp(`^Error: 10002 Illegal ID value: ${id}$`))
  // An app may say whether there has to be such an object already. It is told that this is not so, and no more.
  assert.throws(() => base.put('Tea', { id: 2 }, 2), /^Error: 0$/)
  assert.throws(() => base.put('Tea', { id: 2 }, 3) && base.remove('Tea', 2) === 0 && base.put('Tea', { id: 2 }, 3), /^Error: 0$/)
  assert.throws(() => base.put('Tea', {}, 3), /^Error: 10002 Putting object failed because ID is not set \(zero\) for object to update$/)
  // Here the app gives ids itself.
  assert.deepEqual([base.put('Shop', { id: 50, code: 'a' }), base.put('Shop', { code: 'b' }), ask('box_id_for_put', base.box('Shop'), 0)], [50, 51, 52])
  base.close()
  assert.ok(files.known(`${DIR}/data.mdb`).size > 100)
})

test('значение, которое бывает только одно: второй такой объект не ложится или занимает место первого', async () => {
  const { open } = await engine()
  const base = filled(open())
  assert.throws(() => base.put('Shop', { code: 'spb' }), /^Error: 10201 Unique constraint for Shop\.code would be violated by putting object with ID 31 because same property value already exists in object with ID 20$/)
  assert.equal(base.count('Shop'), 3)
  assert.deepEqual([base.put('Shop', {}), base.put('Shop', {})], [32, 33], 'many may have none')
  assert.deepEqual([base.put('Shop', { code: '' }), base.put('Shop', { code: '' })], [34, 35], 'an empty text is none here')
  assert.equal(base.put('Shop', { id: 20, code: 'spb', town: 'СПб' }), 20, 'an object is not in its own way')
  base.tie(1, 1, 1)
  assert.equal(base.put('Tag', { label: 'зимний' }), 4)
  assert.deepEqual([base.all('Tag').map(({ id }) => id), base.tagsOf(1)], [[2, 3, 4], []])
})

test('связи видны с обеих сторон, и кто ушёл, на того больше никто не ссылается', async () => {
  const { open, ask, well } = await engine()
  const base = filled(open())
  assert.deepEqual([base.teasIn(10), base.teasIn(20), base.teasIn(30), base.teasIn(0)], [[1, 3], [2, 5], [], [4]])
  for (const [from, to] of [[1, 2], [1, 1], [3, 2], [1, 2]]) base.tie(1, from, to)
  assert.deepEqual([base.tagsOf(1), base.tagsOf(3), base.teasWith(2), base.teasWith(3)], [[1, 2], [2], [1, 3], []])
  assert.equal(base.remove('Tag', 2), 0)
  assert.deepEqual([base.tagsOf(1), base.tagsOf(3)], [[1], []])
  assert.equal(base.remove('Shop', 10), 0)
  assert.deepEqual([base.teasIn(10), base.get('Tea', 1).shopId, base.get('Tea', 1).name], [[], 0, 'Да Хун Пао'])
  assert.throws(() => base.tie(7, 1, 1), /^Error: 10001 No relation for relation ID 7 in Entity Tea \(1\)$/)
  for (const id of [0, -1]) assert.throws(() => base.tie(1, id, 1), new RegExp(`^Error: 10002 Illegal entity ID: ${id}$`))
  // An object may lead to one that is not there. When all are taken away at once, it does not do so any more either.
  base.tie(1, 1, 77)
  base.put('Tea', { id: 2, shopId: 99 })
  assert.deepEqual([base.teasIn(99), base.tagsOf(1)], [[2], [1, 77]])
  for (const name of ['Shop', 'Tag']) well(ask('box_remove_all', base.box(name), 0))
  assert.deepEqual([base.teasIn(99), base.get('Tea', 2), base.tagsOf(1)], [[], { id: 2, shopId: 0 }, []])
})

test('ошибка посреди записи отменяет её всю, и словами говорит, в чём дело', async () => {
  const { open, ask, well, read } = await engine()
  const base = filled(open())
  const count = () => base.count('Tea')
  assert.throws(() => base.within(true, () => {
    base.put('Tea', { name: 'раз' })
    assert.equal(count(), 6)
    throw new Error('the app has thought better of it')
  }), /thought better/)
  assert.equal(count(), 5)
  assert.equal(base.put('Tea', { name: 'два' }), 7, 'an id that has been given once is never given again')
  // What goes wrong inside undoes what is around it too, and nobody is told when that ends well otherwise.
  const said = []
  base.within(true, () => {
    base.put('Tea', { name: 'три' })
    try {
      base.put('Shop', { code: 'msk' })
    } catch (error) {
      said.push(error.message.slice(0, 5))
    }
    try {
      base.put('Tea', { name: 'четыре' })
    } catch (error) {
      said.push(error.message.replace(/\d+$/, 'N'))
    }
  })
  assert.deepEqual([said, count()], [['10201', '10001 TX is not active anymore: #N'], 6])
  base.within(true, (txn) => {
    assert.throws(() => base.put('Shop', { code: 'msk' }), /^Error: 10201/)
    assert.equal(ask('cursor', txn, 1), 0, 'nothing can be read in it either')
    assert.match(read(ask('last_error_message')), /^TX is not active anymore: #\d+$/)
  })
  // Whoever reads may not write there, and goes on reading.
  base.within(false, () => {
    assert.throws(() => base.put('Tea', {}), /^Error: 10001 Cannot start a write transaction inside a read only transaction$/)
    assert.equal(count(), 6)
  })
  base.within(true, () => base.within(true, () => base.put('Tea', { name: 'пять' })))
  assert.equal(count(), 7)
  well(ask('box_remove_all', base.box('Tea'), 0))
  assert.equal(count(), 0)
})

test('один поток читает сколько хочет, пока другой пишет, и видит всё таким, каким оно было', async () => {
  const { open, ask, well, made, inThread } = await engine()
  const base = filled(open())
  const txn = inThread(1, () => made(ask('txn_read', base.store)))
  base.put('Tea', { name: 'новый' })
  base.later('Tea', { name: 'потом' })
  assert.equal(ask('store_await_async_completion', base.store), true)
  assert.deepEqual([base.count('Tea'), inThread(1, () => base.count('Tea')), inThread(2, () => base.count('Tea'))], [7, 5, 7])
  inThread(1, () => assert.throws(() => base.put('Tea', {}), /^Error: 10001 Cannot start a write transaction inside a read only transaction$/))
  // It may be over at a moment when another one has its turn.
  base.within(true, () => {
    well(ask('txn_close', txn))
    base.put('Tea', {})
  })
  assert.deepEqual([base.count('Tea'), inThread(1, () => base.count('Tea'))], [8, 8])
  // What goes wrong in one of them is not for the others to hear.
  assert.equal(inThread(1, () => base.remove('Tea', 0)), 10002)
  assert.deepEqual([ask('last_error_code'), inThread(1, () => ask('last_error_code'))], [0, 10002])
})

test('о переменах слышит тот, кто о них просил, и только когда они записаны', async () => {
  const { open, ask, machine, made } = await engine()
  const base = filled(open())
  const heard = []
  const line = (name) => machine.port((said) => heard.push([name, said && [...said]]))
  const all = made(ask('dart_observe', base.store, line('all')))
  made(ask('dart_observe_single_type', base.store, 2, line('shops')))
  base.put('Tea', { name: 'новый' })
  base.within(true, () => {
    base.put('Shop', { code: 'x' })
    assert.equal(heard.length, 1, 'nothing is said before the end')
    base.put('Tea', {})
  })
  assert.throws(() => base.put('Shop', { code: 'x' }))
  base.remove('Tea', 99)
  base.tie(1, 1, 1)
  assert.deepEqual(heard, [['all', [1]], ['all', [2, 1]], ['shops', null]])
  ask('observer_close', all)
  // The teas of a shop that goes change before that does.
  base.remove('Shop', 10)
  base.put('Tag', { label: 'z' })
  assert.deepEqual(heard.slice(3), [['shops', null]])
  // Nobody leads there, but to the next one. All of them together go after all that has led to them.
  base.put('Shop', { id: 5 })
  heard.length = 0
  made(ask('dart_observe', base.store, line('all')))
  ask('box_remove_all', base.box('Shop'), 0)
  assert.deepEqual(heard, [['shops', null], ['all', [1, 2]]])
  base.close()
})

test('что кладётся потом, получает номер сразу, а ложится одной записью', async () => {
  const { open, ask, machine } = await engine()
  const base = filled(open())
  const heard = []
  ask('dart_observe', base.store, machine.port((said) => heard.push([...said])))
  assert.deepEqual([base.later('Shop', { code: 'one' }), base.later('Shop', { code: 'msk' }), base.later('Shop', { code: 'two' })], [31, 32, 33])
  assert.equal(base.count('Shop'), 3)
  assert.equal(ask('store_await_async_completion', base.store), true)
  assert.deepEqual([base.all('Shop').map(({ code }) => code), heard], [['msk', 'spb', 'kzn', 'one', 'two'], [[2]]], 'one that does not go is left out')
  assert.throws(() => base.later('Shop', { code: 'three' }, 3), /^Error: 10002 Putting object failed because ID is not set \(zero\) for object to update$/)
  base.later('Shop', { code: 'three' })
  await new Promise((done) => setTimeout(done, 20))
  assert.equal(base.count('Shop'), 6)
  // Whoever waits for the end hears how it went.
  const said = []
  const put = (values, mode) => {
    const bytes = bytesOf(SHOP, values)
    const at = machine.alloc(bytes.length)
    new Uint8Array(machine.buffer).set(bytes, at)
    return ask('dart_async_put_object', base.box('Shop'), machine.port((one) => said.push(one)), at, bytes.length, mode)
  }
  assert.deepEqual([put({ code: 'four' }, 1), put({ id: 20, code: 'y' }, 2), put({ id: 21 }, 3), put({ code: 'four' }, 1)], [35, 20, 21, 36])
  base.close()
  assert.deepEqual(said.map((one) => one?.slice(0, 30)), [undefined, "Can't insert - object with the", "Can't update - object with the", 'Unique constraint for Shop.cod'])
})

test('поиск: числа, тексты, списки и то, чего нет', async () => {
  const { open, ask, read } = await engine()
  const base = filled(open())
  const found = (...conditions) => base.query('Tea', (level) => conditions.forEach(([property, sign, ...told]) => assert.ok(level.on(property, sign, ...told)))).ids()
  assert.deepEqual(found(), [1, 2, 3, 4, 5])
  assert.deepEqual(found(['count', 'greater_than', 3]), [1, 3])
  assert.deepEqual(found(['count', 'between', 5, -2]), [1, 2, 5], 'it does not matter which one is first')
  assert.deepEqual([found(['count', 'not_equals', 3]), found(['count', 'not_in', [3]])], [[1, 3, 5], [1, 3, 4, 5]], 'only the second one finds what has no value')
  assert.deepEqual([found(['count', 'null']), found(['name', 'not_null'])], [[4], [1, 2, 3, 4]])
  assert.deepEqual([found(['price', 'less_or_equal', 7.25]), found(['price', 'between', 5, 10])], [[2, 3], [3, 4]])
  assert.deepEqual([found(['isOpen', 'equals', 1]), found(['grade', 'greater_than', 100])], [[1, 4], [5]], 'a sign of a text is never less than none')
  assert.deepEqual([found(['grade', 'between', 0, -5]), found(['grade', 'between', 60, 70])], [[5], [3]], 'but here it may be')
  assert.throws(() => base.query('Tea', (level) => level.on('grade', 'between', 0, 40000)), /^Error: 10004 Numeric overflow: 40000 can not be cast to the target type because it would result in -25536$/)
  assert.deepEqual([found(['name', 'starts_with', 'assam', false]), found(['name', 'starts_with', 'assam'])], [[2, 3], [3]])
  assert.deepEqual([found(['name', 'contains', 'ХУН', false]), found(['name', 'contains', 'GOLD', false])], [[], [3]], 'only letters of English are small and capital ones')
  assert.deepEqual([found(['name', 'less_than', 'a']), found(['name', 'in', ['Сенча', 'Assam', 'нет']])], [[2], [2, 4]])
  assert.equal(base.query('Tea', (level) => level.on('name', 'in', ['Assam', 'x', 'ASSAM'], false)).words(), 'name in(i) ["x", "assam"]')
  assert.deepEqual([found(['notes', 'contains_element', 'дым']), found(['notes', 'contains_element', 'MALT', false])], [[1], [2]])
  assert.deepEqual(found(['count', 'greater_than', 0], ['price', 'greater_than', 5]), [1, 3])
  base.query('Tea', (level) => {
    const some = level.any(level.on('name', 'equals', 'Assam'), level.all(level.on('count', 'less_than', 0), level.on('name', 'null')))
    assert.equal(some, 5)
    level.on('shopId', 'equals', 20)
  }).find().forEach(({ id }, i) => assert.equal(id, [2, 5][i]))
  assert.throws(() => found(['count', 'equals', 2 ** 40]), /AssertionError/)
  assert.throws(() => base.query('Tea', (level) => level.on('grade', 'equals', 70000)), /^Error: 10004 Numeric overflow: 70000 can not be cast to the target type because it would result in 4464$/)
  assert.throws(() => base.query('Tea', (level) => level.on(99, 'null')), /^Error: 10002 Property ID 99 not found in entity Tea$/)
  // What is wrong stays the last thing that has gone wrong until somebody asks for it.
  assert.deepEqual([ask('last_error_code'), read(ask('last_error_message'))], [10002, 'Property ID 99 not found in entity Tea'])
  const wrong = (level) => level.on('grade', 'equals', 70000)
  assert.throws(() => base.query('Shop', (level) => wrong(level.linkBack('Tea', 'shopId'))), /^Error: 10004 /, 'a question is as wrong as what hangs on it')
  assert.deepEqual(base.query('Tea', (level) => wrong(level.link('shopId', 'Shop').linkBack('Tea', 'shopId'))).ids(), [1, 2, 3, 5], 'but a phone looks no deeper than that')
})

test('порядок, часть найденного, и новые значения в готовом вопросе', async () => {
  const { open } = await engine()
  const base = filled(open())
  const by = (...orders) => base.query('Tea', (level) => orders.forEach((one) => level.order(...one))).ids()
  assert.deepEqual([by(['count']), by(['count', ORDER.down]), by(['count', ORDER.down | ORDER.last]), by(['count', ORDER.zero])], [[4, 5, 2, 1, 3], [3, 1, 2, 5, 4], [4, 3, 1, 2, 5], [5, 4, 2, 1, 3]], 'no number counts as the least one, or as the greatest')
  assert.deepEqual([by(['name']), by(['name', ORDER.exact]), by(['name', ORDER.last])], [[5, 2, 3, 1, 4], [5, 2, 3, 1, 4], [2, 3, 1, 4, 5]])
  assert.deepEqual([by(['isOpen', ORDER.down], ['price']), by(['grade']), by(['grade', ORDER.unsigned])], [[4, 1, 5, 3, 2], [1, 2, 4, 5, 3], [1, 2, 4, 3, 5]], 'what is not open and what nobody knows of are the same')
  for (const name of ['notes', 'shopId']) assert.throws(() => by([name]), new RegExp(`^Error: 10098 Order: Unsupported type for property ${name}$`))
  assert.throws(() => by(['name', ORDER.zero]), /^Error: 10002 NULLS_ZERO order flag is not supported for strings$/)
  assert.throws(() => by(['name', ORDER.zero], ['notes'], ['count', ORDER.zero | ORDER.last]), /^Error: 10002 Only one of the NULLS order flags may be used$/, 'the last one is looked at first')

  const query = base.query('Tea', (level) => {
    level.on('count', 'greater_than', 0)
    level.on('name', 'contains', 'a')
    level.called('words')
    level.order('count', ORDER.down)
  })
  assert.deepEqual([query.ids(), query.count(), names(query.find()), names(query.find(1))], [[3, 2], 2, ['assam gold', 'Assam'], ['assam gold']])
  assert.deepEqual([query.part(1, 5).ids(), query.part(0, 1).ids(), query.count()], [[2], [3], 1])
  assert.throws(() => query.remove(), /^Error: 10001 Query limit\/offset are not supported by remove\(\) at this moment\.$/)
  assert.throws(() => query.part(1, 0).count(), /^Error: 10098 Query offset is not supported by count\(\) at this moment\.$/)
  const copy = query.part(0, 0).copy()
  query.set('count', 'int', 4)
  query.setCalled('words', 'string', 'Пао')
  assert.deepEqual([query.ids(), copy.ids()], [[1], [3, 2]])
  assert.equal(query.words(), '(count > 4\n AND name contains "Пао")')
  assert.throws(() => query.set('price', 'double', 1), /^Error: 10002 Query condition not found for entity 1 property 4$/)
  assert.throws(() => query.setCalled('other', 'int', 1), /^Error: 10002 Parameter alias unavailable: other$/)
  assert.throws(() => query.set('count', '2ints', 1, 2), /^Error: 10002 Parameter type does not match with condition$/)
  assert.deepEqual([copy.remove(), base.count('Tea')], [2, 3])
  query.close()
})

test('условию дают другое значение, и если оно не того рода, об этом сказано', async () => {
  const { open, longs, listAt, words } = await engine()
  const base = open()
  const given = (property, sign, value, how, ...told) => {
    const query = base.query('Tea', (level) => {
      level.on(property, sign, ...value)
      level.called('x')
    })
    query.setCalled('x', how, ...told)
    return query.words()
  }
  const photo = Uint8Array.of(1)
  assert.deepEqual(
    [given('name', 'equals', ['a'], 'string', 'b'), given('notes', 'contains_element', ['a'], 'string', 'b'), given('count', 'less_than', [1], 'double', 5.5), given('count', 'between', [1, 2], '2doubles', 7.5, 3), given('price', 'greater_than', [1], 'int', 5)],
    ['name == "b"', 'notes contains "b"', 'count < 5', 'count between 3 and 7', 'price > 5.000000'],
  )
  assert.deepEqual([given('large', 'in', [[1]], 'int64s', longs([7, 8]), 2), given('photo', 'equals', [photo], 'bytes', longs([258]), 2), given('large', 'in', [[1]], 'int64s', longs([-1]), 1), given('price', 'less_than', [1], 'double', -0)], ['large in [8|7]', 'photo == byte[2]{0x0201}', 'large in [-1]', 'price < -0.000000'])
  const refused = [
    ['name', 'equals', ['a'], 'int', 1, '10002 Property type expected to be a scalar or a scalar vector: Property name (2, String)'],
    ['count', 'not_in', [[1]], 'string', 'b', '10002 Property condition does not expect parameter of type string (op: in)'],
    ['name', 'null', [], 'string', 'b', '10002 Property condition does not expect parameter of type string (op: is null)'],
    ['count', 'equals', [1], 'strings', 0, 0, '10203 Wrong query parameter type. Property "count" is of type Int, but we expected a property of type String in this context.'],
    ['name', 'equals', ['a'], 'bytes', 0, 0, '10203 Wrong query parameter type. Property "name" is of type String, but we expected a property of type ByteVector in this context.'],
    ['price', 'less_than', [1], 'vector_float32', 0, 0, '10203 Wrong query parameter type. Property "price" is of type Double, but we expected a property of type FloatVector in this context.'],
    ['count', 'in', [[1]], 'int64s', longs([7]), 1, '10002 The given integer values are of size 8 but the condition expects values of size 4'],
    ...[['photo', 'equals', [photo], 'int', 1], ['name', 'equals', ['a'], 'strings', listAt(words('b'), 0), 1], ['count', 'null', [], 'int', 1], ['count', 'between', [1, 2], 'int', 1], ['count', 'equals', [1], 'int64s', longs([7]), 1]].map((one) => [...one, '10002 Parameter type does not match with condition']),
  ]
  for (const told of refused) assert.throws(() => given(...told.slice(0, -1)), { message: told.at(-1) })
})

test('поиск по тому, на что объекты ссылаются и что ссылается на них', async () => {
  const { open } = await engine()
  const base = filled(open())
  for (const [from, to] of [[1, 2], [2, 2], [3, 1]]) base.tie(1, from, to)
  const teas = base.query('Tea', (level) => level.link('shopId', 'Shop').on('town', 'starts_with', 'Мос'))
  assert.deepEqual(teas.ids(), [1, 3])
  const shops = base.query('Shop', (level) => {
    level.on('id', 'greater_than', 0)
    level.linkBack('Tea', 'shopId').on('count', 'less_than', 0)
  })
  assert.deepEqual(shops.ids(), [20])
  const both = base.query('Tea', (level) => {
    const tags = level.linkMany(1, 'Tag')
    tags.on('label', 'equals', 'летний')
    level.link('shopId', 'Shop').on('code', 'equals', 'msk')
  })
  assert.deepEqual(both.ids(), [1])
  assert.equal(both.words(), 'TRUE\n| Link Tag via standalone Relation 1 (tags) (from entity 1 to 3) with conditions: label == "летний"\n| Link Shop via shopId with conditions: code == "msk"')
  assert.equal(both.about(), 'Query for entity Tea with 1 conditions with properties name, name with 2 links')
  // What is beside comes first, and what has come last of that. A phone looks for all names among those of the first kind.
  const deep = base.query('Tea', (level) => {
    level.on('name', 'not_null')
    const shops = level.link('shopId', 'Shop')
    shops.on('town', 'not_null')
    shops.on('id', 'greater_than', 0)
    shops.linkBack('Tea', 'shopId').on(12, 'not_null')
    level.linkMany(1, 'Tag').on('label', 'not_null')
  })
  assert.equal(deep.about(), 'Query for entity Tea with 1 conditions with properties name, count, id, light, name with 2 links')
  assert.deepEqual(base.query('Tag', (level) => level.linkManyBack(1, 'Tea').on('name', 'not_null')).ids(), [1, 2])
  assert.throws(() => base.query('Shop', (level) => level.count('Tea', 'shopId', 1) && level.called('a')), /^Error: 10001 State condition failed: "condition\.withProperty\(\)" \(L507\)$/)
  assert.deepEqual([0, 1, 2].map((count) => base.query('Shop', (level) => level.count('Tea', 'shopId', count)).ids()), [[30], [], [10, 20]])
  // A tag that is asked for from there leads to what leads to it.
  assert.deepEqual(base.query('Shop', (level) => level.linkBack('Tea', 'shopId').linkMany(1, 'Tag').on('label', 'equals', 'зимний')).ids(), [10])
})

test('среди многих объектов индекс находит те же, что и просмотр всех', async () => {
  const { open, well } = await engine()
  const base = open()
  for (let i = 1; i <= 30; i++) base.put('Shop', { id: i, code: `s${i}`, town: i % 3 ? 'Москва' : 'Казань' })
  for (const label of ['зимний', 'летний']) base.put('Tag', { label })
  const teas = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: i % 11 ? `${i % 4 ? 'сорт' : 'Сорт'} ${i % 40}` : null, count: i % 7, shopId: i % 31 }))
  for (const tea of teas) base.put('Tea', { ...tea, id: 0 })
  for (const id of [150, 3, 77]) base.tie(1, id, 2)
  const found = (build) => base.query('Tea', build).ids()
  const those = (fits) => teas.filter(fits).map(({ id }) => id)
  const check = (length, build, fits) => {
    assert.equal(those(fits).length, length)
    assert.deepEqual(found(build), those(fits))
  }
  check(5, (level) => level.on('name', 'equals', 'сорт 3'), ({ name }) => name === 'сорт 3')
  check(9, (level) => level.on('name', 'in', ['сорт 7', 'Сорт 4', 'нет такого', 'сорт 7']), ({ name }) => name === 'сорт 7' || name === 'Сорт 4')
  check(1, (level) => level.on('name', 'equals', 'сорт 3') && level.on('count', 'less_than', 2), ({ name, count }) => name === 'сорт 3' && count < 2)
  check(3, (level) => level.on('id', 'in', [150, 1000, 3, 77, 3]), ({ id }) => [3, 77, 150].includes(id))
  check(1, (level) => level.on('id', 'equals', 200), ({ id }) => id === 200)
  check(7, (level) => level.on('shopId', 'equals', 0), ({ shopId }) => !shopId)
  check(7, (level) => level.on('shopId', 'equals', 4), ({ shopId }) => shopId === 4)
  // With a choice an index says nothing of the whole.
  check(8, (level) => level.any(level.on('name', 'equals', 'сорт 3'), level.on('id', 'in', [1, 2, 3, 4])), ({ name, id }) => name === 'сорт 3' || id < 5)
  check(13, (level) => level.link('shopId', 'Shop').on('code', 'in', ['s4', 's30']), ({ shopId }) => shopId === 4 || shopId === 30)
  check(3, (level) => level.linkMany(1, 'Tag').on('label', 'equals', 'летний'), ({ id }) => [3, 77, 150].includes(id))
  assert.deepEqual(base.query('Shop', (level) => level.linkBack('Tea', 'shopId').on('id', 'equals', 36)).ids(), [4])
  // What has gone is gone from there too.
  well(base.remove('Tea', teas.find(({ name }) => name === 'сорт 3').id))
  assert.deepEqual(found((level) => level.on('name', 'equals', 'сорт 3')), those(({ name }) => name === 'сорт 3').slice(1))
})

test('маленькое число меньше нуля по индексу не находится, как и на телефоне', async () => {
  const { open } = await engine()
  const sizes = ['byte', 'short', 'int', 'long']
  const base = open([{ id: 1, name: 'Count', properties: { id: ['long', { flags: FLAG.id }], ...Object.fromEntries(sizes.flatMap((name) => [[name, [name, { flags: FLAG.indexed }]], [`${name}Free`, [name]]])) } }])
  for (const value of [-1, 5]) base.put('Count', Object.fromEntries(sizes.flatMap((name) => [[name, value], [`${name}Free`, value]])))
  const found = (build) => base.query('Count', build).ids()
  const equals = (name, value) => found((level) => level.on(name, 'equals', value))
  assert.deepEqual(sizes.map((name) => [equals(name, -1), equals(`${name}Free`, -1), equals(name, 5)]), [[[], [1], [2]], [[], [1], [2]], [[1], [1], [2]], [[1], [1], [2]]])
  assert.deepEqual([found((level) => level.on('byte', 'less_than', 0)), found((level) => level.any(level.on('byte', 'equals', -1), level.on('int', 'equals', 7)))], [[1], [1]], 'but it is when it is looked for in another way')
})

test('подсчёты по одному полю', async () => {
  const { open } = await engine()
  const base = filled(open())
  base.put('Tea', { name: 'ASSAM', count: 3, large: -1 })
  const all = base.query('Tea')
  const [count, name, price] = ['count', 'name', 'price'].map((one) => all.property(one))
  assert.deepEqual([count.count(), count.min(), count.max(), count.sum(), count.middle()], [5, [-2, 5], [8, 5], [17, 5], [3.4, 5]])
  assert.deepEqual([price.leastOf(), price.sumOf()], [[4, 4], [32.75, 4]])
  assert.deepEqual([count.ints(), count.ints(0)], [[5, 3, 8, -2, 3], [5, 3, 8, 0, -2, 3]])
  assert.deepEqual([name.texts(), name.texts('нет')[4]], [['Да Хун Пао', 'Assam', 'assam gold', 'Сенча', 'ASSAM'], 'нет'])
  name.once(false)
  assert.deepEqual([name.texts().sort(), name.count()], [['Assam', 'assam gold', 'Да Хун Пао', 'Сенча'], 4])
  count.once()
  assert.throws(() => count.sum(), /^Error: 10002 This method doesn't support 'distinct'$/)
  const small = [0.1, -1e300, 1e300, -3].map((price) => base.put('Tea', { price }))
  const few = base.query('Tea', (level) => level.on('id', 'in', small)).property('price')
  assert.deepEqual([few.sumOf(), few.middle()], [[-2.9, 4], [-0.725, 4]], 'what is small is not lost beside what is great')
  for (const id of small) base.remove('Tea', id)
  const none = base.query('Tea', (level) => level.on('count', 'greater_than', 100))
  assert.deepEqual([none.property('count').max(), none.property('price').sumOf(), none.property('price').middle()], [[0, 0], [0, 0], [NaN, 0]])
  base.put('Tea', { large: 100 })
  assert.throws(() => base.query('Tea').property('large').sum(), /^Error: 10004 Numeric overflow: 18446744073709551615 \+ 100$/)
  base.remove('Tea', 6)
  base.put('Tea', { large: 2 ** 63 - 1024 })
  assert.throws(() => base.query('Tea').property('large').sum(), /^Error: 10004 Numeric overflow: 9223372036854775907 conversion to signed int 64$/)
  const some = base.query('Tea')
  const counts = some.property('count')
  some.part(0, 1)
  assert.equal(counts.count(), 4, 'a part that is told later does not matter to it')
  assert.throws(() => some.property('count'), /^Error: 10001 Query limit\/offset are not supported by prop\(\) at this moment\.$/)
  const shops = base.query('Tea').property('shopId')
  assert.deepEqual(shops.max(), [20, 5])
  assert.throws(() => shops.sum(), /^Error: 10001 Cannot calculate sum\. This function is for integer types only\. This operation is not supported for Property shopId \(7, Relation\)$/)
  assert.throws(() => shops.middle(), /^Error: 10001 Cannot calculate sum\. This operation is not supported for Property shopId \(7, Relation\)$/)
})

test('ближайшие: сначала столько ближайших, потом остальные условия', async () => {
  const { open } = await engine()
  const base = open()
  for (const [x, y] of [[0, 0], [1, 1], [3, 4], [-1, 0], [0.5, 0]]) base.put('Tea', { place: [x, y], count: x })
  base.put('Tea', {})
  base.put('Tea', { place: [9] })
  const near = (most, more = () => {}) => base.query('Tea', (level) => {
    level.near('place', [0, 0], most)
    more(level)
  })
  assert.deepEqual([near(3).ids(), near(3).scores(), near(3).findScored()], [[1, 4, 5], [[1, 0], [5, 0.25], [4, 1]], [[1, 0], [5, 0.25], [4, 1]]])
  assert.deepEqual(near(3, (level) => level.on('count', 'less_than', 0)).ids(), [4])
  assert.equal(near(3).words(), 'place nearest neighbors 2 dims, 3 max')
  const query = near(9)
  assert.deepEqual(query.ids(), [1, 2, 3, 4, 5])
  query.set('place', 'int', 1)
  assert.deepEqual(query.ids(), [1])
  query.set('place', 'int', -1)
  assert.deepEqual([query.ids(), query.words()], [[1, 2, 3, 4, 5], 'place nearest neighbors 2 dims, 18446744073709551615 max'])
  assert.throws(() => base.query('Tea', (level) => level.near('light', [1], 1)), /^Error: 10002 Property "light" of Tea is expected to have an HNSW index$/)
})

test('с шестой версии ближайших ищут среди тех, кто подходит под остальные условия, а пустое стоит перед всеми числами', async () => {
  const { ask, open } = await engine()
  ask('version_is_at_least', 6, 0, 0)
  const base = open([{ ...TEA, properties: { ...TEA.properties, other: ['floats', { near: { size: 2, distance: 1 } }] } }, SHOP, TAG])
  for (let i = 1; i <= 8; i++) base.put('Tea', { count: i, place: [i, 0], other: [9 - i, 0], price: i % 3 ? (i - 6) / 2 : null })
  const near = (...asks) => base.query('Tea', (level) => asks.forEach((ask) => ask(level)))
  const place = (most) => (level) => level.near('place', [0, 0], most), other = (most) => (level) => level.near('other', [0, 0], most), late = (level) => level.on('count', 'greater_than', 3)
  assert.deepEqual([near(place(3)).ids(), near(place(3), late).scores(), near(late, place(3)).ids()], [[1, 2, 3], [[4, 16], [5, 25], [6, 36]], [4, 5, 6]])
  assert.deepEqual([near(place(2), other(4)).scores(), near(other(4), place(2)).scores()], [[[5, 25], [6, 36]], [[2, 49], [1, 64]]], 'the first of two looks among those that the other one has found')
  assert.deepEqual([near(place(2), late).count(), near(place(2), late).remove(), base.count('Tea')], [2, 2, 6])
  const by = (flags) => base.query('Tea', (level) => level.order('price', flags)).ids()
  assert.deepEqual([by(0), by(ORDER.down), by(ORDER.last)], [[3, 6, 1, 2, 7, 8], [8, 7, 2, 1, 3, 6], [1, 2, 7, 8, 3, 6]])
})

test('базу открывают снова, с новыми полями и без старых, а две сразу в одном месте не бывают', async () => {
  const files = new Shelf()
  const { open, ask, words, baseAt, made, well, files: same } = await engine(files)
  assert.equal(same, files)
  const base = filled(open())
  base.tie(1, 1, 2)
  base.remove('Tea', 5)
  assert.throws(() => open(), new RegExp(`^Error: 10001 Cannot open store: another store is still open using the same path: "${DIR}"$`))
  assert.deepEqual([ask('store_is_open', words(`${DIR}/`)), ask('store_is_open', words('/phone/other'))], [true, false])
  const other = baseAt(made(ask('store_attach', words(DIR))), MODEL)
  base.close()
  assert.equal(other.count('Tea'), 4, 'it is open for as long as somebody has it')
  assert.ok(ask('db_file_size', words(DIR)) >= 24576)
  other.close()
  assert.equal(ask('store_is_open', words(DIR)), false)

  // A field more, one less, and another kind of objects. What is there stays, and an id that is free at the end is given again.
  const cup = { id: 4, name: 'Cup', properties: { id: ['long', { flags: FLAG.id }], color: ['text'] } }
  const next = open([{ ...TEA, properties: { ...TEA.properties, year: ['int'] } }, { ...SHOP, properties: { id: SHOP.properties.id, code: SHOP.properties.code }, last: 3 }, TAG, cup])
  assert.deepEqual([next.get('Tea', 1).name, next.tagsOf(1), next.teasIn(10), next.put('Tea', {}), next.put('Cup', { color: 'red' })], ['Да Хун Пао', [2], [1, 3], 5, 1])
  next.close()

  // A phone would not open this one. Here it opens with all that goes with it, and the console tells of the rest.
  const said = []
  const { warn } = console
  console.warn = (line) => said.push(line)
  const changed = open([{ ...TEA, properties: { ...TEA.properties, count: ['text'] }, last: 13 }, SHOP, TAG, cup])
  console.warn = warn
  assert.match(said.join(), /Existing Property count \(3, Int\) of entity Tea is not compatible with the new type String/)
  assert.deepEqual(changed.get('Tea', 1), { id: 1, name: 'Да Хун Пао', price: 12.5, isOpen: true, shopId: 10, notes: ['дым', 'мёд'] })
  changed.close()
  well(ask('remove_db_files', words(DIR)))
  assert.equal(ask('db_file_size', words(DIR)), 0)
  const empty = open()
  assert.equal(empty.count('Tea'), 0)
  empty.close()
  files.write(`${DIR}/data.mdb`, new Uint8Array(4096))
  assert.throws(() => open(), /^Error: 10199 Tasweer cannot read a database file that was made on a phone$/)
})

test('база, которая только в памяти, живёт до тех пор, пока её не уберут', async () => {
  const { open, ask, words, files } = await engine()
  const dir = 'memory:tea'
  const base = filled(open(MODEL, { dir }))
  base.close()
  const again = open(MODEL, { dir })
  assert.deepEqual([again.count('Tea'), [...files.names('/')].length], [5, 0])
  again.close()
  ask('remove_db_files', words(dir))
  const next = open(MODEL, { dir })
  assert.equal(next.count('Tea'), 0)
  next.close()
  assert.throws(() => open([]), /^Error: 10001 No entities added$/)
})

test('что приложение спросит ещё: версия, умения, и чего у функций нет', async () => {
  const { ask, read, machine, open, floats } = await engine()
  assert.ok(machine.has('libobjectbox-jni.so') && machine.has(''))
  assert.equal(ask('version_is_at_least', 5, 3, 2), true)
  assert.ok('5.3.2-2026-05-05'.localeCompare(read(ask('version_core_string'))) < 0)
  assert.deepEqual([3, 5, 14].map((one) => ask('has_feature', one)), [false, false, true])
  assert.deepEqual([ask('dart_init_api', 0), ask('last_error_code'), ask('last_error_message')], [0, 0, 0])
  const levels = [ask('log_level_get'), ask('log_level_set', 5), ask('log_level_get')]
  assert.deepEqual(levels, [4, undefined, 5])
  const { store } = open()
  assert.deepEqual([ask('store_size', store), ask('store_size_on_disk', store), ask('store_opened_with_previous_commit', store)], [24576, 24576, false])
  // How far one place is from another, and how near that is as a number up to one.
  const far = (way, one, other) => Number(ask('vector_distance_float32', way, floats(one), floats(other), one.length).toFixed(4))
  assert.deepEqual([far(1, [1, 2], [3, 5]), far(2, [0.6, 0.8], [0.8, 0.6]), far(6, [1, 2], [3, 5]), far(7, [1], [1])], [13, 0.04, 400.7358, NaN])
  const near = (way, ...all) => all.map((one) => Number(ask('vector_distance_to_relevance', way, one).toFixed(5)))
  assert.deepEqual([near(1, -1, 0, 0.1, 1, 10, 20000, NaN), near(2, -1, 0.5, 3), near(6, 1)], [[1, 1, 0.51328, 0.5, 0.4873, 0.44445, 0], [1, 0.75, 0], [NaN]])
})
