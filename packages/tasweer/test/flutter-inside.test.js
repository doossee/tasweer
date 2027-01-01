// The look inside of a component: what its code gets when a copy tells it nothing, and where a change of that goes.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dress, shop, shownBy } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const FILE = 'lib/own.dart'
const lab = await shop()

const field = (type, name) => `  final ${type} ${name};\n`
/**
 * A component of the app.
 * @param {string} told what stands in the brackets of its constructor, `this.radius = 12, required this.color`
 * @param {Record<string, string>} fields their types by their names
 * @param {string} body the widget that it makes
 * @param {{ more?: string, first?: string, starts?: string }} [rest] other members, lines at the beginning of `build`, and what the constructor does with the fields
 */
const component = (told, fields, body, { more = '', first = '', starts = '' } = {}) => `import 'package:flutter/material.dart';

class Own extends StatelessWidget {
  const Own({super.key, ${told}})${starts};
${Object.entries(fields).map(([name, type]) => field(type, name)).join('')}${more}
  @override
  Widget build(BuildContext context) {
${first}    return ${body};
  }
}
`
/** The same with a state. */
const lively = (told, fields, body, more = '') => `import 'package:flutter/material.dart';

class Own extends StatefulWidget {
  const Own({super.key, ${told}});
${Object.entries(fields).map(([name, type]) => field(type, name)).join('')}
  @override
  State<Own> createState() => _OwnState();
}

class _OwnState extends State<Own> {
${more}
  @override
  Widget build(BuildContext context) {
${body}
  }
}
`
async function put(code) {
  lab.put(FILE, code)
  lab.project.load({ edits: [], sources: {} })
  return (await lab.project.model()).elements
}
const look = async (code, tag = 'Container', nth = 0) => (await put(code))[lab.at(FILE, tag, nth)].className
/** The lines that a change has taken away, and those that it has brought. */
async function change(code, changes, tag = 'Container', nth = 0) {
  await put(code)
  await lab.project.stage({ type: 'class', target: lab.at(FILE, tag, nth), changes })
  const [was, now] = [code, lab.code(FILE)].map((text) => text.split('\n'))
  return [...was.filter((line) => !now.includes(line)).map((line) => `- ${line.trim()}`), ...now.filter((line) => !was.includes(line)).map((line) => `+ ${line.trim()}`)].join('\n')
}
/** One line of the code before and after. */
const line = (code, from, to) => {
  const found = code.split('\n').filter((one) => one.includes(from))
  assert.equal(found.length, 1, `одна строка с ${from}`)
  return `- ${found[0].trim()}\n+ ${found[0].trim().replace(from, () => to)}`
}
const refused = (code, changes, why, tag, nth) => assert.rejects(change(code, changes, tag, nth), why)
const [BY_CODE, BY_COPY, CONSTANT] = [/собирается в коде/, /у каждой копии отдельно/, /только постоянное значение/]

const PLATE = component('this.color, this.radius = 12, this.width, this.padding, this.margin, this.line = Colors.red', { color: 'Color?', radius: 'double', width: 'double?', padding: 'EdgeInsets?', margin: 'EdgeInsets?', line: 'Color' }, `Container(
      width: width,
      margin: margin,
      padding: padding ?? const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: color ?? Colors.white,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: line, width: 2),
      ),
    )`)

test('вид внутри компонента такой, как у копии, которая ничего не говорит', async () => {
  const { classes, busy, asks } = await look(PLATE)
  assert.deepEqual([classes, busy], ['p-8 bg-Colors.white rounded-12 border-2 border-Colors.red', []])
  // And which settings would change it for one copy.
  assert.deepEqual(Object.fromEntries(['bg', 'radius', 'borderColor', 'borderWidth', 'w', 'h', 'pl', 'mt'].map((property) => [property, asks[property]])), { bg: ['color'], radius: ['radius'], borderColor: ['line'], borderWidth: undefined, w: ['width'], h: undefined, pl: ['padding'], mt: ['margin'] })
})

test('правка меняет обычное значение, и копии по-прежнему могут задать своё', async () => {
  for (const [changes, from, to] of [
    [{ '/radius': 'rounded-28' }, 'this.radius = 12', 'this.radius = 28'],
    [{ '/radius': 'rounded-full' }, 'this.radius = 12', 'this.radius = 999'],
    [{ '/borderColor': 'border-Colors.white' }, 'this.line = Colors.red', 'this.line = Colors.white'],
    [{ '/borderColor': 'border-[#0000FF]' }, 'this.line = Colors.red', 'this.line = const Color(0xFF0000FF)'],
    [{ '/borderWidth': 'border-4' }, 'width: 2)', 'width: 4)'],
    [{ '/bg': 'bg-Colors.red' }, 'color ?? Colors.white', 'color ?? Colors.red'],
    [{ '/bg': 'bg-primary' }, 'color ?? Colors.white', 'color ?? Theme.of(context).colorScheme.primary'],
    [{ '/w': 'w-300' }, 'width: width,', 'width: width ?? 300,'],
    [{ '/w': 'w-full' }, 'width: width,', 'width: width ?? double.infinity,'],
    [{ '/p': 'p-20' }, 'EdgeInsets.all(8)', 'EdgeInsets.all(20)'],
    [{ '/mt': 'mt-4' }, 'margin: margin,', 'margin: margin ?? const EdgeInsets.only(top: 4),'],
  ]) assert.equal(await change(PLATE, changes), line(PLATE, from, to), JSON.stringify(changes))
})

test('убрать можно только обычное значение, а настройка остаётся', async () => {
  for (const [changes, from, to] of [
    [{ '/radius': null }, 'this.radius = 12', 'this.radius = 0'],
    // A box may be told no colour and no room at all.
    [{ '/bg': null }, 'color ?? Colors.white', 'color'],
    [{ '/p': null }, 'padding ?? const EdgeInsets.all(8)', 'padding'],
  ]) assert.equal(await change(PLATE, changes), line(PLATE, from, to), JSON.stringify(changes))
  const inset = component('this.padding', { padding: 'EdgeInsets?' }, `Padding(padding: padding ?? const EdgeInsets.all(8), child: const Text('а'))`)
  assert.equal(await change(inset, { '/p': null }, 'Padding'), line(inset, 'const EdgeInsets.all(8)', 'EdgeInsets.zero'))
  // One that may be missing is told nothing from then on.
  const wide = component('this.width', { width: 'double?' }, 'Container(width: width ?? 300)')
  assert.equal(await change(wide, { '/w': null }), line(wide, 'width ?? 300', 'width'))
  const usual = component('this.width = 300', { width: 'double?' }, 'Container(width: width)')
  assert.equal(await change(usual, { '/w': null }), line(usual, 'this.width = 300', 'this.width'))
})

test('настройка, которую из одного вида не собрать, меняется только там, где она уже есть', async () => {
  const panel = (needs) => `import 'package:flutter/material.dart';\n\nclass Panel {\n  const Panel({${needs}this.color});\n  final Object? id = null;\n  final Color? color;\n}\n\nclass Board extends StatelessWidget {\n  const Board({super.key, this.panel});\n  final Panel? panel;\n\n  @override\n  Widget build(BuildContext context) => Container(color: panel?.color);\n}\n`
  const paint = async (code, needs) => shownBy(code, dress('Board', { '/bg': 'bg-Colors.red' }), { files: { 'lib/board.dart': panel(needs) }, imports: `import 'board.dart';\n` })
  assert.equal(await paint('Board()', ''), 'Board(panel: const Panel(color: Colors.red))')
  assert.equal(await paint('Board(panel: Panel(id: 1))', 'required Object id, '), 'Board(panel: Panel(id: 1, color: Colors.red))')
  await assert.rejects(paint('Board()', 'required Object id, '), { message: 'Во Flutter у этого виджета такого вида нет.' })
})

test('цвет темы не бывает значением по умолчанию, поэтому настройка становится необязательной', async () => {
  const one = component('this.ink = Colors.red', { ink: 'Color' }, 'Container(color: ink)')
  assert.equal(await change(one, { '/bg': 'bg-primary' }), `- const Own({super.key, this.ink = Colors.red});\n- final Color ink;\n- return Container(color: ink);\n+ const Own({super.key, this.ink});\n+ final Color? ink;\n+ return Container(color: ink ?? Theme.of(context).colorScheme.primary);`)
  // The code of the other place counts on it.
  const two = component('this.ink = Colors.red', { ink: 'Color' }, 'Container(color: ink, child: Icon(Icons.add, color: ink))')
  await refused(two, { '/bg': 'bg-primary' }, CONSTANT)
  assert.equal(await change(two, { '/bg': 'bg-Colors.white' }), line(two, 'this.ink = Colors.red', 'this.ink = Colors.white'))
})

test('без значения по умолчанию остаётся только то, чего больше никто не ждёт', async () => {
  const own = (first, child = `const Text('а')`) => component('this.tall = 180', { tall: 'double' }, `SizedBox(height: height, child: ${child})`, { first: `    ${first};\n` })
  for (const first of ['final height = tall', 'final double? height = this.tall', 'final high = tall, height = high']) assert.equal(await change(own(first), { '/h': null }, 'SizedBox'), '- const Own({super.key, this.tall = 180});\n- final double tall;\n+ const Own({super.key, this.tall});\n+ final double? tall;', first)
  // Each of these counts on a number: a type, another widget, a sum.
  for (const [first, child] of [['final double height = tall'], ['final height = tall', 'Icon(Icons.add, size: height)'], ['final height = tall, half = height / 2']]) await refused(own(first, child), { '/h': null }, /Без этого виджет не работает/, 'SizedBox')
})

test('обычное значение бывает и в начале конструктора, и у метода', async () => {
  const flow = component('Color? accent, double? round', { accent: 'Color', round: 'double' }, 'Container(decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(round)))', { starts: ' : this.accent = accent ?? const Color(0xFF00FF00), this.round = round ?? 8.0' })
  const { classes, asks } = await look(flow)
  assert.deepEqual([classes, asks.bg, asks.radius], ['bg-[#00FF00] rounded-8', ['accent'], ['round']])
  assert.equal(await change(flow, { '/bg': 'bg-Colors.red' }), line(flow, 'const Color(0xFF00FF00)', 'Colors.red'))
  assert.equal(await change(flow, { '/radius': 'rounded-20' }), line(flow, '8.0', '20.0'))
  await refused(flow, { '/bg': 'bg-primary' }, CONSTANT)

  const row = component('this.color', { color: 'Color?' }, `Column(children: [_row('а', line: Colors.red)])`, { more: `  Widget _row(String text, {double space = 8, Color? tone, required Color line}) {
    return Container(
      padding: EdgeInsets.all(space),
      decoration: BoxDecoration(color: tone, border: Border.all(color: line)),
      child: Text(text),
    );
  }
` })
  const { classes: inRow, busy } = await look(row)
  assert.deepEqual([inRow, busy], ['p-8 border', ['borderColor']])
  assert.equal(await change(row, { '/p': 'p-20' }), line(row, 'double space = 8', 'double space = 20'))
  assert.equal(await change(row, { '/bg': 'bg-Colors.red' }), line(row, 'color: tone', 'color: tone ?? Colors.red'))
  await refused(row, { '/borderColor': 'border-Colors.white' }, BY_CODE)
})

test('то, что каждая копия говорит сама, в компоненте не меняется', async () => {
  const space = component('required this.height', { height: 'double' }, `SizedBox(height: height, child: const Text('а'))`)
  const { classes, busy, asks } = await look(space, 'SizedBox')
  assert.deepEqual([classes, busy, asks], ['', ['h'], { h: ['height'] }])
  await refused(space, { '/h': 'h-20' }, BY_COPY, 'SizedBox')
  assert.equal(await change(space, { '/w': 'w-20' }, 'SizedBox'), line(space, 'height: height,', 'height: height, width: 20,'))
  // Two ways to make it, each with a value of its own, and nobody knows here which one has made a copy.
  const ways = `import 'package:flutter/material.dart';

class Own extends StatelessWidget {
  const Own.first({super.key, this.color = Colors.red});
  const Own.second({super.key, this.color = Colors.white});
  final Color color;
  @override
  Widget build(BuildContext context) => Container(color: color);
}
`
  assert.deepEqual((await look(ways)).asks.bg, ['color'])
  await refused(ways, { '/bg': 'bg-Colors.white' }, BY_COPY)
})

test('что собирается в коде из настроек, остаётся за кодом', async () => {
  const own = component('this.size = 14, this.isBig = false, this.color = Colors.red', { size: 'double', isBig: 'bool', color: 'Color' }, `Container(
      width: size * 2,
      height: isBig ? 40 : size,
      decoration: BoxDecoration(color: color.withOpacity(0.5), borderRadius: _round),
      child: Icon(Icons.add, size: size),
    )`, { more: '  BorderRadius get _round {\n    if (isBig) return BorderRadius.circular(8);\n    return BorderRadius.zero;\n  }\n' })
  const { classes, busy } = await look(own)
  assert.deepEqual([classes, ['w', 'h', 'bg', 'radius'].filter((property) => !busy.includes(property))], ['', []])
  await refused(own, { '/w': 'w-20' }, BY_CODE)
  assert.equal(await change(own, { '/size': 'size-20' }, 'Icon'), line(own, 'this.size = 14', 'this.size = 20'))
})

test('в состоянии виджета то же говорит widget, и по дороге у значения могут быть другие имена', async () => {
  const own = lively('this.color = Colors.red, this.size, this.pad = 8', { color: 'Color', size: 'double?', pad: 'double' }, `    final color = widget.color;
    final double size = widget.size ?? 14;
    return Container(
      padding: EdgeInsets.symmetric(horizontal: widget.pad),
      color: color,
      child: Row(children: [Icon(Icons.add, size: size, color: _shown), Card(color: _ground)]),
    );`, `  Color _shown = Colors.white;
  void _press() => setState(() => _shown = Colors.red);
  Color get _ground => widget.color;
`)
  assert.deepEqual([(await look(own)).classes, (await look(own, 'Icon')).classes, (await look(own, 'Card')).classes], ['px-8 bg-Colors.red flex flex-row', 'size-14', 'bg-Colors.red'])
  assert.equal(await change(own, { '/bg': 'bg-Colors.white' }), line(own, 'this.color = Colors.red', 'this.color = Colors.white'))
  assert.equal(await change(own, { '/bg': 'bg-Colors.white' }, 'Card'), line(own, 'this.color = Colors.red', 'this.color = Colors.white'))
  assert.equal(await change(own, { '/size': 'size-20' }, 'Icon'), line(own, 'widget.size ?? 14', 'widget.size ?? 20'))
  assert.equal(await change(own, { '/px': 'px-20' }), line(own, 'this.pad = 8', 'this.pad = 20'))
  // The app changes this one while it runs.
  await refused(own, { '/color': 'text-Colors.red' }, BY_CODE, 'Icon')
})

test('стиль, который копия может дать, ложится поверх обычного', async () => {
  const own = component('this.style, this.size = 14, this.weight', { style: 'TextStyle?', size: 'double', weight: 'FontWeight?' }, `Column(children: [
      Text('а', style: style),
      Text('б', style: TextStyle(fontSize: size, fontWeight: weight)),
    ])`)
  assert.equal(await change(own, { '/fontSize': 'text-20' }, 'Text'), line(own, 'style: style', 'style: const TextStyle(fontSize: 20).merge(style)'))
  assert.equal(await change(own, { '/fontSize': 'text-20' }, 'Text', 1), line(own, 'this.size = 14', 'this.size = 20'))
  assert.equal(await change(own, { '/weight': 'font-bold' }, 'Text', 1), line(own, 'fontWeight: weight', 'fontWeight: weight ?? FontWeight.bold'))
})

test('место среди других и промежутки списка тоже идут к настройкам', async () => {
  const own = component('this.flex = 1, this.other = 2, this.top = 8, this.left, this.gap = 12, required this.must', { flex: 'int', other: 'int', top: 'double', left: 'double?', gap: 'double', must: 'int' }, `Column(children: [
      Row(children: [
        Expanded(flex: flex, child: const Text('а')),
        Flexible(flex: other, child: const Text('б')),
        Expanded(flex: must, child: const Text('в')),
      ]),
      Stack(children: [
        Positioned(top: top, left: left, child: const Text('г')),
        Positioned(top: top + 2, child: const Text('д')),
      ]),
      Column(spacing: gap, children: [const Text('е')]),
    ])`)
  const text = (nth) => look(own, 'Text', nth)
  assert.deepEqual([(await text(0)).classes, (await text(1)).classes, (await text(3)).classes, (await text(4)).busy], ['flex-1', 'flex-auto', 'absolute top-8', ['top']])
  assert.deepEqual([(await text(2)).busy, (await text(2)).asks], [['stretch'], { stretch: ['must'] }])
  assert.equal(await change(own, { '/stretch': 'flex-3' }, 'Text'), line(own, 'this.flex = 1', 'this.flex = 3'))
  assert.equal(await change(own, { '/stretch': 'flex-auto' }, 'Text'), line(own, 'Expanded(flex: flex', 'Flexible(flex: flex'))
  assert.equal(await change(own, { '/top': 'top-20' }, 'Text', 3), line(own, 'this.top = 8', 'this.top = 20'))
  assert.equal(await change(own, { '/left': 'left-20' }, 'Text', 3), line(own, 'left: left', 'left: left ?? 20'))
  assert.equal(await change(own, { '/gap': 'gap-20' }, 'Column', 1), line(own, 'this.gap = 12', 'this.gap = 20'))
  await refused(own, { '/stretch': 'flex-2' }, BY_COPY, 'Text', 2)
  await refused(own, { '/top': 'top-20' }, BY_CODE, 'Text', 4)
})

const FRAME = component('required this.line, this.thick = 2, this.pad = 8, required this.low, this.soft = Colors.red', { line: 'Color', thick: 'double', pad: 'double', low: 'double', soft: 'Color' }, `Container(
      padding: EdgeInsets.only(left: pad, right: pad, top: 4, bottom: low),
      decoration: BoxDecoration(border: Border.all(color: line, width: thick)),
      child: Container(
        margin: EdgeInsets.symmetric(horizontal: 16, vertical: low),
        decoration: BoxDecoration(border: Border(top: BorderSide(color: soft), bottom: BorderSide(color: line, width: thick))),
      ),
    )`)

test('стороны отступа и рамка меняются по отдельности: у каждой может быть своя настройка', async () => {
  const [outer, inner] = [await look(FRAME), await look(FRAME, 'Container', 1)]
  assert.deepEqual([outer.classes, outer.busy], ['px-8 pt-4 border-2', ['p', 'py', 'pb', 'borderColor']])
  assert.deepEqual([outer.asks.pb, outer.asks.pl, outer.asks.borderColor, outer.asks.borderWidth], [['low'], ['pad'], ['line'], ['thick']])
  assert.deepEqual([inner.classes, inner.busy], ['mx-16 border-t border-b-2', ['m', 'my', 'mt', 'mb', 'borderColor']])
  for (const [changes, nth, from, to] of [
    [{ '/px': 'px-20' }, 0, 'this.pad = 8', 'this.pad = 20'],
    [{ '/pt': 'pt-20' }, 0, 'top: 4', 'top: 20'],
    [{ '/borderWidth': 'border-4' }, 0, 'this.thick = 2', 'this.thick = 4'],
    [{ '/borderT': 'border-t-4' }, 0, 'Border.all(color: line, width: thick)', 'Border(top: BorderSide(color: line, width: 4), right: BorderSide(color: line, width: thick), bottom: BorderSide(color: line, width: thick), left: BorderSide(color: line, width: thick))'],
    [{ '/ml': 'ml-20' }, 1, 'EdgeInsets.symmetric(horizontal: 16, vertical: low)', 'EdgeInsets.only(left: 20, top: low, right: 16, bottom: low)'],
    [{ '/borderT': 'border-t-4' }, 1, 'BorderSide(color: soft)', 'BorderSide(color: soft, width: 4)'],
    [{ '/borderB': 'border-b-4' }, 1, 'this.thick = 2', 'this.thick = 4'],
  ]) assert.equal(await change(FRAME, changes, 'Container', nth), line(FRAME, from, to), JSON.stringify(changes))
  await refused(FRAME, { '/pb': 'pb-20' }, BY_COPY)
  await refused(FRAME, { '/borderColor': 'border-Colors.white' }, BY_COPY)
})

test('ширина от экрана тоже не бывает значением по умолчанию', async () => {
  const units = await shop({ 'lib/start.dart': `import 'package:flutter_screenutil/flutter_screenutil.dart';\n\nfinal start = ScreenUtilInit(designSize: Size(375, 812));\n` })
  const code = component('this.size = 14', { size: 'double' }, 'Icon(Icons.add, size: size)').replace("material.dart';\n", "material.dart';\nimport 'package:flutter_screenutil/flutter_screenutil.dart';\n")
  units.put(FILE, code)
  units.project.load({ edits: [], sources: {} })
  await units.project.model()
  await units.project.stage({ type: 'class', target: units.at(FILE, 'Icon'), changes: { '/size': 'size-20.w' } })
  const now = units.code(FILE)
  assert.ok(now.includes('this.size})') && now.includes('final double? size;') && now.includes('size: size ?? 20.w'), now)
})
