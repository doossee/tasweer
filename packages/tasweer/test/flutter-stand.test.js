// How a block stands where an edit has put it. In Flutter a list, a field or a line needs an end to its room, and without one the app stops: so it is told how much there is for it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copy, dress, edited, move, PAGE, shownBy, wrap } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'

const insert = (place, what) => (at) => ({ type: 'insert', place: place(at), ...what })
const into = (tag, nth) => (at) => ({ into: at(tag, nth) })
const after = (tag, nth) => (at) => ({ after: at(tag, nth) })
const inBody = (body) => `Scaffold(body: ${body})`
/** A page that scrolls: along it nothing has an end. */
const inList = (inside) => inBody(`ListView(children: [${inside}])`)
/** A block that stands over such a page. */
const over = (block, inside) => inBody(`Column(children: [${block}, Expanded(child: ListView(children: [${inside}]))])`)
/** What stands in the list of that page afterwards. */
const inside = async (block, there, edit) => {
  const now = await shownBy(over(block, there), edit)
  return now.slice(now.lastIndexOf('Expanded(child: ListView(children: [') === now.indexOf('Expanded(child: ListView(children: [') ? now.indexOf('ListView(children: [') + 20 : now.indexOf('Column(children: [') + 18, -6)
}
const ROW = 'Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: '
const COLUMN = 'Column(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: '

test('в ряду и колонке блок, которому нужна граница, получает свою долю места', async () => {
  assert.equal(await shownBy(inBody(`Column(children: [Text('а'), TextField()])`), wrap('TextField')), inBody(`Column(children: [Text('а'), ${ROW}[Expanded(child: TextField())])])`))
  assert.equal(await shownBy(inBody(`Column(children: [Text('а'), const TextField()])`), wrap('TextField')), inBody(`Column(children: [Text('а'), ${ROW}[const Expanded(child: TextField())])])`))
  // Here only what stands before the dot is a constant, and not what comes out of all of it.
  const files = { 'lib/framed.dart': `import 'package:flutter/material.dart';\n\nextension Framed on Widget {\n  Widget framed() => Padding(padding: const EdgeInsets.all(8), child: this);\n}\n` }
  const framed = [inBody(`Column(children: [Text('а'), const TextField().framed(), Row(children: [])])`), move('TextField', 0, into('Row')), { files, imports: "import 'framed.dart';\n" }]
  assert.equal(await shownBy(...framed), inBody(`Column(children: [Text('а'), Row(children: [Expanded(child: const TextField().framed())])])`))
  for (const [direction, begin] of [['row', ROW], ['column', COLUMN]]) {
    assert.equal(await shownBy(inBody(`ListView(children: [Text('а')])`), wrap('ListView', 0, direction)), inBody(`${begin}[Expanded(child: ListView(children: [Text('а')]))])`))
  }
  // The body of a page is one widget. With another one beside it they are a column, and the list has what is left of the page.
  for (const page of [`ListView(children: [Text('а')])`, `SingleChildScrollView(child: Text('а'))`]) {
    assert.equal(await shownBy(inBody(page), insert(after(page.slice(0, page.indexOf('('))), { block: 'text' })), inBody(`Column(mainAxisSize: MainAxisSize.min, children: [Expanded(child: ${page}), const Text('Текст')])`))
  }
  assert.equal(await shownBy(inBody(`ListView(children: [Text('а')])`), copy('ListView')), inBody(`Column(mainAxisSize: MainAxisSize.min, children: [Expanded(child: ListView(children: [Text('а')])), Expanded(child: ListView(children: [Text('а')]))])`))
  // A row that shares its room out needs a share itself in another row.
  assert.equal(await shownBy(inList(`Row(children: [Text('а'), Spacer(), Text('б')])`), wrap('Row')), inList(`${ROW}[Expanded(child: Row(children: [Text('а'), Spacer(), Text('б')]))])`))
  for (const block of ['TextField()', 'Divider()', 'Container(color: Colors.red, height: 20)', `SizedBox(height: 40, child: ListView(scrollDirection: Axis.horizontal, children: [Text('б')]))`]) {
    assert.equal(await inside(block, `Row(children: [Text('а')])`, move(block.slice(0, block.indexOf('(')), 0, into('Row'))), `Row(children: [Text('а'), Expanded(child: ${block})])`)
  }
})

test('длинному тексту в новом ряду разрешается перейти на другую строку, а короткий остаётся как есть', async () => {
  const LONG = `Text('Довольно длинный текст, который не поместится в одну строку телефона')`
  assert.equal(await shownBy(inList(LONG), wrap('Text')), inList(`${ROW}[Flexible(child: ${LONG})])`))
  assert.equal(await shownBy(inList(`Text('цена')`), wrap('Text')), inList(`${ROW}[Text('цена')])`))
  assert.equal(await shownBy(inList(LONG), wrap('Text', 0, 'column')), inList(`${COLUMN}[${LONG}])`))
})

test('в прокручиваемой странице списку не нужна граница, а остальному пишется размер', async () => {
  const list = (block, tag) => inside(`Expanded(child: ${block})`, `Text('а')`, move(tag ?? block.slice(0, block.indexOf('(')), 0, into('ListView', /^ListView/.test(block) && !/^ListView\./.test(block) ? 1 : 0)))
  assert.equal(await list(`ListView(children: [Text('б')])`), `Text('а'), ListView(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), children: [Text('б')])`)
  assert.equal(await list(`ListView.builder(itemCount: 3, itemBuilder: (context, i) => Text('б'))`), `Text('а'), ListView.builder(itemCount: 3, itemBuilder: (context, i) => Text('б'), shrinkWrap: true, physics: const NeverScrollableScrollPhysics())`)
  assert.equal(await list(`PageView(children: [Text('б')])`), `Text('а'), SizedBox(height: 300, child: PageView(children: [Text('б')]))`)
  // A box says itself how high it is.
  assert.equal(await list(`Container(color: Colors.red)`), `Text('а'), Container(color: Colors.red, height: 300)`)
  // This one shows all that is in it, and there is nothing to put right.
  assert.equal(await list(`SingleChildScrollView(child: Text('б'))`), `Text('а'), SingleChildScrollView(child: Text('б'))`)
  // The shares of a column have no sense there, and what stood by one of them goes on without it.
  const long = `Column(children: [Text('б'), Expanded(child: ListView(children: [Text('в')]))])`
  assert.equal(await shownBy(inBody(`Column(children: [Expanded(child: ${long}), Expanded(child: ListView(children: [Text('а')]))])`), move('Column', 1, into('ListView', 1))), inBody(`Column(children: [Expanded(child: ListView(children: [Text('а'), Column(children: [Text('б'), ListView(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), children: [Text('в')])])]))])`))
  // The place that it comes from tells how high it was.
  assert.equal(await inside(`SizedBox(height: 40, child: ListView(scrollDirection: Axis.horizontal, children: [Text('б')]))`, `Text('а')`, move('ListView', 0, into('ListView', 1))), `Text('а'), SizedBox(height: 40, child: ListView(scrollDirection: Axis.horizontal, children: [Text('б')]))`)
  // In a row that has no end itself there is nothing to share.
  assert.equal(await inside('TextField()', `Row(children: [Row(children: [Text('а')])])`, move('TextField', 0, into('Row', 1))), `Row(children: [Row(children: [Text('а'), SizedBox(width: 200, child: TextField())])])`)
})

test('смена направления забирает доли там, где делить нечего, и даёт их там, где без них нельзя', async () => {
  const search = `Row(children: [Expanded(child: TextField()), Text('искать')])`
  assert.equal(await shownBy(inList(search), dress('Row', { '/direction': 'flex-col' })), inList(`Column(children: [TextField(), Text('искать')])`))
  assert.equal(await shownBy(inList(search), [dress('Row', { '/direction': 'flex-col' }), dress('Column', { '/direction': 'flex-row' })]), inList(search))
  assert.equal(await shownBy(inList(`Row(children: [Text('а'), Spacer(), Text('б')])`), dress('Row', { '/direction': 'flex-col' })), inList(`Column(children: [Text('а'), Text('б')])`))
  // What a share holds may be no block for the editor: a function, a choice, a constant. It stays all the same.
  const held = ['_top()', 'isOpen ? widget.child : null', 'kLine', "const Text('б')", 'Text(name)', 'widget.child!']
  for (const [n, one] of held.entries()) {
    const plain = one.replace(/ \? (.+) : null/, ' ? $1 : const SizedBox()')
    assert.equal(await shownBy(inList(`Row(children: [Text('а'), ${n % 2 ? 'Flexible' : 'Expanded'}(child: ${plain}), Text('в')])`), dress('Row', { '/direction': 'flex-col' })), inList(`Column(children: [Text('а'), ${plain}, Text('в')])`), one)
  }
  assert.equal(await shownBy(inList(`Row(children: [Text('а'), const Expanded(child: kLine), const Expanded(child: Text('б'))])`), dress('Row', { '/direction': 'flex-col' })), inList(`Column(children: [Text('а'), kLine, const Text('б')])`))
  assert.equal(await shownBy(inBody(`Column(children: [Text('а'), Expanded(child: ListView(children: [Text('б')]))])`), dress('Column', { '/direction': 'flex-row' })), inBody(`Row(children: [Text('а'), Expanded(child: ListView(children: [Text('б')]))])`))
  // A page has no end for the height of a row, so it is as high as what stands in it.
  assert.equal(await shownBy(inList(`Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text('а'), Text('б')])`), dress('Column', { '/direction': 'flex-row' })), inList(`Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('а'), Text('б')])`))
})

test('без доли места код блока стоит на том же расстоянии от края, что и его соседи', async () => {
  const page = (...lines) => `Scaffold(\n      body: Row(\n        children: [\n${lines.map((line) => `          ${line}\n`).join('')}        ],\n      ),\n    )`
  const share = ['Expanded(', '  child: Column(', '    children: [', "      Text('''а", "   б'''),", '    ],', '  ),', '),']
  const held = ['Column(', '  children: [', "    Text('''а", "   б'''),", '  ],', '),']
  // A line inside of a text stays where it is: the blanks before it are what the app shows.
  const at = (lines, by) => lines.map((line) => (/^ {3}б/.test(line) ? line : by + line))
  const written = (...lines) => page(...lines).replaceAll(/^ {10}( {3}б)/gm, '$1')
  const before = written(...share, "Text('в'),")
  /** The widget of the page with all its lines, as `shownBy` does not show it. */
  const linesBy = async (code, make) => /return ([^]*?);\n  \}\n\}/.exec((await edited(code, make)).code(PAGE))[1]
  const both = (at) => ({ type: 'wrap', id: at('Column'), last: at('Text', 1), direction: 'column', name: 'колонка' })
  assert.equal(await linesBy(before, both), written(
    'Expanded(', '  child: Column(', '    mainAxisSize: MainAxisSize.min,', '    spacing: AppSpacing.md,', '    children: [', ...at(held, '      '), "      Text('в'),", '    ],', '  ),', '),',
  ))
  assert.equal(await linesBy(before.replace("Text('в')", 'Card()'), move('Column', 0, (at) => ({ into: at('Card') }))), written('Card(', '  child: Column(', ...at(held.slice(1, -1), '  '), '  ),', '),'))
})

test('во всю ширину ряда блок растягивает его доля, а где границы нет, Tasweer так и говорит', async () => {
  const wide = (tag) => dress(tag, { '/w': 'w-full' })
  const [noWidth, noHeight] = ['Ширина', 'Высота'].map((side) => ({ message: `${side} здесь ничем не ограничена, растягиваться некуда. Задайте её числом.` }))
  assert.equal(await shownBy(inList(`Row(children: [Container(child: Text('а')), Text('б')])`), wide('Container')), inList(`Row(children: [Expanded(child: Container(child: Text('а'))), Text('б')])`))
  // What is left of a box that has said nothing but its width is an empty one, and that goes.
  assert.equal(await shownBy(inList(`Row(children: [Container(width: 20, child: Text('а')), Text('б')])`), wide('Container')), inList(`Row(children: [Expanded(child: Text('а')), Text('б')])`))
  assert.equal(await shownBy(inList(`Row(children: [Container(width: 20, color: Colors.red, child: Text('а')), Text('б')])`), wide('Container')), inList(`Row(children: [Expanded(child: Container(color: Colors.red, child: Text('а'))), Text('б')])`))
  assert.equal(await shownBy(inBody(`Column(children: [Container(child: Text('а'))])`), dress('Container', { '/h': 'h-full' })), inBody(`Column(children: [Expanded(child: Container(child: Text('а')))])`))
  assert.equal(await shownBy(inList(`Container(child: Text('а'))`), wide('Container')), inList(`Container(width: double.infinity, child: Text('а'))`))
  await assert.rejects(edited(inList(`Container(child: Text('а'))`), dress('Container', { '/h': 'h-full' })), noHeight)
  await assert.rejects(edited(inList(`Row(children: [Row(children: [Container(child: Text('а'))])])`), wide('Container')), noWidth)
  await assert.rejects(edited(inList(`Column(children: [Text('а')])`), dress('Text', { '/stretch': 'flex-1' })), noHeight)

  // All in a row are as high as the highest where the page has no end for them, unless one of them cannot tell how high it would like to be.
  const stretched = dress('Row', { '/items': 'items-stretch' })
  assert.equal(await shownBy(inList(`Row(children: [Text('а')])`), stretched), inList(`IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text('а')]))`))
  assert.equal(await shownBy(inBody(`Row(children: [Text('а')])`), stretched), inBody(`Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text('а')])`))
  await assert.rejects(edited(inList(`Row(children: [SizedBox(width: 10, height: 10, child: ListView())])`), stretched), noHeight)
})

test('чего без размера не бывает, того правка вида не ломает', async () => {
  const unsized = (side) => ({ message: `Без ${side} этому блоку здесь не хватит границы, и экран сломается. Сначала задайте размер ему или блоку вокруг.` })
  await assert.rejects(edited(inList(`Row(children: [Expanded(child: TextField())])`), dress('TextField', { '/stretch': null })), unsized('ширины'))
  assert.equal(await shownBy(inList(`Row(children: [Expanded(child: Container(child: Text('а')))])`), dress('Container', { '/stretch': null })), inList(`Row(children: [Container(child: Text('а'))])`))
  await assert.rejects(edited(inList(`Container(height: 100, child: PageView(children: [Text('а')]))`), dress('Container', { '/h': null })), unsized('высоты'))
  // Beside others in a page it may still have what is left.
  assert.equal(await shownBy(inBody(`Column(children: [Container(height: 100, child: ListView())])`), dress('Container', { '/h': null })), inBody(`Column(children: [Expanded(child: ListView())])`))
})

test('то, что лежит поверх других, оборачивается на своём месте, а унесённое оттуда получает размер', async () => {
  const [fill, sale] = [`Positioned.fill(child: Container(color: Colors.red))`, `Positioned(top: 8, right: 8, child: Text('скидка'))`]
  const page = (...cover) => inList(`SizedBox(width: 240, height: 120, child: Stack(children: [${cover.join(', ')}])), Text('а')`)
  const styled = (child) => inList(`SizedBox(width: 240, height: 120, child: DefaultTextStyle(style: TextStyle(fontSize: 14), child: ${child})), Text('а')`)
  assert.equal(await shownBy(page(fill, sale), wrap('Container')), page(`Positioned.fill(child: ${ROW}[Expanded(child: Container(color: Colors.red))]))`, sale))
  assert.equal(await shownBy(page(fill, sale), move('Container', 0, after('Text', 1))), page(sale).replace(/\]\)\)$/, ', Container(color: Colors.red, height: 120)]))'))
  // One that says its size itself takes that along.
  assert.equal(await shownBy(page(fill, sale), move('Stack', 0, after('Text', 1))), inList(`Text('а'), SizedBox(width: 240, height: 120, child: Stack(children: [${fill}, ${sale}]))`))
  assert.equal(await shownBy(styled(`Stack(children: [${fill}, ${sale}])`), move('Stack', 0, after('Text', 1))), styled('const SizedBox.shrink()').replace(/\]\)\)$/, `, SizedBox(height: 120, child: Stack(children: [${fill}, ${sale}]))]))`))
})

test('приложение целиком и свободное место никуда не переносятся', async () => {
  await assert.rejects(edited(`MaterialApp(home: Text('а'))`, wrap('MaterialApp')), { message: 'Это всё приложение целиком, рядом с ним ничего не поставить.' })
  const lone = { message: 'Свободному месту здесь некуда растянуться: оно бывает только в ряду или колонке с границей.' }
  const page = over('Spacer()', `Column(children: [Text('а')])`)
  await assert.rejects(edited(page, move('Spacer', 0, into('ListView'))), lone)
  await assert.rejects(edited(page, move('Spacer', 0, into('Column', 1))), lone)
  assert.match(await shownBy(over('Spacer()', `Row(children: [Text('а')])`), move('Spacer', 0, into('Row'))), /Row\(children: \[Text\('а'\), Spacer\(\)\]\)/)
})

test('что было сломано до правки, она не трогает', async () => {
  // The app shows nothing of it already, and to put it right is not what this edit is for.
  const broken = inList(`Column(children: [Text('а'), ListView(children: [Text('б')])])`)
  assert.equal(await shownBy(broken, wrap('Text')), broken.replace(`Text('а')`, `${ROW}[Text('а')])`))
  assert.equal(await shownBy(broken, copy('Text')), broken.replace(`Text('а')`, `Text('а'), Text('а')`))
  // A copy has the same room as what it is a copy of.
  const LIST = `ListView(children: [Text('б')])`
  assert.equal(await shownBy(broken, copy('ListView', 1)), broken.replace(LIST, `${LIST}, ${LIST}`))
})

test('вокруг пункта меню ничего не ставится: сколько ему места, знает само меню', async () => {
  const menu = (items) => inList(`ListTile(title: Text('а'), trailing: PopupMenuButton<String>(itemBuilder: (context) => <PopupMenuEntry<String>>[${items}]))`)
  const [one, two] = ['one', 'two'].map((value) => `PopupMenuItem<String>(value: '${value}', child: ListTile(title: Text('б')))`)
  assert.equal(await shownBy(menu(`${one}, PopupMenuDivider()`), copy('PopupMenuItem')), menu(`${one}, ${one}, PopupMenuDivider()`))
  assert.equal(await shownBy(menu(`${one}, ${two}`), move('PopupMenuItem', 1, (at) => ({ before: at('PopupMenuItem') }))), menu(`${two}, ${one}`))
})

test('размер пишется так, как пишет их проект, и новый блок можно выбрать и изменить', async () => {
  const lab = await edited(over(`Expanded(child: PageView(children: [Text('б')]))`, `Text('а')`), move('PageView', 0, into('ListView')))
  const box = lab.at(PAGE, 'SizedBox')
  assert.match(lab.widget(PAGE, 'SizedBox'), /\+[\w-]+:10\d\d$/)
  await lab.project.stage({ type: 'class', target: box, changes: { '/h': 'h-120' } }, 'высота')
  assert.match(lab.code(PAGE), /SizedBox\(height: 120, child: PageView/)
})

test('в начале и в конце строки списка блок не шире своего содержимого, а новый встаёт сбоку', async () => {
  const tile = (end) => inList(`ListTile(title: Text('а'), trailing: ${end})`)
  const BOX = `Container(color: Colors.white, child: Row(children: [Icon(Icons.home), Expanded(child: Text('б'))]))`
  assert.equal(
    await shownBy(inList(`${BOX}, ListTile(title: Text('а'), trailing: Icon(Icons.add))`), move('Container', 0, after('Icon', 1))),
    tile(`${ROW.replace('AppSpacing.md', '8')}[Icon(Icons.add), Container(color: Colors.white, child: Row(children: [Icon(Icons.home), Text('б')]))])`),
  )
  const turned = await shownBy(tile(`Column(crossAxisAlignment: CrossAxisAlignment.end, children: [Text('б'), Text('в')])`), dress('Column', { '/direction': 'flex-row' }))
  assert.equal(turned, tile(`Row(crossAxisAlignment: CrossAxisAlignment.end, mainAxisSize: MainAxisSize.min, children: [Text('б'), Text('в')])`))
  assert.equal(await shownBy(inList(`Divider(), ListTile(title: Text('а'), trailing: Column(children: [Text('б')]))`), move('Divider', 0, after('Text', 1))), tile(`Column(children: [Text('б'), SizedBox(width: 200, child: Divider())])`))
  await assert.rejects(shownBy(tile(`SizedBox(width: 20, child: Text('б'))`), dress('SizedBox', { '/w': 'w-full' })), /Ширина здесь ничем не ограничена/)
  // The title has all that is left.
  assert.equal(await shownBy(inList(`ListTile(title: Column(children: [Text('а'), Text('б')]))`), dress('Column', { '/direction': 'flex-row' })), inList(`ListTile(title: Row(children: [Text('а'), Text('б')]))`))
})
