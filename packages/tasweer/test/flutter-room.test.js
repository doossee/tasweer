// How much room there is for a widget: which of them cannot do without an end, and where the room has one. All that is said here of Flutter was seen in a real one.
import assert from 'node:assert/strict'
import { test } from 'node:test'
// The modules of Dart ask for each other, and this is the one to begin with.
import '../src/dart/change.js'
import { fateOf, FINE, GONE, isEnded, isMeasured, mainOf, siteOf, STOPS, UNKNOWN, WANTS, WHOLE, wideIn, WORSE } from '../src/dart/room.js'
import { PAGE, pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'

const NAMES = { [FINE]: 'fine', [WORSE]: 'worse', [UNKNOWN]: 'unknown', [WANTS]: 'wants', [GONE]: 'gone', [STOPS]: 'stops', [WHOLE]: 'whole' }
/** The widgets of a page as Tasweer knows them, and what there is to ask of each. */
async function seen(code, files = {}) {
  const lab = await shop({ [PAGE]: code, ...files })
  await lab.project.model()
  const mod = lab.project.cache.get(PAGE)
  const about = (element) => {
    const value = { node: element.node, site: siteOf(element.way, { unit: mod.unit }) }
    const way = element.way.slice(0, -1)
    return {
      fates: ['x', 'y'].map((axis) => NAMES[fateOf(value, axis)]).join(' '), main: () => mainOf(value), isMeasured: () => isMeasured(value),
      ends: ['x', 'y'].map((axis) => ({ true: axis, false: '', null: `${axis}!`, undefined: `${axis}?` })[isEnded(way, axis, { unit: mod.unit })]).join(''),
    }
  }
  return [...mod.elements.values()].map((element) => ({ element, ...about(element) }))
}
/** What becomes of each of these widgets where its width has no end, and where its height has none. */
async function fatesOf(widgets, more) {
  const code = pageWith(`Column(children: [${widgets.map((one) => `\n      Key(${one}),`).join('')}\n    ])`, more)
  const all = await seen(code.replace(/Key\(([^\n]*)\),\n/g, 'Card(child: $1),\n'))
  const cards = all.filter(({ element }) => element.tag === 'Card' && element.parent && all.find((one) => one.element.id === element.parent)?.element.tag === 'Column' && element.cover.start >= code.indexOf('Key('))
  return cards.map(({ fates }) => fates)
}

test('Tasweer знает, какой виджет не может стоять без границы', async () => {
  const table = [
    ['Text("цена")', 'fine fine'],
    ['Text("Длинный текст, который не встанет в одну строку")', 'worse fine'],
    ['TextField()', 'stops fine'],
    ['ListView(children: [])', 'stops stops'],
    ['ListView(shrinkWrap: true, children: [])', 'stops fine'],
    ['ListView(shrinkWrap: true, scrollDirection: Axis.horizontal, children: [])', 'fine stops'],
    ['SingleChildScrollView(child: Text("а"))', 'fine wants'],
    ['SingleChildScrollView(scrollDirection: Axis.horizontal, child: Text("а"))', 'wants fine'],
    ['Divider()', 'gone fine'],
    ['ListTile(title: Text("а"))', 'stops fine'],
    ['Scaffold(body: Text("а"))', 'stops stops'],
    ['MaterialApp(home: Text("а"))', 'whole whole'],
    ['SizedBox(width: double.infinity, child: Text("а"))', 'stops fine'],
    ['SizedBox(height: double.infinity)', 'fine stops'],
    ['SizedBox(width: 10, height: 10, child: ListView())', 'fine fine'],
    ['Container(color: Colors.red)', 'gone gone'],
    ['Container(color: Colors.red, height: 2)', 'gone fine'],
    ['Container(color: Colors.red, child: Text("а"))', 'fine fine'],
    ['ConstrainedBox(constraints: BoxConstraints(maxWidth: 200), child: TextField())', 'fine fine'],
    ['ConstrainedBox(constraints: const BoxConstraints.expand(height: 50))', 'stops fine'],
    ['Padding(padding: EdgeInsets.zero, child: TextField())', 'stops fine'],
    ['Center(child: TextField())', 'stops fine'],
    ['Center(child: Text("а"))', 'fine fine'],
    // A row gives its own widgets no end along itself, and to the other side they are left as they are.
    ['Row(children: [Text("а"), Text("б")])', 'fine fine'],
    ['Row(children: [Text("а"), Expanded(child: Text("б"))])', 'stops fine'],
    ['Row(children: [Text("а"), Spacer(), Text("б")])', 'stops fine'],
    ['Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text("а"), Text("б")])', 'worse fine'],
    ['Column(children: [TextField()])', 'stops fine'],
    ['Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text("а")])', 'stops fine'],
    ['Column(children: [Text("а"), Expanded(child: ListView())])', 'stops stops'],
    ['Stack(children: [Text("а"), Positioned(left: 0, child: Text("б"))])', 'fine fine'],
    ['Stack(children: [Positioned(left: 0, child: Text("б"))])', 'stops stops'],
    ['Stack(fit: StackFit.expand, children: [Text("а")])', 'stops stops'],
    ['PageView(children: [Text("а")])', 'stops stops'],
    ['IntrinsicWidth(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text("а")]))', 'fine fine'],
    ['LayoutBuilder(builder: (context, limits) => Text("а"))', 'worse worse'],
    ['Image.network("a.png")', 'worse worse'], ['Image.network("a.png", width: 20, height: 20)', 'fine fine'],
    ['GestureDetector(child: InkWell(child: TextField()))', 'stops fine'],
    // What is round, or floats, knows itself how large it is.
    ['CircleAvatar(child: SizedBox(width: double.infinity, height: double.infinity))', 'fine fine'],
    ['CircleAvatar(minRadius: 10, child: SizedBox(width: double.infinity))', 'stops fine'],
    ['FloatingActionButton(onPressed: null, child: SizedBox(width: double.infinity))', 'fine fine'],
    ['FloatingActionButton.extended(onPressed: null, label: SizedBox(width: double.infinity))', 'stops fine'],
    ['Chip(label: SizedBox(width: double.infinity))', 'stops fine'],
    ['IconButton(onPressed: null, icon: SizedBox(height: double.infinity))', 'fine stops'],
  ]
  const fates = await fatesOf(table.map(([widget]) => widget))
  assert.equal(fates.length, table.length)
  assert.deepEqual(table.map(([widget], i) => [widget, fates[i]]), table)
})

test('он видит это и в виджетах самого проекта, по их коду и по тому, что им сказано', async () => {
  const before = `    final isWide = titles.length > 3;
    final field = TextField();
    final double? given = null;
    Widget row(Widget child) => Row(children: [child]);
    Widget kept({double width = double.infinity}) => SizedBox(width: width);
`
  const own = `class Page extends StatelessWidget {
  const Page({super.key, required this.titles});
  final List<String> titles;
  Widget get _header => Row(children: [Text('а'), Spacer()]);
  Widget _part(bool isLong) {
    if (isLong) return ListView();
    return Text('а');
  }
`
  const widgets = `import 'package:flutter/material.dart';

class Wide extends StatelessWidget {
  const Wide({super.key, this.width = double.infinity, this.isOpen = false, this.child});
  final double? width;
  final bool isOpen;
  final Widget? child;

  @override
  Widget build(BuildContext context) => Container(width: width, child: isOpen ? ListView() : child);
}

class Folding extends StatefulWidget {
  const Folding({super.key, required this.builder});
  final WidgetBuilder builder;
  @override
  State<Folding> createState() => _FoldingState();
}

class _FoldingState extends State<Folding> {
  @override
  Widget build(BuildContext context) {
    final list = [for (final one in [1, 2]) widget.builder(context)];
    return Column(children: list);
  }
}

class Tree extends StatelessWidget {
  const Tree({super.key, this.depth = 0});
  final int depth;
  @override
  Widget build(BuildContext context) => Column(children: [Text('а'), Tree(depth: depth + 1)]);
}

abstract class Handing extends StatelessWidget {
  const Handing({super.key, Widget? child}) : _child = child;
  final Widget? _child;
  Widget buildWith(BuildContext context, Widget? child);
  @override
  Widget build(BuildContext context) => buildWith(context, _child);
}

class Giver extends Handing {
  const Giver({super.key, this.child}) : super(child: child);
  final Widget? child;
  @override
  Widget buildWith(BuildContext context, Widget? child) => Card(child: child);
}
`
  const table = [
    ['field', 'stops fine'],
    ['isWide ? field : Text("а")', 'stops fine'],
    ['_header', 'stops fine'],
    ['_part(isWide)', 'stops stops'], ['_part(false)', 'fine fine'],
    ['row(Text("а"))', 'fine fine'], ['row(field)', 'fine fine'],
    ['kept()', 'stops fine'], ['kept(width: 20)', 'fine fine'],
    ['Wide()', 'stops fine'], ['Wide(width: 20)', 'fine fine'], ['Wide(width: given, child: Text("а"))', 'fine fine'], ['Wide(width: 20, isOpen: true)', 'fine stops'], ['Wide(width: null, child: field)', 'stops fine'],
    ['Folding(builder: (context) => TextField())', 'stops fine'], ['Folding(builder: (context) => Text("а"))', 'fine fine'],
    ['Tree()', 'fine fine'],
    // What is left to another class is not followed, but what the widget holds is seen.
    ['Giver(child: field)', 'stops unknown'], ['Giver(child: Text("а"))', 'unknown unknown'],
    ['titles.map((title) => Text(title)).first', 'unknown unknown'],
    ['someWidget', 'unknown unknown'],
  ]
  const code = pageWith(`Column(children: [${table.map(([one]) => `\n      Card(child: Builder(${one})),`).join('')}\n    ])`, { before, imports: `import 'own.dart';\n` })
    .replace('class Page extends StatelessWidget {\n  const Page({super.key});\n', () => own)
    .replace(/Builder\(([^\n]*)\)\),\n/g, '$1),\n')
  const all = await seen(code, { 'lib/own.dart': widgets })
  const column = all.find(({ element }) => element.tag === 'Column').element.id
  const cards = all.filter(({ element }) => element.tag === 'Card' && element.parent === column)
  assert.deepEqual(table.map(([widget], i) => [widget, cards[i].fates]), table)
})

test('кнопки, которые тема делает во всю ширину, тоже никуда не встают без границы', async () => {
  const styled = (style) => `import 'package:flutter/material.dart';\n\nconst tall = Size.fromHeight(48);\nfinal theme = ThemeData(\n  elevatedButtonTheme: ElevatedButtonThemeData(style: ElevatedButton.styleFrom(${style})),\n);\n`
  for (const [style, fate] of [['minimumSize: Size.fromHeight(48)', 'stops fine'], ['minimumSize: tall', 'stops fine'], ['minimumSize: const Size(double.infinity, 48)', 'stops fine'], ['minimumSize: Size(64, 48)', 'fine fine']]) {
    const lab = await shop({ [PAGE]: pageWith(`Column(children: [ElevatedButton(onPressed: null, child: Text('а')), FilledButton(onPressed: null, child: Text('а'))])`), 'lib/looks.dart': styled(style) })
    await lab.project.model()
    const mod = lab.project.cache.get(PAGE)
    const fates = [...mod.elements.values()].filter(({ tag }) => /Button$/.test(tag)).map(({ node, way }) => ['x', 'y'].map((axis) => NAMES[fateOf({ node, site: siteOf(way, { unit: mod.unit }) }, axis)]).join(' '))
    assert.deepEqual(fates, [fate, 'fine fine'], style)
    assert.equal(wideIn([...lab.project.cache.values()]).size, fate === 'stops fine' ? 1 : 0)
  }
})

// Each of these says where its room has an end: along the width, `x`, and the height, `y`.
const HERE = `class Here extends StatelessWidget {
  const Here(this.ends, {super.key});
  final String ends;
  @override
  Widget build(BuildContext context) => const SizedBox(width: 10, height: 10);
}
`
/** Asks all that say so whether it is so. */
async function told(code, files = {}) {
  const all = await seen(code.includes('class Here') ? code : `${code}\n${HERE}`, files)
  const here = all.filter(({ element }) => element.tag === 'Here')
  assert.ok(here.length > 0)
  const page = code.includes('class Here') ? code : `${code}\n${HERE}`
  const saidBy = ({ element }) => page.slice(element.node.args.start, element.node.args.end).match(/'(.*?)'/)[1]
  assert.deepEqual(here.map((one) => `${one.element.id} ${one.ends}`), here.map((one) => `${one.element.id} ${saidBy(one)}`))
}

test('он знает, где у места есть граница, а где ширина или высота ничем не ограничены', async () => {
  const PLACES = `Scaffold(
      appBar: AppBar(title: Here('x'), actions: [Here('y')]),
      body: Column(children: [
        Here('x'),
        Expanded(child: Here('xy')),
        Flexible(child: Here('xy')),
        SizedBox(height: 40, child: Here('xy')),
        SizedBox(width: 40, child: Here('x')),
        Container(constraints: BoxConstraints(maxHeight: 40), child: Here('xy')),
        Row(children: [Here(''), Expanded(child: Here('x')), SizedBox(width: 40, child: Here('x'))]),
        Row(children: [Column(children: [Here('')]), Expanded(child: Column(children: [Here('x')]))]),
        IntrinsicHeight(child: Row(children: [Here('y')])),
        IntrinsicWidth(child: Column(children: [Here('x')])),
        Wrap(children: [Here('x')]),
        SizedBox(height: 60, child: ListView(children: [Here('x')])),
        SizedBox(height: 60, child: ListView(scrollDirection: Axis.horizontal, children: [Here('y')])),
        SizedBox(height: 60, child: ListView.builder(itemCount: 1, itemBuilder: (context, i) => Here('x'))),
        SizedBox(height: 60, child: PageView(children: [Here('xy')])),
        SizedBox(height: 60, child: SingleChildScrollView(child: Here('x'))),
        SizedBox(height: 60, child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Here('y'))),
        SizedBox(height: 60, child: CustomScrollView(slivers: [SliverToBoxAdapter(child: Here('x'))])),
        SizedBox(height: 60, child: Stack(children: [Here('xy'), Positioned(top: 0, child: Here('')), Positioned(left: 0, right: 0, child: Here('x')), Positioned(width: 10, top: 0, bottom: 0, child: Here('xy'))])),
        ListTile(leading: Here('x!y'), title: Here('x'), subtitle: Here('x'), trailing: Column(children: [Here('x!')])),
        ListTile(title: Here('x'), trailing: PopupMenuButton<String>(itemBuilder: (context) => [PopupMenuItem(child: Here('x'))], child: Here('x!y'))),
        Table(children: [TableRow(children: [Here('x')])]),
        ElevatedButton(onPressed: null, child: Here('x')),
        Card(child: InkWell(child: Padding(padding: EdgeInsets.zero, child: Center(child: Here('x'))))),
        CircleAvatar(child: Here('xy')),
        TextField(decoration: InputDecoration(prefixIcon: Here('x'))),
        SizedBox(height: 60, child: TextField(decoration: InputDecoration(suffix: Card(child: Here('xy'))))),
        ToggleButtons(isSelected: [true, false], children: [Here('y'), Here('y')]),
        DropdownButton<int>(items: [DropdownMenuItem(value: 1, child: Here(''))], onChanged: null),
        LayoutBuilder(builder: (context, limits) => Here('x')),
      ]),
    )`
  await told(`${pageWith('MaterialApp(home: const Trial())').replace('class Page', 'class App')}\n${pageWith(PLACES).replace(/^import.*\n/, '').replace(/\bPage\b/g, 'Trial')}`)
})

test('о месте в коде виджета говорят все места, где он стоит, а о месте в функции все, где её зовут', async () => {
  const page = `import 'package:flutter/material.dart';

class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.header, this.actions = const [], this.isTall = false});
  final Widget child;
  final Widget? header;
  final List<Widget> actions;
  final bool isTall;
  @override
  Widget build(BuildContext context) {
    return Card(
      child: Column(
        children: [
          if (header != null) header!,
          Row(children: [Expanded(child: child), ...actions]),
          if (isTall) SizedBox(height: 20, child: Here('xy')),
        ],
      ),
    );
  }
}

class Folding extends StatefulWidget {
  const Folding({super.key, required this.builder, required this.children});
  final WidgetBuilder builder;
  final List<Widget> children;
  @override
  State<Folding> createState() => _FoldingState();
}

class _FoldingState extends State<Folding> {
  bool isOpen = true;
  Widget _body() => Column(children: widget.children);
  @override
  Widget build(BuildContext context) => Row(children: [SizedBox(width: 60, child: isOpen ? widget.builder(context) : null), Expanded(child: _body())]);
}

class Mixed extends StatelessWidget {
  const Mixed({super.key});
  @override
  Widget build(BuildContext context) => Center(child: Here(''));
}

class Single extends StatelessWidget {
  const Single({super.key});
  @override
  Widget build(BuildContext context) => Center(child: Here('xy'));
}

class Nowhere extends StatelessWidget {
  const Nowhere({super.key});
  @override
  Widget build(BuildContext context) => Center(child: Here('x?y?'));
}

Widget framed(Widget child, {Widget? before}) => Row(children: [if (before != null) before, Flexible(child: child)]);

List<Widget> shared(double gap, List<Widget> things) => [for (var i = 0; i < things.length; i++) ...[Flexible(child: things[i]), if (i > 0) SizedBox(width: gap)]];

class Share extends StatelessWidget {
  const Share({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Expanded(child: child);
}

class Page extends StatelessWidget {
  const Page({super.key});
  Widget _line(Widget child) => Row(children: [child]);
  Widget get _title => Here('x');
  List<Widget> _many() => [Here('x'), Here('x')];

  @override
  Widget build(BuildContext context) {
    final last = Here('');
    final rows = <Widget>[for (var i = 0; i < 2; i++) Here('')];
    Widget local() => Here('x');
    return Column(
      children: [
        Panel(header: Here('x'), actions: [Here('')], child: Here('x')),
        SizedBox(height: 60, child: Folding(builder: (context) => Here('xy'), children: [Here('x')])),
        framed(Here('x'), before: Here('')),
        _line(Here('')),
        _title,
        ..._many(),
        Row(children: rows),
        Row(children: shared(8, [Here('x'), Padding(padding: EdgeInsets.zero, child: Here('x'))])),
        Row(children: [Share(child: Here('x')), Card(child: Here(''))]),
        Row(children: [last]),
        local(),
        SizedBox(height: 20, child: Mixed()),
        Row(children: [Mixed()]),
        SizedBox(height: 20, child: Single()),
        for (final word in ['a']) Card(child: Here('x')),
        ...['a'].map((word) => Here('x')),
      ],
    );
  }
}
`
  const app = `import 'package:flutter/material.dart';\nimport 'trial.dart';\n\nclass App extends StatelessWidget {\n  const App({super.key});\n  @override\n  Widget build(BuildContext context) => MaterialApp(home: Page());\n}\n`
  await told(`${page}\n${HERE}`, { 'lib/app.dart': app })
})

test('имя, которое ведёт само к себе, и функция, которая зовёт себя, не водят по кругу', async () => {
  const page = `import 'package:flutter/material.dart';

class Page extends StatelessWidget {
  const Page({super.key});
  Widget _nest(int deep, Widget child) => deep == 0 ? Card(child: child) : Center(child: _nest(deep - 1, Here('x')));
  Widget _framed({required Widget child}) => Padding(padding: EdgeInsets.zero, child: child);

  @override
  Widget build(BuildContext context) {
    Widget body = Here('x');
    if (deep) {
      body = Card(child: body);
    }
    for (int i = 0; i < 3; i++) {
      body = _framed(child: body);
    }
    return Column(children: [body, _nest(3, Here('x'))]);
  }
}
`
  const app = `import 'package:flutter/material.dart';\nimport 'trial.dart';\n\nclass App extends StatelessWidget {\n  const App({super.key});\n  @override\n  Widget build(BuildContext context) => MaterialApp(home: Page());\n}\n`
  await told(`${page}\n${HERE}`, { 'lib/app.dart': app })
})

test('виджет, который снова и снова оборачивает сам себя, не заставляет ждать', { timeout: 30_000 }, async () => {
  const held = 'class Held extends StatelessWidget {\n  const Held({super.key, this.child});\n  final Widget? child;\n  @override\n  Widget build(BuildContext context) => child!;\n}\n'
  const lines = Array.from({ length: 5 }, (_, n) => `    if (step > ${n}) current = Held(child: current);\n    if (step == ${n}) return current;\n`).join('')
  const framed = `import 'package:flutter/material.dart';\n\nclass Framed extends StatelessWidget {\n  const Framed({super.key, required this.child, this.step = 0});\n  final Widget child;\n  final int step;\n  @override\n  Widget build(BuildContext context) {\n    Widget? current;\n    if (step == 0) current = child;\n${lines}    return current;\n  }\n}\n\n${held}`
  const fates = async (child) => (await seen(pageWith(`Row(children: [Framed(child: ${child})])`, { imports: "import 'framed.dart';\n" }), { 'lib/framed.dart': framed })).find(({ element }) => element.tag === 'Row').fates
  assert.deepEqual([await fates("Text('а')"), await fates("Expanded(child: Text('а'))")], ['fine fine', 'stops fine'])
})

test('он знает, куда идёт ряд, и что можно измерить заранее', async () => {
  const all = await seen(pageWith(`Column(children: [
      Row(children: [Text('а')]),
      Flex(direction: Axis.vertical),
      SizedBox(height: 20, child: ListView(children: [Text('а')])),
      SingleChildScrollView(scrollDirection: Axis.horizontal, child: Text('а')),
      Card(child: LayoutBuilder(builder: (context, limits) => Text('а'))),
    ])`))
  const of = (tag) => all.find(({ element }) => element.tag === tag)
  assert.deepEqual(['Column', 'Row', 'Flex', 'ListView', 'SingleChildScrollView', 'Card'].map((tag) => of(tag).main()), ['y', 'x', 'y', 'y', 'x', null])
  assert.deepEqual(['Row', 'SizedBox', 'ListView', 'SingleChildScrollView', 'Card'].map((tag) => of(tag).isMeasured()), [true, false, false, true, false])
})
