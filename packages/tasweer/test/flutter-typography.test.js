// The styles of text of a whole app of Flutter: where the panel finds them, and what comes into the code when a person gives one another size.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shop } from './flutter.js'

const [MAIN, COLORS] = ['lib/main.dart', 'lib/theme/colors.dart']
const GOOGLE = "import 'package:google_fonts/google_fonts.dart';\n"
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
const texts = (told) => app(`theme: ThemeData(textTheme: const TextTheme(${told}))`)

/** A project with such a file. */
async function opened(files) {
  const lab = await shop(typeof files === 'string' ? { [MAIN]: files } : files)
  const styleOf = async (name) => (await lab.project.model()).skin.styles?.find((one) => one.name === name)
  return Object.assign(lab, {
    /** `text-20 font-bold = AppText.title, main.dart: AppText > title` */
    async of(name, theme) {
      const value = Object.entries((await styleOf(name))?.values ?? {}).find(([id]) => !theme || id === theme)?.[1]
      return value && `${value.isMade ? 'Flutter' : value.classes}${value.of ? ` = ${value.of}` : ''}, ${value.at.map(({ file, way }) => `${file.slice(4)}: ${way.join(' > ')}`).join(' и ')}`
    },
    /** As the panel does it: there where the style of the first theme is written, and in the others that `also` names. */
    async dress(name, changes, { theme, also = [] } = {}) {
      const { values } = await styleOf(name)
      const [first, ...more] = [theme ?? Object.keys(values)[0], ...also].map((id) => ({ file: values[id].at[0].file, way: values[id].at[0].way }))
      return lab.project.stage({ type: 'style', ...first, changes, name, ...(more.length && { also: more }) }, 'стиль')
    },
    /** The lines of the code that were not there before. */
    fresh(before, file = MAIN) {
      const old = before.split('\n')
      return lab.code(file).split('\n').filter((line) => !old.includes(line)).join('\n')
    },
  })
}

test('стиль темы стоит там, где код о нём говорит', async () => {
  const own = (body, told = 'theme: ThemeData(textTheme: AppText.theme)') => app(told, `\nabstract final class AppText {\n  ${body}\n}\n`)
  const cases = [
    [texts('titleLarge: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, height: 1.2)'), `text-20 font-semibold leading-1.2, main.dart: ${THEME} > textTheme > titleLarge`],
    [own('static const TextTheme theme = TextTheme(titleLarge: TextStyle(fontSize: 20));'), 'text-20, main.dart: AppText > theme > titleLarge'],
    // A constant is changed where it stands, and then it is another one everywhere.
    [own('static const TextTheme theme = TextTheme(titleLarge: title);\n  static const TextStyle title = TextStyle(fontSize: 20);'), 'text-20 = AppText.title, main.dart: AppText > title'],
    [own('static const TextStyle title = TextStyle(fontSize: 20);', 'theme: ThemeData(textTheme: TextTheme(titleLarge: AppText.title.copyWith(letterSpacing: 0.5)))'), `textstyle-AppText.title tracking-[0.5px], main.dart: ${THEME} > textTheme > titleLarge`],
    [app('theme: themeOf(const TextStyle(fontSize: 20))', '\nThemeData themeOf(TextStyle title) => ThemeData(textTheme: TextTheme(titleLarge: title));\n'), `text-20, main.dart: ${THEME} > told`],
    [app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme().copyWith(titleLarge: GoogleFonts.inter(fontSize: 20)))', '', GOOGLE), `text-20, main.dart: ${THEME} > textTheme > titleLarge`],
    [app('theme: ThemeData.light().copyWith(textTheme: const TextTheme(bodyLarge: TextStyle(fontSize: 16)).merge(const TextTheme(titleLarge: TextStyle(fontSize: 20))))'), `text-20, main.dart: ${THEME} > textTheme > merge > titleLarge`],
  ]
  for (const [code, title] of cases) assert.equal(await (await opened(code)).of('titleLarge'), title, code)
})

test('о чём тема молчит, то у стиля от Flutter, и место для него известно', async () => {
  const cases = [
    [texts('bodyLarge: TextStyle(fontSize: 16)'), `${THEME} > textTheme > titleLarge`],
    [app('theme: ThemeData(colorSchemeSeed: AppColors.brand)'), `${THEME} > textTheme > titleLarge`],
    [app("title: 'Лавка'"), `${THEME} > textTheme > titleLarge`],
    [app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme())', '', GOOGLE), `${THEME} > textTheme > merge > titleLarge`],
  ]
  for (const [code, way] of cases) assert.equal(await (await opened(code)).of('titleLarge'), `Flutter, main.dart: ${way}`, code)
})

test('у стиля меняется то, о чём просят, а остальное в строке остаётся как было', async () => {
  const size = { '/fontSize': 'text-22' }
  const cases = [
    [texts('titleLarge: TextStyle(fontSize: 20, fontWeight: FontWeight.w600)'), size, '    return MaterialApp(theme: ThemeData(textTheme: const TextTheme(titleLarge: TextStyle(fontSize: 22, fontWeight: FontWeight.w600))), home: const HomePage());'],
    [texts('\n      titleLarge: TextStyle(\n        fontSize: 20,\n        height: 1.2, // as on the drawing\n      ),\n    '), { ...size, '/leading': 'leading-1.4', '/italic': 'italic' }, '        fontSize: 22,\n        height: 1.4, // as on the drawing\n        fontStyle: FontStyle.italic,'],
    [texts('bodyLarge: TextStyle(fontSize: 16)'), size, '    return MaterialApp(theme: ThemeData(textTheme: const TextTheme(bodyLarge: TextStyle(fontSize: 16), titleLarge: TextStyle(fontSize: 22))), home: const HomePage());'],
    [app('theme: ThemeData(\n        colorSchemeSeed: AppColors.brand,\n      )'), size, '        textTheme: const TextTheme(\n          titleLarge: TextStyle(fontSize: 22),\n        ),'],
    // Without a theme there is one from now on, and one that is only dark says so in words then.
    [app("\n      title: 'Лавка'"), size, '      theme: ThemeData(\n        textTheme: const TextTheme(\n          titleLarge: TextStyle(fontSize: 22),\n        ),\n      ),'],
    [app('theme: ThemeData.dark()'), size, '    return MaterialApp(theme: ThemeData(\n      brightness: Brightness.dark,\n      textTheme: const TextTheme(\n        titleLarge: TextStyle(fontSize: 22),\n      ),\n    ), home: const HomePage());'],
    // A style of a theme that somebody hands over is changed, and not written anew: it has more than that.
    [app('theme: themed(Theme.of(context))', '\nThemeData themed(ThemeData base) => base.copyWith(\n      scaffoldBackgroundColor: AppColors.sand,\n    );\n'), size, '      textTheme: base.textTheme.merge(const TextTheme(\n        titleLarge: TextStyle(fontSize: 22),\n      )),'],
  ]
  for (const [code, changes, lines] of cases) {
    const lab = await opened(code)
    await lab.dress('titleLarge', changes)
    assert.equal(lab.fresh(code), lines, code)
    assert.match(await lab.of('titleLarge'), /^text-22\b/)
  }
})

test('жирность стиля знает библиотека его букв: у каждой свой файл', async () => {
  const code = app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme())', '', GOOGLE)
  const lab = await opened(code)
  await lab.dress('titleLarge', { '/fontSize': 'text-22' })
  assert.equal(lab.fresh(code).trim(), 'return MaterialApp(theme: ThemeData(textTheme: GoogleFonts.interTextTheme().merge(const TextTheme(\n      titleLarge: TextStyle(fontSize: 22),\n    ))), home: const HomePage());')
  await lab.dress('titleLarge', { '/weight': 'font-bold' })
  assert.match(lab.code(MAIN), /\.merge\(TextTheme\(\n {6}titleLarge: GoogleFonts\.inter\(fontSize: 22, fontWeight: FontWeight\.bold\),/)
  // A style that the code gives no such letters gets none with its weight.
  const plain = await opened(app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme().copyWith(titleLarge: const TextStyle(fontSize: 20)))', '', GOOGLE))
  await plain.dress('titleLarge', { '/weight': 'font-bold' })
  assert.match(plain.code(MAIN), /titleLarge: const TextStyle\(fontSize: 20, fontWeight: FontWeight\.bold\)/)
})

test('правка уходит, когда всё снова как было', async () => {
  for (const code of [texts('titleLarge: TextStyle(fontSize: 20)'), app('theme: ThemeData(colorSchemeSeed: AppColors.brand)'), app('theme: ThemeData(textTheme: GoogleFonts.interTextTheme())', '', GOOGLE)]) {
    const lab = await opened(code)
    await lab.dress('titleLarge', { '/fontSize': 'text-22', '/weight': 'font-bold' })
    await lab.dress('titleLarge', { '/weight': null })
    assert.deepEqual(lab.project.edits.map(({ changes }) => changes), [{ '/fontSize': 'text-22', '/weight': null }], 'what follows is one edit with what was before')
    await lab.dress('titleLarge', { '/fontSize': code.includes('20') ? 'text-20' : null })
    assert.deepEqual([lab.project.edits.length, lab.code(MAIN)], [0, code])
  }
  // A constant stays, also when it says nothing any more: others go by it.
  const lab = await opened(app('theme: ThemeData(textTheme: const TextTheme(titleLarge: kTitle))', '\nconst TextStyle kTitle = TextStyle(fontSize: 20);\n'))
  await lab.dress('titleLarge', { '/fontSize': null })
  assert.match(lab.code(MAIN), /^const TextStyle kTitle = TextStyle\(\);$/m)
})

test('светлая и тёмная тема меняются вместе, и возвращаются тоже', async () => {
  const code = app('theme: ThemeData(textTheme: const TextTheme(titleLarge: TextStyle(fontSize: 20))), darkTheme: ThemeData(brightness: Brightness.dark)')
  const lab = await opened(code)
  assert.deepEqual([await lab.of('titleLarge', 'light'), await lab.of('titleLarge', 'dark')], [`text-20, main.dart: ${THEME} > textTheme > titleLarge`, 'Flutter, main.dart: ShopApp > build > return > darkTheme > textTheme > titleLarge'])
  await lab.dress('titleLarge', { '/fontSize': 'text-22' }, { theme: 'light', also: ['dark'] })
  const [first, second] = lab.project.edits
  assert.deepEqual([lab.project.edits.length, first.pair && first.pair === second.pair, Boolean(first.quiet), second.quiet], [2, true, false, true], 'for a person it is one edit')
  assert.deepEqual([await lab.of('titleLarge', 'light'), await lab.of('titleLarge', 'dark')].map((one) => one.split(',')[0]), ['text-22', 'text-22'])
  // Then only the dark one gets something else. That is an edit of its own for the person.
  await lab.dress('titleLarge', { '/weight': 'font-bold' }, { theme: 'dark' })
  assert.deepEqual(lab.project.edits.map(({ changes, quiet }) => [Object.keys(changes).join(), Boolean(quiet)]), [['/fontSize', false], ['/fontSize,/weight', false]])
  lab.project.unstage(first.uid)
  assert.equal(lab.code(MAIN), code)
})

test('стили, у которых в коде есть имя, тоже в списке, и правятся там, где стоят', async () => {
  const code = app('theme: ThemeData(useMaterial3: true)', `
const TextStyle kTitle = TextStyle(fontSize: 20);

abstract final class AppText {
  static const TextStyle note = TextStyle(fontSize: 12, height: 1.3);
  static TextStyle get bold => note.copyWith(fontWeight: FontWeight.w700);
}
`)
  const lab = await opened(code)
  assert.deepEqual([await lab.of('lib__main.kTitle'), await lab.of('AppText.note'), await lab.of('AppText.bold')], ['text-20, main.dart: kTitle', 'text-12 leading-1.3, main.dart: AppText > note', 'font-bold, main.dart: AppText > bold'])
  await lab.dress('AppText.note', { '/fontSize': 'text-13', '/leading': null })
  await lab.dress('AppText.bold', { '/fontSize': 'text-14' })
  assert.equal(lab.fresh(code), '  static const TextStyle note = TextStyle(fontSize: 13);\n  static TextStyle get bold => note.copyWith(fontWeight: FontWeight.w700, fontSize: 14);')
})

test('что собирается на экране, правит только код', async () => {
  const lab = await opened(app('theme: ThemeData(textTheme: TextTheme(titleLarge: TextStyle(fontSize: MediaQuery.sizeOf(context).width > 600 ? 24 : 20, height: 1.2)))'))
  const [style] = (await lab.project.model()).skin.styles.filter(({ name }) => name === 'titleLarge')
  const [value] = Object.values(style.values)
  assert.deepEqual([value.classes, value.busy, value.can.includes('leading')], ['leading-1.2', ['fontSize'], true])
  await assert.rejects(lab.dress('titleLarge', { '/fontSize': 'text-22' }), /собирается в коде/)
  await lab.dress('titleLarge', { '/leading': 'leading-1.4' })
  assert.match(lab.code(MAIN), /\? 24 : 20, height: 1\.4\)/)
})

test('новый размер считается так же, как у соседей в теме', async () => {
  const units = "import 'package:flutter_screenutil/flutter_screenutil.dart';\n"
  const told = (size, more = '') => app(`theme: ThemeData(textTheme: ${more}TextTheme(titleLarge: TextStyle(fontSize: ${size})))`, '', units)
  const grown = await opened(told('20.sp'))
  await grown.dress('bodyLarge', { '/fontSize': 'text-15' })
  await grown.dress('titleLarge', { '/fontSize': 'text-22' })
  assert.match(grown.code(MAIN), /TextTheme\(titleLarge: TextStyle\(fontSize: 22\.sp\), bodyLarge: TextStyle\(fontSize: 15\.sp\)\)/)
  const plain = await opened(told('20', 'const '))
  await plain.dress('bodyLarge', { '/fontSize': 'text-15' })
  assert.match(plain.code(MAIN), /bodyLarge: TextStyle\(fontSize: 15\)/)
})

test('тема находится и тогда, когда она вокруг страниц, у своего класса или выбирается по режиму', async () => {
  const around = await opened(app('builder: (context, child) => Theme(data: ThemeData(textTheme: const TextTheme(titleLarge: TextStyle(fontSize: 20))), child: child!)'))
  assert.equal(await around.of('titleLarge'), 'text-20, main.dart: ShopApp > build > return > builder > data > textTheme > titleLarge')
  const mode = await opened(app('theme: themeOf(), darkTheme: themeOf(isDark: true)', `
ThemeData themeOf({bool isDark = false}) {
  return ThemeData(brightness: isDark ? Brightness.dark : Brightness.light, textTheme: TextTheme(titleLarge: isDark ? const TextStyle(fontSize: 18) : const TextStyle(fontSize: 20)));
}
`))
  assert.deepEqual([(await mode.of('titleLarge', 'light')), (await mode.of('titleLarge', 'dark'))].map((one) => one.split(',')[0]), ['text-20', 'text-18'])
})
