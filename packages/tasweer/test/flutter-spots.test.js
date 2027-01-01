// Places by name for small things: the ends of a row of a list, the inside of a field, the buttons of a bar over a page.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copy, edited, move, PAGE, pageWith, remove, shop, shownBy, wrap } from './flutter.js'

const SEARCH = { icon: { name: 'home', source: 'package:flutter/material.dart#Icons', props: {} } }
const into = (tag, what = SEARCH, more = {}) => (at) => ({ type: 'insert', place: { into: at(tag), ...more }, ...what })
const [SHOWN, BUTTON] = ['const Icon(Icons.home)', 'IconButton(onPressed: () {}, icon: const Icon(Icons.favorite_border))']
const spotsOf = async (widget, tag) => {
  const lab = await edited(widget, [])
  const id = lab.at(PAGE, tag)
  return (await lab.project.model()).elements[id].spots
}

test('иконка встаёт в начало строки списка, а то, что нажимают, в её конец', async () => {
  const row = (told) => `ListView(children: [ListTile(${told})])`
  const page = row(`title: Text('а'), onTap: () {}`)
  assert.equal(await shownBy(page, into('ListTile')), row(`leading: ${SHOWN}, title: Text('а'), onTap: () {}`))
  assert.equal(await shownBy(page, into('ListTile', { block: 'CircleAvatar' })), row(`leading: const CircleAvatar(child: Text('А')), title: Text('а'), onTap: () {}`))
  for (const [block, code] of [['IconButton', BUTTON], ['Checkbox', 'Checkbox(value: true, onChanged: (_) {})']])
    assert.equal(await shownBy(page, into('ListTile', { block })), row(`title: Text('а'), trailing: ${code}, onTap: () {}`))
  // The next one takes the other end, and one more stands beside what is there, before it: the arrow stays the last.
  assert.equal(await shownBy(page, [into('ListTile'), into('ListTile')]), row(`leading: ${SHOWN}, title: Text('а'), trailing: ${SHOWN}, onTap: () {}`))
  const full = row(`leading: Icon(Icons.home), title: Text('а'), trailing: Icon(Icons.star)`)
  assert.equal(await shownBy(full, into('ListTile', { block: 'IconButton' }, { first: true })), full.replace('Icon(Icons.star)', `Row(mainAxisSize: MainAxisSize.min, spacing: 8, children: [${BUTTON}, Icon(Icons.star)])`))
  // What is made once for the whole app stays so as far as it can.
  assert.equal(await shownBy(`ListView(children: const [ListTile(title: Text('а'))])`, into('ListTile')), `ListView(children: const [ListTile(leading: Icon(Icons.home), title: Text('а'))])`)
  assert.equal(await shownBy(`ListView(children: const [ListTile(title: Text('а'))])`, into('ListTile', { block: 'Checkbox' })), `ListView(children: [ListTile(title: const Text('а'), trailing: Checkbox(value: true, onChanged: (_) {}))])`)
})

test('новый текст становится второй строкой, а когда она есть, встаёт в конец', async () => {
  const page = (told) => `Column(children: [ListTile(title: Text('а')${told})])`
  assert.equal(await shownBy(page(''), into('ListTile', { block: 'text' })), page(`, subtitle: const Text('Текст')`))
  assert.equal(await shownBy(page(`, subtitle: Text('б')`), into('ListTile', { block: 'text' })), page(`, subtitle: Text('б'), trailing: const Text('Текст')`))
  assert.equal(await shownBy(page(', trailing: Icon(Icons.star), onTap: () {}'), into('ListTile', { block: 'text' })), page(`, subtitle: const Text('Текст'), trailing: Icon(Icons.star), onTap: () {}`))
  // A text of the page that is carried there becomes one too.
  assert.equal(await shownBy(`Column(children: [ListTile(title: Text('а')), Text('б')])`, move('Text', 1, (at) => ({ into: at('ListTile') }))), `Column(children: [ListTile(title: Text('а'), subtitle: Text('б'))])`)
})

test('в поле иконка встаёт внутрь, слева, а кнопка справа', async () => {
  const field = (told) => `Column(children: [TextField(${told})])`
  assert.equal(await shownBy(field(''), into('TextField')), field('decoration: const InputDecoration(prefixIcon: Icon(Icons.home))'))
  assert.equal(await shownBy(field(`decoration: InputDecoration(labelText: 'Почта')`), [into('TextField'), into('TextField', { block: 'IconButton' })]), field(`decoration: InputDecoration(labelText: 'Почта', prefixIcon: ${SHOWN}, suffixIcon: ${BUTTON})`))
  // A second icon goes to the other side, and for a third there is no room.
  assert.equal(await shownBy(field(`decoration: InputDecoration(prefixIcon: Icon(Icons.star))`), into('TextField')), field(`decoration: InputDecoration(prefixIcon: Icon(Icons.star), suffixIcon: ${SHOWN})`))
  await assert.rejects(shownBy(field(`decoration: InputDecoration(prefixIcon: Icon(Icons.star), suffixIcon: Icon(Icons.star))`), into('TextField')), { message: 'Внутрь этого элемента ничего не положить.' })
  await assert.rejects(shownBy(field(''), into('TextField', { block: 'text' })), { message: 'Внутрь этого элемента ничего не положить.' })
})

test('иконку внутри поля можно убрать, скопировать, вынести и обернуть, как любой другой блок', async () => {
  const field = (told) => `Column(children: [TextField(decoration: ${told}), Text('б')])`
  const search = `InputDecoration(hintText: 'Поиск', prefixIcon: Icon(Icons.home))`
  const lab = await edited(pageWith(field(search)), [])
  assert.equal((await lab.project.model()).elements[lab.at(PAGE, 'Icon')].moves, true)
  for (const words of [search, `const ${search}`]) assert.equal(await shownBy(field(words), remove('Icon')), field(words.replace(', prefixIcon: Icon(Icons.home)', '')))
  const two = `Row(mainAxisSize: MainAxisSize.min, spacing: 8, children: [Icon(Icons.home), Icon(Icons.home)])`
  assert.equal(await shownBy(field(search), copy('Icon')), field(search.replace('Icon(Icons.home)', two)))
  assert.equal(await shownBy(field(search), move('Icon', 0, (at) => ({ after: at('Text') }))), `Column(children: [TextField(decoration: InputDecoration(hintText: 'Поиск')), Text('б'), Icon(Icons.home)])`)
  assert.equal(await shownBy(field(search), wrap('Icon', 0, 'box')), field(search.replace('Icon(Icons.home)', 'Container(padding: const EdgeInsets.all(AppSpacing.md), child: Icon(Icons.home))')))
  // A field is as high as one line, so what comes beside something stands to the side of it.
  assert.equal(await shownBy(field(`InputDecoration(label: Text('а'))`), move('Text', 1, (at) => ({ after: at('Text') }))), `Column(children: [TextField(decoration: InputDecoration(label: Row(mainAxisSize: MainAxisSize.min, spacing: 8, children: [Text('а'), Text('б')])))])`)
  // The button around an icon goes along with it, and of two that take turns the other one stays.
  const eye = (icon) => field(`InputDecoration(labelText: 'Пароль', suffixIcon: ${icon})`)
  assert.equal(await shownBy(eye('IconButton(onPressed: () {}, icon: Icon(Icons.home))'), remove('Icon')), field(`InputDecoration(labelText: 'Пароль')`))
  assert.equal(await shownBy(eye('open ? Icon(Icons.home) : null'), remove('Icon')), field(`InputDecoration(labelText: 'Пароль')`))
  assert.equal(await shownBy(eye('open ? Icon(Icons.home) : Icon(Icons.star)'), remove('Icon')), eye('open ? const SizedBox.shrink() : Icon(Icons.star)'))
})

test('в ячейке таблицы и на нижней панели место остаётся пустым, когда блок из него ушёл', async () => {
  const table = (head, cell) => `Column(children: [DataTable(columns: [DataColumn(label: ${head})], rows: [DataRow(cells: [DataCell(${cell})])]), Text('в')])`
  const page = table(`Text('а')`, `Text('б')`)
  assert.equal(await shownBy(page, remove('Text', 1)), table(`Text('а')`, 'const SizedBox.shrink()'))
  assert.equal(await shownBy(page, remove('Text', 0)), table('const SizedBox.shrink()', `Text('б')`))
  assert.equal(await shownBy(page, move('Text', 2, (at) => ({ after: at('Text', 1) }))), `Column(children: [DataTable(columns: [DataColumn(label: Text('а'))], rows: [DataRow(cells: [DataCell(Column(mainAxisSize: MainAxisSize.min, children: [Text('б'), Text('в')]))])])])`)
  const bar = (icon) => `BottomNavigationBar(items: const [BottomNavigationBarItem(icon: ${icon}, activeIcon: Icon(Icons.star), label: 'а'), BottomNavigationBarItem(icon: Icon(Icons.add), label: 'б')])`
  assert.equal(await shownBy(bar('Icon(Icons.home)'), remove('Icon', 0)), bar('SizedBox.shrink()'))
  assert.equal(await shownBy(bar('Icon(Icons.home)'), remove('Icon', 1)), bar('Icon(Icons.home)').replace(', activeIcon: Icon(Icons.star)', ''))
})

test('в шапке страницы иконка сразу становится кнопкой, и там есть место ещё для одной', async () => {
  const page = (told) => `Scaffold(appBar: AppBar(title: Text('а')${told}), body: Text('б'))`
  const button = `IconButton(onPressed: () {}, icon: ${SHOWN})`
  assert.equal(await shownBy(page(''), into('AppBar')), page(`, actions: [${button}]`))
  assert.equal(await shownBy(page(`, actions: [Icon(Icons.star)]`), into('AppBar', SEARCH, { first: true })), page(`, actions: [${button}, Icon(Icons.star)]`))
  assert.equal(await shownBy(page(`, actions: const [Icon(Icons.star)]`), into('AppBar')), page(`, actions: [const Icon(Icons.star), ${button}]`))
  assert.equal(await shownBy(page(''), into('AppBar', { block: 'text' })), page(`, actions: [const Text('Текст')]`))
  // What the person carries there themselves stays what it is.
  assert.equal(await shownBy(`Scaffold(appBar: AppBar(title: Text('а')), body: Column(children: [Icon(Icons.star), Text('б')]))`, move('Icon', 0, (at) => ({ into: at('AppBar') }))), `Scaffold(appBar: AppBar(title: Text('а'), actions: [Icon(Icons.star)]), body: Column(children: [Text('б')]))`)
  await assert.rejects(shownBy(page(', actions: buttons()'), into('AppBar')), { message: 'Содержимое этого блока собирается в коде. Попросите Claude.' })
})

test('в шапке в стиле iPhone иконка становится кнопкой iPhone, и дорога назад остаётся на месте', async () => {
  const page = (bar) => `import 'package:flutter/cupertino.dart';\n\nclass Page extends StatelessWidget {\n  const Page({super.key});\n\n  @override\n  Widget build(BuildContext context) => ${bar};\n}\n`
  const icon = { icon: { name: 'search', source: 'package:flutter/cupertino.dart#CupertinoIcons', props: {} } }
  const button = 'CupertinoButton(padding: EdgeInsets.zero, onPressed: () {}, child: const Icon(CupertinoIcons.search))'
  const lab = await shop({ [PAGE]: page(`CupertinoNavigationBar(middle: Text('а'), leading: Icon(CupertinoIcons.search))`) })
  const id = lab.at(PAGE, 'CupertinoNavigationBar')
  assert.deepEqual((await lab.project.model()).elements[id].spots, ['icon', 'CircleAvatar', 'CupertinoSwitch'])
  await lab.project.stage({ type: 'insert', place: { into: id }, ...icon })
  assert.equal(lab.code(PAGE), page(`CupertinoNavigationBar(middle: Text('а'), leading: Icon(CupertinoIcons.search), trailing: ${button})`))
  await lab.project.stage({ type: 'insert', place: { into: id, first: true }, ...icon })
  assert.match(lab.code(PAGE).replace(/\s+/g, ' '), /trailing: Row\( mainAxisSize: MainAxisSize\.min, spacing: \S+, children: \[ CupertinoButton\(.*\), CupertinoButton\(/)
})

test('редактор знает, для чего у виджета есть место', async () => {
  const all = ['icon', 'CircleAvatar', 'IconButton', 'Checkbox', 'Switch', 'Chip']
  const withText = all.toSpliced(1, 0, 'text')
  for (const [widget, spots] of [
    [`ListTile(title: Text('а'))`, withText],
    [`ListTile(leading: Icon(Icons.home), title: Text('а'), subtitle: Text('б'), trailing: Icon(Icons.star))`, all],
    [`AppBar(title: Text('а'))`, all],
    ['TextField()', all],
    ['TextField(decoration: InputDecoration(prefixIcon: Icon(Icons.star), suffixIcon: Icon(Icons.star)))', []],
    ['TextField(decoration: dressed())', []],
    ['Column(children: [])', undefined],
    [`Text('а')`, undefined],
  ]) assert.deepEqual((await spotsOf(widget, widget.match(/\w+/)[0]))?.filter((one) => !/^Cupertino/.test(one)), spots, widget)
})
