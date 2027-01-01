// Lists of the code that belong together: tabs and the pages under them, buttons and which of them are pressed. The app stops where these do not agree, or where two things have the same name.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copy, dress, edited, move, PAGE, remove, shownBy, wrap } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'

const tab = (name) => `Tab(text: '${name}')`
/** A bar over its pages, on one line. */
const tabs = (names, pages, length = names.length) => `DefaultTabController(length: ${length}, child: Column(children: [TabBar(tabs: [${names.map(tab).join(', ')}]), Expanded(child: TabBarView(children: [${pages.join(', ')}]))]))`
const [ONE, TWO, THREE] = [`Text('первая')`, `Card(child: Text('вторая'))`, `Text('третья')`]
const BAR = tabs(['А', 'Б', 'В'], [ONE, TWO, THREE])
const insert = (place, more) => (at) => ({ type: 'insert', place: place(at), ...more })
const text = (tag, nth, side = 'after') => insert((at) => ({ [side]: at(tag, nth) }), { block: 'text' })

test('вкладка приходит, уходит и переставляется вместе со своей страницей, а число вкладок в коде идёт за ними', async () => {
  assert.equal(await shownBy(BAR, copy('Tab', 1)), tabs(['А', 'Б', 'Б', 'В'], [ONE, TWO, TWO, THREE]))
  assert.equal(await shownBy(BAR, (at) => ({ type: 'duplicate', id: at('Tab', 0), last: at('Tab', 1) })), tabs(['А', 'Б', 'А', 'Б', 'В'], [ONE, TWO, ONE, TWO, THREE]))
  assert.equal(await shownBy(BAR, remove('Tab', 1)), tabs(['А', 'В'], [ONE, THREE]))
  assert.equal(await shownBy(BAR, move('Tab', 0, (at) => ({ after: at('Tab', 1) }))), tabs(['Б', 'А', 'В'], [TWO, ONE, THREE]))
  assert.equal(await shownBy(BAR, move('Tab', 2, (at) => ({ before: at('Tab', 0) }))), tabs(['В', 'А', 'Б'], [THREE, ONE, TWO]))
  // A text beside a tab is a tab as well, and has a page to begin with.
  assert.equal(await shownBy(BAR, text('Tab', 0)), tabs(['А', 'Текст', 'Б', 'В'], [ONE, `const Center(child: Text('Текст'))`, TWO, THREE]).replace(tab('Текст'), `const ${tab('Текст')}`))
  // One that only stands in something else now has its page as before.
  assert.match(await shownBy(BAR, wrap('Tab', 1)), /^DefaultTabController\(length: 3, .*Row\(.*children: \[Tab\(text: 'Б'\)\]\).*TabBarView\(children: \[Text\('первая'\), Card\(child: Text\('вторая'\)\), Text\('третья'\)\]\)/)
  await assert.rejects(edited(BAR, (at) => ({ type: 'wrap', id: at('Tab', 0), last: at('Tab', 1), direction: 'row', name: 'ряд' })), /поэтому вместе их не собрать/)
  await assert.rejects(edited(BAR, move('Tab', 0, (at) => ({ into: at('Card') }))), /Вкладка связана со своей страницей/)
})

test('страница остаётся под своей вкладкой, что бы с ней ни делали', async () => {
  const names = ['А', 'Б', 'В']
  const both = (...held) => `Column(mainAxisSize: MainAxisSize.min, children: [${held.join(', ')}])`
  assert.equal(await shownBy(BAR, copy('Card')), tabs(names, [ONE, both(TWO, TWO), THREE]))
  assert.equal(await shownBy(BAR, text('Card')), tabs(names, [ONE, both(TWO, `const Text('Текст')`), THREE]))
  assert.equal(await shownBy(BAR, remove('Card')), tabs(names, [ONE, 'const SizedBox.shrink()', THREE]))
  assert.equal(await shownBy(BAR, [remove('Card'), text('SizedBox.shrink')]), tabs(names, [ONE, `const Text('Текст')`, THREE]))
  assert.equal(await shownBy(BAR, move('Card', 0, (at) => ({ before: at('Text', 0) }))), tabs(names, [TWO, ONE, THREE]))
  assert.equal(await shownBy(BAR, wrap('Card')), tabs(names, [ONE, `Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [${TWO}])`, THREE]))
  await assert.rejects(edited(BAR, insert((at) => ({ into: at('TabBarView') }), { block: 'text' })), /Страниц здесь столько же, сколько вкладок/)
  await assert.rejects(edited(BAR, (at) => ({ type: 'wrap', id: at('Text', 0), last: at('Card'), direction: 'row', name: 'ряд' })), /поэтому вместе их не собрать/)
})

const state = (fields, body, begin = '') => `import 'package:flutter/material.dart';

class Page extends StatefulWidget {
  const Page({super.key});
  @override
  State<Page> createState() => _PageState();
}

class _PageState extends State<Page> {
${fields}
${begin}
  @override
  Widget build(BuildContext context) {
    return ${body};
  }
}
`

test('вкладки и страницы могут стоять в коде и под своим именем, а первой открывается та же вкладка', async () => {
  const code = state(`  late TabController _tabs;\n  static const _pages = [\n    ${ONE}, // главная\n    ${TWO},\n    ${THREE},\n  ];`,
    `Column(children: [TabBar(controller: _tabs, tabs: const [${['А', 'Б', 'В'].map(tab).join(', ')}]), Expanded(child: TabBarView(controller: _tabs, children: _pages))])`,
    `  @override\n  void initState() {\n    super.initState();\n    _tabs = TabController(length: 3, vsync: this, initialIndex: 1);\n  }\n`)
  const after = async (...makes) => {
    const now = (await edited(code, makes)).code(PAGE)
    return { pages: /_pages = \[\s*([^]*?),?\s*\];/.exec(now)[1].replace(/\s*\n\s*/g, ' '), names: [...now.matchAll(/Tab\(text: '(.+?)'\)/g)].map(([, name]) => name).join(), counts: /TabController\((.*?), vsync: this, (.*?)\)/.exec(now).slice(1).join() }
  }
  assert.deepEqual(await after(copy('Tab', 0)), { pages: `${ONE}, // главная ${ONE}, // главная ${TWO}, ${THREE}`, names: 'А,А,Б,В', counts: 'length: 4,initialIndex: 2' })
  assert.deepEqual(await after(remove('Tab', 0)), { pages: `${TWO}, ${THREE}`, names: 'Б,В', counts: 'length: 2,initialIndex: 0' })
  assert.deepEqual(await after(remove('Tab', 2), remove('Tab', 1)), { pages: `${ONE}, // главная`, names: 'А', counts: 'length: 1,initialIndex: 0' })
  // All of the list is `const` already.
  assert.equal((await after(move('Tab', 0, (at) => ({ after: at('Tab', 1) })))).pages, `${TWO}, ${ONE}, // главная ${THREE}`)
  assert.equal((await after(text('Tab', 2))).pages, `${ONE}, // главная ${TWO}, ${THREE}, Center(child: Text('Текст'))`)
  assert.equal((await after(remove('Card'))).pages, `${ONE}, // главная SizedBox.shrink(), ${THREE}`)

  // A list that is counted by the code itself has no number to be changed.
  const self = state(`  late final _tabs = TabController(length: _names.length, vsync: this);\n  final _names = <Widget>[${['А', 'Б'].map(tab).join(', ')}];`,
    `Column(children: [TabBar(controller: _tabs, tabs: _names), Expanded(child: TabBarView(controller: _tabs, children: [${ONE}, ${THREE}]))])`)
  const now = (await edited(self, copy('Tab', 1))).code(PAGE)
  assert.match(now, /length: _names\.length/)
  assert.match(now, /_names = <Widget>\[Tab\(text: 'А'\), Tab\(text: 'Б'\), Tab\(text: 'Б'\)\]/)
  assert.match(now, /children: \[Text\('первая'\), Text\('третья'\), Text\('третья'\)\]/)
})

test('когда страниц или их числа рядом не видно, вкладку не меняют', async () => {
  const apart = /а здесь они записаны в разных местах/
  const lone = `TabBar(tabs: [${tab('А')}, ${tab('Б')}])`
  await assert.rejects(edited(lone, copy('Tab')), apart)
  await assert.rejects(edited(lone, move('Tab', 0, (at) => ({ after: at('Tab', 1) }))), apart)
  assert.match(await shownBy(lone, wrap('Tab')), /^TabBar\(tabs: \[Row\(/)
  // The page may be there for some only, and then so is the number.
  const some = tabs(['А', 'Б'], [ONE, TWO], 'isAdmin ? 3 : 2').replace(tab('Б'), `${tab('Б')}, if (isAdmin) ${tab('В')}`).replace(TWO, `${TWO}, if (isAdmin) ${THREE}`)
  const before = { before: '    final isAdmin = context == null;\n' }
  await assert.rejects(edited(some, copy('Tab'), before), apart)
  await assert.rejects(edited(some, remove('Tab', 2), before), apart)
  assert.match(await shownBy(some, move('Tab', 2, (at) => ({ before: at('Tab', 0) })), before), /tabs: \[if \(isAdmin\) Tab\(text: 'В'\), Tab\(text: 'А'\).*children: \[if \(isAdmin\) Text\('третья'\), Text\('первая'\)/)
  // Two bars over the same pages.
  await assert.rejects(edited(BAR.replace('Column(children: [', `Column(children: [${lone}, `), copy('Tab', 2)), apart)
})

test('пункт нижней панели ходит вместе со страницей, которую открывает', async () => {
  const item = (name) => `NavigationDestination(icon: Icon(Icons.home), label: '${name}')`
  const bar = (names) => `NavigationBar(selectedIndex: _index, onDestinationSelected: (i) => setState(() => _index = i), destinations: [${names.map(item).join(', ')}])`
  const own = (body, fields = '') => state(`  int _index = 1;\n${fields}`, `Scaffold(body: ${body}, bottomNavigationBar: ${bar(['Дом', 'Поиск', 'Я'])})`)
  const pages = `[${ONE}, ${TWO}, ${THREE}]`
  const after = async (code, make) => (await edited(code, make)).code(PAGE)
  const names = (code) => [...code.matchAll(/label: '(.+?)'/g)].map(([, name]) => name).join()

  // However the code comes from the number to the page, what has been written by the number changes together.
  for (const [code, list] of [
    [own('_pages[_index]', `  final _titles = ['Дом', 'Поиск', 'Я'];\n  final _pages = <Widget>${pages};\n  String get title => _titles.elementAt(_index);`), /_pages = <Widget>\[(.*)\];/],
    [own(`<Widget>${pages}[_index]`), /body: <Widget>\[(.*?)\]\[_index\]/],
    [own(`IndexedStack(index: _index, children: ${pages})`), /IndexedStack\(index: _index, children: \[(.*?)\]\), bottom/],
    [own(`PageView(children: ${pages})`), /PageView\(children: \[(.*?)\]\), bottom/],
  ]) {
    const gone = await after(code, remove('NavigationDestination'))
    assert.deepEqual([names(gone), list.exec(gone)[1], /_index = \d/.exec(gone)[0]], ['Поиск,Я', `${TWO}, ${THREE}`, '_index = 0'], code)
    const come = await after(code, copy('NavigationDestination'))
    assert.deepEqual([names(come), list.exec(come)[1], /_index = \d/.exec(come)[0]], ['Дом,Дом,Поиск,Я', `${ONE}, ${ONE}, ${TWO}, ${THREE}`, '_index = 2'], code)
    const moved = await after(code, move('NavigationDestination', 2, (at) => ({ before: at('NavigationDestination') })))
    assert.deepEqual([names(moved), list.exec(moved)[1], /_index = \d/.exec(moved)[0]], ['Я,Дом,Поиск', `${THREE}, ${ONE}, ${TWO}`, '_index = 2'], code)
    const added = await after(code, text('NavigationDestination', 0))
    assert.deepEqual([names(added), list.exec(added)[1]], ['Дом,Текст,Поиск,Я', `${ONE}, const Center(child: Text('Текст')), ${TWO}, ${THREE}`], code)
  }
  assert.match(await after(own('_pages[_index]', `  final _titles = ['Дом', 'Поиск', 'Я'];\n  final _pages = <Widget>${pages};\n  String get title => _titles[_index];`), move('NavigationDestination', 0, (at) => ({ after: at('NavigationDestination', 1) }))), /_titles = \['Поиск', 'Дом', 'Я'\]/)

  const far = { message: 'Пункты этой панели открывают страницы по их номеру, а страницы записаны в другом месте. Попросите Claude.' }
  await assert.rejects(after(own('pageOf(_index)'), remove('NavigationDestination')), far)
  await assert.rejects(after(own(`<Widget>[${ONE}, ${TWO}][_index]`), copy('NavigationDestination')), far)
  await assert.rejects(after(own(`<Widget>${pages}[_index]`), (at) => ({ type: 'wrap', id: at('NavigationDestination'), last: at('NavigationDestination', 1), direction: 'row', name: 'ряд' })), /поэтому вместе их не собрать/)
  // One that opens nothing is only a picture.
  assert.equal(await shownBy(`NavigationBar(selectedIndex: 2, destinations: [${['а', 'б', 'в'].map(item).join(', ')}])`, remove('NavigationDestination', 0)), `NavigationBar(selectedIndex: 1, destinations: [${['б', 'в'].map(item).join(', ')}])`)
})

test('страница, которую показывают по номеру, и ячейка таблицы остаются на своих местах', async () => {
  const both = (one) => `Column(mainAxisSize: MainAxisSize.min, children: [${one}, ${one}])`
  const stack = (...held) => `IndexedStack(index: 1, children: [${held.join(', ')}])`
  assert.equal(await shownBy(stack(ONE, THREE), copy('Text')), stack(both(ONE), THREE))
  assert.equal(await shownBy(stack(ONE, THREE), remove('Text')), stack('const SizedBox.shrink()', THREE))
  await assert.rejects(edited(stack(ONE, THREE), insert((at) => ({ into: at('IndexedStack') }), { block: 'text' })), /какую показать, решает код/)
  const named = state(`  static const _pages = [${ONE}, ${THREE}];\n  int _index = 0;`, 'Center(child: _pages[_index])')
  assert.match((await edited(named, copy('Text'))).code(PAGE).replace(/\s*\n\s*/g, ' ').replace(/([([]) /g, '$1').replace(/,? ([)\]])/g, '$1'), /_pages = \[Column\(mainAxisSize: MainAxisSize\.min, children: \[Text\('первая'\), Text\('первая'\)\]\), Text\('третья'\)\]/)
  // Nobody counts these.
  const free = named.replace('Center(child: _pages[_index])', 'Column(children: _pages)')
  assert.match((await edited(free, copy('Text'))).code(PAGE), /_pages = \[Text\('первая'\), Text\('первая'\), Text\('третья'\)\]/)

  const table = (...rows) => `Table(children: [${rows.map((cells) => `TableRow(children: [${cells.join(', ')}])`).join(', ')}])`
  assert.equal(await shownBy(table([ONE, TWO], [THREE, ONE]), copy('Card')), table([ONE, both(TWO)], [THREE, ONE]))
  assert.equal(await shownBy(table([ONE, TWO], [THREE, ONE]), [remove('Card'), text('Text', 0)]), table([`Column(mainAxisSize: MainAxisSize.min, children: [${ONE}, const Text('Текст')])`, 'const SizedBox.shrink()'], [THREE, ONE]))
  assert.equal(await shownBy(table([ONE, TWO], [THREE, ONE]), move('Card', 0, (at) => ({ before: at('Text') }))), table([TWO, ONE], [THREE, ONE]))
  assert.equal(await shownBy(table([ONE, TWO], [THREE, ONE]), (at) => ({ type: 'duplicate', id: at('Text', 0), last: at('Card') })), table([both(ONE), both(TWO)], [THREE, ONE]))
})

test('у кнопок-переключателей столько же отметок, сколько их самих', async () => {
  const names = (...held) => `[${held.map((name) => `Text('${name}')`).join(', ')}]`
  const code = (marks, fields = '') => state(fields, `ToggleButtons(isSelected: ${marks}, onPressed: (i) {}, children: ${names('Пн', 'Вт', 'Ср')})`)
  const after = async (marks, make, fields) => {
    const now = (await edited(code(marks, fields), make)).code(PAGE)
    return `${/(?:_days = |isSelected: )(<bool>)?(\[.*?\]|List\S*\(.*?\))/.exec(now)[2]} ${/children: (\[.*?\])/.exec(now)[1]}`
  }
  const field = ['_days', '  final _days = <bool>[true, false, true];']
  assert.equal(await after('[true, false, true]', copy('Text', 0)), `[true, false, false, true] ${names('Пн', 'Пн', 'Вт', 'Ср')}`)
  assert.equal(await after(field[0], remove('Text', 1), field[1]), `[true, true] ${names('Пн', 'Ср')}`)
  assert.equal(await after(field[0], move('Text', 1, (at) => ({ after: at('Text', 2) })), field[1]), `[true, true, false] ${names('Пн', 'Ср', 'Вт')}`)
  assert.equal(await after('_days', copy('Text', 0), '  final _days = List.filled(3, false);'), `List.filled(4, false) ${names('Пн', 'Пн', 'Вт', 'Ср')}`)
  assert.equal(await after('_days', move('Text', 0, (at) => ({ after: at('Text', 1) })), '  final _days = List.generate(3, (i) => i == 0);'), `List.generate(3, (i) ${names('Вт', 'Пн', 'Ср')}`)
  await assert.rejects(after('daysOf(context)', copy('Text', 0)), /записано это в другом месте/)
})

test('у копии пункта, из которого выбирают, своё значение, а на месте выбранного выбирают другой', async () => {
  const items = (...held) => `items: const [${held.map(([value, name]) => `DropdownMenuItem(value: ${value}, child: Text('${name}'))`).join(', ')}]`
  const code = (first, ...held) => `enum Way { road, rail, air }\n\n${state(`  ${first};`, `Column(children: [DropdownButton(value: _way, ${items(...held)}, onChanged: (value) => setState(() => _way = value!)), Text('низ')])`)}`
  const after = async (code, ...makes) => {
    const now = (await edited(code.replace(/^(enum.*\n\n)([^]*?;\n\n)/, '$2$1'), makes)).code(PAGE)
    return `${/_way = (.*?);/.exec(now)[1]}: ${[...now.matchAll(/DropdownMenuItem\(value: (.*?), child/g)].map(([, value]) => value).join(' ')}`
  }
  const words = code(`String _way = 'road'`, [`'road'`, 'а'], [`'rail2'`, 'б'])
  assert.equal(await after(words, copy('DropdownMenuItem')), `'road': 'road' 'road2' 'rail2'`)
  assert.equal(await after(words, copy('DropdownMenuItem'), copy('DropdownMenuItem')), `'road': 'road' 'road3' 'road2' 'rail2'`)
  assert.equal(await after(words, (at) => ({ type: 'duplicate', id: at('DropdownMenuItem'), last: at('DropdownMenuItem', 1) })), `'road': 'road' 'rail2' 'road2' 'rail3'`)
  assert.equal(await after(words, remove('DropdownMenuItem')), `'rail2': 'rail2'`)
  assert.equal(await after(words, remove('DropdownMenuItem', 1)), `'road': 'road'`)
  assert.equal(await after(words, move('DropdownMenuItem', 0, (at) => ({ after: at('DropdownMenuItem', 1) }))), `'road': 'rail2' 'road'`)
  assert.equal(await after(code('int? _way = 8', ['8', 'а'], ['3', 'б']), copy('DropdownMenuItem', 1)), '8: 8 3 9')
  const ways = code('Way _way = Way.rail', ['Way.road', 'а'], ['Way.rail', 'б'])
  assert.equal(await after(ways, copy('DropdownMenuItem')), 'Way.rail: Way.road Way.air Way.rail')
  assert.equal(await after(ways, remove('DropdownMenuItem', 1)), 'Way.road: Way.road')
  await assert.rejects(after(ways, copy('DropdownMenuItem'), copy('DropdownMenuItem')), /придумать новое здесь нельзя/)
  await assert.rejects(after(code(`String _way = ''`, ['first', 'а'], ['second', 'б']), copy('DropdownMenuItem')), /придумать новое здесь нельзя/)

  // Two circles would be full at once.
  const circle = (value) => `RadioListTile(value: ${value}, groupValue: count, title: Text('а'))`
  assert.equal(await shownBy(`Column(children: [${circle(1)}, Card(child: ${circle(2)})])`, copy('Card')), `Column(children: [${circle(1)}, Card(child: ${circle(2)}), Card(child: ${circle(3)})])`)
})

test('что переставляют или смахивают пальцем, всегда с ключом, и ключ у каждого свой', async () => {
  const tile = (key, name) => `Card(key: ValueKey('${key}'), child: Text('${name}'))`
  const list = (...held) => `Column(children: [Text('верх'), Expanded(child: ReorderableListView(onReorder: (from, to) {}, children: [${held.join(', ')}]))])`
  const page = list(tile('a', 'а'), tile('b', 'б'))
  assert.equal(await shownBy(page, copy('Card')), list(tile('a', 'а'), tile('a2', 'а'), tile('b', 'б')))
  assert.equal(await shownBy(page, text('Card', 1)), list(tile('a', 'а'), tile('b', 'б'), `const Text('Текст', key: ValueKey('a2'))`))
  assert.equal(await shownBy(page, wrap('Card', 0, 'column')), list(`Column(key: ValueKey('b2'), mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [${tile('a', 'а')}])`, tile('b', 'б')))
  assert.match(await shownBy(page, move('Text', 0, (at) => ({ after: at('Card', 1) }))), /Card\(key: ValueKey\('b'\), child: Text\('б'\)\), Text\('верх', key: ValueKey\('a2'\)\)\]/)
  // A key that is made on the spot cannot be in what is made once for the whole app.
  const counted = (more = '') => list("for (final word in ['a']) Card(key: ValueKey(word), child: Text(word))" + more)
  assert.equal(await shownBy(counted(), (at) => ({ type: 'insert', place: { into: at('ReorderableListView') }, block: 'text' })), counted(`, Text('Текст', key: UniqueKey())`))
  assert.match(await shownBy(counted(), (at) => ({ type: 'insert', place: { into: at('ReorderableListView') }, block: 'row' })), /, Row\(key: UniqueKey\(\), mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: const \[Text\('Текст'\)\]\)\]/)
  // A widget of the project may not know what a key is.
  const files = { 'lib/plain.dart': `import 'package:flutter/material.dart';\n\nclass Plain extends StatelessWidget {\n  const Plain();\n\n  @override\n  Widget build(BuildContext context) => Text('просто');\n}\n` }
  assert.match(await shownBy(page.replace(`Text('верх')`, 'Plain()'), move('Plain', 0, (at) => ({ after: at('Card', 1) })), { files, imports: `import 'plain.dart';\n` }), /KeyedSubtree\(key: ValueKey\('a2'\), child: (const )?Plain\(\)\)\]/)

  const swiped = `Column(children: [Dismissible(key: const Key('one'), child: Text('а')), Dismissible(key: ValueKey(count), child: Text('б'))])`
  assert.equal(await shownBy(swiped, copy('Dismissible')), swiped.replace(`child: Text('а'))`, `child: Text('а')), Dismissible(key: const Key('one2'), child: Text('а'))`))
  assert.equal(await shownBy(swiped, copy('Dismissible', 1)), swiped.replace(`child: Text('б'))`, `child: Text('б')), Dismissible(key: UniqueKey(), child: Text('б'))`))
})

test('место для пальца без содержимого не растягивается на весь экран', async () => {
  const page = (holder) => `Column(children: [Center(child: ${holder}), Text('низ')])`
  for (const [was, is] of [
    [`GestureDetector(onTap: () {}, child: Text('а'))`, null],
    [`Container(color: Colors.white, child: Text('а'))`, `Container(color: Colors.white, child: const SizedBox.shrink())`],
    [`Container(color: Colors.white, width: 10, height: 10, child: Text('а'))`, `Container(color: Colors.white, width: 10, height: 10)`],
  ]) assert.equal(await shownBy(page(was), remove('Text')), is ? page(is) : `Column(children: [Text('низ')])`)
  assert.equal(await shownBy(`GestureDetector(onTap: () {}, child: Card(child: Text('а')))`, remove('Card')), 'GestureDetector(onTap: () {}, child: const SizedBox.shrink())')
})

test('вместе с блоком не уходит то, что условие показывает на его месте в другой раз', async () => {
  const before = '    final isOpen = true;\n'
  for (const [code, left] of [
    [`Column(children: [isOpen ? Center(child: Text('а')) : Card(), Text('б')])`, `Column(children: [isOpen ? const SizedBox.shrink() : Card(), Text('б')])`],
    [`Column(children: [if (isOpen) Center(child: Padding(padding: EdgeInsets.zero, child: Text('а'))) else Card()])`, 'Column(children: [if (!isOpen) Card()])'],
    [`Card(child: Center(child: isOpen ? InkWell(child: Text('а')) : Text('б')))`, `Card(child: Center(child: isOpen ? const SizedBox.shrink() : Text('б')))`],
    [`Column(children: [isOpen ? Center(child: Text('а')) : const SizedBox.shrink(), Text('б')])`, `Column(children: [Text('б')])`],
    // A page that scrolls stops at a box among its parts.
    [`CustomScrollView(slivers: [isOpen ? SliverToBoxAdapter(child: Text('а')) : SliverMainAxisGroup(slivers: [])])`, 'CustomScrollView(slivers: [isOpen ? const SliverToBoxAdapter() : SliverMainAxisGroup(slivers: [])])'],
  ]) assert.equal(await shownBy(code, remove('Text'), { before }), left)
})

test('блок уходит вместе с тем, что отвечает на нажатие, а рядом с целым экраном ничего не встаёт', async () => {
  const button = (inner) => `Tooltip(message: 'дом', child: InkWell(onTap: () {}, child: ${inner}))`
  assert.equal(await shownBy(`Column(children: [Card(child: ${button('Icon(Icons.home)')}), Text('низ')])`, move('Icon', 0, (at) => ({ after: at('Text') }))), `Column(children: [Card(), Text('низ'), ${button('Icon(Icons.home)')}])`)
  // One of several in there goes by itself.
  assert.equal(
    await shownBy(`Column(children: [${button(`Row(children: [Icon(Icons.home), Text('дом')])`)}, Text('низ')])`, move('Icon', 0, (at) => ({ after: at('Text', 1) }))),
    `Column(children: [${button(`Row(children: [Text('дом')])`)}, Text('низ'), Icon(Icons.home)])`,
  )
  const whole = { message: 'Это весь экран целиком, рядом с ним ничего не поставить. Выберите место внутри него.' }
  await assert.rejects(edited(`Card(child: Scaffold(body: Text('а')))`, insert((at) => ({ after: at('Scaffold') }), { block: 'text' })), whole)
  await assert.rejects(edited(`Card(child: Scaffold(body: Text('а')))`, copy('Scaffold')), whole)
})

test('список, который называет свои блоки, принимает и другие, если их возьмёт то, что вокруг него', async () => {
  const files = { 'lib/knob.dart': `import 'package:flutter/material.dart';\n\nclass Knob extends StatelessWidget {\n  const Knob({super.key});\n\n  @override\n  Widget build(BuildContext context) => Text('а');\n}\n` }
  const more = { files, imports: `import 'knob.dart';\n` }
  const text = { type: 'insert', block: 'text' }
  const column = (inside) => `Column(children: ${inside})`
  const knobs = column('<Knob>[Knob(), Knob()]')
  assert.equal(await shownBy(knobs, dress('Knob', { '/stretch': 'flex-1' }), more), column('<Widget>[Expanded(child: Knob()), Knob()]'))
  assert.equal(await shownBy(knobs, (at) => ({ ...text, place: { after: at('Knob') } }), more), column(`<Widget>[Knob(), const Text('Текст'), Knob()]`))
  assert.equal(await shownBy(knobs, (at) => ({ ...text, place: { into: at('Column') } }), more), column(`<Widget>[Knob(), Knob(), const Text('Текст')]`))
  assert.match(await shownBy(knobs, wrap('Knob', 1), more), /^Column\(children: <Widget>\[Knob\(\), Row\(/)
  // One more of the same is no reason to change anything.
  assert.equal(await shownBy(knobs, copy('Knob'), more), column('<Knob>[Knob(), Knob(), Knob()]'))
  // Here the code goes on with what is in the list, and has to know what that is.
  for (const inside of ['<Knob>[Knob(), Knob()].where((one) => one.key == null).toList()', 'knobs']) {
    await assert.rejects(edited(column(inside), (at) => ({ ...text, place: { after: at('Knob') } }), { ...more, before: `    final List<Knob> knobs = <Knob>[Knob()];\n` }), { message: 'Здесь в коде может стоять только Knob.' })
  }
})
