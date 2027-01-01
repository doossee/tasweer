// How round the cards, the buttons and the fields of a whole app of Flutter are: where the panel finds that, and what comes into the code when a person makes them rounder.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shop } from './flutter.js'

const [MAIN, SIZES] = ['lib/main.dart', 'lib/theme/sizes.dart']
/** The file that the app starts from. `told` is what the call of the app is told of its themes, and `before` stands over it. */
const app = (told, before = '', imports = '') => `import 'package:flutter/material.dart';
${imports}
import 'pages/home_page.dart';
import 'theme/colors.dart';

void main() => runApp(const ShopApp());
${before}
class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(${told}${told.startsWith('\n') ? ',\n      home: const HomePage(),\n    ' : ', home: const HomePage()'});
  }
}
`
const THEME = 'ShopApp > build > return > theme'
const themed = (told, before) => app(`theme: ThemeData(${told})`, before)
/** A theme of an app that stands in lines of its own, as most do. */
const lined = (...lines) => app(`\n      theme: ThemeData(${lines.map((line) => `\n        ${line},`).join('')}\n      )`)
const cards = (shape, before) => themed(`cardTheme: const CardThemeData(shape: ${shape})`, before)
const rounded = (size) => `RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(${size})))`
const radii = (body) => `\nabstract final class AppRadius {\n  ${body}\n}\n`

/** A project with such a file. */
async function opened(files) {
  const lab = await shop(typeof files === 'string' ? { [MAIN]: files } : files)
  const shapeOf = async (name) => (await lab.project.model()).skin.shapes.flatMap((one) => [one, ...(one.parts ?? [])]).find((one) => one.name === name)
  return Object.assign(lab, {
    /** `rounded-16 = AppRadius.card, main.dart: AppRadius > card` */
    async of(name, theme) {
      const value = Object.entries((await shapeOf(name))?.values ?? {}).find(([id]) => !theme || id === theme)?.[1]
      if (!value) return null
      const said = value.busy.length ? 'the code' : value.isMixed ? 'mixed' : value.isMade ? `Flutter ${value.usual}` : value.classes
      return `${said}${value.of ? ` = ${value.of}` : ''}, ${value.at.map(({ file, way }) => `${file.slice(4)}: ${way.join(' > ')}`).join(' и ')}`
    },
    /** As the panel does it: in all places at once. */
    async round(name, util, { theme } = {}) {
      const { values } = await shapeOf(name)
      const [first, ...also] = values[theme ?? Object.keys(values)[0]].at.map(({ file, way }) => ({ file, way }))
      return lab.project.stage({ type: 'style', ...first, changes: { '/radius': util }, name, ...(also.length && { also }) }, 'скругление')
    },
    /** The lines of the code that were not there before. */
    fresh(before, file = MAIN) {
      const old = before.split('\n')
      return lab.code(file).split('\n').filter((line) => !old.includes(line)).join('\n')
    },
  })
}

test('скругление стоит там, где код о нём говорит', async () => {
  const field = (told) => themed(`inputDecorationTheme: const InputDecorationTheme(${told})`)
  const border = (size) => `OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(${size})))`
  const cases = [
    ['cardTheme', cards(rounded(16)), `rounded-16, main.dart: ${THEME} > cardTheme > shape`],
    ['cardTheme', cards('StadiumBorder(side: BorderSide(width: 2))'), `rounded-full, main.dart: ${THEME} > cardTheme > shape`],
    ['cardTheme', cards('RoundedRectangleBorder(side: BorderSide(width: 2))'), `rounded-0, main.dart: ${THEME} > cardTheme > shape`],
    // A size that has a name for that is changed where it stands, and then it is another one everywhere.
    ['cardTheme', cards(rounded('AppRadius.card'), radii('static const double card = 16;')), 'rounded-16 = AppRadius.card, main.dart: AppRadius > card'],
    ['cardTheme', cards('AppRadius.card', radii(`static const card = ${rounded(16)};`)), 'rounded-16 = AppRadius.card, main.dart: AppRadius > card'],
    // A number for anything is none of a card: the whole app is not to change with it.
    ['cardTheme', cards(rounded('Dimens.twelve'), '\nabstract final class Dimens {\n  static const double twelve = 12;\n}\n'), `rounded-12, main.dart: ${THEME} > cardTheme > shape`],
    ['cardTheme', themed('cardTheme: cardsOf(16)', `\nCardThemeData cardsOf(double size) => CardThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(size)));\n`), `rounded-16, main.dart: ${THEME} > cardTheme > told`],
    ['cardTheme', themed('cardTheme: CardThemeData(shape: shapeOf(Theme.of(context)))', '\nShapeBorder shapeOf(ThemeData theme) => theme.cardTheme.shape!;\n'), 'the code, main.dart: shapeOf'],
    ['inputDecorationTheme', field(`border: ${border(8)}, focusedBorder: ${border(8)}`), `rounded-8, main.dart: ${THEME} > inputDecorationTheme > border и main.dart: ${THEME} > inputDecorationTheme > focusedBorder`],
    // A state that somebody has made otherwise stays so.
    ['inputDecorationTheme', field(`border: ${border(8)}, focusedBorder: ${border(20)}`), `rounded-8, main.dart: ${THEME} > inputDecorationTheme > border`],
    ['inputDecorationTheme', field('border: UnderlineInputBorder()'), null],
    ['buttons', themed(`filledButtonTheme: FilledButtonThemeData(style: ButtonStyle(shape: WidgetStateProperty.all(const ${rounded(8)}))), outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(shape: const ${rounded(8)}))`), `rounded-8, main.dart: ${THEME} > filledButtonTheme > style > shape и main.dart: ${THEME} > outlinedButtonTheme > style > shape`],
    ['buttons', themed(`filledButtonTheme: const FilledButtonThemeData(style: ButtonStyle(shape: WidgetStatePropertyAll(${rounded(8)}))), outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(shape: const StadiumBorder()))`), `mixed, main.dart: ${THEME} > filledButtonTheme > style > shape и main.dart: ${THEME} > outlinedButtonTheme > style > shape`],
  ]
  for (const [name, code, title] of cases) assert.equal(await (await opened(code)).of(name), title, code)
})

test('о чём тема молчит, то скругляет сам Flutter, пока такие блоки в приложении есть', async () => {
  const page = (body) => ({ 'lib/pages/cart_page.dart': `import 'package:flutter/material.dart';\n\nclass CartPage extends StatelessWidget {\n  const CartPage({super.key});\n\n  @override\n  Widget build(BuildContext context) {\n    return ${body};\n  }\n}\n` })
  const seed = themed('colorSchemeSeed: AppColors.brand')
  const card = `main.dart: ${THEME} > cardTheme > shape`
  const cases = [
    ['buttons', { [MAIN]: seed }, `Flutter full, main.dart: ${THEME} > filledButtonTheme > style > shape`],
    ['buttons', { [MAIN]: themed('useMaterial3: false') }, `Flutter 4, main.dart: ${THEME} > filledButtonTheme > style > shape`],
    ['cardTheme', { [MAIN]: seed }, null],
    ['cardTheme', { [MAIN]: seed, ...page("const Card(child: Text('Хлеб'))") }, `Flutter 12, ${card}`],
    ['cardTheme', { [MAIN]: themed('cardTheme: const CardThemeData(elevation: 0)'), ...page("const Card(child: Text('Хлеб'))") }, `Flutter 12, ${card}`],
    ['cardTheme', { [MAIN]: app("title: 'Лавка'"), ...page("const Card(child: Text('Хлеб'))") }, `Flutter 12, ${card}`],
    // Its line is a part of its form, and a theme would take the line away with the form.
    ['cardTheme', { [MAIN]: seed, ...page("const Card.outlined(child: Text('Хлеб'))") }, null],
  ]
  for (const [name, files, title] of cases) assert.equal(await (await opened(files)).of(name), title, files[MAIN])
})

test('кнопки всех видов вместе: меняются и те, о которых тема молчала, а у кого скругление своё, тот не в счёт', async () => {
  const page = (style = '') => ({ 'lib/pages/cart_page.dart': `import 'package:flutter/material.dart';\n\nclass CartPage extends StatelessWidget {\n  const CartPage({super.key});\n\n  @override\n  Widget build(BuildContext context) {\n    return Column(children: [OutlinedButton(onPressed: () {}, ${style}child: const Text('Назад')), const TextField()]);\n  }\n}\n` })
  const filled = `filledButtonTheme: const FilledButtonThemeData(style: ButtonStyle(shape: WidgetStatePropertyAll(${rounded(8)})))`
  const [one, other] = ['filled', 'outlined'].map((kind) => `main.dart: ${THEME} > ${kind}ButtonTheme > style > shape`)
  const lab = await opened({ [MAIN]: lined(filled), ...page() })
  assert.equal(await lab.of('buttons'), `mixed, ${one} и ${other}`)
  assert.equal(await lab.of('filledButtonTheme'), `rounded-8, ${one}`)
  assert.equal(await lab.of('outlinedButtonTheme'), `Flutter full, ${other}`)
  const { shapes } = (await lab.project.model()).skin
  assert.deepEqual(shapes.map(({ name, tags, parts }) => [name, tags, parts?.map((part) => part.tags)]), [['buttons', ['FilledButton', 'OutlinedButton'], [['FilledButton'], ['OutlinedButton']]]])
  // A field goes by the theme only where that gives it an outline.
  const outline = `inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(8))))`
  const fields = (await (await opened({ [MAIN]: lined(filled, outline), ...page() })).project.model()).skin.shapes.find(({ name }) => name === 'inputDecorationTheme')
  assert.deepEqual(fields.tags, ['TextField'])
  // One kind gets what it is asked for, and all of them together too.
  await lab.round('outlinedButtonTheme', 'rounded-full')
  assert.match(lab.code(MAIN), /\n {8}outlinedButtonTheme: OutlinedButtonThemeData\(\n {10}style: OutlinedButton\.styleFrom\(\n {12}shape: const StadiumBorder\(\),\n/)
  await lab.round('buttons', 'rounded-12')
  assert.equal(await lab.of('buttons'), `rounded-12, ${one} и ${other}`)
  // Here the other ones say it themselves.
  const own = await opened({ [MAIN]: lined(filled), ...page(`style: OutlinedButton.styleFrom(shape: const ${rounded(4)}), `) })
  assert.equal(await own.of('buttons'), `rounded-8, ${one}`)
})

test('меняется само число, а форма, линия вокруг и остальные строки остаются', async () => {
  const cases = [
    ['cardTheme', cards(rounded(16)), 'rounded-20', `    return MaterialApp(theme: ThemeData(cardTheme: const CardThemeData(shape: ${rounded(20)})), home: const HomePage());`],
    ['cardTheme', cards(rounded(16)), 'rounded-full', `    return MaterialApp(theme: ThemeData(cardTheme: const CardThemeData(shape: ${rounded(999)})), home: const HomePage());`],
    ['cardTheme', cards('StadiumBorder(side: BorderSide(width: 2))'), 'rounded-20', '    return MaterialApp(theme: ThemeData(cardTheme: const CardThemeData(shape: RoundedRectangleBorder(side: BorderSide(width: 2), borderRadius: BorderRadius.all(Radius.circular(20))))), home: const HomePage());'],
    ['cardTheme', cards('RoundedRectangleBorder(borderRadius: BorderRadius.zero)'), 'rounded-20', `    return MaterialApp(theme: ThemeData(cardTheme: const CardThemeData(shape: ${rounded(20)})), home: const HomePage());`],
    ['cardTheme', cards(rounded('Dimens.twelve'), '\nabstract final class Dimens {\n  static const double twelve = 12;\n}\n'), 'rounded-20', `    return MaterialApp(theme: ThemeData(cardTheme: const CardThemeData(shape: ${rounded(20)})), home: const HomePage());`],
    ['cardTheme', cards('RoundedRectangleBorder(borderRadius: BorderRadius.only(topLeft: Radius.circular(16), topRight: Radius.circular(16)))'), 'rounded-20', '    return MaterialApp(theme: ThemeData(cardTheme: const CardThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.only(topLeft: Radius.circular(20), topRight: Radius.circular(20))))), home: const HomePage());'],
    ['cardTheme', cards(rounded('AppRadius.card'), radii('static const double card = 16; // as on the drawing')), 'rounded-20', '  static const double card = 20; // as on the drawing'],
    // Many buttons, one look.
    ['buttons', lined(`filledButtonTheme: const FilledButtonThemeData(style: ButtonStyle(shape: WidgetStatePropertyAll(${rounded(8)})))`, 'outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(shape: const StadiumBorder()))'), 'rounded-12', `        filledButtonTheme: const FilledButtonThemeData(style: ButtonStyle(shape: WidgetStatePropertyAll(${rounded(12)}))),\n        outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(shape: const ${rounded(12)})),`],
  ]
  for (const [name, code, util, lines] of cases) {
    const lab = await opened(code)
    await lab.round(name, util)
    assert.equal(lab.fresh(code), lines, code)
    assert.match(await lab.of(name), new RegExp(`^${util}\\b`))
  }
})

test('новое скругление приходит в тему: своё место у каждой вещи', async () => {
  const sheet = 'void ask(BuildContext context) => showModalBottomSheet<void>(context: context, builder: (context) => const CartPage());'
  const cases = [
    ['buttons', lined('colorSchemeSeed: AppColors.brand'), 'rounded-12', '        filledButtonTheme: FilledButtonThemeData(\n          style: FilledButton.styleFrom(\n            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),\n          ),\n        ),'],
    ['buttons', lined('colorSchemeSeed: AppColors.brand'), 'rounded-full', '        filledButtonTheme: FilledButtonThemeData(\n          style: FilledButton.styleFrom(\n            shape: const StadiumBorder(),\n          ),\n        ),'],
    ['buttons', lined('filledButtonTheme: const FilledButtonThemeData(\n          style: ButtonStyle(\n            elevation: WidgetStatePropertyAll(0),\n          ),\n        )'), 'rounded-12', `            shape: WidgetStatePropertyAll(${rounded(12)}),`],
    // A sheet comes from below and is round only at its top.
    ['bottomSheetTheme', { [MAIN]: lined('colorSchemeSeed: AppColors.brand'), 'lib/pages/ask.dart': `import 'package:flutter/material.dart';\nimport 'cart_page.dart';\n\n${sheet}\n` }, 'rounded-16', '        bottomSheetTheme: const BottomSheetThemeData(\n          shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(16))),\n        ),'],
  ]
  for (const [name, files, util, lines] of cases) {
    const lab = await opened(files)
    await lab.round(name, util)
    assert.equal(lab.fresh(files[MAIN] ?? files), lines)
    assert.match(await lab.of(name), new RegExp(`^${util}\\b`))
  }
})

test('скругление с именем в другом файле: о новом знают все, кто на него смотрит', async () => {
  const sizes = "abstract final class AppRadius {\n  static const double card = 16;\n  static const double field = 8;\n}\n"
  const lab = await opened({ [SIZES]: sizes, [MAIN]: cards(rounded('AppRadius.card')).replace("import 'theme/colors.dart';\n", "import 'theme/colors.dart';\nimport 'theme/sizes.dart';\n") })
  assert.equal(await lab.of('cardTheme'), 'rounded-16 = AppRadius.card, theme/sizes.dart: AppRadius > card')
  await lab.round('cardTheme', 'rounded-20')
  await lab.round('cardTheme', 'rounded-24')
  assert.equal(lab.fresh(sizes, SIZES), '  static const double card = 24;')
  // One step of the person is one edit, and it knows what was there.
  assert.deepEqual(lab.project.edits.map(({ changes, was }) => [changes['/radius'], was]), [['rounded-24', 'rounded-16']])
  assert.equal(await lab.of('cardTheme'), 'rounded-24 = AppRadius.card, theme/sizes.dart: AppRadius > card')
  assert.equal(await lab.of('AppRadius.card'), 'rounded-24, theme/sizes.dart: AppRadius > card')
  assert.equal(lab.project.constants().sizes.radius['AppRadius.card'], 24)
  // As it was: nothing is left of the edit.
  await lab.round('cardTheme', 'rounded-16')
  assert.equal(lab.project.edits.length, 0)
})

test('чего правка не знает, того она не трогает', async () => {
  const states = themed('filledButtonTheme: FilledButtonThemeData(style: ButtonStyle(shape: WidgetStateProperty.resolveWith((states) => shapeFor(states))))', '\nShapeBorder shapeFor(Set<WidgetState> states) => const StadiumBorder();\n')
  const lab = await opened(states)
  assert.match(await lab.of('buttons'), /^the code/)
  await assert.rejects(lab.round('buttons', 'rounded-12'), /Каким здесь быть скруглению, решает код/)
  assert.equal(lab.code(MAIN), states)
  // One corner goes by the width of the screen, and the other is the one that is asked for.
  const wide = themed('cardTheme: CardThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.only(topLeft: const Radius.circular(16), topRight: Radius.circular(MediaQuery.sizeOf(context).width > 600 ? 8 : 4))))')
  const other = await opened(wide)
  await other.round('cardTheme', 'rounded-20')
  assert.match(other.code(MAIN), /topLeft: const Radius\.circular\(20\), topRight: Radius\.circular\(MediaQuery\.sizeOf\(context\)\.width > 600 \? 8 : 4\)/)
})
