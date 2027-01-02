// A part of a screen with a function of its own goes to another class or file: the function goes along with it, and so does all that only the old place knows.
import assert from 'node:assert/strict'
import test from 'node:test'
import { copy, edited, PAGE } from './flutter.js'

const OTHER = 'lib/other.dart'
/** A widget: what it shows, and what its class has beside that. */
const widget = (name, body, lines = '') => `class ${name} extends StatelessWidget {
  const ${name}({super.key});

  @override
  Widget build(BuildContext context) {
    return ${body};
  }
${lines && `\n${lines.replace(/^(?=.)/gm, '  ')}\n`}}
`
/** One with a state. */
const live = (name, body, lines = '') => `class ${name} extends StatefulWidget {
  const ${name}({super.key, this.title = ''});

  final String title;

  @override
  State<${name}> createState() => _${name}State();
}

class _${name}State extends State<${name}> {
  @override
  Widget build(BuildContext context) {
    return ${body};
  }
${lines && `\n${lines.replace(/^(?=.)/gm, '  ')}\n`}}
`
const file = (...lines) => `import 'package:flutter/material.dart';\n\n${lines.join('\n')}`
const there = (lab) => ({ after: lab.at(OTHER, 'Text') })
/** Moves the nth widget of a kind to the other file, or puts a copy of it there. */
const carry = (tag, nth = 0, place = there) => (lab) => lab.project.stage({ type: 'move', id: lab.at(PAGE, tag, nth), place: place(lab) })
const paste = (tag, nth = 0, place = there) => (lab) => lab.project.paste(place(lab), [lab.at(PAGE, tag, nth)], 'блок')
/** Both files after some edits. */
async function both(page, other, ...makes) {
  const lab = await edited(page, [], { files: { [OTHER]: other } })
  for (const make of makes) await make(lab)
  return [lab.code(PAGE), lab.code(OTHER)]
}
const EMPTY = file(widget('Other', `Column(children: [Text('там')])`))
const other = (code, lines, rest = '') => file(widget('Other', `Column(children: [Text('там'), ${code}])`, lines) + (rest && `\n${rest}`))

const HEADER = `// The top of the page.
Widget _header(String words) {
  return Row(children: [Text(words), _end()]);
}

Widget _end() => Icon(_icon, size: _size);

static const _size = 24.0;
static const _icon = Icons.home;`

test('в другой файл часть экрана едет со своими функциями, и в первом они не остаются', async () => {
  const page = file(widget('Trial', `Column(children: [_header('а'), Text('б')])`, HEADER))
  const left = file(widget('Trial', `Column(children: [Text('б')])`))
  assert.deepEqual(await both(page, EMPTY, carry('Row')), [left, other(`_header('а')`, HEADER)])
  // What stands around such a part takes it along as well.
  const around = (code) => `Card(child: ${code})`
  assert.deepEqual(await both(page.replace(`_header('а')`, around(`_header('а')`)), EMPTY, carry('Card')), [left, other(around(`_header('а')`), HEADER)])
  // What others need as well stays, and a copy of it goes.
  const end = HEADER.slice(HEADER.indexOf('Widget _end'))
  assert.deepEqual(await both(page.replace(`Text('б')`, '_end()'), EMPTY, carry('Row')), [file(widget('Trial', `Column(children: [_end()])`, end)), other(`_header('а')`, HEADER)])
  // All of it is one edit for the person who takes it back.
  const back = await both(page, EMPTY, carry('Row'), (lab) => lab.project.unstage(lab.project.edits.at(-1).uid))
  assert.deepEqual(back, [page, EMPTY])
})

test('так же едут виджеты и константы, которые знает только свой файл, и то, что делает кнопка', async () => {
  const dot = `class _Dot extends StatefulWidget {
  const _Dot();

  @override
  State<_Dot> createState() => _DotState();
}

class _DotState extends State<_Dot> {
  @override
  Widget build(BuildContext context) => Text(_words);
}

const _words = 'а';
`
  const page = file(widget('Trial', `Column(children: [Card(child: _Dot()), Text('б')])`) + `\n${dot}`)
  assert.deepEqual(await both(page, EMPTY, carry('Card')), [file(widget('Trial', `Column(children: [Text('б')])`)), other('const Card(child: _Dot())', '', dot)])
  const button = `Widget _button() => FilledButton(onPressed: _go, child: Text('а'));\n\nvoid _go() => print('го');`
  assert.deepEqual(await both(file(widget('Trial', `Column(children: [_button(), Text('б')])`, button)), EMPTY, carry('FilledButton')), [file(widget('Trial', `Column(children: [Text('б')])`)), other('_button()', button)])
})

test('вставленная часть экрана получает свои функции, и копий может быть сколько угодно', async () => {
  const lines = `Widget _header() => Row(children: [Text('а'), _end()]);\n\nWidget _end() => Icon(Icons.home);`
  const page = file(widget('Trial', `Column(children: [_header(), Text('б')])`, lines))
  assert.deepEqual(await both(page, EMPTY, paste('Row')), [page, other('_header()', lines)])
  const twice = `Widget _header() => Row(children: [Text('а'), _end()]);

Widget _header2() => Row(children: [Text('а'), _end2()]);

Widget _end() => Icon(Icons.home);

Widget _end2() => Icon(Icons.home);`
  assert.deepEqual(await both(page, EMPTY, paste('Row'), paste('Row')), [page, other('_header2(), _header()', twice)])
  const [near] = await both(page, EMPTY, paste('Row', 0, (lab) => ({ after: lab.at(PAGE, 'Text') })))
  assert.equal(near, file(widget('Trial', `Column(children: [_header(), Text('б'), _header2()])`, twice)))
})

test('часть экрана, которой может и не быть, на новом месте тоже может не быть', async () => {
  const maybe = `Widget? _note(String words) => words.isEmpty ? null : Row(children: [Text(words)]);`
  const page = file(widget('Trial', `Column(children: [Card(child: _note('а')), Text('б')])`, maybe))
  assert.deepEqual(await both(page, EMPTY, paste('Row')), [page, other(`_note('а') ?? const SizedBox.shrink()`, maybe)])
  const [near] = await both(page, EMPTY, paste('Row', 0, (lab) => ({ after: lab.at(PAGE, 'Text', 0) })))
  assert.match(near, /Column\(children: \[Card\(child: _note\('а'\)\), Text\('б'\), _note2\('а'\) \?\? const SizedBox\.shrink\(\)\]\)/)
})

test('в другом классе того же файла часть экрана стоит со своей функцией', async () => {
  const size = 'static const _size = 24.0;'
  const second = (code, lines) => widget('Second', `Column(children: [Text('г')${code}])`, lines)
  const page = file(widget('Trial', `Column(children: [_header(), Text('б')])`, `Widget _header() => Row(children: [Icon(Icons.home, size: _size)]);\n\n${size}`), second('', 'Widget _header() => Card();'))
  const [code] = await both(page, EMPTY, carry('Row', 0, (lab) => ({ after: lab.at(PAGE, 'Text', 1) })))
  // The name is taken there, and what a class has once for all is asked from the class.
  assert.equal(code, file(widget('Trial', `Column(children: [Text('б')])`, size), second(', _header2()', 'Widget _header() => Card();\n\nWidget _header2() => Row(children: [Icon(Icons.home, size: Trial._size)]);')))
})

test('где своего виджета ещё нет, функции встают рядом с классом', async () => {
  const lines = `Widget _header() => Row(children: [Text('а'), _end()]);\n\nWidget _end() => Icon(Icons.home);`
  const page = file(widget('Trial', `Column(children: [_header(), Text('б')])`, lines))
  const left = file(widget('Trial', `Column(children: [Text('б')])`))
  const looks = (more = '', outside = '') => file(`class Looks {\n  static Widget card() => Column(children: [Text('там')${more}]);\n\n  static Widget _end() => Text('конец');\n\n  Widget own() => _end();\n}\n${outside}`)
  const taken = '\nWidget _header() => Row(children: [Text(\'а\'), _end2()]);\n\nWidget _end2() => Icon(Icons.home);\n'
  assert.deepEqual(await both(page, looks(), carry('Row')), [left, looks(', _header()', taken)])
  // A list that a widget has from its beginning is made before the widget is there.
  const listed = (more = '', outside = '') => file(widget('Other', 'Column(children: _all)', `final _all = <Widget>[Text('там')${more}];`).replace('const Other', 'Other') + outside)
  assert.deepEqual(await both(page, listed(), carry('Row')), [left, listed(', _header()', `\n${lines}\n`)])
})

test('новое имя функции не совпадает с тем, что приезжает вместе с ней', async () => {
  const body = (name, rest) => `Widget ${name}() => Row(children: [${rest}]);`
  const tail = `Widget _body2() => Text('два');\n\nWidget _body3() => Text('три');`
  const page = file(widget('Trial', `Column(children: [_body(), Text('б')])`, `${body('_body', '_body2(), _body3()')}\n\n${tail}`))
  const own = `Widget _body() => Card();`
  const there = file(widget('Other', `Column(children: [_body(), Text('там')])`, own))
  assert.equal((await both(page, there, carry('Row')))[1], file(widget('Other', `Column(children: [_body(), Text('там'), _body4()])`, `${own}\n\n${body('_body4', '_body2(), _body3()')}\n\n${tail}`)))
})

test('функция, которой нужна тема, получает её и на новом месте', async () => {
  const bare = `Widget _header() => Row(children: [Text('а', style: Theme.of(context).textTheme.titleLarge)]);`
  const told = bare.replace('()', '(BuildContext context)')
  assert.deepEqual(await both(file(live('Trial', `Column(children: [_header(), Text('б')])`, bare)), EMPTY, carry('Row')), [file(live('Trial', `Column(children: [Text('б')])`)), other('_header(context)', told)])
  assert.deepEqual(await both(file(widget('Trial', `Column(children: [_header(context), Text('б')])`, told)), file(live('Other', `Column(children: [Text('там')])`)), carry('Row')), [file(widget('Trial', `Column(children: [Text('б')])`)), file(live('Other', `Column(children: [Text('там'), _header(context)])`, told))])
})

test('контекст на новом месте тот, что там есть, как бы его ни звали на прежнем', async () => {
  const text = (style) => `Text('а', style: ${style}.textTheme.titleLarge)`
  const page = (made) => file(widget('Trial', `Column(children: [Builder(builder: ${made}), Text('б')])`))
  const now = other(text('Theme.of(context)'))
  assert.equal((await both(page(`(ctx) => Row(children: [${text('Theme.of(ctx)')}])`), EMPTY, paste('Text')))[1], now)
  // So it is with a name that the old place has for the whole theme.
  assert.equal((await both(page(`(ctx) { final theme = Theme.of(ctx); return Row(children: [${text('theme')}]); }`), EMPTY, paste('Text')))[1], now)
  const theirs = file(widget('Other', `Builder(builder: (inner) => Column(children: [Text('там')]))`))
  assert.equal((await both(page(`(ctx) => Row(children: [${text('Theme.of(ctx)')}])`), theirs, paste('Text')))[1], theirs.replace(`Text('там')`, `Text('там'), ${text('Theme.of(inner)')}`))
})

test('копия, вся постоянная, говорит об этом один раз', async () => {
  const row = (fixed) => `Row(children: [Icon(Icons.home), ${fixed}Text('а'), Padding(padding: ${fixed}EdgeInsets.all(8), child: ${fixed}Text('б'))])`
  assert.equal((await both(file(widget('Trial', `Column(children: [${row('const ')}])`)), EMPTY, paste('Row')))[1], other(`const ${row('')}`))
})

test('доля места в ряду не едет туда, где ряда нет', async () => {
  const page = file(widget('Trial', `Row(children: [_left(), Text('б')])`, `Widget _left() => const Expanded(child: Icon(Icons.home));`))
  const [left, right] = await both(page, file(widget('Other', `Stack(children: [Text('там')])`)), carry('Icon'))
  assert.equal(left, file(widget('Trial', `Row(children: [Text('б')])`)))
  assert.equal(right, file(widget('Other', `Stack(children: [Text('там'), _left()])`, 'Widget _left() => const Icon(Icons.home);')))
  // The function may have said that it gives nothing but that.
  const named = page.replace('Widget _left() => const Expanded', 'Expanded _left() => Expanded')
  assert.equal((await both(named, file(widget('Other', `Stack(children: [Text('там')])`)), carry('Icon')))[1], right.replace('const Icon(', 'Icon('))
})

test('библиотеки, в которых одно имя значит разное, в новом файле не спорят', async () => {
  const page = (children) => `import 'package:flutter/material.dart';\nimport 'sizes.dart';\n\n${widget('Trial', `Column(children: [${children}Text(kWords)])`)}\nconst kWords = 'а';\n`
  const lab = await edited(page(`Card(child: Text(kWords, style: TextStyle(fontSize: Sizes.big))), `), [], { files: { [OTHER]: EMPTY, 'lib/sizes.dart': `const kWords = 'б';\n\nclass Sizes {\n  static const big = 30.0;\n}\n` } })
  await carry('Card')(lab)
  assert.ok(lab.code(OTHER).startsWith(`import 'package:flutter/material.dart';\n\nimport 'sizes.dart' show Sizes;\nimport 'trial.dart';\n\nclass Other`), lab.code(OTHER))
})

test('имя, которое две библиотеки нового файла дают разному, пишется с именем библиотеки', async () => {
  const sizes = (name, size) => `const ${name} = 1;\nconst size = ${size};\n`
  const brought = (...lines) => EMPTY.replace("material.dart';\n", ["material.dart';", '', ...lines, ''].join('\n'))
  const [one, two] = [`import 'one.dart';`, `import 'two.dart';`]
  const page = file(widget('Trial', `Column(children: [Icon(Icons.home, size: size), Text('б')])`)).replace("material.dart';\n", `material.dart';\n\n${one}\n`)
  const lab = await edited(page, [], { files: { [OTHER]: brought(one, two), 'lib/one.dart': sizes('kOne', '20.0'), 'lib/two.dart': sizes('kTwo', '30.0') } })
  await carry('Icon')(lab)
  assert.equal(lab.code(OTHER), brought(one, `import 'one.dart' as one;`, two).replace(`Text('там')`, `Text('там'), const Icon(Icons.home, size: one.size)`))
})

test('имя, которое есть и у самого Dart, значит то, что у Flutter', async () => {
  const page = (...blocks) => `import 'dart:ui';\n\n${file(widget('Trial', `Column(children: [${blocks.join(', ')}])`))}`
  const [card, blur] = [`Card(child: Text('а', style: TextStyle(fontSize: 20)))`, `Text('\${ImageFilter.blur()}')`]
  assert.deepEqual(await both(page(card, blur), EMPTY, carry('Card')), [page(blur), other(`const ${card}`)])
})

test('значение, которое на новом месте стоит вместо имени, приносит и то, чего просит само', async () => {
  const words = `import 'package:flutter/material.dart';\n\nextension Words on BuildContext {\n  String get hello => 'Привет';\n}\n`
  const page = file(widget('Trial', "Column(children: [Card(child: Text(hello)), Text('б')])")).replace("material.dart';\n", "material.dart';\nimport 'words.dart';\n").replace('    return', '    final hello = context.hello;\n    return')
  const lab = await edited(page, [], { files: { [OTHER]: EMPTY, 'lib/words.dart': words } })
  await carry('Card')(lab)
  assert.equal(lab.code(OTHER), other('Card(child: Text(context.hello))').replace("material.dart';\n", "material.dart';\n\nimport 'words.dart';\n"))
})

test('расширение едет с блоком, только если стоит на том, что в блоке есть', async () => {
  const kit = `import 'package:flutter/material.dart';\n\nclass User {\n  const User();\n}\n\nextension UserCopy on User {\n  User copyWith() => this;\n}\n\nextension Loud on TextStyle {\n  TextStyle get loud => this;\n}\n`
  const text = `import 'package:flutter/material.dart';\n\nclass AppText {\n  static const TextStyle title = TextStyle(fontSize: 20);\n}\n`
  const moved = async (style) => {
    const page = file(widget('Trial', `Column(children: [Card(child: Text('а', style: ${style})), Text('б')])`)).replace("material.dart';\n", "material.dart';\nimport 'kit.dart';\nimport 'text.dart';\n")
    const lab = await edited(page, [], { files: { [OTHER]: EMPTY, 'lib/kit.dart': kit, 'lib/text.dart': text } })
    await carry('Card')(lab)
    return [...lab.code(OTHER).matchAll(/^import '(\w+)\.dart';$/gm)].map(([, name]) => name)
  }
  // Each of these styles is changed by a function of its own class, and a user has one by that name too.
  assert.deepEqual(await moved('Theme.of(context).textTheme.bodyLarge!.copyWith(fontSize: 21)'), [])
  assert.deepEqual(await moved('AppText.title.copyWith(fontSize: 21)'), ['text'])
  assert.deepEqual(await moved('AppText.title.loud'), ['kit', 'text'])
  assert.deepEqual(await moved('const TextStyle().loud'), ['kit'])
})

test('из файла, который сам часть другого, блок уходит со всем, что тот файл подключает', async () => {
  const kit = `import 'package:flutter/material.dart';\n\nextension Loud on Text {\n  Text get loud => this;\n}\n`
  const words = `const title = 'а';\n\nclass Words {\n  static const end = 'я';\n}\n`
  const moved = async (block, to = EMPTY) => {
    const files = { 'lib/kit.dart': kit, 'lib/words.dart': words, 'lib/pages.dart': `import 'package:flutter/material.dart';\n\nimport 'kit.dart';\nimport 'words.dart' as words;\nimport 'words.dart' show Words;\n\npart 'trial.dart';\n\nextension Calm on Text {\n  Text get calm => this;\n}\n`, [OTHER]: to }
    const lab = await edited(`part of 'pages.dart';\n\n${widget('Trial', `Column(children: [Card(child: ${block}), Text('б')])`)}`, [], { files })
    await carry('Card')(lab)
    return lab.code(OTHER).match(/^import .*$/gm).slice(1)
  }
  assert.deepEqual(await moved(`Text('а').loud`), [`import 'kit.dart';`])
  assert.deepEqual(await moved(`Text(words.title)`), [`import 'words.dart' as words;`])
  assert.deepEqual(await moved(`Text(Words.end).calm`), [`import 'pages.dart';`, `import 'words.dart';`])
  // Another part of the same library has all of it already.
  const files = { 'lib/kit.dart': kit, 'lib/words.dart': words, 'lib/pages.dart': `import 'package:flutter/material.dart';\n\nimport 'kit.dart';\nimport 'words.dart' as words;\n\npart 'trial.dart';\npart 'other.dart';\n`, [OTHER]: EMPTY.replace(/^import .*$/m, `part of 'pages.dart';`) }
  const lab = await edited(`part of 'pages.dart';\n\n${widget('Trial', `Column(children: [Card(child: Text(words.title).loud), Text('б')])`)}`, [], { files })
  await carry('Card')(lab)
  assert.match(lab.code(OTHER), /^part of 'pages\.dart';\n\nclass Other [^]*Card\(child: Text\(words\.title\)\.loud\)/)
  assert.equal(lab.code('lib/pages.dart'), files['lib/pages.dart'])
})

test('где может стоять только один вид виджета, встаёт лишь та функция другого файла, что даёт его', async () => {
  const steps = `import 'package:flutter/material.dart';\n\n${widget('Mark', `Text('м')`)}\nclass Steps extends StatelessWidget {\n  const Steps({super.key, required this.list});\n  final List<Mark> list;\n\n  @override\n  Widget build(BuildContext context) => Column(children: list);\n}\n`
  const other = file(widget('Other', `Steps(list: [Mark()])`)).replace("material.dart';\n", "material.dart';\nimport 'steps.dart';\n")
  const moved = async (act, type, made) => {
    const page = file(widget('Trial', `Column(children: [row(), Text('б')])`), `${type} row() => ${made};\n`).replace("material.dart';\n", "material.dart';\nimport 'steps.dart';\n")
    const lab = await edited(page, [], { files: { [OTHER]: other, 'lib/steps.dart': steps } })
    await act(made.match(/^\w+/)[0], 0, (lab) => ({ after: lab.at(OTHER, 'Mark') }))(lab)
    return lab.code(OTHER).match(/list: .*(?=\))/)[0]
  }
  for (const act of [carry, paste]) {
    await assert.rejects(moved(act, 'Widget', `Row(children: [Text('а')])`), { message: 'Здесь в коде может стоять только Mark.' })
    assert.equal(await moved(act, 'Mark', `Mark()`), 'list: [Mark(), row()]')
    // So is a widget that only its own file knows.
    const row = async (parent) => {
      const page = file(widget('Trial', `Column(children: [_Row(), Text('б')])`), parent).replace("material.dart';\n", "material.dart';\nimport 'steps.dart';\n")
      const lab = await edited(page, [], { files: { [OTHER]: other, 'lib/steps.dart': steps } })
      await act('_Row', 0, (lab) => ({ after: lab.at(OTHER, 'Mark') }))(lab)
      return lab.code(OTHER).match(/list: .*(?=\))/)[0]
    }
    await assert.rejects(row(widget('_Row', `Text('а')`)), { message: 'Здесь в коде может стоять только Mark.' })
    assert.equal(await row('class _Row extends Mark {\n  const _Row();\n}\n'), 'list: [Mark(), const _Row()]')
  }
})

test('блок, которому нужно расширение без имени или только своего файла, остаётся в нём', async () => {
  const message = 'Часть этого блока есть только на прежнем месте, поэтому сам он не переносится.'
  const page = (name, block) => file(widget('Trial', `Column(children: [Card(child: ${block}), Text('б')])`), `extension ${name}on Text {\n  Text get loud => this;\n}\n`)
  for (const name of ['', '_Loud ']) {
    await assert.rejects(both(page(name, `Text('а').loud`), EMPTY, carry('Card')), { message })
    assert.match((await both(page(name, `Text('а')`), EMPTY, carry('Card')))[1], /Card\(child: Text\('а'\)\)/)
  }
})

test('блок, который показывают из двух мест, в другой файл не уходит, и об этом говорится прямо', async () => {
  const page = file(widget('Trial', 'Column(children: [_row(), _row()])', "Widget _row() => Row(children: [Text('а')]);"))
  await assert.rejects(both(page, EMPTY, carry('Row')), { message: 'Это основа страницы или компонента, отдельно её не взять.' })
})

test('то, что живёт только в своём виджете, в другой не едет', async () => {
  const shown = (words, lines = '') => file(live('Trial', `Column(children: [_header(), Text('б')])`, `Widget _header() => Row(children: [Text(${words})]);${lines}`))
  const message = 'Этот блок показывает данные, которых здесь нет.'
  await assert.rejects(both(shown('widget.title'), file(live('Other', `Column(children: [Text('там')])`)), carry('Row')), { message })
  await assert.rejects(both(shown(`'$_count'`, '\n\nint _count = 0;'), EMPTY, carry('Row')), { message })
  await assert.rejects(both(shown(`'$_count'`, '\n\nint _count = 0;'), EMPTY, paste('Row')), { message })
  // The same name may be that of another thing there, and the same thing is not written twice.
  const sized = (size, more = '') => `static const _size = ${size};${more}`
  const row = '\n\nWidget _header() => Row(children: [Icon(Icons.home, size: _size)]);'
  const page = file(widget('Trial', `Column(children: [_header(), Text('б')])`, sized('20.0', row)))
  const big = (size) => file(widget('Other', `Column(children: [Text('там'), Icon(Icons.home, size: _size)])`, sized(size)))
  assert.equal((await both(page, big('20.0'), carry('Row')))[1], file(widget('Other', `Column(children: [Text('там'), _header(), Icon(Icons.home, size: _size)])`, sized('20.0', row))))
  // One of two that go by the same name gets another.
  const second = `\n\nstatic const _size2 = 20.0;${row.replace('_size', '_size2')}`
  assert.equal((await both(page, big('30.0'), carry('Row')))[1], file(widget('Other', `Column(children: [Text('там'), _header(), Icon(Icons.home, size: _size)])`, sized('30.0', second))))
})

test('у виджета с другого места другое имя, если такое здесь уже занято', async () => {
  const dot = (name = '_Dot', state = '_DotState', word = '_words') => `class ${name} extends StatefulWidget {
  const ${name}({this.size = 8});

  const ${name}.small() : this(size: 4);

  final double size;

  @override
  State<${name}> createState() => ${state}();
}

class ${state} extends State<${name}> {
  @override
  Widget build(BuildContext context) => Text(${word});
}
`
  const page = file(widget('Trial', `Column(children: [Card(child: _Dot.small()), Text('б')])`) + `\n${dot()}\nconst _words = 'а';\n`)
  const right = (words, code = '', more = '', last = '') => file(widget('Other', `Column(children: [Text('там'), ${code}_Dot()])`) + `\n${dot()}${more}\nconst _words = '${words}';\n${last}`)
  assert.equal((await both(page, right('а'), paste('Card')))[1], right('а', 'const Card(child: _Dot.small()), '))
  // What is the same word for word is the same only with all that it asks for.
  assert.equal((await both(page, right('я'), paste('Card')))[1], right('я', 'const Card(child: _Dot2.small()), ', `\n${dot('_Dot2', '_DotState2', '_words2')}`, `\nconst _words2 = 'а';\n`))
})

test('то, что в своём виджете знало контекст и без скобок, в другом становится функцией', async () => {
  const page = file(live('Trial', `Column(children: [Row(children: [_title, Text('б')]), Text('в')])`, `Widget get _title => Text('Ширина \$_half, \${_half.round()}');\n\n  double get _half => MediaQuery.sizeOf(context).width / 2;`))
  const lines = `Widget _title(BuildContext context) => Text('Ширина \${_half(context)}, \${_half(context).round()}');\n\ndouble _half(BuildContext context) => MediaQuery.sizeOf(context).width / 2;`
  assert.equal((await both(page, EMPTY, paste('Row')))[1], other(`Row(children: [_title(context), Text('б')])`, lines))
})

test('то, что класс держит при себе, в другом файле не спросить, хотя такое же имя едет с блоком', async () => {
  const page = (size) => file(widget('Trial', `Column(children: [_dot(), Text('б')])`, `static const _size = 8.0;\n\nWidget _dot() => Card(child: _Dot(size: _size));`), `class _Dot extends StatelessWidget {\n  const _Dot({required this.size});\n\n  final double size;\n\n  @override\n  Widget build(BuildContext context) => Icon(Icons.home, size: ${size});\n}\n`)
  await assert.rejects(both(page('Trial._size'), EMPTY, paste('Card')), { message: 'Этот блок показывает данные, которых здесь нет.' })
  assert.match((await both(page('size'), EMPTY, paste('Card')))[1], /\[Text\('там'\), _dot\(\)\][^]*static const _size = 8\.0;[^]*class _Dot /)
})

test('имя, занятое в другой части той же библиотеки, занято и здесь', async () => {
  const dot = (name) => `class ${name} extends StatelessWidget {\n  const ${name}();\n\n  @override\n  Widget build(BuildContext context) => Text('а');\n}\n`
  const part = (children) => `part of 'pages.dart';\n\n${widget('Other', `Column(children: [${children}])`)}`
  const files = { 'lib/pages.dart': `import 'package:flutter/material.dart';\n\npart 'other.dart';\npart 'last.dart';\n`, [OTHER]: part(`Text('там')`), 'lib/last.dart': part(`Text('там')`).replaceAll('Other', 'Last') }
  const lab = await edited(file(widget('Trial', `Column(children: [_Dot(), Text('б')])`), dot('_Dot')), [], { files })
  for (const where of [OTHER, 'lib/last.dart']) await paste('_Dot', 0, (lab) => ({ after: lab.at(where, 'Text') }))(lab)
  assert.equal(lab.code(OTHER), `${part(`Text('там'), const _Dot()`)}\n${dot('_Dot')}`)
  assert.equal(lab.code('lib/last.dart'), `${part(`Text('там'), const _Dot2()`).replaceAll('Other', 'Last')}\n${dot('_Dot2')}`)
})

test('файлы одной библиотеки знают, что она держит при себе', async () => {
  const dot = (body) => `class _Dot extends StatelessWidget {\n  const _Dot();\n\n  @override\n  Widget build(BuildContext context) => ${body};\n}\n`
  const header = 'Widget _header() => Row(children: [_Dot()]);'
  const page = (children, lines) => `import 'package:flutter/material.dart';\n\npart 'other.dart';\n\n${widget('Trial', `Column(children: [${children}])`, lines)}\n${dot(`Text('а')`)}`
  const part = (children, lines) => `part of 'trial.dart';\n\n${widget('Other', `Column(children: [${children}])`, lines)}`
  assert.deepEqual(await both(page(`_header(), Text('б')`, header), part(`Text('там')`), carry('Row')), [page(`Text('б')`), part(`Text('там'), _header()`, header)])
})

test('то, что изменили в части экрана до переноса, едет с ней, и в руках остаётся она', async () => {
  const page = file(widget('Trial', `Column(children: [_header(), Text('б')])`, `Widget _header() => Row(children: [Text('а')]);`))
  const lab = await edited(page, [], { files: { [OTHER]: EMPTY } })
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Text', 1), changes: { '/fontSize': 'text-21' } })
  const { select } = await carry('Row')(lab)
  assert.equal(lab.elements(OTHER).find(({ id }) => id === select)?.tag, 'Row')
  await lab.project.stage({ type: 'class', target: select, changes: { '/gap': 'gap-12' } })
  assert.equal(lab.code(OTHER), other('_header()', `Widget _header() => Row(spacing: 12, children: [Text('а', style: const TextStyle(fontSize: 21))]);`))
})

test('блок из чужого места остаётся таким, каким его написали, и копия не меняется', async () => {
  const before = '    final words = DateTime.now().toString();\n'
  const row = 'Row(children: [Text(words), Icon(Icons.home)])'
  const lab = await edited(`Column(children: [${row}, Text('б')])`, [copy('Row')], { before })
  assert.ok(lab.code(PAGE).includes(`Column(children: [${row}, ${row}, Text('б')])`))
  const header = `Widget _header(String words) => ${row};`
  assert.equal((await both(file(widget('Trial', `Column(children: [_header('а'), Text('б')])`, header)), EMPTY, carry('Row')))[1], other(`_header('а')`, header))
})

test('на место, где годится не всякий виджет, встаёт только то, что отдаёт функция', async () => {
  const deck = `import 'package:flutter/material.dart';

class Tile extends StatelessWidget {
  const Tile(this.words, {super.key});

  final String words;

  @override
  Widget build(BuildContext context) => Text(words);
}

class Deck extends StatelessWidget {
  const Deck({super.key, required this.tiles});

  final List<Tile> tiles;

  @override
  Widget build(BuildContext context) => Column(children: tiles);
}
`
  const imports = `import 'package:flutter/material.dart';\nimport 'deck.dart';\n\n`
  const page = (tiles, children, lines) => imports + widget('Trial', `Column(children: [${children}Deck(tiles: [${tiles}])])`, lines)
  const near = (tag) => async (lab) => lab.project.stage({ type: 'move', id: lab.at(PAGE, tag, tag === 'Tile' ? 1 : 0), place: { after: lab.at(PAGE, 'Tile') } })
  const shown = async (...args) => (await edited(page(...args), [], { files: { 'lib/deck.dart': deck } }))
  const first = await shown(`Tile('а')`, '_a(), ', `Tile _a() => Tile('б');`)
  await near('Tile')(first)
  assert.equal(first.code(PAGE), page(`Tile('а'), _a()`, '', `Tile _a() => Tile('б');`))
  const message = 'Здесь в коде может стоять только Tile.'
  await assert.rejects(near('Row')(await shown(`Tile('а')`, '_a(), ', `Widget _a() => Row(children: [Text('б')]);`)), { message })
  const far = await edited(file(widget('Trial', `Column(children: [_a(), Text('б')])`, `Widget _a() => Row(children: [Text('а')]);`)), [], { files: { 'lib/deck.dart': deck, [OTHER]: page(`Tile('а')`, '') } })
  await assert.rejects(carry('Row', 0, (lab) => ({ after: lab.at(OTHER, 'Tile') }))(far), { message })
})

test('блок не кладётся сам в себя и тогда, когда между ними другие функции и виджеты', async () => {
  const put = async (code, tag, nth, place, files) => {
    const lab = await edited(code, [], { files })
    await lab.project.stage({ type: 'move', id: lab.at(PAGE, tag, nth), place: place((tag, nth) => lab.at(PAGE, tag, nth)) })
    return lab.code(PAGE)
  }
  const message = 'Блок нельзя положить внутрь него самого.'
  const parts = (b) => `Widget _a() => Row(children: [${b}]);\n\nWidget _b() => Stack(children: [Text('в')]);`
  const page = (lines) => file(widget('Trial', `Column(children: [Card(child: _a()), _b(), Text('б')])`, lines))
  assert.ok((await put(page(parts(`Text('а')`)), 'Card', 0, (at) => ({ after: at('Text', 2) }))).includes(`Stack(children: [Text('в'), Card(child: _a())])`))
  await assert.rejects(put(page(parts(`Text('а')`)), 'Card', 0, (at) => ({ after: at('Text', 1) })), { message })
  await assert.rejects(put(file(widget('Trial', `Column(children: [Card(child: _a()), Text('б')])`, parts('_b()'))), 'Card', 0, (at) => ({ after: at('Text', 1) })), { message })
  // Widgets of the project, be it that one of them has a state or keeps a list of pages.
  const shelf = (body, lines) => file(widget('Trial', `Column(children: [Shelf(), Text('б')])`), widget('Shelf', body, lines), live('Book', `Stack(children: [Text('г')])`))
  for (const [code, nth] of [[shelf(`Row(children: [Text('в')])`), 1], [shelf(`Row(children: [Text('в'), Book()])`), 2], [shelf(`Row(children: [Text('в'), _all.first])`, 'static final _all = [Book()];'), 2]]) {
    await assert.rejects(put(code, 'Shelf', 0, (at) => ({ after: at('Text', nth) })), { message: 'Shelf нельзя положить внутрь него самого.' })
  }
  // A button may open the same page again, and what shows itself on purpose goes on doing so.
  const open = `Row(children: [FilledButton(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => Trial())), child: Text('в')), Text('д')])`
  assert.ok((await put(shelf(open), 'Text', 0, (at) => ({ after: at('Text', 2) }))).includes(`Text('д'), Text('б')])`))
  const tree = (children) => file(widget('Trial', '_node(3)', `Widget _node(int n) => Column(children: [${children}]);`))
  assert.equal(await put(tree(`Text('$n'), if (n > 0) Card(child: _node(n - 1)), Text('б')`), 'Card', 0, (at) => ({ after: at('Text', 1) })), tree(`Text('$n'), Text('б'), if (n > 0) Card(child: _node(n - 1))`))
})

test('страница не вставляется в карточку, которую она сама показывает', async () => {
  const page = `import 'package:flutter/material.dart';\nimport 'other.dart';\n\n${widget('Trial', `Column(children: [Other(), Text('б')])`)}`
  const lab = await edited(page, [], { files: { [OTHER]: EMPTY } })
  await lab.project.model()
  const put = (component) => lab.project.stage({ type: 'insert', place: { after: lab.at(OTHER, 'Text') }, componentKey: `${PAGE}#${component}` })
  await assert.rejects(put('Trial'), { message: 'Trial нельзя положить внутрь него самого.' })
})
