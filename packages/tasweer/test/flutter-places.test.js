// Where in the code of Dart a block can stand, and what has to change in it on its way there.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copy, dress, edited, move, PAGE, pageWith, remove, shop, shownBy, wrap } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'

const LACKS = { message: 'Этот блок показывает данные, которых здесь нет.' }

const MENU = `Column(children: [
      Text('текст'),
      PopupMenuButton<int>(
        itemBuilder: (context) => [
          PopupMenuItem(value: 1, child: Text('изменить')),
          PopupMenuItem(value: 2, child: Text('убрать')),
        ],
      ),
    ])`

test('в меню, таблицу и на место сообщения входит только то, что там может стоять', async () => {
  const onlyThis = (name) => ({ message: `Здесь в коде может стоять только ${name}.` })
  const noWrap = (name) => ({ message: `Здесь в коде может стоять только ${name}, поэтому обернуть его нельзя.` })
  await assert.rejects(edited(MENU, move('Text', 0, (at) => ({ before: at('PopupMenuItem') }))), onlyThis('PopupMenuEntry'))
  await assert.rejects(edited(MENU, wrap('PopupMenuItem')), noWrap('PopupMenuEntry'))
  await assert.rejects(edited(MENU, (at) => ({ type: 'insert', place: { after: at('PopupMenuItem') }, block: 'text' })), onlyThis('PopupMenuEntry'))
  // Functions ask for something too, those of Flutter and those that a class of the app has for everybody.
  await assert.rejects(edited(`ElevatedButton(onPressed: () => showMenu(context: context, items: [PopupMenuItem(value: 1, child: Text('а'))]), child: Text('меню'))`, wrap('PopupMenuItem')), noWrap('PopupMenuEntry'))
  const toast = { files: { 'lib/toast.dart': `import 'package:flutter/material.dart';\n\nclass Toast {\n  static void show(String text, {Icon? icon, Widget? more}) {}\n}\nvoid warn(Icon icon) {}\n` }, imports: `import 'toast.dart';` }
  const said = `ElevatedButton(onPressed: () { Toast.show('а', icon: Icon(Icons.home), more: Text('да')); warn(Icon(Icons.home)); }, child: Text('ещё'))`
  for (const nth of [0, 1]) await assert.rejects(edited(said, wrap('Icon', nth), toast), noWrap('Icon'))
  assert.match((await edited(said, wrap('Text'), toast)).code(PAGE), /more: Row\(/)
  // What is of the same kind goes in, and what is in an item is a widget like others.
  assert.match(await shownBy(MENU, move('PopupMenuItem', 1, (at) => ({ before: at('PopupMenuItem') }))), /убрать.*изменить/)
  assert.match(await shownBy(MENU, wrap('Text', 1)), /PopupMenuItem\(value: 1, child: Row\([^()]*\[Text\('изменить'\)\]\)\)/)

  const bar = `ElevatedButton(onPressed: () => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('готово'))), child: Text('сохранить'))`
  await assert.rejects(edited(bar, wrap('SnackBar')), noWrap('SnackBar'))
  assert.match(await shownBy(bar, wrap('Text')), /SnackBar\(content: Row\(/)

  const scaffold = `Scaffold(appBar: AppBar(title: Text('верх')), body: Text('низ'))`
  await assert.rejects(edited(scaffold, wrap('AppBar')), noWrap('виджет с заданной высотой (PreferredSizeWidget)'))
  assert.equal(await shownBy(scaffold, remove('AppBar')), `Scaffold(body: Text('низ'))`)

  const table = `Column(children: [Text('а'), Table(children: [TableRow(children: [Text('б')])])])`
  await assert.rejects(edited(table, move('Text', 0, (at) => ({ into: at('Table') }))), onlyThis('TableRow'))

  // The code may say itself what a list holds.
  const cards = `Column(children: [Text('а'), Column(children: <Card>[Card(child: Text('б')), Card()].reversed.toList())])`
  await assert.rejects(edited(cards, move('Text', 0, (at) => ({ into: at('Column', 1) }))), { message: 'Содержимое этого блока собирается в коде. Попросите Claude.' })
  await assert.rejects(edited(cards, move('Text', 0, (at) => ({ after: at('Card') }))), onlyThis('Card'))
  await assert.rejects(edited(cards, wrap('Card')), noWrap('Card'))
  assert.match(await shownBy(cards, move('Card', 0, (at) => ({ after: at('Card', 1) }))), /<Card>\[Card\(\), Card\(child: Text\('б'\)\)\]/)
})

test('обёртка берёт с собой то, что вызвано у блока, если у неё самой есть поле с таким именем', async () => {
  const files = { 'lib/wraps.dart': `import 'package:flutter/material.dart';\n\nextension Wraps on Widget {\n  Widget padding({double all = 0}) => Padding(padding: EdgeInsets.all(all), child: this);\n  Widget center() => Center(child: this);\n}\n\nextension Loud on Text {\n  Widget loud() => this;\n}\n` }
  const wrapped = async (widget, kind) => (await edited(widget, wrap('Text', 0, kind), { files, imports: "import 'wraps.dart';" })).code(PAGE).match(/return ([\s\S]*?);\n/)[1].replace(/\s*\n\s*/g, ' ')
  // A `Container` has a `padding` of its own, which nobody can call.
  assert.equal(await wrapped(`Text('а').padding(all: 8)`, 'box'), `Container( padding: const EdgeInsets.all(AppSpacing.md), child: Text('а').padding(all: 8), )`)
  assert.equal(await wrapped(`Text('а').center().padding(all: 8)`, 'box'), `Container(padding: const EdgeInsets.all(AppSpacing.md), child: Text('а')).center().padding(all: 8)`)
  assert.equal(await wrapped(`Text('а').padding(all: 8)`, 'row'), `Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [Text('а')]).padding(all: 8)`)
  // What only texts can do, a row cannot.
  assert.equal(await wrapped(`Text('а').loud().center()`, 'row'), `Row( mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [ Text('а').loud(), ], ).center()`)
})

test('страницу можно обернуть и там, где файл только говорит, какая страница где', async () => {
  const after = async (code, direction) => {
    const lab = await shop({ 'lib/ways.dart': code })
    await lab.project.stage({ type: 'wrap', id: lab.at('lib/ways.dart', 'HomePage'), direction })
    return lab.code('lib/ways.dart').replace(/\s+/g, ' ')
  }
  const ways = `import 'pages/home_page.dart';\n\nfinal ways = {'/': (context) => const HomePage()};\n`
  // The page takes all the room that there is, and a row has to give it that.
  assert.match(await after(ways, 'row'), /^import 'package:flutter\/material\.dart'; .*\(context\) => Row\( mainAxisSize: MainAxisSize\.min, spacing: AppSpacing\.md, children: \[ const Expanded\(child: HomePage\(\)\), \], \)/)
  assert.match(await after(ways, 'box'), /\(context\) => Container\(\s?padding: const EdgeInsets\.all\(AppSpacing\.md\), child: const HomePage\(\),?\s?\)/)
})

test('функция, которая обещает колонку, после правки обещает любой виджет, если его и ждут', async () => {
  const page = (body, more) => `import 'package:flutter/material.dart';\n\nclass Trial extends StatelessWidget {\n  const Trial({super.key});\n\n  @override\n  Widget build(BuildContext context) => ${body};\n\n  ${more}\n}\n`
  const put = async (code, makes) => (await edited(code, makes)).code(PAGE)
  const turn = (nth = 0) => dress('Column', { '/direction': 'flex-row' }, nth)
  const top = "Column _top() => Column(children: [Text('а'), Text('б')]);"
  const turned = "Widget _top() => Row(children: [Text('а'), Text('б')]);"
  assert.equal(await put(page('Center(child: _top())', top), turn()), page('Center(child: _top())', turned))
  assert.equal(await put(page('Column(children: [if (names.isEmpty) _top() else this._top()])', top), turn(1)), page('Column(children: [if (names.isEmpty) _top() else this._top()])', turned))
  // The same with what goes around it, and for a function in a block and one that only says what it gives.
  const boxed = (code) => code.replace("material.dart';\n", "material.dart';\n\nimport 'theme/colors.dart';\n")
  assert.equal(await put(page('AnimatedBuilder(animation: hand, builder: (context, child) => _top(context))', "Text _top(BuildContext context) {\n    return Text('а');\n  }"), wrap('Text', 0, 'row')), boxed(page('AnimatedBuilder(animation: hand, builder: (context, child) => _top(context))', "Widget _top(BuildContext context) {\n    return Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [Text('а')]);\n  }")))
  assert.equal(await put(page('AnimatedBuilder(animation: hand, builder: _top)', "Text _top(BuildContext context, Widget? child) => Text('а');"), wrap('Text', 0, 'row')), boxed(page('AnimatedBuilder(animation: hand, builder: _top)', "Widget _top(BuildContext context, Widget? child) => Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [Text('а')]);")))
  assert.equal(await put(page('Center(child: _top)', "Text? get _top => Text('а');"), wrap('Text', 0, 'row')), boxed(page('Center(child: _top)', "Widget? get _top => Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [Text('а')]);")))
  // A share of the row may be what is promised, and then it goes or becomes another one.
  const shared = (one) => page("Row(children: [_top(), Text('б')])", one)
  const share = shared("Expanded _top() => Expanded(child: Text('а'));")
  assert.equal(await put(share, dress('Text', { '/stretch': null }, 1)), shared("Widget _top() => Text('а');"))
  assert.equal(await put(share, dress('Text', { '/stretch': 'flex-auto' }, 1)), shared("Widget _top() => Flexible(child: Text('а'));"))
  assert.equal(await put(share, dress('Text', { '/stretch': 'flex-2' }, 1)), shared("Expanded _top() => Expanded(flex: 2, child: Text('а'));"))
  const inside = (type, value) => page('_top()', `Widget _top() {\n    ${type} line() => ${value};\n    return Center(child: line());\n  }`)
  assert.equal(await put(inside('Column', 'Column()'), turn()), inside('Widget', 'Row()'))
  // Whoever takes it may count on what it is, and what others can ask for is asked for in other files too.
  const onlyThis = { message: 'Здесь в коде может стоять только Column.' }
  await assert.rejects(put(page('Center(child: _top())', `${top}\n  final names = <Column>[];\n  void add() => names.add(_top());`), turn()), onlyThis)
  await assert.rejects(put(page('Center(child: Text(_top().children.length.toString()))', top), turn()), onlyThis)
  await assert.rejects(put(page('Center(child: top())', top.replace('_top', 'top')), turn()), onlyThis)
})

test('у вещи, которую код берёт из списка по номеру, рядом не встанет ничего другого', async () => {
  const tabs = classOf(`  final List<Tab> tabs = <Tab>[Tab(text: 'а'), Tab(text: 'б')];\n\n${BUILD(`    if (count > 0) tabs[1] = Tab(text: 'в');\n    return Column(children: [tabs[1], Text('г')]);`)}\n  int count = 0;`)
  await assert.rejects(edited(tabs, copy('Tab')), { message: 'Здесь в коде может стоять только Tab, поэтому рядом с ним ничего не поставить.' })
  for (const nth of [0, 2]) await assert.rejects(edited(tabs, wrap('Tab', nth, 'column')), { message: 'Здесь в коде может стоять только Tab, поэтому обернуть его нельзя.' })
  // Nothing else can stand for one that is gone, and without it the others would have other numbers.
  await assert.rejects(edited(tabs, remove('Tab')), { message: 'Здесь в коде должен стоять Tab, поэтому убрать его нельзя.' })
  // Where the list only says so itself, it can say another thing.
  const pages = classOf(`  int count = 0;\n\n${BUILD(`    return IndexedStack(index: count, children: <Text>[Text('а'), Text('б')]);`)}`)
  assert.equal(await shownBy(pages, copy('Text')), `IndexedStack(index: count, children: <Widget>[Column(mainAxisSize: MainAxisSize.min, children: [Text('а'), Text('а')]), Text('б')])`)
  assert.equal(await shownBy(pages, remove('Text')), `IndexedStack(index: count, children: <Widget>[const SizedBox.shrink(), Text('б')])`)
})

test('и то, что код держит по именам, остаётся тем же виджетом', async () => {
  const noWrap = { message: 'Здесь в коде может стоять только Tab, поэтому обернуть его нельзя.' }
  const kept = (line, asks = `tabs['а']!`) => classOf(`  final ${line};\n  bool isBig = true;\n\n${BUILD(`    return Column(children: [${asks}]);`)}`)
  for (const code of [
    kept(`tabs = <String, Tab>{'а': Tab(text: 'а')}`),
    kept(`Map<String, Tab> tabs = {'а': Tab(text: 'а')}`),
    kept(`Map<String, Tab> tabs = {if (1 > 0) 'а': Tab(text: 'а')}`),
    kept(`Map<String, List<Tab>> tabs = {'а': [Tab(text: 'а')]}`, `...tabs['а']!`),
    kept('tabs = <Tab>{Tab()}', '...tabs'),
    kept('Set<Tab> tabs = {Tab()}', '...tabs'),
  ]) await assert.rejects(edited(code, wrap('Tab')), noWrap)
  const any = (widget) => kept(`Map<String, Widget> tabs = {'а': ${widget}}`)
  assert.match((await edited(any('Tab()'), wrap('Tab'))).code(PAGE), /Map<String, Widget> tabs = \{'а': Row\(.*children: \[Tab\(\)\]\)\};/)
})

test('виджет, у которого только спрашивают размер, не блок страницы', async () => {
  const lab = await shop({ [PAGE]: pageWith(`Container(height: AppBar(title: Text('а')).preferredSize.height, child: Text('б'))`) })
  assert.deepEqual(Object.values((await lab.project.model()).elements).filter((e) => e.file === PAGE).map((e) => [e.tag, e.shells]), [['Text', ['Container']]])
})

test('список, из которого ушёл последний блок, сам говорит, для чего он, если этого не говорит код вокруг', async () => {
  const menu = `PopupMenuButton<int>(itemBuilder: (context) => items)`
  for (const [line, widget, tag, after] of [
    [`final items = [Text('а')];`, 'Column(children: items)', 'Text', 'final items = <Widget>[];'],
    [`final items = const [Text('а')];`, 'Column(children: items)', 'Text', 'final items = const <Widget>[];'],
    [`final items = [PopupMenuItem(value: 1, child: Text('а'))];`, menu, 'PopupMenuItem', 'final items = <PopupMenuEntry>[];'],
    [`final List<Widget> items = [Text('а')];`, 'Column(children: items)', 'Text', 'final List<Widget> items = [];'],
    [`final items = <Widget>[Text('а')];`, 'Column(children: items)', 'Text', 'final items = <Widget>[];'],
    ['', `Column(children: [Text('а')].toList())`, 'Text', 'Column(children: <Widget>[].toList())'],
    ['', `Column(children: ['а'].expand((one) => [Text(one)]).toList())`, 'Text', 'expand((one) => <Widget>[]).toList()'],
    ['', `Column(children: [...['а'].expand((one) => [Text(one)])])`, 'Text', 'expand((one) => [])'],
    [`items() => [Text('а')];`, 'Column(children: items())', 'Text', 'items() => <Widget>[];'],
    [`List<Widget> items() => [Text('а')];`, 'Column(children: items())', 'Text', 'List<Widget> items() => [];'],
    [`final items = [...[Text('а')], Icon(Icons.home)];`, 'Column(children: items)', 'Text', 'final items = [...<Widget>[], Icon(Icons.home)];'],
    ['', `Column(children: [Text('а')])`, 'Text', 'Column(children: [])'],
  ]) assert.ok((await edited(widget, remove(tag), { before: `    ${line}\n` })).code(PAGE).includes(after), `${line}${widget}`)
})

test('часть прокручиваемой страницы остаётся её частью, а пункт нижней панели стоит только в ней', async () => {
  const page = `CustomScrollView(slivers: [SliverPadding(padding: EdgeInsets.zero, sliver: SliverToBoxAdapter(child: Text('а')))])`
  const two = `SliverMainAxisGroup(slivers: [SliverToBoxAdapter(child: Text('а')), SliverToBoxAdapter(child: Text('а'))])`
  assert.equal(await shownBy(page, copy('SliverToBoxAdapter')), page.replace(`SliverToBoxAdapter(child: Text('а'))`, two))
  assert.match(await shownBy(page, copy('Text')), /sliver: SliverToBoxAdapter\(child: Column\(/)
  // What such a part holds is a block like any other, and that is what comes to stand in something else.
  for (const part of ['SliverPadding', 'SliverToBoxAdapter', 'Text']) assert.equal(await shownBy(page, wrap(part, 0, 'column')), page.replace(`Text('а')`, `Column(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [Text('а')])`))
  await assert.rejects(edited(`CustomScrollView(slivers: [SliverPadding(padding: EdgeInsets.zero, sliver: SliverList(delegate: SliverChildListDelegate([Text('а')])))])`, wrap('SliverPadding')), /Части прокручиваемой страницы в ряд не собрать/)

  const item = (name) => `NavigationDestination(icon: Icon(Icons.home), label: '${name}')`
  const bar = `Column(children: [Text('а'), NavigationBar(destinations: [${item('один')}, ${item('два')}])])`
  await assert.rejects(edited(bar, move('NavigationDestination', 0, (at) => ({ after: at('Text') }))), { message: 'NavigationDestination может стоять только в NavigationBar.' })
  assert.match(await shownBy(bar, move('NavigationDestination', 1, (at) => ({ before: at('NavigationDestination') }))), /два.*один/)
  // The bar stands alone here, and beside it comes something that holds both.
  const shell = `Scaffold(bottomNavigationBar: NavigationBar(destinations: [${item('один')}, ${item('два')}]))`
  await assert.rejects(edited(shell, move('NavigationDestination', 0, (at) => ({ after: at('NavigationBar') }))), { message: 'NavigationDestination может стоять только в NavigationBar.' })
})

test('то же видно и там, где блок стоит отдельно от места, для которого он сделан', async () => {
  const noWrap = (name) => ({ message: `Здесь в коде может стоять только ${name}, поэтому обернуть его нельзя.` })
  const page = (members, body) => `import 'package:flutter/material.dart';\n\nclass Page extends StatelessWidget {\n  const Page({super.key});\n${members}\n  @override\n  Widget build(BuildContext context) {\n${body}\n  }\n}\n`
  const sized = 'виджет с заданной высотой (PreferredSizeWidget)'
  for (const [code, tag, name] of [
    [page(`  Tab get first => Tab(text: 'а');`, `    return TabBar(tabs: [first]);`), 'Tab', 'Tab'],
    [page(`  List<Tab> tabs() {\n    return [Tab(text: 'а')];\n  }`, `    return TabBar(tabs: tabs());`), 'Tab', 'Tab'],
    [page('', `    final names = ['а', 'б'];\n    return TabBar(tabs: names.map<Tab>((name) => Tab(text: name)).toList());`), 'Tab', 'Tab'],
    [page('', `    final bar = AppBar(title: Text('верх'));\n    return Scaffold(appBar: bar, body: Text('низ'));`), 'AppBar', sized],
    [page('', `    final tabs = <Tab>[];\n    tabs.add(Tab(text: 'а'));\n    return TabBar(tabs: tabs);`), 'Tab', 'Tab'],
    // The list of Dart itself says only that it takes whatever is in it.
    [`${page('', `    List<Tab> tabs = [];\n    for (var i = 0; i < 3; i++) tabs.add(Tab(text: 'а'));\n    return TabBar(tabs: tabs);`)}\nclass List<E> {\n  void add(E value) {}\n}\n`, 'Tab', 'Tab'],
    [page('', `    final items = [PopupMenuItem(value: 1, child: Text('а'))];\n    return PopupMenuButton<int>(itemBuilder: (context) => items);`), 'PopupMenuItem', 'PopupMenuEntry'],
    [page(`  final Color? tint = null;\n  factory Page.red() => Page();`, `    return Text('а');`), 'Page', 'Page'],
    [page(`  factory Page.red() {\n    return const Page();\n  }`, `    return Text('а');`), 'Page', 'Page'],
  ]) await assert.rejects(edited(code, wrap(tag)), noWrap(name), code)
  // Nobody says here that it has to be a tab.
  assert.equal(await shownBy(`TabBar(tabs: [Tab(text: 'а')])`, wrap('Tab')), `TabBar(tabs: [Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [Tab(text: 'а')])])`)
  // It has to be there, and nothing else can take its place.
  const files = { 'lib/shell.dart': `import 'package:flutter/material.dart';\n\nclass Shell extends StatelessWidget {\n  const Shell({super.key, required this.bar});\n  final AppBar bar;\n\n  @override\n  Widget build(BuildContext context) => Scaffold(appBar: bar);\n}\n` }
  for (const bar of ['AppBar()', 'isNew ? AppBar() : AppBar(title: Text(\'б\'))']) {
    await assert.rejects(edited(`Column(children: [Shell(bar: ${bar})])`, remove('AppBar'), { files, imports: `import 'shell.dart';\n`, before: '    final isNew = context == null;\n' }), { message: 'Здесь в коде должен стоять AppBar, поэтому убрать его нельзя.' }, bar)
  }
})

test('то, что собирается на экране, постоянным не становится и в начале конструктора', async () => {
  const route = (start, call) => `import 'package:flutter/material.dart';\n\nclass Slide extends PageRouteBuilder {\n  ${start}Slide({this.page}) : super(${call});\n  final Widget? page;\n}\n`
  const wrapped = async (code, tag) => (await edited(code, wrap(tag))).code(PAGE).match(/super\((.*?)\);\n  final/s)[1].replace(/\s+/g, ' ').replace(/, (?=[\])])/g, '').replace(/(?<=[[(]) /g, '')
  const row = (inside) => `Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [${inside}])`
  const moving = `Card(child: Icon(Icons.home, size: animation.value))`
  assert.equal(await wrapped(route('', `transitionsBuilder: (context, animation, second, child) {\n    return ${moving};\n  }`), 'Card'), `transitionsBuilder: (context, animation, second, child) { return ${row(moving)}; }`)
  assert.equal(await wrapped(route('', `page: Text('а')`), 'Text'), `page: ${row(`Text('а')`)}`)
  // What stands there with nothing said about it has to be known before the app runs only where the whole is.
  assert.equal(await wrapped(route('const ', `page: const Text('а')`), 'Text'), `page: const ${row(`Text('а')`)}`)
})

const SOME = `Column(children: [if (count > 0) Text('1'), Text('2'), Card(child: Divider()), Container(child: count > 1 ? Text('4') : null), SizedBox(), ...[Text('5'), Text('6')]])`
const some = { before: '    final int count = 3;\n    final Widget? child = null;\n' }

test('условие идёт за блоком и пишется так, как это может стоять на новом месте', async () => {
  for (const [title, make, after] of [
    ['один из многих становится единственным', move('Text', 0, (at) => ({ into: at('SizedBox') })), `Column(children: [Text('2'), Card(child: Divider()), Container(child: count > 1 ? Text('4') : null), SizedBox(child: count > 0 ? Text('1') : null), ...[Text('5'), Text('6')]])`],
    ['рядом с единственным появляется колонка, а в ней он опять один из многих', move('Text', 0, (at) => ({ after: at('Divider') })), `Column(children: [Text('2'), Card(child: Column(mainAxisSize: MainAxisSize.min, children: [Divider(), if (count > 0) Text('1')])), Container(child: count > 1 ? Text('4') : null), SizedBox(), ...[Text('5'), Text('6')]])`],
    ['единственный становится одним из многих', move('Text', 2, (at) => ({ after: at('Text', 1) })), `Column(children: [if (count > 0) Text('1'), Text('2'), if (count > 1) Text('4'), Card(child: Divider()), Container(), SizedBox(), ...[Text('5'), Text('6')]])`],
    ['и остаётся единственным', move('Text', 2, (at) => ({ into: at('SizedBox') })), `Column(children: [if (count > 0) Text('1'), Text('2'), Card(child: Divider()), Container(), SizedBox(child: count > 1 ? Text('4') : null), ...[Text('5'), Text('6')]])`],
    ['копия показывается тогда же', copy('Text', 2), `Column(children: [if (count > 0) Text('1'), Text('2'), Card(child: Divider()), Container(child: count > 1 ? Column(mainAxisSize: MainAxisSize.min, children: [Text('4'), Text('4')]) : null), SizedBox(), ...[Text('5'), Text('6')]])`],
    ['а сосед показывается всегда', move('Text', 1, (at) => ({ after: at('Text', 2) })), `Column(children: [if (count > 0) Text('1'), Card(child: Divider()), Container(child: Column(mainAxisSize: MainAxisSize.min, children: [if (count > 1) Text('4'), Text('2')])), SizedBox(), ...[Text('5'), Text('6')]])`],
  ]) assert.equal(await shownBy(SOME, make, some), after, title)
  // Words that stand in the middle of a page are one block with that, and what comes beside them comes beside the whole.
  assert.equal(await shownBy(`Column(children: [Center(child: Text('а')), if (count > 0) Text('1')])`, move('Text', 1, (at) => ({ before: at('Text') })), some), `Column(children: [if (count > 0) Text('1'), Center(child: Text('а'))])`)
})

test('чего может не быть, то в списке стоит под условием', async () => {
  const files = { 'lib/item.dart': `import 'package:flutter/material.dart';\n\ntypedef MarkBuilder = Widget? Function(BuildContext context);\n\nclass Item {\n  const Item({this.badge, required this.title, required this.mark, required this.face, this.more = const {}, this.next});\n  final MarkBuilder mark;\n  final Widget Function(BuildContext context) face;\n  final Widget? badge;\n  final Widget title;\n  final Map<String, Widget> more;\n  final Item? next;\n  Widget card(BuildContext context) => title;\n  Widget? stamp(BuildContext context) => badge;\n}\n` }
  const page = (value) => `import 'package:flutter/material.dart';\n\nimport 'item.dart';\n\nclass Page extends StatelessWidget {\n  const Page({super.key, required this.item, required this.items, this.child});\n  final Item item;\n  final List<Item> items;\n  final Widget? child;\n\n  @override\n  Widget build(BuildContext context) {\n    final Widget? own = child;\n    return Column(children: [Center(child: ${value}), Text('а')]);\n  }\n}\n`
  for (const [value, inside] of [
    // Dart follows what is said of a name that only this function has, and not of what others may change.
    ['own', 'if (own != null) own'],
    ['child', 'if (child != null) child!'],
    ['item.badge', 'if (item.badge != null) item.badge!'],
    ['items[0].badge', 'if (items[0].badge != null) items[0].badge!'],
    ['item.title', 'item.title'],
    ["item.more['а']", "item.more['а'] ?? const SizedBox.shrink()"],
    ['item.card(context)', 'item.card(context)'],
    ['item.stamp(context)', 'item.stamp(context) ?? const SizedBox.shrink()'],
    // So it is with a function that somebody has told.
    ['item.mark(context)', 'item.mark(context) ?? const SizedBox.shrink()'],
    ['item.face(context)', 'item.face(context)'],
    // Without the next one nothing is left of all that comes behind it, however sure that is by itself.
    ['item.next?.card(context)', 'item.next?.card(context) ?? const SizedBox.shrink()'],
    ['item.next?.title', 'item.next?.title ?? const SizedBox.shrink()'],
    ['item.next?.next!.title', 'item.next?.next!.title ?? const SizedBox.shrink()'],
    ['(item.next?.next)!.title', '(item.next?.next)!.title'],
  ]) assert.equal(await shownBy(page(value), move('Text', 0, (at) => ({ into: at('Center') })), { files }), `Column(children: [Center(child: Column(mainAxisSize: MainAxisSize.min, children: [${inside}, Text('а')]))])`, value)
  // A builder tells no types, and may be handed no child.
  const built = (code) => page(`AnimatedBuilder(animation: null, builder: (context, child) => Center(child: ${code}), child: Icon(Icons.home))`)
  assert.match((await edited(built('child'), (at) => ({ type: 'insert', block: 'text', place: { into: at('Center', 1) } }), { files })).code(PAGE), /children: \[\s*if \(child != null\) child,\s*const Text\('Текст'\),/)
  // Nor does one that a method of an own class takes, or of the class that this is made of.
  const swipe = `import 'package:flutter/material.dart';\n\nclass Base {\n  Widget above({required Widget Function(double by, Widget? child) builder, Widget? child}) => builder(1, child);\n}\n\nclass Swipe extends Base {\n  Widget listen({required Widget Function(double by, Widget? child) builder, Widget? child}) => builder(1, child);\n}\n`
  for (const way of ['listen', 'above']) {
    const own = await edited(`Container(child: swipe.${way}(builder: (by, child) => Center(child: child), child: Icon(Icons.home)))`, (at) => ({ type: 'insert', block: 'text', place: { into: at('Center') } }), { files: { 'lib/swipe.dart': swipe }, imports: "import 'swipe.dart';", before: '    final swipe = Swipe();\n' })
    assert.match(own.code(PAGE), /children: \[\s*if \(child != null\) Flexible\(child: child\),\s*const Text\('Текст'\),/, way)
  }
  // So does a copy of it, which is one of two then.
  const either = '(item.badge != null ? item.badge : Icon(Icons.home)) ?? const SizedBox.shrink()'
  assert.equal(await shownBy(page('item.badge != null ? item.badge : Icon(Icons.home)'), copy('Icon'), { files }), `Column(children: [Center(child: Column(mainAxisSize: MainAxisSize.min, children: [${either}, ${either}])), Text('а')])`)
})

const classOf = (members, { before = '', name = 'Page' } = {}) => `import 'package:flutter/material.dart';\n${before}\nclass ${name} extends StatefulWidget {\n  const ${name}({super.key});\n\n  @override\n  State<${name}> createState() => _${name}State();\n}\n\nclass _${name}State extends State<${name}> {\n${members}\n}\n`
const BUILD = (body) => `  @override\n  Widget build(BuildContext context) {\n${body}\n  }`

test('блок не уходит туда, где нет того, что он берёт у кода вокруг', async () => {
  // The number of a thing in a list is a name like others.
  await assert.rejects(edited(`Column(children: [Text('а'), ListView.builder(itemCount: 3, itemBuilder: (context, index) => Center(child: Text(names[index])))])`, move('Text', 1, (at) => ({ before: at('Text') })), { before: `    final names = ['а', 'б'];\n` }), LACKS)
  // A variable has no value before it is given one.
  const later = `    Widget tabs;\n    final row = Row(children: [Text('а')]);\n    if (context == null) {\n      tabs = Text('б');\n    } else {\n      tabs = Text('в');\n    }\n    return Column(children: [row, Center(child: tabs)]);`
  await assert.rejects(edited(classOf(BUILD(later)), move('Center', 0, (at) => ({ into: at('Row') }))), LACKS)
  // `query` comes from the class that this one is made of, and that one is not here.
  const search = `import 'package:flutter/material.dart';\nimport 'search.dart';\n\nclass Search extends SearchPage {\n  @override\n  Widget build(BuildContext context) => Column(children: [Text(query)]);\n}\n\nclass Page extends StatelessWidget {\n  const Page({super.key});\n\n  @override\n  Widget build(BuildContext context) => Row(children: [Text('а')]);\n}\n`
  const files = { 'lib/search.dart': `import 'package:flutter/material.dart';\n\nabstract class SearchPage extends StatelessWidget {\n  String get query => '';\n}\n` }
  await assert.rejects(edited(search, move('Text', 0, (at) => ({ into: at('Row') })), { files }), LACKS)
  // What is once for the whole class knows nothing of the thing itself.
  const once = classOf(`  int count = 0;\n  static Widget get head => Row(children: [Text('а')]);\n\n${BUILD(`    return Column(children: [head, Text('$count'), Text('б', style: Theme.of(context).textTheme.bodyLarge)]);`)}`)
  await assert.rejects(edited(once, move('Text', 1, (at) => ({ into: at('Row') }))), LACKS)
  // One who is asked each time can be told of the theme, and what is made only once cannot.
  const head = `Row(children: [Text('а'), Text('б', style: Theme.of(context).textTheme.bodyLarge)])`
  assert.match((await edited(once, move('Text', 2, (at) => ({ into: at('Row') })))).code(PAGE), new RegExp(`static Widget head\\(BuildContext context\\) => ${head.replace(/[.()[\]]/g, '\\$&')};[^]*children: \\[head\\(context\\), `))
  const kept = once.replace('static Widget get head =>', 'static final Widget head =')
  await assert.rejects(edited(kept, move('Text', 2, (at) => ({ into: at('Row') }))), LACKS)
  await assert.rejects(edited(kept, dress('Text', { '/typo': 'textstyle-bodyLarge' })), { message: 'Здесь код не знает темы приложения. Выберите цвет или стиль, который не из неё.' })
  // What a class has for itself is out of reach in another file, even with the name of the class before it.
  const shelf = `import 'package:flutter/material.dart';\n\nclass Shelf {\n  static const _title = 'а';\n  static const word = 'б';\n}\n\nclass Page extends StatelessWidget {\n  const Page({super.key});\n\n  @override\n  Widget build(BuildContext context) => Column(children: [Text(Shelf._title), Text(Shelf.word), Text('в')]);\n}\n`
  const other = { files: { 'lib/other.dart': pageWith(`Row(children: [Text('г')])`) } }
  const away = (nth) => (at, lab) => ({ type: 'move', id: at('Text', nth), place: { into: lab.at('lib/other.dart', 'Row') } })
  await assert.rejects(edited(shelf, away(0), other), LACKS)
  assert.match((await edited(shelf, away(1), other)).code('lib/other.dart'), /import 'trial\.dart';[^]*Text\('г'\), const Text\(Shelf\.word\)/)
  assert.match((await edited(shelf, move('Text', 0, (at) => ({ after: at('Text', 2) })))).code(PAGE), /Text\('в'\), Text\(Shelf\._title\)/)
})

test('блок не уходит из-под условия, которое говорит, что его данные есть', async () => {
  const page = (made, asked, inner) => classOf(BUILD(`    final ${made};\n    if (${asked}) {\n      return Column(children: [${inner}]);\n    }\n    return Row(children: [Text('а')]);`))
  const out = move('Center', 0, (at) => ({ into: at('Row') }))
  const word = (inner) => edited(page('word = DateTime.now().hour > 9 ? \'б\' : null', 'word != null', `Center(child: Text(${inner}))`), out)
  const lost = { message: 'Этот блок виден, только когда есть word, а здесь этого никто не проверяет.' }
  for (const inner of ['word', "'${word.length}'"]) await assert.rejects(word(inner), lost)
  // A string takes nothing for a word too, and a list without things is a list.
  assert.match((await word("'$word'")).code(PAGE), /Row\(children: \[Text\('а'\), Center\(child: Text\('\$word'\)\)\]\)/)
  const names = await edited(page('names = [Text(DateTime.now().toString())]', 'names.isNotEmpty', 'Center(child: Column(children: names))'), out)
  assert.match(names.code(PAGE), /Row\(children: \[Text\('а'\), Center\(child: Column\(children: names\)\)\]\)/)
})

test('если уходит блок, который говорил, что значение есть, это говорит следующий', async () => {
  const before = `    final l10n = Words.of(context);\n`
  const files = { 'lib/words.dart': `class Words {\n  static Words? of(Object context) => null;\n  String get title => '';\n  String get text => '';\n}\n` }
  const imports = `import 'words.dart';\n`
  const two = `Column(children: [Text(l10n!.title), Text(l10n.text), Text(l10n.title)])`
  assert.equal(await shownBy(two, remove('Text'), { before, files, imports }), 'Column(children: [Text(l10n!.text), Text(l10n.title)])')
  assert.equal(await shownBy(two, move('Text', 1, (at) => ({ before: at('Text') })), { before, files, imports }), 'Column(children: [Text(l10n!.text), Text(l10n!.title), Text(l10n.title)])')
  assert.equal(await shownBy(two, remove('Text', 2), { before, files, imports }), 'Column(children: [Text(l10n!.title), Text(l10n.text)])')
  // What takes nothing that may be missing needs it too, and what does not mind stays as it is.
  const cards = { before: `    final word = Words.word(context);\n`, files: { 'lib/words.dart': `class Words {\n  static String? word(Object context) => null;\n}\n`, 'lib/note.dart': `import 'package:flutter/material.dart';\n\nclass Note extends StatelessWidget {\n  const Note({super.key, this.word});\n  final String? word;\n\n  @override\n  Widget build(BuildContext context) => Text(word ?? '');\n}\n` }, imports: `import 'note.dart';\n${imports}` }
  assert.equal(await shownBy(`Column(children: [Text(word!), Note(word: word), Center(child: Text(word))])`, remove('Text'), cards), 'Column(children: [Note(word: word), Center(child: Text(word!))])')
  // Behind a condition it is known already, and functions of a page may have the same name for other things.
  const fields = `Column(children: [Field(check: (String? value) => name = value!), Row(children: [Field(check: (String? value) => value == null || value.isEmpty ? '' : null)])])`
  const more = { before: `    var name = '';\n`, files: { 'lib/field.dart': `import 'package:flutter/material.dart';\n\nclass Field extends StatelessWidget {\n  const Field({super.key, required this.check});\n  final Object? Function(String? value) check;\n}\n` }, imports: `import 'field.dart';\n` }
  assert.equal(await shownBy(fields, move('Field', 1, (at) => ({ before: at('Field') })), more), `Column(children: [Field(check: (String? value) => value == null || value.isEmpty ? '' : null), Field(check: (String? value) => name = value!), Row(children: [])])`)
})

test('два компонента с одним именем не путаются, и лишнее из файла с другими именами не берётся', async () => {
  const card = (text, more = '') => `import 'package:flutter/material.dart';\n\nclass Badge extends StatelessWidget {\n  const Badge({super.key});\n\n  @override\n  Widget build(BuildContext context) => Text('${text}');\n}\n${more}`
  const own = card('свой').replace(/\bBadge\b/g, 'Mark')
  const files = { 'lib/a/badge.dart': card('а'), 'lib/b/badge.dart': card('б', '\nclass Note extends StatelessWidget {\n  const Note({super.key});\n\n  @override\n  Widget build(BuildContext context) => Text(\'\');\n}\n'), 'lib/mark.dart': own }
  const insert = (name) => (at, lab) => ({ type: 'insert', place: { after: at('Text') }, componentKey: Object.entries(lab.keys).find(([key]) => key === name)[1] })
  const lab = await shop({ [PAGE]: pageWith(`Column(children: [Text('а'), Badge()])`, { imports: `import 'a/badge.dart';\n` }), ...files })
  lab.keys = { 'б': 'lib/b/badge.dart#Badge', 'заметка': 'lib/b/badge.dart#Note' }
  await lab.project.stage(insert('б')((tag) => lab.at(PAGE, tag), lab), 'вставка')
  const code = lab.code(PAGE)
  // The other one comes with a word before it, and the line that brings it stays when the file is written.
  assert.match(code, /import 'b\/badge\.dart' as (\w+);/)
  const [, as] = code.match(/import 'b\/badge\.dart' as (\w+);/)
  assert.match(code, new RegExp(`Text\\('а'\\),\\s*(const )?${as}\\.Badge\\(\\)`))
  await lab.project.stage(insert('заметка')((tag) => lab.at(PAGE, tag), lab), 'вставка')
  assert.match(lab.code(PAGE), /Note\(\)/)

  // From a file that has a `Badge` too only the note is taken.
  const other = await shop({ [PAGE]: pageWith(`Column(children: [Text('а'), Badge()])`, { imports: `import 'a/badge.dart';\n` }), ...files })
  await other.project.stage({ type: 'insert', place: { after: other.at(PAGE, 'Text') }, componentKey: 'lib/b/badge.dart#Note' }, 'вставка')
  assert.match(other.code(PAGE), /import 'b\/badge\.dart' show Note;/)
})

test('правка, с которой виджет перестаёт работать, не делается', async () => {
  const stops = (name) => ({ message: `С этой правкой ${name} перестанет работать, поэтому она не сделана.` })
  const tabs = `TabBar(tabs: [Tab(icon: Icon(Icons.home)), Tab(text: 'а', icon: Icon(Icons.star))])`
  await assert.rejects(edited(tabs, remove('Icon')), stops('Tab'))
  assert.equal(await shownBy(tabs, remove('Icon', 1)), `TabBar(tabs: [Tab(icon: Icon(Icons.home)), Tab(text: 'а')])`)
  // Words and something of its own do not go together in it.
  await assert.rejects(edited(tabs, (at) => ({ type: 'insert', place: { into: at('Tab', 1) }, block: 'text' })), stops('Tab'))
  await assert.rejects(edited(`Column(children: [Section(children: [Text('а')])])`, remove('Text')), stops('Section'))
  assert.equal(await shownBy(`Column(children: [Section(children: [Text('а')], header: Text('б'))])`, remove('Text')), `Column(children: [Section(children: [], header: Text('б'))])`)
  // A grid cannot do without the number of its columns, and what tells it that takes no less.
  const grid = (told) => `GridView.builder(gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(${told}), itemBuilder: (context, index) => Text('а'))`
  await assert.rejects(edited(grid('crossAxisCount: 2, mainAxisSpacing: 8'), dress('GridView.builder', { '/cols': null })), { message: 'Без этого виджет не работает. Можно задать другое значение, а убрать нельзя.' })
  assert.equal(await shownBy(grid('crossAxisCount: 2, mainAxisSpacing: 8'), dress('GridView.builder', { '/cols': 'grid-cols-3', '/gapY': null })), grid('crossAxisCount: 3'))
  // Nobody can tell how long this list will be.
  assert.equal(await shownBy(`Column(children: [Section(children: [Text('а'), for (final name in names) Icon(name)])])`, remove('Text'), { before: '    final names = [Icons.home];\n' }), 'Column(children: [Section(children: [for (final name in names) Icon(name)])])')
})

test('что считают до запуска, то не может быть постоянным', async () => {
  const page = `Column(children: [const Center(child: Row(children: [Text('а')])), Section(children: const [Text('б')])])`
  // `const` leaves the row, because the section cannot stand in it with that.
  assert.equal(await shownBy(page, move('Section', 0, (at) => ({ after: at('Text') }))), `Column(children: [Center(child: Row(children: [const Text('а'), Section(children: const [Text('б')])]))])`)
  assert.equal(await shownBy(`Column(children: [const Center(child: Row(children: [Text('а')])), Section(header: const Text('б'))])`, move('Section', 0, (at) => ({ after: at('Text') }))), `Column(children: [const Center(child: Row(children: [Text('а'), Section(header: Text('б'))]))])`)
})

test('в коде до Dart 3 ряд собирается только на экране, и вокруг него ничего постоянного нет', async () => {
  const page = `const Center(child: Padding(padding: EdgeInsets.all(8), child: Text('а')))`
  const padded = (words) => `Padding(padding: EdgeInsets.all(8), child: ${words})`
  const row = (inside) => `Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: ${inside})`
  const now = (lab) => lab.code(PAGE).match(/return (.*);\n/s)[1].replace(/\s*\n\s*/g, ' ').replace(/([([]) /g, '$1').replace(/,? ([)\]])/g, '$1')
  const config = (await shop()).onDisk('.dart_tool/package_config.json')
  const files = { '.dart_tool/package_config.json': config.replace(/("name":"shop".*"languageVersion":")3\.8/, '$12.19') }
  // The row takes the place in the middle over, and the words keep the room around them.
  const wrapped = `const Center(child: ${row(`[${padded(`Text('а')`)}]`)})`
  assert.equal(now(await edited(page, wrap('Text'))), wrapped)
  const free = `Center(child: ${row(`const [${padded(`Text('а')`)}]`)})`
  assert.equal(now(await edited(page, wrap('Text'), { files })), free)
  // A file may say that of itself, and the other way round as well.
  assert.equal(now(await edited(`// @dart=2.19\n${pageWith(page)}`, wrap('Text'))), free)
  assert.equal(now(await edited(`// @dart=3.0\n${pageWith(page)}`, wrap('Text'), { files })), wrapped)
  // A row may have another name, and more than one of them may come.
  const line = `class Line extends Flex {\n  const Line({super.key, super.children}) : super(crossAxisAlignment: CrossAxisAlignment.start);\n}\n`
  const inside = (at) => ({ type: 'insert', place: { after: at('Text') }, componentKey: 'lib/line.dart#Line' })
  const lined = { files: { ...files, 'lib/line.dart': `import 'package:flutter/material.dart';\n\n${line}` } }
  assert.match(now(await edited(page, [wrap('Text'), inside], lined)), /^Center\(child: Row\([^()]*children: \[const Padding\(padding: EdgeInsets\.all\(8\), child: Text\('а'\)\), Line\(children: const \[Text\('Текст'\)\]\)\]\)\)$/)
  // What has to be known before the app runs cannot have one.
  const loader = (empty) => `import 'package:flutter/material.dart';\n\nclass Loader extends StatelessWidget {\n  const Loader({super.key, this.empty = ${empty}});\n  final Widget empty;\n  static const none = Center(child: Icon(Icons.home));\n\n  @override\n  Widget build(BuildContext context) => Center(child: empty);\n}\n`
  await assert.rejects(edited(loader(`const Text('а')`), wrap('Text'), { files }), { message: /^В этом месте кода может стоять только то, что известно ещё до запуска приложения/ })
  await assert.rejects(edited(loader(`const Text('а')`), wrap('Icon'), { files }), { message: /^Этот блок в коде один на всё приложение/ })
})

test('значение по умолчанию остаётся известным до запуска и с обёрткой', async () => {
  const loader = (empty, badges = "const [Text('в')]") => `import 'package:flutter/material.dart';\n\nclass Loader extends StatelessWidget {\n  const Loader({super.key, this.empty = ${empty}, this.badges = ${badges}});\n  final Widget empty;\n  final List<Widget> badges;\n\n  @override\n  Widget build(BuildContext context) => Column(children: [empty, ...badges]);\n}\n`
  const put = async (code, makes) => (await edited(code, makes)).code(PAGE)
  // Nothing around it says `const` there, so it has to say that itself.
  assert.equal(await put(loader("const Text('а')"), wrap('Text', 0, 'column')), loader("const Column(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [Text('а')])").replace("material.dart';\n", "material.dart';\n\nimport 'theme/colors.dart';\n"))
  assert.equal(await put(loader("const Center(child: Text('а'))"), remove('Text')), loader('const Center()'))
  assert.equal(await put(loader('const Center()'), copy('Text')), loader('const Center()', "const [Text('в'), Text('в')]"))
  // A box is made by the app each time anew.
  for (const nth of [0, 1]) await assert.rejects(put(loader("const Text('а')"), wrap('Text', nth, 'box')), { message: /^В этом месте кода может стоять только то, что известно ещё до запуска приложения/ })
})

test('поле виджета, который сам постоянен, остаётся известным до запуска', async () => {
  const tabs = (constructor, pages, empty) => `import 'package:flutter/material.dart';\n\nclass Tabs extends StatelessWidget {\n  ${constructor}Tabs({super.key});\n  final List<Widget> pages = ${pages};\n  final Widget empty = ${empty};\n\n  @override\n  Widget build(BuildContext context) => Column(children: [...pages, empty]);\n}\n`
  const put = async (constructor, makes) => (await edited(tabs(constructor, "const [Text('а'), Text('б')]", "const Text('в')"), makes)).code(PAGE)
  const only = { message: /^В этом месте кода может стоять только то, что известно ещё до запуска приложения/ }
  // A box is made by the app each time anew, and a widget that is made once for the whole app cannot have one from the start.
  for (const nth of [0, 2]) await assert.rejects(put('const ', wrap('Text', nth, 'box')), only)
  await assert.rejects(put('const ', dress('Text', { '/maxW': 'max-w-120' }, 2)), only)
  assert.equal(await put('const ', dress('Text', { '/opacity': 'opacity-50' }, 2)), tabs('const ', "const [Text('а'), Text('б')]", "const Opacity(opacity: 0.5, child: Text('в'))"))
  assert.equal(await put('', dress('Text', { '/maxW': 'max-w-120' }, 2)), tabs('', "const [Text('а'), Text('б')]", "ConstrainedBox(constraints: const BoxConstraints(maxWidth: 120), child: const Text('в'))"))
  assert.match(await put('', wrap('Text', 0, 'box')), /pages = \[Container\([^[\]]*child: const Text\('а'\),\s*\), const Text\('б'\)\];/)
})

test('компонент, который сам делит место в ряду или лежит поверх, остаётся там, где это что-то значит', async () => {
  const component = (name, root) => `class ${name} extends StatelessWidget {\n  const ${name}({super.key});\n\n  @override\n  Widget build(BuildContext context) => ${root};\n}\n`
  const files = { 'lib/shares.dart': `import 'package:flutter/material.dart';\n\n${component('Share', "const Expanded(child: Text('доля'))")}\n${component('More', 'const Share()')}\n${component('Seal', "const Positioned(right: 0, child: Text('печать'))")}` }
  const page = `Column(children: [Row(children: [More(), Text('а')]), Stack(children: [Seal(), Text('б')]), Card(child: Column(children: [Text('в')]))])`
  const put = async (makes) => (await shownBy(page, makes, { files, imports: `import 'shares.dart';\n` })).replaceAll(/\s+/g, ' ')

  const held = (name) => ({ message: `${name} сам решает, где ему стоять среди соседей, поэтому обернуть его нельзя. Откройте его и оберните то, что внутри.` })
  for (const name of ['More', 'Seal']) for (const direction of ['box', 'column']) await assert.rejects(put(wrap(name, 0, direction)), held(name))
  assert.match(await put(wrap('More')), /Row\(children: \[Expanded\(child: Row\([^()]*children: \[More\(\)\]\)\), Text\('а'\)\]\)/)

  const onlyIn = { More: { message: 'More делит место со своими соседями, поэтому стоять может только в ряду или в колонке.' }, Seal: { message: 'Seal встаёт поверх других блоков на своё место, поэтому стоять может только в слоях.' } }
  await assert.rejects(put(move('More', 0, (at) => ({ after: at('Text', 1) }))), onlyIn.More)
  await assert.rejects(put(move('Seal', 0, (at) => ({ after: at('Text', 0) }))), onlyIn.Seal)
  await assert.rejects(put(move('Seal', 0, (at) => ({ after: at('Text', 2) }))), onlyIn.Seal)
  assert.match(await put(copy('Seal')), /Stack\(children: \[Seal\(\), Seal\(\), Text\('б'\)\]\)/)
  assert.match(await put(move('More', 0, (at) => ({ after: at('Text', 0) }))), /Row\(children: \[Text\('а'\), More\(\)\]\)/)
  // Nothing else can be put around it either.
  await assert.rejects(put(dress('More', { '/h': 'h-40' })), { message: 'Во Flutter у этого виджета такого вида нет.' })
})

test('копия не повторяет const, который уже сказан вокруг обеих', async () => {
  const both = (one, other = one) => `Column(mainAxisSize: MainAxisSize.min, children: [${one}, ${other}])`
  assert.equal(await shownBy(`Center(child: const Text('а'))`, copy('Text')), `Center(child: const ${both(`Text('а')`)})`)
  assert.equal(await shownBy(`Center(child: const Padding(padding: EdgeInsets.all(8), child: Text('а')))`, copy('Padding')), `Center(child: const ${both(`Padding(padding: EdgeInsets.all(8), child: Text('а'))`)})`)
  assert.equal(await shownBy(`Center(child: Padding(padding: const EdgeInsets.all(8), child: Text('а')))`, copy('Padding')), `Center(child: ${both(`Padding(padding: const EdgeInsets.all(8), child: Text('а'))`)})`)
  assert.equal(await shownBy(`const Center(child: Text('а'))`, copy('Text')), `const Center(child: ${both(`Text('а')`)})`)
})

test('строка постоянна, только пока в ней слова и числа', async () => {
  const before = `    const names = ['а'], count = 3, wide = AppSpacing.md;\n`
  const put = (words) => shownBy(`Column(children: [const Center(child: Row(children: [Text('а')])), Text(${words})])`, move('Text', 1, (at) => ({ after: at('Text') })), { before, imports: `import 'theme/colors.dart';\n` })
  for (const words of ["'всего $count'", "'${wide * 2} и ${-count}'", "'${count > 2 ? 'много' : 'мало'}'", "'${AppSpacing.md}'", "'${names == null}'"]) assert.equal(await put(words), `Column(children: [const Center(child: Row(children: [Text('а'), Text(${words})]))])`)
  for (const words of ["'все: $names'", "'${Axis.vertical}'", "'${count > 2 ? names : 'мало'}'"]) assert.equal(await put(words), `Column(children: [Center(child: Row(children: [const Text('а'), Text(${words})]))])`)
})

test('там, где стиль нужен обязательно, код говорит, что он есть', async () => {
  const styled = `DefaultTextStyle(style: TextStyle(fontSize: 14), child: Text('а'))`
  const lab = async (widget, changes) => shownBy(widget, dress('DefaultTextStyle', changes))
  assert.equal(await lab(styled, { '/typo': 'textstyle-bodyLarge' }), `DefaultTextStyle(style: Theme.of(context).textTheme.bodyLarge!.copyWith(fontSize: 14), child: Text('а'))`)
  // One with a name was there for sure, and the code may count on that: `title.fontSize!`.
  const letters = 'Theme.of(context).textTheme'
  for (const [type, style, after] of [
    ['final', `${letters}.bodyMedium!.copyWith(fontSize: size)`, `${letters}.bodyLarge!.copyWith(fontSize: size)`],
    ['final', 'TextStyle(fontSize: size)', `${letters}.bodyLarge!.copyWith(fontSize: size)`],
    ['final', 'boldText.copyWith(fontSize: size)', `${letters}.bodyLarge!.copyWith(fontSize: size)`],
    ['final TextStyle?', 'boldText.copyWith(fontSize: size)', `${letters}.bodyLarge?.copyWith(fontSize: size)`],
    ['final', `${letters}.bodyMedium?.copyWith(fontSize: size)`, `${letters}.bodyLarge?.copyWith(fontSize: size)`],
  ]) {
    const own = await edited(`Column(children: [Text('а', style: title), SizedBox(height: title.fontSize)])`, dress('Text', { '/typo': 'textstyle-bodyLarge' }), { before: `    final size = MediaQuery.of(context).size.width - 20;\n    ${type} title = ${style};\n`, files: { 'lib/bold.dart': `import 'package:flutter/material.dart';\n\nfinal boldText = make();\nTextStyle make() => TextStyle(fontSize: 14);\n` }, imports: `import 'bold.dart';\n` })
    assert.equal(own.code(PAGE).match(/ title = (.*);/)[1], after, `${type} ${style}`)
  }
  // In a text it may be missing, and then the one from around it stays.
  assert.equal(await shownBy(`Text('а')`, dress('Text', { '/typo': 'textstyle-bodyLarge' })), `Text('а', style: Theme.of(context).textTheme.bodyLarge)`)
  assert.equal(await shownBy(`Text('а', style: Theme.of(context).primaryTextTheme.bodyLarge)`, dress('Text', { '/weight': 'font-bold' })), `Text('а', style: Theme.of(context).primaryTextTheme.bodyLarge?.copyWith(fontWeight: FontWeight.bold))`)
  // So it is with one that the app sets as it starts.
  const files = { 'lib/letters.dart': `import 'package:flutter/material.dart';\n\nTextStyle? quiet;\n\nclass Letters {\n  static TextStyle? title;\n  static TextStyle body = const TextStyle(fontSize: 14);\n  static init() => title = const TextStyle(fontSize: 24);\n}\n` }
  for (const [style, sign] of [['Letters.title', '?'], ['quiet', '?'], ['Letters.body', '']]) assert.equal(await shownBy(`Text('а', style: ${style})`, dress('Text', { '/weight': 'font-bold' }), { files, imports: `import 'letters.dart';\n` }), `Text('а', style: ${style}${sign}.copyWith(fontWeight: FontWeight.bold))`)
})

test('отступ, который обязан быть, без размеров остаётся отступом того же вида', async () => {
  const files = { 'lib/frame.dart': `import 'package:flutter/material.dart';\n\nclass Frame extends StatelessWidget {\n  const Frame({super.key, required this.padding, required this.child});\n  final EdgeInsetsDirectional padding;\n  final Widget child;\n\n  @override\n  Widget build(BuildContext context) => Container(padding: padding, child: child);\n}\n` }
  const frame = `Frame(padding: EdgeInsetsDirectional.only(start: 8), child: Text('а'))`
  assert.equal(await shownBy(frame, dress('Frame', { '/pl': null }), { files, imports: `import 'frame.dart';\n` }), `Frame(padding: EdgeInsetsDirectional.zero, child: Text('а'))`)
})

test('с правкой приходит и файл, из которого взята константа', async () => {
  const plain = pageWith(`Container(child: Text('а'))`).replace('material.dart', 'widgets.dart')
  const code = (await edited(plain, dress('Container', { '/shadow': 'shadow-4' }))).code(PAGE)
  assert.match(code, /boxShadow: kElevationToShadow\[4\]/)
  assert.match(code, /^import 'package:flutter\/material\.dart';$/m)
})

test('скопированные блоки с данными своего экрана встают подряд, а в чужом списке их данных нет', async () => {
  const page = (body) => `import 'package:flutter/material.dart';\n\nclass Page extends StatelessWidget {\n  const Page({super.key, required this.titles});\n  final List<String> titles;\n\n  @override\n  Widget build(BuildContext context) {\n${body}\n  }\n}\n`
  /** Copies blocks and puts them elsewhere, after an edit that comes between. */
  const pasted = async (body, tags, place, between) => {
    const lab = await shop({ [PAGE]: page(body) })
    const at = (tag, nth = 0) => lab.at(PAGE, tag, nth)
    lab.project.copy(tags.map((tag) => at(...[tag].flat())), 'clip')
    if (between) await lab.project.stage(between(at), 'правка')
    await lab.project.paste(place(at), 'clip', 'блоки')
    return lab.code(PAGE).slice(page(body).indexOf(body), -'\n  }\n}\n'.length)
  }
  const plain = `    final first = titles.first;\n    return Column(children: [Text(first), Card(child: Text(titles[1])), Divider()]);`
  // The second of them stands beside the first one, and that was not there when they were copied.
  assert.equal(await pasted(plain, ['Text', 'Card'], (at) => ({ after: at('Divider') })), plain.replace('Divider()', 'Divider(), Text(first), Card(child: Text(titles[1]))'))

  const lists = `    return Column(children: [ListView.builder(itemCount: titles.length, itemBuilder: (context, index) => Column(children: [Text(titles[index]), Divider()])), ListView.builder(itemCount: 3, itemBuilder: (context, index) => Card())]);`
  const both = lists.replace('Divider()', 'Divider(), Text(titles[index]), Text(titles[index])')
  assert.equal(await pasted(lists, ['Text', 'Text'], (at) => ({ after: at('Divider') })), both)
  // It is the same list also when it has got another look by then.
  assert.equal(await pasted(lists, ['Text', 'Text'], (at) => ({ after: at('Divider') }), (at) => ({ type: 'class', target: at('ListView.builder'), changes: { '/p': 'p-3' } })), both.replace(')), ListView', '), padding: const EdgeInsets.all(3)), ListView'))
  await assert.rejects(pasted(lists, ['Text'], (at) => ({ after: at('Card') })), LACKS)

  const loops = `    return Column(children: [for (final title in titles) Column(children: [Text(title), Divider()]), ...titles.map((title) => Card(child: Text(title)))]);`
  assert.equal(await pasted(loops, ['Text', 'Text'], (at) => ({ after: at('Divider') })), loops.replace('Divider()', 'Divider(), Text(title), Text(title)'))
  await assert.rejects(pasted(loops, ['Text'], (at) => ({ into: at('Card') })), LACKS)
})

test('страницу приложения со своего места не убрать, и видно, в чём открываются все страницы', async () => {
  const APP = 'lib/app.dart'
  const lab = await shop({
    [APP]: `import 'package:flutter/material.dart';

import 'pages/home_page.dart';

void main() => runApp(Padding(padding: EdgeInsets.all(8), child: MyApp()));

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) => Container(
        child: MaterialApp(home: SizedBox(width: 400, child: SafeArea(child: HomePage()))),
      );
}

class Hello extends StatelessWidget {
  const Hello({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(home: Center(child: Text('Привет')));
}

void open(BuildContext context) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => Stack(children: [HomePage(), Align(child: HomePage())])));
Object second() => MaterialPage(child: SafeArea(child: HomePage()));
void ask(BuildContext context) => showDialog(context: context, builder: (_) => Card(child: HomePage()));
`,
  })
  const { elements } = await lab.project.model()
  const own = Object.values(elements).filter((el) => el.file === APP)
  const told = (name) => own.filter((el) => el[name]).map((el) => el.tag).join(' ')
  assert.equal(told('pages'), 'MyApp MaterialApp MaterialApp')
  assert.equal(told('page'), 'HomePage Stack HomePage')
  assert.ok(own.every((el) => !(el.page && el.moves)))
  const ids = own.map(({ tag, id }) => [tag, id])
  const at = (tag, nth = 0) => ids.filter(([one]) => one === tag)[nth][1]
  const out = async (edit) => {
    lab.project.load({ edits: [], sources: {} })
    await lab.project.stage(edit)
    return lab.code(APP)
  }
  const stays = { message: 'Это основа страницы или компонента, отдельно её не взять.' }
  for (const id of [at('MyApp'), at('HomePage'), at('Stack')]) {
    await assert.rejects(out({ type: 'remove', id }), stays)
    await assert.rejects(out({ type: 'move', id, place: { before: at('Text') } }), stays)
  }
  // The page stays when all that was in it goes, and it can get something around it.
  assert.match(await out({ type: 'remove', id: at('Text') }), /MaterialApp\(home: Center\(\)\)/)
  assert.match(await out({ type: 'wrap', id: at('HomePage'), direction: 'column' }), /home: SizedBox\(width: 400, child: SafeArea\(child: Column\(mainAxisSize: MainAxisSize\.min, [^()]*children: \[Expanded\(child: HomePage\(\)\)\]\)\)\)/)
  assert.match(await out({ type: 'remove', id: at('HomePage', 1) }), /Stack\(children: \[Align\(child: HomePage\(\)\)\]\)/)
  assert.match(await out({ type: 'remove', id: at('HomePage', 4) }), /builder: \(_\) => Card\(\)\)/)
})
