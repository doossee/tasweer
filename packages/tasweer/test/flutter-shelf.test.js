// The files of an app: they are in the memory of its page, and in the browser for the next time. The store of the browser is a stand-in that works by the same rules.
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import bring from '@sqlite.org/sqlite-wasm'
import { Shelf } from '../src/flutter/app/shelf.js'
import { begin, openBase } from '../src/flutter/app/sqlite.js'

let last = 0
/** Pages of one app, one after another or at the same time. */
function phone() {
  const name = `phone-${++last}`
  return async () => {
    const files = new Shelf()
    await files.open(name)
    return files
  }
}
const bytes = (size, value = 1) => new Uint8Array(size).fill(value)
const text = (files, path) => (files.size(path) < 0 ? null : new TextDecoder().decode(files.read(path)))
const words = (said) => new TextEncoder().encode(said)
const KB = 1024
const later = (ms) => new Promise((done) => setTimeout(done, ms))

test('страницу открыли заново: файлы приложения те же', async () => {
  const page = phone()
  const files = await page()
  files.write('/phone/documents/')
  files.write('/phone/documents/заметки.json', words('[]'))
  files.write('/phone/documents/заметки.json', words('["Мёд"]'))
  files.write('/phone/cache/photo.png', bytes(200 * KB, 7))
  files.put('/phone/cache/photo.png', 200 * KB, bytes(10, 8))
  files.write('/phone/cache/long.txt', bytes(300 * KB))
  files.write('/phone/old.txt', words('старый'))
  files.write('/phone/gone.txt', words('лишний'))
  await files.settled()
  files.move('/phone/old.txt', '/phone/new.txt')
  files.move('/phone/new.txt', '/phone/new.txt')
  files.drop('/phone/gone.txt')
  files.cut('/phone/cache/long.txt', 70 * KB)
  // What lies between the old end and a new part is empty.
  files.put('/phone/cache/long.txt', 140 * KB, bytes(1, 9))
  await files.settled()
  const next = await page()
  assert.deepEqual(next.names().toSorted(), files.names().toSorted())
  assert.deepEqual(next.names().toSorted(), ['/phone/cache/long.txt', '/phone/cache/photo.png', '/phone/documents/', '/phone/documents/заметки.json', '/phone/new.txt'])
  for (const name of files.names()) assert.deepEqual([next.size(name), next.since(name), next.read(name)], [files.size(name), files.since(name), files.read(name)], name)
  assert.equal(text(next, '/phone/documents/заметки.json'), '["Мёд"]')
  const long = next.read('/phone/cache/long.txt')
  assert.deepEqual([long.length, long[70 * KB - 1], long[70 * KB], long[139 * KB], long[140 * KB]], [140 * KB + 1, 1, 0, 0, 9])
})

test('очень много файлов и очень большой файл возвращаются целиком', async () => {
  const page = phone()
  const files = await page()
  for (let i = 0; i < 700; i++) files.write(`/phone/cache/${i}`, words(`${i}`))
  files.write('/phone/film.mp4', Uint8Array.from({ length: 5000 * KB }, (_, i) => (i / (64 * KB)) & 255))
  await files.settled()
  const next = await page()
  assert.equal(next.names().length, 701)
  assert.deepEqual([text(next, '/phone/cache/0'), text(next, '/phone/cache/699')], ['0', '699'])
  assert.ok(Buffer.from(next.read('/phone/film.mp4')).equals(Buffer.from(files.read('/phone/film.mp4'))))
})

test('в большом файле изменилась одна часть, и в браузер пишется только она', async (t) => {
  const page = phone()
  const files = await page()
  files.write('/phone/databases/shop.db', bytes(1000 * KB))
  files.write('/phone/other.txt', words('другой'))
  await files.settled()
  const put = t.mock.method(IDBObjectStore.prototype, 'put')
  const written = () => {
    const all = put.mock.calls.map(({ arguments: [value, place] }) => [place, value.length ?? value.size])
    put.mock.resetCalls()
    return all
  }
  files.put('/phone/databases/shop.db', 130 * KB, bytes(4 * KB, 2))
  await files.settled()
  const HEAD = [0, undefined]
  assert.deepEqual(written(), [HEAD, [['/phone/databases/shop.db'], 1000 * KB], [['/phone/databases/shop.db', 2], 64 * KB]])
  // Across the end of one part, and at the end of the file, which is not a whole part.
  files.put('/phone/databases/shop.db', 64 * KB - 1, bytes(2, 3))
  files.put('/phone/databases/shop.db', 1000 * KB, bytes(4 * KB, 4))
  await files.settled()
  assert.deepEqual(written(), [HEAD, [['/phone/databases/shop.db'], 1004 * KB], [['/phone/databases/shop.db', 0], 64 * KB], [['/phone/databases/shop.db', 1], 64 * KB], [['/phone/databases/shop.db', 15], 44 * KB]])
  // Nothing at all has changed.
  await later(60)
  assert.deepEqual(written(), [])
  assert.deepEqual((await page()).read('/phone/databases/shop.db'), files.read('/phone/databases/shop.db'))
})

test('приложение открыто на двух страницах: остаётся то, что на последней из них, и никогда не смесь', async () => {
  const page = phone()
  const start = await page()
  start.write('/a', words('0'))
  start.write('/b', words('0'))
  await start.settled()
  const [one, two] = [await page(), await page()]
  const now = async () => {
    const files = await page()
    return `${text(files, '/a')}${text(files, '/b')}`
  }
  one.write('/a', words('1'))
  await one.settled()
  assert.equal(await now(), '10')
  // The other one has not seen that, and what it does by itself changes nothing.
  two.write('/b', words('2'))
  await two.settled()
  assert.equal(await now(), '10')
  // It is another matter when a person goes on in it. Then it counts with all that it has.
  await later(2)
  two.use()
  await two.settled()
  assert.equal(await now(), '02')
  one.write('/b', words('3'))
  await one.settled()
  assert.equal(await now(), '02')
  await later(2)
  one.use()
  one.drop('/a')
  await one.settled()
  assert.equal(await now(), 'null3')
  // A page that is opened now goes on with what is there.
  const three = await page()
  three.write('/a', words('4'))
  await three.settled()
  assert.equal(await now(), '43')
})

test('в браузере нет места: приложение идёт дальше, а следующая страница видит прежние файлы', async (t) => {
  const page = phone()
  const files = await page()
  files.write('/a', words('1'))
  await files.settled()
  const said = t.mock.method(console, 'warn', () => {})
  const { put } = IDBObjectStore.prototype
  const full = t.mock.method(IDBObjectStore.prototype, 'put', function (value, place) {
    if (place?.[1] === undefined) return put.call(this, value, place)
    this.transaction.abort()
    throw new DOMException('no room', 'QuotaExceededError')
  })
  files.write('/a', words('2'))
  await files.settled()
  files.write('/a', words('3'))
  await files.settled()
  full.mock.restore()
  assert.equal(said.mock.callCount(), 1)
  assert.equal(text(files, '/a'), '3')
  assert.equal(text(await page(), '/a'), '1')
})

test('все данные удаляют: страница, которая ещё открыта, их не возвращает', async () => {
  const page = phone()
  const files = await page()
  files.write('/a', words('1'))
  await files.settled()
  await new Promise((done, failed) => Object.assign(indexedDB.deleteDatabase(`phone-${last}`), { onsuccess: done, onerror: failed }))
  files.write('/a', words('2'))
  files.use()
  await files.settled()
  assert.equal(text(files, '/a'), '2')
  assert.deepEqual((await page()).names(), [])
})

test('что выбрал человек, ищется, когда приложение спрашивает о нём в первый раз', () => {
  const asked = []
  const files = new Shelf((path) => (asked.push(path), path.startsWith('/blob:') ? words('фото') : null))
  assert.deepEqual([files.size('/blob:1'), files.size('/blob:1'), files.size('/a')], [8, 8, -1])
  assert.equal(files.read('/a'), null)
  assert.deepEqual(asked, ['/blob:1', '/a', '/a'])
})

test('страницу закрыли посреди транзакции: в следующий раз база такая, какой была до неё', async () => {
  const page = phone()
  const files = await page()
  const engine = async (files) => begin(files, async () => ({ default: bring }))
  const db = openBase(await engine(files), '/phone/databases/shop.db')
  db.exec('CREATE TABLE goods (name TEXT)')
  db.exec("INSERT INTO goods VALUES ('Хлеб')")
  await files.settled()
  // So much that a part of it is in the file before the end.
  db.exec('PRAGMA cache_size = 1')
  db.exec('BEGIN')
  db.exec("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5000) INSERT INTO goods SELECT 'Мёд' || i FROM n")
  await files.settled()
  const next = await page()
  assert.ok(next.size('/phone/databases/shop.db-journal') > 0)
  assert.ok(next.size('/phone/databases/shop.db') > 64 * KB)
  const again = openBase(await engine(next), '/phone/databases/shop.db')
  assert.deepEqual(again.selectValues('SELECT name FROM goods'), ['Хлеб'])
  assert.equal(again.selectValue('PRAGMA integrity_check'), 'ok')
  assert.equal(next.size('/phone/databases/shop.db-journal'), -1)
})
