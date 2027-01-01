// Parts of a screen that have functions of their own: `_header()` stands in the column, and the row that a person sees there is written further down.
import assert from 'node:assert/strict'
import test from 'node:test'
import { copy, edited, move, PAGE, remove, wrap } from './flutter.js'

const insert = (place, more) => (at) => ({ type: 'insert', place: place(at), ...more })

/** A page with such parts: what its column holds, and what its class has beside that. */
const page = (children, lines, { kind = 'Column', fields = '' } = {}) => `import 'package:flutter/material.dart';

class Trial extends StatelessWidget {
  const Trial({super.key});
${fields}
  @override
  Widget build(BuildContext context) {
    return ${kind}(children: [${children}]);
  }

${lines.replace(/^(?=.)/gm, '  ')}
}
`
/** The same page after some edits: what the column holds then, and the rest of the class. */
const after = async (children, lines, makes, more) => {
  const lab = await edited(page(children, lines, more), makes)
  const code = lab.code(PAGE)
  const at = code.indexOf('children: [') + 11
  const end = code.indexOf(']);\n  }\n', at)
  return [code.slice(at, end).replace(/\s*\n\s*/g, ' ').trim(), code.slice(end + 8, code.lastIndexOf('}')).replace(/^ {2}/gm, '').trim()]
}
const HEADER = `// The top of the page.
Widget _header() {
  return Row(children: [Text('а')]);
}`

test('часть экрана, у которой своя функция, стоит там, где её зовут', async () => {
  const two = (...makes) => after(`_header(), Text('б'), Text('в')`, HEADER, makes)
  assert.deepEqual(await two(move('Row', 0, (at) => ({ after: at('Text', 1) }))), [`Text('б'), Text('в'), _header()`, HEADER])
  assert.deepEqual(await two(move('Text', 1, (at) => ({ before: at('Row') }))), [`Text('в'), _header(), Text('б')`, HEADER])
  assert.deepEqual(await two(insert((at) => ({ after: at('Row') }), { block: 'text' })), [`_header(), const Text('Текст'), Text('б'), Text('в')`, HEADER])
  assert.deepEqual(await two(move('Text', 0, (at) => ({ into: at('Row') }))), [`_header(), Text('в')`, HEADER.replace(`Text('а')`, `Text('а'), Text('б')`)])
  assert.match((await two((at) => ({ type: 'wrap', id: at('Row'), last: at('Text', 0), direction: 'row', name: 'ряд' })))[0], /^Row\( mainAxisSize: .* children: \[ _header\(\), Text\('б'\), \], \), Text\('в'\)$/)
  // What goes around it alone goes around it where it is written.
  const [outside, inside] = await two(wrap('Row'))
  assert.equal(outside, `_header(), Text('б'), Text('в')`)
  assert.match(inside, /return Row\(\n\s+mainAxisSize: [^]*children: \[\n\s+Row\(children: \[Text\('а'\)\]\),/)
  await assert.rejects(two(move('Row', 0, (at) => ({ before: at('Text', 2) }))), { message: 'Блок нельзя положить внутрь него самого.' })
})

test('функция может отдавать то, что ей даёт другая, или стоять внутри чего-то', async () => {
  const deep = `Widget _body() => _inner();\n\nWidget _inner() => Row(children: [Text('а')]);`
  assert.deepEqual(await after(`_body(), Text('б')`, deep, [move('Row', 0, (at) => ({ after: at('Text') }))]), [`Text('б'), _body()`, deep])
  const slot = `Widget _inside() => Icon(Icons.home);`
  assert.deepEqual(await after(`Card(child: _inside()), Text('б')`, slot, [move('Icon', 0, (at) => ({ after: at('Text') }))]), [`Card(), Text('б'), _inside()`, slot])
  const wide = `Widget _left() => Expanded(child: Icon(Icons.home));`
  assert.deepEqual(await after(`Row(children: [_left(), Text('б')]), Text('в')`, wide, [move('Icon', 0, (at) => ({ after: at('Text', 0) }))]), [`Row(children: [Text('б'), _left()]), Text('в')`, wide])
  // What says how wide it is among others has no meaning where there is no row.
  assert.deepEqual(await after(`Row(children: [_left(), Text('б')]), Card()`, wide, [move('Icon', 0, (at) => ({ into: at('Card') }))]), [`Row(children: [Text('б')]), Card(child: _left())`, `Widget _left() => Icon(Icons.home);`])
})

test('что кладут туда, где стоит часть экрана, встаёт рядом с ней, а не в её функцию', async () => {
  // The function knows nothing of the words that the block needs.
  const lines = `Widget _body(String words) => Column(children: [Card(child: _inner()), Text(words)]);\n\nWidget _inner() => Row(children: [Text('а')]);`
  const [, rest] = await after(`_body('б')`, lines, [move('Text', 0, (at) => ({ into: at('Card') }))])
  assert.match(rest, /Card\(child: Column\(\s*mainAxisSize: MainAxisSize\.min,\s*children: \[\s*_inner\(\),\s*Text\(words\),\s*\],\s*\)\)/)
  assert.match(rest, /Widget _inner\(\) => Row\(children: \[Text\('а'\)\]\);$/)
})

test('новый заголовок рядом с частью экрана спрашивает тему там, где стоит, а не внутри её функции', async () => {
  const lines = `Widget _header(BuildContext context) {
  final theme = Theme.of(context);
  return Row(children: [Text('а', style: theme.textTheme.titleLarge)]);
}`
  const heading = (place) => after(`_header(context), Text('б')`, lines, insert(place, { block: 'heading' }))
  assert.deepEqual(await heading((at) => ({ after: at('Row') })), [`_header(context), Text('Заголовок', style: Theme.of(context).textTheme.headlineSmall), Text('б')`, lines])
  assert.deepEqual(await heading((at) => ({ into: at('Row') })), [`_header(context), Text('б')`, lines.replace(/(titleLarge\))/, `$1, Text('Заголовок', style: theme.textTheme.headlineSmall)`)])
})

test('где функцию зовут дважды, у её блока нет своего места', async () => {
  const both = (make) => after(`_header(), Text('б'), _header()`, HEADER, [make])
  await assert.rejects(both(remove('Row')), { message: 'Это основа страницы или компонента, отдельно её не взять.' })
  await assert.rejects(both(copy('Row')), { message: 'Это основа страницы или компонента, отдельно её не взять.' })
})

test('вместе с частью экрана уходит и её функция, если она больше никому не нужна', async () => {
  const other = `Widget _footer() => Text('низ');`
  assert.deepEqual(await after(`_header(), _footer()`, `${HEADER}\n\n${other}`, [remove('Row')]), ['_footer()', other])
  assert.deepEqual(await after(`_header(), _footer()`, `${HEADER}\n\n${other}`, [remove('Text', 1)]), ['_header()', HEADER])
  // So do those that only it has asked for, and what happens at a press stays.
  const many = `void _open() {}

/// A row of the list.
Widget _row(String words) => Text(words);

Widget _rows() => Column(children: [_row('а'), _row('б'), _button()]);

Widget _button() => IconButton(onPressed: _open, icon: Icon(Icons.home));`
  assert.deepEqual(await after(`Text('верх'), _rows()`, many, [remove('Column', 1)]), [`Text('верх')`, 'void _open() {}'])
  // A function that stands by itself, one of the whole file, and one with a name that others could ask for.
  const lab = await edited(page('header(), _title()', `Widget header() => Row(children: []);`) + `\nWidget _title() => Text('а');\n\nWidget badge() => Card();\n`, [remove('Row'), remove('Text')])
  assert.equal(lab.code(PAGE), page('', '').replace('\n\n\n}', '\n}') + `\nWidget badge() => Card();\n`)
  // Nobody has asked for it before, so it is not for this edit to take away.
  assert.deepEqual(await after(`_header(), Text('б')`, `${HEADER}\n\nWidget _old() => Card();`, [remove('Row')]), [`Text('б')`, 'Widget _old() => Card();'])
})

test('если функция показывает то одно, то другое, уходит только одно', async () => {
  const state = (first, second, third) => `Widget _state() {
  if (isBusy) return ${first};
  return isOpen ? ${second} : ${third};
}`
  const fields = `\n  final bool isBusy = false, isOpen = false;\n`
  const [busy, open, closed] = [`Icon(Icons.home)`, `Card()`, `Text('а')`]
  const left = async (...makes) => after(`_state(), Text('б')`, state(busy, open, closed), makes, { fields })
  assert.deepEqual(await left(remove('Card')), [`_state(), Text('б')`, state(busy, 'const SizedBox.shrink()', closed)])
  assert.deepEqual(await left(remove('Icon')), [`_state(), Text('б')`, state('const SizedBox.shrink()', open, closed)])
  // With nothing left to show the function goes as well.
  assert.deepEqual(await left(remove('Icon'), remove('Card'), remove('Text', 1)), [`Text('б')`, ''])
  // They stand in one place, so they go to another one together.
  assert.deepEqual(await left(move('Card', 0, (at) => ({ after: at('Text') }))), [`Text('б'), _state()`, state(busy, open, closed)])
})

test('у копии части экрана своя функция, и меняются они порознь', async () => {
  assert.deepEqual(await after(`_header(), Text('б')`, HEADER, [copy('Row')]), [`_header(), _header2(), Text('б')`, `${HEADER}\n\n${HEADER.replace('_header', '_header2')}`])
  // All that only the copied block asks for is copied with it, and what is for many stays one.
  const many = `Widget _box1() => Card(key: _key, child: _line());
Widget _box2() => Text('в');
Widget _line() => Row(children: [_word('а'), _word('б'), this._end()]);
Widget _word(String words) => Text(words);
Widget _end() => Icon(Icons.home);`
  const fields = `\n  static final _key = GlobalKey();\n`
  assert.deepEqual(await after(`Center(child: _box1()), _box2()`, many, [copy('Center')], { fields }), [`Center(child: _box1()), Center(child: _box3()), _box2()`, `Widget _box1() => Card(key: _key, child: _line());
Widget _box3() => Card(child: _line2());
Widget _box2() => Text('в');
Widget _line() => Row(children: [_word('а'), _word('б'), this._end()]);
Widget _line2() => Row(children: [_word('а'), _word('б'), this._end2()]);
Widget _word(String words) => Text(words);
Widget _end() => Icon(Icons.home);
Widget _end2() => Icon(Icons.home);`])
  // Two neighbours may not have the same key, and two blocks further apart may.
  const keyed = (key) => `Widget _row() => Row(${key}children: []);`
  assert.deepEqual(await after('_row()', keyed(`key: const ValueKey('а'), `), [copy('Row')]), ['_row(), _row2()', `${keyed(`key: const ValueKey('а'), `)}\n\n${keyed('').replace('_row', '_row2')}`])
})

test('после копирования части экрана в руках её копия', async () => {
  const code = page(`Card(child: _inner()), Text('б')`, `Widget _inner() => Row(children: [Text('а')]);`).replace('  @override', `  Widget _first() => Text('0');\n\n  @override`)
  for (const tag of ['Row', 'Card']) {
    const lab = await edited(code, [])
    const old = lab.at(PAGE, tag)
    const { select } = await lab.project.stage({ type: 'duplicate', id: old }, 'копия')
    assert.match(lab.code(PAGE), /Widget _inner2\(\) => Row/)
    assert.deepEqual(lab.elements(PAGE).filter((one) => one.tag === tag).map(({ id }) => id), [old, select])
  }
})

test('страница вкладки, у которой своя функция, копируется вместе с ней', async () => {
  const page = (tabs, pages, lines) => `import 'package:flutter/material.dart';

class Trial extends StatelessWidget {
  const Trial({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(length: ${tabs.length}, child: Column(children: [TabBar(tabs: [${tabs.map((one) => `Tab(text: '${one}')`).join(', ')}]), TabBarView(children: [${pages.join(', ')}])]));
  }

${lines.map((line) => `  ${line}`).join('\n\n')}
}
`
  const before = page(['а', 'б'], ['_first()', '_second()'], [`Widget _first() => Text('1');`, `Widget _second() => Text('2');`])
  assert.equal((await edited(before, [copy('Tab')])).code(PAGE), page(['а', 'а', 'б'], ['_first()', '_first2()', '_second()'], [`Widget _first() => Text('1');`, `Widget _first2() => Text('1');`, `Widget _second() => Text('2');`]))
  assert.equal((await edited(before, [remove('Tab', 1)])).code(PAGE), page(['а'], ['_first()'], [`Widget _first() => Text('1');`]))
})
