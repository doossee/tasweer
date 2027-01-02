// A block that the code builds of several widgets, one around another: what belongs to it, and where a change of its look or of its place is written.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placesOf } from '../src/flutter/shadow.js'
import { copy, move, pageWith, remove, shop, shownBy, wrap } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const FILE = 'lib/page.dart'
const SURFACE = 'Theme.of(context).colorScheme.surface'
const BUTTON = `OutlinedButton(onPressed: () {}, child: Text('а'))`

const lab = await shop()
/** Puts a widget on the page, and gives its blocks as the editor is told of them. */
async function blocksOf(widget, more) {
  lab.put(FILE, pageWith(widget, more))
  lab.project.load({ edits: [], sources: {} })
  const { elements } = await lab.project.model()
  return Object.values(elements).filter(({ file }) => file === FILE)
}
/** Changes the look of the block that a widget is a part of, `Text` or `Text 1` for the second, and gives the code. */
async function dressed(widget, which, changes, more) {
  await blocksOf(widget)
  const [tag, nth = '0'] = which.split(' ')
  await lab.project.stage({ type: 'class', target: lab.at(FILE, tag, Number(nth)), changes, ...more })
  const code = lab.code(FILE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}')).replace(/\s*\n\s*/g, ' ')
}
const looks = (cases) => async () => {
  for (const [widget, which, changes, after, more] of cases) assert.equal(await dressed(widget, which, changes, more), after)
}
const refused = (cases) => async () => {
  for (const [widget, which, changes, why] of cases) await assert.rejects(dressed(widget, which, changes), why)
}

const PAINTED = `Container(padding: const EdgeInsets.all(8), color: Colors.white, child: Text('а'))`
const PADDED = `Padding(padding: const EdgeInsets.all(8), child: Text('а'))`
const APART = `Padding(padding: const EdgeInsets.all(8), child: Container(color: Colors.white, child: Text('а')))`

test('каждая правка вида идёт в тот виджет блока, который за неё отвечает', looks([
  [PAINTED, 'Text', { '/p': 'p-16', '/fontSize': 'text-20', '/bg': 'bg-surface' }, `Container(padding: const EdgeInsets.all(16), color: ${SURFACE}, child: Text('а', style: const TextStyle(fontSize: 20)))`],
  [PADDED, 'Text', { '/p': 'p-12' }, `Padding(padding: const EdgeInsets.all(12), child: Text('а'))`],
  // The room around something painted is outside of the block, and that in it is inside.
  [APART, 'Text', { '/m': 'm-16' }, `Padding(padding: const EdgeInsets.all(16), child: Container(color: Colors.white, child: Text('а')))`],
  [APART, 'Text', { '/m': null, '/mx': 'mx-4' }, `Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Container(color: Colors.white, child: Text('а')))`],
  [APART, 'Text', { '/p': 'p-4' }, `Padding(padding: const EdgeInsets.all(8), child: Container(color: Colors.white, padding: const EdgeInsets.all(4), child: Text('а')))`],
  [`SizedBox(width: 90, child: ${BUTTON})`, 'OutlinedButton', { '/w': 'w-200', '/h': 'h-56' }, `SizedBox(width: 200, height: 56, child: ${BUTTON})`],
  [`SizedBox(width: 90, child: Image.asset('a.png'))`, 'Image.asset', { '/w': 'w-40' }, `SizedBox(width: 40, child: Image.asset('a.png'))`],
  [`Card(child: Padding(padding: const EdgeInsets.all(8), child: Text('а')))`, 'Text', { '/p': 'p-4', '/bg': 'bg-surface', '/radius': 'rounded-20', '/m': 'm-0' },
    `Card(color: ${SURFACE}, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)), margin: EdgeInsets.zero, child: Padding(padding: const EdgeInsets.all(4), child: Text('а')))`],
  [`AspectRatio(aspectRatio: 2, child: Container(color: Colors.white, child: Text('а')))`, 'Text', { '/aspect': 'aspect-square', '/bg': 'bg-surface' }, `AspectRatio(aspectRatio: 1, child: Container(color: ${SURFACE}, child: Text('а')))`],
  [`Stack(children: [Positioned(top: 4, left: 4, child: Text('а')), Text('б')])`, 'Text', { '/p': 'p-4', '/bg': 'bg-surface', '/top': 'top-8' },
    `Stack(children: [Positioned(top: 8, left: 4, child: Container(padding: const EdgeInsets.all(4), color: ${SURFACE}, child: Text('а'))), Text('б')])`],
]))

test('чего у блока в коде ещё нет, то появляется вместе с правкой', looks([
  [`Text('а')`, 'Text', { '/p': 'p-8' }, PADDED],
  [`Text('а')`, 'Text', { '/bg': 'bg-surface' }, `Container(color: ${SURFACE}, child: Text('а'))`],
  [`Text('а')`, 'Text', { '/p': 'p-8', '/bg': 'bg-surface', '/radius': 'rounded-8', '/m': 'm-4' },
    `Container(padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: ${SURFACE}, borderRadius: BorderRadius.circular(8)), margin: const EdgeInsets.all(4), child: Text('а'))`],
  // What is there already becomes one that can say more.
  [PADDED, 'Text', { '/bg': 'bg-surface' }, `Container(padding: const EdgeInsets.all(8), color: ${SURFACE}, child: Text('а'))`],
  [`SizedBox(height: 90, child: Text('а'))`, 'Text', { '/p': 'p-8' }, `Container(height: 90, padding: const EdgeInsets.all(8), child: Text('а'))`],
  [`ColoredBox(color: Colors.white, child: Text('а'))`, 'Text', { '/p': 'p-8', '/radius': 'rounded-8' }, `Container(decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(8)), padding: const EdgeInsets.all(8), child: Text('а'))`],
  [BUTTON, 'OutlinedButton', { '/w': 'w-full' }, `SizedBox(width: double.infinity, child: ${BUTTON})`],
  [BUTTON, 'OutlinedButton', { '/w': 'w-200', '/h': 'h-56', '/m': 'm-8', '/opacity': 'opacity-50' }, `Padding(padding: const EdgeInsets.all(8), child: SizedBox(width: 200, height: 56, child: Opacity(opacity: 0.5, child: ${BUTTON})))`],
  [BUTTON, 'OutlinedButton', { '/maxW': 'max-w-300' }, `ConstrainedBox(constraints: const BoxConstraints(maxWidth: 300), child: ${BUTTON})`],
  [`Image.asset('a.png')`, 'Image.asset', { '/radius': 'rounded-8' }, `ClipRRect(borderRadius: BorderRadius.circular(8), child: Image.asset('a.png'))`],
  [`Icon(Icons.search)`, 'Icon', { '/m': 'm-8' }, `Padding(padding: const EdgeInsets.all(8), child: Icon(Icons.search))`],
  [`Row(children: [Text('а')])`, 'Row', { '/bg': 'bg-surface', '/p': 'p-8', '/gap': 'gap-8' }, `Container(color: ${SURFACE}, padding: const EdgeInsets.all(8), child: Row(spacing: 8, children: [Text('а')]))`],
  [`ListView(children: [Text('а')])`, 'ListView', { '/bg': 'bg-surface', '/h': 'h-200' }, `Container(color: ${SURFACE}, height: 200, child: ListView(children: [Text('а')]))`],
  // All that is made once for the whole app stays so, but for what now depends on the theme.
  [`const Text('а')`, 'Text', { '/p': 'p-8' }, `const Padding(padding: EdgeInsets.all(8), child: Text('а'))`],
  [`const Row(children: [Text('а'), Text('б')])`, 'Text', { '/p': 'p-8' }, `const Row(children: [Padding(padding: EdgeInsets.all(8), child: Text('а')), Text('б')])`],
  [`Row(children: const [Text('а'), Text('б')])`, 'Text', { '/bg': 'bg-surface' }, `Row(children: [Container(color: ${SURFACE}, child: const Text('а')), const Text('б')])`],
  // This one Flutter never makes once for the whole app.
  [`const Row(children: [Text('а'), Text('б')])`, 'Text', { '/maxW': 'max-w-300' }, `Row(children: [ConstrainedBox(constraints: const BoxConstraints(maxWidth: 300), child: const Text('а')), const Text('б')])`],
  // One of two that a condition shows.
  [`Text('а').toString() == '' ? Text('а') : Container(color: Colors.red, child: Text('б'))`, 'Text 1', { '/bg': 'bg-surface' }, `Text('а').toString() == '' ? Container(color: ${SURFACE}, child: Text('а')) : Container(color: Colors.red, child: Text('б'))`],
]))

test('виджет, которому больше нечего сказать о виде, уходит из кода', looks([
  [PAINTED, 'Text', { '/p': null }, `Container(color: Colors.white, child: Text('а'))`],
  [PAINTED, 'Text', { '/p': null, '/bg': null }, `Text('а')`],
  [PADDED, 'Text', { '/p': null }, `Text('а')`],
  [APART, 'Text', { '/m': null }, `Container(color: Colors.white, child: Text('а'))`],
  [`SizedBox(width: 90, child: ${BUTTON})`, 'OutlinedButton', { '/w': null }, BUTTON],
  [`Opacity(opacity: 0.5, child: Text('а'))`, 'Text', { '/opacity': null }, `Text('а')`],
  [`ClipRRect(borderRadius: BorderRadius.circular(8), child: Image.asset('a.png'))`, 'Image.asset', { '/radius': null }, `Image.asset('a.png')`],
  [`Center(child: Text('а'))`, 'Text', { '/selfAt': null }, `Text('а')`],
  [`SafeArea(child: SizedBox(height: 80, child: ${BUTTON}))`, 'OutlinedButton', { '/h': null }, `SafeArea(child: ${BUTTON})`],
  // Something has to stand there also when there is nothing in it.
  [`SafeArea(child: SizedBox(height: 80, child: 1 > 2 ? null : ${BUTTON}))`, 'SizedBox', { '/h': null }, `SafeArea(child: SizedBox(child: 1 > 2 ? null : ${BUTTON}))`],
  // A card is more than its look.
  [`Card(child: Padding(padding: const EdgeInsets.all(8), child: Text('а')))`, 'Text', { '/p': null }, `Card(child: Text('а'))`],
  // All the width of a row is a share of it, and that is said around the block.
  [`Row(children: [SizedBox(width: 90, child: ${BUTTON})])`, 'OutlinedButton', { '/w': 'w-full' }, `Row(children: [Expanded(child: ${BUTTON})])`],
  [`Stack(children: [Positioned(left: 4, child: SizedBox(width: 90, child: Text('а')))])`, 'Text', { '/w': null, '/left': 'left-8' }, `Stack(children: [Positioned(left: 8, child: Text('а'))])`],
  // What is round knows itself how large it is, and the words in it ask nothing of the row.
  [`Row(children: [CircleAvatar(child: Text('а'))])`, 'Text', { '/w': 'w-full' }, `Row(children: [CircleAvatar(child: SizedBox(width: double.infinity, child: Text('а')))])`],
]))

test('место содержимого в блоке и место самого блока', looks([
  [`Container(width: 200, height: 96, color: Colors.white, child: Text('а'))`, 'Text', { '/innerAt': 'place-right-bottom' }, `Container(width: 200, height: 96, color: Colors.white, alignment: Alignment.bottomRight, child: Text('а'))`],
  // Told a place of its own, a container takes all the width that there is. The block is to stay as wide as it was.
  [`Container(height: 96, color: Colors.white, child: Text('а'))`, 'Text', { '/innerAt': 'place-center' }, `Container(height: 96, color: Colors.white, child: Center(widthFactor: 1, child: Text('а')))`],
  [`Container(height: 96, color: Colors.white, child: Text('а'))`, 'Text', { '/innerAt': 'place-left' }, `Container(height: 96, color: Colors.white, child: Align(alignment: Alignment.centerLeft, widthFactor: 1, child: Text('а')))`],
  // A mere padding is no box: in one the whole block would get a place, and not what is in it.
  [`Column(children: [${PADDED}])`, 'Text', { '/innerAt': 'place-center' }, `Column(children: [Container(padding: const EdgeInsets.all(8), child: Center(widthFactor: 1, child: Text('а')))])`],
  // The page knows that the width is given from around.
  [`Container(height: 96, color: Colors.white, child: Text('а'))`, 'Text', { '/innerAt': 'place-left' }, `Container(height: 96, color: Colors.white, alignment: Alignment.centerLeft, child: Text('а'))`, { fixed: { x: true, y: true } }],
  [`Container(height: 96, color: Colors.white, child: const Center(child: Text('а')))`, 'Text', { '/innerAt': 'place-left' }, `Container(height: 96, color: Colors.white, child: const Align(alignment: Alignment.centerLeft, child: Text('а')))`],
  [`Container(height: 96, color: Colors.white, child: const Center(child: Text('а')))`, 'Text', { '/innerAt': null }, `Container(height: 96, color: Colors.white, child: const Text('а'))`],
  [`Container(height: 96, color: Colors.white, alignment: Alignment.center, child: Text('а'))`, 'Text', { '/innerAt': 'place-top' }, `Container(height: 96, color: Colors.white, alignment: Alignment.topCenter, child: Text('а'))`],
  [`SizedBox(height: 96, width: 96, child: Text('а'))`, 'Text', { '/innerAt': 'place-center' }, `Container(height: 96, width: 96, alignment: Alignment.center, child: Text('а'))`],
  [`Container(width: 44, height: 44, color: Colors.white, child: Icon(Icons.search))`, 'Container', { '/innerAt': 'place-center' }, `Container(width: 44, height: 44, color: Colors.white, alignment: Alignment.center, child: Icon(Icons.search))`],
  [`Stack(children: [Text('а'), Text('б')])`, 'Stack', { '/innerAt': 'place-center', '/bg': 'bg-surface' }, `Container(color: ${SURFACE}, child: Stack(alignment: Alignment.center, children: [Text('а'), Text('б')]))`],
  // With nothing painted around it, it is the block itself that stands there.
  [`Center(child: Text('а'))`, 'Text', { '/selfAt': 'stand-left-top' }, `Align(alignment: Alignment.topLeft, child: Text('а'))`],
  [`const Center(child: Text('а'))`, 'Text', { '/selfAt': 'stand-bottom' }, `const Align(alignment: Alignment.bottomCenter, child: Text('а'))`],
  [`Center(child: Text('а'))`, 'Text', { '/bg': 'bg-surface', '/p': 'p-8' }, `Center(child: Container(color: ${SURFACE}, padding: const EdgeInsets.all(8), child: Text('а')))`],
  [`Center(child: Text('а'))`, 'Text', { '/w': 'w-200' }, `Center(child: SizedBox(width: 200, child: Text('а')))`],
]))

test('круги от нажатия остаются видны над фоном и в скруглении', looks([
  [`InkWell(onTap: () {}, child: Padding(padding: const EdgeInsets.all(8), child: Text('а')))`, 'Text', { '/bg': 'bg-surface' }, `InkWell(onTap: () {}, child: Ink(padding: const EdgeInsets.all(8), color: ${SURFACE}, child: Text('а')))`],
  [`InkWell(onTap: () {}, child: Text('а'))`, 'Text', { '/bg': 'bg-surface', '/p': 'p-8', '/radius': 'rounded-8' },
    `InkWell(onTap: () {}, borderRadius: BorderRadius.circular(8), child: Ink(decoration: BoxDecoration(color: ${SURFACE}, borderRadius: BorderRadius.circular(8)), padding: const EdgeInsets.all(8), child: Text('а')))`],
  [`Material(color: Colors.white, child: InkWell(onTap: () {}, child: Padding(padding: const EdgeInsets.all(8), child: Text('а'))))`, 'Text', { '/radius': 'rounded-16', '/bg': 'bg-surface' },
    `Material(color: ${SURFACE}, borderRadius: BorderRadius.circular(16), child: InkWell(onTap: () {}, borderRadius: BorderRadius.circular(16), child: Padding(padding: const EdgeInsets.all(8), child: Text('а'))))`],
]))

test('одно и то же скругление у нескольких виджетов блока меняется у всех', looks([
  [`ClipRRect(borderRadius: BorderRadius.circular(12), child: Container(decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)), child: Text('а')))`, 'Text', { '/radius': 'rounded-20' },
    `ClipRRect(borderRadius: BorderRadius.circular(20), child: Container(decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)), child: Text('а')))`],
  [`ClipRRect(borderRadius: BorderRadius.circular(12), child: Container(decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)), child: Text('а')))`, 'Text', { '/radius': null }, `Container(decoration: BoxDecoration(color: Colors.white), child: Text('а'))`],
  [`Material(color: Colors.white, borderRadius: BorderRadius.circular(8), child: InkWell(onTap: () {}, borderRadius: BorderRadius.circular(8), child: Text('а')))`, 'Text', { '/radius': null }, `Material(color: Colors.white, child: InkWell(onTap: () {}, child: Text('а')))`],
]))

test('вся ширина ряда и вся высота колонки — это доля места, а не размер', looks([
  [`Row(children: [Text('а'), Text('б')])`, 'Text', { '/w': 'w-full', '/bg': 'bg-surface' }, `Row(children: [Expanded(child: Container(color: ${SURFACE}, child: Text('а'))), Text('б')])`],
  [`Column(children: [Text('а'), Text('б')])`, 'Text', { '/h': 'h-full', '/bg': 'bg-surface' }, `Column(children: [Expanded(child: Container(color: ${SURFACE}, child: Text('а'))), Text('б')])`],
  [`Row(children: [Expanded(child: Container(color: Colors.white, child: Text('а'))), Text('б')])`, 'Text', { '/stretch': null, '/w': 'w-90' }, `Row(children: [Container(color: Colors.white, width: 90, child: Text('а')), Text('б')])`],
]))

test('чего у такого блока во Flutter не бывает, того нельзя и задать', refused([
  // The room around a text that nobody sees the edge of is its padding.
  [`Text('а')`, 'Text', { '/m': 'm-4' }, /такого вида нет/],
  [`Icon(Icons.search)`, 'Icon', { '/bg': 'bg-surface' }, /такого вида нет/],
  [`Icon(Icons.search)`, 'Icon', { '/w': 'w-8' }, /такого вида нет/],
]))

/** The blocks of a page, one line for each: the widgets around it, itself, and its look. */
test('где стоит содержимое виджета из пакета, знает он сам', async () => {
  const imports = `import 'package:placed_boxes/placed_boxes.dart';\n`
  const box = async (widget) => (await blocksOf(widget, { imports })).find(({ tag }) => !/^(Row|Text)$/.test(tag)).className
  const own = await box(`BottomBox(child: Row(children: [Text('а')]))`)
  assert.deepEqual([own.classes, own.can.includes('innerAt'), own.busy], ['', false, ['innerAt']])
  // This one may be told another place, and where it is without that nobody can tell.
  const open = await box(`TopBox(child: Row(children: [Text('а')]))`)
  assert.deepEqual([open.classes, open.can.includes('innerAt'), open.busy], ['', true, ['innerAt']])
  const said = await box(`TopBox(alignment: Alignment.bottomRight, child: Row(children: [Text('а')]))`)
  assert.deepEqual([said.classes, said.can.includes('innerAt'), said.busy], ['place-right-bottom', true, []])
})

const told = (blocks) => blocks.map(({ tag, shells = [], className }) => `${[...shells, tag].join(' > ')}: ${className?.classes || '—'}`)

test('редактор узнаёт о блоках, а не о каждом виджете, из которых они собраны', async () => {
  const cases = [
    [PAINTED, ['Container > Text: p-8 bg-Colors.white']],
    [APART, ['Padding > Container > Text: m-8 bg-Colors.white']],
    [`Center(child: Padding(padding: const EdgeInsets.all(8), child: Text('а')))`, ['Center > Padding > Text: stand-center p-8']],
    [`Container(height: 96, color: Colors.white, child: const Center(child: Text('а')))`, ['Container > Center > Text: bg-Colors.white h-96 place-center']],
    [`SizedBox(width: 90, child: ${BUTTON})`, ['SizedBox > OutlinedButton: w-90', 'Text: —']],
    [`Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(children: [Text('а'), Text('б')])))`, ['Card > Padding > Column: p-12 flex flex-col', 'Text: —', 'Text: —']],
    [`InkWell(onTap: () {}, child: Padding(padding: const EdgeInsets.all(8), child: Row(children: [Text('а')])))`, ['InkWell > Padding > Row: p-8 flex flex-row', 'Text: —']],
    // Each of these is a block of its own: a box around something else that is seen, what scrolls, and a card with a width around it.
    [`Container(color: Colors.white, child: Icon(Icons.search))`, ['Container: bg-Colors.white', 'Icon: —']],
    [`SingleChildScrollView(child: Column(children: [Text('а')]))`, ['SingleChildScrollView: —', 'Column: flex flex-col', 'Text: —']],
    [`Container(padding: const EdgeInsets.all(8), child: Container(color: Colors.white, child: Text('а')))`, ['Container: p-8', 'Container > Text: bg-Colors.white']],
  ]
  for (const [widget, blocks] of cases) assert.deepEqual(told(await blocksOf(widget)), blocks, widget)
})

test('что блоку можно задать, собрано со всех его виджетов, а чего ещё нет, названо отдельно', async () => {
  const [badge] = await blocksOf(PAINTED)
  for (const one of ['fontSize', 'p', 'm', 'bg', 'radius', 'w', 'innerAt']) assert.ok(badge.className.can.includes(one), one)
  assert.deepEqual(badge.className.makes, ['opacity'])
  const [text] = await blocksOf(`Text('а')`)
  assert.ok(!text.className.can.includes('bg'))
  assert.deepEqual(text.className.makes, ['paint', 'radius', 'p', 'size', 'opacity'])
  // A sign has nothing behind it, and its room is outside.
  assert.deepEqual((await blocksOf('Icon(Icons.search)'))[0].className.makes, ['m', 'opacity'])
  // Words on a painted ground are a box: another block can be put to them.
  assert.equal(badge.takes, true)
  assert.ok(!text.takes)
})

test('страница знает, вокруг какого виджета блока появится то, чего в коде ещё нет', async () => {
  const cases = [
    [`Text('а')`, ['Text: paint radius p size opacity']],
    // Words in a padding get their ground around that, and more room around all. Where they stand in it is said right around them.
    [PADDED, ['Padding: paint radius m size', 'Text: opacity at']],
    [PAINTED, ['Container: opacity']],
    [`SizedBox(height: 40, child: Text('а'))`, ['SizedBox: m minW maxW minH maxH', 'Text: paint radius p opacity at']],
    [`ColoredBox(color: Colors.white, child: Text('а'))`, ['ColoredBox: borderWidth borderColor shadow clip m size opacity', 'Text: p at']],
    // A button that stands in the middle stays there with its room, and words alone would take that for a padding.
    [`Center(child: ${BUTTON})`, ['OutlinedButton: m size opacity', 'Text: paint radius p size opacity']],
    [`Center(child: Text('а'))`, ['Center: m', 'Text: paint radius p size opacity']],
    // The corners of a picture are cut off, and those of a ground that is there already.
    [`Image.asset('a.png')`, ['Image.asset: clip m minW maxW minH maxH opacity']],
    [`Stack(children: [Positioned(top: 4, child: Icon(Icons.search))])`, ['Stack: paint radius p size opacity', 'Icon: m opacity']],
    [`Column(children: [SizedBox(height: 8), Spacer()])`, ['Column: paint radius p size opacity']],
  ]
  for (const [widget, lacks] of cases) {
    await blocksOf(widget)
    const places = placesOf(lab.project.live(lab.project.read(FILE)))
    assert.deepEqual(places.flatMap((place) => (place.lacks ? [`${place.tag}: ${place.lacks}`] : [])), lacks, widget)
  }
})

test('вокруг того, что код ждёт именно таким, ничего не появляется', async () => {
  lab.put('lib/spin.dart', `import 'package:flutter/material.dart';

class Spin extends StatelessWidget {
  const Spin({super.key});
  Widget turned({int times = 1}) => this;

  @override
  Widget build(BuildContext context) => const Text('оборот');
}

extension Centered on Widget {
  Widget centered() => Center(child: this);
}

class Share extends StatelessWidget {
  const Share({super.key});

  @override
  Widget build(BuildContext context) => const Expanded(child: Text('доля'));
}

class Tabs {
  final List<Tab> _all = [];
  Widget? last;
  List<Tab> get all => _all;
}
`)
  const makes = async (widget, before = '', tag = widget.match(/^\w+/)[0]) => {
    lab.put(FILE, pageWith(widget, { imports: `import 'spin.dart';\n`, before }))
    lab.project.load({ edits: [], sources: {} })
    return Object.values((await lab.project.model()).elements).find((el) => el.file === FILE && el.tag === tag).className?.makes ?? []
  }
  assert.ok((await makes('Spin()')).includes('m'))
  // What is called on it is there for all widgets, or only for its own class.
  assert.ok((await makes('Spin().centered()')).includes('m'))
  assert.deepEqual(await makes('Spin().turned(times: 2)'), [])
  assert.deepEqual(await makes('Spin().turned().centered()'), [])
  // One that takes a share of its row would lose that in a box.
  assert.deepEqual(await makes('Row(children: [Share()])', '', 'Share'), [])
  // A list of tabs takes only tabs, also where another class has it.
  const set = (to) => makes(`Text('а')`, `    final tabs = Tabs();\n    ${to} = Tab(text: 'б');\n`, 'Tab')
  assert.deepEqual(await set('tabs.all[0]'), [])
  assert.ok((await set('tabs.last')).includes('m'))
})

test('то, что говорят виджету рядом с его видом, собрано со всего блока и пишется на своё место', async () => {
  const [card] = await blocksOf(`Card.outlined(child: Padding(padding: const EdgeInsets.all(8), child: Column(children: [Text('а')])))`)
  assert.deepEqual(card.settings.map(({ name }) => name), ['variant'])
  await lab.project.stage({ type: 'prop', id: card.id, name: 'variant', value: 'solid' })
  assert.match(lab.code(FILE), /Card\.filled\(child: Padding\(/)
  const [button] = await blocksOf(`Tooltip(message: 'Поделиться', child: IconButton(onPressed: () {}, icon: Icon(Icons.share)))`)
  const hint = button.settings.find(({ name }) => name === 'message')
  assert.equal(hint.as, 'tooltip')
  await lab.project.stage({ type: 'prop', id: button.id, name: 'message', value: 'Отправить' })
  assert.match(lab.code(FILE), /Tooltip\(message: 'Отправить', child: IconButton\(/)
})

test('блок переносится, копируется и убирается весь, вместе с виджетами вокруг него', async () => {
  const page = `Column(children: [Container(padding: const EdgeInsets.all(8), color: Colors.red, child: Text('а')), Text('б')])`
  const badge = `Container(padding: const EdgeInsets.all(8), color: Colors.red, child: Text('а'))`
  assert.equal(await shownBy(page, move('Text', 1, (at) => ({ before: at('Text') }))), `Column(children: [Text('б'), ${badge}])`)
  assert.equal(await shownBy(page, move('Text', 0, (at) => ({ after: at('Text', 1) }))), `Column(children: [Text('б'), ${badge}])`)
  assert.equal(await shownBy(page, copy('Text')), `Column(children: [${badge}, ${badge}, Text('б')])`)
  assert.equal(await shownBy(page, remove('Text')), `Column(children: [Text('б')])`)
  assert.equal(await shownBy(page, wrap('Text')), `Column(children: [Row(mainAxisSize: MainAxisSize.min, spacing: AppSpacing.md, children: [${badge}]), Text('б')])`)
  // The place in the middle is that of the block: what is put beside it comes in there too.
  assert.equal(await shownBy(`Center(child: Text('а'))`, copy('Text')), `Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Text('а'), Text('а')]))`)
  const wide = `Column(children: [SizedBox(width: 90, child: ${BUTTON}), Text('б')])`
  assert.equal(await shownBy(wide, (at) => ({ type: 'insert', place: { before: at('OutlinedButton') }, block: 'text' })), `Column(children: [const Text('Текст'), SizedBox(width: 90, child: ${BUTTON}), Text('б')])`)
})

test('в плашку со словами можно положить ещё один блок', async () => {
  const page = `Column(children: [Container(color: Colors.red, child: Text('а')), Text('б'), Icon(Icons.search)])`
  assert.equal(await shownBy(page, (at) => ({ type: 'insert', place: { into: at('Text') }, block: 'text' })),
    `Column(children: [Container(color: Colors.red, child: Column(mainAxisSize: MainAxisSize.min, children: [Text('а'), const Text('Текст')])), Text('б'), Icon(Icons.search)])`)
  assert.equal(await shownBy(page, move('Text', 1, (at) => ({ into: at('Text') }))),
    `Column(children: [Container(color: Colors.red, child: Column(mainAxisSize: MainAxisSize.min, children: [Text('а'), Text('б')])), Icon(Icons.search)])`)
  // An icon belongs beside the words, wherever it comes from.
  assert.equal(await shownBy(page, move('Icon', 0, (at) => ({ into: at('Text') }))),
    `Column(children: [Container(color: Colors.red, child: Row(mainAxisSize: MainAxisSize.min, spacing: 8, children: [Text('а'), Icon(Icons.search)])), Text('б')])`)
})

test('правка, записанная до этого, по-прежнему говорит об одном виджете', async () => {
  await dressed(APART, 'Text', { '/p': 'p-20' })
  const session = structuredClone(lab.project.state())
  const [{ joined, ...edit }] = session.edits
  assert.equal(joined, true)
  lab.project.load({ ...session, edits: [{ ...edit, target: lab.widget(FILE, 'Padding'), was: 'p-8' }] })
  assert.match(lab.code(FILE), /return Padding\(padding: const EdgeInsets\.all\(20\), child: Container\(color: Colors\.white, child: Text\('а'\)\)\);/)
})
