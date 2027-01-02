// A part of a page in a function of its own, `Widget _title() => …`, knows nothing of the theme and of the screen until it is told the context.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dress, edited, move, PAGE } from './flutter.js'

const HEAD = "import 'package:flutter/material.dart';\n"
const widget = (body, more, { name = 'Trial', parent = 'StatelessWidget', context = 'context' } = {}) => `
class ${name} extends ${parent} {
  const ${name}({super.key});

  @override
  Widget build(BuildContext ${context}) => ${body};

  ${more}
}
`
const page = (body, more, about) => HEAD + widget(body, more, about)
const BOX = "Container(child: Text('а'))"
const PAINTED = "Container(color: Theme.of(context).colorScheme.primary, child: Text('а'))"
const paint = dress('Container', { '/bg': 'bg-primary' })
const put = async (code, makes = paint, more) => (await edited(code, makes, more)).code(PAGE)
const unknown = { message: 'Здесь код не знает темы приложения. Выберите цвет или стиль, который не из неё.' }

test('функция, которой не хватает контекста, получает его от всех, кто её зовёт', async () => {
  const cases = [
    ['Center(child: _top())', `Widget _top() => ${BOX};`, 'Center(child: _top(context))', `Widget _top(BuildContext context) => ${PAINTED};`],
    ["Center(child: _top('а', n: 1))", `Widget _top(String name, {int? n}) => ${BOX};`, "Center(child: _top(context, 'а', n: 1))", `Widget _top(BuildContext context, String name, {int? n}) => ${PAINTED};`],
    ['Center(child: _top(n: 1))', `Widget _top({int? n}) => ${BOX};`, 'Center(child: _top(context, n: 1))', `Widget _top(BuildContext context, {int? n}) => ${PAINTED};`],
    ['Center(child: _top())', `Widget _top([int? n]) => ${BOX};`, 'Center(child: _top(context))', `Widget _top(BuildContext context, [int? n]) => ${PAINTED};`],
    // The one in between is told it, too.
    ['Center(child: _all())', `Widget _all() => Column(children: [_top(), this._top()]);\n\n  Widget _top() => ${BOX};`, 'Center(child: _all(context))', `Widget _all(BuildContext context) => Column(children: [_top(context), this._top(context)]);\n\n  Widget _top(BuildContext context) => ${PAINTED};`],
    // One that calls itself has it by then.
    ['Center(child: _top(2))', `Widget _top(int n) => n > 0 ? _top(n - 1) : ${BOX};`, 'Center(child: _top(context, 2))', `Widget _top(BuildContext context, int n) => n > 0 ? _top(context, n - 1) : ${PAINTED};`],
    ['ListView.builder(itemBuilder: (_, index) => _top())', `Widget _top() => ${BOX};`, 'ListView.builder(itemBuilder: (_, index) => _top(context))', `Widget _top(BuildContext context) => ${PAINTED};`],
    ['Center(child: Trial.top())', `static Widget top() => ${BOX};`, 'Center(child: Trial.top(context))', `static Widget top(BuildContext context) => ${PAINTED};`],
  ]
  for (const [body, more, told, now] of cases) assert.equal(await put(page(body, more)), page(told, now), body)
  // The one who calls it may have another name for that.
  assert.equal(await put(page('Center(child: _top())', `Widget _top() => ${BOX};`, { context: 'ctx' })), page('Center(child: _top(ctx))', `Widget _top(BuildContext context) => ${PAINTED};`, { context: 'ctx' }))
  assert.equal(await put(`${HEAD}\nWidget line() => ${BOX};\n${widget('Center(child: line())', '')}`), `${HEAD}\nWidget line(BuildContext context) => ${PAINTED};\n${widget('Center(child: line(context))', '')}`)
  // Another class has a function of its own by that name.
  const other = widget('Center(child: _top())', "Widget _top() => Text('б');", { name: 'Other' })
  assert.equal(await put(page('Center(child: _top())', `Widget _top() => ${BOX};`) + other), page('Center(child: _top(context))', `Widget _top(BuildContext context) => ${PAINTED};`) + other)
  // What was made once for the whole app is so no longer.
  assert.equal(await put(page('Center(child: _top())', 'Widget _top() => const Center(child: Icon(Icons.star));'), dress('Icon', { '/color': 'text-primary' })), page('Center(child: _top(context))', 'Widget _top(BuildContext context) => Center(child: Icon(Icons.star, color: Theme.of(context).colorScheme.primary));'))
})

test('контекст узнаётся и там, где о нём говорит только тот, кто функцию зовёт', async () => {
  const primary = (context) => PAINTED.replace('of(context)', `of(${context})`)
  // Below another theme the nearest context is the one that knows it.
  const themed = (made) => page(`Theme(data: dark, child: Builder(builder: ${made}))`, '')
  assert.equal(await put(themed(`(ctx) => ${BOX}`)), themed(`(ctx) => ${primary('ctx')}`))
  assert.equal(await put(themed(`(ctx) { return ${BOX}; }`)), themed(`(ctx) { return ${primary('ctx')}; }`))
  // One that nobody names is no help, and a number is no context.
  assert.equal(await put(themed(`(_) => ${BOX}`)), themed(`(_) => ${primary('context')}`))
  const rows = (made) => page(`ListView.builder(itemBuilder: ${made})`, '')
  assert.equal(await put(rows(`(ctx, i) => ${BOX}`)), rows(`(ctx, i) => ${primary('ctx')}`))
  const list = (made) => page(`Column(children: [1, 2].map(${made}).toList())`, '')
  assert.equal(await put(list(`(n) => ${BOX}`)), list(`(n) => ${primary('context')}`))
  // A function that is called in there is told the same.
  assert.equal(await put(page('Builder(builder: (ctx) => _top())', `static Widget _top() => ${BOX};`)), page('Builder(builder: (ctx) => _top(ctx))', `static Widget _top(BuildContext context) => ${PAINTED};`))
})

test('то, что пишут без скобок, становится функцией, когда ему нужен контекст', async () => {
  const cases = [
    ['Center(child: _top)', `Widget get _top => ${BOX};`, 'Center(child: _top(context))', `Widget _top(BuildContext context) => ${PAINTED};`],
    ['Column(children: [_top, this._top])', `Widget get _top {\n    return ${BOX};\n  }`, 'Column(children: [_top(context), this._top(context)])', `Widget _top(BuildContext context) {\n    return ${PAINTED};\n  }`],
    ['Center(child: Trial.top)', `static Widget get top => ${BOX};`, 'Center(child: Trial.top(context))', `static Widget top(BuildContext context) => ${PAINTED};`],
    ['Center(child: _all)', `Widget get _all => _top(2);\n\n  Widget _top(int n) => ${BOX};`, 'Center(child: _all(context))', `Widget _all(BuildContext context) => _top(context, 2);\n\n  Widget _top(BuildContext context, int n) => ${PAINTED};`],
  ]
  for (const [body, more, told, now] of cases) assert.equal(await put(page(body, more)), page(told, now), body)
  assert.equal(await put(`${HEAD}\nWidget get line => ${BOX};\n${widget('Center(child: line)', '')}`), `${HEAD}\nWidget line(BuildContext context) => ${PAINTED};\n${widget('Center(child: line(context))', '')}`)
  // A state has a context of its own, and nobody gives a function a new value.
  const state = (top) => page('Center(child: _top)', `Widget get _top => ${top};`, { parent: 'State<Object>' })
  assert.equal(await put(state(BOX)), state(PAINTED))
  await assert.rejects(put(page('Center(child: _top)', `Widget get _top => ${BOX};\n\n  set _top(Widget value) {}`)), unknown)
})

test('на нескольких строках контекст встаёт на свою', async () => {
  const tall = (call, told, body) => page(`Center(\n    child: _top(${call}\n    ),\n  )`, `Widget _top(${told}) => ${body};`)
  assert.equal(await put(tall("\n      'а',\n      n: 1,", '\n    // How it is called.\n    String name, {\n    int? n,\n  }', BOX)), tall("\n      context,\n      'а',\n      n: 1,", '\n    BuildContext context,\n    // How it is called.\n    String name, {\n    int? n,\n  }', PAINTED))
  assert.equal(await put(tall('\n      n: 1,', '{\n    int? n,\n  }', BOX)), tall('\n      context,\n      n: 1,', '\n    BuildContext context, {\n    int? n,\n  }', PAINTED))
})

test('чего нельзя передать всем, того правка не просит', async () => {
  const top = `Widget _top() => ${BOX};`
  const state = (more) => `${HEAD}\nclass Trial extends StatefulWidget {\n  const Trial({super.key});\n\n  @override\n  State<Trial> createState() => _TrialState();\n}\n\nclass _TrialState extends State<Trial> {\n  Widget? kept;\n\n  ${more}\n\n  static ${top}\n\n  @override\n  Widget build(BuildContext context) => Center(child: kept);\n}\n`
  for (const [name, code] of Object.entries({
    // Handed on as it is, it is called by somebody else.
    torn: page('Column(children: names.map(_top).toList())', `Widget _top(String name) => ${BOX};`),
    // A state that is only being made may not ask for the theme yet.
    early: state('@override\n  void initState() {\n    super.initState();\n    kept = _top();\n  }'),
    nobody: page('Center()', top),
    // Something else goes by that name there.
    taken: `${HEAD}\nfinal context = 1;\n${widget('Center(child: _top())', top)}`,
    replaced: page('Center(child: _top())', top) + widget('Center()', "@override\n  Widget _top() => Text('б');", { name: 'Other', parent: 'Trial' }),
  })) await assert.rejects(put(code), unknown, name)
  // Others can ask for one with an open name.
  const open = page('Center(child: Trial.top())', `static Widget top() => ${BOX};`)
  const other = `${HEAD}import 'trial.dart';\n${widget('Center(child: Trial.top())', '', { name: 'Other' })}`
  await assert.rejects(put(open, paint, { files: { 'lib/other.dart': other } }), unknown)
  assert.match(await put(open, paint, { files: { 'lib/other.dart': other.replace('Trial.top()', 'Section(top: 1)') } }), /Trial\.top\(context\)/)
  // A test is read by nobody until then.
  await assert.rejects(put(open, paint, { files: { 'test/trial_test.dart': 'final one = Trial.top();\n' } }), { message: 'Эту часть экрана собирает отдельная функция, и темы приложения она не знает. Попросите Claude.' })
})

test('то же для стиля текста, доли экрана, нового блока и того, что приходит с контекстом', async () => {
  const top = "Widget _top() => Container(child: Text('а'));"
  const now = async (makes, body = 'Center(child: _top())', more = top) => (await put(page(body, more), makes)).match(/build\(BuildContext context\) => ([^;]*);[^]*Widget _top\(BuildContext context\) => ([^;]*);/).slice(1)
  assert.deepEqual(await now(dress('Text', { '/typo': 'textstyle-titleLarge' })), ['Center(child: _top(context))', "Container(child: Text('а', style: Theme.of(context).textTheme.titleLarge))"])
  assert.deepEqual(await now(dress('Container', { '/w': 'w-50.vw' })), ['Center(child: _top(context))', "Container(width: MediaQuery.sizeOf(context).width * 0.5, child: Text('а'))"])
  assert.deepEqual(await now((at) => ({ type: 'insert', place: { after: at('Text') }, block: 'heading' }), 'Center(child: _top())', "Widget _top() => Row(children: [Text('а')]);"), ['Center(child: _top(context))', "Row(children: [Text('а'), Text('Заголовок', style: Theme.of(context).textTheme.headlineSmall)])"])
  assert.deepEqual(await now(move('Icon', 0, (at) => ({ into: at('Row') })), 'Column(children: [Icon(Icons.star, color: Theme.of(context).colorScheme.primary), _top()])', "Widget _top() => Row(children: [Text('а')]);"), ['Column(children: [_top(context)])', "Row(children: [Text('а'), Icon(Icons.star, color: Theme.of(context).colorScheme.primary)])"])
  // The next edit has it already, and without them all it is as before.
  const lab = await edited(page('Center(child: _top())', top), [paint, dress('Text', { '/color': 'text-secondary' })])
  assert.equal(lab.code(PAGE), page('Center(child: _top(context))', "Widget _top(BuildContext context) => Container(color: Theme.of(context).colorScheme.primary, child: Text('а', style: TextStyle(color: Theme.of(context).colorScheme.secondary)));"))
  for (const { uid } of [...lab.project.edits]) await lab.project.unstage(uid)
  assert.equal(lab.code(PAGE), page('Center(child: _top())', top))
})

test('GetX знает тему и без контекста, если приложение сделано на нём', async () => {
  const torn = (body) => page('Column(children: names.map(_top).toList())', `Widget _top(String name) => ${body};`).replace(HEAD, `${HEAD}import '../get/lib/get.dart';\n`)
  const get = { 'get/lib/get.dart': 'final Get = _Get();\n\nclass _Get {\n  Object get theme => 1;\n}\n\nclass GetMaterialApp {}\n' }
  await assert.rejects(put(torn(BOX), paint, { files: get }), unknown)
  const files = { ...get, 'lib/start.dart': "import '../get/lib/get.dart';\n\nfinal app = GetMaterialApp();\n" }
  assert.equal(await put(torn(BOX), paint, { files }), torn(PAINTED.replace('Theme.of(context)', 'Get.theme')))
  // Whoever has a context is asked for it, but for a file that asks GetX already.
  const near = (body, call = '_top()', told = '', more = '') => page(`Center(child: ${call})`, `Widget _top(${told}) => ${body};${more}`).replace(HEAD, `${HEAD}import '../get/lib/get.dart';\n`)
  assert.equal(await put(near(BOX), paint, { files }), near(PAINTED, '_top(context)', 'BuildContext context'))
  const line = '\n\n  Widget _line() => Text(Get.theme.name);'
  assert.equal(await put(near(BOX, '_top()', '', line), paint, { files }), near(PAINTED.replace('Theme.of(context)', 'Get.theme'), '_top()', '', line))
})
