import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeIn, Gone, isMadeOf, isOnceOther, onceInData, wordsGone } from '../src/flutter/once.js'
import { shop } from './flutter.js'

const SORTS = { Home: 'widget', HomeState: 'state' }
const read = (code) => codeIn(code, (name) => SORTS[name] ?? null)
/** Whether an app that runs has to start again to show the second code instead of the first. */
const isOther = (before, after) => isOnceOther(read(before), read(after))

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
  assert.equal(read(`final names = [`), null)
  // By this word an item of a list is known, and what was chosen in it is kept by the app.
  const chosen = (value) => `class HomeState { String _sort = '${value}'; Widget build(c) => DropdownMenuItem(value: '${value}', child: Text('Цена')); }`
  assert.ok(isOther(chosen('price'), chosen('name')))
})

test('чего раньше не было, того приложение ещё не спрашивало, и перезапуск не нужен', () => {
  const page = (more = '', lines = '') => `class HomeState { ${lines}Widget build(c) => Text('a'); }${more}`
  for (const more of [`class Bread { final int price = 1; Bread() : super(); }`, `final prices = [1, 90];`, `class Row2 { Row2(this.title); final String title; }`]) {
    assert.ok(!isOther(page(), page(more)), more)
    assert.ok(!isOther(page(more), page()), more)
  }
  // A page that is open has begun without that.
  assert.ok(isOther(page(), page('', 'int count = 1; ')))
  assert.ok(isOther(`class HomeState {}`, `class HomeState { int count = 1; }`))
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

test('то, что сделано один раз из цветов и отступов приложения, меняется только вместе с ним', async () => {
  const imports = "import 'package:flutter/material.dart';\n\nimport '../pages/home_page.dart';\nimport 'colors.dart';\n"
  const { project } = await shop({ 'lib/theme/theme.dart': `${imports}
abstract final class AppTheme {
  static final ThemeData light = ThemeData(colorSchemeSeed: AppColors.brand);
  static final ThemeData dark = _of(true);
  static ThemeData get fresh => ThemeData(colorSchemeSeed: AppColors.sand);
  static ThemeData _of(bool isDark) => ThemeData(colorSchemeSeed: isDark ? night : AppColors.sand, textTheme: const TextTheme(bodyLarge: TextStyle(fontSize: AppSpacing.md)));
  static const Color night = Color(0xFF101010);
  static const Color unused = Color(0xFF202020);
}
`, 'lib/theme/routes.dart': `${imports}
final routes = {'/': (BuildContext context) => const HomePage(), '/empty': (BuildContext context) => const SizedBox(height: AppSpacing.sm)};
`, 'lib/pages/home_page.dart': `${imports.replace("import '../pages/home_page.dart';\nimport 'colors.dart';", "import '../theme/colors.dart';\nimport '../theme/theme.dart';")}
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) => Container(color: AppColors.sand, padding: const EdgeInsets.all(AppSpacing.lg), child: Theme(data: AppTheme.fresh, child: const Text('Чай')));
}
` })
  await project.model()
  const mods = [...project.cache.values()].filter((mod) => mod.dart)
  const isMade = (file, name) => isMadeOf(mods, project.libraries, [{ file, name }])
  const [COLORS, THEME] = ['lib/theme/colors.dart', 'lib/theme/theme.dart']
  // Straight, by a function of the class, and by a constant beside it.
  assert.deepEqual([[COLORS, 'AppColors.brand'], [COLORS, 'AppColors.sand'], [COLORS, 'AppSpacing.md'], [THEME, 'AppTheme.night'], [THEME, 'AppTheme._of']].map(([file, name]) => isMade(file, name)), Array(5).fill(true))
  // A page asks for them each time that it is drawn, and so does what a function of the routes makes. `AppSpacing.lg` is made of `md`, and only the page has that.
  assert.deepEqual([[COLORS, 'AppSpacing.lg'], [COLORS, 'AppSpacing.sm'], [THEME, 'AppTheme.fresh'], [THEME, 'AppTheme.unused']].map(([file, name]) => isMade(file, name)), Array(4).fill(false))
})
