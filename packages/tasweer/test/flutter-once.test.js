import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeIn, Gone, onceInData, wordsGone } from '../src/flutter/once.js'

const SORTS = { Home: 'widget', HomeState: 'state' }
const once = (code) => codeIn(code, (name) => SORTS[name] ?? null)?.once ?? null
/** Whether an app that runs has to start again to show the second code instead of the first. */
const isOther = (before, after) => once(before) !== once(after)

test('то, что приложение сделало при запуске, отличают от того, что оно рисует заново', () => {
  const at = (body) => (size) => body.replaceAll('§', size)
  const again = [
    // Data of the app, and what it keeps in a variable.
    `final prices = [§, 90];`, `const prices = [§, 90];`, `final router = GoRouter(routes: [Page(size: §)]);`, `class Shop { static final all = [Bread(price: §)]; }`,
    `class Bread { final int price = §; }`, `class Bread { int cost() => §; }`, `class Bread { Bread() : price = §; }`,
    // A page keeps what it has begun with.
    `class HomeState { int count = §; }`, `class HomeState { late final Text title; void initState() { title = Text('a', size: §); } }`,
    `mixin Counting { int count = §; }`, `void main() { runApp(App(size: §)); }`, `class Home { static final sizes = [§]; }`,
  ]
  for (const code of again.map(at)) assert.ok(isOther(code('1'), code('2')), code('1'))
  const drawn = [
    `class Home { Widget build(c) => Text('a', size: §); }`, `class HomeState { Widget build(c) => Text('a', size: §); }`, `class HomeState { Widget _title() => Text('a', size: §); }`,
    `class Home { static Widget title() => Text('a', size: §); }`, `const gap = §;`, `class Sizes { static const gap = §; }`, `Widget title() => Text('a', size: §);`, `class Home { final int size = §; }`,
  ]
  for (const code of drawn.map(at)) assert.ok(!isOther(code('1'), code('2')), code('1'))
})

test('слова и раскладка кода перезапуска не просят', () => {
  assert.ok(!isOther(`final names = ['Ржаной', 'Багет'];`, `final names = ['Бородинский', "Багет"];`))
  assert.ok(!isOther(`final names = ['Ржаной', 'Багет'];`, `final names = [\n  'Ржаной',\n  'Багет',\n];`))
  assert.ok(isOther(`final names = ['Ржаной', 'Багет'];`, `final names = ['Ржаной'];`))
  assert.equal(once(`final names = [`), null)
  // By this word an item of a list is known, and what was chosen in it is kept by the app.
  const chosen = (value) => `class HomeState { String _sort = '${value}'; Widget build(c) => DropdownMenuItem(value: '${value}', child: Text('Цена')); }`
  assert.ok(isOther(chosen('price'), chosen('name')))
})

test('слова, которых в коде больше нет, помнятся с теми, что стоят вместо них', () => {
  assert.deepEqual(wordsGone(`final a = ['Ржаной', 'Багет'];`, `final a = ['Бородинский', 'Багет'];`), [['Ржаной', 'Бородинский']])
  // One is gone, and it is not known which other one could have come for it.
  assert.deepEqual(wordsGone(`final a = ['Ржаной', 'Багет'];`, `final a = ['Багет'];`), [['Ржаной', null]])
  // A sign tells nobody anything.
  assert.deepEqual(wordsGone(`final a = ['—', 'Багет'];`, `final a = ['Багет'];`), [])

  let code = 'Ржаной'
  let gone = new Gone()
  const say = (words) => {
    const [before, after] = [code, words].map((one) => `final a = ['${one}'];`)
    code = words
    gone = gone.after([[before, after]], (word) => word === code)
    return Object.fromEntries(gone.words)
  }
  assert.deepEqual(say('Бородинский'), { Ржаной: 'Бородинский' })
  // The app may still have the first or the second.
  assert.deepEqual(say('Столичный'), { Ржаной: 'Столичный', Бородинский: 'Столичный' })
  assert.deepEqual(say('Ржаной'), { Бородинский: 'Ржаной', Столичный: 'Ржаной' })
  // The same words in another place say that they are not gone.
  assert.equal(new Gone().after([[`f('Да')`, `f('Нет')`]], () => true).words.size, 0)
})

test('в данных, которые приложение читает при запуске, слова тоже не важны', () => {
  const isOther = (before, after) => onceInData(before) !== onceInData(after)
  assert.ok(!isOther('{ "title": "Рынок", "count": 5 }', '{"title":"Базар","count":5}'))
  assert.ok(isOther('{ "title": "Рынок" }', '{ "title": "Рынок", "title2": "Базар" }'))
  assert.ok(isOther('[{ "name": "Мёд", "price": 120 }]', '[{ "name": "Мёд", "price": 130 }]'))
  // The app goes on with the picture that it was told.
  assert.ok(isOther('{ "photo": "assets/tea.jpg" }', '{ "photo": "assets/bread.jpg" }'))
  assert.equal(onceInData('# Правила'), null)
  assert.deepEqual(wordsGone('{ "title": "Рынок", "enter": "Войти" }', '{ "title": "Базар", "enter": "Войти" }', true), [['Рынок', 'Базар']])
})

test('приложение начинает сначала, когда слова на странице не узнать', () => {
  const change = ['{ "title": "Войти", "enter": "Войти" }', '{ "title": "Вход", "enter": "Войти" }', true]
  // They stand in another place still, so nobody can tell which of them on the page are the old ones.
  const gone = new Gone().after([change], (word) => change[1].includes(`"${word}"`))
  assert.deepEqual([[...gone.words], [...gone.left(change)]], [[], ['Войти']])
  const other = ['{ "title": "Рынок", "pieces": "%s шт" }', '{ "title": "Базар", "pieces": "%s штук" }', true]
  const next = new Gone().after([other], () => false)
  // There are too few words around the number to know the second one by.
  assert.deepEqual([...next.left(other)], ['%s шт'])
})

test('фразу, в которую код что-то подставляет, страница получает по частям', () => {
  const said = ['Привет, @name', 'Привет, друзья', 'Рынок']
  const like = (pattern) => said.filter((words) => pattern.test(words))
  const gone = new Gone().after([[`final a = ['Здравствуйте, @name', 'Базар'];`, `final a = ['Привет, @name', 'Рынок'];`]], () => false)
  assert.deepEqual(gone.told(like), [['Здравствуйте, @name', 'Привет, @name', ['Здравствуйте, ', '@name', ''], ['Привет, ', '@name', ''], []], ['Базар', 'Рынок']])
  // What the code says besides, and looks the same on the page, is not to be changed there.
  const back = new Gone().after([[`final a = 'Привет, {}';`, `final a = 'Добрый день, {}';`]], () => false)
  assert.deepEqual(back.told(like)[0].at(-1), [['Привет, ', '@name', ''], ['Привет, друзья']])
})
