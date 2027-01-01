import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
/** Styles of text that such an app has beside those of Flutter: functions, names for a change, and what the theme of the app does with letters. */
const STYLES = `import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

TextStyle boldText({double size = 16, Color? color}) => TextStyle(fontSize: size, color: color, fontWeight: FontWeight.bold);
TextStyle plain(double size, [Color? textColor, FontWeight? w]) => TextStyle(fontSize: size, color: textColor, fontWeight: w);
TextStyle tall({double? lineHeight, double fontSize = 14}) => TextStyle(fontSize: fontSize, height: lineHeight == null ? null : lineHeight / fontSize);
TextStyle airy({double? lineHeight}) => TextStyle(height: lineHeight);

class AppText {
  static const TextStyle title = TextStyle(fontSize: 24);
  static TextStyle body(BuildContext context, {double? fontSize, required Color color}) => TextStyle(fontSize: fontSize, color: color);
}

extension Changes on TextStyle {
  TextStyle get bold => copyWith(fontWeight: FontWeight.bold);
  TextStyle get quiet => this.copyWith(color: const Color(0xFF888888), fontSize: 12);
  TextStyle tinted(Color color) => copyWith(color: color);
}
`
const lab = await shop({ 'lib/theme/styles.dart': STYLES })
const imports = `import 'package:google_fonts/google_fonts.dart';\nimport 'theme/styles.dart';\n`
const inText = (style) => `Text('а', style: ${style})`

/** Reads and changes the style of one text of a project. */
function talker(lab, { imports, before = '' }) {
  const look = async (style, more = {}) => {
    lab.put(PAGE, pageWith(inText(style), { imports, before, ...more }))
    lab.project.load({ edits: [], sources: {} })
    return (await lab.project.model()).elements[lab.at(PAGE, 'Text')].className
  }
  const change = async (style, changes, more) => {
    await look(style, more)
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Text'), changes })
    const code = lab.code(PAGE)
    const own = code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
    return own.match(/^Text\('а', style: (.+)\)$/s)?.[1] ?? own
  }
  return { look, change }
}
const { look, change } = talker(lab, { imports })

test('стиль текста читается по слоям: функция шрифта, copyWith, названные изменения', async () => {
  for (const [style, classes] of [
    [`GoogleFonts.inter(fontSize: 16, fontWeight: FontWeight.w600, color: Colors.red)`, 'text-16 font-semibold text-Colors.red'],
    [`GoogleFonts.getFont('Lato', fontSize: 16)`, 'text-16'],
    [`GoogleFonts.outfit(textStyle: Theme.of(context).textTheme.titleLarge, letterSpacing: 0.5)`, 'textstyle-titleLarge tracking-[0.5px]'],
    [`GoogleFonts.inter(fontSize: 16, height: 1.2).copyWith(fontSize: 20)`, 'text-20 leading-1.2'],
    [`boldText(size: 18)`, 'text-18'],
    [`plain(18, Colors.red, FontWeight.w500)`, 'text-18 font-medium text-Colors.red'],
    [`AppText.body(context, color: Colors.red)`, 'text-Colors.red'],
    [`AppText.title.bold`, 'textstyle-AppText.title font-bold'],
    [`AppText.title.quiet.copyWith(fontSize: 13)`, 'textstyle-AppText.title text-13 text-[#888888]'],
    [`AppText.title.tinted(Colors.red)`, 'textstyle-AppText.title text-Colors.red'],
    [`Theme.of(context).textTheme.titleLarge?.bold`, 'textstyle-titleLarge font-bold'],
    // What the style below says already is nothing new.
    [`AppText.title.copyWith(fontWeight: AppText.title.fontWeight, fontSize: 20)`, 'textstyle-AppText.title text-20'],
    // A height in pixels is another thing than a share of the size.
    [`tall(lineHeight: 20)`, ''],
    [`airy(lineHeight: 1.5)`, 'leading-1.5'],
  ]) assert.equal((await look(style)).classes, classes, style)
  // One that the code picks itself is not for the panel, and the rest of the same style is.
  const { classes, can, busy } = await look(`GoogleFonts.inter(fontSize: 16, color: 1 > 2 ? Colors.red : Colors.blue)`)
  assert.deepEqual([classes, can.includes('fontSize'), can.includes('color'), busy], ['text-16', true, false, ['color']])
})

test('и меняется там, где сказан, а остальное в коде остаётся как было', async () => {
  for (const [style, changes, after] of [
    [`GoogleFonts.inter(fontSize: 16)`, { '/fontSize': 'text-20' }, `GoogleFonts.inter(fontSize: 20)`],
    // A font of the network has a file for each weight, and only its function finds that.
    [`GoogleFonts.inter(fontSize: 16)`, { '/weight': 'font-bold' }, `GoogleFonts.inter(fontSize: 16, fontWeight: FontWeight.bold)`],
    [`GoogleFonts.inter(fontSize: 16).copyWith(color: Colors.red)`, { '/weight': 'font-bold' }, `GoogleFonts.inter(fontSize: 16, fontWeight: FontWeight.bold).copyWith(color: Colors.red)`],
    [`GoogleFonts.inter(fontWeight: FontWeight.w500).copyWith(fontWeight: FontWeight.w500)`, { '/weight': 'font-bold' }, `GoogleFonts.inter(fontWeight: FontWeight.bold).copyWith(fontWeight: FontWeight.bold)`],
    [`GoogleFonts.inter(fontSize: 16)`, { '/fontSize': 'text-20', '/color': 'text-primary', '/italic': 'italic' }, `GoogleFonts.inter(fontSize: 20, color: Theme.of(context).colorScheme.primary, fontStyle: FontStyle.italic)`],
    [`GoogleFonts.inter(fontSize: 16).copyWith(fontSize: 20)`, { '/fontSize': 'text-24' }, `GoogleFonts.inter(fontSize: 16).copyWith(fontSize: 24)`],
    // Taken away it is said nowhere.
    [`GoogleFonts.inter(fontSize: 16, height: 1.2).copyWith(fontSize: 20)`, { '/fontSize': null }, `GoogleFonts.inter(height: 1.2)`],
    [`GoogleFonts.inter(fontSize: 16)`, { '/fontSize': null }, `GoogleFonts.inter()`],
    [`boldText(size: 18)`, { '/color': 'text-Colors.red' }, `boldText(size: 18, color: Colors.red)`],
    // A function that is not told such a thing gets it from outside.
    [`boldText(size: 18)`, { '/weight': 'font-medium' }, `boldText(size: 18).copyWith(fontWeight: FontWeight.w500)`],
    [`boldText(size: 18)`, { '/tracking': 'tracking-[1px]' }, `boldText(size: 18).copyWith(letterSpacing: 1)`],
    [`plain(18)`, { '/fontSize': 'text-20' }, `plain(20)`],
    [`plain(18)`, { '/color': 'text-Colors.red' }, `plain(18, Colors.red)`],
    // The place before it is empty.
    [`plain(18)`, { '/weight': 'font-bold' }, `plain(18).copyWith(fontWeight: FontWeight.bold)`],
    [`AppText.title.bold`, { '/weight': 'font-medium' }, `AppText.title.bold.copyWith(fontWeight: FontWeight.w500)`],
    [`AppText.title.bold`, { '/weight': null }, `AppText.title`],
    [`AppText.title.bold`, { '/fontSize': 'text-20' }, `AppText.title.bold.copyWith(fontSize: 20)`],
    [`AppText.title.tinted(Colors.red)`, { '/color': 'text-Colors.blue' }, `AppText.title.tinted(Colors.blue)`],
    [`tall(lineHeight: 20)`, { '/leading': 'leading-1.5' }, `tall(lineHeight: 20).copyWith(height: 1.5)`],
    [`Theme.of(context).textTheme.titleLarge?.bold`, { '/fontSize': 'text-20' }, `Theme.of(context).textTheme.titleLarge?.bold.copyWith(fontSize: 20)`],
  ]) assert.equal(await change(style, changes), after, `${style} ${JSON.stringify(changes)}`)
  await assert.rejects(() => change(`AppText.body(context, color: Colors.red)`, { '/color': null }), /Без этого виджет не работает/)
  await assert.rejects(() => change(`AppText.title.quiet`, { '/color': null }), /собирается в коде/)
})

test('другой стиль по имени встаёт под то, что в нём изменено', async () => {
  for (const [style, util, after] of [
    [`GoogleFonts.inter(fontSize: 16)`, 'textstyle-titleLarge', `GoogleFonts.inter(fontSize: 16, textStyle: Theme.of(context).textTheme.titleLarge)`],
    [`GoogleFonts.inter(textStyle: AppText.title, fontSize: 16)`, 'textstyle-titleLarge', `GoogleFonts.inter(textStyle: Theme.of(context).textTheme.titleLarge, fontSize: 16)`],
    [`AppText.title.bold`, 'textstyle-titleLarge', `Theme.of(context).textTheme.titleLarge?.bold`],
    [`Theme.of(context).textTheme.titleLarge?.bold`, 'textstyle-AppText.title', `AppText.title.bold`],
    [`Theme.of(context).textTheme.titleLarge!.bold`, 'textstyle-titleSmall', `Theme.of(context).textTheme.titleSmall?.bold`],
    [`boldText(size: 18)`, 'textstyle-AppText.title', `AppText.title.copyWith(fontSize: 18)`],
    [`AppText.title.quiet.copyWith(fontSize: 13)`, null, `const TextStyle(fontSize: 13, color: Color(0xFF888888))`],
  ]) assert.equal(await change(style, { '/typo': util }), after, `${style} ${util}`)
})

test('стиль, которого виджету могли и не дать, меняется и тогда', async () => {
  const text = (style) => `import 'package:flutter/material.dart';

class Label extends StatelessWidget {
  const Label({super.key, this.style, required this.other});
  final TextStyle? style;
  final TextStyle other;

  @override
  Widget build(BuildContext context) => Text('а', style: ${style});
}

class Tag extends StatefulWidget {
  const Tag({super.key, this.style});
  final TextStyle? style;
  @override
  State<Tag> createState() => _TagState();
}

class _TagState extends State<Tag> {
  @override
  Widget build(BuildContext context) => Text('б', style: widget.style);
}
`
  for (const [nth, style, after] of [
    // What a copy says itself counts for more than this.
    [0, 'style', `Text('а', style: const TextStyle(fontSize: 20).merge(style))`],
    [1, 'other', `Text('б', style: const TextStyle(fontSize: 20).merge(widget.style))`],
  ]) {
    lab.put(PAGE, text(style))
    lab.project.load({ edits: [], sources: {} })
    await lab.project.model()
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Text', nth), changes: { '/fontSize': 'text-20' } })
    assert.ok(lab.code(PAGE).includes(after), lab.code(PAGE))
  }
  // This one is told by every copy, so there is nothing to change here for all of them.
  await assert.rejects(() => lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Text'), changes: { '/fontSize': 'text-20' } }), /у каждой копии отдельно/)
})

test('стиль от класса, к которому код что-то добавляет, тоже мог быть не дан', async () => {
  const change = async (code, nth = 0) => {
    lab.put(PAGE, `import 'package:flutter/material.dart';\n\n${code}\n`)
    lab.project.load({ edits: [], sources: {} })
    await lab.project.model()
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Text', nth), changes: { '/fontSize': 'text-20' } })
    return lab.code(PAGE).match(/style: (.*)\)/)[1]
  }
  assert.equal(await change(`extension Loud on Text {\n  Text get loud => Text('а', style: style);\n}`), '(style ?? const TextStyle()).copyWith(fontSize: 20)')
  assert.equal(await change(`abstract class Said extends StatelessWidget {\n  const Said({super.key, this.style});\n  final TextStyle? style;\n}\n\nclass Loud extends Said {\n  const Loud({super.key, super.style});\n  @override\n  Widget build(BuildContext context) => Text('а', style: style);\n}`), '(style ?? const TextStyle()).copyWith(fontSize: 20)')
  // A name that the file has itself is meant before one of the other class.
  assert.equal(await change(`const style = TextStyle(fontSize: 12);\n\nextension Loud on Text {\n  Text get loud => Text('а', style: style);\n}`), 'style.copyWith(fontSize: 20)')
})

/** A theme the way FlutterFlow writes it. Its older projects take the letters by their name, and the newer ones are told a style that has them. */
const flowTheme = (more) => `import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

abstract class FlowTheme {
  static FlowTheme of(BuildContext context) => LightTheme();

  late Color primary;
  String get bodyMediumFamily => letters.bodyMediumFamily;
  TextStyle get bodyMedium => letters.bodyMedium;
  String get titleSmallFamily => letters.titleSmallFamily;
  TextStyle get titleSmall => letters.titleSmall;
  Letters get letters => Letters(this);
${more.names}}

class LightTheme extends FlowTheme {
  late Color primary = const Color(0xFF4B39EF);
}

class Letters {
  Letters(this.theme);
  final FlowTheme theme;
  String get bodyMediumFamily => 'Inter';
  TextStyle get bodyMedium => GoogleFonts.inter(color: theme.primary, fontSize: 14);
  String get titleSmallFamily => 'Outfit';
  TextStyle get titleSmall => GoogleFonts.outfit(color: theme.primary, fontSize: 16);
}

extension StyleHelper on TextStyle {
  TextStyle override({${more.told}}) => ${more.gives};
}
`
const NEW = flowTheme({
  names: `  bool get bodyMediumIsCustom => false;\n  bool get titleSmallIsCustom => false;\n`,
  told: 'TextStyle? font, String? fontFamily, Color? color, double? fontSize, FontWeight? fontWeight, double? letterSpacing, FontStyle? fontStyle, bool useGoogleFonts = false, TextDecoration? decoration, double? lineHeight, String? package',
  gives: 'copyWith(fontFamily: fontFamily, color: color, fontSize: fontSize, fontWeight: fontWeight, height: lineHeight)',
})
const OLD = flowTheme({
  names: '',
  told: 'String? fontFamily, Color? color, double? fontSize, FontWeight? fontWeight, double? letterSpacing, FontStyle? fontStyle, bool useGoogleFonts = true, TextDecoration? decoration, double? lineHeight',
  gives: 'useGoogleFonts ? GoogleFonts.getFont(fontFamily!, fontSize: fontSize ?? this.fontSize, height: lineHeight) : copyWith(fontFamily: fontFamily)',
})
const BODY = 'FlowTheme.of(context).bodyMedium'
const TITLE = 'FlowTheme.of(context).titleSmall'

test('стиль темы из FlutterFlow меняется вместе со своим шрифтом', async () => {
  const lab = await shop({ 'lib/theme/flow.dart': NEW })
  const { look, change } = talker(lab, { imports: `import 'package:google_fonts/google_fonts.dart';\nimport 'theme/flow.dart';\n` })
  const full = `${BODY}.override(font: GoogleFonts.inter(fontWeight: ${BODY}.fontWeight, fontStyle: ${BODY}.fontStyle), color: FlowTheme.of(context).primary, letterSpacing: 0.0, fontWeight: ${BODY}.fontWeight, fontStyle: ${BODY}.fontStyle, lineHeight: 1.4)`
  // What is the same as in the style below is no change of it.
  assert.equal((await look(full)).classes, 'textstyle-FlowTheme.bodyMedium text-FlowTheme.primary leading-1.4 tracking-[0px]')
  for (const [style, changes, after] of [
    [full, { '/weight': 'font-bold' }, full.replaceAll(`fontWeight: ${BODY}.fontWeight`, 'fontWeight: FontWeight.bold')],
    [full.replaceAll(`fontWeight: ${BODY}.fontWeight`, 'fontWeight: FontWeight.bold'), { '/weight': null }, full.replace(`letterSpacing: 0.0, fontWeight: ${BODY}.fontWeight`, 'letterSpacing: 0.0')],
    [full, { '/fontSize': 'text-20' }, full.replace('lineHeight: 1.4', 'lineHeight: 1.4, fontSize: 20')],
    [full, { '/leading': 'leading-1.5' }, full.replace('1.4', '1.5')],
    // Another style brings letters of its own.
    [full, { '/typo': 'textstyle-FlowTheme.titleSmall' }, `${TITLE}.override(color: FlowTheme.of(context).primary, letterSpacing: 0.0, fontWeight: ${TITLE}.fontWeight, fontStyle: ${TITLE}.fontStyle, lineHeight: 1.4)`],
    // Without a word about the letters nobody would bring those of another weight.
    [BODY, { '/weight': 'font-bold' }, `${BODY}.override(fontFamily: ${BODY}Family, useGoogleFonts: !${BODY}IsCustom, fontWeight: FontWeight.bold)`],
    [BODY, { '/weight': 'font-bold', '/fontSize': 'text-20' }, `${BODY}.override(fontFamily: ${BODY}Family, useGoogleFonts: !${BODY}IsCustom, fontWeight: FontWeight.bold, fontSize: 20)`],
    [`${BODY}.copyWith(fontSize: 20)`, { '/weight': 'font-bold' }, `${BODY}.override(fontFamily: ${BODY}Family, useGoogleFonts: !${BODY}IsCustom, fontWeight: FontWeight.bold).copyWith(fontSize: 20)`],
    [`${BODY}.override(fontSize: 20)`, { '/weight': 'font-bold' }, `${BODY}.override(fontSize: 20, fontFamily: ${BODY}Family, useGoogleFonts: !${BODY}IsCustom, fontWeight: FontWeight.bold)`],
    [BODY, { '/fontSize': 'text-20' }, `${BODY}.copyWith(fontSize: 20)`],
    [`${BODY}.override(fontFamily: ${BODY}Family, useGoogleFonts: !${BODY}IsCustom, fontWeight: FontWeight.bold)`, { '/typo': 'textstyle-FlowTheme.titleSmall' }, `${TITLE}.override(fontFamily: ${TITLE}Family, useGoogleFonts: !${TITLE}IsCustom, fontWeight: FontWeight.bold)`],
    // The weight that has been chosen stays, and brings the letters of the new style.
    [`${BODY}.override(font: GoogleFonts.inter(fontWeight: FontWeight.bold), color: Colors.red, fontWeight: FontWeight.bold)`, { '/typo': 'textstyle-FlowTheme.titleSmall' }, `${TITLE}.override(fontFamily: ${TITLE}Family, useGoogleFonts: !${TITLE}IsCustom, color: Colors.red, fontWeight: FontWeight.bold)`],
    [`${BODY}.override(font: GoogleFonts.inter(fontWeight: ${BODY}.fontWeight), fontWeight: ${BODY}.fontWeight)`, { '/weight': 'font-bold', '/typo': 'textstyle-FlowTheme.titleSmall' }, `${TITLE}.override(fontWeight: FontWeight.bold, fontFamily: ${TITLE}Family, useGoogleFonts: !${TITLE}IsCustom)`],
  ]) assert.equal(await change(style, changes), after, `${style} ${JSON.stringify(changes)}`)
})

test('и в проекте постарше, где шрифт назван по имени', async () => {
  const lab = await shop({ 'lib/theme/flow.dart': OLD })
  const { look, change } = talker(lab, { imports: `import 'package:google_fonts/google_fonts.dart';\nimport 'theme/flow.dart';\n` })
  const own = `${BODY}.override(fontFamily: 'Inter', color: FlowTheme.of(context).primary, fontSize: 16.0)`
  assert.equal((await look(own)).classes, 'textstyle-FlowTheme.bodyMedium text-16 text-FlowTheme.primary')
  for (const [style, changes, after] of [
    [own, { '/weight': 'font-bold' }, own.replace('16.0', '16.0, fontWeight: FontWeight.bold')],
    [own, { '/typo': 'textstyle-FlowTheme.titleSmall' }, own.replace(BODY, TITLE).replace(`'Inter'`, `${TITLE}Family`)],
    [`${BODY}.override(fontFamily: ${BODY}Family, fontSize: 16.0)`, { '/typo': 'textstyle-FlowTheme.titleSmall' }, `${TITLE}.override(fontFamily: ${TITLE}Family, fontSize: 16.0)`],
    [BODY, { '/weight': 'font-bold' }, `${BODY}.override(fontFamily: ${BODY}Family, useGoogleFonts: GoogleFonts.asMap().containsKey(${BODY}Family), fontWeight: FontWeight.bold)`],
  ]) assert.equal(await change(style, changes), after, `${style} ${JSON.stringify(changes)}`)
})
