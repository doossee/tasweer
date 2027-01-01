// Colours, sizes and styles of text that an app keeps in no class: `const kPrimaryColor = Color(…)` in constants.dart. A look has their names, and the code gets them with what makes them known there.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import '../src/dart/change.js'
import { propertyOf } from '../src/classes.js'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
const CONSTANTS = `import 'package:flutter/material.dart';

const kPrimaryColor = Color(0xFF00BF6D);
const Color accentColor = Color(0xFFFE9901);
const kButtonColor = kPrimaryColor;
const kSwatch = Colors.red;
final kSoft = Colors.white.withValues(alpha: 0.5);
Color get kLazy => const Color(0xFF123456);
const _hidden = Color(0xFF000001);

const kDefaultPadding = 20.0;
const double kGap = 16;
const double kRadius = 12;
const kTitleStyle = TextStyle(fontSize: 22, fontWeight: FontWeight.bold);
`
const lab = await shop({ 'lib/ui/constants.dart': CONSTANTS, 'lib/other.dart': 'const accentColor = 1;\nconst other = 2;\n' })
const KNOWN = { imports: "import 'ui/constants.dart';" }
/** A look as it is here, with `c.` for the file that all of it is from. */
const short = (text) => text.replaceAll('lib__ui__constants.', 'c.')
const long = (text) => text && text.replace(/(?<=-)c\./, 'lib__ui__constants.')

function put(widget, more) {
  lab.put(PAGE, pageWith(widget, more))
  lab.project.load({ edits: [], sources: {} })
}
async function look(widget, more = KNOWN, tag = widget.match(/\w+(?=\()/)[0]) {
  put(widget, more)
  const { classes, busy } = (await lab.project.model()).elements[lab.at(PAGE, tag)].className
  return short(classes) + (busy?.length ? `, busy: ${busy.join(' ')}` : '')
}
/** What is written for a look, and what the file is given by other libraries after that. */
async function change(widget, changes, more = {}) {
  put(widget, more)
  const tag = widget.match(/\w+(?=\()/)[0]
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, tag), changes: Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, long(value)])) })
  const code = lab.code(PAGE)
  // What has been written is read as the same look.
  const now = (await lab.project.model()).elements[lab.at(PAGE, tag)].className.classes.split(' ')
  for (const value of Object.values(changes)) if (value) assert.ok(now.includes(long(value)), `${value} in ${now}`)
  const own = code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}')).replace(/\s*\n\s*/g, ' ')
  return [own, ...code.match(/^import.*$/gm).slice(1).map((line) => line.slice(7, -1))]
}

test('вид блока называет константу, которая не лежит ни в каком классе, вместе с её файлом', async () => {
  for (const [widget, classes, more] of [
    ['Container(color: kPrimaryColor, padding: const EdgeInsets.all(kDefaultPadding))', 'p-c.kDefaultPadding bg-c.kPrimaryColor'],
    ['Container(color: kButtonColor.withValues(alpha: 0.4))', 'bg-c.kButtonColor/40'],
    ['Container(color: kSwatch.shade700)', 'bg-c.kSwatch.shade700'],
    ['Container(color: kLazy)', 'bg-c.kLazy'],
    ['Container(decoration: BoxDecoration(color: kSoft, borderRadius: BorderRadius.circular(kRadius)))', 'bg-c.kSoft rounded-c.kRadius'],
    ["Text('а', style: kTitleStyle)", 'textstyle-c.kTitleStyle'],
    ["Text('а', style: kTitleStyle.copyWith(color: accentColor))", 'textstyle-c.kTitleStyle text-c.accentColor'],
    // The name of the library is not a part of theirs.
    ['Container(color: k.kPrimaryColor, height: k.kDefaultPadding)', 'bg-c.kPrimaryColor h-c.kDefaultPadding', { imports: "import 'ui/constants.dart' as k;" }],
    // What is made of one is a size, and no name of it.
    ['Container(padding: const EdgeInsets.all(kDefaultPadding / 2))', 'p-10'],
  ]) assert.equal(await look(widget, more), classes, widget)
})

test('имя, которое рядом занято другим, не принимается за константу', async () => {
  assert.equal(await look('Container(color: kPrimaryColor)', { ...KNOWN, before: '    const kPrimaryColor = Colors.red;\n' }), 'bg-Colors.red')
  // What a function is told is known only while the app runs.
  assert.equal(await look('LayoutBuilder(builder: (context, kGap) => Container(color: kPrimaryColor, height: kGap))', KNOWN, 'Container'), 'bg-c.kPrimaryColor, busy: h')
  lab.put(PAGE, pageWith('Container(color: kPrimaryColor, height: kGap)', KNOWN).replace('const Page({super.key});', 'const Page({super.key, required this.kGap, required this.kPrimaryColor});\n  final double kGap;\n  final Color kPrimaryColor;'))
  lab.project.load({ edits: [], sources: {} })
  const { classes, busy } = (await lab.project.model()).elements[lab.at(PAGE, 'Container')].className
  assert.deepEqual([classes, busy], ['', ['bg', 'h']])
})

test('выбранная константа пишется в код вместе с импортом', async () => {
  const ALL = "'ui/constants.dart'"
  for (const [widget, changes, after, more] of [
    ["Container(child: const Text('а'))", { '/bg': 'bg-c.kPrimaryColor' }, ["Container(color: kPrimaryColor, child: const Text('а'))", ALL]],
    ["const Padding(padding: EdgeInsets.all(8), child: Text('а'))", { '/p': 'p-c.kDefaultPadding' }, ["const Padding(padding: EdgeInsets.all(kDefaultPadding), child: Text('а'))", ALL]],
    ["const Padding(padding: EdgeInsets.all(kDefaultPadding), child: Text('а'))", { '/p': null, '/px': 'px-c.kDefaultPadding', '/py': 'py-8' }, ["const Padding(padding: EdgeInsets.symmetric(horizontal: kDefaultPadding, vertical: 8), child: Text('а'))", ALL], KNOWN],
    // A line that names what it takes gets one name more, and loses the one that nobody asks for any more.
    ['Container(color: accentColor, child: Card(color: accentColor))', { '/bg': 'bg-c.kPrimaryColor/40' }, ['Container(color: kPrimaryColor.withValues(alpha: 0.4), child: Card(color: accentColor))', `${ALL} show accentColor, kPrimaryColor`], { imports: "import 'ui/constants.dart' show accentColor;" }],
    ['Container(color: accentColor)', { '/bg': 'bg-c.kPrimaryColor/40' }, ['Container(color: kPrimaryColor.withValues(alpha: 0.4))', `${ALL} show kPrimaryColor`], { imports: "import 'ui/constants.dart' show accentColor;" }],
    ['Container(color: k.accentColor)', { '/bg': 'bg-c.kPrimaryColor' }, ['Container(color: k.kPrimaryColor)', `${ALL} as k`], { imports: "import 'ui/constants.dart' as k;" }],
    ["const Text('а')", { '/typo': 'textstyle-c.kTitleStyle' }, ["const Text('а', style: kTitleStyle)", ALL]],
    ["const Text('а')", { '/typo': 'textstyle-c.kTitleStyle', '/color': 'text-c.accentColor' }, ["Text('а', style: kTitleStyle.copyWith(color: accentColor))", ALL]],
    ['Container(color: Colors.red)', { '/radius': 'rounded-c.kRadius', '/borderWidth': 'border', '/borderColor': 'border-c.accentColor' }, ['Container(decoration: BoxDecoration(color: Colors.red, borderRadius: BorderRadius.circular(kRadius), border: Border.all(color: accentColor)))', ALL]],
  ]) assert.deepEqual(await change(widget, changes, more), after, `${widget} ${JSON.stringify(changes)}`)
})

test('где имя занято, константа зовётся через имя файла', async () => {
  const APART = "'ui/constants.dart' as constants"
  assert.deepEqual(await change('Container(color: Colors.red)', { '/bg': 'bg-c.accentColor' }, { before: '    final accentColor = Theme.of(context).cardColor;\n' }), ['Container(color: constants.accentColor)', APART])
  // Another library has something by the same name.
  assert.deepEqual(await change('Container(color: Colors.red, height: other.toDouble())', { '/bg': 'bg-c.accentColor' }, { imports: "import 'other.dart';" }), ['Container(color: constants.accentColor, height: other.toDouble())', "'other.dart'", APART])
})

test('значение, которое не константа, снимает const вокруг себя', async () => {
  for (const [value, text] of [['kSoft', 'kSoft'], ['kLazy', 'kLazy'], ['kSwatch.shade700', 'kSwatch.shade700']]) assert.deepEqual(await change('const Card(color: Colors.red)', { '/bg': `bg-c.${value}` }), [`Card(color: ${text})`, "'ui/constants.dart'"])
})

test('в своём файле импорт не нужен, а о том, чего больше нет, говорится прямо', async () => {
  const [, page] = pageWith('Container(height: 8)').split("import 'package:flutter/material.dart';\n")
  lab.put(PAGE, `import 'package:flutter/material.dart';\n\nconst kOwn = Color(0xFF010203);\n${page}`)
  lab.project.load({ edits: [], sources: {} })
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Container'), changes: { '/bg': 'bg-lib__page.kOwn' } })
  assert.match(lab.code(PAGE), /return Container\(height: 8, color: kOwn\);/)
  assert.equal(lab.code(PAGE).match(/^import/gm).length, 1)
  // Something of the function has the name there, and the file cannot be told from itself.
  lab.put(PAGE, lab.onDisk(PAGE).replace('    return', '    final kOwn = context;\n    return'))
  lab.project.load({ edits: [], sources: {} })
  await assert.rejects(() => lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Container'), changes: { '/bg': 'bg-lib__page.kOwn' } }), /Здесь именем kOwn названо другое/)
  for (const gone of ['c.kGone', 'c._hidden', 'lib__nowhere.kGone']) {
    put('Container(color: Colors.red)')
    await assert.rejects(() => lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Container'), changes: { '/bg': long(`bg-${gone}`) } }), /В проекте больше нет/)
  }
})

test('в списках такие константы стоят рядом с теми, что лежат в классах', async () => {
  put("Container(color: kPrimaryColor, child: const Text('а'))", KNOWN)
  const { colors, sizes, styles } = lab.project.constants()
  const own = (all) => Object.entries(all).filter(([name]) => name.startsWith('lib_')).map(([name, value]) => [short(name), value])
  assert.deepEqual(own(colors), [['c.kPrimaryColor', '#00BF6D'], ['c.accentColor', '#FE9901'], ['c.kButtonColor', '#00BF6D'], ['c.kSwatch', '#F44336'], ['c.kSoft', '#FFFFFF80'], ['c.kLazy', '#123456']])
  assert.deepEqual([own(sizes.spacing), own(sizes.radius)], [[['c.kDefaultPadding', 20], ['c.kGap', 16]], [['c.kRadius', 12]]])
  assert.deepEqual(own(styles).map(([name]) => name), ['c.kTitleStyle'])
  const { theme } = await lab.project.model()
  assert.equal(theme.spacing['lib__ui__constants.kDefaultPadding'], 20)
  // The panel of the whole app has them by the same names, so a person comes there from a block.
  const panel = (await lab.project.model()).skin.colors.map(({ name }) => short(name))
  assert.ok(['c.kPrimaryColor', 'c.accentColor'].every((name) => panel.includes(name)), String(panel))
})

test('по имени видно, о чём такой класс', () => {
  assert.deepEqual(['bg-lib__a.kBrand', 'text-lib__a.kBrand/50', 'rounded-lib__a.kCorner', 'border-lib__a.kLine', 'border-t-lib__a.kThin', 'p-lib__a.kGap', '-mt-lib__a.kGap', 'gap-lib__a.kGap', 'textstyle-lib__a.kTitle'].map(propertyOf), ['bg', 'color', 'radius', 'borderColor', 'borderT', 'p', 'mt', 'gap', 'typo'])
})

test('новый ряд берёт такой промежуток, если его размер тот же, и блок уезжает в другой файл вместе с константами', async () => {
  const THERE = 'lib/panel.dart'
  const own = await shop({
    'lib/theme/colors.dart': "import 'package:flutter/material.dart';\n", 'lib/ui/constants.dart': CONSTANTS,
    [PAGE]: pageWith("Column(children: [const Text('а'), Container(color: kPrimaryColor, padding: const EdgeInsets.all(kDefaultPadding), child: const Text('б'))])", KNOWN),
    [THERE]: pageWith("Column(children: [const Text('в')])").replaceAll('Page', 'Side'),
  })
  await own.project.stage({ type: 'insert', block: 'row', place: { after: own.at(THERE, 'Text') } })
  assert.match(own.code(THERE), /spacing: kGap,/)
  assert.match(own.code(THERE), /^import 'ui\/constants\.dart';$/m)
  await own.project.stage({ type: 'wrap', id: own.at(THERE, 'Text'), direction: 'row', name: 'ряд' })
  assert.equal(own.code(THERE).match(/spacing: kGap/g).length, 2)
  await own.project.stage({ type: 'move', id: own.at(PAGE, 'Container'), place: { into: own.at(THERE, 'Column') } })
  assert.match(own.code(THERE), /Container\(color: kPrimaryColor, padding: const EdgeInsets\.all\(kDefaultPadding\)/)
  assert.equal(own.code(THERE).match(/^import 'ui\/constants\.dart';$/gm).length, 1)
  // Nothing asks for them where the block was.
  assert.doesNotMatch(own.code(PAGE), /constants/)
})

test('то, что приложение берёт на ходу, числом или цветом не затирается', async () => {
  const has = async (widget, more = {}) => {
    put(widget, more)
    const { can, busy } = (await lab.project.model()).elements[lab.at(PAGE, 'Container')].className
    return ['bg', 'h'].map((property) => (can.includes(property) ? 'can' : busy.includes(property) ? 'busy' : 'none')).join(' ')
  }
  // Told by an animation or a list, or changed by a press.
  assert.equal(await has('LayoutBuilder(builder: (context, tint) => Container(color: tint, height: 8))'), 'busy can')
  assert.equal(await has('Column(children: [for (final tint in tints) Container(color: tint.color, height: tint.height)])'), 'busy busy')
  assert.equal(await has('Column(children: tints.map((tint) => Container(color: tint.color, height: 8)).toList())'), 'busy can')
  assert.equal(await has('Container(color: tint, height: tall)', { before: '    var tint = Colors.red;\n    double tall = 8;\n    void grow() => tall = 16;\n' }), 'can busy')
  assert.equal(await has('Container(color: tint.value, height: tall.value)', { before: '    final tint = ValueNotifier(Colors.red);\n    final tall = tween.animate(controller);\n' }), 'busy busy')
  // What is made once, or is nobody's here, may be another thing just as well.
  assert.equal(await has('Container(color: tint, height: tall)', { before: '    final tint = mix(Colors.red);\n' }), 'can can')
  assert.equal(await has('Container(color: context.brand, height: context.tall)'), 'can can')
})

test('цвет, который проект делает из строки, читается и пишется той же строкой', async () => {
  // Flutter has nothing for that, so many have written one of these.
  const own = await shop({ 'lib/ui/hex.dart': `import 'package:flutter/material.dart';

class HexColor extends Color {
  HexColor(String hexColor) : super(int.parse('FF' + hexColor.replaceAll('#', ''), radix: 16));
}
extension HexString on String {
  Color toColor() => Color(int.parse('0xFF' + replaceAll('#', '')));
}
final kAccent = HexColor('#FF7643');
final kCode = decoded('ABCDEF');
` })
  const dressed = async (color, value) => {
    own.put(PAGE, pageWith(`Container(color: ${color})`, { imports: "import 'ui/hex.dart';" }))
    own.project.load({ edits: [], sources: {} })
    const look = () => own.elements(PAGE).find(({ tag }) => tag === 'Container').className.classes
    const before = look()
    await own.project.stage({ type: 'class', target: own.at(PAGE, 'Container'), changes: { '/bg': `bg-${value}` } })
    return [before, own.code(PAGE).match(/color: (.*)\);/)[1]]
  }
  for (const [color, value, look, after] of [
    ["HexColor('#FF7643')", '[#00BF6D]', '[#FF7643]', "HexColor('#00BF6D')"],
    ["HexColor('ff7643')", '[#00BF6D]', '[#FF7643]', "HexColor('00bf6d')"],
    ["'#FF7643'.toColor()", '[#00BF6D]', '[#FF7643]', "'#00BF6D'.toColor()"],
    ["HexColor('#80FF7643')", '[#00BF6D]', '[#FF764380]', "HexColor('#FF00BF6D')"],
    // Nobody knows whether that one can say how much of a colour is seen.
    ["HexColor('#FF7643')", '[#00BF6D]/50', '[#FF7643]', 'const Color(0x8000BF6D)'],
    ["HexColor('#FF7643')", 'lib__ui__hex.kAccent', '[#FF7643]', 'kAccent'],
    ['const Color.fromRGBO(255, 118, 67, 1)', '[#00BF6D]', '[#FF7643]', 'const Color.fromRGBO(0, 191, 109, 1)'],
    ['const Color(0xffff7643)', '[#00BF6D]', '[#FF7643]', 'const Color(0xff00bf6d)'],
  ]) assert.deepEqual(await dressed(color, value), [`bg-${look}`, after], `${color} ${value}`)
  // Such constants are colours of the project too, and six letters alone are none.
  assert.deepEqual(Object.entries(own.project.constants().colors).filter(([name]) => name.startsWith('lib_')), [['lib__ui__hex.kAccent', '#FF7643']])
  await own.project.model()
  const { file, way } = Object.values(own.project.skin().colors.find(({ name }) => name === 'lib__ui__hex.kAccent').values)[0].at[0]
  await own.project.stage({ type: 'token', file, way, value: '#8e24aa', name: 'цвет' })
  assert.match(own.code(file), /final kAccent = HexColor\('#8E24AA'\);/)
})
