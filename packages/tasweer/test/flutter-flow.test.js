// Code the way FlutterFlow writes it, and people who begin with that.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placesOf } from '../src/flutter/shadow.js'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
/** What an app puts into its lists before a row gets them. */
const LISTS = `import 'package:flutter/material.dart';

extension Spaced<T extends Widget> on Iterable<T> {
  List<Widget> divide(Widget t, {bool Function(int)? filterFn}) => isEmpty ? [] : (expand((one) => [one, t]).toList()..removeLast());
  List<Widget> addToStart(Widget t) => [t, ...this];
  List<Widget> addToEnd(Widget t) => [...this, t];
}
`
const lab = await shop({ 'lib/lists.dart': LISTS })
const imports = `import 'lists.dart';\n`

const put = (widget, before = '') => {
  lab.put(PAGE, pageWith(widget, { imports, before }))
  lab.project.load({ edits: [], sources: {} })
  return lab.project.model()
}
/** The code of the page as it is written after an edit, without what is around the widget. */
const written = () => {
  const code = lab.code(PAGE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}
const look = async (widget, tag, nth) => (await put(widget)).elements[lab.at(PAGE, tag, nth)]?.className
const change = async (widget, tag, changes) => {
  await put(widget)
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, tag), changes })
  return written()
}

test('промежуток, который список раскладывает сам, читается как промежуток ряда', async () => {
  for (const [widget, tag, classes] of [
    [`Column(children: [Text('а'), Text('б')].divide(SizedBox(height: 12.0)))`, 'Column', 'flex flex-col gap-12'],
    [`Row(children: [Text('а'), Text('б')].divide(const SizedBox(width: 8)).toList())`, 'Row', 'flex flex-row gap-8'],
    [`Column(children: [Text('а')].divide(SizedBox(height: 12)).addToStart(SizedBox(height: 16)).addToEnd(SizedBox(height: 24)))`, 'Column', 'flex flex-col gap-12'],
    [`Column(children: List.generate(3, (i) => Text('$i')).divide(SizedBox(height: 10)))`, 'Column', 'flex flex-col gap-10'],
    [`ListView(padding: EdgeInsets.zero, children: [Text('а'), Text('б')].divide(SizedBox(height: 12)))`, 'ListView', 'p-0 gap-12'],
    [`ListView(scrollDirection: Axis.horizontal, children: [Text('а'), Text('б')].divide(SizedBox(width: 12)))`, 'ListView', 'gap-12'],
    // The wrong side: nothing is kept apart by that.
    [`Row(children: [Text('а'), Text('б')].divide(SizedBox(height: 12)))`, 'Row', 'flex flex-row'],
    // Lines and boxes with something in them are blocks, and so is what a part of a list has between its own things.
    [`Column(children: [Text('а'), Text('б')].divide(Divider(height: 12)))`, 'Column', 'flex flex-col'],
    [`Column(children: [Text('а'), ...[Text('б'), Text('в')].divide(SizedBox(height: 4))])`, 'Column', 'flex flex-col'],
    [`Column(spacing: 6, children: [Text('а'), Text('б')].divide(SizedBox(height: 4)))`, 'Column', 'flex flex-col gap-6'],
  ]) {
    const { classes: found, can } = await look(widget, tag)
    assert.equal(found, classes, widget)
    assert.ok(can.includes('gap'), widget)
  }
  assert.ok(!(await look(`ListView(children: [Text('а'), Text('б')])`, 'ListView')).can.includes('gap'), 'прокручиваемый список сам промежутков не знает')
})

test('то, что держит промежуток, само блоком не считается, а страница знает, чей он', async () => {
  const { elements } = await put(`Column(children: [Text('а'), Text('б')].divide(SizedBox(height: 12)).addToEnd(SizedBox(height: 24)))`)
  const column = lab.at(PAGE, 'Column')
  assert.deepEqual(Object.values(elements).filter((el) => el.file === PAGE && el.parent === column).map((el) => el.tag), ['Text', 'Text', 'SizedBox'])
  assert.equal(elements[column].units, 2)
  const places = placesOf(lab.project.shown(lab.project.read(PAGE)))
  assert.deepEqual(places.filter((place) => place.tag === 'SizedBox').map((place) => place.row ?? null), [column, null])
})

test('промежуток меняется там, где он написан', async () => {
  const two = `Text('а'), Text('б')`
  for (const [widget, tag, gap, code] of [
    [`Column(children: [${two}].divide(SizedBox(height: 12.0)))`, 'Column', 'gap-20', `Column(children: [${two}].divide(SizedBox(height: 20.0)))`],
    [`Row(children: [${two}].divide(SizedBox(height: 12)))`, 'Row', 'gap-20', `Row(children: [${two}].divide(SizedBox(height: 12, width: 20)))`],
    [`Column(children: [${two}].divide(SizedBox(height: 12)).addToEnd(SizedBox(height: 24)))`, 'Column', null, `Column(children: [${two}].addToEnd(SizedBox(height: 24)))`],
    [`Column(children: [${two}].map((e) => e).divide(SizedBox(height: 12)))`, 'Column', null, `Column(children: [${two}].map((e) => e).divide(SizedBox(height: 0)))`],
    [`ListView(children: [${two}].divide(SizedBox(height: 12)))`, 'ListView', 'gap-4', `ListView(children: [${two}].divide(SizedBox(height: 4)))`],
    [`Column(children: [${two}])`, 'Column', 'gap-4', `Column(spacing: 4, children: [${two}])`],
  ]) assert.equal(await change(widget, tag, { '/gap': gap }), code)
})

test('когда колонка становится рядом, пустые блоки между её частями ложатся вдоль него', async () => {
  const widget = `Column(children: [Text('а'), SizedBox(height: 8), if (true) SizedBox(height: 4), SizedBox(height: 6, child: Text('б'))].divide(SizedBox(height: 12)).addToStart(SizedBox(height: 16)))`
  assert.equal(await change(widget, 'Column', { '/direction': 'flex-row' }), `Row(children: [Text('а'), SizedBox(width: 8), if (true) SizedBox(width: 4), SizedBox(height: 6, child: Text('б'))].divide(SizedBox(width: 12)).addToStart(SizedBox(width: 16)))`)
  assert.equal(await change(`Row(children: [Text('а'), SizedBox(width: 8, height: 40), SizedBox(width: 8)])`, 'Row', { '/direction': 'flex-col' }), `Column(children: [Text('а'), SizedBox(width: 8, height: 40), SizedBox(height: 8)])`)
})

test('блок ложится в список, с которым код ещё что-то делает', async () => {
  await put(`Column(children: [Text('а'), Text('б')].divide(SizedBox(height: 12)).addToEnd(SizedBox(height: 24)))`)
  await lab.project.stage({ type: 'insert', place: { into: lab.at(PAGE, 'Column') }, code: `Text('в')`, needs: [] })
  assert.equal(written(), `Column(children: [Text('а'), Text('б'), const Text('в')].divide(SizedBox(height: 12)).addToEnd(SizedBox(height: 24)))`)
  await put(`Column(children: [Text('а'), Text('б')].map((e) => e).toList())`)
  await assert.rejects(async () => lab.project.stage({ type: 'insert', place: { into: lab.at(PAGE, 'Column') }, code: `Text('в')`, needs: [] }), /собирается в коде/)
})

test('страница одна, сколько бы путей к ней ни вело, а то, что держит страницы, у них общее', async () => {
  const lab = await shop({
    'lib/pages/feed.dart': `import 'package:flutter/material.dart';
class Feed extends StatelessWidget {
  const Feed({super.key, this.title});
  final String? title;
  @override
  Widget build(BuildContext context) => GestureDetector(child: Scaffold(body: Text(title ?? 'Лента')));
}
`,
    'lib/pages/frame.dart': `import 'package:flutter/material.dart';
class Frame extends StatelessWidget {
  const Frame({super.key, this.page});
  final Widget? page;
  @override
  Widget build(BuildContext context) => Scaffold(body: page);
}
`,
    'lib/pages/own.dart': `import 'package:flutter/material.dart';
import 'frame.dart';
class Own extends StatelessWidget {
  const Own({super.key});
  @override
  Widget build(BuildContext context) => const Frame(page: Text('Моё'));
}
`,
    'lib/pages/ways.dart': `import 'package:flutter/material.dart';
import 'feed.dart';
import 'frame.dart';
import 'own.dart';
final ways = {'/': (BuildContext context) => const Frame(page: Feed()), '/feed': (BuildContext context) => const Feed(), '/own': (BuildContext context) => const Own(), '/own/new': (BuildContext context) => const Own()};
`,
  })
  const { components } = await lab.project.model()
  const kindOf = (name) => Object.values(components).filter((c) => c.name === name).map(({ kind, page = false, usages }) => [kind, page, usages.length])
  assert.deepEqual(kindOf('Feed'), [['single', true, 2]])
  assert.deepEqual(kindOf('Own'), [['single', true, 2]])
  assert.deepEqual(kindOf('Frame'), [['reused', false, 2]])
})

const HELPERS = `import 'package:flutter/material.dart';

class Model {}
Widget wrapWithModel<T extends Model>({required T model, required Widget child, required VoidCallback updateCallback}) {
  return Builder(builder: (context) => child);
}
Widget framed({required Widget child}) => Card(child: child);
extension Moving on Widget {
  Widget moving([int delay = 0]) => this;
}
`
test('блок ходит вместе с вызовами, которые его только передают дальше', async () => {
  const lab = await shop({ 'lib/helpers.dart': HELPERS })
  const page = (widget) => {
    lab.put(PAGE, pageWith(widget, { imports: `import 'helpers.dart';\n` }))
    lab.project.load({ edits: [], sources: {} })
    return lab.project.model()
  }
  const code = () => {
    const text = lab.code(PAGE)
    return text.slice(text.indexOf('return ') + 7, text.lastIndexOf(';\n  }\n}'))
  }
  const wrapped = (words) => `wrapWithModel(model: Model(), updateCallback: () {}, child: Text('${words}'))`

  const { elements } = await page(`Column(children: [${wrapped('а')}, Text('б').moving(2), framed(child: Text('в')), true ? Text('г').moving() : Text('д')])`)
  const texts = [0, 1, 2, 3, 4].map((n) => elements[lab.at(PAGE, 'Text', n)])
  assert.deepEqual(texts.map(({ moves }) => moves), [true, true, false, true, true])
  assert.ok(texts.every(({ parent }) => parent === lab.at(PAGE, 'Column')))

  await lab.project.stage({ type: 'move', id: lab.at(PAGE, 'Text', 0), place: { after: lab.at(PAGE, 'Text', 1) } })
  assert.equal(code(), `Column(children: [Text('б').moving(2), ${wrapped('а')}, framed(child: Text('в')), true ? Text('г').moving() : Text('д')])`)
  await lab.project.stage({ type: 'remove', id: lab.at(PAGE, 'Text', 0) })
  await lab.project.stage({ type: 'remove', id: lab.at(PAGE, 'Text', 2) })
  assert.equal(code(), `Column(children: [${wrapped('а')}, framed(child: Text('в')), true ? const SizedBox.shrink() : Text('д')])`)

  // What says how it stands among others goes around all of that.
  const widened = async (widget, stretch, nth = 0) => {
    await page(widget)
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Text', nth), changes: { '/stretch': stretch } })
    return code()
  }
  assert.equal(await widened(`Row(children: [${wrapped('а')}])`, 'flex-1'), `Row(children: [Expanded(child: ${wrapped('а')})])`)
  assert.equal(await widened(`Row(children: [Text('а').moving()])`, 'flex-2'), `Row(children: [Expanded(flex: 2, child: Text('а').moving())])`)
  assert.equal(await widened(`Row(children: [Expanded(child: ${wrapped('а')})])`, null), `Row(children: [${wrapped('а')}])`)
  assert.equal((await page(`Row(children: [Expanded(flex: 2, child: ${wrapped('а')})])`)).elements[lab.at(PAGE, 'Text')].className.classes, 'flex-2')
  // In a stack there is no room to share.
  await page(`Column(children: [Row(children: [Expanded(child: Text('а').moving())]), Stack(children: [Text('б')])])`)
  await lab.project.stage({ type: 'move', id: lab.at(PAGE, 'Text', 0), place: { after: lab.at(PAGE, 'Text', 1) } })
  assert.equal(code(), `Column(children: [Row(children: []), Stack(children: [Text('б'), Text('а').moving()])])`)
})
