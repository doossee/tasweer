import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'
import { carry } from '../src/carry.js'
import { iconsOf, placesIn, setBy, stylesOf } from '../src/dart/icons.js'
import { plainDisputes } from '../src/disputes.js'
import { FlutterIcons } from '../src/flutter/icons.js'
import { SCREEN } from '../src/flutter/project.js'
import { drawnAs, fontOf, letterIn, letterOf } from '../src/glyphs.js'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
const MATERIAL = 'package:flutter/material.dart#Icons'
const SHAPES = 'package:shape_icons/shape_icons.dart#ShapeIcons'
const REGULAR = 'package:shape_icons/shape_icons.dart#ShapeIconsRegular'
const DUOTONE = 'package:shape_icons/shape_icons.dart#ShapeIconsDuotone'
const BRANDS = 'package:brand_icons/brand_icons.dart#BrandIcons'
const SIZES = `import '${SCREEN}';\n`
const imports = `import 'package:brand_icons/brand_icons.dart';\nimport 'package:shape_icons/shape_icons.dart';\n`

const lab = await shop()
/** A page with one widget, and the places of icons in it. */
function placesOf(widget, more) {
  lab.put(PAGE, pageWith(widget, more))
  lab.project.load({ edits: [], sources: {} })
  const { mods } = lab.project.scan()
  return placesIn(mods.get(PAGE), lab.project.libraries)
}
/** The code of one widget after an edit of an icon in it. */
async function swapped(widget, edit, { tag = null, code: whole = false, ...more } = {}) {
  placesOf(widget, more)
  await lab.project.stage({ type: 'icon', source: MATERIAL, ...edit, ...(tag ? { id: lab.at(PAGE, tag) } : { file: PAGE }) })
  const code = lab.code(PAGE)
  return whole ? code : code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}

test('за каждым именем набора стоит буква шрифта, как бы её ни объявили', () => {
  const { libraries } = lab.project
  const lettersOf = (source, style) => Object.fromEntries([...iconsOf(setBy(source, libraries), libraries, style)].map(([name, icon]) => [name, letterOf(icon)]))
  lab.project.scan()
  assert.deepEqual(lettersOf(MATERIAL), { favorite_border: `${0xe25c} MaterialIcons`, home: `${0xe318} MaterialIcons`, home_outlined: `${0xf107} MaterialIcons`, house: `${0xe318} MaterialIcons`, search: `${0xe567} MaterialIcons`, star: `${0xe5f9} MaterialIcons` })
  assert.deepEqual(lettersOf(BRANDS), { telegram: `${0xf2c6} packages/brand_icons/Brands`, github: `${0xf09b} packages/brand_icons/Brands` })
  assert.deepEqual(lettersOf(REGULAR), { house: `${0xe001} packages/shape_icons/ShapeRegular`, bell: `${0xe002} packages/shape_icons/ShapeRegular` })
  // One that is told its style gives another letter for each of them.
  assert.deepEqual(stylesOf(setBy(SHAPES, libraries), libraries), { values: ['regular', 'duotone'], usual: 'regular' })
  assert.deepEqual(lettersOf(SHAPES), lettersOf(REGULAR))
  assert.deepEqual(lettersOf(SHAPES, 'duotone'), lettersOf(DUOTONE))
  assert.deepEqual(iconsOf(setBy(DUOTONE, libraries), libraries).get('bell'), { code: 0xe021, family: 'packages/shape_icons/ShapeDuotone', kind: 'IconData', under: { code: 0xe022, family: 'packages/shape_icons/ShapeDuotone' } })
  assert.equal(stylesOf(setBy(MATERIAL, libraries), libraries), null)
  assert.deepEqual([setBy('package:flutter/material.dart#Nothing', libraries), setBy('package:gone/gone.dart#Icons', libraries), setBy('lucide-react', libraries)], [null, null, null])
})

test('место иконки: виджет, которому её сказали, или данные, и слова рядом с ней', () => {
  const told = (widget, more) => placesOf(widget, more).map(({ name, holder, way, words, line }) => [name, holder?.tag ?? null, way, words, line])
  assert.deepEqual(told(`Row(children: [const Icon(Icons.home), Text('Дом')])`), [['home', 'Icon', '', [], 8]])
  assert.deepEqual(told(`AppButton(label: 'Найти', icon: Icons.search, onPressed: () => show(Icons.star))`, { imports: `import 'widgets/app_button.dart';\n` }), [
    ['search', 'AppButton', 'icon', ['Найти'], 9],
    // What happens when it is pressed is no part of the button.
    ['star', null, 'Page/build/onPressed', ['Найти'], 9],
  ])
  assert.deepEqual(told(`Icon(isOpen ? Icons.home : Icons.home_outlined)`), [['home', 'Icon', '', [], 8], ['home_outlined', 'Icon', '', [], 8]])
  assert.deepEqual(told(`Row(children: [BrandIcon(BrandIcons.github), Icon(ShapeIcons.bell(ShapeStyle.duotone)), Icon(ShapeIconsRegular.bell)])`, { imports }).map(([name, tag]) => [name, tag]), [['github', 'BrandIcon'], ['bell', 'Icon'], ['bell', 'Icon']])
  // In data each of them stands with its own words.
  const before = `    const items = [(Icons.home, 'Дом'), (Icons.star, 'Лучшее')];\n    final byName = {'Мёд': Icons.star, 'Хлеб': Icons.search};\n`
  assert.deepEqual(told(`Text('а')`, { before }), [
    ['home', null, 'Page/build/items/0', ['Дом'], 8], ['star', null, 'Page/build/items/1', ['Лучшее'], 8],
    ['star', null, 'Page/build/byName/Мёд', ['Мёд'], 9], ['search', null, 'Page/build/byName/Хлеб', ['Хлеб'], 9],
  ])
  // Names that only look like those of icons.
  assert.deepEqual(told(`Text('а', style: TextStyle(color: Colors.red))`), [])
  assert.deepEqual(told(`Icon(Icons.nothing)`), [])
})

test('другая иконка того же набора — это другое имя на том же месте', async () => {
  assert.equal(await swapped(`const Icon(Icons.home, size: 20)`, { was: 'home', name: 'star' }, { tag: 'Icon' }), `const Icon(Icons.star, size: 20)`)
  assert.equal(await swapped(`Icon(isOpen ? Icons.home : Icons.search)`, { was: 'search', name: 'star' }, { tag: 'Icon' }), `Icon(isOpen ? Icons.home : Icons.star)`)
  assert.equal(await swapped(`Icon(ShapeIcons.house(ShapeStyle.duotone))`, { source: SHAPES, was: 'house', name: 'bell' }, { tag: 'Icon', imports }), `Icon(ShapeIcons.bell(ShapeStyle.duotone))`)
  assert.equal(
    await swapped(`Column(children: [for (final (icon, name) in [(Icons.home, 'Дом'), (Icons.home, 'Дача')]) Row(children: [Icon(icon), Text(name)])])`, { way: 'children/0/1', was: 'home', name: 'star' }, { tag: 'Column' }),
    `Column(children: [for (final (icon, name) in [(Icons.home, 'Дом'), (Icons.star, 'Дача')]) Row(children: [Icon(icon), Text(name)])])`,
  )
  const before = `    const items = [(Icons.home, 'Дом'), (Icons.home, 'Дача')];\n`
  assert.match(await swapped(`Text('а')`, { way: 'Page/build/items/1', was: 'home', name: 'star' }, { before, code: true }), /const items = \[\(Icons\.home, 'Дом'\), \(Icons\.star, 'Дача'\)\];/)
})

test('иконка другого набора приходит со своим импортом, а виджет для неё — со своим', async () => {
  const page = await swapped(`const Icon(Icons.home, size: 20)`, { source: REGULAR, from: MATERIAL, was: 'home', name: 'bell' }, { tag: 'Icon', code: true })
  assert.match(page, /^import 'package:flutter\/material\.dart';\nimport 'package:shape_icons\/shape_icons\.dart';\n/)
  assert.match(page, /return const Icon\(ShapeIconsRegular\.bell, size: 20\);/)
  // A set whose icons are given by functions has nothing that is known before the app runs.
  assert.equal(await swapped(`const Icon(Icons.home, size: 20)`, { source: SHAPES, from: MATERIAL, was: 'home', name: 'bell' }, { tag: 'Icon' }), `Icon(ShapeIcons.bell(), size: 20)`)
  assert.equal(await swapped(`const Row(children: [Icon(Icons.home), Text('Дом')])`, { source: SHAPES, from: MATERIAL, was: 'home', name: 'bell' }, { tag: 'Icon' }), `Row(children: [Icon(ShapeIcons.bell()), const Text('Дом')])`)
  // Its icons are of a class that Icon does not take.
  const brand = await swapped(`const Icon(Icons.home, size: 20)`, { source: BRANDS, from: MATERIAL, was: 'home', name: 'github' }, { tag: 'Icon', code: true })
  assert.match(brand, /import 'package:brand_icons\/brand_icons\.dart';/)
  assert.match(brand, /return const BrandIcon\(BrandIcons\.github, size: 20\);/)
  assert.equal(await swapped(`const BrandIcon(BrandIcons.github)`, { from: BRANDS, was: 'github', name: 'home' }, { tag: 'BrandIcon', imports }), `const Icon(Icons.home)`)
})

test('новая иконка встаёт в один ряд со словами и берёт размер, обычный для приложения', async () => {
  const put = async (widget, way, icon, { tag = 'Text', code: whole = false, others = null, ...more } = {}) => {
    lab.put('lib/others.dart', others && pageWith(others, more).replaceAll('Page', 'Others'))
    placesOf(widget, more)
    await lab.project.stage({ type: 'insert', place: { [way]: lab.at(PAGE, tag) }, icon: { name: 'star', source: MATERIAL, ...icon } })
    const code = lab.code(PAGE)
    return whole ? code : code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
  }
  // The only icon of the shop is 18 pixels large.
  assert.equal(await put(`Row(children: [Text('Дом')])`, 'before'), `Row(children: [const Icon(Icons.star, size: 18), Text('Дом')])`)
  assert.equal(await put(`Row(children: [Text('Дом')])`, 'after', { source: SHAPES, name: 'bell' }, { others: `Icon(ShapeIcons.house(), size: 24)`, imports }), `Row(children: [Text('Дом'), Icon(ShapeIcons.bell(), size: 18)])`)
  assert.equal(await put(`Row(children: [Text('Дом')])`, 'after', { source: BRANDS, name: 'github' }, { others: `Row(children: [BrandIcon(BrandIcons.telegram), BrandIcon(BrandIcons.github)])`, imports }), `Row(children: [Text('Дом'), const BrandIcon(BrandIcons.github)])`)
  assert.equal(await put(`FilledButton(onPressed: () {}, child: const Text('Купить'))`, 'before'), `FilledButton(onPressed: () {}, child: const Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 8,
      children: [
        Icon(Icons.star, size: 18),
        Text('Купить'),
      ],
    ))`)
  // Whatever the app counts its sizes in, the new ones are counted in as well.
  const scaled = await put(`Padding(padding: EdgeInsets.symmetric(horizontal: 16.w), child: Text('Дом'))`, 'after', {}, { others: `Row(children: [Icon(Icons.home, size: 20.r), Icon(Icons.home, size: 20.r)])`, imports: SIZES, code: true })
  assert.match(scaled, /child: Row\(\n +mainAxisSize: MainAxisSize\.min,\n +spacing: 8\.w,\n/)
  assert.match(scaled, /Icon\(Icons\.star, size: 20\.r\),/)
})

test('у иконки из пакета есть размер и цвет, как у обычной', async () => {
  placesOf(`Row(children: [const BrandIcon(BrandIcons.telegram, size: 20), Icon(Icons.home)])`, { imports })
  const { mods } = lab.project.scan()
  const [brand, plain] = ['BrandIcon', 'Icon'].map((tag) => mods.get(PAGE).elements.get(lab.at(PAGE, tag)).className)
  assert.deepEqual([brand.classes, brand.can], ['size-20', plain.can])
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'BrandIcon'), changes: { '/size': 'size-28' } })
  assert.match(lab.code(PAGE), /const BrandIcon\(BrandIcons\.telegram, size: 28\)/)
})

test('иконку на экране находят в коде по виджетам вокруг неё, а потом в данных', async () => {
  const find = (ids, names, said = [], source = MATERIAL) => lab.project.findIcon({ ids, source, names, said })
  lab.put('lib/shelf.dart', `import 'package:flutter/material.dart';\n\nclass Kind {\n  const Kind(this.name, this.icon);\n  final String name;\n  final IconData icon;\n}\n\nconst kinds = [Kind('Мёд', Icons.star), Kind('Дом', Icons.home), Kind('Дача', Icons.home)];\n`)
  placesOf(`Column(children: [AppButton(label: 'Найти', icon: Icons.search, onPressed: () {}), for (final kind in kinds) Row(children: [Icon(kind.icon), Text(kind.name)])])`, { imports: `import 'shelf.dart';\nimport 'widgets/app_button.dart';\n` })
  const button = lab.at(PAGE, 'AppButton')
  const inButton = lab.at('lib/widgets/app_button.dart', 'Icon')
  // The widget that shows it only passes on what the button has been told.
  assert.deepEqual(await find([inButton, button], ['search']), { places: [{ file: PAGE, line: 10, was: 'search', words: ['Найти'], way: 'icon', id: button, sources: [MATERIAL] }] })
  const inRow = lab.at(PAGE, 'Icon')
  const inData = (line, was, words, way) => ({ file: 'lib/shelf.dart', line, was, words, way, sources: [MATERIAL] })
  assert.deepEqual(await find([inRow], ['star']), { places: [inData(9, 'star', ['Мёд'], 'kinds/0')] })
  // Two things have the same one, and the words beside it tell which of them is meant.
  assert.deepEqual((await find([inRow], ['home', 'house'], ['Дача'])).places.map(({ way }) => way), ['kinds/2'])
  assert.deepEqual((await find([inRow], ['home', 'house'])).places.map(({ way }) => way), ['kinds/1', 'kinds/2'])
  assert.deepEqual(await find([inRow], ['home_outlined']), { places: [] })
  assert.deepEqual(await find([inRow], ['home'], [], 'package:gone/gone.dart#Icons'), { places: [] })
  const { icons, elements } = await lab.project.model()
  assert.deepEqual([icons, elements[inRow].icon, elements[button].icon], [[MATERIAL], undefined, undefined])
  lab.put('lib/shelf.dart', null)
})

test('приложению, в котором иконок ещё нет, предлагаются те, на которых сделаны его страницы', async () => {
  const page = (library, name) => `import 'package:flutter/${library}.dart';\n\nvoid main() => runApp(const ${name}(home: Text('а')));\n`
  const none = Object.fromEntries(['theme/colors', 'pages/cart_page', 'pages/home_page', 'widgets/app_badge', 'widgets/app_button', 'widgets/product_card'].map((file) => [`lib/${file}.dart`, null]))
  const setsOf = async (main, pubspec) => (await (await shop({ ...none, 'lib/main.dart': main, 'pubspec.yaml': `name: shop\n\ndependencies:\n  flutter:\n    sdk: flutter\n${pubspec}` })).project.model()).icons
  const [letters, material] = ['  cupertino_icons: ^2.0.0\n', '\nflutter:\n  uses-material-design: true\n']
  const APPLE = 'package:flutter/cupertino.dart#CupertinoIcons'
  // A new project brings both along, whatever it is made with.
  assert.deepEqual(await setsOf(page('material', 'MaterialApp'), letters + material), [MATERIAL])
  assert.deepEqual(await setsOf(page('cupertino', 'CupertinoApp'), letters + material), [APPLE])
  assert.deepEqual(await setsOf(page('cupertino', 'CupertinoApp'), material), [MATERIAL])
  assert.deepEqual(await setsOf(page('material', 'MaterialApp'), ''), [])
})

test('набор предлагают виджету, который возьмёт такие иконки', async () => {
  const setsFor = async (widget, tag, names, source) => {
    placesOf(widget, { imports: `${imports}import 'widgets/app_button.dart';\n` })
    const { places } = await lab.project.findIcon({ ids: [lab.at(PAGE, tag)], source, names })
    return places.map(({ sources }) => sources.map((one) => one.split('#')[1]).sort())
  }
  const all = `BrandIcon(BrandIcons.github), Icon(ShapeIcons.bell()), Icon(Icons.home)`
  // One that only shows an icon may become another one, and what else is told an icon may not.
  assert.deepEqual(await setsFor(`Row(children: [${all}])`, 'Icon', ['bell'], SHAPES), [['BrandIcons', 'Icons', 'ShapeIcons', 'ShapeIconsDuotone', 'ShapeIconsRegular']])
  assert.deepEqual(await setsFor(`Row(children: [${all}, AppButton(label: 'Найти', icon: Icons.search, onPressed: () {})])`, 'AppButton', ['search'], MATERIAL), [['Icons', 'ShapeIcons', 'ShapeIconsDuotone', 'ShapeIconsRegular']])
})

test('чего с иконкой не сделать, о том говорится', async () => {
  await assert.rejects(swapped(`Icon(Icons.home)`, { was: 'home', name: 'nothing' }, { tag: 'Icon' }), /Такой иконки в наборе нет/)
  await assert.rejects(swapped(`Icon(Icons.home)`, { was: 'star', name: 'search' }, { tag: 'Icon' }), /Иконка в коде уже другая/)
  await assert.rejects(swapped(`Icon(picked)`, { was: null, name: 'search' }, { tag: 'Icon' }), /решает код/)
  // A default can be only what is known before the app runs.
  const before = `    const items = [(Icons.home, 'Дом')];\n`
  await assert.rejects(swapped(`Text('а')`, { source: SHAPES, from: MATERIAL, way: 'Page/build/items/0', was: 'home', name: 'bell' }, { before }), /только постоянные значения/)
})

test('одна и та же иконка меняется одной правкой, а прежняя снимает её', async () => {
  placesOf(`Row(children: [const Icon(Icons.home), const Text('Дом')])`, { imports })
  const id = lab.at(PAGE, 'Icon')
  const to = (was, name, source = MATERIAL, from = undefined) => lab.project.stage({ type: 'icon', id: lab.at(PAGE, 'Icon'), was, name, source, way: '', ...(from && { from }) })
  await to('home', 'star')
  await to('star', 'search')
  assert.deepEqual(lab.project.edits.map(({ type, id, was, name }) => [type, id, was, name]), [['icon', id, 'home', 'search']])
  await to('search', 'bell', REGULAR, MATERIAL)
  assert.match(lab.code(PAGE), /const Icon\(ShapeIconsRegular\.bell\)/)
  assert.equal(lab.project.edits.length, 1)
  await to('bell', 'home', MATERIAL, REGULAR)
  assert.deepEqual(lab.project.edits, [])
})

test('правка иконки находит своё место в новой версии файла', async () => {
  const kinds = `const kinds = [('Мёд', Icons.star), ('Дом', Icons.home), ('Дача', Icons.home)];\n`
  const page = pageWith(`Row(children: [const Icon(Icons.home), const Text('Дом')])`) + kinds
  lab.put(PAGE, page)
  lab.project.load({ edits: [], sources: {} })
  const read = (code) => lab.project.parse(PAGE, code)
  const id = lab.at(PAGE, 'Icon')
  const inRow = { type: 'icon', uid: 'a', file: PAGE, rev: 'old', id, way: '', was: 'home', name: 'search', source: MATERIAL }
  const inData = { type: 'icon', uid: 'b', file: PAGE, rev: 'old', way: 'kinds/2/Дача', was: 'home', name: 'search', source: MATERIAL }
  const taken = (edit, changes, side) => {
    const after = changes.reduce((code, [from, to]) => {
      assert.ok(code.includes(from), from)
      return code.replace(from, to)
    }, page)
    const done = carry([edit], { file: PAGE, before: page, after }, { isModule: true, rev: 'new', parse: read, pick: () => side })
    const next = done.next.get(edit)
    return { kinds: done.disputes.map((d) => d.kind), next: next && [next.type, next.way, next.was, next.from], text: done.text, disputes: done.disputes.map((d) => ({ ...d, file: PAGE, texts: done.texts })) }
  }
  const way = placesIn(read(page), lab.project.libraries).at(-1).way
  assert.equal(way, 'kinds/2')
  inData.way = way
  // Whatever else has changed around it is of no interest.
  assert.deepEqual(taken(inRow, [['Row(children: [', "Row(children: [const Text('Новое'), "]]).next, ['icon', '', 'home', undefined])
  const listed = taken(inData, [["[('Мёд'", "[('Хлеб', Icons.home), ('Мёд'"]])
  assert.deepEqual([listed.kinds, listed.next], [[], ['icon', 'kinds/3', 'home', undefined]])
  assert.match(listed.text, /\('Дом', Icons\.home\), \('Дача', Icons\.search\)\]/)
  // Where the others have taken another icon, the person decides, and may have their own.
  const other = [['const Icon(Icons.home)', 'const Icon(Icons.star)']]
  assert.deepEqual([taken(inRow, other).kinds, taken(inRow, other).next], [['value'], undefined])
  assert.deepEqual(taken(inRow, other, 'mine').next, ['icon', '', 'star', undefined])
  const foreign = [['const Icon(Icons.home)', 'const Icon(ShapeIconsRegular.bell)'], [`material.dart';\n`, `material.dart';\nimport 'package:shape_icons/shape_icons.dart';\n`]]
  assert.deepEqual(taken(inRow, foreign, 'mine').next, ['icon', '', 'bell', REGULAR])
  assert.match(taken(inRow, foreign, 'mine').text, /const Icon\(Icons\.search\)/)
  // The editor shows both of them as they look.
  const said = (edit, changes) => plainDisputes(taken(edit, changes).disputes, () => ({ live: null, words: null }), new Map(), () => false, () => null).map((d) => ['base', 'mine', 'theirs'].map((side) => d[side].icon && `${d[side].icon.source.split('#')[1]}.${d[side].icon.name}`))
  assert.deepEqual(said(inRow, foreign), [['Icons.home', 'Icons.search', 'ShapeIconsRegular.bell']])
  assert.deepEqual(said(inData, [["('Дача', Icons.home)", "('Дача', Icons.star)"]]), [['Icons.home', 'Icons.search', 'Icons.star']])
})

test('наборы для редактора: имена по иконкам, рисунок буквой шрифта и иконка со страницы', async (t) => {
  const server = http.createServer((req, res) => res.end(req.url === '/assets/FontManifest.json' ? JSON.stringify([{ family: 'MaterialIcons', fonts: [] }, { family: 'packages/shape_icons/ShapeRegular', fonts: [] }, { family: 'packages/shape_icons/ShapeDuotone', fonts: [] }]) : ''))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  lab.project.scan()
  const icons = new FlutterIcons(() => lab.project, () => `http://127.0.0.1:${server.address().port}`)
  // One icon has two names, and the shorter one is the first.
  assert.deepEqual(await icons.all(MATERIAL), [['favorite_border'], ['home', 'house'], ['home_outlined'], ['search'], ['star']])
  assert.deepEqual(await icons.all(SHAPES), [['bell'], ['house']])
  // What the app has already tells in which style a new one should be drawn.
  placesOf(`Row(children: [Icon(Icons.home_outlined), Icon(Icons.home_outlined), Icon(ShapeIconsRegular.bell)])`, { imports })
  assert.deepEqual([icons.used(MATERIAL).filter((name) => name === 'home_outlined').length, icons.used(REGULAR), icons.used(BRANDS)], [2, ['bell'], []])
  // The app has no font for these.
  assert.equal(await icons.all(BRANDS), null)
  const [home, none] = await icons.draw(MATERIAL, ['home', 'nothing'], { size: 17 })
  assert.equal(none, null)
  assert.equal(home, `<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="currentColor" overflow="visible" data-glyph="${0xe318} MaterialIcons"><text x="12" y="12" font-size="24" text-anchor="middle" dominant-baseline="central" font-family="'tasweer MaterialIcons'">&#${0xe318};</text></svg>`)
  const [two] = await icons.draw(SHAPES, ['bell'], { weight: 'duotone' })
  assert.match(two, /<text [^>]* opacity="0\.2">&#57378;<\/text><text [^>]*>&#57377;<\/text>/)
  assert.deepEqual(letterIn(two.match(/data-glyph="([^"]+)"/)[1]), { code: 0xe021, family: 'packages/shape_icons/ShapeDuotone' })
  assert.deepEqual([letterIn(null), letterIn('MaterialIcons')], [null, null])
  // Nothing of a name gets out of its quotes.
  assert.doesNotMatch(drawnAs({ code: 1, family: `x'"><script>` }), /<script>|x'/)
  assert.equal(fontOf(`it's`), 'tasweer its')
  const met = (letter) => icons.find({ sources: [MATERIAL, SHAPES, DUOTONE], svg: `<svg class="tw4" data-glyph="${letter}"></svg>` })
  assert.deepEqual(await met(`${0xe318} MaterialIcons`), [{ source: MATERIAL, names: ['home', 'house'], look: {} }])
  assert.deepEqual(await met(`${0xe021} packages/shape_icons/ShapeDuotone`), [{ source: SHAPES, names: ['bell'], look: { weight: 'duotone' } }, { source: DUOTONE, names: ['bell'], look: {} }])
  assert.deepEqual(await met(`${0xe001} packages/shape_icons/ShapeRegular`), [{ source: SHAPES, names: ['house'], look: {} }])
  assert.deepEqual([await met('1 Shop'), await icons.find({ sources: [MATERIAL], svg: '<svg class="tw4"></svg>' })], [[], []])
})
