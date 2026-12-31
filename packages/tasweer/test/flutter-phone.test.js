// The script that comes before the app of Flutter, run with a browser that is made up as far as the app's own things go.
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { beforeEach, test } from 'node:test'
import { Script } from 'node:vm'
import { Shelf } from '../src/flutter/app/shelf.js'

const code = (name) => fs.readFileSync(new URL(`../src/flutter/app/${name}.js`, import.meta.url), 'utf8')

/** Such as `localStorage`: its keys are its own, and all else is not. */
const storage = (all = {}) =>
  Object.assign(Object.create({
    getItem(key) { return Object.hasOwn(this, key) ? this[key] : null },
    setItem(key, value) { this[key] = String(value) },
    removeItem(key) { delete this[key] },
  }), all)
/** One lock after another, by their names. */
function locks() {
  const last = new Map()
  return {
    request(name, run) {
      const next = (last.get(name) ?? Promise.resolve()).then(run)
      last.set(name, next.catch(() => {}))
      return next
    },
  }
}
const bases = async () => (await indexedDB.databases()).map(({ name }) => name).sort()
const make = (name) => new Promise((done) => (indexedDB.open(name).onsuccess = ({ target }) => (target.result.close(), done())))

/** What stays in the browser from one page to the next. */
const browser = () => ({ localStorage: storage(), sessionStorage: storage(), navigator: { locks: locks(), onLine: true, language: 'ru' }, caches: { all: new Set(['old']), keys: async () => [...caches.all], delete: async (name) => caches.all.delete(name) } })
let caches

/** Opens the page and gives what the app finds there. */
function open(kept) {
  caches = kept.caches
  const heard = new Map()
  const page = {
    ...kept, fetch: async () => new Response(''), XMLHttpRequest: class {}, WebSocket: class {}, HTMLMediaElement: class { set src(_) {} },
    document: { currentScript: { src: 'http://localhost:5273/__tasweer/flutter/phone.js' }, baseURI: 'http://localhost:5273/' }, location: new URL('http://localhost:5273/'),
    addEventListener: (what, run) => heard.set(what, run),
    bring: async (address) => (assert.equal(address, '/__tasweer/flutter/shelf.js'), { Shelf }),
  }
  new Function('window', ...Object.keys(page), code('phone').replaceAll('import(', 'bring('))(page, ...Object.values(page))
  return Object.assign(page.tasweerPhone, { press: (isTrusted) => heard.get('pointerdown')({ isTrusted }) })
}
beforeEach(async () => {
  for (const name of await bases()) await new Promise((done) => (indexedDB.deleteDatabase(name).onsuccess = done))
})

test('скрипты страницы приложения читаются браузером', () => {
  for (const name of ['phone', 'mirror', 'starts']) assert.doesNotThrow(() => new Script(code(name)), name)
})

test('приложение находит файлы, которые сохранило прошлый раз, и знает, что оно здесь не впервые', async () => {
  const kept = browser()
  // The settings of the editor lie in the same place, and are not the app's.
  kept.localStorage.setItem('tasweer-panel', 'props')
  const first = open(kept)
  await first.ready
  assert.deepEqual([first.hasPast, first.files.names()], [false, []])
  first.files.write('/phone/documents/a.txt', Buffer.from('чай'))
  await first.files.settled()

  const second = open(kept)
  await second.ready
  assert.equal(second.hasPast, true)
  assert.equal(Buffer.from(second.files.read('/phone/documents/a.txt')).toString(), 'чай')

  const other = { ...browser(), localStorage: storage({ 'flutter.city': '"Ташкент"' }) }
  await new Promise((done) => (indexedDB.deleteDatabase('tasweer-phone').onsuccess = done))
  const third = open(other)
  await third.ready
  assert.deepEqual([third.hasPast, third.files.names()], [true, []])
})

test('когда человек очистил данные, приложение начинает как после установки, а настройки редактора остаются', async () => {
  const kept = browser()
  await make('settings')
  await make('tasweer-phone-old')
  Object.assign(kept.localStorage, { 'flutter.city': '"Ташкент"', GetStorage: '{}', 'tasweer-panel': 'props' })
  Object.assign(kept.sessionStorage, { 'tasweer-forget': '1', dartAppInstanceId: '7' })
  // Two pages of the app begin at once. What the first has kept by the time that the second looks is not what has to go.
  const [one, two] = [open(kept), open(kept)]
  void one.ready.then(() => kept.localStorage.setItem('flutter.isNew', 'true'))
  await Promise.all([one.ready, two.ready])
  assert.deepEqual({ ...kept.localStorage }, { 'tasweer-panel': 'props', 'flutter.isNew': 'true' })
  assert.deepEqual({ ...kept.sessionStorage }, { dartAppInstanceId: '7' })
  assert.deepEqual([await bases(), kept.caches.all.size, one.hasPast], [['tasweer-phone'], 0, false])
})

test('из двух открытых страниц приложения хранит свои файлы та, которой пользуется человек', async () => {
  const kept = browser()
  const [old, late] = [open(kept), open(kept)]
  await Promise.all([old.ready, late.ready])
  old.files.write('/phone/a', Buffer.from('старая'))
  await old.files.settled()
  late.files.write('/phone/a', Buffer.from('новая'))
  // Something in the page may press a button by itself, and that is nobody.
  late.press(false)
  await late.files.settled()
  const said = async () => {
    const next = open(kept)
    await next.ready
    return Buffer.from(next.files.read('/phone/a')).toString()
  }
  assert.equal(await said(), 'старая')
  late.press(true)
  await late.files.settled()
  assert.equal(await said(), 'новая')
})
