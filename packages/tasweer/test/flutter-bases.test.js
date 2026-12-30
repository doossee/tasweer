// Databases of an app: the engine is SQLite itself, its files are those of the app, and what a plugin has for phones is asked in the words of that plugin.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import bring from '@sqlite.org/sqlite-wasm'
import { Sqflite } from '../src/flutter/app/sqflite.js'
import { begin, openBase, whole } from '../src/flutter/app/sqlite.js'

const PHONE = fs.readFileSync(new URL('../src/flutter/app/phone.js', import.meta.url), 'utf8')
/** The files of the app, as its page has them. */
function shelf() {
  const window = { fetch() {}, XMLHttpRequest: class {}, WebSocket: class {} }
  class HTMLMediaElement {
    get src() {
      return ''
    }
    set src(_) {}
  }
  vm.runInNewContext(PHONE, { window, HTMLMediaElement, Uint8Array, URL, document: { currentScript: { src: 'http://localhost/phone.js' }, baseURI: 'http://localhost/' }, location: { origin: 'http://localhost' } })
  return window.tasweerPhone.files
}
const files = shelf()
const engine = await begin(files, async () => ({ default: bring }))

/** A plugin with a database, and short ways to ask it. */
async function opened(path = '/phone/databases/shop.db', more = {}, plugin = new Sqflite(engine, files)) {
  const { id } = await plugin.ask('openDatabase', { path, readOnly: false, singleInstance: true, ...more })
  const ask = (name, sql, values, rest) => plugin.ask(name, { id, sql, arguments: values, ...rest })
  return {
    plugin, id, ask,
    does: (sql, values, rest) => ask('execute', sql, values, rest),
    rows: async (sql, values) => (await ask('query', sql, values)).rows ?? [],
    close: () => plugin.ask('closeDatabase', { id }),
  }
}
const failed = (asked) => asked.then(() => assert.fail('ошибки нет'), ({ code, message, details }) => ({ code, message, details }))
const TABLE = 'CREATE TABLE goods (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, price REAL, photo BLOB, sold INTEGER)'

test('sqflite: строки пишутся и читаются такими же, какими их дало приложение', async () => {
  const { ask, does, rows, close } = await opened('/phone/databases/one.db')
  assert.equal(await does(TABLE), undefined)
  const photo = Uint8Array.from([0, 1, 255])
  assert.equal(await ask('insert', 'INSERT INTO goods (name, price, photo, sold) VALUES (?, ?, ?, ?)', ['Мёд «Липовый» 🍯', 4.5, photo, true]), 1)
  assert.equal(await ask('insert', 'INSERT INTO goods (name, price, sold) VALUES (?, ?, ?)', ['Хлеб', 12, 1767052800000]), 2)
  assert.equal(await ask('insert', 'INSERT OR IGNORE INTO goods (name) VALUES (?)', ['Хлеб']), 0)
  const { columns, rows: all } = await ask('query', 'SELECT * FROM goods')
  assert.deepEqual(columns, ['id', 'name', 'price', 'photo', 'sold'])
  assert.deepEqual(all, [[1, 'Мёд «Липовый» 🍯', 4.5, photo, 1], [2, 'Хлеб', 12, null, 1767052800000]])
  // A list of numbers is taken for what a picture is made of.
  assert.equal(await ask('update', 'UPDATE goods SET photo = ? WHERE id = ?', [[1, 2, 3], 2]), 1)
  assert.deepEqual(await rows('SELECT photo FROM goods WHERE id = 2'), [[Uint8Array.from([1, 2, 3])]])
  // Words in double quotes are a text on every phone.
  assert.deepEqual(await rows('SELECT id FROM goods WHERE name = "Хлеб"'), [[2]])
  assert.deepEqual(await rows('SELECT 9007199254740993, 1e300, -5, "", x\'\''), [[9007199254740992, 1e300, -5, '', new Uint8Array(0)]])
  assert.deepEqual(await rows('SELECT ?, ?, typeof(?), typeof(?)', [1e300, 2 ** 60, 1e300, 7]), [[1e300, 2 ** 60, 'real', 'integer']])
  assert.equal(await ask('update', 'DELETE FROM goods'), 2)
  assert.deepEqual(await ask('query', 'SELECT * FROM goods'), {})
  // Only the first of several lines is done, as on a phone.
  await does('CREATE TABLE a (x); CREATE TABLE b (x)')
  assert.deepEqual(await rows("SELECT name FROM sqlite_master WHERE name IN ('a', 'b')"), [['a']])
  await close()
})

test('sqflite: об ошибках приложение слышит теми же словами, что и на телефоне', async () => {
  const { plugin, ask, does, close, id } = await opened('/phone/databases/two.db')
  await does(TABLE)
  await ask('insert', 'INSERT INTO goods (name) VALUES (?)', ['Хлеб'])
  const twice = { sql: 'INSERT INTO goods (name) VALUES (?)', arguments: ['Хлеб'] }
  assert.deepEqual(await failed(ask('insert', twice.sql, twice.arguments)), { code: 'sqlite_error', message: 'UNIQUE constraint failed: goods.name (code 2067 SQLITE_CONSTRAINT_UNIQUE)', details: twice })
  const { message } = await failed(ask('query', 'SELECT * FROM shops'))
  assert.equal(message, 'no such table: shops (code 1 SQLITE_ERROR): , while compiling: SELECT * FROM shops')
  assert.match((await failed(does('SELEC 1'))).message, /^near "SELEC": syntax error \(code 1 SQLITE_ERROR\)/)
  assert.match((await failed(does('SELECT ?', [1, 2]))).message, /out of range/)
  await close()
  assert.deepEqual(await failed(ask('query', 'SELECT 1')), { code: 'sqlite_error', message: `database_closed ${id}`, details: null })
  assert.equal((await failed(plugin.ask('openDatabase', { path: '/phone/databases/none.db', readOnly: true }))).message, 'open_failed /phone/databases/none.db')
  files.write('/phone/databases/page.db', new TextEncoder().encode('<!doctype html>'.repeat(100)))
  assert.equal((await failed(plugin.ask('openDatabase', { path: '/phone/databases/page.db' }))).message, 'file is not a database (code 26 SQLITE_NOTADB)')
})

test('sqflite: пока идёт одна транзакция, остальное ждёт её конца', async () => {
  const { ask, does, rows, close } = await opened('/phone/databases/three.db')
  await does(TABLE)
  const said = []
  const { transactionId } = await does('BEGIN IMMEDIATE', undefined, { inTransaction: true, transactionId: null })
  const later = ask('query', 'SELECT count(*) FROM goods').then(({ rows: [[count]] }) => said.push(`видно ${count}`))
  const next = does('BEGIN IMMEDIATE', undefined, { inTransaction: true, transactionId: null }).then((told) => (said.push('вторая'), told))
  await ask('insert', "INSERT INTO goods (name) VALUES ('Мёд')", undefined, { transactionId })
  said.push('первая')
  await does('COMMIT', undefined, { inTransaction: false, transactionId })
  await later
  const { transactionId: second } = await next
  assert.deepEqual(said, ['первая', 'видно 1', 'вторая'])
  assert.notEqual(second, transactionId)
  await ask('update', 'DELETE FROM goods', undefined, { transactionId: second })
  await does('ROLLBACK', undefined, { inTransaction: false, transactionId: second })
  assert.deepEqual(await rows('SELECT name FROM goods'), [['Мёд']])

  // Some lines take all of the transaction back when they fail, and the app hears that it is over.
  const { transactionId: third } = await does('BEGIN', undefined, { inTransaction: true, transactionId: null })
  await ask('insert', "INSERT INTO goods (name) VALUES ('Сыр')", undefined, { transactionId: third })
  const { details } = await failed(ask('insert', "INSERT OR ROLLBACK INTO goods (name) VALUES ('Мёд')", undefined, { transactionId: third }))
  assert.equal(details.transactionClosed, true)
  assert.deepEqual(await rows('SELECT name FROM goods'), [['Мёд']])

  // And one that cannot be ended is taken back.
  await does('PRAGMA foreign_keys = ON')
  await does('CREATE TABLE sales (good INTEGER REFERENCES goods (id) DEFERRABLE INITIALLY DEFERRED)')
  const { transactionId: last } = await does('BEGIN', undefined, { inTransaction: true, transactionId: null })
  await ask('insert', 'INSERT INTO sales VALUES (77)', undefined, { transactionId: last })
  assert.match((await failed(does('COMMIT', undefined, { inTransaction: false, transactionId: last }))).message, /^FOREIGN KEY constraint failed/)
  assert.deepEqual(await rows('SELECT * FROM sales'), [])
  // Older versions of the package know no numbers of transactions.
  assert.equal(await does('BEGIN', undefined, { inTransaction: true }), undefined)
  await ask('insert', "INSERT INTO goods (name) VALUES ('Сыр')")
  await does('COMMIT', undefined, { inTransaction: false })
  assert.deepEqual(await rows('SELECT name FROM goods'), [['Мёд'], ['Сыр']])
  await close()
})

test('sqflite: много строк за раз, и строки по страницам', async () => {
  const { plugin, id, ask, does, rows, close } = await opened(null)
  await does(TABLE)
  const add = (name) => ({ method: 'insert', sql: 'INSERT INTO goods (name) VALUES (?)', arguments: [name] })
  const batch = (operations, more) => plugin.ask('batch', { id, operations, ...more })
  assert.deepEqual(await batch([add('а'), add('б'), { method: 'query', sql: 'SELECT name FROM goods' }, { method: 'update', sql: "UPDATE goods SET name = 'в' WHERE id = 1" }, { method: 'execute', sql: 'CREATE TABLE x (y)' }]), [
    { result: 1 }, { result: 2 }, { result: { columns: ['name'], rows: [['а'], ['б']] } }, { result: 1 }, { result: null },
  ])
  const goesOn = await batch([add('б'), add('г')], { continueOnError: true })
  assert.equal(goesOn[0].error.code, 'sqlite_error')
  assert.match(goesOn[0].error.message, /^UNIQUE/)
  assert.deepEqual(goesOn[0].error.data, { sql: add('б').sql, arguments: ['б'] })
  assert.deepEqual(goesOn[1], { result: 3 })
  assert.match((await failed(batch([add('д'), add('б'), add('е')]))).message, /^UNIQUE/)
  assert.deepEqual(await rows('SELECT name FROM goods ORDER BY id'), [['в'], ['б'], ['г'], ['д']])
  assert.equal(await batch([add('ж')], { noResult: true }), null)

  const first = await ask('query', 'SELECT name FROM goods ORDER BY id', undefined, { cursorPageSize: 2 })
  assert.deepEqual(first.rows, [['в'], ['б']])
  const more = await plugin.ask('queryCursorNext', { id, cursorId: first.cursorId })
  assert.deepEqual(more, { columns: ['name'], rows: [['г'], ['д']], cursorId: first.cursorId })
  assert.deepEqual(await plugin.ask('queryCursorNext', { id, cursorId: first.cursorId }), { columns: ['name'], rows: [['ж']] })
  assert.match((await failed(plugin.ask('queryCursorNext', { id, cursorId: first.cursorId }))).message, /not found/)
  await close()
})

test('база лежит среди файлов приложения: её копируют, находят, удаляют, и она переживает новый запуск', async () => {
  assert.equal(whole('/phone//documents/./a/../shop.db'), '/phone/documents/shop.db')
  const { plugin, does, ask, close } = await opened('/phone/documents/first.db')
  assert.equal(await plugin.ask('getDatabasesPath'), '/phone/databases')
  assert.ok(files.names().includes('/phone/documents/'))
  await does(TABLE)
  await ask('insert', "INSERT INTO goods (name) VALUES ('Мёд')")
  // The app has begun anew and does not know what it has left open.
  const { id } = await plugin.ask('openDatabase', { path: '/phone/documents/first.db' })
  assert.deepEqual(await plugin.ask('openDatabase', { path: '/phone/documents/first.db' }), { id, recovered: true })
  await does('BEGIN', undefined, { inTransaction: true, transactionId: null })
  assert.deepEqual(await plugin.ask('openDatabase', { path: '/phone/documents/first.db' }), { id, recovered: true, recoveredInTransaction: true })
  await does('ROLLBACK', undefined, { inTransaction: false, transactionId: -1 })
  await close()

  // A first database comes with the app, and it puts that where it is to be.
  const bytes = files.read('/phone/documents/first.db')
  assert.equal(String.fromCharCode(...bytes.slice(0, 15)), 'SQLite format 3')
  files.write('/phone/databases/copy.db', bytes)
  const copy = await opened('/phone/databases/copy.db', {}, plugin)
  assert.deepEqual(await copy.rows('SELECT name FROM goods'), [['Мёд']])
  assert.equal(await plugin.ask('databaseExists', { path: '/phone/databases/copy.db' }), true)
  await plugin.ask('deleteDatabase', { path: '/phone/databases/copy.db' })
  assert.equal(await plugin.ask('databaseExists', { path: '/phone/databases/copy.db' }), false)
  assert.match((await failed(copy.rows('SELECT 1'))).message, /^database_closed/)
  assert.deepEqual([...files.names()].filter((name) => name.includes('copy.db')), [])
})

test('двое с одной базой: пишет один, а в режиме WAL другой тем временем читает', async () => {
  const plugin = new Sqflite(engine, files)
  const path = '/phone/databases/both.db'
  const one = await opened(path, { singleInstance: false }, plugin)
  const other = await opened(path, { singleInstance: false }, plugin)
  await one.does('CREATE TABLE t (x)')
  await one.does('BEGIN IMMEDIATE')
  await one.ask('insert', 'INSERT INTO t VALUES (1)')
  assert.match((await failed(other.ask('insert', 'INSERT INTO t VALUES (2)'))).message, /^database is locked \(code 5 SQLITE_BUSY\)/)
  assert.deepEqual(await other.rows('SELECT * FROM t'), [])
  await one.does('COMMIT')
  assert.deepEqual(await other.rows('SELECT * FROM t'), [[1]])

  assert.deepEqual(await one.rows('PRAGMA journal_mode = WAL'), [['wal']])
  await one.does('BEGIN IMMEDIATE')
  await one.ask('insert', 'INSERT INTO t VALUES (2)')
  assert.deepEqual(await other.rows('SELECT * FROM t'), [[1]])
  await one.does('COMMIT')
  assert.deepEqual(await other.rows('SELECT * FROM t'), [[1], [2]])
  // What has been written lies beside the database until somebody has put it there.
  assert.ok(files.size(`${path}-wal`) > 0)
  const [bytes, beside] = [files.read(path), files.read(`${path}-wal`)]
  await one.close()
  await other.close()
  assert.equal(files.size(`${path}-wal`), -1)
  files.write('/phone/databases/back.db', bytes)
  files.write('/phone/databases/back.db-wal', beside)
  const back = await opened('/phone/databases/back.db', {}, plugin)
  assert.deepEqual(await back.rows('SELECT * FROM t'), [[1], [2]])
  await back.close()
})

test('базу можно открыть и без sqflite, и у открытой есть всё, что она пишет, даже если файла уже нет', () => {
  const db = openBase(engine, '/phone/documents/../support/own.db')
  db.exec('CREATE TABLE t (x); INSERT INTO t VALUES (1)')
  assert.ok(files.size('/phone/support/own.db') > 0)
  files.drop('/phone/support/own.db')
  db.exec('INSERT INTO t VALUES (2)')
  assert.deepEqual(db.selectValues('SELECT x FROM t'), [1, 2])
  assert.equal(files.size('/phone/support/own.db'), -1)
  db.close()
})
