import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dress, edited, PAGE, pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
/** The size of the screen by the names that people give to it. */
const before = `    final size = MediaQuery.of(context).size;\n    final half = size.width * 0.5;\n`
const SCREEN = `import 'package:flutter/material.dart';

extension ScreenOf on BuildContext {
  Size get screen => MediaQuery.sizeOf(this);
  double get wide => MediaQuery.of(this).size.width;
}

class Sizes {
  static double card = Get.width * 0.8;
}
`
const files = { 'lib/screen.dart': SCREEN }
const nameOf = (widget) => widget.match(/^(?:const )?(\w+)/)[1]
const lab = await shop(files)
async function lookOf(widget, more = { before }) {
  lab.put(PAGE, pageWith(widget, { imports: `\nimport 'screen.dart';\n`, ...more }))
  lab.project.load({ edits: [], sources: {} })
  return (await lab.project.model()).elements[lab.at(PAGE, nameOf(widget))].className
}
/** What the page gives after a change of its first widget, on one line. */
async function dressed(widget, changes, more = { before }) {
  const now = (await edited(widget, dress(nameOf(widget), changes), { files, ...more })).code(PAGE)
  return now.slice(now.indexOf('return ') + 7, now.lastIndexOf(';\n  }\n}')).replace(/\s*\n\s*/g, ' ')
}
const NOWHERE = { message: 'Здесь код не знает размера экрана. Задайте размер в пикселях.' }

test('размер, который код берёт от экрана, виден как его доля', async () => {
  for (const [widget, classes, more] of [
    ['Container(width: MediaQuery.of(context).size.width)', 'w-100.vw'],
    ['Container(width: MediaQuery.sizeOf(context).width * 0.5, height: MediaQuery.heightOf(context) * .35)', 'w-50.vw h-35.vh'],
    ['Container(width: size.width / 3, height: 0.25 * size.height)', 'w-33.3.vw h-25.vh'],
    // A width may be a share of the height too.
    ['Container(width: size.height * 0.2)', 'w-20.vh'],
    ['Container(width: half)', 'w-50.vw'],
    ['Container(width: context.wide * 0.4, height: context.screen.height)', 'w-40.vw h-100.vh'],
    ['Container(width: Get.width * 0.6, height: Get.height / 4)', 'w-60.vw h-25.vh'],
    ['Container(width: Sizes.card)', 'w-80.vw'],
    ['Container(padding: EdgeInsets.symmetric(horizontal: size.width * 0.05, vertical: 12))', 'px-5.vw py-12'],
    [`Text('а', style: TextStyle(fontSize: size.width * 0.045))`, 'text-4.5.vw'],
    ['Container(decoration: BoxDecoration(borderRadius: BorderRadius.circular(size.width * 0.03)))', 'rounded-3.vw'],
    ['CircleAvatar(radius: size.width * 0.1)', 'size-20.vw'],
    [`Column(children: [Text('а'), SizedBox(height: size.height * 0.02), Text('б'), SizedBox(height: 8), Text('в')])`, 'flex flex-col gap-[2.vh,8]'],
  ]) assert.deepEqual([(await lookOf(widget, more)).classes, (await lookOf(widget, more)).busy], [classes, []], widget)
  // The rest of the screen is worked out, and so is what nobody can follow.
  for (const width of ['size.width - 40', 'size.width * (count > 2 ? 0.5 : 0.3)', 'other.width * 0.5', 'size.shortestSide * 0.5']) assert.deepEqual((await lookOf(`Container(width: ${width})`, { before: `${before}    final int count = 3;\n    final other = lookUp();\n` })).busy, ['w'], width)
})

test('другая доля пишется теми же словами', async () => {
  for (const [widget, changes, after, more] of [
    ['Container(width: MediaQuery.of(context).size.width * 0.5)', { '/w': 'w-80.vw' }, 'Container(width: MediaQuery.of(context).size.width * 0.8)'],
    // A bare number goes on with what stands there.
    ['Container(width: size.width * .5)', { '/w': 'w-45' }, 'Container(width: size.width * .45)'],
    ['Container(width: 0.5 * size.width)', { '/w': 'w-60' }, 'Container(width: 0.6 * size.width)'],
    ['Container(width: size.width / 3)', { '/w': 'w-25' }, 'Container(width: size.width / 4)'],
    ['Container(width: size.width / 3)', { '/w': 'w-40' }, 'Container(width: size.width * 0.4)'],
    ['Container(width: size.width * 0.5)', { '/w': 'w-100' }, 'Container(width: size.width)'],
    ['Container(width: size.width)', { '/w': 'w-90' }, 'Container(width: size.width * 0.9)'],
    // The same share in other words is no change.
    ['Container(width: size.width / 3, height: 8)', { '/w': 'w-33.3.vw', '/h': 'h-9' }, 'Container(width: size.width / 3, height: 9)'],
    ['Container(width: half)', { '/w': 'w-60' }, 'Container(width: size.width * 0.6)'],
    ['Container(width: Sizes.card)', { '/w': 'w-60' }, 'Container(width: size.width * 0.6)', { before, imports: `\nimport 'screen.dart';\n` }],
    ['Container(width: size.width * 0.5)', { '/w': 'w-[120px]' }, 'Container(width: 120)'],
    ['Container(padding: EdgeInsets.symmetric(horizontal: size.width * 0.05, vertical: 12))', { '/px': 'px-10', '/py': 'py-10' }, 'Container(padding: EdgeInsets.symmetric(horizontal: size.width * 0.1, vertical: 10))'],
    ['CircleAvatar(radius: size.width * 0.1)', { '/size': 'size-30' }, 'CircleAvatar(radius: size.width * 0.15)'],
  ]) assert.equal(await dressed(widget, changes, more), after, widget)
})

test('новая доля пишется так, как размер экрана называет код вокруг', async () => {
  const imports = `\nimport 'screen.dart';\n`
  for (const [widget, changes, after, more] of [
    ['const SizedBox(width: 200)', { '/w': 'w-50.vw' }, 'SizedBox(width: size.width * 0.5)', { before }],
    ['const SizedBox(width: 200)', { '/w': 'w-50.vw' }, 'SizedBox(width: MediaQuery.sizeOf(context).width * 0.5)', {}],
    ['Container(height: 200)', { '/h': 'h-100.vh' }, 'Container(height: context.screen.height)', { imports }],
    [`const Card(child: Padding(padding: EdgeInsets.all(8), child: Text('а')))`, { '/m': 'm-5.vw' }, `Card(margin: EdgeInsets.all(size.width * 0.05), child: const Padding(padding: EdgeInsets.all(8), child: Text('а')))`, { before }],
    [`Text('а', style: const TextStyle(fontSize: 12))`, { '/fontSize': 'text-5.vw' }, `Text('а', style: TextStyle(fontSize: size.width * 0.05))`, { before }],
    // Of several ways to say it the one that this file goes by.
    ['Row(children: [Container(width: 200), SizedBox(height: MediaQuery.of(context).size.height / 4)])', { '/w': 'w-50.vw' }, 'Row(children: [Container(width: MediaQuery.of(context).size.width * 0.5), SizedBox(height: MediaQuery.of(context).size.height / 4)])', { imports, tag: 'Container' }],
    // Here the name means something else.
    ['LayoutBuilder(builder: (context, size) => Container(width: 20))', { '/w': 'w-50.vw' }, 'LayoutBuilder(builder: (context, size) => Container(width: MediaQuery.sizeOf(context).width * 0.5))', { before, tag: 'Container' }],
  ]) {
    const { tag = nameOf(widget), ...about } = more
    const now = (await edited(widget, dress(tag, changes), { files, ...about })).code(PAGE)
    assert.equal(now.slice(now.indexOf('return ') + 7, now.lastIndexOf(';\n  }\n}')).replace(/\s*\n\s*/g, ' '), after, widget)
  }
  // Packages have words of their own for it, and need no context.
  const own = (first) => `import 'package:flutter/material.dart';\n${first}\nclass Maker {\n  Widget make() => Container(width: 20);\n}\n`
  const made = async (first, more) => (await edited(own(first), dress('Container', { '/w': 'w-50.vw' }), { files: more })).code(PAGE)
  assert.match(await made(`import 'package:flutter_screenutil/flutter_screenutil.dart';\n`), /=> Container\(width: 0\.5\.sw\);/)
  const get = { 'get/lib/get.dart': 'class Get {\n  static double get width => 1;\n}\n' }
  assert.match(await made(`import '../get/lib/get.dart';\n`, { ...get, 'lib/start.dart': 'final app = GetMaterialApp();\n' }), /=> Container\(width: Get\.width \* 0\.5\);/)
  // An app that is not made with it has no screen there.
  await assert.rejects(made(`import '../get/lib/get.dart';\n`, get), NOWHERE)
  await assert.rejects(made(''), NOWHERE)
})

test('промежутки в долях экрана', async () => {
  const column = (gap, more = `Text('в')`) => `Column(children: [Text('а'), ${gap}, Text('б'), ${more}])`
  for (const [widget, gap, after] of [
    [column('SizedBox(height: size.height * 0.02)', `SizedBox(height: 8), Text('в')`), 'gap-[3.vh,12]', column('SizedBox(height: size.height * 0.03)', `SizedBox(height: 12), Text('в')`)],
    // One size for all of them is in pixels where some are.
    [column('SizedBox(height: size.height * 0.02)', `SizedBox(height: 8), Text('в')`), 'gap-12', column('SizedBox(height: 12)', `SizedBox(height: 12), Text('в')`)],
    [column('SizedBox(height: size.height * 0.02)', `SizedBox(height: 8), Text('в')`), 'gap-[2.vh,12px]', column('SizedBox(height: size.height * 0.02)', `SizedBox(height: 12), Text('в')`)],
    // A new one is made like the one that is there.
    [column('SizedBox(height: size.height / 50)'), 'gap-2.5.vh', column('SizedBox(height: size.height / 40)', `SizedBox(height: size.height / 40), Text('в')`)],
    [`Column(spacing: 8, children: [Text('а'), Text('б')])`, 'gap-2.vh', `Column(spacing: size.height * 0.02, children: [Text('а'), Text('б')])`],
  ]) assert.equal(await dressed(widget, { '/gap': gap }), after, `${widget} ${gap}`)
  // Where the box is made, the code does not know the screen.
  const own = `import 'package:flutter/material.dart';\n\nclass Page extends StatefulWidget {\n  const Page({super.key});\n\n  @override\n  State<Page> createState() => _PageState();\n}\n\nclass _PageState extends State<Page> {\n  final gap = const SizedBox(height: 8);\n\n  @override\n  Widget build(BuildContext context) => Column(children: [Text('а'), gap, Text('б')]);\n}\n`
  assert.match((await edited(own, dress('Column', { '/gap': 'gap-2.vh' }))).code(PAGE), /Column\(children: \[Text\('а'\), SizedBox\(height: MediaQuery\.sizeOf\(context\)\.height \* 0\.02\), Text\('б'\)\]\)/)
})
