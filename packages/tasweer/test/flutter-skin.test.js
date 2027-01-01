// The colours of a whole app of Flutter: where the panel finds them, and what comes into the code when a person chooses other ones.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { forBrowser } from '../src/flutter/browser.js'
import { shop } from './flutter.js'

const [MAIN, COLORS] = ['lib/main.dart', 'lib/theme/colors.dart']
/** The file that the app starts from. `told` is what the call of the app is told of its themes, and `before` stands over it. */
const app = (told, before = '') => `import 'package:flutter/material.dart';

import 'pages/home_page.dart';
import 'theme/colors.dart';

void main() => runApp(const ShopApp());
${before}
class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(title: 'Лавка', ${told}, home: const HomePage());
  }
}
`
const THEME = 'ShopApp > build > return > theme'
/** One builder for the light theme and the dark one. */
const BOTH = app('theme: themeOf(false), darkTheme: themeOf(true)', `
ThemeData themeOf(bool isDark) {
  final ColorScheme scheme = ColorScheme.fromSeed(seedColor: AppColors.brand, brightness: isDark ? Brightness.dark : Brightness.light);
  return ThemeData(colorScheme: scheme, scaffoldBackgroundColor: isDark ? const Color(0xFF101010) : AppColors.sand);
}
`)

/** A project with such a file, read once. */
async function opened(files) {
  const lab = await shop(typeof files === 'string' ? { [MAIN]: files } : files)
  const { skin } = await lab.project.model()
  const { colors, themes } = skin
  return Object.assign(lab, {
    skin, themes: themes.map(({ name }) => name),
    /** `#2e7d5b = AppColors.brand, theme/colors.dart: AppColors > brand` */
    of(name, theme = themes[0].id) {
      const value = colors.find((one) => one.name === name)?.values[theme]
      return value && `${value.isMade ? 'Flutter' : value.color}${value.of ? ` = ${value.of}` : ''}, ${value.at.map(({ file, way }) => `${file.slice(4)}: ${way.join(' > ')}`).join(' и ')}`
    },
    paint: (way, value, { file = MAIN, ...more } = {}) => lab.project.stage({ type: 'token', file, way: way.split(' > '), value, name: 'цвет', ...more }, 'цвет'),
    /** The line of the code that has this in it. */
    line: (part, file = MAIN) => lab.code(file).split('\n').find((line) => line.includes(part))?.trim(),
  })
}

test('первый цвет темы стоит там, где код его называет', async () => {
  const own = (body) => app('theme: AppTheme.light', `
abstract final class AppTheme {
  ${body}
}
`)
  const cases = [
    [app('theme: ThemeData(colorSchemeSeed: AppColors.brand)'), '#2e7d5b = AppColors.brand, theme/colors.dart: AppColors > brand'],
    [app('theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF1565C0)))'), `#1565c0, main.dart: ${THEME} > colorScheme > seed`],
    [own('static final ThemeData light = ThemeData(colorSchemeSeed: const Color(0xFF1565C0));'), '#1565c0, main.dart: AppTheme > light > seed'],
    [own('static ThemeData get light => ThemeData.from(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF1565C0)));'), '#1565c0, main.dart: AppTheme > light > colorScheme > seed'],
    [own('static ThemeData get light {\n    final scheme = ColorScheme.fromSeed(seedColor: const Color(0xFF1565C0));\n    return ThemeData(colorScheme: scheme).copyWith(scaffoldBackgroundColor: AppColors.sand);\n  }'), '#1565c0, main.dart: AppTheme > light > scheme > seed'],
    [app('theme: themeOf(const Color(0xFF1565C0))', '\nThemeData themeOf(Color first) => ThemeData(colorSchemeSeed: first);\n'), `#1565c0, main.dart: ${THEME} > told`],
  ]
  for (const [code, seed] of cases) assert.equal((await opened(code)).of('seed'), seed, code)
})

test('у светлой и тёмной темы свои цвета, даже если их делает одна функция', async () => {
  const lab = await opened(BOTH)
  assert.deepEqual(lab.themes, ['Светлая', 'Тёмная'])
  assert.equal(lab.of('scaffoldBackgroundColor', 'light'), '#f6f1e7 = AppColors.sand, theme/colors.dart: AppColors > sand')
  assert.equal(lab.of('scaffoldBackgroundColor', 'dark'), '#101010, main.dart: themeOf > return > scaffoldBackgroundColor > yes')
  assert.equal(lab.of('surface', 'dark'), 'Flutter, main.dart: themeOf > scheme > surface > yes')

  await lab.paint('themeOf > scheme > surface > yes', '#1a1a1a')
  assert.match(lab.line('final ColorScheme scheme'), /brightness: isDark \? Brightness\.dark : Brightness\.light, surface: isDark \? const Color\(0xFF1A1A1A\) : null\);$/)
  await lab.paint('themeOf > scheme > surface > no', '#fafafa')
  assert.match(lab.line('final ColorScheme scheme'), /surface: isDark \? const Color\(0xFF1A1A1A\) : const Color\(0xFFFAFAFA\)\);$/)
  // The light one has a colour of the app here, and only this theme gets another one.
  await lab.paint('themeOf > return > scaffoldBackgroundColor > no', '#ffffff')
  assert.match(lab.line('return ThemeData'), /scaffoldBackgroundColor: isDark \? const Color\(0xFF101010\) : const Color\(0xFFFFFFFF\)\);$/)
  assert.equal(lab.project.drafted().length, 1)
})

test('имя, которое по дороге получает другое значение, берётся с тем, что в нём есть там, где его спрашивают', async () => {
  const made = (body) => app('theme: themeOf(false), darkTheme: themeOf(true)', `
ThemeData themeOf(bool isDark) {
  ${body}
  return ThemeData(colorScheme: scheme);
}
`)
  const [light, dark] = ['#fafafa', '#101010']
  const [LIGHT, DARK] = ['const ColorScheme.light(surface: Color(0xFFFAFAFA))', 'const ColorScheme.dark(surface: Color(0xFF101010))']
  const bodies = [
    `var scheme = ${LIGHT};\n  if (isDark) scheme = ${DARK};`,
    `var scheme = ${DARK};\n  if (!isDark) {\n    scheme = ${LIGHT};\n  }`,
    `ColorScheme scheme;\n  if (isDark) {\n    scheme = ${DARK};\n  } else {\n    scheme = ${LIGHT};\n  }`,
    `ColorScheme scheme;\n  switch (isDark ? Brightness.dark : Brightness.light) {\n    case Brightness.dark:\n      scheme = ${DARK};\n      break;\n    case Brightness.light:\n      scheme = ${LIGHT};\n  }`,
    `ColorScheme? scheme;\n  if (isDark) scheme = ${DARK};\n  scheme ??= ${LIGHT};`,
    // What comes after the theme is made does not count, nor what another name of the same kind has in a block of its own.
    `var scheme = isDark ? ${DARK} : ${LIGHT};\n  {\n    var scheme = const ColorScheme.light(surface: Color(0xFF0000FF));\n    scheme = const ColorScheme.light(surface: Color(0xFF00FF00));\n  }\n  if (scheme.brightness == Brightness.dark) print(scheme);`,
    `var scheme = ${LIGHT};\n  scheme = scheme.copyWith(primary: AppColors.brand);\n  if (isDark) return ThemeData(colorScheme: ${DARK});`,
  ]
  for (const body of bodies) {
    const lab = await opened(made(body))
    for (const [name, color] of [['light', light], ['dark', dark]]) assert.equal(lab.of('surface', name)?.split(',')[0], color, `${name}\n${body}`)
    // Another colour for the dark one comes to where it is written, and the light one keeps its own.
    await lab.paint(lab.of('surface', 'dark').split(': ')[1], '#202020')
    const { values } = (await lab.project.model()).skin.colors.find(({ name }) => name === 'surface')
    assert.deepEqual([values.light.color, values.dark.color], [light, '#202020'], lab.code(MAIN))
  }
})

test('две темы, которые функция даёт вместе, находятся обе', async () => {
  const [light, dark] = ['ThemeData(scaffoldBackgroundColor: const Color(0xFFFAFAFA))', 'ThemeData(scaffoldBackgroundColor: const Color(0xFF101010))']
  const cases = [
    [`({ThemeData light, ThemeData dark}) themes() {\n  final light = ${light};\n  return (light: light, dark: ${dark});\n}`, 'themes().light', 'themes().dark'],
    [`final both = (${light}, ${dark});`, 'both.$1', 'both.$2'],
    [`typedef Themes = ({ThemeData light, ThemeData dark});\nThemes get themes => (light: ${light}, dark: ${dark});`, 'themes.light', 'themes.dark'],
  ]
  for (const [before, one, other] of cases) {
    const lab = await opened(app(`theme: ${one}, darkTheme: ${other}`, `\n${before}\n`))
    assert.deepEqual(['light', 'dark'].map((name) => lab.of('scaffoldBackgroundColor', name)?.split(',')[0]), ['#fafafa', '#101010'], before)
  }
})

test('код, который ведёт сам к себе, открывается', async () => {
  const bodies = [
    'var color = Colors.teal;\n  if (isDark) color = color.shade700;\n  return ThemeData(primaryColor: color);',
    'var base = ThemeData.light();\n  base = base.data;\n  return base;',
    'ThemeData base = ThemeData.light();\n  ThemeData make() => base;\n  base = make().copyWith(primaryColor: AppColors.brand);\n  return make();',
    'return ThemeData(primaryColor: first);',
    'return ThemeData(primaryColor: Ring().next.color);',
  ]
  const before = 'Color get first => second;\nColor get second => first;\n\nclass Ring {\n  Ring get next => other.next;\n  Ring get other => next.other;\n  Color get color => next.color;\n}\n'
  for (const body of bodies) {
    const lab = await opened(app('theme: themeOf(false), darkTheme: themeOf(true)', `\n${before}\nThemeData themeOf(bool isDark) {\n  ${body}\n}\n`))
    assert.ok(lab.skin.colors.length, body)
  }
})

test('цвету, который Flutter делает сам, можно дать свой и вернуть его обратно', async () => {
  const lab = await opened(app('theme: ThemeData(colorSchemeSeed: AppColors.brand)'))
  assert.equal(lab.of('surface'), `Flutter, main.dart: ${THEME} > colorScheme > surface`)
  await lab.paint(`${THEME} > colorScheme > surface`, '#fafafa')
  assert.match(lab.line('MaterialApp('), /theme: ThemeData\(colorScheme: ColorScheme\.fromSeed\(seedColor: AppColors\.brand, surface: const Color\(0xFFFAFAFA\)\)\), home/)

  const other = await opened(app('theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: AppColors.brand, surface: AppColors.sand))'))
  await other.paint(`${THEME} > colorScheme > primary`, '#8e24aa')
  await other.paint(`${THEME} > colorScheme > surface`, '')
  assert.match(other.line('MaterialApp('), /ColorScheme\.fromSeed\(seedColor: AppColors\.brand, primary: const Color\(0xFF8E24AA\)\)\), home/)
  // The model of the page knows it already.
  assert.equal((await other.project.model()).skin.colors.find(({ name }) => name === 'surface').values[''].isMade, true)
})

test('приложение без темы получает её вместе с первым цветом', async () => {
  const lab = await opened({})
  assert.equal(lab.of('seed'), `Flutter, main.dart: ${THEME} > seed`)
  await lab.paint(`${THEME} > seed`, '#8e24aa')
  assert.equal(lab.line('MaterialApp('), "return MaterialApp(title: 'Лавка', theme: ThemeData(colorSchemeSeed: const Color(0xFF8E24AA)), home: const HomePage());")
})

test('цвета, которые страницы берут рядом с темой, тоже в панели', async () => {
  const lab = await opened(app('theme: ThemeData(extensions: const [Palette.day]), darkTheme: ThemeData(brightness: Brightness.dark, extensions: const [Palette.night])', `
class Palette extends ThemeExtension<Palette> {
  const Palette({required this.honey, this.line = const Color(0xFFCCCCCC)});
  final Color honey;
  final Color line;
  static const Palette day = Palette(honey: Color(0xFFFFB300));
  static const Palette night = Palette(honey: Color(0xFFFFCA28), line: Color(0xFF444444));
}
`))
  assert.equal(lab.of('Palette.honey', 'light'), '#ffb300, main.dart: Palette > day > honey')
  assert.equal(lab.of('Palette.line', 'light'), '#cccccc, main.dart: Palette > new > line')
  assert.equal(lab.of('Palette.line', 'dark'), '#444444, main.dart: Palette > night > line')
  await lab.paint('Palette > day > honey', 'AppColors.sand')
  assert.equal(lab.line('Palette day'), 'static const Palette day = Palette(honey: AppColors.sand);')
})

test('в приложении с видом iPhone меняются цвета его темы', async () => {
  const code = (theme) => `import 'package:flutter/cupertino.dart';

void main() => runApp(const ShopApp());

class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) => const CupertinoApp(${theme}home: Text('Чай'));
}
`
  const lab = await opened(code('theme: CupertinoThemeData(primaryColor: Color(0xFF1565C0)), '))
  assert.equal(lab.of('primaryColor'), '#1565c0, main.dart: ShopApp > build > theme > primaryColor')
  await lab.paint('ShopApp > build > theme > primaryColor', '#8e24aa')
  assert.match(lab.line('CupertinoApp('), /theme: CupertinoThemeData\(primaryColor: Color\(0xFF8E24AA\)\)/)
})

test('новый цвет пишется теми же словами, что и прежний', async () => {
  const cases = [
    ['const Color(0xFF1565C0)', '#8e24aa', 'const Color(0xFF8E24AA)'],
    ['const Color(0xff1565c0)', '#8e24aa', 'const Color(0xff8e24aa)'],
    ['const Color.fromRGBO(21, 101, 192, 1)', '#8e24aa', 'const Color.fromRGBO(142, 36, 170, 1)'],
    ['Color.fromARGB(255, 21, 101, 192)', '#8e24aa80', 'Color.fromARGB(128, 142, 36, 170)'],
    ['Colors.white', '#8e24aa', 'const Color(0xFF8E24AA)'],
    ['const Color(0xFF1565C0)', 'AppColors.sand', 'AppColors.sand'],
  ]
  for (const [was, value, is] of cases) {
    const lab = await opened(app(`theme: ThemeData(colorSchemeSeed: ${was})`))
    await lab.paint(`${THEME} > seed`, value)
    assert.equal(lab.line('MaterialApp(').match(/colorSchemeSeed: (.*)\), home/)[1], is)
  }
  // A colour that has a name gets another one at the name, so everything goes with it that is painted in it.
  const lab = await opened(app('theme: ThemeData(colorSchemeSeed: AppColors.brand)'))
  await lab.paint('AppColors > brand', '#8e24aa', { file: COLORS })
  assert.equal(lab.line('brand', COLORS), 'static const Color brand = Color(0xFF8E24AA);')
  assert.equal(lab.code(MAIN), lab.onDisk(MAIN))
})

test('правки одного цвета складываются в одну, а возврат к прежнему убирает её', async () => {
  const lab = await opened(app('theme: ThemeData(colorSchemeSeed: AppColors.brand)'))
  const told = () => lab.project.edits.map(({ was, value }) => `${was} → ${value}`)
  await lab.paint('AppColors > brand', '#8e24aa', { file: COLORS })
  await lab.paint('AppColors > brand', '#8e24ab', { file: COLORS })
  await lab.paint(`${THEME} > scaffoldBackgroundColor`, '#fafafa')
  assert.deepEqual(told(), ['#2e7d5b → #8e24ab', 'undefined → #fafafa'])
  await lab.paint('AppColors > brand', '#2e7d5b', { file: COLORS })
  assert.deepEqual(told(), ['undefined → #fafafa'])
  await lab.paint(`${THEME} > scaffoldBackgroundColor`, '')
  assert.deepEqual([told(), lab.project.drafted()], [[], []])
})

test('цвета, который Flutter не показывает, в панели нет', async () => {
  const lab = await opened(app(`theme: ThemeData(inputDecorationTheme: InputDecorationThemeData(filled: true, fillColor: Color(0xFFEEEEEE), border: OutlineInputBorder(borderSide: BorderSide(color: AppColors.brand)), enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: Color(0xFFCCCCCC)))))`))
  assert.deepEqual(lab.skin.colors.map(({ name }) => name).filter((name) => name.startsWith('input')), ['inputDecorationTheme.fillColor', 'inputDecorationTheme.enabledBorder.borderSide.color'])
})

test('цвет, которому в коде больше нет места, не пишется', async () => {
  const lab = await opened(app('theme: ThemeData(colorSchemeSeed: AppColors.brand)'))
  await assert.rejects(lab.paint('AppTheme > light > seed', '#8e24aa'), /Этого места в теме приложения больше нет/)
  await assert.rejects(lab.paint('AppColors > other', '#8e24aa', { file: COLORS }), /больше нет/)
  assert.deepEqual(lab.project.edits, [])
})

test('приложение, которое само выбирает тему, показывает ту, на которую смотрят в панели', () => {
  const code = (told) => `import 'package:flutter/material.dart';\nWidget app() => ${told};\n`
  const run = (told, file = 'lib/main.dart') => forBrowser(code(told), file)
  const tall = (mode) => `MaterialApp(\n  darkTheme: night,\n  themeMode: ${mode}\n)`
  // Each line stays where it is, and nothing after the word moves.
  assert.equal(run(tall('settings.mode, // as chosen')), `import 'tasweer_bridge/bridge.dart' show tasweerMode; ${code(tall('tasweerMode(settings.mode, ThemeMode.values), // as chosen'))}`)
  assert.match(run('m.MaterialApp.router(darkTheme: night, themeMode:\n  ThemeMode.light\n)', 'lib/app/app.dart'), /^import '\.\.\/tasweer_bridge\/bridge\.dart'[^\n]*\n.*themeMode:\n {2}tasweerMode\(ThemeMode\.light, m\.ThemeMode\.values\)\n\)/)
  // With one theme there is nothing to choose, a constant asks nobody, and what stands on the line after it would not be where the project has it.
  for (const told of ['MaterialApp(\n  themeMode: mode,\n)', `const ${tall('ThemeMode.dark,')}`, 'MaterialApp(darkTheme: night, themeMode: mode, home: page)', 'Settings(\n  darkTheme: night,\n  themeMode: mode,\n)']) assert.equal(run(told), code(told))
})

test('тема находится вокруг страниц, у функции без слова о режиме и у того приложения, у которого она есть', async () => {
  const around = await opened(app('builder: (context, child) => Theme(data: ThemeData(colorSchemeSeed: const Color(0xFF1565C0)), child: child!)'))
  assert.equal(around.of('seed'), '#1565c0, main.dart: ShopApp > build > return > builder > data > seed')
  // What the function usually is does not say that the dark theme is light.
  const usual = await opened(app('theme: themeOf(), darkTheme: themeOf(isDarkMode: true)', `
ThemeData themeOf({bool isDarkMode = false}) => ThemeData(
  brightness: isDarkMode ? Brightness.dark : Brightness.light,
  scaffoldBackgroundColor: isDarkMode ? const Color(0xFF101010) : AppColors.sand,
);
`))
  assert.deepEqual([usual.of('scaffoldBackgroundColor', 'light'), usual.of('scaffoldBackgroundColor', 'dark')], ['#f6f1e7 = AppColors.sand, theme/colors.dart: AppColors > sand', '#101010, main.dart: themeOf > scaffoldBackgroundColor > yes'])
  const picked = await opened(app('theme: themeOf(ThemeMode.light), darkTheme: themeOf(ThemeMode.dark)', `
ThemeData themeOf(ThemeMode themeMode) => ThemeData(scaffoldBackgroundColor: themeMode == ThemeMode.dark ? const Color(0xFF101010) : AppColors.sand);
`))
  assert.match(picked.of('scaffoldBackgroundColor', 'dark'), /^#101010/)
  // One that only says what has gone wrong has none.
  const two = await opened({ [MAIN]: app('theme: ThemeData(colorSchemeSeed: const Color(0xFF1565C0))', `
class Trouble extends StatelessWidget {
  const Trouble({super.key});
  @override
  Widget build(BuildContext context) => const MaterialApp(home: Text('Не вышло'));
}
`) })
  assert.match(two.of('seed'), /^#1565c0/)
})

test('цвет в стилях текста виден и тогда, когда после него меняли размеры', async () => {
  const lab = await opened(app('theme: ThemeData(textTheme: const TextTheme(titleLarge: TextStyle(color: Color(0xFF1565C0))).apply(bodyColor: const Color(0xFF263238)).merge(const TextTheme(bodyLarge: TextStyle(fontSize: 16))))'))
  assert.deepEqual([lab.of('textTheme.bodyColor'), lab.of('textTheme.titleLarge.color')].map((one) => one?.split(',')[0]), ['#263238', '#1565c0'])
})
