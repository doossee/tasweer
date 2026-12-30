import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { formsIn, messageOf, slotsOf, withForm } from '../src/icu.js'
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
  'src/i18n/base/ru/home.ts': 'export const home = { title: "Панель", cards: { paid: "Платежи", total: "всего {{count}}" }, empty: "Пусто" };\n',
  'src/i18n/base/en/home.ts': 'export const home = { title: "Panel", cards: { paid: "Payments", total: "{{count}} in all" }, empty: "" };\n',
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

test('the code may lay words over others in many ways', () => {
  const own = {
    ...files,
    'src/i18n/later/more.ts': `import { resources } from "../base";
const ru = (resources as any).ru.translation;
const en = (resources as any).en.translation;
ru.house = { title: "Дом", rooms: { hall: "Зал" } };
en.house = { title: "House", rooms: { hall: "Hall" } };
ru.home.cards.paid = "Оплачено";
en.home.cards.paid = "Paid";
ru.garden ||= {};
const words = {
  ru: { page: { rose: "Роза" }, tree: "Дерево", note: "Заметка", errors: { late: "Поздно" } },
  en: { page: { rose: "Rose" }, tree: "Tree", note: "Note", errors: { late: "Too late" } },
};
// "tr" is not Turkish here.
for (const [tr, w] of [[ru, words.ru], [en, words.en]] as const) {
  tr.garden.page = w.page;
  Object.assign(tr.garden, { oak: w.tree });
}
for (const [lang, tr] of [["ru", ru], ["en", en]] as const) {
  if (lang !== "en") tr.garden.note = words[lang].note;
  tr.garden.errors = { ...(tr.garden.errors ?? {}), ...words[lang].errors };
}
const lists = { ru: { all: "Все" }, en: { all: "All" } };
Object.entries(lists).forEach(([lang, list]) => i18n.addResourceBundle(lang, "lists", list));
for (const lang in lists) Object.assign((resources as any)[lang].translation.short, lists[lang]);
`,
  }
  const all = phrasesOf(own)
  assert.deepEqual(all.locales.sort(), ['en', 'ru'])
  const say = (key) => findPhrases(all, [key], [])[0]
  const values = (key) => { const { ru, en } = say(key).values; return [ru, en] }
  assert.deepEqual(values('house.rooms.hall'), ['Зал', 'Hall'])
  assert.deepEqual(values('home.cards.paid'), ['Оплачено', 'Paid'])
  assert.deepEqual(values('garden.page.rose'), ['Роза', 'Rose'])
  assert.deepEqual(values('garden.oak'), ['Дерево', 'Tree'])
  assert.deepEqual(values('garden.note'), ['Заметка', undefined])
  assert.deepEqual(values('garden.errors.late'), ['Поздно', 'Too late'])
  assert.deepEqual([values('lists:all'), values('short.all')], [['Все', 'All'], ['Все', 'All']])
  assert.match(write(all, own, say('house.title'), 'ru', 'Жильё'), /ru\.house = \{ title: "Жильё", rooms/)
  assert.match(write(all, own, say('home.cards.paid'), 'en', 'Done'), /en\.home\.cards\.paid = "Done";\nru\.garden/)
  assert.match(write(all, own, say('garden.oak'), 'en', 'Oak'), /page: \{ rose: "Rose" \}, tree: "Oak", note/)
  // The code hands them over by name, so a new one beside them would not be seen.
  const isLone = (key) => all.phrases.find((p) => p.key === key).layers.ru.at(-1).lone ?? false
  assert.deepEqual(['garden.oak', 'home.cards.paid', 'garden.page.rose'].map(isLone), [true, true, false])
  assert.equal(write(all, own, { at: { ru: { ...say('home.cards.paid').at.ru, path: ['owed'] } } }, 'ru', 'Долг'), null)
})

test('an edit made before keeps its place when more is found in the file', () => {
  // By the number of its object, as it was saved with the edit.
  const code = `const ru = resources.ru
const own = { ru: { a: "А" }, en: { a: "A" } }
ru.early = { b: "Б" }
Object.assign(ru.late, { c: "В" })
Object.assign(ru.late, { d: "Г" })
`
  const set = (index, inner, path) => setPhrase('src/i18n/more.js', code, { index, inner, path, value: 'новое' })?.split('\n').findIndex((line) => line.includes('новое'))
  assert.deepEqual([set(0, ['ru'], ['a']), set(1, [], ['c']), set(2, [], ['d'])], [1, 3, 4])
})

test('phrases inside of the settings of a library, and in a module of the old kind', () => {
  const own = {
    'src/i18n.js': 'import i18n from "i18next"\ni18n.use(plugin).init({ lng: "en", resources: { en: { translation: { hi: "Hi" } } } })\n',
    'locales/ru.js': 'module.exports = { bye: "Пока", languages: { ru: "Русский", en: "Английский" } }\n',
  }
  const all = phrasesOf(own)
  assert.deepEqual(findPhrases(all, ['hi'], [])[0].values, { en: 'Hi' })
  assert.match(write(all, own, findPhrases(all, ['hi'], [])[0], 'en', 'Hello'), /translation: \{ hi: "Hello" \}/)
  assert.deepEqual(findPhrases(all, ['bye'], [])[0].values, { ru: 'Пока' })
  assert.deepEqual(findPhrases(all, ['languages.en'], [])[0].values, { ru: 'Английский' })
})

test('words on the page tell what a key alone does not', () => {
  const all = phrasesOf(files)
  const keys = (asked, texts) => findPhrases(all, asked, texts).map((p) => p.key)
  assert.deepEqual(keys([], ['Платежи']), ['home.cards.paid', 'menu.cards.paid'])
  assert.deepEqual(keys(['cards.paid'], ['Платежи']), ['home.cards.paid', 'menu.cards.paid'])
  assert.deepEqual(keys(['home.*'], ['Пусто']), ['home.empty'])
  assert.deepEqual(keys(['menu.rows'], ['5 строк']), ['menu.rows_many'])
  assert.deepEqual(keys(['home.cards.total'], ['всего 287']), ['home.cards.total'])
  assert.deepEqual(keys(['other.*'], ['Что-то ещё']), [])
  assert.equal(languageOf(all, ['Payments', 'Home', 'Платежи']), 'en')
})

test('a colon in a key may be only a sign, and one key may hold several phrases', () => {
  const all = phrasesOf({
    'assets/translations/ru.json': '{ "Total: ": "Итого: ", "day": { "one": "{} день", "two": "{} дня", "other": "{} дней" }, "hello": "Привет, @name", "goods": "Товаров: %s" }',
    'assets/translations/en.json': '{ "Total: ": "Total: ", "day": { "one": "{} day", "two": "{} days", "other": "{} days" }, "hello": "Hello, @name", "goods": "%s goods" }',
  })
  const found = (key, text) => findPhrases(all, [key], [text]).map((p) => `${p.key}: ${p.values.ru}`)
  assert.deepEqual(found('Total: ', 'Итого: 5'), ['Total: : Итого: '])
  // What the code says beside the key chooses one of them, and only the words on the page tell which.
  assert.deepEqual([found('day', '5 дней'), found('day', '1 день'), found('day', 'Сегодня')], [['day.other: {} дней'], ['day.one: {} день'], []])
  assert.deepEqual([found('nobody', 'Привет, Анна'), found('nobody', 'Товаров: 25'), found('nobody', 'Привет всем')], [['hello: Привет, @name'], ['goods: Товаров: %s'], []])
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

const ARB = {
  'lib/l10n/app_ru.arb': '{\n  "@@locale": "ru",\n  "title": "Базар",\n  "@title": { "description": "Имя" },\n  "cart": "{n, plural, one{{n} товар} few{{n} товара} other{{n} товаров}}",\n  "hello": "Привет, {name}!"\n}\n',
  'lib/l10n/app_uz.arb': '{\n  "title": "Bozor",\n  "cart": "{n} ta mahsulot"\n}\n',
  'lib/l10n/app_uz_Cyrl.arb': '{ "title": "Бозор" }',
}
test('a file of Flutter has its language in its name, and what it says about a phrase is none', () => {
  const all = phrasesOf(ARB)
  assert.deepEqual(all.locales.sort(), ['ru', 'uz', 'uz_Cyrl'])
  assert.deepEqual(all.phrases.map((p) => p.key).sort(), ['cart_few', 'cart_one', 'cart_other', 'hello', 'title'])
  const [title] = findPhrases(all, ['title'], ['Базар'])
  assert.deepEqual([title.named, title.values], [true, { ru: 'Базар', uz: 'Bozor', uz_Cyrl: 'Бозор' }])
  assert.match(write(all, ARB, title, 'ru', 'Мой "Базар"'), /"title": "Мой \\"Базар\\"",\n  "@title"/)
  assert.deepEqual(findPhrases(all, [], ['Привет, Анна!']).map((p) => p.key), ['hello'])
})

test('a phrase of Flutter with its forms inside is as many phrases as it has forms', () => {
  const all = phrasesOf(ARB)
  for (const [shown, key] of [['1 товар', 'cart_one'], ['3 товара', 'cart_few'], ['5 товаров', 'cart_other']]) assert.deepEqual(findPhrases(all, ['cart'], [shown], 'ru').map((p) => p.key), [key])
  const [few] = findPhrases(all, ['cart'], ['3 товара'], 'ru')
  assert.match(write(all, ARB, few, 'ru', '{n} штуки'), /"cart": "\{n, plural, one\{\{n\} товар\} few\{\{n\} штуки\} other\{\{n\} товаров\}\}"/)
  // Another language says the same with any number.
  assert.match(write(all, ARB, few, 'uz', '{n} dona'), /"cart": "\{n\} dona"/)
  // A phrase of its own beside it gets the forms one after another.
  const { file, index, inner } = all.at('lib/l10n/app', 'ru')
  let code = ARB[file]
  for (const [form, value] of [['one', '{n} шт'], ['other', '{n} шт.'], ['few', '{n} шт!']]) code = setPhrase(file, code, { index, inner, path: [`cart2_${form}`], value, after: `cart_${form}` })
  assert.equal(JSON.parse(code).cart2, '{n, plural, one{{n} шт} few{{n} шт!} other{{n} шт.}}')
})

test('words around the forms of a phrase are changed for one form only', () => {
  const text = 'В корзине {n, plural, =0{пусто} one{{n} товар} other{{n} товаров}}.'
  assert.deepEqual(formsIn(text).map(({ form, value }) => [form, value]), [['zero', 'В корзине пусто.'], ['one', 'В корзине {n} товар.'], ['other', 'В корзине {n} товаров.']])
  assert.equal(withForm(text, 'other', 'В корзине {n} штук.'), 'В корзине {n, plural, =0{пусто} one{{n} товар} other{{n} штук}}.')
  assert.equal(withForm(text, 'zero', 'Корзина пуста'), '{n, plural, =0{Корзина пуста} one{В корзине {n} товар.} other{В корзине {n} товаров.}}')
  assert.equal(formsIn('{sex, select, male{Он} other{Оно}}'), null)
  assert.deepEqual([slotsOf('{name} и {n, plural, one{item} other{{n} {what}}}'), messageOf('Скидка } 20'), messageOf('{ну')], [['name', 'n', 'what'], null, null])
})
