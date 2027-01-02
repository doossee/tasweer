import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { EditError } from '../src/errors.js'
import { placesOf, Shadow, usedOn } from '../src/flutter/shadow.js'
import { deskFor, pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const [HOME, CART, CARD, BADGE] = ['lib/pages/home_page.dart', 'lib/pages/cart_page.dart', 'lib/widgets/product_card.dart', 'lib/widgets/app_badge.dart']

const lab = await shop()
/** The code of one widget after an edit of its look, or of that of a widget in it. */
async function dressed(widget, changes, { tag = widget.match(/^(?:const )?([\w.]+)/)[1], ...more } = {}) {
  const file = 'lib/page.dart'
  lab.put(file, pageWith(widget, more))
  lab.project.load({ edits: [], sources: {} })
  await lab.project.stage({ type: 'class', target: lab.at(file, tag), changes })
  const code = lab.code(file)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}
const looks = async (cases) => {
  for (const [widget, changes, after, more] of cases) assert.equal(await dressed(widget, changes, more), after)
}

test('вид текста пишется в его стиль, а стиль темы остаётся стилем темы', () => looks([
  [`Text('а')`, { '/color': 'text-primary' }, `Text('а', style: TextStyle(color: Theme.of(context).colorScheme.primary))`],
  // What depends on the theme cannot be made once for the whole app.
  [`const Text('а')`, { '/color': 'text-primary' }, `Text('а', style: TextStyle(color: Theme.of(context).colorScheme.primary))`],
  [`const Text('а')`, { '/fontSize': 'text-20' }, `const Text('а', style: TextStyle(fontSize: 20))`],
  // Each thing is changed where it stands, and what is new comes behind.
  [`Text('а', style: TextStyle(fontSize: 14, height: 1.2))`, { '/fontSize': 'text-20', '/weight': 'font-semibold' }, `Text('а', style: TextStyle(fontSize: 20, height: 1.2, fontWeight: FontWeight.w600))`],
  [`Text('а', style: TextStyle(fontSize: 14, height: 1.2))`, { '/fontSize': null, '/leading': null, '/weight': 'font-semibold' }, `Text('а', style: TextStyle(fontWeight: FontWeight.w600))`],
  [`Text('а', style: TextStyle(fontSize: 14, height: 1.2))`, { '/fontSize': null, '/leading': null }, `Text('а')`],
  [`Text('а', style: TextStyle(fontSize: 14))`, { '/fontSize': null }, `Text('а')`],
  [`Text('а', style: Theme.of(context).textTheme.bodyMedium)`, { '/weight': 'font-bold' }, `Text('а', style: Theme.of(context).textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.bold))`],
  [`Text('а', style: Theme.of(context).textTheme.bodyMedium)`, { '/typo': 'textstyle-titleMedium' }, `Text('а', style: Theme.of(context).textTheme.titleMedium)`],
  [`Text('а', style: theme.textTheme.bodyMedium)`, { '/color': 'text-outline' }, `Text('а', style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.outline))`, { before: '    final theme = Theme.of(context);\n' }],
  [`Text('а')`, { '/align': 'text-center', '/line': 'line-through', '/tracking': 'tracking-[0.5px]', '/leading': 'leading-1.5' }, `Text('а', textAlign: TextAlign.center, style: const TextStyle(decoration: TextDecoration.lineThrough, letterSpacing: 0.5, height: 1.5))`],
  [`Text('а')`, { '/long': 'truncate' }, `Text('а', maxLines: 1, overflow: TextOverflow.ellipsis)`],
  [`Text('а')`, { '/color': 'text-[#FF0000]/50' }, `Text('а', style: const TextStyle(color: Color(0x80FF0000)))`],
]))

test('вид блока пишется туда, где его держит Flutter', () => looks([
  [`Container(child: Text('а'))`, { '/p': 'p-16', '/bg': 'bg-Colors.white' }, `Container(padding: const EdgeInsets.all(16), color: Colors.white, child: Text('а'))`],
  [`Container(padding: const EdgeInsets.all(16), child: Text('а'))`, { '/pl': 'pl-24' }, `Container(padding: const EdgeInsets.only(left: 24, top: 16, right: 16, bottom: 16), child: Text('а'))`],
  [`Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), child: Text('а'))`, { '/px': null }, `Container(padding: const EdgeInsets.symmetric(vertical: 2), child: Text('а'))`],
  // A container has either a colour or a decoration, and never both.
  [`Container(color: Colors.white, child: Text('а'))`, { '/radius': 'rounded-12' }, `Container(decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)), child: Text('а'))`],
  [`Container(child: Text('а'))`, { '/shadow': 'shadow-3' }, `Container(decoration: BoxDecoration(boxShadow: kElevationToShadow[3]), child: Text('а'))`],
  [`Container(width: 100, height: 40, child: Text('а'))`, { '/w': 'w-full', '/h': null }, `Container(width: double.infinity, child: Text('а'))`],
  [`Card(child: Text('а'))`, { '/bg': 'bg-surface', '/shadow': 'shadow-2' }, `Card(color: Theme.of(context).colorScheme.surface, elevation: 2, child: Text('а'))`],
  [`const Icon(Icons.search, size: 20)`, { '/size': 'size-32', '/color': 'text-Colors.red' }, `const Icon(Icons.search, size: 32, color: Colors.red)`],
  [`Image.asset('a.png', width: 40)`, { '/w': 'w-80', '/fit': 'object-cover' }, `Image.asset('a.png', width: 80, fit: BoxFit.cover)`],
  // Everything around it that was made once goes on being that, piece by piece.
  [`const Card(child: Padding(padding: EdgeInsets.all(8), child: Text('а')))`, { '/color': 'text-primary' }, `Card(child: Padding(padding: const EdgeInsets.all(8), child: Text('а', style: TextStyle(color: Theme.of(context).colorScheme.primary))))`, { tag: 'Text' }],
]))

test('новое значение пишется так же, как было написано прежнее', () => looks([
  // FlutterFlow writes all of its paddings this way.
  [`Padding(padding: EdgeInsetsDirectional.fromSTEB(24.0, 0.0, 24.0, 0.0), child: Text('а'))`, { '/pl': 'pl-48' }, `Padding(padding: EdgeInsetsDirectional.fromSTEB(48.0, 0.0, 24.0, 0.0), child: Text('а'))`],
  [`const Padding(padding: EdgeInsets.fromLTRB(8, 4, 8, 4), child: Text('а'))`, { '/pb': 'pb-12' }, `const Padding(padding: EdgeInsets.fromLTRB(8, 4, 8, 12), child: Text('а'))`],
  [`Padding(padding: EdgeInsetsDirectional.fromSTEB(24.0, 0.0, 24.0, 0.0), child: Text('а'))`, { '/px': 'px-16', '/py': 'py-16' }, `Padding(padding: const EdgeInsetsDirectional.all(16.0), child: Text('а'))`],
  [`Padding(padding: EdgeInsets.all(12.0), child: Text('а'))`, { '/px': 'px-20' }, `Padding(padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 12.0), child: Text('а'))`],
  [`Padding(padding: EdgeInsets.only(left: 12.5, /* as on the drawing */ top: 4), child: Text('а'))`, { '/pl': 'pl-16' }, `Padding(padding: EdgeInsets.only(left: 16, /* as on the drawing */ top: 4), child: Text('а'))`],
  [`Container(width: 48.0, height: 48.0, decoration: BoxDecoration(borderRadius: BorderRadius.circular(8.0)))`, { '/w': 'w-72', '/h': 'h-[60.5px]', '/radius': 'rounded-12' }, `Container(width: 72.0, height: 60.5, decoration: BoxDecoration(borderRadius: BorderRadius.circular(12.0)))`],
]))

test('что не прочитать, стоит в коде как стояло, пока меняется остальное', () => looks([
  // A phone keeps room for its bars, and only the code can ask how much.
  [`Container(padding: EdgeInsets.only(left: 8, top: MediaQuery.of(context).padding.top + 16))`, { '/pl': 'pl-20' }, `Container(padding: EdgeInsets.only(left: 20, top: MediaQuery.of(context).padding.top + 16))`],
  [`Container(padding: EdgeInsets.fromLTRB(16, 8, 16, media.viewInsets.bottom))`, { '/px': 'px-20' }, `Container(padding: EdgeInsets.fromLTRB(20, 8, 20, media.viewInsets.bottom))`, { before: '    final media = MediaQuery.of(context);\n' }],
  [`Container(padding: EdgeInsets.symmetric(horizontal: 16, vertical: spaceOf(context)))`, { '/pl': 'pl-20' }, `Container(padding: EdgeInsets.only(left: 20, top: spaceOf(context), right: 16, bottom: spaceOf(context)))`],
  [`Container(padding: EdgeInsets.symmetric(horizontal: 16, vertical: spaceOf(context)))`, { '/py': 'py-4' }, `Container(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4))`],
  // The colour of a line may be picked by the code, and each line may have its own.
  [`Container(decoration: BoxDecoration(border: Border.all(color: isNew ? Colors.red : Colors.white)))`, { '/borderWidth': 'border-4' }, `Container(decoration: BoxDecoration(border: Border.all(color: isNew ? Colors.red : Colors.white, width: 4)))`],
  [`Container(decoration: BoxDecoration(border: Border(top: BorderSide(color: Colors.red), bottom: BorderSide(color: Colors.white, width: 3))))`, { '/borderT': 'border-t-4' }, `Container(decoration: BoxDecoration(border: const Border(top: BorderSide(color: Colors.red, width: 4), bottom: BorderSide(color: Colors.white, width: 3))))`],
  [`Container(decoration: BoxDecoration(border: Border.all(color: colorOf(context), width: 2)))`, { '/borderB': 'border-b-0' }, `Container(decoration: BoxDecoration(border: Border(top: BorderSide(color: colorOf(context), width: 2), right: BorderSide(color: colorOf(context), width: 2), left: BorderSide(color: colorOf(context), width: 2))))`],
  // What it is told besides goes on, and so does the way in which somebody has written a colour.
  [`Container(decoration: BoxDecoration(border: Border.all(color: Color(0xffe5e7eb), width: 1.0, strokeAlign: BorderSide.strokeAlignOutside)))`, { '/borderWidth': 'border-4' }, `Container(decoration: BoxDecoration(border: Border.all(color: Color(0xffe5e7eb), width: 4.0, strokeAlign: BorderSide.strokeAlignOutside)))`],
  // What is made once as a whole says so only once.
  [`ElevatedButton(style: ElevatedButton.styleFrom(side: BorderSide(color: const Color(0xffe5e7eb))), child: Text('а'), onPressed: null)`, { '/borderWidth': 'border-2' }, `ElevatedButton(style: ElevatedButton.styleFrom(side: const BorderSide(color: Color(0xffe5e7eb), width: 2)), child: Text('а'), onPressed: null)`],
  [`ElevatedButton(style: ElevatedButton.styleFrom(side: BorderSide(color: colorOf(context))), child: Text('а'), onPressed: null)`, { '/borderWidth': 'border-2' }, `ElevatedButton(style: ElevatedButton.styleFrom(side: BorderSide(color: colorOf(context), width: 2)), child: Text('а'), onPressed: null)`],
]))

test('у формы блока меняется скругление, а рамка вокруг неё остаётся', () => looks([
  [`Card(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8), side: BorderSide(color: Colors.red, width: 2)), child: Text('а'))`, { '/radius': 'rounded-full' }, `Card(shape: const StadiumBorder(side: BorderSide(color: Colors.red, width: 2)), child: Text('а'))`],
  [`Card(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8), side: BorderSide(color: colorOf(context))), child: Text('а'))`, { '/radius': 'rounded-full' }, `Card(shape: StadiumBorder(side: BorderSide(color: colorOf(context))), child: Text('а'))`],
  [`Card(shape: const StadiumBorder(side: BorderSide(color: Colors.red)), child: Text('а'))`, { '/radius': 'rounded-12' }, `Card(shape: RoundedRectangleBorder(side: const BorderSide(color: Colors.red), borderRadius: BorderRadius.circular(12)), child: Text('а'))`],
  [`Card(shape: StadiumBorder(side: const BorderSide(color: Colors.red)), child: Text('а'))`, { '/radius': 'rounded-0' }, `Card(shape: const RoundedRectangleBorder(side: BorderSide(color: Colors.red), borderRadius: BorderRadius.zero), child: Text('а'))`],
  [`Card(shape: const StadiumBorder(side: BorderSide(color: Colors.red)), child: Text('а'))`, { '/radius': null }, `Card(shape: const RoundedRectangleBorder(side: BorderSide(color: Colors.red)), child: Text('а'))`],
  [`Card(shape: const StadiumBorder(), child: Text('а'))`, { '/radius': null }, `Card(child: Text('а'))`],
  [`Card(shape: const StadiumBorder(), child: Text('а'))`, { '/radius': 'rounded-12' }, `Card(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)), child: Text('а'))`],
]))

test('если рамку копиям говорят снаружи, у формы меняется только скругление', async () => {
  const own = (shape) => `${pageWith(`Column(children: [Box(tone: Colors.red), Box(tone: Colors.white)])`)}\nclass Box extends StatelessWidget {\n  const Box({super.key, required this.tone});\n  final Color tone;\n\n  @override\n  Widget build(BuildContext context) => Card(shape: ${shape}, child: Text('а'));\n}\n`
  for (const [before, util, after] of [
    ['StadiumBorder(side: BorderSide(color: tone))', 'rounded-12', 'RoundedRectangleBorder(side: BorderSide(color: tone), borderRadius: BorderRadius.circular(12))'],
    ['StadiumBorder(side: BorderSide(color: tone))', null, 'RoundedRectangleBorder(side: BorderSide(color: tone))'],
    ['RoundedRectangleBorder(borderRadius: BorderRadius.circular(8), side: BorderSide(color: tone))', 'rounded-full', 'RoundedRectangleBorder(borderRadius: BorderRadius.circular(999), side: BorderSide(color: tone))'],
  ]) {
    lab.put('lib/page.dart', own(before))
    lab.project.load({ edits: [], sources: {} })
    await lab.project.stage({ type: 'class', target: lab.at('lib/page.dart', 'Card'), changes: { '/radius': util } })
    assert.ok(lab.code('lib/page.dart').includes(`Card(shape: ${after}, child`), lab.code('lib/page.dart'))
  }
})

test('сторону, о которой решает телефон или код, поменять нельзя, а остальные можно', async () => {
  for (const [widget, tag, can, busy] of [
    [`Padding(padding: EdgeInsets.only(left: 8, top: MediaQuery.of(context).padding.top), child: Text('а'))`, 'Padding', 'px pl pr pb', 'p py pt'],
    [`Padding(padding: EdgeInsets.fromLTRB(8, 8, 8, isBig ? 8 : 4), child: Text('а'))`, 'Padding', 'px pl pt pr', 'p py pb'],
    [`Padding(padding: MediaQuery.of(context).viewInsets, child: Text('а'))`, 'Padding', '', 'p px py pl pt pr pb'],
    [`SizedBox(height: MediaQuery.paddingOf(context).top, child: Text('а'))`, 'SizedBox', 'w', 'h'],
    // The width of the screen is only a size: another one may take its place.
    [`SizedBox(width: MediaQuery.of(context).size.width, child: Text('а'))`, 'SizedBox', 'w h', ''],
  ]) {
    lab.put('lib/page.dart', pageWith(widget))
    lab.project.load({ edits: [], sources: {} })
    const { className } = (await lab.project.model()).elements[lab.at('lib/page.dart', tag)]
    const about = (properties) => properties.filter((property) => /^(p\w?|w|h)$/.test(property)).join(' ')
    assert.deepEqual([about(className.can), about(className.busy)], [can, busy], widget)
  }
})

test('раскладка меняется порядком, выравниванием и отступами', () => looks([
  [`Row(children: [Text('а'), Text('б')])`, { '/gap': 'gap-8', '/justify': 'justify-between', '/items': 'items-start' }, `Row(spacing: 8, mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.start, children: [Text('а'), Text('б')])`],
  [`Row(spacing: 8, children: [Text('а')])`, { '/direction': 'flex-col' }, `Column(spacing: 8, children: [Text('а')])`],
  [`Row(children: [Text('а'), Text('б')])`, { '/stretch': 'flex-1' }, `Row(children: [Expanded(child: Text('а')), Text('б')])`, { tag: 'Text' }],
  [`Row(children: [Expanded(child: Text('а')), Text('б')])`, { '/stretch': 'flex-2' }, `Row(children: [Expanded(flex: 2, child: Text('а')), Text('б')])`, { tag: 'Text' }],
  [`Row(children: [Expanded(child: Text('а')), Text('б')])`, { '/stretch': null }, `Row(children: [Text('а'), Text('б')])`, { tag: 'Text' }],
  [`Stack(children: [Positioned(top: 8, left: 8, child: Text('а'))])`, { '/top': 'top-24', '/left': null, '/right': 'right-0' }, `Stack(children: [Positioned(top: 24, right: 0, child: Text('а'))])`, { tag: 'Text' }],
  [`SizedBox(height: 8)`, { '/h': 'h-24' }, `SizedBox(height: 24)`],
  [`SizedBox(height: 8, child: Text('а'))`, { '/w': 'w-24' }, `SizedBox(height: 8, width: 24, child: Text('а'))`],
]))

test('у промежутка между блоками один размер', async () => {
  for (const [widget, can] of [[`SizedBox(height: 8)`, ['h']], [`SizedBox(width: 8)`, ['w']], [`SizedBox(width: 8, height: 8)`, ['w', 'h']], [`SizedBox(height: 8, child: Icon(Icons.home))`, ['w', 'h']]]) {
    lab.put('lib/page.dart', pageWith(widget))
    lab.project.load({ edits: [], sources: {} })
    const { elements } = await lab.project.model()
    assert.deepEqual(elements[lab.at('lib/page.dart', 'SizedBox')].className.can, can, widget)
  }
})

test('отступы и цвета проекта берутся по именам, и файл с ними подключается сам', async () => {
  await assert.rejects(dressed(`Container(color: isOn ? Colors.white : Colors.red)`, { '/bg': 'bg-primary' }), /собирается в коде/)
  await dressed(`Column(children: [Text('а')])`, { '/gap': 'gap-AppSpacing.md' })
  assert.match(lab.code('lib/page.dart'), /^import 'package:flutter\/material\.dart';\n\nimport 'theme\/colors\.dart';\n/)
  assert.match(lab.code('lib/page.dart'), /Column\(spacing: AppSpacing\.md, children/)
  const { theme, colors, colorValues } = await lab.project.model()
  assert.deepEqual([theme.spacing['AppSpacing.lg'], theme.plain, theme.typo.headlineSmall], [24, true, 24])
  assert.deepEqual(colors.slice(0, 3), ['AppColors.brand', 'AppColors.sand', 'primary'])
  assert.equal(colorValues['AppColors.brand'], '#2E7D5B')
})

/** What an edit makes of the shop: the file it is in, what stood there, and what stands there now. */
async function changes(edit, ...replaced) {
  lab.project.load({ edits: [], sources: {} })
  const done = await lab.project.stage(edit(lab.at))
  const files = new Map()
  for (const [file, from, to] of replaced) {
    const before = files.get(file) ?? lab.onDisk(file)
    assert.ok(before.includes(from), `${file} has no\n${from}`)
    files.set(file, before.replace(from, () => to))
  }
  for (const [file, code] of files) assert.equal(lab.code(file), code)
  assert.deepEqual([...new Set(lab.project.edits.map((e) => e.file))].sort(), [...files.keys()].sort())
  return done
}

test('слова и настройки виджета меняются там, где они стоят', async () => {
  await changes((at) => ({ type: 'text', id: at(HOME, 'Text', 1), index: 0, value: "Хлеб 'из печи' за $5" }), [HOME, `'Свежий хлеб каждый день'`, String.raw`'Хлеб \'из печи\' за \$5'`])
  await changes((at) => ({ type: 'text', id: at(HOME, 'Text', 2), index: 0, value: 'Всего:' }), [HOME, 'В корзине: $_count', 'Всего: $_count'])
  await changes((at) => ({ type: 'prop', id: at(HOME, 'AppButton', 1), name: 'tone', value: 'primary' }), [HOME, 'ButtonTone.quiet', 'ButtonTone.primary'])
  await changes((at) => ({ type: 'prop', id: at(HOME, 'ProductCard', 1), name: 'isNew', value: true }), [HOME, `price: '90')`, `price: '90', isNew: true)`])
  await changes((at) => ({ type: 'prop', id: at(HOME, 'ProductCard', 0), name: 'isNew', value: null }), [HOME, `, isNew: true)`, `)`])
  await changes(() => ({ type: 'literal', file: CART, index: 0, was: 'Багет', value: 'Батон' }), [CART, 'Багет', 'Батон'])
})

const COUNT = `          Text(
            'В корзине: $_count',
            style: TextStyle(color: theme.colorScheme.outline),
          ),
`
const deeper = (code, by = 4) => code.replace(/^(?=.)/gm, ' '.repeat(by))

test('блоки меняются местами, входят в ряды и выходят из них', async () => {
  await changes((at) => ({ type: 'move', id: at(HOME, 'Text', 2), place: { before: at(HOME, 'Text', 1) } }), [HOME, COUNT, ''], [HOME, `          // The first`, `${COUNT}          // The first`])
  // Two cards change places together with what lets them share the row.
  await changes((at) => ({ type: 'move', id: at(HOME, 'ProductCard', 1), place: { before: at(HOME, 'ProductCard', 0) } }), [HOME, `title: 'Ржаной', price: '120', isNew: true`, '§'], [HOME, `title: 'Багет', price: '90'`, `title: 'Ржаной', price: '120', isNew: true`], [HOME, '§', `title: 'Багет', price: '90'`])
  // `Expanded` has no meaning in a list, and what was made once in the row is made once there.
  await changes((at) => ({ type: 'move', id: at(HOME, 'ProductCard', 0), place: { after: at(HOME, 'Text', 2) } }),
    [HOME, `              Expanded(\n                child: ProductCard(title: 'Ржаной', price: '120', isNew: true),\n              ),\n`, ''],
    [HOME, COUNT, `${COUNT}          const ProductCard(title: 'Ржаной', price: '120', isNew: true),\n`])
  // A row that gets something of the page is not made once any more, but its other cards are.
  await changes((at) => ({ type: 'move', id: at(HOME, 'Text', 2), place: { after: at(HOME, 'ProductCard', 1) } }),
    [HOME, `${COUNT}          const Row(`, '          Row('],
    [HOME, `              Expanded(\n                child: ProductCard(title: 'Р`, `              const Expanded(\n                child: ProductCard(title: 'Р`],
    [HOME, `              Expanded(\n                child: ProductCard(title: 'Багет', price: '90'),\n              ),\n`, `              const Expanded(\n                child: ProductCard(title: 'Багет', price: '90'),\n              ),\n${deeper(COUNT)}`])
  await changes((at) => ({ type: 'move', id: at(CARD, 'AppBadge'), place: { after: at(CARD, 'Text', 1) } }), [CARD, `              if (isNew) const AppBadge(text: 'Новое'),\n`, ''], [CARD, `            ),\n          ),\n        ],`, `            ),\n          ),\n          if (isNew) const AppBadge(text: 'Новое'),\n        ],`])
})

test('блок можно повторить, убрать и обернуть', async () => {
  await changes((at) => ({ type: 'duplicate', id: at(HOME, 'ProductCard', 1) }), [HOME, `price: '90'),\n              ),\n`, `price: '90'),\n              ),\n              Expanded(\n                child: ProductCard(title: 'Багет', price: '90'),\n              ),\n`])
  await changes((at) => ({ type: 'remove', id: at(HOME, 'Text', 2) }), [HOME, COUNT, ''])
  await changes((at) => ({ type: 'wrap', id: at(CART, 'Divider'), direction: 'box' }),
    [CART, `import '../widgets/app_button.dart';`, `import '../theme/colors.dart';\nimport '../widgets/app_button.dart';`],
    [CART, `            const Divider(),\n`, `            Container(\n              padding: const EdgeInsets.all(AppSpacing.md),\n              child: const Divider(),\n            ),\n`])
  await changes((at) => ({ type: 'wrap', id: at(CART, 'Divider'), last: at(CART, 'Text', 3), direction: 'column' }),
    [CART, `import '../widgets/app_button.dart';`, `import '../theme/colors.dart';\nimport '../widgets/app_button.dart';`],
    [CART, `            const Divider(),\n            const Text('Итого 210 ₽', textAlign: TextAlign.end),\n`, `            Column(\n              mainAxisSize: MainAxisSize.min,\n              spacing: AppSpacing.md,\n              children: [\n                const Divider(),\n                const Text('Итого 210 ₽', textAlign: TextAlign.end),\n              ],\n            ),\n`])
})

test('вместе с последним, что в нём было, уходит и то, без чего его не видно', async () => {
  const file = 'lib/page.dart'
  const without = async (tag, widget) => {
    lab.put(file, pageWith(widget))
    lab.project.load({ edits: [], sources: {} })
    await lab.project.stage({ type: 'remove', id: lab.at(file, tag) })
    const code = lab.code(file)
    return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}')).replace(/\s+/g, ' ')
  }
  // A button without its words cannot be seen, and a place for something that is gone holds nothing.
  assert.equal(await without('Text', `Row(children: [FilledButton(onPressed: () {}, child: const Text('Да')), const Divider()])`), 'Row(children: [const Divider()])')
  assert.equal(await without('Text', `Column(children: [Center(child: Padding(padding: EdgeInsets.all(8), child: Text('Да'))), const Divider()])`), 'Column(children: [const Divider()])')
  // A card is seen when it is empty, and so may a component of the project be.
  assert.equal(await without('Icon', `Column(children: [Card(child: Icon(Icons.home)), const Divider()])`), 'Column(children: [Card(), const Divider()])')
  // Something else is still there.
  assert.equal(await without('Text', `Column(children: [Center(child: Row(children: [Text('Да'), const Divider()]))])`), 'Column(children: [Center(child: Row(children: [const Divider()]))])')
  // The page itself stays, whatever stood on it.
  assert.equal(await without('Text', `Center(child: Text('Да'))`), 'Center()')
})

test('новое вставляется готовым: со словами для пробы и со своим файлом', async () => {
  await changes((at) => ({ type: 'insert', block: 'heading', place: { before: at(HOME, 'Text', 1) } }), [HOME, `          // The first`, `          Text('Заголовок', style: theme.textTheme.headlineSmall),\n          const SizedBox(height: 8),\n          // The first`])
  await changes((at) => ({ type: 'insert', componentKey: `${CARD}#ProductCard`, place: { after: at(CART, 'Divider') } }),
    [CART, `import '../widgets/app_button.dart';`, `import '../widgets/app_button.dart';\nimport '../widgets/product_card.dart';`],
    [CART, `const Divider(),\n`, `const Divider(),\n            const ProductCard(title: 'Заголовок', price: '1 200 ₽'),\n`])
  await changes((at) => ({ type: 'insert', block: 'text', place: { into: at(HOME, 'Scaffold') } }), [HOME, `            ],\n          ),\n        ],\n      ),`, `            ],\n          ),\n          const Text('Текст'),\n        ],\n      ),`])
  await assert.rejects(changes((at) => ({ type: 'insert', block: 'text', place: { after: at(HOME, 'AppBar') } })), /место только для одного блока/)
  await assert.rejects(changes((at) => ({ type: 'insert', componentKey: `${CARD}#ProductCard`, place: { after: at(CARD, 'Text', 1) } })), /внутрь него самого/)
  assert.deepEqual((await lab.project.model()).insertable.map(({ name }) => name).sort(), ['AppBadge', 'AppButton', 'ProductCard'])
})

test('файлы, которые зовут друг друга от начала проекта, читаются и пишутся так же', async () => {
  const cart = fs.readFileSync(path.join(lab.root, CART), 'utf8').replace("'../widgets/", "'/widgets/")
  const { project, at, elements, code } = await shop({ [CART]: cart, 'lib/pages/new_page.dart': `import 'package:flutter/material.dart';\n\nclass NewPage extends StatelessWidget {\n  const NewPage({super.key});\n\n  @override\n  Widget build(BuildContext context) => Column(children: [Text('Новая')]);\n}\n` })
  assert.equal(elements(CART).find((el) => el.tag === 'AppButton').thing.name, 'AppButton')
  await project.stage({ type: 'insert', componentKey: `${CARD}#ProductCard`, place: { after: at(CART, 'Divider') } })
  assert.match(code(CART), /import '\/widgets\/app_button\.dart';\nimport '\/widgets\/product_card\.dart';\n/)
  // A file that names no other one goes by what most of them do.
  const all = Object.fromEntries(['lib/main.dart', HOME, CARD].map((file) => [file, fs.readFileSync(path.join(lab.root, file), 'utf8').replace(/^import '(?:\.\.\/)?((?:pages|widgets|theme)\/|(?=app_))/gm, (line, dir) => `import '/${dir || 'widgets/'}`)]))
  const next = await shop({ ...all, [CART]: cart })
  assert.equal(next.elements(HOME).find((el) => el.tag === 'ProductCard').thing.name, 'ProductCard')
  next.put('lib/pages/new_page.dart', `import 'package:flutter/material.dart';\n\nclass NewPage extends StatelessWidget {\n  const NewPage({super.key});\n\n  @override\n  Widget build(BuildContext context) => Column(children: [Text('Новая')]);\n}\n`)
  await next.project.stage({ type: 'insert', componentKey: `${CARD}#ProductCard`, place: { after: next.at('lib/pages/new_page.dart', 'Text') } })
  assert.match(next.code('lib/pages/new_page.dart'), /import 'package:flutter\/material\.dart';\n\nimport '\/widgets\/product_card\.dart';\n/)
})

test('блок переходит на другую страницу вместе с тем, что ему нужно', async () => {
  const ROW = `          const Row(
            spacing: 16,
            children: [
              Expanded(
                child: ProductCard(title: 'Ржаной', price: '120', isNew: true),
              ),
              Expanded(
                child: ProductCard(title: 'Багет', price: '90'),
              ),
            ],
          ),
`
  await changes((at) => ({ type: 'move', id: at(HOME, 'Row', 0), place: { after: at(CART, 'Divider') } }),
    [HOME, `import '../widgets/product_card.dart';\n`, ''], [HOME, ROW, ''],
    [CART, `import '../widgets/app_button.dart';\n`, `import '../widgets/app_button.dart';\nimport '../widgets/product_card.dart';\n`], [CART, `const Divider(),\n`, `const Divider(),\n${deeper(ROW, 2)}`])
  // The name for the theme stays behind, and the other page has none.
  const HEADING = `          Text(\n            'Свежий хлеб каждый день',\n            style: theme.textTheme.headlineSmall,\n          ),\n`
  await changes((at) => ({ type: 'move', id: at(HOME, 'Text', 1), place: { after: at(CART, 'Divider') } }),
    [HOME, `          // The first thing that people see.\n${HEADING}          const SizedBox(height: 8),\n`, ''],
    [CART, `const Divider(),\n`, `const Divider(),\n${deeper(HEADING, 2).replace('theme.', 'Theme.of(context).')}`])
  await assert.rejects(changes((at) => ({ type: 'move', id: at(HOME, 'AppButton', 0), place: { after: at(CART, 'Divider') } })), /показывает данные, которых здесь нет/)
  await assert.rejects(changes((at) => ({ type: 'move', id: at(CART, 'ListTile'), place: { after: at(HOME, 'Row', 1) } })), /данные, которых здесь нет/)
})

test('правки складываются: новый блок можно менять, переносить и отменять', async () => {
  const { project, at, code, onDisk } = lab
  project.load({ edits: [], sources: {} })
  const { select } = await project.stage({ type: 'insert', componentKey: `${CARD}#ProductCard`, place: { after: at(CART, 'Divider') } })
  await project.stage({ type: 'prop', id: select, name: 'title', value: 'Бородинский' })
  await project.stage({ type: 'move', id: select, place: { after: at(CART, 'AppButton') } })
  await project.stage({ type: 'text', id: at(CART, 'Text', 0), index: 0, value: 'Ваша корзина' })
  assert.match(code(CART), /AppButton\(label: 'Оформить', onPressed: \(\) \{\}\),\n {12}const ProductCard\(title: 'Бородинский', price: '1 200 ₽'\),\n/)
  assert.match(code(CART), /const Text\('Ваша корзина'\)/)
  assert.ok(!code(CART).includes('/*tsv'))
  // The same string is changed twice, and that is one edit. Put back, it is none.
  project.load({ edits: [], sources: {} })
  for (const [was, value] of [['В корзину', 'Взять'], ['Взять', 'Беру']]) await project.stage({ type: 'literal', file: HOME, index: 0, was, value })
  assert.deepEqual([project.edits.length, code(HOME).includes("label: 'Беру'")], [1, true])
  await project.stage({ type: 'literal', file: HOME, index: 0, was: 'Беру', value: 'В корзину' })
  assert.deepEqual([project.edits.length, code(HOME)], [0, onDisk(HOME)])
})

test('слова, которые виджету передаёт страница, ищутся рядом с ней', async () => {
  const { project } = lab
  project.load({ edits: [], sources: {} })
  const find = async (text, files) => (await project.findWords({ text, files })).literals.map(({ file, name, line }) => [file, name, line])
  // «Багет» stands on two pages.
  assert.deepEqual(await find('Багет', [CARD, HOME]), [[HOME, 'title', 45]])
  assert.deepEqual(await find('Багет', [CART]), [[CART, '_items', 5]])
  assert.deepEqual(await find('Новое', [BADGE, CARD]), [[CARD, 'text', 31]])
  assert.deepEqual(await find('90', [CARD, HOME]), [[HOME, 'price', 45]])
})

test('приложение собирается с каждой правкой, но не тогда, когда блок только примеряют к месту', async () => {
  const { project, at } = lab
  project.load({ edits: [], sources: {} })
  const asked = []
  project.compile = async (files) => void asked.push(files)
  try {
    const [first, second] = [0, 1].map((n) => at(HOME, 'ProductCard', n))
    assert.equal(await project.refusal(() => project.stageAll([{ type: 'move', id: second, place: { before: first } }])), null)
    assert.deepEqual([asked, project.edits], [[], []])
    await project.stageAll([{ type: 'prop', id: second, name: 'price', value: '80' }])
    assert.deepEqual([asked, project.edits.length], [[[HOME]], 1])
  } finally {
    project.compile = undefined
  }
})

test('у каждого виджета известно его место в коде, который выполняется', async () => {
  const { project, at, elements } = lab
  project.load({ edits: [], sources: {} })
  await project.stage({ type: 'insert', block: 'heading', place: { before: at(HOME, 'Text', 1) } })
  const live = project.shown(project.read(HOME))
  const places = placesOf(live)
  const plain = lab.code(HOME).split('\n')
  for (const { at, tag } of places) {
    const [line, column] = at.split(':').map(Number)
    assert.ok(plain[line - 1].slice(column - 1).startsWith(tag.split('.').at(-1)), `${at} ${tag}`)
  }
  const { id, said } = places.find(({ said }) => said?.includes(null))
  // The id is the one that the widget has had from the beginning, though it stands a line lower now.
  assert.deepEqual([id, said], ['lib/pages/home_page.dart:34:11', ['В корзине: ', null]])
  // The heading is new, and so is the room between it and the text.
  assert.deepEqual(elements(HOME).filter((e) => e.id.includes('+')).map((e) => e.tag), ['Text', 'SizedBox'])
})

test('виджет узнаётся по своему коду и по тому, кто его строит', async () => {
  const { project, put } = lab
  const placesIn = async (widget, before = '', imports = '') => {
    put('lib/page.dart', pageWith(widget, { before, imports }))
    project.load({ edits: [], sources: {} })
    return Object.fromEntries(placesOf(project.shown(project.read('lib/page.dart'))).map((place) => [place.tag, place]))
  }
  const [was, is] = [await placesIn(`Column(children: [Text('Да'), Card(child: Text('Нет'))])`), await placesIn(`Column(\n      children: [\n        Text('Да'),\n        Card(child: Text('Нет')),\n      ],\n    )`)]
  // Another layout of the same code makes the same widget.
  assert.equal(was.Column.sum, is.Column.sum)
  // One with something else in it is another one, though its own code is the same.
  const other = await placesIn(`Column(children: [Text('Да'), Card(child: Text('Другое'))])`)
  assert.notEqual(was.Column.sum, other.Column.sum)
  assert.deepEqual([was.Column.own, was.Card.own, was.Text.own], [other.Column.own, other.Card.own, other.Text.own])
  const large = await placesIn(`Column(children: [Text('Да'), Card(child: Text('Нет', textAlign: TextAlign.center))])`)
  assert.deepEqual([large.Card.own === was.Card.own, large.Text.own === was.Text.own], [true, false])
  // Words that a widget is told are apart from the rest of what it is told.
  const [mine, its] = [await placesIn(`AppButton(label: 'Да', onPressed: () {})`, '', `import 'widgets/app_button.dart';`), await placesIn(`AppButton(label: 'Нет', onPressed: () {})`, '', `import 'widgets/app_button.dart';`)]
  assert.deepEqual([mine.AppButton.words, its.AppButton.words, mine.AppButton.own], [['Да'], ['Нет'], its.AppButton.own])
  assert.deepEqual([was.Text.inside, was.Text.words, was.Text.said], ['', undefined, ['Нет']])
  // What a button does when it is pressed is asked at another time than the page around it.
  const { Center, Card, Text } = await placesIn(`Center(child: FilledButton(onPressed: () => showDialog(context: context, builder: (_) => Card()), child: Text('Да')))`)
  assert.equal(Text.home, Center.home)
  assert.equal(Card.home, -Center.home)
})

test('копия для запуска не трогает сам проект', async () => {
  const settings = { '.env': 'API=1', '.env.prod': 'API=2', '.keys/a.pem': 'x', '.idea/x': 'x', 'pubspec.yaml': 'name: shop\nflutter:\n  assets:\n    - .env\n    - .keys/\n' }
  const { root, put } = await shop({ ...settings, 'assets/logo.txt': 'x', 'web/index.html': '<html><head></head><body></body></html>', 'ios/x': '', 'lib/user.g.dart': 'const id = 6130210378454846384;' })
  const dir = path.join(root, '.tasweer', 'flutter')
  const shadow = new Shadow({ root, dir, sdk: '/nowhere', name: 'shop', entry: 'lib/main.dart', scripts: ['/phone.js', '/mirror.js'] })
  shadow.make({ takesArgs: false })
  const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8')
  const begins = () => read('lib/tasweer_bridge/main.dart')
  // What the app has kept the last time is there before its first line runs.
  assert.match(begins(), /import 'package:shop\/main\.dart' as app;[^]*\nFuture<void> main\(\) async \{\n {2}await unpack\(\);\n {2}standIn\(phone: TargetPlatform\.iOS, isOnlyThere: false, town: \(name: "[^"]+", country: '\w\w', latitude: -?[\d.]+, longitude: -?[\d.]+\), forBrowsers: true\);\n {2}begin\([^]*TargetPlatform\.iOS, isOnlyThere: false, sampled: \(\) => \(ways: samples\.ways, ground: samples\.ground\), added: added, given: given\);\n {2}run\(app\.main\);/)
  assert.doesNotMatch(begins(), /plugins/)
  assert.match(read('lib/tasweer_bridge/phone.dart'), /void standIn\(/)
  assert.match(read('lib/tasweer_bridge/version.dart'), /int version\(\) => 0;[^]*added\(\) => \{\};/)
  shadow.number(3, { keys: { Palette: ['success', 'faint'], Skin: ['colors.quiet'] }, from: { Skin: 'package:shop/skin.dart' } })
  assert.match(read('lib/tasweer_bridge/version.dart'), /int version\(\) => 3;[^]*added\(\) => \{\n {2}'Palette': \{'success': \(dynamic one\) => one\.success, 'faint': \(dynamic one\) => one\.faint\},\n {2}'Skin': \{'colors\.quiet': \(dynamic one\) => one\.colors\.quiet\},\n\};/)
  // One that is no part of the theme of Flutter is asked itself.
  assert.match(read('lib/tasweer_bridge/version.dart'), /import 'package:shop\/skin\.dart' as part0;[^]*given\(\) => \{\n {2}'Skin': \(BuildContext context\) => part0\.Skin\.of\(context\),\n\};/)
  assert.match(read('web/index.html'), /<head>\n {2}<script src="\/phone\.js" data-app="shop"><\/script>\n {2}<script src="\/mirror\.js" data-app="shop"><\/script>/)
  assert.equal(read('assets/logo.txt'), 'x')
  // The app cannot be made without the files that it takes along, whatever they are called.
  assert.deepEqual([read('.env'), read('.env.prod'), read('.keys/a.pem'), fs.existsSync(path.join(dir, '.idea'))], ['API=1', 'API=2', 'x', false])
  assert.equal(shadow.copy('lib/user.g.dart'), true)
  assert.deepEqual([read('lib/user.g.dart'), shadow.copy('lib/user.g.dart')], ['const id = 6130210378454846464;', false])
  const { packages } = JSON.parse(read('.dart_tool/package_config.json'))
  assert.equal(packages.find((p) => p.name === 'shop').rootUri, '../')
  assert.equal(shadow.put(new Map([['lib/a.dart', 'x']])), true)
  assert.equal(shadow.put(new Map([['lib/a.dart', 'x']])), false)
  // Nothing is shown by itself until somebody asks for that, and then it stays when the app is made anew.
  const samples = () => read('lib/tasweer_bridge/sampled.dart')
  assert.match(samples(), /^\/\/ @dart=3\.8\nimport 'package:flutter\/widgets\.dart';\n\nMap<String, List<WidgetBuilder>> get ways => \{\};\n/)
  assert.deepEqual([shadow.sample('a sample'), shadow.sample('a sample')], [true, false])
  shadow.tidy(['lib/main.dart'])
  shadow.make({ takesArgs: false })
  assert.equal(samples(), 'a sample')
  shadow.sample(null)
  assert.match(samples(), /get ways => \{\};/)
  assert.equal(fs.existsSync(path.join(dir, 'lib/a.dart')), false)
  assert.equal(fs.existsSync(path.join(root, 'lib/tasweer_bridge')), false)
  // An app with plugins for browsers gives them their messages, and one that is told something at its start hears it.
  const config = JSON.parse(fs.readFileSync(path.join(root, '.dart_tool/package_config.json'), 'utf8'))
  put('.dart_tool/package_config.json', JSON.stringify({ ...config, packages: [...config.packages, { name: 'flutter_web_plugins', rootUri: 'file:///nowhere', packageUri: 'lib/' }] }))
  shadow.renew()
  shadow.make({ takesArgs: true })
  assert.match(begins(), /import 'package:flutter_web_plugins\/flutter_web_plugins\.dart' as plugins;[^]*Future<void> main\(List<String> args\) async \{\n {2}await unpack\(\);\n {2}standIn\(phone: TargetPlatform\.iOS, isOnlyThere: false, town: \(.*\), forBrowsers: true, pass: plugins\.webPluginRegistrar\.handleFrameworkMessage\);[^]*\n {2}run\(\(\) => \(app\.main as dynamic Function\(List<String>\)\)\(args\)\);/)
  put('ios/x', null)
  fs.rmSync(path.join(root, 'ios'), { recursive: true })
  fs.rmSync(path.join(root, 'web'), { recursive: true })
  assert.deepEqual(usedOn(root), { phone: 'android', isOnPhone: true, isOnlyThere: true })
})

test('место виджета спрашивается у того, кто его знает в этой версии Flutter', async () => {
  const { root } = await shop()
  const sdk = path.join(root, 'sdk')
  const framework = path.join(sdk, 'packages/flutter/lib/src/widgets/framework.dart')
  fs.mkdirSync(path.dirname(framework), { recursive: true })
  const placed = (code) => {
    fs.writeFileSync(framework, code)
    new Shadow({ root, dir: path.join(root, 'copy'), sdk, name: 'shop', entry: 'lib/main.dart', scripts: ['/mirror.js'] }).make({ takesArgs: false })
    return fs.readFileSync(path.join(root, 'copy/lib/tasweer_bridge/place.dart'), 'utf8')
  }
  assert.match(placed('abstract class Widget {}'), /InspectorService|WidgetInspector/)
  assert.match(placed("@pragma('track-creation-locations')\nabstract class Widget {}"), /dart:developer/)
})

test('стол редактора работает с проектом Flutter так же, как с сайтом', async (t) => {
  const { root, onDisk } = await shop()
  const { desk, call } = await deskFor(t, root)
  const model = await call('model')
  assert.deepEqual([model.platform, model.onPhone, model.broken], ['flutter', true, []])
  const find = (test) => Object.values(model.elements).find(test)
  const badge = find((e) => e.file === CARD && e.tag === 'AppBadge')
  const line = find((e) => e.file === CART && e.tag === 'Divider')
  await call('edit', { edit: { type: 'text', id: find((e) => e.texts[0]?.value === 'Корзина').id, index: 0, value: 'Ваша корзина' } })
  // An edit that the app cannot be made with leaves nothing behind.
  desk.project.compile = async () => {
    throw new EditError('С этой правкой приложение не собирается')
  }
  const refused = await call('edit', { edit: { type: 'remove', id: line.id } })
  desk.project.compile = undefined
  assert.deepEqual([refused.error, (await call('model')).edits.length], ['С этой правкой приложение не собирается', 1])
  await call('copy', { ids: [badge.id] })
  const pasted = await call('paste', { place: { after: line.id } })
  assert.equal(pasted.error, undefined)
  assert.equal(pasted.edits.length, 2)
  await call('apply', {})
  assert.match(onDisk(CART), /import '\.\.\/widgets\/app_badge\.dart';\n/)
  assert.match(onDisk(CART), /const Text\('Ваша корзина'\)/)
  assert.match(onDisk(CART), /const Divider\(\),\n {12}const AppBadge\(text: 'Новое'\),\n/)
  await call('undo', {})
  assert.doesNotMatch(onDisk(CART), /AppBadge|Ваша/)
})
