import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { carry } from '../src/carry.js'
import { nameAfter, placesIn } from '../src/dart/pictures.js'
import { assetsIn, besideList, isTaken, withAssets, withOther } from '../src/flutter/assets.js'
import { deskFor, pageWith, shop } from './flutter.js'
import { standIn } from './site.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
const png = (n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 0, 255, 254])
const svg = (n) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 ${n}h4"/></svg>`)
const imports = `import 'package:cached_network_image/cached_network_image.dart';\nimport 'package:flutter_svg/flutter_svg.dart';\n`

const lab = await shop()
/** A page with one widget, and the places of pictures in it. */
function placesOf(widget, more) {
  lab.put(PAGE, pageWith(widget, more))
  lab.project.load({ edits: [], sources: {} })
  const { mods } = lab.project.scan()
  return placesIn(mods.get(PAGE), lab.project.libraries)
}

/** The editor's server for a shop with pictures. */
async function gallery(t, files = {}) {
  const site = await shop(files)
  const full = (file) => path.join(site.root, file)
  const { call, desk } = await deskFor(t, site.root)
  const model = await call('model')
  const idOf = (tag, nth = 0) => Object.values(model.elements).filter((e) => e.file === PAGE && e.tag === tag)[nth].id
  const keep = async (bytes) => (await call('picture-keep', { data: bytes.toString('base64') })).kept
  const ids = (what) => [what].flat().map((one) => (one.includes(':') ? one : idOf(one)))
  return {
    ...site, call, desk, idOf, keep,
    code: (file) => desk.project.drafted().find((d) => d.file === file)?.code ?? site.onDisk(file),
    has: (file) => fs.existsSync(full(file)),
    bytes: (file) => fs.readFileSync(full(file)),
    /** Where the code names a picture of the page. */
    find: async (what, src, more) => {
      const { places, why, error } = await call('image', { ids: ids(what), src, ...more })
      if (error) throw new Error(error)
      return why ? { why, itself: places?.[0]?.file } : places.map(({ file, line, about }) => [file, line, ...(about ? [about] : [])])
    },
    /** Another picture in the place of one, with what the server says of it. */
    put: async (what, src, bytes, name, more = {}) => {
      const answer = await call('edit', { edit: { type: 'picture', ids: ids(what), src, kept: await keep(bytes), name, ...more }, title: 'Другая картинка', page: '/' })
      return answer.error ?? answer
    },
    /** The changed files of the project: lines that have come and gone, the name a picture is kept by, or that it is gone. */
    diff: async () => Object.fromEntries((await call('diff')).files.map(({ file, patch, picture, gone }) => [file, gone ? 'gone' : picture ? 'picture' : patch.split('\n').filter((l) => /^[+-]/.test(l)).map((l) => l[0] + l.slice(1).trim())])),
  }
}

test('место картинки: виджет, которому её сказали, имя среди картинок приложения или данные', () => {
  const told = (widget, more) => placesOf(widget, more).map(({ value, name, holder, way, behind }) => [value ?? name, holder?.tag ?? null, way, ...(behind ? [behind.name] : [])])
  assert.deepEqual(told(`Image.asset('assets/tea.png', width: 40)`), [['assets/tea.png', 'Image.asset', '']])
  assert.deepEqual(told(`CircleAvatar(backgroundImage: AssetImage('assets/me.jpg'))`), [['assets/me.jpg', 'CircleAvatar', 'backgroundImage']])
  assert.deepEqual(told(`Container(decoration: BoxDecoration(image: DecorationImage(image: NetworkImage('https://a.uz/b.webp'))))`), [['https://a.uz/b.webp', 'Container', 'decoration/image/image']])
  assert.deepEqual(told(`Image.asset(isNight ? 'assets/moon.png' : 'assets/sun.png')`), [['assets/moon.png', 'Image.asset', ''], ['assets/sun.png', 'Image.asset', '']])
  const before = `    const items = [(photo: 'assets/tea.png', name: 'Чай'), (photo: 'assets/' 'cake.png', name: 'Торт')];\n    final kind = items.first.name;\n`
  assert.deepEqual(told(`Image.asset('assets/$kind.png')`, { before }), [['assets/tea.png', null, 'Page/build/items/0/photo'], ['assets/cake.png', null, 'Page/build/items/1/photo'], ['assets/*.png', 'Image.asset', '']])
  // Names that only look like those of files.
  assert.deepEqual(told(`Row(children: [Text('a.png и b'), Text('/home'), Text('1.5')])`), [])
  lab.put('lib/images.dart', `abstract final class Images {\n  static const _base = 'assets';\n  static const tea = '$_base/tea.png';\n}\n`)
  assert.deepEqual(told(`Image.asset(Images.tea)`, { imports: `import 'images.dart';\n` }), [['assets/tea.png', 'Image.asset', '', 'tea']])
  lab.put('lib/images.dart', null)
})

test('pubspec.yaml: какие файлы приложение берёт с собой, и как в этот список попадает новый', () => {
  const list = `name: a\n\nflutter:\n  uses-material-design: true\n  assets:\n    - assets/images/ # фото\n    - path: assets/logo.svg\n      flavors:\n        - paid\n    - "assets/a b.png"\n\n  fonts:\n    - family: A\n`
  const whole = () => true
  assert.deepEqual(assetsIn(list), ['assets/images/', 'assets/logo.svg', 'assets/a b.png'])
  assert.deepEqual(['assets/images/tea.png', 'assets/images/2/tea.png', 'assets/logo.svg', 'assets/other.svg'].map((file) => isTaken(assetsIn(list), file)), [true, false, true, false])
  const added = (text, files, isWhole = whole) => withAssets(text, files, isWhole)
  assert.match(added(list, ['assets/icons/tea.svg', 'assets/icons/cup.svg']), /- "assets\/a b\.png"\n {4}- assets\/icons\/\n\n {2}fonts:/)
  assert.match(added(list, ['assets/my tea.svg'], () => false), /\n {4}- "assets\/my tea\.svg"\n/)
  assert.equal(added('flutter:\n  assets: [a.png]\n', ['b/c.png']), 'flutter:\n  assets: [a.png, b/]\n')
  assert.equal(added('name: a\nflutter:\n  uses-material-design: true\n', ['b/c.png']), 'name: a\nflutter:\n  uses-material-design: true\n  assets:\n    - b/\n')
  assert.equal(added('name: a\n', ['b/c.png']), 'name: a\n\nflutter:\n  assets:\n    - b/\n')
  assert.equal(added('flutter:\r\n  assets:\r\n    - a/\r\n', ['b/c.png']), 'flutter:\r\n  assets:\r\n    - a/\r\n    - b/\r\n')
  // A file that is named by itself gives its line to the one in its place.
  assert.equal(withOther(list, 'assets/logo.svg', 'assets/logo2.svg'), list.replace('logo.svg', 'logo2.svg'))
  assert.equal(withOther('flutter:\n  assets: [a.png, b.png]\n', 'a.png', 'a.webp'), 'flutter:\n  assets: [a.webp, b.png]\n')
  assert.equal(withOther(list, 'assets/images/tea.png', 'assets/images/tea.webp'), list)
  assert.equal(besideList(list), `name: a\n\nflutter:\n  uses-material-design: true\n\n  fonts:\n    - family: A\n`)
})

test('имя новой картинки — такое же, как у той, что стоит рядом', () => {
  const next = (name, was, is, ...taken) => nameAfter(name, was, is, (one) => taken.includes(one))
  assert.deepEqual(
    [next('logo', 'logo.png', 'tea.png'), next('logoImage', 'logo.png', 'green_tea.png'), next('IC_LOGO', 'logo.svg', 'green tea.svg'), next('kLogo', 'logo.png', 'tea.png'), next('hero', 'main-banner.png', 'tea.png'), next('logo', 'logo.png', 'tea.png', 'tea'), next('logo', 'logo.png', '3d.png')],
    ['tea', 'greenTeaImage', 'IC_GREEN_TEA', 'kTea', 'tea', 'tea2', 'picture3d'],
  )
})

const ASSETS = '\n  assets:\n    - assets/images/\n    - assets/icons/\n'
const PUBSPEC = `name: shop\n\ndependencies:\n  flutter_svg: ^2.0.0\n\nflutter:\n  uses-material-design: true${ASSETS}`
const PICTURES = { 'pubspec.yaml': PUBSPEC, 'assets/images/tea.png': png(1), 'assets/images/cake.png': png(2), 'assets/icons/leaf.svg': svg(1), 'assets/icons/cup.svg': svg(2) }
/** The code of a page with one widget, after another picture has taken the place of one in it. */
async function swapped(t, widget, tag, src, [bytes, name], { more, files, ...asked } = {}) {
  const site = await gallery(t, { ...PICTURES, ...files, [PAGE]: pageWith(widget, more) })
  const answer = await site.put(tag, src, bytes, name, asked)
  if (typeof answer === 'string') return answer
  const code = site.code(PAGE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}
const TEA = '/assets/assets/images/tea.png'
const CAKE = [png(2), 'x.png']

test('другая картинка на месте старой: меняется только адрес, а виджет — когда этот её не покажет', async (t) => {
  const now = (...args) => swapped(t, ...args)
  assert.equal(await now(`Image.asset('assets/images/tea.png', width: 40)`, 'Image.asset', TEA, CAKE), `Image.asset('assets/images/cake.png', width: 40)`)
  assert.equal(await now(`const CircleAvatar(backgroundImage: AssetImage("assets/images/tea.png"))`, 'CircleAvatar', TEA, CAKE), `const CircleAvatar(backgroundImage: AssetImage("assets/images/cake.png"))`)
  // One of the net gives its place to a file, with all that both widgets are told.
  const net = 'https://a.uz/tea.png'
  assert.equal(await now(`Image.network('${net}', width: 40, fit: BoxFit.cover)`, 'Image.network', net, CAKE), `Image.asset('assets/images/cake.png', width: 40, fit: BoxFit.cover)`)
  assert.equal(await now(`CachedNetworkImage(width: 40, imageUrl: '${net}', fit: BoxFit.cover)`, 'CachedNetworkImage', net, CAKE, { more: { imports } }), `Image.asset('assets/images/cake.png', width: 40, fit: BoxFit.cover)`)
  assert.equal(await now(`Container(decoration: const BoxDecoration(image: DecorationImage(image: NetworkImage('${net}'), fit: BoxFit.cover)))`, 'Container', net, CAKE), `Container(decoration: const BoxDecoration(image: DecorationImage(image: AssetImage('assets/images/cake.png'), fit: BoxFit.cover)))`)
  // A drawing has a widget of its own, and a photo of the package's knows nothing of a colour for all of it.
  assert.equal(await now(`Image.asset('assets/images/tea.png', width: 40, semanticLabel: 'Чай')`, 'Image.asset', TEA, [svg(2), 'x.svg']), `SvgPicture.asset('assets/icons/cup.svg', width: 40)`)
  assert.equal(await now(`SvgPicture.asset('assets/icons/leaf.svg', width: 40, colorFilter: const ColorFilter.mode(Colors.red, BlendMode.srcIn))`, 'SvgPicture.asset', '/assets/assets/icons/leaf.svg', CAKE, { more: { imports } }), `Image.asset('assets/images/cake.png', width: 40)`)
  assert.equal(await now(`Image.asset(isNight ? 'assets/images/tea.png' : 'assets/images/moon.png')`, 'Image.asset', TEA, CAKE), `Image.asset(isNight ? 'assets/images/cake.png' : 'assets/images/moon.png')`)
})

test('где картинке не встать, об этом говорится сразу', async (t) => {
  const now = (...args) => swapped(t, ...args)
  assert.match(await now(`CircleAvatar(backgroundImage: AssetImage('assets/images/tea.png'))`, 'CircleAvatar', TEA, [svg(2), 'x.svg']), /^Рисунок SVG здесь не показать/)
  assert.match(await now(`Image.asset(isNight ? 'assets/images/tea.png' : 'assets/images/moon.png')`, 'Image.asset', TEA, [svg(2), 'x.svg']), /^Какую картинку здесь показать, решает код/)
  // Without the package that draws them there are no drawings.
  const { packages, ...config } = JSON.parse(lab.onDisk('.dart_tool/package_config.json'))
  const bare = { '.dart_tool/package_config.json': JSON.stringify({ ...config, packages: packages.filter(({ name }) => name !== 'flutter_svg') }) }
  assert.match(await now(`Image.asset('assets/images/tea.png')`, 'Image.asset', TEA, [svg(2), 'x.svg'], { files: bare }), /пакета flutter_svg в проекте нет/)
  const site = await gallery(t, { ...PICTURES, [PAGE]: pageWith(`Image.asset('assets/images/tea.png')`) })
  const { error } = await site.call('picture-keep', { data: Buffer.concat([Buffer.from([0, 0, 0, 32]), Buffer.from('ftypavif'), Buffer.alloc(40)]).toString('base64') })
  assert.match(error, /Картинки AVIF Flutter показывает не на всех телефонах/)
})

const HOME = `import 'images.dart';\n`
const IMAGES = `abstract final class Images {\n  static const _base = 'assets/images';\n\n  static const tea = '$_base/tea.png'; // Чай\n  static const cake = '$_base/cake.png';\n}\n`

test('имя для всех картинок приложения: сменить картинку везде или только здесь', async (t) => {
  const page = pageWith(`Row(children: [Image.asset(Images.tea), Image.asset(Images.tea, width: 40), Image.asset(Images.cake)])`, { imports: HOME })
  const at = async () => gallery(t, { ...PICTURES, 'lib/images.dart': IMAGES, 'assets/images/new/one.png': png(9), [PAGE]: page })
  const site = await at()
  const second = site.idOf('Image.asset', 1)
  assert.deepEqual(await site.find(second, TEA), [['lib/images.dart', 4, 'Везде, где стоит эта картинка'], [PAGE, 9, 'Только здесь']])
  // One that is used once has nothing to ask about.
  assert.deepEqual(await site.find(site.idOf('Image.asset', 2), '/assets/assets/images/cake.png'), [['lib/images.dart', 5]])
  await site.put(second, TEA, ...CAKE, { index: 0 })
  assert.deepEqual(await site.diff(), { 'lib/images.dart': [`-static const tea = '$_base/tea.png'; // Чай`, `+static const tea = '$_base/cake.png'; // Чай`] })
  await site.call('undo', {})
  // Another file with a name of its own is called by it.
  await site.put(second, TEA, ...CAKE, { index: 1 })
  assert.deepEqual(await site.diff(), { [PAGE]: [`-return Row(children: [Image.asset(Images.tea), Image.asset(Images.tea, width: 40), Image.asset(Images.cake)]);`, `+return Row(children: [Image.asset(Images.tea), Image.asset(Images.cake, width: 40), Image.asset(Images.cake)]);`] })
  await site.call('undo', {})
  // A new one gets a name beside the others.
  await site.put(second, TEA, png(7), 'Зелёный чай.png', { index: 1 })
  assert.deepEqual(await site.diff(), {
    'lib/images.dart': [`+static const zelenyyChay = '$_base/zelenyy_chay.png';`],
    [PAGE]: [`-return Row(children: [Image.asset(Images.tea), Image.asset(Images.tea, width: 40), Image.asset(Images.cake)]);`, `+return Row(children: [Image.asset(Images.tea), Image.asset(Images.zelenyyChay, width: 40), Image.asset(Images.cake)]);`],
    'assets/images/zelenyy_chay.png': 'picture',
  })
  // All of it is one edit, and goes away together.
  await site.call('undo', {})
  assert.deepEqual(await site.diff(), {})
})

const SHELF = `class Product {
  const Product({required this.name, required this.photo, this.id = ''});
  final String id;
  final String name;
  final String photo;
}

const products = [
  Product(name: 'Чай', photo: 'assets/images/tea.png'),
  Product(name: 'Торт', photo: 'assets/images/cake.png'),
  Product(name: 'Чай в подарок', photo: 'assets/images/tea.png'),
];
`

test('картинка из данных: она меняется у той вещи, на которую нажали', async (t) => {
  const page = pageWith(`Column(children: [for (final one in products) Row(children: [Image.asset(one.photo), Text(one.name)])])`, { imports: `import 'products.dart';\n` })
  const site = await gallery(t, { ...PICTURES, 'lib/products.dart': SHELF, [PAGE]: page })
  const ids = [site.idOf('Image.asset'), site.idOf('Row')]
  assert.deepEqual(await site.find(ids, TEA, { nth: [[2, 3]], words: 'Чай в подарок' }), [['lib/products.dart', 11]])
  assert.deepEqual(await site.find(ids, TEA, { nth: [[0, 3]], words: 'Чай' }), [['lib/products.dart', 9]])
  // Nothing says which of them it is.
  assert.deepEqual(await site.find(ids, TEA, {}), [['lib/products.dart', 9, 'Чай'], ['lib/products.dart', 11, 'Чай в подарок']])
  await site.put(ids, TEA, ...CAKE, { nth: [[2, 3]], words: 'Чай в подарок' })
  assert.deepEqual(await site.diff(), { 'lib/products.dart': [`-Product(name: 'Чай в подарок', photo: 'assets/images/tea.png'),`, `+Product(name: 'Чай в подарок', photo: 'assets/images/cake.png'),`] })
  // A picture that the project does not name is not from its code.
  assert.deepEqual(await site.find(ids, 'https://a.uz/tea.png'), { why: 'Эта картинка приходит из данных, а не из кода приложения.', itself: undefined })
})

test('адрес, который собирает код: меняется часть адреса, а где её никто не говорит — сам файл', async (t) => {
  const row = (photo) => pageWith(`Column(children: [for (final one in products) Image.asset('assets/images/\${one.${photo}}.png')])`, { imports: `import 'products.dart';\n` })
  const shelf = SHELF.replaceAll(/assets\/images\/(\w+)\.png/g, '$1')
  const site = await gallery(t, { ...PICTURES, 'lib/products.dart': shelf, [PAGE]: row('photo') })
  const nth = { nth: [[1, 3]] }
  assert.deepEqual(await site.find('Image.asset', '/assets/assets/images/cake.png', nth), [['lib/products.dart', 10]])
  await site.put('Image.asset', '/assets/assets/images/cake.png', png(1), 'x.png', nth)
  assert.deepEqual(await site.diff(), { 'lib/products.dart': [`-Product(name: 'Торт', photo: 'cake'),`, `+Product(name: 'Торт', photo: 'tea'),`] })
  await site.call('undo', {})
  // By its id a thing is known everywhere, so it stays as it is, and the file gets other content.
  const other = await gallery(t, { ...PICTURES, 'lib/products.dart': SHELF.replaceAll(/photo: '[^']*'/g, `photo: '', id: 'cake'`), [PAGE]: row('id') })
  const asked = await other.find('Image.asset', '/assets/assets/images/cake.png', nth)
  assert.deepEqual(asked, [['assets/images/cake.png', null]])
  await other.put('Image.asset', '/assets/assets/images/cake.png', png(9), 'x.png', { ...nth, itself: 'assets/images/cake.png' })
  assert.deepEqual(await other.diff(), { 'assets/images/cake.png': 'picture' })
  await other.call('apply', {})
  assert.deepEqual(other.bytes('assets/images/cake.png'), png(9))
  await other.call('undo', {})
  assert.deepEqual(other.bytes('assets/images/cake.png'), png(2))
})

const LARGE = Buffer.concat([png(5), Buffer.alloc(1 << 20)])
const webp = (n) => Buffer.concat([Buffer.from('RIFF\x10\0\0\0WEBPVP8 ', 'latin1'), Buffer.from([n, 0, 255, 254, 9, 9, 9, 9])])

test('«Уменьшить»: лёгкая картинка встаёт везде, а старая уходит из проекта, если её больше никто не просит', async (t) => {
  const page = pageWith(`Column(children: [Image.asset('assets/photos/tea.png'), CircleAvatar(backgroundImage: AssetImage('assets/photos/tea.png'))])`)
  const at = (files = {}) => gallery(t, { ...PICTURES, 'assets/photos/tea.png': LARGE, 'pubspec.yaml': `${PUBSPEC}    - assets/photos/tea.png\n`, [PAGE]: page, ...files })
  const lighten = async (site) => site.call('picture-lighten', { pictures: [{ src: '/assets/assets/photos/tea.png', kept: await site.keep(webp(1)) }], title: 'Картинка легче' })
  const site = await at()
  assert.deepEqual((await site.call('picture-weigh', { all: ['/assets/assets/photos/tea.png'] })).weights, [{ bytes: LARGE.length, file: 'assets/photos/tea.png', heavy: true }])
  await lighten(site)
  const CODE = [`-return Column(children: [Image.asset('assets/photos/tea.png'), CircleAvatar(backgroundImage: AssetImage('assets/photos/tea.png'))]);`, `+return Column(children: [Image.asset('assets/photos/tea.webp'), CircleAvatar(backgroundImage: AssetImage('assets/photos/tea.webp'))]);`]
  const LIST = ['-- assets/photos/tea.png', '+- assets/photos/tea.webp']
  assert.deepEqual(await site.diff(), { [PAGE]: CODE, 'assets/photos/tea.webp': 'picture', 'assets/photos/tea.png': 'gone', 'pubspec.yaml': LIST })
  // Nothing happens to the files before «Применить», and an undo brings all of them back.
  assert.ok(site.has('assets/photos/tea.png') && !site.has('assets/photos/tea.webp'))
  await site.call('apply', {})
  assert.ok(!site.has('assets/photos/tea.png') && site.has('assets/photos/tea.webp'))
  await site.call('undo', {})
  assert.deepEqual([site.bytes('assets/photos/tea.png').length, site.has('assets/photos/tea.webp'), site.onDisk('pubspec.yaml').includes('tea.webp')], [LARGE.length, false, false])
  await site.call('redo', {})
  assert.ok(!site.has('assets/photos/tea.png') && site.has('assets/photos/tea.webp'))

  // The sign of the app is made of it, so it stays.
  const signed = await at({ 'pubspec.yaml': `${PUBSPEC}    - assets/photos/tea.png\n\nflutter_launcher_icons:\n  image_path: assets/photos/tea.png\n` })
  await lighten(signed)
  assert.deepEqual(await signed.diff(), { [PAGE]: CODE, 'assets/photos/tea.webp': 'picture', 'pubspec.yaml': ['+- assets/photos/tea.webp'] })
  // So it does when some data names it.
  const named = await at({ 'assets/data/teas.json': `[{ "photo": "assets/photos/tea.png" }]` })
  await lighten(named)
  assert.equal((await named.diff())['assets/photos/tea.png'], undefined)

  // Where the code puts the name together, the file keeps it, and so its kind too.
  const asked = await at({ 'lib/more.dart': pageWith(`Image.asset('assets/photos/\${kind}.png')`) })
  assert.deepEqual((await asked.call('picture-weigh', { all: ['/assets/assets/photos/tea.png'] })).weights, [{ bytes: LARGE.length, file: 'assets/photos/tea.png', heavy: true, itself: true }])
  // One with copies for sharper screens is not made lighter alone.
  const copied = await at({ 'assets/photos/2.0x/tea.png': LARGE })
  assert.deepEqual((await copied.call('picture-weigh', { all: ['/assets/assets/photos/tea.png'] })).weights, [{ bytes: LARGE.length, file: 'assets/photos/tea.png', heavy: false }])
  assert.match((await lighten(copied)).error, /есть копии для чётких экранов/)
})

test('«Забрать в проект»: картинка из интернета становится файлом, а список из данных остаётся как есть', async (t) => {
  const page = pageWith(`Column(children: [Image.network('https://a.uz/tea.png', width: 40), for (final one in products) CachedNetworkImage(imageUrl: one.photo)])`, { imports: `${imports}import 'products.dart';\n` })
  const site = await gallery(t, { ...PICTURES, 'lib/products.dart': SHELF.replaceAll('assets/images/', 'https://a.uz/shelf/'), [PAGE]: page })
  const [one, listed] = [{ ids: [site.idOf('Image.network')], src: 'https://a.uz/tea.png' }, { ids: [site.idOf('CachedNetworkImage')], src: 'https://a.uz/shelf/cake.png' }]
  assert.deepEqual((await site.call('picture-named', { all: [one, listed] })).named, [true, false])
  assert.match(await site.put(listed.ids, listed.src, png(3), 'cake.png'), /по адресу в интернете/)
  await site.call('picture-take', { pictures: [{ ...one, kept: await site.keep(png(3)), name: 'tea.png' }], title: 'Картинка в файлах проекта' })
  assert.equal((await site.diff())['assets/images/tea_2.png'], 'picture')
  assert.match(site.code(PAGE), /Image\.asset\('assets\/images\/tea_2\.png', width: 40\)/)
})

/** The look of a widget, and its code after a change of it. */
async function lookOf(widget, { tag = widget.match(/^(?:const )?([\w.]+)/)[1], ...more } = {}) {
  placesOf(widget, more)
  return (await lab.project.model()).elements[lab.at(PAGE, tag)].className
}
async function dressed(widget, changes, { tag = widget.match(/^(?:const )?([\w.]+)/)[1], ...more } = {}) {
  placesOf(widget, more)
  await lab.project.stage({ type: 'class', target: lab.at(PAGE, tag), changes })
  const code = lab.code(PAGE)
  return code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}'))
}

test('какая часть фото видна в рамке, говорит выравнивание', async () => {
  const photo = (more) => `Image.asset('a.png', width: 40${more})`
  for (const [more, classes] of [
    [', fit: BoxFit.cover', 'w-40 object-cover'],
    [', fit: BoxFit.cover, alignment: Alignment.topLeft', 'w-40 object-cover object-left-top'],
    [', alignment: const Alignment(-0.6, 0.4)', 'w-40 object-[20%_70%]'],
    [', alignment: AlignmentDirectional.bottomEnd', 'w-40 object-right-bottom'],
  ]) assert.equal((await lookOf(photo(more))).classes, classes, more)
  assert.equal(await dressed(photo(', fit: BoxFit.cover'), { '/fitAt': 'object-top' }), photo(', fit: BoxFit.cover, alignment: Alignment.topCenter'))
  assert.equal(await dressed(photo(', alignment: Alignment.topLeft'), { '/fitAt': 'object-[20%_70%]' }), photo(', alignment: const Alignment(-0.6, 0.4)'))
  assert.equal(await dressed(photo(', alignment: Alignment.topLeft'), { '/fitAt': null }), photo(''))
  // The same for a picture behind a block, and nothing of it for a block without one.
  const box = (more) => `Container(decoration: BoxDecoration(image: DecorationImage(image: AssetImage('a.png'), fit: BoxFit.cover${more})))`
  assert.equal(await dressed(box(''), { '/bgAt': 'bg-top' }), box(', alignment: Alignment.topCenter'))
  assert.ok((await lookOf(box(', alignment: Alignment.bottomRight'))).classes.split(' ').includes('bg-right-bottom'))
  assert.ok(!(await lookOf(`Container(color: Colors.white)`)).can.includes('bgAt'))
})

test('цвет рисунка из линий, а у фото — только если он уже сказан', async () => {
  const leaf = (more = '') => `SvgPicture.asset('a.svg', width: 24${more})`
  assert.equal((await lookOf(leaf(`, colorFilter: const ColorFilter.mode(Colors.red, BlendMode.srcIn)`), { imports })).classes, 'w-24 text-Colors.red')
  assert.equal(await dressed(leaf(), { '/color': 'text-primary' }, { imports }), leaf(', colorFilter: ColorFilter.mode(Theme.of(context).colorScheme.primary, BlendMode.srcIn)'))
  assert.equal(await dressed(leaf(`, colorFilter: const ColorFilter.mode(Colors.red, BlendMode.srcIn)`), { '/color': 'text-[#FF8800]' }, { imports }), leaf(`, colorFilter: const ColorFilter.mode(Color(0xFFFF8800), BlendMode.srcIn)`))
  assert.equal(await dressed(leaf(`, colorFilter: const ColorFilter.mode(Colors.red, BlendMode.srcIn)`), { '/color': null }, { imports }), leaf())
  assert.ok(!(await lookOf(`Image.asset('a.png')`)).can.includes('color'))
  assert.ok((await lookOf(`Image.asset('a.png', color: Colors.red)`)).can.includes('color'))
})

test('новая картинка: размер — по месту, имя — как у соседних, файл — в папке картинок', async (t) => {
  const page = (widget, more) => ({ ...PICTURES, [PAGE]: pageWith(widget, more) })
  const add = async (files, place, pictures, look) => {
    const site = await gallery(t, files)
    const all = await Promise.all(pictures.map(async ([bytes, name, width, height]) => ({ kept: await site.keep(bytes), name, width, height })))
    const { error } = await site.call('edit', { edit: { type: 'insert', place: place(site), pictures: all, look }, title: 'Картинка', page: '/' })
    assert.equal(error, undefined)
    const code = site.code(PAGE)
    return { site, code: code.slice(code.indexOf('return ') + 7, code.lastIndexOf(';\n  }\n}')).replace(/\s+/g, ' ') }
  }
  const text = (site) => ({ after: site.idOf('Text') })
  const row = await add(page(`Row(children: [Text('а')])`), text, [[png(7), 'pot.png', 800, 400]], { side: 100, room: 300 })
  assert.equal(row.code, `Row(children: [Text('а'), Image.asset('assets/images/pot.png', height: 100)])`)
  assert.equal((await row.site.diff())['assets/images/pot.png'], 'picture')
  // A wide one would not find room in the row.
  assert.equal((await add(page(`Row(children: [Text('а')])`), text, [[png(7), 'pot.png', 4000, 400]], { side: 100, room: 300 })).code, `Row(children: [Text('а'), Image.asset('assets/images/pot.png', width: 100, height: 100, fit: BoxFit.cover)])`)
  // Two come one after another, and a drawing has its own size.
  assert.equal((await add(page(`Column(children: [Text('а')])`), text, [[png(7), 'pot.png', 800, 400], [svg(9), 'star.svg']], {})).code, `Column(children: [Text('а'), Image.asset('assets/images/pot.png'), SvgPicture.asset('assets/icons/star.svg', width: 24, height: 24)])`)
  // A small one would be pulled over all of the width.
  assert.equal((await add(page(`Column(children: [Text('а')])`), text, [[png(7), 'pot.png', 80, 40]], { room: 300, stretch: true })).code, `Column(children: [Text('а'), Align(alignment: Alignment.centerLeft, child: Image.asset('assets/images/pot.png'))])`)
  // Where all pictures of the app have names, a new one gets a name too.
  const named = await add({ ...page(`Column(children: [Image.asset(Images.tea), Image.asset(Images.cake), Text('а')])`, { imports: HOME }), 'lib/images.dart': IMAGES }, text, [[png(7), 'pot.png', 800, 400]], {})
  assert.match(named.code, /Text\('а'\), Image\.asset\(Images\.pot\)/)
  assert.deepEqual((await named.site.diff())['lib/images.dart'], [`+static const pot = '$_base/pot.png';`])
})

test('картинка из чата встаёт в приложение вместе с ответом Claude, а pubspec.yaml дополняется сам', async (t) => {
  const claude = standIn(`
    const [, file, address] = text.match(/^  \\.tasweer\\/\\S+ \\([^)]+\\): ([^,\\n]+), в коде её адрес ([^,\\n]+)/m)
    const add = (code) => swap("Text('а')", "Text('а'), " + code)
    add(text.includes('Верни') ? "Image.asset('assets/old/cup.png')" : "Image.asset('" + address + "')")
    say(String(fs.existsSync(file)))`, PAGE)
  t.after(claude.end)
  const site = await gallery(t, { 'pubspec.yaml': 'name: shop\n\nflutter:\n  assets:\n    - assets/images/tea.png\n', 'assets/images/tea.png': png(1), 'assets/old/cup.png': png(3), 'assets/old/pot.png': png(2), [PAGE]: pageWith(`Column(children: [Text('а')])`) })
  const ask = async (text) => {
    const pictures = [{ data: png(4).toString('base64'), name: 'Летний баннер.png', width: 800, height: 400, kept: await site.keep(png(4)) }]
    await site.call('task-new', { id: site.idOf('Text'), text, label: 'Текст', pictures })
    for (let i = 0; i < 300; i++) {
      const { tasks } = await site.call('model')
      if (tasks.every(({ status }) => !['running', 'waiting'].includes(status))) return tasks[0]
      await new Promise((done) => setTimeout(done, 40))
    }
    throw new Error('Claude не ответил')
  }
  const { status, problem, turns } = await ask('Поставь это фото')
  assert.deepEqual([status, problem, turns[0].answer], ['done', '', 'true'])
  assert.match(claude.told()[0].text, /assets\/images\/letniy_banner\.png, в коде её адрес assets\/images\/letniy_banner\.png, 800 × 400/)
  const { [PAGE]: page, ...rest } = await site.diff()
  assert.match(page.at(-1), /Image\.asset\('assets\/images\/letniy_banner\.png'\)/)
  assert.deepEqual(rest, { 'assets/images/letniy_banner.png': 'picture', 'pubspec.yaml': ['+- assets/images/letniy_banner.png'] })
  await site.call('undo', {})
  assert.deepEqual(await site.diff(), {})
  // One that lies in the project, and yet does not go along with the app. What else is in that folder stays at home.
  await ask('Верни чашку')
  assert.deepEqual((await site.diff())['pubspec.yaml'], ['+- assets/old/cup.png'])
})

test('правка картинки переходит в новую версию файла и остаётся правкой картинки', async () => {
  const page = (...parts) => pageWith(`Column(children: [${parts.join(', ')}])`)
  const over = async (before, after, edit) => {
    lab.put(PAGE, before)
    lab.project.load({ edits: [], sources: {} })
    lab.project.scan()
    await lab.project.stage({ type: 'picture', ...edit, ...(edit.tag ? { id: lab.at(PAGE, edit.tag) } : { file: PAGE }) })
    const { edits } = lab.project
    const parse = (code) => lab.project.parse(PAGE, code)
    const { next, disputes, text } = carry(edits, { file: PAGE, before, after }, { isModule: true, rev: parse(after).rev, parse, pick: () => 'mine' })
    return { kinds: [...next.values()].map((one) => one?.type), disputes: disputes.map((d) => d.kind), text }
  }
  const [tea, cake] = [`Image.asset('assets/images/tea.png')`, `Image.asset('assets/images/cake.png')`]
  const edit = { tag: 'Image.asset', way: '', was: 'assets/images/tea.png', code: 'assets/images/cake.png' }
  const moved = await over(page(tea), page(`Text('а')`, `Padding(padding: const EdgeInsets.all(8), child: ${tea})`), edit)
  assert.deepEqual([moved.kinds, moved.disputes], [['picture'], []])
  assert.ok(moved.text.includes(`Padding(padding: const EdgeInsets.all(8), child: ${cake})`))
  // Both have put another one there, and the person takes their own.
  const both = await over(page(tea), page(`Image.asset('assets/images/pot.png')`), edit)
  assert.deepEqual([both.kinds, both.disputes, both.text.includes(cake)], [['picture'], ['value'], true])
  // In the data a picture is known by what stands around it.
  const list = (...rows) => page().replace('    return', `    const items = [${rows.map(([name, photo]) => `(name: '${name}', photo: 'assets/images/${photo}.png')`).join(', ')}];\n    return`)
  const data = await over(list(['Чай', 'tea'], ['Торт', 'cake']), list(['Кофе', 'pot'], ['Чай', 'tea'], ['Торт', 'cake']), { way: 'Page/build/items/0/photo', was: 'assets/images/tea.png', code: 'assets/images/cake.png' })
  assert.deepEqual([data.kinds, data.disputes], [['picture'], []])
  assert.ok(data.text.includes(`(name: 'Кофе', photo: 'assets/images/pot.png'), (name: 'Чай', photo: 'assets/images/cake.png')`))
})
