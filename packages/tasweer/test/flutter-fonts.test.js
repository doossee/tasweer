// The fonts of a whole app of Flutter: where its code names them, and how another one comes into all of it, with its files.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { SCRIPTS, scriptsIn, scriptsOf } from '../src/flutter/alphabets.js'
import { facesFor, families, fileOf } from '../src/flutter/google.js'
import { deskFor, shop } from './flutter.js'
import { fontWith, lettersOf, standInGoogle } from './google.js'

const MAIN = 'lib/main.dart'
const GOOGLE = "import 'package:google_fonts/google_fonts.dart';\n"
/** The file that the app starts from. `told` is what the call of the app is told, `before` stands over it, and `page` is what the first page shows. */
const app = (told, { before = '', imports = '', page = "const Text('Чай')" } = {}) => `import 'package:flutter/material.dart';
${imports}
void main() => runApp(const ShopApp());
${before}
class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(${told}${told ? ', ' : ''}home: const HomePage());
  }
}

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return ${page};
  }
}
`
const pubspec = (fonts = '') => `name: shop
publish_to: none

environment:
  sdk: ^3.8.0

dependencies:
  flutter:
    sdk: flutter

flutter:
  uses-material-design: true
${fonts}`
const MINE = `
  fonts:
    - family: Mine
      fonts:
        - asset: fonts/Mine-Regular.ttf
`

const OTHERS = ['pages/cart_page', 'pages/home_page', 'theme/colors', 'widgets/app_badge', 'widgets/app_button', 'widgets/product_card'].map((name) => [`lib/${name}.dart`, null])
/** A project with such a file, and with none of the other ones of the shop. */
async function opened(files) {
  const lab = await shop({ ...Object.fromEntries(OTHERS), ...(typeof files === 'string' ? { [MAIN]: files } : files) })
  await lab.project.model()
  return Object.assign(lab, {
    /** `*phone: main.dart ShopApp > build; Inter [GoogleFonts]: …`: with a star before those of a theme. */
    fonts: () => lab.project.fonts().map(({ name, isMain, library, places }) => `${isMain ? '*' : ''}${name ?? 'phone'}${library ? ` [${library.name}]` : ''}: ${places.map(({ way }) => way.join(' > ')).join(' и ')}`),
    /** What the panel is told of them. */
    told: async () => (await lab.project.model()).skin.fonts,
    turn: (was, value) => lab.project.stage({ type: 'font', was, value }, 'шрифт'),
    /** The lines of a file that were not there before. */
    fresh(before, file = MAIN) {
      const old = before.split('\n')
      return lab.code(file).split('\n').filter((line) => !old.includes(line)).map((line) => line.trim()).join('\n')
    },
    edits: () => lab.project.edits.map(({ type, file, quiet }) => `${type} ${file}${quiet ? '' : ' !'}`),
  })
}
const HOME = 'HomePage > build > return'
const THEME = 'ShopApp > build > return > theme'

test('шрифт находится везде, где его называет код', async () => {
  const styled = (style, more = {}) => app("theme: ThemeData(fontFamily: 'Mine')", { page: `Text('Чай', style: ${style})`, ...more })
  const cases = [
    [styled("const TextStyle(fontFamily: 'Poppins')"), `Poppins: ${HOME} > style > fontFamily`],
    [styled('const TextStyle(fontFamily: kTitleFont)', { before: "const kTitleFont = 'Poppins';" }), 'Poppins: kTitleFont'],
    [styled('const TextStyle(fontFamily: AppFonts.title)', { before: "abstract final class AppFonts {\n  static const title = 'Poppins';\n}" }), 'Poppins: AppFonts > title'],
    [styled('GoogleFonts.inter(fontSize: 20)', { imports: GOOGLE }), `Inter [GoogleFonts]: ${HOME} > style`],
    [styled("GoogleFonts.getFont('Inter', fontSize: 20)", { imports: GOOGLE }), `Inter [GoogleFonts]: ${HOME} > style > told`],
    [styled("Theme.of(context).textTheme.bodyLarge!.copyWith(fontFamily: 'Poppins')"), `Poppins: ${HOME} > style > fontFamily`],
    [styled("TextStyle(fontFamily: isBig ? 'Poppins' : 'Lora')", { before: 'const isBig = true;' }), `Poppins: ${HOME} > style > fontFamily > yes`, `Lora: ${HOME} > style > fontFamily > no`],
  ]
  for (const [code, ...rest] of cases) assert.deepEqual((await opened(code)).fonts(), [`*Mine: ${THEME} > fontFamily`, ...rest], code)
})

test('буквы значков, шрифты пакетов и слова, которые не шрифт, не считаются', async () => {
  const lab = await opened(app("theme: ThemeData(fontFamily: 'Mine')", {
    before: "const IconData cup = IconData(0xe800, fontFamily: 'TeaIcons');\nconst fontSize = 'big';\nconst fontPath = 'fonts/Mine.ttf';\nconst family = 'Inter';",
    page: "const Column(children: [Icon(cup), Text('Чай', style: TextStyle(fontFamily: 'Muller', package: 'brand'))])",
  }))
  // `family` says it of a name that is a font. Of any other word it says nothing.
  assert.deepEqual(lab.fonts(), [`*Mine: ${THEME} > fontFamily`, 'Inter: family'])
  assert.deepEqual((await opened(app('', { before: "const family = 'Ивановы';" }))).fonts(), [`*phone: ${THEME} > fontFamily`])
})

test('где шрифт не назван, там буквы телефона: в теме и в стилях, которые стоят сами за себя', async () => {
  const cases = [
    [app(''), `*phone: ${THEME} > fontFamily`],
    [app('theme: ThemeData(useMaterial3: true)'), `*phone: ${THEME} > fontFamily`],
    [app('theme: ThemeData.dark().copyWith(useMaterial3: true)'), `*phone: ${THEME} > of > fontFamily`],
    [app("theme: ThemeData(fontFamily: 'Mine')", { page: "RichText(text: const TextSpan(text: 'Чай'))" }), `*Mine: ${THEME} > fontFamily`, `phone: ${HOME} > text > style > fontFamily`],
    [app("theme: ThemeData(fontFamily: 'Mine')", { page: 'AppBar(titleTextStyle: const TextStyle(fontSize: 20))' }), `*Mine: ${THEME} > fontFamily`, `phone: ${HOME} > titleTextStyle > fontFamily`],
    // These are laid over the usual ones, and have their letters.
    [app("theme: ThemeData(fontFamily: 'Mine')", { page: "const Text('Чай', style: TextStyle(fontSize: 20))" }), `*Mine: ${THEME} > fontFamily`],
    // So has one that is made out of another.
    [app("theme: ThemeData(fontFamily: 'Mine')", { page: 'AppBar(titleTextStyle: Theme.of(context).textTheme.titleLarge!.copyWith(fontSize: 20))' }), `*Mine: ${THEME} > fontFamily`],
    [app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme())', { imports: GOOGLE }), `*Inter [GoogleFonts]: ${THEME} > textTheme`],
  ]
  for (const [code, ...fonts] of cases) assert.deepEqual((await opened(code)).fonts(), fonts, code)
})

test('другой шрифт встаёт на место прежнего во всех его местах, и ничего больше в коде не меняется', async () => {
  const cases = [
    ["theme: ThemeData(fontFamily: 'Poppins')", {}, 'Poppins', 'Inter', "return MaterialApp(theme: ThemeData(fontFamily: 'Inter'), home: const HomePage());"],
    ['theme: ThemeData(fontFamily: kFont)', { before: 'const kFont = "Poppins";' }, 'Poppins', 'Inter', 'const kFont = "Inter";'],
    ['', { page: "Text('Чай', style: GoogleFonts.inter(fontSize: 20))", imports: GOOGLE }, 'Inter', 'Plus Jakarta Sans', "return Text('Чай', style: GoogleFonts.plusJakartaSans(fontSize: 20));"],
    ['theme: ThemeData(textTheme: GoogleFonts.interTextTheme())', { imports: GOOGLE }, 'Inter', 'Plus Jakarta Sans', 'return MaterialApp(theme: ThemeData(textTheme: GoogleFonts.plusJakartaSansTextTheme()), home: const HomePage());'],
    ['', { page: "Text('Чай', style: GoogleFonts.getFont('Inter'))", imports: GOOGLE }, 'Inter', 'Outfit', "return Text('Чай', style: GoogleFonts.getFont('Outfit'));"],
    ["theme: ThemeData(fontFamily: 'Poppins')", { page: "const Text('Poppins', style: TextStyle(fontFamily: 'Poppins'))" }, 'Poppins', 'Inter', "return MaterialApp(theme: ThemeData(fontFamily: 'Inter'), home: const HomePage());\nreturn const Text('Poppins', style: TextStyle(fontFamily: 'Inter'));"],
  ]
  for (const [told, more, was, value, fresh] of cases) {
    const before = app(told, more)
    const lab = await opened({ [MAIN]: before, 'pubspec.yaml': pubspec(`\n  fonts:\n    - family: ${value}\n      fonts:\n        - asset: fonts/some.ttf\n`) })
    await lab.turn(was, value)
    assert.equal(lab.fresh(before), fresh)
    assert.equal(lab.fonts().filter((one) => one.includes(was)).length, 0)
  }
})

test('шрифт, которого код не называл, приходит в тему и в стили, которые стоят сами за себя', async (t) => {
  await standInGoogle(t)
  const cases = [
    [app(''), "return MaterialApp(theme: ThemeData(fontFamily: 'Lobster'), home: const HomePage());"],
    [app('theme: ThemeData(useMaterial3: true)'), "return MaterialApp(theme: ThemeData(useMaterial3: true, fontFamily: 'Lobster'), home: const HomePage());"],
    [app('theme: ThemeData.dark()'), "return MaterialApp(theme: ThemeData(\nbrightness: Brightness.dark,\nfontFamily: 'Lobster',\n), home: const HomePage());"],
    [app('', { page: "RichText(text: const TextSpan(text: 'Чай'))" }), "return MaterialApp(theme: ThemeData(fontFamily: 'Lobster'), home: const HomePage());\nreturn RichText(text: const TextSpan(text: 'Чай', style: TextStyle(fontFamily: 'Lobster')));"],
    [app('', { page: "RichText(text: const TextSpan(text: 'Чай', style: TextStyle(fontSize: 20)))" }), "return MaterialApp(theme: ThemeData(fontFamily: 'Lobster'), home: const HomePage());\nreturn RichText(text: const TextSpan(text: 'Чай', style: TextStyle(fontSize: 20, fontFamily: 'Lobster')));"],
  ]
  for (const [before, fresh] of cases) {
    const lab = await opened(before)
    await lab.turn(null, 'Lobster')
    assert.equal(lab.fresh(before), fresh, before)
    assert.deepEqual(lab.fonts().map((one) => one.split(':')[0]), ['*Lobster'])
  }
})

test('файлы шрифта приходят в проект вместе с ним, и всё это одна правка', async (t) => {
  const { asked } = await standInGoogle(t)
  const lab = await opened({ [MAIN]: app('', { page: "const Text('Чай', style: TextStyle(fontWeight: FontWeight.w600))" }), 'pubspec.yaml': pubspec() })
  const { project } = lab
  await lab.turn(null, 'Lobster')
  assert.deepEqual(lab.edits(), ['font lib/main.dart !', 'font pubspec.yaml', 'asset assets/fonts/Lobster-Regular.ttf', 'asset assets/fonts/Lobster-OFL.txt'])
  assert.equal(new Set(project.edits.map(({ pair }) => pair)).size, 1)
  assert.deepEqual(asked, ['Lobster 400'])
  assert.equal(lab.fresh(pubspec(), 'pubspec.yaml'), 'fonts:\n- family: Lobster\nfonts:\n- asset: assets/fonts/Lobster-Regular.ttf')
  assert.match(project.bytes('assets/fonts/Lobster-OFL.txt').toString(), /The terms of Lobster/)
  assert.equal(fs.existsSync(path.join(lab.root, 'assets')), false)
  // Of a font with more weights those come that Flutter has in its styles, and those that the code says.
  await lab.turn('Lobster', 'Inter')
  assert.deepEqual(asked.slice(1).sort(), ['Inter 400', 'Inter 500', 'Inter 600', 'Inter 700'])
  assert.equal(lab.fresh(pubspec(), 'pubspec.yaml'), 'fonts:\n- family: Inter\nfonts:\n- asset: assets/fonts/Inter-Regular.ttf\n- asset: assets/fonts/Inter-Medium.ttf\nweight: 500\n- asset: assets/fonts/Inter-SemiBold.ttf\nweight: 600\n- asset: assets/fonts/Inter-Bold.ttf\nweight: 700')
  // Nothing of the one before is left, and it is still one change.
  assert.equal(project.edits.some((edit) => JSON.stringify(edit).includes('Lobster')), false)
  assert.deepEqual(lab.edits().filter((one) => one.endsWith('!')), ['font lib/main.dart !'])
  await lab.turn('Inter', 'Lobster')
  assert.equal(asked.length, 5)
})

test('кто вернулся к первому шрифту, у того правок не остаётся', async (t) => {
  await standInGoogle(t)
  // Nobody has files of this one: neither the project nor Google.
  const code = app("theme: ThemeData(fontFamily: 'Mine')", { page: "const Text('Чай', style: TextStyle(fontFamily: 'Poppins'))" })
  const lab = await opened({ [MAIN]: code, 'pubspec.yaml': pubspec() })
  await lab.turn('Mine', 'Lobster')
  await lab.turn('Lobster', 'Inter')
  await lab.turn('Inter', 'Mine')
  assert.deepEqual(lab.project.edits, [])
  // Two fonts that have become one are two changes, and going back with both of them leaves the other one where it was.
  await lab.turn('Mine', 'Lobster')
  await lab.turn('Poppins', 'Lobster')
  assert.equal(lab.fonts().length, 1)
  await lab.turn('Lobster', 'Inter')
  assert.deepEqual(lab.fonts().map((one) => one.split(':')[0]), ['*Inter'])
  assert.deepEqual(lab.edits().filter((one) => one.endsWith('!')), ['font lib/main.dart !', 'font lib/main.dart !'])
  await assert.rejects(lab.turn('Inter', 'Mine'), /Шрифта Mine нет ни в проекте, ни в Google Fonts/)
  await assert.rejects(lab.turn('Lobster', 'Inter'), /Этого шрифта в коде уже нет/)
  assert.deepEqual(lab.fonts().map((one) => one.split(':')[0]), ['*Inter'])
})

test('файлы встают рядом с теми, что уже есть, а чужой файл с таким именем остаётся как был', async (t) => {
  await standInGoogle(t)
  const own = (family, file) => `\n  fonts:\n    - family: ${family}\n      fonts:\n        - asset: ${file}\n`
  const cases = [
    [own('Mine', 'res/type/Mine-Regular.ttf'), 'res/type/'],
    [own('Mine', 'res/type/Mine/Mine-Regular.ttf'), 'res/type/Lobster/'],
    [own('Mine Sans', 'res/type/mine_sans/regular.ttf'), 'res/type/lobster/'],
    [own('Icons', 'packages/icons/Icons.ttf'), 'assets/fonts/'],
  ]
  for (const [fonts, dir] of cases) {
    const lab = await opened({ [MAIN]: app("theme: ThemeData(fontFamily: 'Mine')"), 'pubspec.yaml': pubspec(fonts) })
    await lab.turn('Mine', 'Lobster')
    assert.deepEqual(lab.edits().filter((one) => one.startsWith('asset')), [`asset ${dir}Lobster-Regular.ttf`, `asset ${dir}Lobster-OFL.txt`], fonts)
  }
  const lab = await opened({ [MAIN]: app(''), 'pubspec.yaml': pubspec(), 'fonts/Lobster-Regular.ttf': 'mine' })
  await lab.turn(null, 'Lobster')
  assert.deepEqual(lab.edits().slice(2), ['asset fonts/Lobster-OFL.txt'])
  assert.match(lab.code('pubspec.yaml'), /asset: fonts\/Lobster-Regular\.ttf/)
})

test('для шрифта, файлы которого в проекте уже есть, ничего не скачивается', async (t) => {
  const { asked } = await standInGoogle(t)
  const lab = await opened({ [MAIN]: app(''), 'pubspec.yaml': pubspec(MINE) })
  await lab.turn(null, 'Mine')
  assert.deepEqual(lab.edits(), ['font lib/main.dart !'])
  assert.deepEqual(asked, [])
})

test('шрифту, который код называет, а проект не принёс, можно добавить файлы', async (t) => {
  await standInGoogle(t)
  const lab = await opened({ [MAIN]: app("theme: ThemeData(fontFamily: 'Lobster')", { page: "const Text('Чай', style: TextStyle(fontFamily: 'Mine'))" }), 'pubspec.yaml': pubspec() })
  assert.deepEqual(await lab.told(), [{ name: 'Lobster', isMain: true, isLacking: true, isKnown: true }, { name: 'Mine', isMain: false, isLacking: true, isKnown: false }])
  await lab.turn('Lobster', 'Lobster')
  assert.deepEqual(lab.edits(), ['font pubspec.yaml !', 'asset assets/fonts/Lobster-Regular.ttf', 'asset assets/fonts/Lobster-OFL.txt'])
  assert.deepEqual((await lab.told())[0], { name: 'Lobster', isMain: true })
})

test('из библиотеки шрифтов берутся только те, что в ней есть, и файлов для них не нужно', async (t) => {
  const { asked } = await standInGoogle(t)
  const before = app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme())', { imports: GOOGLE, page: "RichText(text: const TextSpan(text: 'Чай', style: TextStyle(fontSize: 20)))" })
  const lab = await opened({ [MAIN]: before, 'pubspec.yaml': pubspec() })
  await assert.rejects(lab.turn('Inter', 'Lobster'), /В установленной версии GoogleFonts нет шрифта Lobster/)
  await lab.turn('Inter', 'Plus Jakarta Sans')
  // A style that stands for itself gets its letters from there as well.
  await lab.turn(null, 'Outfit')
  assert.equal(lab.fresh(before), "return MaterialApp(theme: ThemeData(textTheme: GoogleFonts.plusJakartaSansTextTheme()), home: const HomePage());\nreturn RichText(text: TextSpan(text: 'Чай', style: GoogleFonts.outfit(fontSize: 20)));")
  assert.deepEqual(lab.edits(), ['font lib/main.dart !', 'font lib/main.dart !'])
  assert.deepEqual(asked, [])
})

test('библиотеке, которой нельзя скачивать шрифты, файлы кладутся к остальным её файлам', async (t) => {
  await standInGoogle(t)
  const assets = (...files) => `\n  assets:\n${files.map((file) => `    - ${file}\n`).join('')}`
  const code = app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme())', { imports: GOOGLE }).replace('main() =>', 'main() {\n  GoogleFonts.config.allowRuntimeFetching = false;\n ').replace("runApp(const ShopApp());", 'runApp(const ShopApp());\n}')
  const listed = pubspec(assets('assets/images/', 'assets/google_fonts/Inter-Regular.ttf'))
  const lab = await opened({ [MAIN]: code, 'pubspec.yaml': listed, 'assets/google_fonts/Inter-Regular.ttf': 'a font' })
  await lab.turn('Inter', 'Outfit')
  assert.deepEqual(lab.edits().slice(1), ['font pubspec.yaml', ...['Regular', 'Medium', 'Bold'].map((one) => `asset assets/google_fonts/Outfit-${one}.ttf`), 'asset assets/google_fonts/Outfit-OFL.txt'])
  assert.equal(lab.fresh(listed, 'pubspec.yaml'), ['Regular', 'Medium', 'Bold'].map((one) => `- assets/google_fonts/Outfit-${one}.ttf`).join('\n'))
  // A folder that is listed as a whole needs no line for each of them.
  const other = await opened({ [MAIN]: code, 'pubspec.yaml': pubspec(assets('google_fonts/')), 'google_fonts/Inter-Regular.ttf': 'a font' })
  await other.turn('Inter', 'Outfit')
  assert.equal(other.fresh(pubspec(assets('google_fonts/')), 'pubspec.yaml'), '')
  assert.ok(other.edits().includes('asset google_fonts/Outfit-Regular.ttf'))
})

/** What FlutterFlow makes: its styles get the name of a font, and a function asks the library for it. */
const flow = (usual) => `
extension on TextStyle {
  TextStyle override({String? fontFamily, double? fontSize, bool useGoogleFonts = ${usual}}) =>
      useGoogleFonts && fontFamily != null ? GoogleFonts.getFont(fontFamily, fontSize: fontSize) : copyWith(fontFamily: fontFamily, fontSize: fontSize);
}
`
test('имя, по которому шрифт спрашивают у библиотеки, файлов не требует', async (t) => {
  await standInGoogle(t)
  const lacks = async (usual, told, more = {}) => {
    const lab = await opened({ [MAIN]: app("theme: ThemeData(fontFamily: 'Mine')", { imports: GOOGLE, before: flow(usual), page: `Text('Чай', style: const TextStyle().override(${told}))` }), 'pubspec.yaml': pubspec(MINE), ...more })
    const { library, isLacking = false } = (await lab.told()).find(({ name }) => name === 'Inter')
    await lab.turn('Inter', 'Outfit')
    assert.equal(lab.edits().some((one) => one.startsWith('asset')), !library)
    return `${library ?? '-'} ${isLacking}`
  }
  assert.equal(await lacks(true, "fontFamily: 'Inter'"), 'GoogleFonts false')
  assert.equal(await lacks(false, "fontFamily: 'Inter'"), '- true')
  assert.equal(await lacks(false, "fontFamily: 'Inter', useGoogleFonts: true"), 'GoogleFonts false')
  assert.equal(await lacks(false, "fontFamily: 'Inter', useGoogleFonts: GoogleFonts.asMap().containsKey('Inter')"), 'GoogleFonts false')
  assert.equal(await lacks(true, "fontFamily: 'Inter', useGoogleFonts: false"), '- true')
  // One that Flutter is told right away it looks for among the files.
  const lab = await opened({ [MAIN]: app("theme: ThemeData(fontFamily: 'Inter')", { imports: GOOGLE, before: flow(true) }), 'pubspec.yaml': pubspec() })
  assert.deepEqual(await lab.told(), [{ name: 'Inter', isMain: true, isLacking: true, isKnown: true }])
  // And so it is when the project has files of it.
  const own = await opened({ [MAIN]: app('', { imports: GOOGLE, before: flow(true), page: "Text('Чай', style: const TextStyle().override(fontFamily: 'Inter'))" }), 'pubspec.yaml': pubspec(MINE.replace('Mine\n', 'Inter\n')) })
  assert.deepEqual((await own.told()).find(({ name }) => name === 'Inter'), { name: 'Inter', isMain: false })
})

test('выбирать можно из шрифтов проекта и Google Fonts, и те, что умеют писать как приложение, стоят первыми', async () => {
  const files = { 'pubspec.yaml': pubspec(`${MINE}    - family: Plain\n      fonts:\n        - asset: fonts/Plain.ttf\n    - family: Icons\n      fonts:\n        - asset: fonts/Icons.ttf\n    - family: Gone\n      fonts:\n        - asset: fonts/Gone.ttf\n`) }
  const fonts = { 'fonts/Mine-Regular.ttf': fontWith(lettersOf('Latn')), 'fonts/Plain.ttf': fontWith(lettersOf('Latn', 'Cyrl'), { isOld: true }), 'fonts/Icons.ttf': fontWith('\ue000\ue001') }
  const lab = await opened({ [MAIN]: app('', { page: "const Text('Чай Lipton')" }), ...files, ...fonts })
  const { own, google } = lab.project.findFonts({ of: null })
  // Letters of icons are no font for words, and of one that is not there nobody knows what it has.
  assert.deepEqual(own, [{ name: 'Plain', kind: null, lacks: [] }, { name: 'Gone', kind: null, lacks: [] }, { name: 'Mine', kind: null, lacks: ['Cyrl'] }])
  const first = google.findIndex(({ lacks }) => lacks.length)
  assert.ok(first > 100)
  assert.ok(google.slice(first).every(({ lacks }) => lacks.length))
  assert.deepEqual(google.find(({ name }) => name === 'Lobster'), { name: 'Lobster', kind: 'd', lacks: [] })
  assert.deepEqual(google.find(({ name }) => name === 'Poppins'), { name: 'Poppins', kind: 's', lacks: ['Cyrl'] })
  // A comment is nothing that the app says.
  const latin = await opened({ [MAIN]: app('', { before: '// Чай', page: "const Text('Tea')" }), 'pubspec.yaml': pubspec() })
  assert.ok(latin.project.findFonts({ of: null }).google.find(({ name }) => name === 'Poppins').lacks.length === 0)
  const ofLibrary = await opened({ [MAIN]: app('', { imports: GOOGLE, page: "Text('Чай', style: GoogleFonts.inter())" }), ...files })
  assert.deepEqual(ofLibrary.project.findFonts({ of: 'Inter' }), { own: [], google: ['Inter', 'Outfit', 'Plus Jakarta Sans'].map((name) => ({ name, kind: 's', lacks: name === 'Inter' ? [] : ['Cyrl'] })).sort((a, b) => a.lacks.length - b.lacks.length) })
})

test('без сети шрифт не приходит, и в коде ничего не меняется', async (t) => {
  const google = await standInGoogle(t, { lacking: ['Lobster'] })
  const lab = await opened({ [MAIN]: app(''), 'pubspec.yaml': pubspec() })
  const why = /Не получилось скачать шрифт Lobster: Google Fonts не отвечает\. Проверьте интернет/
  await assert.rejects(lab.turn(null, 'Lobster'), why)
  await assert.rejects(lab.project.keepFont({ name: 'Lobster' }), why)
  google.stop()
  await assert.rejects(lab.turn(null, 'Inter'), /Не получилось скачать шрифт Inter/)
  assert.deepEqual(lab.project.edits, [])
  // Once the net is there again it goes on: what has failed is not kept.
  await standInGoogle(t)
  await lab.turn(null, 'Inter')
  assert.ok(lab.edits().includes('asset assets/fonts/Inter-Regular.ttf'))
})

test('шрифт, скачанный заранее, второй раз не скачивается', async (t) => {
  const { asked } = await standInGoogle(t)
  const lab = await opened({ [MAIN]: app(''), 'pubspec.yaml': pubspec() })
  await Promise.all([lab.project.keepFont({ name: 'Lobster' }), lab.turn(null, 'Lobster')])
  await lab.project.keepFont({ name: 'Lobster' })
  assert.deepEqual(asked, ['Lobster 400'])
})

test('в изменениях видно, что пришло со шрифтом: у кода и настроек строки, у файла с буквами размер', async (t) => {
  const google = await standInGoogle(t)
  const lab = await opened(app('', { page: "const Text('Чай')" }))
  const { call, url } = await deskFor(t, lab.root)
  const { own, google: all } = await call('fonts', { of: null })
  assert.deepEqual([own, all.length > 1800, all.some(({ name }) => name === 'Lobster')], [[], true, true])
  assert.deepEqual(await call('font-keep', { name: 'Lobster' }), {})
  assert.deepEqual(google.asked, ['Lobster 400'])
  const { error, edits } = await call('edit', { edit: { type: 'font', was: null, value: 'Lobster' }, title: 'Шрифт', page: '/' })
  assert.deepEqual([error, google.asked.length], [undefined, 1])
  const { files } = await call('diff')
  const seen = Object.fromEntries(files.map(({ file, patch, ...more }) => [file, patch ? patch.split('\n').filter((line) => /^[+-]/.test(line)).join('\n') : more]))
  const letters = lab.project.assets.file(edits.find(({ file }) => file.endsWith('.ttf')).kept)
  assert.deepEqual(seen, {
    [MAIN]: "-    return MaterialApp(home: const HomePage());\n+    return MaterialApp(theme: ThemeData(fontFamily: 'Lobster'), home: const HomePage());",
    'pubspec.yaml': '+  fonts:\n+    - family: Lobster\n+      fonts:\n+        - asset: assets/fonts/Lobster-Regular.ttf',
    'assets/fonts/Lobster-OFL.txt': '+The terms of Lobster',
    'assets/fonts/Lobster-Regular.ttf': { weight: fs.statSync(letters).size },
  })
  // Kept files are given to a page as pictures only.
  assert.equal((await fetch(`${url}/__tasweer/kept/${path.basename(letters)}`)).status, 404)

  // In the project they are the same byte by byte, also after they have been away.
  const there = () => ['assets/fonts/Lobster-Regular.ttf', 'assets/fonts/Lobster-OFL.txt'].map((file) => fs.existsSync(path.join(lab.root, file)) && fs.readFileSync(path.join(lab.root, file)).equals(fs.readFileSync(lab.project.assets.file(edits.find((one) => one.file === file).kept))))
  for (const [step, is] of [['apply', true], ['undo', false], ['redo', true], ['undo', false]]) {
    assert.equal((await call(step, {})).error, undefined, step)
    assert.deepEqual(there(), [is, is], step)
  }
})

test('какими буквами пишет приложение и какие есть в файле шрифта', () => {
  assert.deepEqual(scriptsIn('Чай, tea'), ['Latn', 'Cyrl'])
  assert.deepEqual(scriptsIn('1 200 ₽'), [])
  assert.deepEqual(scriptsIn('Ağaç, phở, 茶とお菓子'), ['Latn', 'Latx', 'Viet', 'Kana', 'Hani'])
  for (const isOld of [false, true]) assert.deepEqual(scriptsOf(fontWith(lettersOf('Latn', 'Cyrl', 'Grek'), { isOld })), ['Latn', 'Cyrl', 'Grek'])
  assert.deepEqual(scriptsOf(fontWith('Бж')), [])
  const whole = fontWith(lettersOf('Latn'))
  for (const bytes of [Buffer.from('<html>no font at all'), Buffer.alloc(0), whole.subarray(0, 40), Buffer.from([0, 1, 0, 0])]) assert.equal(scriptsOf(bytes), null)
})

test('начертания берутся те, что нужны приложению, а которых у шрифта нет – самые близкие', () => {
  const of = (name, weights, hasItalic = false) => facesFor(name, { weights, hasItalic }).map(({ weight, isItalic }) => `${weight}${isItalic ? 'i' : ''}`).join(' ')
  assert.equal(of('Inter', [400, 500, 700]), '400 500 700')
  assert.equal(of('Inter', [400, 700], true), '400 700 400i 700i')
  // It has only one weight, and no slanted letters.
  assert.equal(of('Lobster', [400, 500, 700], true), '400')
  // 100, 300, 400, 500, 700 and 900
  assert.equal(of('Roboto', [200, 600, 800]), families().get('Roboto').weights.length === 9 ? '200 600 800' : '300 700 900')
  // This one has nothing but slanted ones.
  assert.equal(of('Molle', [400, 700]), '400i')
  assert.deepEqual([[400, false], [400, true], [600, true], [700, false]].map(([weight, isItalic]) => fileOf('Plus Jakarta Sans', { weight, isItalic })), ['Regular', 'Italic', 'SemiBoldItalic', 'Bold'].map((one) => `PlusJakartaSans-${one}.ttf`))
})

test('список Google Fonts читается целиком', () => {
  const all = [...families().values()]
  assert.ok(all.length > 1500)
  assert.ok(all.every(({ name, kind, weights, italics, scripts }) => name && /^[sedhm]$/.test(kind) && weights.length + italics.length > 0 && [...weights, ...italics].every((weight) => weight >= 100 && weight <= 900) && scripts.every((script) => Object.hasOwn(SCRIPTS, script))))
  assert.deepEqual(['Inter', 'Lobster', 'JetBrains Mono', 'Playfair Display', 'Caveat'].map((name) => families().get(name).kind).join(''), 'sdmeh')
})
