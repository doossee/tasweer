import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'
import { changesOf, readLocales } from '../src/locales.js'
import { pageModule } from '../src/phrases.js'

const files = {
  'src/i18n/base/ru/home.ts': 'export const home = { title: "Панель", cards: { paid: "Платежи" } } as const\n',
  'src/i18n/base/en/home.ts': 'export const home = { title: "Panel", soon: "Soon", cards: { paid: "Payments" } } as const\n',
  'src/i18n/later/home.ts': 'import { resources } from "../base"\nconst ru = (resources as any).ru.translation\nObject.assign(ru.home, { title: "Главная" })\n',
}

/** What changes for the page when one file becomes another. */
function changes(file, code) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-phrases-'))
  const now = { ...files, [file]: code }
  for (const [name, text] of Object.entries(now)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  return changesOf(file, files[file] ?? '', code, readLocales(root, (rel) => now[rel]))
}
const swap = (file, from, to) => changes(file, files[file].replace(from, to))

test('from two versions of a file only the phrases that differ are taken', () => {
  assert.deepEqual(swap('src/i18n/base/ru/home.ts', 'Платежи', 'Оплаты'), [{ locale: 'ru', key: ['home', 'cards', 'paid'], path: ['cards', 'paid'], from: 'Платежи', to: 'Оплаты' }])
  assert.deepEqual(swap('src/i18n/base/ru/home.ts', '"Панель",', '"Панель", more: { all: "Все" },'), [{ locale: 'ru', key: ['home', 'more', 'all'], path: ['more', 'all'], from: undefined, to: 'Все' }])
  assert.deepEqual(swap('src/i18n/base/ru/home.ts', 'home', 'house'), null)
  assert.deepEqual(swap('src/i18n/base/ru/home.ts', '"Платежи"', '(n) => `${n} платежей`'), null)
})

test('the words on top are what the page says', () => {
  // The title of the base stands under another one.
  assert.deepEqual(swap('src/i18n/base/ru/home.ts', 'Панель', 'Обзор'), [])
  assert.deepEqual(swap('src/i18n/later/home.ts', 'Главная', 'Начало').map((c) => [c.from, c.to]), [['Главная', 'Начало']])
  assert.deepEqual(swap('src/i18n/later/home.ts', 'title: "Главная"', '').map((c) => [c.from, c.to]), [['Главная', 'Панель']])
  assert.deepEqual(swap('src/i18n/later/home.ts', '{ title', '{ cards: { paid: "Деньги" }, title').map((c) => [c.from, c.to]), [['Платежи', 'Деньги']])
  // The base has it in the other language only.
  assert.deepEqual(swap('src/i18n/later/home.ts', '{ title', '{ soon: "Скоро", title').map((c) => [c.from, c.to]), [[undefined, 'Скоро']])
})

/** A page that says the title and keeps its words the way i18next does. Returns what it says after the news. */
async function page(data, changes, { fixed = false } = {}) {
  const said = { nodeValue: 'Панель' }
  const words = { store: { data }, language: 'ru', emit: () => fixed || (said.nodeValue = data.ru.translation.home.title) }
  const heard = {}
  const lost = []
  const code = pageModule('/').replace('import.meta.hot.accept()', '').replaceAll('import.meta.hot', 'hot').replace('import(/* @vite-ignore */ url)', 'load(url)')
  vm.runInNewContext(code, {
    hot: { on: (name, run) => (heard[name] = run), send: (_, { id }) => lost.push(id) },
    load: async (url) => (url === 'http://localhost/i18n.js?v=1' ? { getI18n: () => words } : {}), URL,
    document: { body: {}, documentElement: {}, createTreeWalker: () => ({ currentNode: said, left: 1, nextNode() { return this.left-- > 0 } }) },
    NodeFilter: { SHOW_TEXT: 4 }, setTimeout: (run) => setImmediate(run), sessionStorage: { getItem: () => null, removeItem() {} }, location: { href: 'http://localhost/start' }, window: { innerWidth: 1280 },
  })
  await heard['tasweer:phrases']({ id: 7, urls: ['/i18n.js?v=1'], changes })
  return { says: said.nodeValue, lost }
}
const title = (change) => ({ locale: 'ru', key: ['home', 'title'], path: ['title'], from: 'Панель', to: 'Обзор', ...change })
const translation = () => ({ ru: { translation: { home: { title: 'Панель' }, menu: { title: 'Меню' } } } })

test('the page takes new words where its library keeps them', async () => {
  assert.deepEqual(await page(translation(), [title()]), { says: 'Обзор', lost: [] })
  // The file is called differently in the code that gathers the phrases.
  assert.deepEqual(await page(translation(), [title({ key: ['start', 'title'] })]), { says: 'Обзор', lost: [] })
  // A language that is not on the page yet.
  assert.deepEqual(await page(translation(), [title({ locale: 'uz', from: 'Bosh', to: 'Boshi' })]), { says: 'Панель', lost: [] })
})

test('when the page cannot take the words, it says so', async () => {
  assert.deepEqual((await page(translation(), [title({ from: 'Другое' })])).lost, [7])
  assert.deepEqual((await page(translation(), [title()], { fixed: true })).lost, [7])
})

test('страница с сервера говорит, какие правки в ней есть, и не меняется, пока её скрипты не взялись за неё', async () => {
  const sent = []
  const heard = {}
  let reloads = 0
  const run = (window, isTaken) => {
    const code = pageModule('/', { taken: 'document.taken' }).replace('import.meta.hot.accept()', '').replaceAll('import.meta.hot', 'hot').replace('import(/* @vite-ignore */ url)', 'load(url)')
    vm.runInNewContext(code, {
      hot: { on: (name, act) => (heard[name] ??= []).push(act), send: (name, data) => sent.push([name, data]) },
      document: { taken: isTaken, body: { querySelectorAll: () => [] }, documentElement: {} }, window, load() {}, setTimeout() {},
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { href: 'http://localhost/start', reload: () => reloads++ },
    })
  }
  const update = async () => Promise.race([Promise.all(heard['vite:beforeUpdate'].map((act) => act())).then(() => 'меняется'), new Promise((done) => setTimeout(done, 20, 'ждёт'))])
  run({ tasweerTurn: 4, innerWidth: 1 }, null)
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [['tasweer:here', { turn: 4 }]])
  assert.deepEqual([await update(), reloads], ['ждёт', 1])
  for (const window of [{ tasweerTurn: 4, innerWidth: 1 }, { innerWidth: 1 }]) {
    delete heard['vite:beforeUpdate']
    run(window, 'tasweerTurn' in window ? {} : null)
    assert.deepEqual([await update(), reloads], ['меняется', 1], 'страница уже живёт сама, или её никто не собирал заранее')
  }
  assert.equal(sent.length, 2)
})
