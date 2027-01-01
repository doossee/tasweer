// Widgets of the app itself: what they do with what they are told, and how that becomes a look of the copy on a page.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placesOf, wearsOf } from '../src/flutter/shadow.js'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const [PAGE, OWN] = ['lib/page.dart', 'lib/own.dart']
const lab = await shop()

/** A widget without a state. `told` are its fields with their types, the ones that it cannot do without with a sign behind them: `Color! color`. */
const widget = (name, told, body, { more = '', first = '' } = {}) => {
  const fields = told.split(', ').filter(Boolean).map((one) => one.match(/^(.+?)(!?) (\w+)(?: = (.+))?$/))
  return `class ${name} extends StatelessWidget {
  const ${name}({super.key${fields.map(([, , isNeeded, field, value]) => `, ${isNeeded ? 'required ' : ''}this.${field}${value ? ` = ${value}` : ''}`).join('')}});
${fields.map(([, type, isNeeded, field, value]) => `  final ${type}${isNeeded || value || type.endsWith('?') ? '' : '?'} ${field};`).join('\n')}
${more}
  @override
  Widget build(BuildContext context) {
${first}    return ${body};
  }
}
`
}
async function put(own, page) {
  lab.put(OWN, `import 'package:flutter/material.dart';\n\n${own}`)
  lab.put(PAGE, pageWith(page, { imports: "import 'own.dart';" }))
  lab.project.load({ edits: [], sources: {} })
  return (await lab.project.model()).elements
}
const nameOf = (page) => page.match(/^(?:const )?(\w+(\.\w+)?)/)[1]
/** What the page has of its look, and what can be changed there. */
async function look(own, page) {
  const { className } = (await put(own, page))[lab.at(PAGE, nameOf(page))]
  return className && { classes: className.classes, can: className.can.filter((property) => !/^[pm][xytrbl]$|^border[TRBL]$/.test(property)).join(' ') }
}
async function change(own, page, changes) {
  await put(own, page)
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, nameOf(page)), changes })
  const code = lab.code(PAGE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}

const WORDS = widget('BigText', 'String! text, double size = 20, Color color, FontWeight weight = FontWeight.w600, double height = 1.2, TextAlign align',
  `Text(text, textAlign: align, style: TextStyle(fontSize: size, height: height, fontWeight: weight, color: color ?? Theme.of(context).colorScheme.onSurface))`)

test('у своего текста меняются размер, цвет и жирность, как бы они ни назывались', async () => {
  assert.deepEqual(await look(WORDS, `BigText(text: 'а', size: 24, height: 1.5, color: Colors.red)`), { classes: 'text-24 text-Colors.red leading-1.5', can: 'fontSize color weight leading align' })
  assert.equal(await change(WORDS, `BigText(text: 'а')`, { '/fontSize': 'text-28', '/weight': 'font-bold' }), `BigText(text: 'а', size: 28, weight: FontWeight.bold)`)
  assert.equal(await change(WORDS, `BigText(text: 'а', size: 24)`, { '/fontSize': null, '/color': 'text-primary' }), `BigText(text: 'а', color: Theme.of(context).colorScheme.primary)`)
  assert.equal(await change(WORDS, `const BigText(text: 'а')`, { '/align': 'text-center' }), `const BigText(text: 'а', align: TextAlign.center)`)
})

const BUTTON = widget('AppButton', 'String! label, Color background, Color textColor, double width, double height = 48, double radius = 12, EdgeInsets padding, double gap, Color disabledColor',
  `GestureDetector(
      child: Container(
        width: width,
        height: height,
        padding: padding ?? const EdgeInsets.symmetric(horizontal: 16),
        decoration: BoxDecoration(color: _paint, borderRadius: BorderRadius.circular(radius)),
        child: Center(child: Text(label, style: TextStyle(color: textColor))),
      ),
    )`, { more: '  Color get _paint => background ?? Colors.red;\n' })

test('у своей кнопки меняются фон, скругление, отступы и размеры', async () => {
  assert.deepEqual(await look(BUTTON, `AppButton(label: 'а', background: Colors.white, radius: 8, padding: EdgeInsets.all(4))`), { classes: 'bg-Colors.white rounded-8 p-4', can: 'bg color w h radius p' })
  assert.equal(await change(BUTTON, `AppButton(label: 'а')`, { '/bg': 'bg-Colors.white', '/radius': 'rounded-full', '/w': 'w-full', '/px': 'px-24' }), `AppButton(label: 'а', background: Colors.white, radius: 999, width: double.infinity, padding: const EdgeInsets.symmetric(horizontal: 24))`)
  assert.equal(await change(BUTTON, `AppButton(label: 'а', radius: 8)`, { '/radius': null }), `AppButton(label: 'а')`)
})

test('то, что виджету нельзя не дать, меняется, но не убирается', async () => {
  const box = widget('Box', 'Color! color, Widget child', `Container(color: color, child: child)`)
  assert.equal(await change(box, `Box(color: Colors.red)`, { '/bg': 'bg-Colors.white' }), `Box(color: Colors.white)`)
  await assert.rejects(change(box, `Box(color: Colors.red)`, { '/bg': null }), /Без этого виджет не работает/)
})

test('настройки, собранные в одно, меняются там, где они стоят', async () => {
  const own = `class LookOf {
  const LookOf({this.color, this.style, this.corners, this.line, this.elevation});
  final Color? color;
  final TextStyle? style;
  final BorderRadius? corners;
  final BorderSide? line;
  final double? elevation;
}

class Push extends StatefulWidget {
  const Push({super.key, required this.text, required this.look});
  final String text;
  final LookOf look;

  @override
  State<Push> createState() => _PushState();
}

class _PushState extends State<Push> {
  bool isBusy = false;

  @override
  Widget build(BuildContext context) {
    Widget words = isBusy ? const SizedBox(width: 20, height: 20) : Text(widget.text, style: widget.look.style);
    ButtonStyle style = ButtonStyle(
      shape: WidgetStateProperty.resolveWith<ShapeBorder>((states) {
        if (states.contains(WidgetState.hovered)) return const RoundedRectangleBorder();
        return RoundedRectangleBorder(borderRadius: widget.look.corners ?? BorderRadius.circular(8), side: widget.look.line);
      }),
      backgroundColor: WidgetStateProperty.resolveWith<Color?>((states) => states.contains(WidgetState.disabled) ? Colors.white : widget.look.color),
      elevation: WidgetStateProperty.all(widget.look.elevation ?? 2.0),
    );
    return SizedBox(height: 40, child: ElevatedButton.icon(onPressed: () {}, style: style, label: words));
  }
}
`
  const page = `Push(text: 'а', look: LookOf(color: Colors.red, corners: BorderRadius.circular(4), elevation: 0.0, line: BorderSide(color: Colors.white, width: 2)))`
  assert.deepEqual(await look(own, page), { classes: 'bg-Colors.red rounded-4 border-2 border-Colors.white shadow-none', can: 'bg typo fontSize weight color leading tracking italic line radius borderWidth borderColor shadow' })
  assert.equal(await change(own, `Push(text: 'а', look: LookOf(color: Colors.red))`, { '/bg': 'bg-primary', '/radius': 'rounded-16', '/fontSize': 'text-18' }), `Push(text: 'а', look: LookOf(color: Theme.of(context).colorScheme.primary, corners: BorderRadius.circular(16), style: const TextStyle(fontSize: 18)))`)
  assert.equal(await change(own, `Push(text: 'а', look: const LookOf(line: BorderSide(color: Colors.red)))`, { '/borderWidth': 'border-3' }), `Push(text: 'а', look: const LookOf(line: BorderSide(color: Colors.red, width: 3)))`)
  assert.equal(await change(own, `Push(text: 'а', look: LookOf(color: Colors.red, line: BorderSide(color: Colors.red)))`, { '/borderWidth': null, '/borderColor': null }), `Push(text: 'а', look: LookOf(color: Colors.red))`)
  // What the code keeps apart is not taken from there.
  await assert.rejects(change(own, `Push(text: 'а', look: kLook)`, { '/bg': 'bg-Colors.red' }), /собирается в коде/)
})
test('библиотека, у которой в файле своё имя, стоит под ним и у настроек, которых там ещё не было', async () => {
  await put(`class TagLook {
  const TagLook({this.color, this.padding});
  final Color? color;
  final EdgeInsets? padding;
}

${widget('Tag', 'String! text, TagLook look', `Container(color: look?.color, padding: look?.padding, child: Text(text))`)}`, `const Tag(text: 'а')`)
  for (const [page, changes, after] of [
    [`const own.Tag(text: 'а')`, { '/p': 'p-12' }, `const own.Tag(text: 'а', look: own.TagLook(padding: EdgeInsets.all(12)))`],
    [`Column(children: [own.Tag(text: 'а', look: own.TagLook(color: Colors.red)), const own.Tag(text: 'б')])`, { '/bg': 'bg-Colors.white', '/py': 'py-8' }, `Column(children: [own.Tag(text: 'а', look: own.TagLook(color: Colors.white, padding: const EdgeInsets.symmetric(vertical: 8))), const own.Tag(text: 'б')])`],
  ]) {
    lab.put(PAGE, pageWith(page, { imports: "import 'own.dart' as own;" }))
    lab.project.load({ edits: [], sources: {} })
    await lab.project.model()
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Tag'), changes })
    assert.ok(lab.code(PAGE).includes(`return ${after};`), lab.code(PAGE))
    assert.equal(lab.code(PAGE).match(/^import .*own\.dart.*$/gm).length, 1)
  }
})

test('виджет из другого своего виджета знает его вид', async () => {
  const own = BUTTON + widget('Danger', 'String! label, Color tone, double size = 8', `AppButton(label: label, background: tone, radius: size)`)
  assert.deepEqual(await look(own, `Danger(label: 'а', tone: Colors.red)`), { classes: 'bg-Colors.red', can: 'bg radius' })
  const button = `class Push extends ElevatedButton {
  Push({super.key, required super.onPressed, Color? tone, double corners = 8, required super.child})
      : super(style: ElevatedButton.styleFrom(backgroundColor: tone, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(corners))));
}
`
  assert.deepEqual(await look(button, `Push(onPressed: null, tone: Colors.red, child: Text('а'))`), { classes: 'bg-Colors.red', can: 'bg radius' })
})

test('цвет и размер того, что только стоит в виджете, его видом не считаются', async () => {
  const own = widget('Row1', 'String! title, String! price, Color dot, Color priceColor, TextStyle titleStyle, double pictureHeight, double iconSize, Color line',
    `Container(
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: line))),
      child: Row(children: [
        Container(width: 8, height: pictureHeight, color: dot),
        Text(title, style: titleStyle),
        Text(price, style: TextStyle(color: priceColor)),
        Icon(Icons.star, size: iconSize),
      ]),
    )`)
  assert.deepEqual(await look(own, `Row1(title: 'а', price: '1', dot: Colors.red)`), { classes: '', can: 'borderColor' })
  // The same words in two ways, and a colour that all of the words get, are those of the widget.
  const both = widget('Two', 'String! text, Color tone, double letters, bool! isWide', `isWide ? Row(children: [Icon(Icons.star, color: tone), Text(text, style: TextStyle(color: tone, fontSize: letters))]) : Text(text, style: TextStyle(color: tone, fontSize: letters))`)
  assert.deepEqual(await look(both, `Two(text: 'а', isWide: true)`), { classes: '', can: 'color fontSize' })
  const all = widget('All', 'String! title, String! text, Color tone', `Column(children: [Text(title, style: TextStyle(color: tone)), Text(text, style: TextStyle(color: tone))])`)
  assert.deepEqual(await look(all, `All(title: 'а', text: 'б')`), { classes: '', can: 'color' })
})

test('виджет, чей код понять нельзя, узнаётся по обычным именам, а чужие имена ничего не обещают', async () => {
  const own = `class Odd extends StatelessWidget {
  const Odd({super.key, this.backgroundColor, this.borderRadius, this.power, this.tone});
  final Color? backgroundColor;
  final double? borderRadius;
  final double? power;
  final Color? tone;

  @override
  Widget build(BuildContext context) => paintAll(this);
}
`
  assert.deepEqual(await look(own, `Odd(backgroundColor: Colors.red, borderRadius: 4)`), { classes: 'bg-Colors.red rounded-4', can: 'bg radius' })
})

test('один размер на обе стороны и единицы экрана', async () => {
  const own = widget('Round', 'IconData! icon, double side = 40, Color tint, Color fill', `Container(width: side, height: side, decoration: BoxDecoration(color: fill, borderRadius: BorderRadius.circular(side / 2)), child: Icon(icon, color: tint))`)
  assert.deepEqual(await look(own, `Round(icon: Icons.star, side: 32, tint: Colors.red)`), { classes: 'size-32 text-Colors.red', can: 'size color bg' })
  assert.equal(await change(own, `Round(icon: Icons.star)`, { '/size': 'size-56' }), `Round(icon: Icons.star, side: 56)`)
})

test('число, на которое делят ширину, шириной не считается, а целое остаётся целым', async () => {
  const own = widget('Item', 'int! count, double! room, double left = 4', `SizedBox(width: (room - left) / count, height: count * 4.0)`)
  const item = `Item(count: 5, room: 100)`
  assert.deepEqual(await look(own, item), { classes: 'h-5 w-100', can: 'h w' })
  assert.equal(await change(own, item, { '/h': 'h-7', '/w': 'w-120.5' }), `Item(count: 7, room: 120.5)`)
  for (const size of ['h-7.5', 'h-[7.5px]', 'h-full', 'h-AppSpacing.md']) await assert.rejects(change(own, item, { '/h': size }), { message: 'Здесь может стоять только целое число.' }, size)
})

test('рамка читается с толщиной, и у одной стороны тоже', async () => {
  for (const [border, classes] of [
    [`Border.all(width: 2, color: Colors.red)`, 'border-2 border-Colors.red'],
    [`Border(bottom: BorderSide(width: 2, color: Colors.red))`, 'border-b-2 border-Colors.red'],
    [`Border.all(color: Colors.red)`, 'border border-Colors.red'],
  ]) assert.equal((await look('', `Container(decoration: BoxDecoration(border: ${border}))`)).classes, classes, border)
  assert.equal(await change('', `Container(decoration: BoxDecoration(border: Border.all(width: 2, color: Colors.red)))`, { '/borderWidth': 'border-3' }), `Container(decoration: BoxDecoration(border: Border.all(width: 3, color: Colors.red)))`)
})

test('то, что из настроек виджета говорит о его виде, помечено в панели', async () => {
  const own = BUTTON + widget('BigText', 'String! text, double size = 20, int lines = 2', `Text(text, maxLines: lines, style: TextStyle(fontSize: size))`)
    + `class Space extends StatelessWidget {\n  const Space(this.height, {super.key});\n  final double height;\n\n  @override\n  Widget build(BuildContext context) => SizedBox(height: height);\n}\n`
  await put(own, `Column(children: [AppButton(label: 'а'), BigText(text: 'б'), Space(8)])`)
  const { components, elements } = await lab.project.model()
  const looks = (tag) => components[elements[lab.at(PAGE, tag)].component].props.map(({ name, isLook }) => (isLook ? `${name}*` : name)).join(' ')
  assert.deepEqual(['AppButton', 'BigText', 'Space'].map(looks), ['label width* height* radius* gap', 'text size* lines', 'height*'])
})

test('страница узнаёт, какой виджет внутри носит то, что сказано копии', async () => {
  const own = BUTTON + widget('Danger', 'String! label, Color tone', `Padding(padding: EdgeInsets.all(4), child: AppButton(label: label, background: tone))`)
  await put(own, `Danger(label: 'а', tone: Colors.red)`)
  const { project } = lab
  const [page, inner] = [PAGE, OWN].map((file) => project.shown(project.read(file)))
  const [pages, places] = [page, inner].map(placesOf)
  assert.deepEqual(pages.map(({ tag, of }) => [tag, of]), [['Danger', 'lib/own.dart Danger']])
  // The colour of the button in it is told to a button, and that wears it in a box.
  const at = (tag, nth = 0) => lab.at(OWN, tag, nth)
  assert.deepEqual(wearsOf(inner, places), {
    'lib/own.dart AppButton': { [at('Container')]: ['bg', 'w', 'h', 'radius', 'p', 'px', 'py', 'pl', 'pt', 'pr', 'pb'], [at('Text')]: ['color'] },
    'lib/own.dart Danger': { [at('AppButton')]: ['bg'] },
  })
})

test('когда меняется код виджета, вид его копий читается заново', async () => {
  const at = async (body) => (await look(widget('Tag', 'Color tone', body), `Tag(tone: Colors.red)`)).classes
  assert.equal(await at(`Container(color: tone)`), 'bg-Colors.red')
  assert.equal(await at(`Text('а', style: TextStyle(color: tone))`), 'text-Colors.red')
  // What the widget itself is made of may stand in another file than the page knows of.
  const near = async (body) => {
    lab.put('lib/near.dart', `import 'package:flutter/material.dart';\n\n${widget('Near', 'Color paint', body)}`)
    return (await look(`import 'near.dart';\n${widget('Tag', 'Color tone', `Near(paint: tone)`)}`, `Tag(tone: Colors.red)`)).classes
  }
  assert.equal(await near(`Container(color: paint)`), 'bg-Colors.red')
  assert.equal(await near(`Icon(Icons.star, color: paint)`), 'text-Colors.red')
})

test('виджет из библиотеки, части которой названы по-старому, знает свой вид', async () => {
  lab.put('lib/kit.dart', `library shop.kit;\n\nimport 'package:flutter/material.dart';\n\npart 'kit/box.dart';\n`)
  lab.put('lib/kit/box.dart', `part of shop.kit;\n\n${widget('KitBox', 'Color tone, Widget child', `Container(color: tone, child: child)`)}`)
  lab.put(PAGE, pageWith(`KitBox(tone: Colors.red)`, { imports: "import 'kit.dart';" }))
  lab.project.load({ edits: [], sources: {} })
  const { elements } = await lab.project.model()
  assert.deepEqual(elements[lab.at(PAGE, 'KitBox')].className.classes, 'bg-Colors.red')
  // In a part everything is known that its library has asked for.
  assert.deepEqual(lab.elements('lib/kit/box.dart').map(({ tag, className }) => [tag, className?.can?.includes('bg')]), [['Container', true]])
})

test('в части библиотеки другие библиотеки зовутся так же, как в её главном файле', async () => {
  const box = 'lib/kit/box.dart'
  lab.put('lib/tones.dart', `import 'package:flutter/material.dart';\n\nconst kCalm = Color(0xFF00FF00);\nconst kLoud = Color(0xFFFF0000);\n\n${widget('Dot', 'Color tone', `Container(color: tone)`)}`)
  lab.put('lib/kit.dart', `import 'package:flutter/material.dart';\nimport 'tones.dart' as tones;\n\npart 'kit/box.dart';\n`)
  lab.put(box, `part of '../kit.dart';\n\n${widget('KitBox', '', `Container(color: tones.kCalm, child: tones.Dot(tone: tones.kCalm))`)}`)
  lab.project.load({ edits: [], sources: {} })
  await lab.project.model()
  assert.deepEqual(lab.elements(box).map(({ tag, className }) => [tag, className.classes]), [['Container', 'bg-lib__tones.kCalm'], ['Dot', 'bg-lib__tones.kCalm']])
  await lab.project.stage({ type: 'class', target: lab.at(box, 'Dot'), changes: { '/bg': 'bg-lib__tones.kLoud' } })
  assert.ok(lab.code(box).includes(`Container(color: tones.kCalm, child: tones.Dot(tone: tones.kLoud))`), lab.code(box))
})

test('импорт с оператором остаётся, пока в файле есть такой знак', async () => {
  const own = `import 'package:flutter/material.dart';\n\nextension Sum on Widget {\n  Widget operator +(Widget other) => Column(children: [this, other]);\n  Widget operator [](int nth) => this;\n}\n`
  const page = (body) => `import 'package:flutter/material.dart';\nimport 'sum.dart';\n\nclass Page extends StatelessWidget {\n  const Page({super.key});\n\n  @override\n  Widget build(BuildContext context) => ${body};\n}\n`
  const gone = async (before, more = own, shown = '') => {
    const lab = await shop({ [PAGE]: page(before).replace("'sum.dart'", `'sum.dart'${shown}`), 'lib/sum.dart': more })
    await lab.project.stage({ type: 'remove', id: lab.at(PAGE, 'Icon') }, 'удаление')
    return lab.code(PAGE)
  }
  assert.equal(await gone("Column(children: [Text('а') + Text('б'), Icon(Icons.star)])"), page("Column(children: [Text('а') + Text('б')])"))
  const without = page("Column(children: [Text('а')])")
  assert.equal(await gone("Column(children: [Icon(Icons.star), Text('а')])"), without)
  // The brackets of a list are no sign, though an operator is written like them.
  const marked = `import 'package:flutter/material.dart';\n\nextension Nth on String {\n  String operator [](int nth) => this;\n}\n\nconst kTag = 'а';\n`
  assert.equal(await gone("Column(children: [Icon(Icons.star, semanticLabel: kTag), Text('а')])", marked), without.replace("import 'sum.dart';\n", ''))
  assert.equal(await gone("Column(children: [Icon(Icons.star, semanticLabel: kTag), Text('а'[0])])", marked), page("Column(children: [Text('а'[0])])"))
  // Here the import has never brought the operator, and of several names only those stay that somebody asks for.
  assert.equal(await gone("Column(children: [Icon(Icons.star, semanticLabel: kTag), Text('а'[0])])", marked, ' show kTag'), page("Column(children: [Text('а'[0])])").replace("import 'sum.dart';\n", ''))
  const more = `${marked}const kOther = 'б';\nconst kLast = 'в';\n`
  const shown = (names, body) => page(body).replace("'sum.dart'", `'sum.dart' show ${names}`)
  assert.equal(await gone("Column(children: [Icon(Icons.star, semanticLabel: kTag), Text(kOther)])", more, ' show kTag, kOther'), shown('kOther', 'Column(children: [Text(kOther)])'))
  assert.equal(await gone("Column(children: [Icon(Icons.star, semanticLabel: kTag + kLast), Text(kOther)])", more, ' show kOther, kTag, kLast'), shown('kOther', 'Column(children: [Text(kOther)])'))
  assert.equal(await gone("Column(children: [Icon(Icons.star, semanticLabel: kTag), Text('а'[0])])", more, ' show kTag, Nth'), shown('Nth', "Column(children: [Text('а'[0])])"))
})

test('импорт остаётся, пока он нужен какой-нибудь части файла', async () => {
  const LOW = 'lib/page/low.dart'
  const low = (first) => `part of '../page.dart';\n\nclass Low extends StatelessWidget {\n  const Low({super.key});\n\n  @override\n  Widget build(BuildContext context) => const Row(children: [${first}Text('б')]);\n}\n`
  const near = await shop({ [PAGE]: pageWith(`Column(children: const [AppBadge('новое'), Text('а')])`, { imports: "\nimport 'widgets/app_badge.dart';\n\npart 'page/low.dart';\n" }), [LOW]: low("AppBadge('старое'), ") })
  const { project } = near
  const importsNow = () => near.code(PAGE).match(/^import .*$/gm).length
  await project.stage({ type: 'remove', id: near.at(PAGE, 'AppBadge') }, 'без метки')
  assert.equal(importsNow(), 2)
  await project.stage({ type: 'remove', id: near.at(LOW, 'AppBadge') }, 'и там без неё')
  assert.deepEqual([near.code(LOW), importsNow()], [low(''), 1])
  // It comes back with the edit that is taken back.
  project.unstage(project.edits.at(-1).uid)
  assert.equal(importsNow(), 2)
})

test('настройка, которую виджет хранит под закрытым именем, снаружи называется без подчёркивания', async () => {
  // Since Dart 3.12 a class may say `this._title`, and whoever makes it says `title:`.
  const own = widget('Sticker', 'String! _title, Color _ground, double _size = 20', `Container(color: _ground, child: Text(_title, style: TextStyle(fontSize: _size)))`)
  await put(own, `Sticker(title: 'Чай', ground: Colors.white)`)
  const { components, elements } = await lab.project.model()
  assert.deepEqual(components[elements[lab.at(PAGE, 'Sticker')].component].props.map(({ name, isLook }) => (isLook ? `${name}*` : name)), ['title', 'size*'])
  assert.deepEqual(await look(own, `Sticker(title: 'Чай', ground: Colors.white)`).then(({ classes }) => classes), 'bg-Colors.white')
  assert.equal(await change(own, `Sticker(title: 'Чай', ground: Colors.white)`, { '/bg': 'bg-Colors.red' }), `Sticker(title: 'Чай', ground: Colors.red)`)
  assert.equal(await change(own, `Sticker(title: 'Чай')`, { '/bg': 'bg-Colors.red' }), `Sticker(title: 'Чай', ground: Colors.red)`)
})
