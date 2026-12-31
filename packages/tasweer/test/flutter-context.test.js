import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
/** What such projects write once to say `context.colors` everywhere else. */
const CONTEXT = `import 'package:flutter/material.dart';

import 'colors.dart';

extension ThemeOf on BuildContext {
  ThemeData get theme => Theme.of(this);
  ColorScheme get colors => theme.colorScheme;
  TextTheme get letters {
    return this.theme.textTheme;
  }
  TextStyle get heading => letters.headlineSmall!;
  Color get faint => AppColors.brand;
}

abstract final class AppText {
  static TextStyle? title(ThemeData theme) => theme.textTheme.titleMedium?.copyWith(letterSpacing: 1);
  static TextStyle body(ThemeData theme) => theme.textTheme.bodyMedium!;
}

TextStyle? label() => null;
`
const lab = await shop({ 'lib/theme/context.dart': CONTEXT })
const imports = `\nimport 'theme/context.dart';\n`
const nameOf = (widget) => widget.match(/^(?:const )?([\w.]+)/)[1]
async function lookOf(widget, { tag = nameOf(widget), ...more } = {}) {
  lab.put(PAGE, pageWith(widget, { imports, ...more }))
  lab.project.load({ edits: [], sources: {} })
  return (await lab.project.model()).elements[lab.at(PAGE, tag)].className.classes
}
async function dressed(widget, changes, { tag = nameOf(widget), ...more } = {}) {
  await lookOf(widget, { tag, ...more })
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, tag), changes })
  const code = lab.code(PAGE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}

test('цвета и стили темы узнаются и там, где код берёт их у контекста коротко', async () => {
  for (const [widget, classes, more] of [
    [`Text('а', style: context.theme.textTheme.titleMedium)`, 'textstyle-titleMedium'],
    [`Text('а', style: context.letters.titleMedium?.copyWith(color: context.colors.primary))`, 'textstyle-titleMedium text-primary'],
    [`Text('а', style: context.heading)`, 'textstyle-headlineSmall'],
    [`Container(color: context.colors.surface.withValues(alpha: 0.5))`, 'bg-surface/50'],
    [`Container(color: colors.surface)`, 'bg-surface', { before: '    final colors = context.colors;\n' }],
    // It may stand for a constant of the project too.
    [`Container(color: context.faint)`, 'bg-AppColors.brand'],
    // Nobody has said here what these are.
    [`Container(color: context.colors.surface)`, '', { imports: '' }],
    [`Container(color: context.other)`, ''],
  ]) assert.equal(await lookOf(widget, more), classes, widget)
})

test('и пишутся так, как их берёт этот файл', async () => {
  for (const [widget, changes, after, more] of [
    [`Container(child: Text('а'))`, { '/bg': 'bg-primary' }, `Container(color: context.colors.primary, child: Text('а'))`],
    [`Text('а')`, { '/typo': 'textstyle-titleLarge' }, `Text('а', style: context.letters.titleLarge)`],
    [`Text('а', style: context.letters.bodyMedium)`, { '/weight': 'font-bold' }, `Text('а', style: context.letters.bodyMedium?.copyWith(fontWeight: FontWeight.bold))`],
    // This one is there for sure, and so says the type.
    [`Text('а', style: context.heading)`, { '/color': 'text-error' }, `Text('а', style: context.heading.copyWith(color: context.colors.error))`],
    [`Text('а', style: big)`, { '/weight': 'font-bold' }, `Text('а', style: big.copyWith(fontWeight: FontWeight.bold))`, { before: '    final big = Theme.of(context).textTheme.titleLarge!;\n' }],
    // This one comes to nothing where the theme has no such style.
    [`Text('а', style: thin)`, { '/fontSize': 'text-21' }, `Text('а', style: thin?.copyWith(fontSize: 21))`, { before: '    final thin = context.letters.titleLarge?.copyWith(fontWeight: FontWeight.w300);\n' }],
    // A function says itself whether it may give nothing.
    [`Text('а', style: AppText.title(context.theme))`, { '/fontSize': 'text-21' }, `Text('а', style: AppText.title(context.theme)?.copyWith(fontSize: 21))`],
    [`Text('а', style: AppText.body(context.theme))`, { '/fontSize': 'text-21' }, `Text('а', style: AppText.body(context.theme).copyWith(fontSize: 21))`],
    [`Text('а', style: label())`, { '/weight': 'font-bold' }, `Text('а', style: label()?.copyWith(fontWeight: FontWeight.bold))`],
    [`Text('а', style: title)`, { '/fontSize': 'text-21' }, `Text('а', style: title?.copyWith(fontSize: 21))`, { before: '    final title = AppText.title(context.theme);\n' }],
    // What comes behind such a step is left out with it.
    [`Text('а', style: context.letters.titleLarge?.apply(color: context.colors.error))`, { '/fontSize': 'text-21' }, `Text('а', style: context.letters.titleLarge?.apply(color: context.colors.error).copyWith(fontSize: 21))`],
    // What the code around has made already is as short.
    [`Container(child: Text('а'))`, { '/bg': 'bg-primary' }, `Container(color: scheme.primary, child: Text('а'))`, { before: '    final scheme = context.colors;\n' }],
    [`Container(child: Text('а'))`, { '/bg': 'bg-primary' }, `Container(color: Theme.of(context).colorScheme.primary, child: Text('а'))`, { imports: '' }],
  ]) assert.equal(await dressed(widget, changes, more), after, widget)
})

test('на место, которого может не быть, код не надеется', async () => {
  // A class of its own that is not told where it stands, or maybe not.
  const own = (type) => `import 'package:flutter/material.dart';\n${imports}\nclass Maker {\n  Maker([this.context]);\n  final ${type} context;\n\n  Widget make() => Container(child: Text('а'));\n  Widget all(${type} place) => Center(child: Text('б'));\n}\n`
  const dress = async (type, tag, nth, changes) => {
    lab.put(PAGE, own(type))
    lab.project.load({ edits: [], sources: {} })
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, tag, nth), changes })
    return lab.code(PAGE)
  }
  assert.match(await dress('BuildContext', 'Container', 0, { '/bg': 'bg-primary' }), /Container\(color: context\.colors\.primary, child/)
  assert.match(await dress('BuildContext', 'Text', 1, { '/typo': 'textstyle-titleLarge' }), /Text\('б', style: place\.letters\.titleLarge\)/)
  for (const [tag, nth, changes] of [['Container', 0, { '/bg': 'bg-primary' }], ['Text', 1, { '/typo': 'textstyle-titleLarge' }]]) await assert.rejects(dress('BuildContext?', tag, nth, changes), { message: 'Здесь код не знает темы приложения. Выберите цвет или стиль, который не из неё.' })
})

test('цвета, которые были в теме до схемы, узнаются, пишутся и предлагаются там, где код ими пользуется', async () => {
  const offered = () => Object.keys(lab.project.colors()).filter((name) => ['cardColor', 'hintColor', 'primaryColor', 'scrim', 'primary'].includes(name)).sort()
  assert.equal(await lookOf(`Container(child: Text('а'))`), '')
  assert.deepEqual(offered(), ['primary'], 'nobody uses them here')
  for (const [widget, classes, more] of [
    [`Container(color: Theme.of(context).cardColor)`, 'bg-cardColor'],
    [`Container(color: context.theme.hintColor.withValues(alpha: 0.3))`, 'bg-hintColor/30'],
    [`Text('а', style: TextStyle(color: theme.primaryColor))`, 'text-primaryColor', { before: '    final theme = Theme.of(context);\n' }],
    // GetX has the theme at hand without asking anyone.
    [`Text('а', style: Get.textTheme.titleMedium?.copyWith(color: Get.theme.colorScheme.primary))`, 'textstyle-titleMedium text-primary'],
    [`Container(color: Get.theme.cardColor)`, 'bg-cardColor'],
    [`Container(color: Theme.of(context).colorScheme.scrim)`, 'bg-scrim'],
    // Other things of a theme are no colours.
    [`Container(color: Theme.of(context).splashFactory)`, ''],
  ]) assert.equal(await lookOf(widget, more), classes, widget)
  await lookOf(`Column(children: [Container(color: Theme.of(context).cardColor), Container(color: context.colors.scrim)])`, { tag: 'Column' })
  assert.deepEqual(offered(), ['cardColor', 'primary', 'scrim'])
  assert.equal(lab.project.colors().cardColor, 'var(--color-cardColor)')

  for (const [widget, changes, after, more] of [
    [`Container(color: Theme.of(context).cardColor)`, { '/bg': 'bg-hintColor/50' }, `Container(color: Theme.of(context).hintColor.withValues(alpha: 0.5))`, { imports: '' }],
    [`Container(color: Theme.of(context).cardColor)`, { '/bg': 'bg-primary' }, `Container(color: context.colors.primary)`],
    [`Text('а', style: TextStyle(color: theme.cardColor))`, { '/color': 'text-primaryColor' }, `Text('а', style: TextStyle(color: theme.primaryColor))`, { before: '    final theme = Theme.of(context);\n' }],
    [`Container(color: Colors.red)`, { '/bg': 'bg-cardColor' }, `Container(color: context.theme.cardColor)`],
  ]) assert.equal(await dressed(widget, changes, more), after, widget)
})

test('пока у приложения нет своей палитры, предлагаются цвета Material, которые в нём уже есть', async () => {
  const page = (...colors) => pageWith(`Column(children: [${colors.map((color) => `Container(color: ${color})`).join(', ')}])`)
  const offered = async (files) => {
    const app = await shop(files)
    const { colors, colorValues, strays } = await app.project.model()
    return { names: colors.filter((name) => name.startsWith('Colors.')), first: colors[0], red: colorValues['Colors.red'], strays: strays.filter(({ id }) => id.startsWith(PAGE)).flatMap(({ classes }) => classes) }
  }
  const files = { [PAGE]: page('Colors.white', 'Colors.red', 'Colors.red.withValues(alpha: 0.5)', 'Color(0xFF123456)') }
  // The one that is used most goes first. A colour without a name stays what it is.
  const few = await offered(files)
  assert.deepEqual([few.names, few.red, few.strays], [['Colors.red', 'Colors.white'], '#F44336', ['bg-[#123456]']])
  const own = `import 'package:flutter/material.dart';\n\nclass Shades {\n${['a', 'b', 'c', 'd'].map((name, i) => `  static const ${name} = Color(0xFF00000${i});`).join('\n')}\n}\n`
  const palette = await offered({ ...files, 'lib/theme/shades.dart': own })
  assert.deepEqual([palette.names, palette.strays], [['Colors.white'], ['bg-Colors.red', 'bg-Colors.red/50', 'bg-[#123456]']])
})

test('расширение без имени работает только в своём файле', async () => {
  const own = `\nextension on BuildContext {\n  ColorScheme get palette => Theme.of(this).colorScheme;\n}\n`
  assert.equal(await lookOf(`Container(color: context.palette.primary)`, { imports: own }), 'bg-primary')
  lab.put('lib/theme/hidden.dart', `import 'package:flutter/material.dart';\n${own}`)
  assert.equal(await lookOf(`Container(color: context.palette.primary)`, { imports: `\nimport 'theme/hidden.dart';\n` }), '')
})

test('своя палитра в теме видна по именам и пишется так, как её берёт код', async () => {
  const lab = await shop({
    'lib/theme/palette.dart': `import 'package:flutter/material.dart';

class Palette extends ThemeExtension<Palette> {
  const Palette({required this.success, this.title, this.gap = 8});
  final Color success;
  final TextStyle? title;
  final double gap;
}

class Tones extends ThemeExtension<Tones> {
  const Tones(this.quiet);
  final Color quiet;
  static Tones of(BuildContext context) => Theme.of(context).extension<Tones>()!;
}
`,
    'lib/theme/context.dart': `import 'package:flutter/material.dart';

import 'palette.dart';

extension PaletteOf on BuildContext {
  Palette get palette => Theme.of(this).extension<Palette>()!;
}
`,
  })
  const [own, near] = [`\nimport 'theme/palette.dart';\n`, `\nimport 'theme/context.dart';\n`]
  const put = async (widget, imports, more = {}) => {
    lab.put(PAGE, pageWith(widget, { imports, ...more }))
    lab.project.load({ edits: [], sources: {} })
    const { elements } = await lab.project.model()
    return elements[lab.at(PAGE, nameOf(widget))].className.classes
  }
  const { colors, theme } = await lab.project.model()
  assert.ok(colors.includes('Palette.success'))
  assert.deepEqual([lab.project.colors()['Palette.success'], theme.typo['Palette.title']], ['var(--color-Palette-success)', 'var(--type-Palette-title)'])
  assert.deepEqual(lab.project.constants().added, { Palette: ['success', 'title'], Tones: ['quiet'] })

  assert.equal(await put(`Container(color: Theme.of(context).extension<Palette>()!.success)`, own), 'bg-Palette.success')
  assert.equal(await put(`Container(color: context.palette.success)`, near), 'bg-Palette.success')
  assert.equal(await put(`Text('а', style: context.palette.title?.copyWith(fontSize: 20))`, near), 'textstyle-Palette.title text-20')
  assert.equal(await put(`Container(color: Tones.of(context).quiet)`, own), 'bg-Tones.quiet')
  for (const [widget, changes, after, imports, more] of [
    [`Container(child: Text('а'))`, { '/bg': 'bg-Tones.quiet' }, `Container(color: Tones.of(context).quiet, child: Text('а'))`, ''],
    [`Container(child: Text('а'))`, { '/bg': 'bg-Palette.success' }, `Container(color: context.palette.success, child: Text('а'))`, near],
    [`const Text('а')`, { '/typo': 'textstyle-Palette.title' }, `Text('а', style: context.palette.title)`, near],
    [`Text('а', style: context.palette.title)`, { '/weight': 'font-bold' }, `Text('а', style: context.palette.title?.copyWith(fontWeight: FontWeight.bold))`, near],
    // It may be missing, says the type of this one.
    [`Container(child: Text('а'))`, { '/bg': 'bg-Palette.success' }, `Container(color: palette!.success, child: Text('а'))`, own, { before: '    final palette = Theme.of(context).extension<Palette>();\n' }],
    [`Container(child: Text('а'))`, { '/bg': 'bg-Palette.success/50' }, `Container(color: Theme.of(context).extension<Palette>()!.success.withValues(alpha: 0.5), child: Text('а'))`, ''],
  ]) {
    await put(widget, imports, more)
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, nameOf(widget)), changes })
    assert.ok(lab.code(PAGE).includes(`return ${after};`), lab.code(PAGE))
    if (!imports) assert.match(lab.code(PAGE), /import 'theme\/palette\.dart';/)
  }
})

test('тема, которую приложение держит в своём классе, видна по именам: AppTheme.of(context).primary', async () => {
  // Those that go by the theme of Material are not here.
  const lab = await shop({
    'lib/pages/home_page.dart': null, 'lib/widgets/app_badge.dart': null, 'lib/widgets/product_card.dart': null,
    'lib/theme/app_theme.dart': `import 'package:flutter/material.dart';

abstract class AppTheme {
  static AppTheme of(BuildContext context) => Theme.of(context).brightness == Brightness.dark ? DarkTheme() : LightTheme();

  @Deprecated('Use primary instead')
  Color get primaryColor => primary;

  late Color primary;
  late Color inkText;
  Color? line;
  double gap = 8;
  Color _hidden = Colors.red;

  TextStyle get bodyMedium => letters.bodyMedium;
  Letters get letters => Letters(this);
  static const Color never = Color(0xFF000000);
}

class LightTheme extends AppTheme {
  late Color primary = const Color(0xFF4B39EF);
}

class DarkTheme extends AppTheme {
  late Color primary = const Color(0xFF39D2C0);
}

class Letters {
  Letters(this.theme);
  final AppTheme theme;
  TextStyle get bodyMedium => TextStyle(color: theme.inkText);
  TextStyle get price => TextStyle(color: theme.primary);
}
`,
    'lib/theme/skin.dart': `import 'package:flutter/material.dart';

class Shades {
  const Shades(this.quiet);
  final Color quiet;
}

class SkinData {
  const SkinData(this.colors);
  final Shades colors;
}

class Skin extends InheritedWidget {
  const Skin({super.key, required this.data, required super.child});
  final SkinData data;
  static SkinData? of(BuildContext context, {bool listen = true}) => context.dependOnInheritedWidgetOfExactType<Skin>()?.data;
  @override
  bool updateShouldNotify(Skin old) => data != old.data;
}

/// What it gives has no colours.
class Basket {
  final int count = 0;
  static Basket of(BuildContext context) => Basket();
}
`,
  })
  const put = async (widget, imports = `\nimport 'theme/app_theme.dart';\nimport 'theme/skin.dart';\n`, more = {}) => {
    lab.put(PAGE, pageWith(widget, { imports, ...more }))
    lab.project.load({ edits: [], sources: {} })
    const model = await lab.project.model()
    return { ...model, look: model.elements[lab.at(PAGE, nameOf(widget))].className?.classes }
  }
  const { colors, theme } = await put(`Text('а')`)
  // Not what should not be used any more, not what is for the class itself, and not a longer way to something that is there already.
  assert.deepEqual(colors.filter((name) => /^[A-Z]/.test(name)), ['AppTheme.primary', 'AppTheme.inkText', 'AppTheme.line', 'AppTheme.never', 'AppColors.brand', 'AppColors.sand', 'Skin.colors.quiet'])
  assert.deepEqual(Object.keys(theme.typo).filter((name) => /^[A-Z]/.test(name)), ['AppTheme.bodyMedium', 'AppTheme.letters.price'])
  assert.deepEqual([lab.project.colors()['Skin.colors.quiet'], theme.typo['AppTheme.letters.price']], ['var(--color-Skin-colors-quiet)', 'var(--type-AppTheme-letters-price)'])
  assert.deepEqual(lab.project.added(), {
    keys: { AppTheme: ['primary', 'inkText', 'line', 'bodyMedium', 'letters.price'], Skin: ['colors.quiet'] },
    from: { AppTheme: 'package:shop/theme/app_theme.dart', Skin: 'package:shop/theme/skin.dart' },
  })
  // An app that never goes by the theme of Material is not offered that.
  assert.deepEqual([colors.includes('surface'), 'titleLarge' in theme.typo], [false, false])

  for (const [widget, look] of [
    [`Container(color: AppTheme.of(context).primary)`, 'bg-AppTheme.primary'],
    [`Container(color: AppTheme.of(context).line)`, 'bg-AppTheme.line'],
    [`Container(color: Skin.of(context)!.colors.quiet)`, 'bg-Skin.colors.quiet'],
    [`Container(color: Skin.of(context, listen: false)?.colors.quiet)`, 'bg-Skin.colors.quiet'],
    [`Container(color: AppTheme.never)`, 'bg-AppTheme.never'],
    [`Text('а', style: AppTheme.of(context).bodyMedium)`, 'textstyle-AppTheme.bodyMedium'],
    [`Text('а', style: AppTheme.of(context).letters.price)`, 'textstyle-AppTheme.letters.price'],
    // No colour of it.
    [`Container(width: AppTheme.of(context).gap)`, ''],
  ]) assert.equal((await put(widget)).look, look, widget)

  for (const [widget, changes, after, imports, more] of [
    [`Container(child: Text('а'))`, { '/bg': 'bg-AppTheme.inkText' }, `Container(color: AppTheme.of(context).inkText, child: Text('а'))`, ''],
    [`Container(color: AppTheme.of(context).primary)`, { '/bg': 'bg-AppTheme.inkText/50' }, `Container(color: AppTheme.of(context).inkText.withValues(alpha: 0.5))`],
    // It may be missing, says the type of this one.
    [`Container(child: Text('а'))`, { '/bg': 'bg-Skin.colors.quiet' }, `Container(color: Skin.of(context)!.colors.quiet, child: Text('а'))`],
    // A name that the code around has for it is taken.
    [`Container(child: Text('а'))`, { '/bg': 'bg-AppTheme.primary' }, `Container(color: skin.primary, child: Text('а'))`, undefined, { before: '    final skin = AppTheme.of(context);\n' }],
    [`Text('а', style: AppTheme.of(context).bodyMedium)`, { '/typo': 'textstyle-AppTheme.letters.price' }, `Text('а', style: AppTheme.of(context).letters.price)`],
    [`Text('а', style: AppTheme.of(context).bodyMedium)`, { '/weight': 'font-bold' }, `Text('а', style: AppTheme.of(context).bodyMedium.copyWith(fontWeight: FontWeight.bold))`],
  ]) {
    await put(widget, imports, more)
    await lab.project.stage({ type: 'class', target: lab.at(PAGE, nameOf(widget)), changes })
    assert.ok(lab.code(PAGE).includes(`return ${after};`), lab.code(PAGE))
    if (imports === '') assert.match(lab.code(PAGE), /import 'theme\/app_theme\.dart';/)
  }

  // One look that goes by it is enough.
  const { colors: all, theme: steps } = await put(`Container(color: Theme.of(context).colorScheme.surface, child: Text('а', style: Theme.of(context).textTheme.titleLarge))`, '')
  assert.deepEqual([all.includes('onSurface'), 'bodySmall' in steps.typo], [true, true])
})
