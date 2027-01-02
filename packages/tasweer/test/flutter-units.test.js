import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { countOf, inUnit, propertyOf, sizesOf, unitFor } from '../src/classes.js'
import { SCREEN } from '../src/flutter/project.js'
import { Shadow } from '../src/flutter/shadow.js'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
const SIZES = `import '${SCREEN}';\n`
const imports = `${SIZES}import 'package:gap/gap.dart';\n`
/** A block whose sizes grow with the screen, as such projects have them. */
const BLOCK = `Container(padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 8.h), child: Text('а', style: TextStyle(fontSize: 14.sp)))`

const lab = await shop()
const nameOf = (widget) => widget.match(/^(?:const )?([\w.]+)/)[1]
async function lookOf(widget, { tag = nameOf(widget), ...more } = {}) {
  lab.put(PAGE, pageWith(widget, { imports, ...more }))
  lab.project.load({ edits: [], sources: {} })
  return (await lab.project.model()).elements[lab.at(PAGE, tag)].className
}
/** The code of one widget after an edit of its look, or of that of a widget in it. */
async function dressed(widget, changes, { tag = nameOf(widget), ...more } = {}) {
  await lookOf(widget, { tag, ...more })
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, tag), changes })
  const code = lab.code(PAGE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}

test('за числом в классе стоит то, в чём оно посчитано', () => {
  assert.deepEqual(['p-16', 'p-16.w', 'border-1.5.w', 'text-14.sp', 'p-[16px]', 'p-AppSpacing.md', 'w-full', null].map(countOf), [{ n: 16, unit: '' }, { n: 16, unit: 'w' }, { n: 1.5, unit: 'w' }, { n: 14, unit: 'sp' }, null, null, null, null])
  // Nothing is nothing in any of them, and what has been said is not said again.
  assert.deepEqual(['p-16', 'p-0', 'p-16.h', 'p-[16px]'].map((one) => inUnit(one, 'w')), ['p-16.w', 'p-0', 'p-16.h', 'p-[16px]'])
  assert.deepEqual(['text-14.sp', 'rounded-12.r', 'border-1.5.w', 'border-t-1.w', 'text-Colors.red', 'border-Colors.red'].map(propertyOf), ['fontSize', 'radius', 'borderWidth', 'borderT', 'color', 'borderColor'])
  const units = { across: 'w', along: 'h', radius: 'r' }
  assert.deepEqual(['px', 'py', 'radius', 'p'].map((property) => unitFor(property, null, units)), ['w', 'h', 'r', ''])
  assert.deepEqual([unitFor('gap', null, units, 'flex flex-row'), unitFor('gap', null, units, 'flex flex-col')], ['w', 'h'])
  // One that stands there already says it itself, and nothing says nothing.
  assert.deepEqual([unitFor('px', 'px-8', units), unitFor('px', 'px-8.r', units), unitFor('px', 'px-0', units)], ['', 'r', 'w'])
  // Several one after another say it for each of them.
  assert.deepEqual([sizesOf('gap-[8,12.h,AppSizes.md]'), sizesOf('gap-[13.3px]'), sizesOf('gap-8'), sizesOf(null)], [['gap-8', 'gap-12.h', 'gap-AppSizes.md'], null, null, null])
  assert.deepEqual(['gap-[8,0,12.r,AppSizes.md]', 'gap-[13.3px]'].map((one) => inUnit(one, 'h')), ['gap-[8.h,0,12.r,AppSizes.md]', 'gap-[13.3px]'])
  assert.deepEqual([unitFor('gap', 'gap-[0,8.r]', units), unitFor('gap', 'gap-[0,8]', units), unitFor('gap', 'gap-[0,AppSizes.md]', units)], ['r', '', 'h'])
  assert.equal(propertyOf('gap-[8.h,16.h]'), 'gap')
})

test('размеры, которые растут вместе с экраном, читаются с тем, в чём они посчитаны', async () => {
  for (const [widget, classes, more] of [
    [`Container(padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 8.h), width: 120.w)`, 'px-16.w py-8.h w-120.w'],
    [`Container(padding: EdgeInsets.all(16).r)`, 'p-16.r'],
    [`Container(decoration: BoxDecoration(borderRadius: BorderRadius.circular(12.r)))`, 'rounded-12.r'],
    [`Text('а', style: TextStyle(fontSize: 14.sp))`, 'text-14.sp'],
    [`CircleAvatar(radius: 24.r)`, 'size-48.r'],
    // The room of a Gap goes the way of what it stands in.
    [`Column(children: [Gap(16.h), Text('а')])`, 'h-16.h', { tag: 'Gap' }],
    [`Row(children: [const Gap(16), Text('а')])`, 'w-16', { tag: 'Gap' }],
    // What the package makes of a number itself.
    [`Column(children: [Text('а'), 16.verticalSpace, Text('б'), 8.5.verticalSpacingRadius, Text('в'), Gap(12), Text('г')])`, 'flex flex-col gap-[16.h,8.5.r,12]'],
    [`Row(children: [Text('а'), 16.horizontalSpace, Text('б'), 16.horizontalSpace, Text('в')])`, 'flex flex-row gap-16.w'],
  ]) assert.equal((await lookOf(widget, more)).classes, classes, widget)
  // Without the package these are names that nobody knows.
  assert.equal((await lookOf(`Container(width: 120.w)`, { imports: '' })).classes, '')
})

test('новый размер считают в том же, что и прежний, а новый на пустом месте — как вокруг', async () => {
  for (const [widget, changes, after, more] of [
    [BLOCK, { '/px': 'px-20' }, BLOCK.replace('16.w', '20.w')],
    [BLOCK, { '/py': 'py-12.r' }, BLOCK.replace('8.h', '12.r')],
    [BLOCK, { '/fontSize': 'text-18' }, BLOCK.replace('14.sp', '18.sp'), { tag: 'Text' }],
    [BLOCK, { '/w': 'w-200', '/h': 'h-48' }, BLOCK.replace('8.h), ', '8.h), width: 200.w, height: 48.h, ')],
    // Pixels are said by name.
    [BLOCK, { '/w': 'w-[200px]' }, BLOCK.replace('8.h), ', '8.h), width: 200, ')],
    [BLOCK, { '/fontSize': 'text-[18px]' }, BLOCK.replace('14.sp', '18'), { tag: 'Text' }],
    [`CircleAvatar(radius: 24.r)`, { '/size': 'size-64' }, `CircleAvatar(radius: 32.r)`],
    [`Column(children: [Gap(16.h), Text('а')])`, { '/h': 'h-24' }, `Column(children: [Gap(24.h), Text('а')])`, { tag: 'Gap' }],
    // A file that counts in pixels goes on with them.
    [`Column(children: [const Gap(16), Text('а')])`, { '/h': 'h-24' }, `Column(children: [const Gap(24), Text('а')])`, { tag: 'Gap' }],
    // What keeps the blocks of a row apart, and one more of the same kind.
    [`Column(children: [Text('а'), Gap(16.h), Text('б'), Text('в')])`, { '/gap': 'gap-24' }, `Column(children: [Text('а'), Gap(24.h), Text('б'), Gap(24.h), Text('в')])`],
    [`Column(children: [Text('а'), SizedBox(height: 16.h), Text('б'), SizedBox(height: 8.h), Text('в')])`, { '/gap': 'gap-[16,24]' }, `Column(children: [Text('а'), SizedBox(height: 16.h), Text('б'), SizedBox(height: 24.h), Text('в')])`],
    [`Column(children: [Text('а'), 16.verticalSpace, Text('б'), Text('в')])`, { '/gap': 'gap-24' }, `Column(children: [Text('а'), 24.verticalSpace, Text('б'), 24.verticalSpace, Text('в')])`],
    [`Column(children: [Text('а'), 16.verticalSpace, Text('б'), Text('в')])`, { '/gap': 'gap-[24.w,8.5]' }, `Column(children: [Text('а'), SizedBox(height: 24.w), Text('б'), 8.5.verticalSpace, Text('в')])`],
    [`Column(children: [Text('а'), 16.verticalSpace, Text('б')])`, { '/gap': 'gap-[24px]' }, `Column(children: [Text('а'), const SizedBox(height: 24), Text('б')])`],
    // Those that stay are said as before, and each of them goes on as it is counted.
    [`Column(children: [Text('а'), 8.verticalSpace, Text('б'), const Gap(16), Text('в'), Gap(4.r), Text('г')])`, { '/gap': 'gap-[20,16,4.r]' }, `Column(children: [Text('а'), 20.verticalSpace, Text('б'), const Gap(16), Text('в'), Gap(4.r), Text('г')])`],
    [`Column(children: [Text('а'), 8.verticalSpace, Text('б'), const Gap(16), Text('в'), Gap(4.r), Text('г')])`, { '/gap': 'gap-[8,24,12]' }, `Column(children: [Text('а'), 8.verticalSpace, Text('б'), const Gap(24), Text('в'), Gap(12.r), Text('г')])`],
  ]) assert.equal(await dressed(widget, changes, more), after, `${widget} ${JSON.stringify(changes)}`)
  await assert.rejects(dressed(`Column(children: [Gap(16.h), Text('а')])`, { '/h': null }, { tag: 'Gap' }), /Без этого виджет не работает/)
})

test('размер, который приложение считает само, не стоит в том, что сделано один раз', async () => {
  for (const [widget, changes, after, more] of [
    [`const Padding(padding: EdgeInsets.all(8), child: Text('а'))`, { '/p': 'p-12.w' }, `Padding(padding: EdgeInsets.all(12.w), child: const Text('а'))`],
    [`const Text('а')`, { '/fontSize': 'text-20.sp' }, `Text('а', style: TextStyle(fontSize: 20.sp))`],
    [`Container(padding: EdgeInsets.all(8.w))`, { '/p': 'p-[12px]' }, `Container(padding: const EdgeInsets.all(12))`],
    [`Column(children: [const Gap(16), Text('а')])`, { '/h': 'h-24.h' }, `Column(children: [Gap(24.h), Text('а')])`, { tag: 'Gap' }],
    [`Column(children: const [Text('а'), SizedBox(height: 8), Text('б'), SizedBox(height: 8), Text('в'), Text('г')])`, { '/gap': 'gap-[12.h,8,16.h]' }, `Column(children: [const Text('а'), SizedBox(height: 12.h), const Text('б'), const SizedBox(height: 8), const Text('в'), SizedBox(height: 16.h), const Text('г')])`],
  ]) assert.equal(await dressed(widget, changes, more), after)
})

test('именованный размер тоже может расти с экраном, и тогда он не стоит в том, что сделано один раз', async () => {
  const lab = await shop({ 'lib/theme/sizes.dart': `import 'package:flutter/material.dart';
${SIZES}
class AppSizes {
  static double get md => 18.w;
  static final lg = 26.w;
  static const double sm = 10;
}

class AppText {
  static TextStyle get h1 => TextStyle(fontSize: 24.sp, fontWeight: FontWeight.w700);
  static const body = TextStyle(fontSize: 14);
}
` })
  const { theme } = await lab.project.model()
  assert.deepEqual(['AppSizes.md', 'AppSizes.lg', 'AppSizes.sm'].map((name) => theme.spacing[name]), [18, 26, 10])
  assert.deepEqual([theme.units['AppSizes.md'], theme.units['AppSizes.lg'], theme.units['AppSizes.sm']], ['w', 'w', undefined])
  for (const [changes, tag, after] of [
    [{ '/p': 'p-AppSizes.md' }, 'Padding', `Padding(padding: EdgeInsets.all(AppSizes.md), child: const Text('а'))`],
    [{ '/p': 'p-AppSizes.lg' }, 'Padding', `Padding(padding: EdgeInsets.all(AppSizes.lg), child: const Text('а'))`],
    [{ '/p': 'p-AppSizes.sm' }, 'Padding', `const Padding(padding: EdgeInsets.all(AppSizes.sm), child: Text('а'))`],
    [{ '/typo': 'textstyle-AppText.h1' }, 'Text', `Padding(padding: const EdgeInsets.all(8), child: Text('а', style: AppText.h1))`],
    [{ '/typo': 'textstyle-AppText.body' }, 'Text', `const Padding(padding: EdgeInsets.all(8), child: Text('а', style: AppText.body))`],
  ]) {
    lab.put(PAGE, pageWith(`const Padding(padding: EdgeInsets.all(8), child: Text('а'))`))
    lab.project.load({ edits: [], sources: {} })
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, tag), changes })
    assert.ok(lab.code(PAGE).includes(`return ${after};`), lab.code(PAGE))
    assert.match(lab.code(PAGE), /import 'theme\/sizes\.dart';/)
  }
})

/** A project without names for its sizes, where nearly all of them grow with the screen. */
const scaled = () => shop({
  ...Object.fromEntries(['main', 'pages/cart_page', 'pages/home_page', 'theme/colors', 'widgets/app_badge', 'widgets/app_button', 'widgets/product_card'].map((name) => [`lib/${name}.dart`, null])),
  'lib/context.dart': `import 'package:flutter/material.dart';\n\nextension Words on BuildContext {\n  String get hello => 'Привет';\n}\n`,
  'lib/one.dart': pageWith(`Column(children: [Padding(padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 8.h), child: Text(context.hello, style: TextStyle(fontSize: 14.sp))), Text('б')])`, { imports: `${SIZES}\nimport 'context.dart';\n` }).replaceAll('Page', 'One'),
  'lib/two.dart': pageWith(`Column(children: [Text('в')])`).replaceAll('Page', 'Two'),
})

test('в файле без размеров их считают так, как во всём проекте, и пакет подключается сам', async () => {
  const lab = await scaled()
  const { elements } = await lab.project.model()
  assert.deepEqual(elements[lab.at('lib/two.dart', 'Column')].className.units, { across: 'w', along: 'h', all: 'w', text: 'sp', radius: 'r', icon: 'r' })
  await lab.project.stage({ type: 'class', target: lab.at('lib/two.dart', 'Column'), changes: { '/gap': 'gap-12' } })
  await lab.project.stage({ type: 'class', target: lab.at('lib/two.dart', 'Text'), changes: { '/fontSize': 'text-18' } })
  assert.match(lab.code('lib/two.dart'), /import 'package:flutter\/material\.dart';\nimport 'package:flutter_screenutil\/flutter_screenutil\.dart';\n\nclass Two/)
  assert.match(lab.code('lib/two.dart'), /return Column\(spacing: 12\.h, children: \[Text\('в', style: TextStyle\(fontSize: 18\.sp\)\)\]\);/)
})

test('новый блок и обёртка считают размеры так же', async () => {
  const lab = await scaled()
  const does = async (edit) => {
    lab.project.load({ edits: [], sources: {} })
    await lab.project.stage(edit)
    return lab.code('lib/one.dart')
  }
  const id = lab.at('lib/one.dart', 'Text', 1)
  assert.match(await does({ type: 'insert', block: 'row', place: { after: id } }), /Row\(\n\s+mainAxisSize: MainAxisSize\.min,\n\s+spacing: \d+\.w,/)
  assert.match(await does({ type: 'insert', block: 'column', place: { after: id } }), /spacing: \d+\.h,/)
  assert.match(await does({ type: 'wrap', direction: 'row', id }), /Row\(mainAxisSize: MainAxisSize\.min, spacing: \d+\.w, children: \[Text\('б'\)\]\)/)
  assert.match(await does({ type: 'wrap', direction: 'box', id }), /Container\(padding: EdgeInsets\.all\(\d+\.w\), child: Text\('б'\)\)/)
  // A second icon takes a row for both of them. Its gap is known only on the screen, so what stands around it is not made once for the whole app any more.
  lab.put('lib/two.dart', pageWith(`const Center(child: Icon(Icons.home))`))
  await lab.project.model()
  await lab.project.stage({ type: 'duplicate', id: lab.at('lib/two.dart', 'Icon') })
  assert.match(lab.code('lib/two.dart'), /return Center\(child: Row\(\n\s+mainAxisSize: MainAxisSize\.min,\n\s+spacing: \d+\.w,\n\s+children: \[\n\s+const Icon\(Icons\.home\),\n\s+const Icon\(Icons\.home\),\n/)
})

test('блок, который уходит в другой файл, берёт с собой и то, что дописывает числам и контексту другой файл', async () => {
  const lab = await scaled()
  await lab.project.stage({ type: 'move', id: lab.at('lib/one.dart', 'Padding'), place: { after: lab.at('lib/two.dart', 'Text') } })
  assert.match(lab.code('lib/two.dart'), /^import 'package:flutter\/material\.dart';\nimport 'package:flutter_screenutil\/flutter_screenutil\.dart';\n\nimport 'context\.dart';\n\nclass Two/)
  assert.match(lab.code('lib/two.dart'), /Text\('в'\), Padding\(padding: EdgeInsets\.symmetric\(horizontal: 16\.w, vertical: 8\.h\)/)
  // Nothing uses them in the first file any more.
  assert.match(lab.code('lib/one.dart'), /^import 'package:flutter\/material\.dart';\n\nclass One/)
})

test('сколько пикселей в такой единице, говорит само приложение', () => {
  const start = (units) => {
    const dir = path.join(lab.root, '.tasweer/flutter')
    new Shadow({ root: lab.root, dir, sdk: '/nowhere', name: 'shop', entry: 'lib/main.dart', scripts: ['/mirror.js'] }).make({ takesArgs: false, units, counted: SCREEN })
    return fs.readFileSync(path.join(dir, 'lib/tasweer_bridge/main.dart'), 'utf8')
  }
  assert.deepEqual(lab.project.units(), ['w', 'h', 'r', 'sp'])
  assert.match(start(['w', 'sp']), /import 'package:flutter_screenutil\/flutter_screenutil\.dart' as sizes;[^]*, units: \{'w': \(\) => 1\.w, 'sp': \(\) => 1\.sp\}\);/)
  assert.doesNotMatch(start([]), /units|sizes/)
})

test('граница, которая растёт с экраном, не попадает в то, что создаётся один раз на всё приложение', async () => {
  lab.put('lib/board.dart', `import 'package:flutter/material.dart';\n\nclass Board extends StatelessWidget {\n  const Board({super.key});\n\n  @override\n  Widget build(BuildContext context) {\n    return Scaffold();\n  }\n}\n`)
  const put = async (row) => {
    lab.put(PAGE, pageWith(`ListView(children: [SizedBox(height: 8.h), ${row}])`, { imports }))
    lab.project.load({ edits: [], sources: {} })
    await lab.project.model()
    await lab.project.stage({ type: 'insert', place: { after: lab.at(PAGE, 'Text') }, componentKey: 'lib/board.dart#Board' })
    return lab.code(PAGE).match(/8\.h\), (.*)\]\)/)[1]
  }
  assert.equal(await put(`Row(children: [Text('а')])`), `Row(children: [Text('а'), Expanded(child: SizedBox(height: 300.h, child: const Board()))])`)
  assert.equal(await put(`Row(children: const [Text('а')])`), `Row(children: [const Text('а'), Expanded(child: SizedBox(height: 300.h, child: const Board()))])`)
  assert.equal(await put(`Column(children: [Text('а')])`), `Column(children: [Text('а'), SizedBox(height: 300.h, child: const Board())])`)
})
