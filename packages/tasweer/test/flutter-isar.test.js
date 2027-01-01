// The database isar in the page. Its package calls an engine by numbers and by places in the memory, and the one of Tasweer answers in the words of the one on a phone: what is expected here has been asked there too.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import bring from '@sqlite.org/sqlite-wasm'
import { bytesOf } from '../src/flutter/app/bytes.js'
import { libraryOn, wordsOf } from '../src/flutter/app/isar.js'
import { fromJson, idOf, idOfLink } from '../src/flutter/app/isarobject.js'
import { passFor, readLong, writeLong } from '../src/flutter/app/longs.js'
import { machineOf } from '../src/flutter/app/native.js'
import { Shelf } from '../src/flutter/app/shelf.js'
import { Sorted } from '../src/flutter/app/sorted.js'
import { begin } from '../src/flutter/app/sqlite.js'
import { xxh3 } from '../src/flutter/app/xxh3.js'

const DIR = '/phone/documents'
const FILE = `${DIR}/shop.isar`
const field = (name, type, target) => ({ name, type, ...(target && { target }) })
const place = (name, { type = 'Value', caseSensitive = false, unique = false, replace = false } = {}) => ({ name, unique, replace, properties: [{ name, type, caseSensitive }] })
const TEA = {
  name: 'Tea',
  properties: [field('box', 'Object', 'Box'), field('count', 'Long'), field('isOpen', 'Bool'), field('name', 'String'), field('price', 'Double'), field('tags', 'StringList')],
  indexes: [place('name'), place('tags', { type: 'Hash', caseSensitive: true }), place('count')],
  links: [{ name: 'shop', target: 'Shop' }],
}
const SHOP = { name: 'Shop', properties: [field('code', 'String'), field('town', 'String')], indexes: [place('code', { unique: true }), place('town', { unique: true, replace: true })], links: [] }
const BOX = { name: 'Box', embedded: true, properties: [field('color', 'String'), field('size', 'Int')] }
const SCHEMA = [TEA, SHOP, BOX]

/** The engine with some files, and short ways to ask it what the package asks. */
async function engine(files = new Shelf()) {
  const machine = machineOf(await begin(files, async () => ({ default: bring })), [libraryOn], files)
  const ask = (name, ...told) => machine.run(machine.find(`isar_${name}`), '() => Void', told)
  const view = () => new DataView(machine.buffer)
  const kept = (bytes) => {
    const at = machine.alloc(bytes.length)
    new Uint8Array(machine.buffer).set(bytes, at)
    return at
  }
  const words = (text) => (text === null ? 0 : kept(new TextEncoder().encode(`${text}\0`)))
  const read = (at, end = new Uint8Array(machine.buffer).indexOf(0, at)) => new TextDecoder().decode(new Uint8Array(machine.buffer).slice(at, end))
  const out = machine.alloc(16)
  const told = (at = out) => view().getUint32(at, true)
  /** What has gone wrong comes in the words that the app sees. */
  const well = (code) => {
    if (code) throw new Error(read(ask('get_error', code)))
  }
  const made = (name, ...more) => {
    well(ask(name, out, ...more))
    return told()
  }
  const madeOf = (name, at, ...more) => {
    well(ask(name, at, out, ...more))
    return told()
  }

  /** Opens a database. What is in it is asked by the names of its collections. */
  function open(schema = SCHEMA, name = 'shop') {
    const db = made('instance_create', words(name), words(DIR), words(JSON.stringify(schema)))
    const kindOf = (name) => schema.find((one) => one.name === name)
    const collection = (name) => madeOf('instance_get_collection', db, idOf(name))
    const number = (kind, property) => kindOf(kind).properties.map(({ name }) => name).sort().indexOf(property)
    const index = (name) => idOf(name)
    const link = (kind, name, isBack = false) => idOfLink(kind, name, isBack)
    /** Does something in a transaction that is not waited for. */
    function within(isWriting, run, isSilent = false) {
      const txn = madeOf('txn_begin', db, true, isWriting, isSilent, 0)
      let gives
      try {
        gives = run(txn)
      } catch (error) {
        ask('txn_finish', txn, false)
        throw error
      }
      well(ask('txn_finish', txn, isWriting))
      return gives
    }
    const importing = (txn, kind, list) => {
      const json = new TextEncoder().encode(typeof list === 'string' ? list : JSON.stringify(list))
      well(ask('json_import', collection(kind), txn, words('id'), kept(json), json.length))
    }
    const key = (...parts) => {
      ask('key_create', out)
      const at = told()
      for (const [type, ...value] of parts) ask(`key_add_${type}`, at, ...value)
      return at
    }
    /** @param {{ where?: (query: number) => void, filter?: number, order?: [string, boolean][], marks?: [string, boolean][], from?: number, most?: number }} about */
    function query(kind, { where, filter, order = [], marks = [], from = 0, most = -1 } = {}) {
      const at = ask('qb_create', collection(kind))
      where?.(at)
      if (filter) ask('qb_set_filter', at, filter)
      for (const [name, isForward] of order) well(ask('qb_add_sort_by', at, number(kind, name), isForward))
      for (const [name, isExact] of marks) well(ask('qb_add_distinct_by', at, number(kind, name), isExact))
      ask('qb_set_offset_limit', at, from, most)
      return ask('qb_build', at)
    }
    const json = (txn, kind, at) => {
      well(ask('q_export_json', at, collection(kind), txn, words('id'), out, out + 4))
      return read(told(), told() + told(out + 4))
    }
    const find = (kind, about) => within(false, (txn) => JSON.parse(json(txn, kind, query(kind, about))))
    const reckon = (kind, what, name, about) => within(false, (txn) => {
      well(ask('q_aggregate', collection(kind), query(kind, about), txn, what, name ? number(kind, name) : 0, out))
      return told()
    })
    return {
      db, collection, number, index, link, within, importing, key, query, json, find, reckon,
      put: (kind, ...list) => within(true, (txn) => importing(txn, kind, list)),
      ids: (kind, about) => find(kind, about).map(({ id }) => id),
      tie: (kind, name, from, to) => within(true, (txn) => well(ask('link', collection(kind), txn, link(kind, name), from, to))),
      drop: (kind, id) => within(true, (txn) => {
        well(ask('delete', collection(kind), txn, id, out))
        return view().getUint8(out) === 1
      }),
      count: (kind) => within(false, (txn) => {
        well(ask('count', collection(kind), txn, out))
        return readLong(view(), out)
      }),
      close: (isGone = false) => ask(isGone ? 'instance_close_and_delete' : 'instance_close', db),
    }
  }
  return { machine, ask, well, words, read, out, told, made, madeOf, open, files }
}

test('таблица держит порядок, сколько бы в неё ни клали и ни убирали, а прежняя её копия не меняется', () => {
  let seed = 7
  const dice = (most) => (seed = (seed * 48271) % 2147483647) % most
  const byNumber = (one, other) => one - other
  let table = Sorted.of(byNumber, Array.from({ length: 700 }, (_, i) => i * 3))
  const all = new Set(table)
  const before = []
  for (let i = 0; i < 6000; i++) {
    if (i % 1000 === 0) {
      before.push([table, [...table]])
      table = table.copy()
    }
    const one = dice(3000)
    if (dice(5) < (i < 3000 ? 3 : 2)) {
      table.put(one)
      all.add(one)
    } else assert.equal(table.drop(one), all.delete(one))
  }
  const sorted = [...all].sort(byNumber)
  assert.deepEqual([...table], sorted)
  assert.equal(table.size, sorted.length)
  assert.equal(table.last(), sorted.at(-1))
  assert.deepEqual([table.get(sorted[40]), table.get(-1)], [sorted[40], undefined])
  for (const [one, was] of before) assert.deepEqual([...one], was)
  for (const from of [-1, 0, 1500, 2999, 5000]) {
    const [up, down] = [[], []]
    table.forward((one) => one < from, (one) => up.push(one) < 5)
    table.backward((one) => one <= from, (one) => down.push(one) < 5)
    assert.deepEqual(up, sorted.filter((one) => one >= from).slice(0, 5))
    assert.deepEqual(down, sorted.filter((one) => one <= from).reverse().slice(0, 5))
  }
})

test('суммы текстов те же, что у движка на телефоне', () => {
  const sums = {
    0: '2d06800538d394c2', 1: 'c44bdff4074eecdb', 3: '5f4299fc161c9cbb', 4: '60dab036a58211f2', 8: '3a1c2d7c85af88f8', 9: 'e9612598145bb9dc', 16: '8355e3a6f61770db', 17: '9ef341a99de37328',
    128: '85c6174c7ff4c46b', 129: 'ec7642b431ba3e5a', 240: '375a384d957fe865', 241: '2e8cd95421c6d02', 1024: 'e5d78bafa45b2aa5', 1025: 'e95c42288f28186e', 5000: 'b418500fc42320ee',
  }
  for (const [size, sum] of Object.entries(sums)) assert.equal(xxh3(Uint8Array.from({ length: Number(size) }, (_, i) => i % 251)).toString(16), sum, `${size} bytes`)
  // What the package writes into the code of an app for a collection and for a link.
  assert.deepEqual([idOf('Note'), idOf('title'), idOfLink('Note', 'folder', false), idOfLink('Note', 'folder', true)], [6284318083599466921n, -7636685945352118059n, -7413392823172015744n, 2063428761569508819n].map(Number))
})

test('объекты находятся по номеру, по месту и по словам, и приходят в том порядке, в котором просят', async () => {
  const { ask, words, open, madeOf } = await engine()
  const shop = open()
  shop.put('Tea',
    { name: 'Улун', count: 3, price: 10.5, isOpen: true, tags: ['лист', 'Китай'], box: { color: 'red', size: 2 } },
    { name: 'Пуэр', count: null, price: null, tags: [] },
    { id: 7, name: 'улун', count: 3, price: -0, isOpen: false, tags: ['лист'] },
    { name: 'Ассам', count: 9007199254740991, price: 1e21, box: { size: 5 } })
  assert.deepEqual(shop.find('Tea')[0], { box: { color: 'red', size: 2 }, count: 3, id: 1, isOpen: true, name: 'Улун', price: 10.5, tags: ['лист', 'Китай'] })
  assert.deepEqual(shop.ids('Tea'), [1, 2, 7, 8])
  // Nothing comes first, and the next one decides where the first is the same.
  assert.deepEqual(shop.ids('Tea', { order: [['count', true], ['price', true]] }), [2, 7, 1, 8])
  assert.deepEqual(shop.ids('Tea', { order: [['price', false]] }), [8, 1, 7, 2])
  assert.deepEqual(shop.ids('Tea', { marks: [['count', true]] }), [1, 2, 8])
  // Without an order the first ones are left out before those that are the same, and with one after them.
  assert.deepEqual(shop.ids('Tea', { marks: [['name', false]], from: 1 }), [2, 7, 8])
  assert.deepEqual(shop.ids('Tea', { order: [['name', true]], marks: [['name', false]], from: 1 }), [2, 1])
  const byName = (name, isExact = false) => (query) => {
    const ends = [0, 0].map(() => shop.key(['string', words(name), isExact]))
    assert.equal(ask('qb_add_index_where_clause', query, shop.index('name'), ...ends, true, false), 0)
  }
  assert.deepEqual(shop.ids('Tea', { where: byName('УЛУН') }), [1, 7])
  const text = (name, value, isExact) => madeOf(`filter_string_${name}`, shop.collection('Tea'), words(value), isExact, 0, shop.number('Tea', 'name'))
  assert.deepEqual(shop.ids('Tea', { filter: text('starts_with', 'ул', false) }), [1, 7])
  assert.deepEqual(shop.ids('Tea', { filter: text('contains', 'с', true) }), [8])
  // For a star there may be anything, and for a question mark one byte.
  assert.deepEqual(shop.ids('Tea', { filter: text('matches', '??л*н', false) }), [1, 7])
  const inBox = madeOf('filter_long', shop.collection('Tea'), 1, false, 9, true, idOf('Box'), 1)
  assert.deepEqual(shop.ids('Tea', { filter: madeOf('filter_object', shop.collection('Tea'), inBox, 0, 0) }), [1, 8])
})

test('объект приложение пишет байтами само, и берёт его так же', async () => {
  const { ask, machine, words, open, well, out, told } = await engine()
  const shop = open()
  const view = () => new DataView(machine.buffer)
  const properties = [{ name: 'code', type: 'String', at: 2 }, { name: 'town', type: 'String', at: 5 }]
  // Where each property lies is asked for once. The last one says how long the first part of an object is.
  assert.equal(ask('get_offsets', shop.collection('Shop'), 0, out), 8)
  assert.deepEqual([told(), told(out + 4)], [2, 5])
  /** Some objects, each with its id, or with the least number for one that has none yet. */
  const set = (list) => {
    const from = machine.alloc(16 * list.length)
    list.forEach(({ id = -(2 ** 63), ...own }, i) => {
      const bytes = fromJson(own, properties, new Map())
      const at = machine.alloc(bytes.length)
      new Uint8Array(machine.buffer).set(bytes, at)
      writeLong(view(), from + 16 * i, id)
      view().setUint32(from + 16 * i + 8, at, true)
      view().setUint32(from + 16 * i + 12, bytes.length, true)
    })
    const at = machine.alloc(8)
    view().setUint32(at, from, true)
    view().setUint32(at + 4, list.length, true)
    return { at, ids: () => list.map((_, i) => readLong(view(), from + 16 * i)), sizes: () => list.map((_, i) => view().getUint32(from + 16 * i + 12, true)) }
  }
  const first = set([{ code: 'a', town: 'Казань' }, { code: 'b', town: 'Омск' }, { id: 12, code: 'c', town: null }])
  shop.within(true, (txn) => well(ask('put_all', shop.collection('Shop'), txn, first.at)))
  assert.deepEqual(first.ids(), [1, 2, 12])
  assert.deepEqual(shop.find('Shop'), [{ code: 'a', id: 1, town: 'Казань' }, { code: 'b', id: 2, town: 'Омск' }, { code: 'c', id: 12, town: null }])
  // By the place of a town an object takes that of another one, with its id.
  const again = set([{ code: 'z', town: 'ОМСК' }])
  shop.within(true, (txn) => well(ask('put_all_by_index', shop.collection('Shop'), txn, shop.index('town'), again.at)))
  assert.deepEqual([again.ids(), shop.find('Shop')[1]], [[2], { code: 'z', id: 2, town: 'ОМСК' }])
  const asked = set([{ id: 12 }, { id: 5 }, { id: 1 }])
  shop.within(false, (txn) => {
    well(ask('get_all', shop.collection('Shop'), txn, asked.at))
    assert.deepEqual(asked.sizes(), [fromJson({ code: 'c' }, properties, new Map()).length, 0, fromJson({ code: 'a', town: 'Казань' }, properties, new Map()).length])
    // What has been handed over lies there until the end of the transaction.
    const place = told(told(asked.at) + 8)
    assert.deepEqual([...new Uint8Array(machine.buffer, place + 8, 4)], [1, 0, 0, ...bytesOf('c')])
  })
  shop.within(true, (txn) => {
    const ids = machine.alloc(24)
    ;[1, 5, 12].forEach((id, i) => writeLong(view(), ids + 8 * i, id))
    well(ask('delete_all', shop.collection('Shop'), txn, ids, 3, out))
    assert.equal(told(), 2)
    assert.equal(ask('q_find', shop.query('Shop'), txn, out, 10), 0)
    assert.equal(told(out + 4), 1)
    assert.ok(words('') > 0)
  })
})

test('место, которое бывает только одно: второй объект туда не ложится или занимает его', async () => {
  const { ask, words, open, well, read, out, told } = await engine()
  const shop = open()
  shop.put('Shop', { code: 'a', town: 'Казань' }, { code: 'b', town: 'Омск' })
  assert.throws(() => shop.put('Shop', { code: 'c', town: 'Тула' }, { code: 'A', town: 'Пермь' }), { message: 'Unique index violated.' })
  // Nothing is left of what was put together with it.
  assert.deepEqual(shop.find('Shop').map(({ code }) => code), ['a', 'b'])
  // The place of a town is taken by who comes last, and an object may come back with other values.
  shop.put('Shop', { code: 'c', town: 'омск' }, { id: 1, code: 'd', town: 'Казань' })
  const now = shop.find('Shop')
  assert.deepEqual(now.map(({ id, code, town }) => `${id} ${code} ${town}`), ['1 d Казань', '5 c омск'])
  assert.equal(shop.drop('Shop', 2), false)
  assert.equal(shop.drop('Shop', 5), true)
  assert.equal(shop.count('Shop'), 1)
  shop.within(true, (txn) => {
    well(ask('delete_by_index', shop.collection('Shop'), txn, shop.index('code'), shop.key(['string', words('D'), false]), out))
    well(ask('clear', shop.collection('Shop'), txn))
  })
  // Who has been cleared begins anew.
  shop.put('Shop', { code: 'e', town: null })
  assert.deepEqual(shop.ids('Shop'), [1])
})

test('связи видны с обеих сторон, и уходят вместе с объектом', async () => {
  const { ask, words, open, well, madeOf } = await engine()
  const shop = open()
  shop.put('Tea', { name: 'Улун' }, { name: 'Пуэр' }, { name: 'Ассам' })
  shop.put('Shop', { code: 'a', town: 'Казань' }, { code: 'b', town: 'Омск' })
  for (const [tea, to] of [[1, 1], [3, 1], [2, 2], [3, 9]]) shop.tie('Tea', 'shop', tea, to)
  const at = (kind, id, isBack) => shop.ids(isBack ? 'Tea' : 'Shop', { where: (query) => assert.equal(ask('qb_add_link_where_clause', query, shop.collection(kind), shop.link('Tea', 'shop', isBack), id), 0) })
  assert.deepEqual([at('Tea', 1, false), at('Tea', 3, false), at('Shop', 1, true)], [[1], [1], [1, 3]])
  const inOmsk = madeOf('filter_string_contains', shop.collection('Shop'), words('омск'), false, 0, shop.number('Shop', 'town'))
  assert.deepEqual(shop.ids('Tea', { filter: madeOf('filter_link', shop.collection('Tea'), inOmsk, shop.link('Tea', 'shop')) }), [2])
  assert.deepEqual(shop.ids('Shop', { filter: madeOf('filter_link_length', shop.collection('Shop'), 2, 9, shop.link('Tea', 'shop', true)) }), [1])
  // An object that is written again keeps its links, and one that goes takes them along.
  shop.put('Tea', { id: 1, name: 'Улун', count: 5 })
  assert.deepEqual(at('Shop', 1, true), [1, 3])
  shop.drop('Shop', 1)
  shop.put('Shop', { id: 1, code: 'a', town: 'Казань' })
  assert.deepEqual([at('Tea', 1, false), at('Shop', 1, true)], [[], []])
  shop.within(true, (txn) => well(ask('link_unlink_all', shop.collection('Tea'), txn, shop.link('Tea', 'shop'), 2)))
  assert.deepEqual(at('Tea', 2, false), [])
})

test('ошибка посреди записи отменяет её всю, и словами говорит, в чём дело', async () => {
  const { ask, words, open, well, madeOf } = await engine()
  const shop = open()
  shop.put('Tea', { name: 'Улун' })
  const wrongs = [
    [() => shop.put('Tea', { name: 5 }), 'Invalid JSON.'],
    [() => shop.within(true, (txn) => shop.importing(txn, 'Tea', '[{')), 'Invalid JSON.'],
    [() => shop.within(false, (txn) => shop.importing(txn, 'Tea', [{ name: 'Пуэр' }])), 'Write transaction required.'],
    [() => madeOf('instance_get_collection', shop.db, 1), 'IllegalArg: Collection id is invalid..'],
    [() => shop.find('Tea', { order: [['tags', true]] }), 'IllegalArg: Only scalar types may be used for sorting..'],
    [() => shop.find('Tea', { filter: madeOf('filter_long', shop.collection('Tea'), 1, true, 2, true, 0, shop.number('Tea', 'name')) }), 'IllegalArg: Property does not support this filter..'],
  ]
  for (const [run, message] of wrongs) assert.throws(run, { message })
  // After such a fault the app may ask on, and hears that the writing is over.
  assert.throws(() => shop.within(true, (txn) => {
    shop.importing(txn, 'Tea', [{ name: 'Ассам' }])
    assert.throws(() => shop.importing(txn, 'Tea', [{ name: 5 }]), { message: 'Invalid JSON.' })
    shop.importing(txn, 'Tea', [{ name: 'Сенча' }])
  }), { message: 'Transaction closed.' })
  assert.deepEqual(shop.find('Tea').map(({ name }) => name), ['Улун'])
  const other = open([TEA, SHOP, BOX], 'other')
  assert.throws(() => shop.within(false, (txn) => well(ask('count', other.collection('Tea'), txn, 0))), { message: 'InstanceMismatch: The transaction is from a different instance.' })
  const broken = (change) => () => open([{ ...TEA, ...change }, SHOP, BOX], 'broken')
  assert.throws(broken({ properties: [...TEA.properties, field('name', 'Long')] }), { message: 'SchemaError: Duplicate property name' })
  assert.throws(broken({ links: [{ name: 'shop', target: 'Town' }] }), { message: 'SchemaError: Target collection does not exist.' })
  assert.throws(broken({ indexes: [place('price', { type: 'Hash' })] }), { message: 'SchemaError: Float values cannot be hashed.' })
})

test('приложение ждёт ответа: пишут один за другим, а кто читает, видит то, что было', async () => {
  const { ask, machine, open, out, told } = await engine()
  const shop = open()
  const said = []
  /** A transaction that is waited for. Each answer comes over its line. */
  const begin = (name, isWriting) => {
    assert.equal(ask('txn_begin', shop.db, out, false, isWriting, false, machine.port((how) => said.push(`${name} ${how}`))), 0)
    return told()
  }
  const first = begin('first', true)
  const second = begin('second', true)
  // The app asks on at once. What belongs to one that has not begun waits with it.
  shop.importing(second, 'Tea', [{ name: 'Пуэр' }])
  assert.deepEqual(said.splice(0), ['first 0'])
  shop.importing(first, 'Tea', [{ name: 'Улун' }])
  const reading = begin('reading', false)
  assert.equal(shop.count('Tea'), 0)
  assert.throws(() => shop.put('Tea', { name: 'Ассам' }), { message: 'MdbxError (-30778): MDBX_BUSY: Another write transaction is running' })
  ask('txn_finish', first, true)
  assert.deepEqual(said.splice(0), ['first 0', 'reading 0', 'first 0', 'second 0', 'second 0'])
  assert.equal(shop.count('Tea'), 1)
  // Who reads goes on with what was there.
  ask('count', shop.collection('Tea'), reading, out)
  assert.equal(readLong(new DataView(machine.buffer), out), 0)
  ask('txn_finish', reading, false)
  ask('txn_finish', second, false)
  assert.deepEqual(said, ['reading 0', 'reading 0', 'second 0'])
  assert.deepEqual(shop.find('Tea').map(({ name }) => name), ['Улун'])
})

test('о переменах слышит тот, кто о них просил, и только когда они записаны', async () => {
  const { ask, machine, open, madeOf } = await engine()
  const shop = open()
  shop.put('Tea', { name: 'Улун', count: 1 }, { name: 'Пуэр', count: 2 })
  const said = []
  const line = (name) => machine.port(() => said.push(name))
  const many = madeOf('filter_long', shop.collection('Tea'), 5, true, 99, true, 0, shop.number('Tea', 'count'))
  const all = ask('watch_collection', shop.db, shop.collection('Tea'), line('all'))
  ask('watch_object', shop.db, shop.collection('Tea'), 2, line('second'))
  ask('watch_query', shop.db, shop.collection('Tea'), shop.query('Tea', { filter: many }), line('many'))
  const heard = (run) => {
    run()
    return said.splice(0)
  }
  assert.deepEqual(heard(() => shop.put('Tea', { id: 1, name: 'Улун', count: 3 })), ['all'])
  assert.deepEqual(heard(() => shop.put('Tea', { id: 2, name: 'Пуэр', count: 7 }, { name: 'Ассам', count: 8 })), ['all', 'second', 'many'])
  // One that was among them and is not any more is a change too.
  assert.deepEqual(heard(() => shop.put('Tea', { id: 2, name: 'Пуэр', count: 1 })), ['all', 'second', 'many'])
  assert.deepEqual(heard(() => shop.put('Shop', { code: 'a' })), [])
  assert.deepEqual(heard(() => assert.throws(() => shop.put('Tea', { name: 'Сенча' }, { name: 5 }))), [])
  assert.deepEqual(heard(() => shop.within(true, (txn) => shop.importing(txn, 'Tea', [{ name: 'Сенча' }]), true)), [])
  ask('stop_watching', all)
  assert.deepEqual(heard(() => shop.drop('Tea', 2)), ['second'])
})

test('база лежит в файле приложения: её открывают снова, с новыми полями и без старых', async () => {
  const files = new Shelf()
  const { machine, open } = await engine(files)
  const shop = open()
  shop.put('Tea', { name: 'Улун', count: 3, price: 10.5, box: { color: 'red', size: 2 } }, { name: 'Пуэр', count: 4 }, { name: 'Ассам' })
  shop.put('Shop', { code: 'a', town: 'Казань' })
  shop.tie('Tea', 'shop', 2, 1)
  shop.drop('Tea', 3)
  assert.deepEqual(files.names().filter((name) => name.startsWith(DIR)).sort(), [FILE, `${FILE}.lock`])
  // Who opens it again has the same one, and it is closed when nobody has it any more.
  const again = open()
  assert.deepEqual([shop.close(), again.count('Tea'), again.close()], [false, 2, true])

  // The app begins anew, and its code has changed: a property more, one less and one of another kind, a place more.
  machine.end()
  const next = await engine(files)
  const properties = [...TEA.properties.filter(({ name }) => !/price|isOpen/.test(name)), field('isOpen', 'String'), field('year', 'Int')]
  const later = next.open([{ ...TEA, properties, indexes: [place('year'), ...TEA.indexes] }, SHOP, BOX])
  assert.deepEqual(later.find('Tea'), [
    { box: { color: 'red', size: 2 }, count: 3, id: 1, isOpen: null, name: 'Улун', tags: null, year: null },
    { box: null, count: 4, id: 2, isOpen: null, name: 'Пуэр', tags: null, year: null },
  ])
  const toShop = (query) => assert.equal(next.ask('qb_add_link_where_clause', query, later.collection('Tea'), later.link('Tea', 'shop'), 2), 0)
  assert.deepEqual(later.find('Shop', { where: toShop }).map(({ town }) => town), ['Казань'])
  later.put('Tea', { name: 'Сенча', year: 2026, isOpen: 'да' })
  assert.deepEqual(later.ids('Tea'), [1, 2, 3])

  const answers = []
  const copy = () => next.ask('instance_copy_to_file', later.db, next.words('/phone/documents/copy.isar'), next.machine.port((how) => answers.push(how)))
  copy()
  copy()
  assert.equal(answers[0], 0)
  assert.equal(next.read(next.ask('get_error', answers[1])), 'MdbxError (17): File exists')
  assert.equal(later.close(true), true)
  assert.deepEqual(files.names().filter((name) => name.startsWith(DIR)), ['/phone/documents/copy.isar'])
  const copied = next.open([{ ...TEA, properties, indexes: [] }, SHOP, BOX], 'copy')
  assert.equal(copied.count('Tea'), 3)

  files.write(FILE, new TextEncoder().encode('What the engine of a phone has written'))
  assert.throws(() => next.open(), { message: 'Cannot open Environment: Tasweer cannot read a database file that was made on a phone.' })
})

test('файл базы не растёт без конца, сколько бы раз ни писали одно и то же', async () => {
  const files = new Shelf()
  const { open } = await engine(files)
  const shop = open()
  const name = 'чай '.repeat(2000)
  for (let i = 0; i < 400; i++) shop.put('Tea', { id: 1 + (i % 3), name, count: i })
  // That would be more than five megabytes by now.
  assert.ok(files.size(FILE) < 2_000_000, `${files.size(FILE)}`)
  assert.deepEqual(shop.find('Tea').map(({ count }) => count), [399, 397, 398])
})

test('числа складываются точно, а в JSON пишутся так же, как на телефоне', async () => {
  const { ask, open } = await engine()
  const shop = open()
  const [LEAST, MOST, SUM, MIDDLE, COUNT, IS_EMPTY] = [0, 1, 2, 3, 4, 5]
  const all = ['0.1', '10', '-0', '1e15', '1e16', '1e21', '0.00001', '0.000001', '1.5e-7']
  shop.within(true, (txn) => shop.importing(txn, 'Tea', `[${all.map((price, i) => `{"price":${price},"count":${i}}`)},{"price":null,"count":null}]`))
  const json = shop.within(false, (txn) => shop.json(txn, 'Tea', shop.query('Tea')))
  assert.deepEqual(json.match(/(?<="price":)[^,}]+/g), ['0.1', '10.0', '-0.0', '1000000000000000.0', '1e+16', '1e+21', '0.00001', '1e-6', '1.5e-7', 'null'])
  assert.match(json, /^\[\{"box":null,"count":0,"id":1,"isOpen":null,"name":null,"price":0\.1,"tags":null\},/)
  const whole = (what, name = 'count') => ask('q_aggregate_long_result', shop.reckon('Tea', what, name))
  const broken = (what, name) => ask('q_aggregate_double_result', shop.reckon('Tea', what, name))
  assert.deepEqual([whole(LEAST), whole(MOST), whole(SUM), broken(MIDDLE, 'count'), whole(COUNT, null), whole(IS_EMPTY, null)], [0, 8, 36, 4, 10, 0])
  assert.deepEqual([broken(LEAST, 'price'), broken(MOST, 'price')], [-0, 1e21])
  shop.put('Tea', ...Array.from({ length: 101 }, () => ({ count: 9007199254740991 })))
  assert.equal(whole(SUM), Number(9007199254740991n * 101n + 36n))
  shop.within(true, (txn) => ask('clear', shop.collection('Tea'), txn))
  // Of nothing there is no least one, and the app gets `null` for that.
  assert.deepEqual([whole(LEAST), whole(SUM), Number.isNaN(broken(MIDDLE, 'price'))], [-(2 ** 63), 0, true])
})

test('текст делится на слова так же, как на телефоне', () => {
  const words = (text) => wordsOf(text).map(({ word }) => word)
  assert.deepEqual(words('Чай зелёный, foo.bar и 3.14: can’t wait!'), ['Чай', 'зелёный', 'foo.bar', 'и', '3.14', 'can’t', 'wait'])
  // Where words are not told apart by blanks each letter is one.
  assert.deepEqual(words('漢字カナ a'), ['漢', '字', 'カナ', 'a'])
  assert.deepEqual(wordsOf('  да. нет').map(({ at }) => at), [2, 6])
})

test('целые числа из восьми байтов читаются и пишутся, а списки их становятся своими и после перезапуска', () => {
  const view = new DataView(new ArrayBuffer(8))
  for (const isLittle of [true, false]) {
    for (const value of [0, -1, 1767225600000, 2 ** 53 - 1, -(2 ** 53), -(2 ** 63), 2 ** 63 - 1024]) {
      writeLong(view, 0, value, isLittle)
      assert.equal(readLong(view, 0, isLittle), value)
    }
  }
  // All that a phone has above the last one that a page has is the greatest there.
  assert.equal(view.getBigInt64(0), 2n ** 63n - 1n)
  const mark = (name) => Symbol.for(`is ${name}`)
  class Longs {
    length = 0
    get first() {
      throw new Error('No element')
    }
    add(one) {
      return one + this.length
    }
  }
  const keys = ['length', 'first', 'add', 'none'].map((name) => Symbol(`dartx.${name}`))
  for (const key of keys) Int32Array.prototype[key] = true
  try {
    passFor(new Longs(), 'Int64List', { typeTagSymbol: mark })
  } finally {
    for (const key of keys) delete Int32Array.prototype[key]
  }
  const list = Object.assign(new Longs(), { length: 3 })
  assert.equal(list[mark('typed_data|Int64List')], true)
  assert.deepEqual([list[keys[0]], list[keys[2]](1), keys[3] in list], [3, 4, false])
  assert.throws(() => list[keys[1]], /No element/)
})
