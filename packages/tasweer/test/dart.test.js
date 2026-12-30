import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findLiterals, literalsBy, stringsIn, writeLiteral } from '../src/literals.js'
import { parseModule } from '../src/parse.js'
import { freeNames } from '../src/dart/names.js'
import { read } from '../src/dart/syntax.js'
import { shop } from './flutter.js'

/** What stands on the right side of `x = …`. */
const value = (code) => read(`final x = ${code};`).file.list[0].list[0].value
const said = (code) => read(code).errors.map((e) => e.message)

test('код на Dart разбирается так, как его понимает сам Dart', () => {
  // The same signs mean a type in one place and two comparisons in another.
  assert.equal(value('a<b, c>(d)').type, 'Call')
  assert.deepEqual(value('[a < b, c > d]').list.map((e) => e.type), ['Binary', 'Binary'])
  assert.equal(value('<String, List<int>>{}').type, 'Table')
  assert.equal(value('(a, b: c)').type, 'Record')
  assert.equal(value('a ? [b] : c').type, 'Choice')
  assert.equal(value('a?[b]').type, 'Index')
  assert.equal(value('x as int? ?? 0').type, 'Binary')
  assert.equal(value('switch (x) { 1 || 2 => a, > 3 && < 9 => b, Item(:final name) when name.isEmpty => c, _ => d }').cases.length, 4)
  assert.equal(value('a..b = 1..c()').type, 'Cascade')
  for (const code of [
    'class A<T extends B> = C with D implements E;', 'enum Day { mon(1), tue(2); const Day(this.n); final int n; }', 'extension type Id(int value) {}', 'sealed class Shape {}',
    'typedef Run = Future<void> Function({required int a});', 'external int get now;', 'Future<void> run() async* { await for (final x in y) yield* x; }',
    'void f([int a = 1, String? b]) { late final int x; final (a, b: c) = d; if (x case int y when y > 1) {} else {} }',
    "part of 'a.dart';", "import 'a.dart' if (dart.library.io) 'b.dart' as c hide d;", '@override\n@Deprecated("x")\nint f() => 1;', 'final f = switch (a) { [int x, ...] => x, {"k": var v} => v, _ => 0 };',
    'void f() { outer: for (;;) { continue outer; } do { break; } while (true); try { throw 1; } on int catch (e, s) { rethrow; } finally {} }',
    // Here the arrow belongs to the case, the question mark to a choice, and the words in the brackets are names.
    'final f = switch (a) { final Map m when (m["a"] is String?) && (m["b"] is String?) => Box(m), _ => null };', 'void f() { isText ? a = b : c = b; int? d = b; }', 'map(List ary, each(_, done(msg)), over(results)) {}',
  ]) assert.deepEqual(said(code), [], code)
})

test('строки Dart читаются со вставками, кавычками и вложенными строками', () => {
  const pieces = (code) => value(code).pieces.map(({ raw, quote, parts }) => [raw, quote, parts.map((p) => p.type).join('+')])
  assert.deepEqual(pieces(`'a $b c'`), [[false, "'", 'Text+Slot+Text']])
  assert.deepEqual(pieces(`"\${m['k'] ?? '}'}"`), [[false, '"', 'Slot']])
  assert.deepEqual(pieces(`r'a $b' '''c\n'd' '''`), [[true, "'", 'Text'], [false, "'''", 'Text']])
  const code = "/* a /* b */ 'c' */ final x = 'd'; // 'e'"
  assert.deepEqual(read(code).comments.length, 2)
})

test('недописанный код называет место ошибки, как это делают другие языки', () => {
  assert.throws(() => parseModule('lib/a.dart', 'class A {\n  final x = [1, 2;\n}\n'), (error) => error instanceof SyntaxError && error.loc.line === 3)
  assert.deepEqual(stringsIn('lib/a.dart', "final x = ['a';"), [])
})

test('известно, какие имена код берёт снаружи', () => {
  const free = (code) => [...freeNames(value(code))].sort()
  assert.deepEqual(free('a.b(c, d: e)'), ['a', 'c', 'e'])
  assert.deepEqual(free("(x, {y}) { final z = x; return '$z ${y.w} $v'; }"), ['v'])
  assert.deepEqual(free('[for (final (name, price) in items) if (price > least) Row(name)]'), ['Row', 'items', 'least'])
  assert.deepEqual(free('switch (x) { Item(:final name) => name, int n when n > m => n, _ => 0 }').filter((name) => name !== 'int'), ['Item', 'm', 'x'])
})

const PAGE = `
import 'package:x/y.dart';
const title = 'Лавка';
enum Day { mon('Понедельник'), tue("Вторник"); const Day(this.label); final String label; }
class A extends StatelessWidget {
  const A({this.hint = 'Подсказка', this.id = 'nope'});
  final items = [
    {'title': 'Хлеб', 'id': 'bread', 'price': 120},
    Item('Булка', tag: 'x'),
  ];
  Widget build(BuildContext context) => Column(key: Key('col'), children: [
    Text('Прямо здесь'), Text(isNew ? 'Новое' : 'Старое'), Text('Сумма $sum'),
    AppButton(label: 'В корзину', onPressed: () => Navigator.pushNamed(context, '/cart')),
    Image.asset('images/a.png', semanticLabel: 'Фото'),
    TextField(decoration: InputDecoration(hintText: 'Имя')),
    DropdownMenuItem(value: 'week', child: Text('Неделя')),
    if (status == 'open') Foo(note: 'два ' 'куска'),
  ]);
}
`
test('слова приложения находятся там, где код их задаёт, а служебные строки остаются в стороне', () => {
  const found = stringsIn('lib/a.dart', PAGE)
  assert.deepEqual(found.filter((s) => !s.markup).map(({ value, name, line, aside }) => [value, name, line, ...(aside ? ['aside'] : [])]), [
    ['Лавка', 'title', 3], ['Понедельник', null, 4], ['Вторник', null, 4], ['Подсказка', 'hint', 6], ['Хлеб', 'title', 8], ['Булка', null, 9],
    ['Новое', null, 12], ['Старое', null, 12], ['В корзину', 'label', 13], ['Фото', 'semanticLabel', 14, 'aside'], ['Имя', 'hintText', 15], ['два куска', 'note', 17],
  ])
  // Those of a text are changed right where they stand.
  assert.deepEqual(found.filter((s) => s.markup).map((s) => s.value), ['Прямо здесь', 'Неделя'])
  assert.deepEqual(literalsBy('lib/a.dart', PAGE).get(PAGE.indexOf("'В корзину'")), { index: 0, was: 'В корзину' })
})

test('другие слова пишутся в те же кавычки', () => {
  const written = (was, words) => {
    const [place] = findLiterals('lib/a.dart', PAGE, was)
    const after = writeLiteral(PAGE, place, words)
    return after.slice(place.start, after.length - (PAGE.length - place.end))
  }
  assert.equal(written('В корзину', "За $5 и 'сразу'"), String.raw`'За \$5 и \'сразу\''`)
  assert.equal(written('Вторник', '"Среда"'), String.raw`"\"Среда\""`)
  assert.equal(written('два куска', 'один'), "'один'")
  const raw = "final x = f(label: r'C:\\old');"
  const [place] = findLiterals('lib/a.dart', raw, 'C:\\old')
  assert.equal(writeLiteral(raw, place, 'D:\\new'), "final x = f(label: r'D:\\new');")
  assert.equal(writeLiteral(raw, place, "it's"), String.raw`final x = f(label: 'it\'s');`)
})

test('в файле видны виджеты: их слова, вид и то, что им можно задать', async () => {
  const { elements } = await shop()
  const home = elements('lib/pages/home_page.dart')
  assert.deepEqual(home.map((e) => e.tag), ['Scaffold', 'AppBar', 'Text', 'ListView', 'Text', 'SizedBox', 'Text', 'Row', 'ProductCard', 'ProductCard', 'Row', 'AppButton', 'AppButton'])
  const [, , title, , first, gap, count, row, card] = home
  assert.deepEqual([first.id, first.owner, first.texts, first.className.classes], ['lib/pages/home_page.dart:29:11', 'HomePage', [{ index: 0, value: 'Свежий хлеб каждый день' }], 'textstyle-headlineSmall'])
  // Words that the code puts in are not among them, but it is known that they are there.
  assert.deepEqual([count.texts, count.dynamicText, first.dynamicText], [[{ index: 0, value: 'В корзине:' }], true, false])
  assert.deepEqual([row.className.classes, gap.className.classes, card.className.classes], ['flex flex-row gap-16', 'h-8', 'flex-1'])
  // `Expanded` only says how a card stands among the others, so it is a part of the card.
  assert.deepEqual([card.parent, card.moves, card.props], [row.id, true, { title: 'Ржаной', price: '120', isNew: true }])
  assert.deepEqual([title.alone, first.alone], [true, false])
  assert.ok(row.className.can.includes('gap') && !row.className.can.includes('bg'))
  const cart = elements('lib/pages/cart_page.dart')
  assert.deepEqual(cart.filter((e) => e.loop).map((e) => e.tag), ['ListTile', 'Text', 'Text'])
  assert.deepEqual(cart.find((e) => e.tag === 'ListTile').moves, false)
})
