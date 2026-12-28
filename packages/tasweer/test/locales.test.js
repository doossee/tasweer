import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { findPhrases, languageOf, readLocales, setPhrase } from '../src/locales.js'

function phrasesOf(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
  for (const [file, code] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  return readLocales(root, (rel) => files[rel])
}
/** Writes through the place that was found, the way an edit does. */
const write = (all, files, { at }, locale, value) => {
  const { file, index, inner } = all.at(at[locale].space, locale)
  return setPhrase(file, files[file], { index, inner, path: at[locale].path, value })
}

const files = {
  'src/i18n/base/ru/home.ts': 'export const home = { title: "Панель", cards: { paid: "Платежи", before: "вчера {{count}}" }, empty: "Пусто" };\n',
  'src/i18n/base/en/home.ts': 'export const home = { title: "Panel", cards: { paid: "Payments", before: "yesterday {{count}}" }, empty: "" };\n',
  'src/i18n/base/ru/menu.ts': 'export const menu = { cards: { paid: "Платежи" }, exit: "Выход", rows_one: "{{count}} строка", rows_many: "{{count}} строк" };\n',
  'src/i18n/base/en/menu.ts': 'export const menu = { cards: { paid: "Payments" }, exit: "Exit", rows_one: "{{count}} row", rows_many: "{{count}} rows" };\n',
  'src/i18n/later/home.ts': `import { resources } from "../base";
const ru = (resources as any).ru.translation;
Object.assign(ru.home, { title: "Главная" });
Object.assign((resources as any).en.translation.home, { title: "Home" });
`,
  'src/i18n/later/menu.ts': `import { resources } from "../base";
const words = { ru: { exit: "Выйти" }, en: { exit: "Log out" } };
for (const lang of ["ru", "en"] as const) Object.assign((resources as any)[lang].translation.menu, words[lang]);
`,
}

test('the name of a file or of its object belongs to the key', () => {
  const all = phrasesOf(files)
  assert.deepEqual(all.locales.sort(), ['en', 'ru'])
  const [paid, ...more] = findPhrases(all, ['home.cards.paid'], ['Платежи'])
  assert.deepEqual([paid.key, paid.values.en, more.length], ['home.cards.paid', 'Payments', 0])
  assert.match(write(all, files, paid, 'ru', 'Оплаты'), /home = \{ title: "Панель", cards: \{ paid: "Оплаты"/)
})

test('a phrase put together by the code is left to the code', () => {
  const own = { 'src/i18n/ru.ts': 'export default { rows: `Строк: ${count}`, all: `Все` }\n', 'src/i18n/en.ts': 'export default { rows: "Rows", all: "All" }\n' }
  const all = phrasesOf(own)
  const [rows] = findPhrases(all, ['rows'], ['Rows'])
  assert.equal(write(all, own, rows, 'ru', 'Ряды'), null)
  const [every] = findPhrases(all, ['all'], ['Все'])
  assert.match(write(all, own, every, 'ru', 'Весь список'), /all: 'Весь список'/)
})

test('a new phrase leaves the notes beside the others where they are', () => {
  for (const comma of ['', ',']) {
    const own = { 'src/i18n/ru.ts': `export default {\n  last: 'Конец'${comma} // the end\n}\n`, 'src/i18n/en.ts': "export default { last: 'End', more: 'More' }\n" }
    const all = phrasesOf(own)
    const [more] = findPhrases(all, ['more'], ['More'])
    assert.equal(write(all, own, more, 'ru', 'Ещё'), `export default {\n  last: 'Конец', // the end\n  more: 'Ещё'${comma}\n}\n`)
  }
})

test('phrases laid over others win, and are changed where they stand', () => {
  const all = phrasesOf(files)
  const [title] = findPhrases(all, ['home.title'], ['Главная'])
  assert.deepEqual(title.values, { ru: 'Главная', en: 'Home' })
  assert.match(write(all, files, title, 'ru', 'Начало'), /Object\.assign\(ru\.home, \{ title: "Начало" \}\)/)
  const [exit] = findPhrases(all, ['menu.exit'], ['Выйти'])
  assert.deepEqual(exit.values, { ru: 'Выйти', en: 'Log out' })
  assert.match(write(all, files, exit, 'en', 'Bye'), /en: \{ exit: "Bye" \}/)
  // The page has not taken the later words: then those it shows are meant.
  assert.equal(findPhrases(all, ['menu.exit'], ['Выход'])[0].at.ru.file, 'src/i18n/base/ru/menu.ts')
})

test('words on the page tell what a key alone does not', () => {
  const all = phrasesOf(files)
  const keys = (asked, texts) => findPhrases(all, asked, texts).map((p) => p.key)
  assert.deepEqual(keys([], ['Платежи']), ['home.cards.paid', 'menu.cards.paid'])
  assert.deepEqual(keys(['cards.paid'], ['Платежи']), ['home.cards.paid', 'menu.cards.paid'])
  assert.deepEqual(keys(['home.*'], ['Пусто']), ['home.empty'])
  assert.deepEqual(keys(['menu.rows'], ['5 строк']), ['menu.rows_many'])
  assert.deepEqual(keys(['home.cards.before'], ['вчера 287']), ['home.cards.before'])
  assert.deepEqual(keys(['other.*'], ['Что-то ещё']), [])
  assert.equal(languageOf(all, ['Payments', 'Home', 'Платежи']), 'en')
})

test('one object with all languages, and namespaces after a colon', () => {
  const own = {
    'src/i18n.ts': 'i18n.init({ resources: {} })\nconst resources = { ru: { translation: { hi: "Привет" } }, en: { translation: { hi: "Hi" } } }\n',
    'public/locales/ru/common.json': '{ "save": "Сохранить" }',
    'public/locales/en/common.json': '{ "save": "Save" }',
  }
  const all = phrasesOf(own)
  assert.deepEqual(findPhrases(all, ['hi'], [])[0].values, { ru: 'Привет', en: 'Hi' })
  assert.deepEqual(findPhrases(all, ['common:save'], [])[0].values, { ru: 'Сохранить', en: 'Save' })
  assert.deepEqual(findPhrases(all, ['save'], ['Save'])[0].key, 'common.save')
})
