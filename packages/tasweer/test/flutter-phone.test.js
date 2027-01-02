// The script that comes before the app of Flutter, run with a browser that is made up as far as the app's own things go.
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { beforeEach, test } from 'node:test'
import { Script } from 'node:vm'
import * as longs from '../src/flutter/app/longs.js'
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

/** Opens the page and gives what the app finds there. @param {any} kept @param {(address: string, how?: RequestInit) => Promise<Response>} [fetch] that of the browser */
function open(kept, fetch = async () => new Response('')) {
  caches = kept.caches
  const heard = new Map()
  const page = {
    ...kept, fetch, XMLHttpRequest: class {}, WebSocket: class {}, HTMLMediaElement: class { set src(_) {} },
    document: { currentScript: { src: 'http://localhost:5273/__tasweer/flutter/phone.js' }, baseURI: 'http://localhost:5273/' }, location: new URL('http://localhost:5273/'),
    addEventListener: (what, run) => heard.set(what, run),
    bring: async (address) => ({ 'shelf.js': { Shelf }, 'longs.js': longs })[address.replace('/__tasweer/flutter/', '')],
  }
  new Function('window', ...Object.keys(page), code('phone').replaceAll('import(', 'bring('))(page, ...Object.values(page))
  return Object.assign(page.tasweerPhone, { press: (isTrusted) => heard.get('pointerdown')({ isTrusted }), fetch: page.fetch })
}
beforeEach(async () => {
  for (const name of await bases()) await new Promise((done) => (indexedDB.deleteDatabase(name).onsuccess = done))
})

test('скрипты страницы приложения читаются браузером', () => {
  for (const name of ['phone', 'boxes', 'shell', 'mirror', 'starts']) assert.doesNotThrow(() => new Script(code(name)), name)
})

test('чего Dart в браузере только называет, то получает ответ при каждом запуске приложения', async (t) => {
  class Bytes extends DataView {}
  const mark = (name) => {
    const key = Symbol(`dartx.${name}`)
    Bytes.prototype[key] = () => assert.fail('The browser has none')
    return key
  }
  const libraries = { 'dart:typed_data': { Endian: { little: 'little' } }, 'package:work/work.dart': { compute: () => assert.fail('There are no threads') } }
  const ports = []
  class Channel extends MessageChannel {
    constructor() {
      super()
      ports.push(this.port1)
    }
  }
  t.after(() => ports.forEach((port) => port.close()))
  const phone = open({ ...browser(), DataView: Bytes, MessageChannel: Channel, dartDevEmbedder: { importLibrary: (name) => libraries[name] } })
  await phone.ready
  const view = new Bytes(new ArrayBuffer(8))
  // Each start of the app has marks of its own for the same things.
  for (const [value, set, get] of [[1767225600000, mark('setInt64'), mark('getInt64')], [-5, mark('setInt64'), mark('getInt64')]]) {
    phone.openLongs()
    view[set](0, value, 'little')
    assert.equal(view[get](0, 'little'), value)
  }
  // What is in no class stands in the library itself.
  phone.stand('package:work/work.dart', '', 'compute', [(one) => one * 2], '')
  assert.equal(libraries['package:work/work.dart'].compute(21), 42)
  const said = []
  for (const one of ['first', 'second']) phone.soon(() => said.push(one))
  said.push('now')
  await new Promise((done) => phone.soon(done))
  assert.deepEqual(said, ['now', 'first', 'second'])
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

test('что приложение говорит о запросе к своему серверу, то он и слышит, а ждать ответа оно может перестать в любую минуту', async () => {
  const OUT = '/__tasweer/flutter/out/'
  const pack = (data) => encodeURIComponent(JSON.stringify(data))
  const asked = []
  /** Tasweer reaches one of the servers, and nobody knows whether it reaches the slow one. */
  const net = async (what, how) => {
    const address = what.url ?? what
    if (address === `${OUT}?to=${encodeURIComponent('http://slow.test')}`) return new Promise(() => {})
    if (address.startsWith(`${OUT}?to=`)) return Response.json(address.includes('near'))
    asked.push({ address, what, how })
    return new Response('ok', { headers: { 'x-tasweer-out': pack({ status: 200, said: 'OK', url: 'http://near.test/new', headers: [['set-cookie', 'a=1'], ['set-cookie', 'b=2']] }) } })
  }
  const phone = open(browser(), net)
  const { fetch } = phone
  const request = (address) => new Request(address, { method: 'PUT', body: 'чай', headers: { 'x-own': '1' }, cache: 'no-store', redirect: 'manual' })
  const answer = await fetch(request('http://near.test/old'))
  const [{ address, how }] = asked
  assert.deepEqual([address, how.method, how.cache, how.credentials, await how.body.text()], [`${OUT}${encodeURIComponent('http://near.test/old')}`, 'POST', 'no-store', 'omit', 'чай'])
  assert.deepEqual(JSON.parse(decodeURIComponent(how.headers['x-tasweer-out'])), { method: 'PUT', headers: [['content-type', 'text/plain;charset=UTF-8'], ['x-own', '1']], stays: true })
  assert.deepEqual([answer.url, answer.redirected, answer.status, await answer.text()], ['http://near.test/new', true, 200, 'ok'])

  // One that only the browser may know a way to gets what the app has sent, and nobody has read that before.
  const sent = request('http://far.test/')
  await fetch(sent)
  assert.deepEqual([asked.at(-1).what === sent, sent.bodyUsed], [true, false])
  // Where the app itself has said whom it trusts, it is the one that asks.
  phone.bring = async () => ({ bytes: new Uint8Array([1, 2]), status: 200, kind: 'image/png' })
  const picture = await fetch('http://far.test/a.png')
  assert.deepEqual([picture.url, (await picture.arrayBuffer()).byteLength, asked.length], ['http://far.test/a.png', 2, 2])

  const given = new AbortController()
  const waits = fetch('http://slow.test/', { signal: given.signal })
  given.abort()
  await assert.rejects(waits, { name: 'AbortError' })
})
