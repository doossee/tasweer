// What an app has beside its own code: what of it changes while the editor is open, and what the editor then knows of it.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { assetsIn, familiesIn, lettersIn, lookIn, settingsIn, withFamilies, withLetters } from '../src/flutter/assets.js'
import { readFiles, writeFiles } from '../src/flutter/manifest.js'
import { movedIn, packagesOf } from '../src/flutter/packages.js'
import { FlutterProject } from '../src/flutter/project.js'
import { Supplies } from '../src/flutter/supplies.js'
import { Taken } from '../src/flutter/taken.js'
import { shop } from './flutter.js'

const LIST = '.dart_tool/package_config.json'

test('в pubspec.yaml видно, что приложению сказано о нём самом и какие у него шрифты', () => {
  const list = `name: shop
dependencies:
  flutter:
    sdk: flutter

flutter:
  uses-material-design: true
  # The pictures.
  assets:
    - assets/pictures/
    - asset: assets/menu.json # with its own line
  fonts:
    - family: Menu
      fonts:
        - asset: assets/fonts/Menu.ttf
        - asset: "assets/fonts/Menu Bold.ttf" # the bold one
          weight: 700
    - family: Other
      fonts: [{ asset: none }]

dev_dependencies:
  flutter_lints: ^6.0.0
`
  assert.deepEqual(lettersIn(list), ['assets/fonts/Menu.ttf', 'assets/fonts/Menu Bold.ttf'])
  assert.ok(assetsIn(list).includes('assets/pictures/'))
  assert.match(settingsIn(list), /^ {2}uses-material-design: true\n/)
  assert.doesNotMatch(settingsIn(list), /pictures|menu\.json|flutter_lints|sdk/)
  // More files are no other settings, and neither are more packages.
  assert.equal(settingsIn(list.replace('    - assets/pictures/\n', '    - assets/pictures/\n    - assets/more/\n').replace('dev_dependencies:\n', 'dev_dependencies:\n  test: any\n')), settingsIn(list))
  assert.notEqual(settingsIn(list.replace('700', '600')), settingsIn(list))
  // Letters are told apart from all the rest.
  assert.equal(lookIn(list.replace('700', '600')), lookIn(list))
  assert.doesNotMatch(lookIn(list), /Menu|Other/)
  assert.notEqual(lookIn(list.replace('design: true', 'design: false')), lookIn(list))
  assert.match(lookIn(list.replace('\ndev_dependencies', '  generate: true\n\ndev_dependencies')), /generate: true/)
  assert.deepEqual([settingsIn('name: shop\n'), lettersIn('name: shop\n')], ['', []])
})

test('шрифты читаются из pubspec.yaml так, как их потом ждёт страница', () => {
  const list = `name: shop
flutter:
  fonts:
    - family: Menu
      fonts:
        - asset: assets/fonts/Menu.ttf
        - asset: 'assets/fonts/Menu Bold.ttf'
          weight: 700
          style: italic # both
        - weight: 300
          asset: assets/fonts/Light.ttf
    - fonts:
        - asset: packages/note/signs.ttf
      family: "Signs"
    - family: Nothing
  uses-material-design: true
  other:
    - asset: no/letters.ttf
`
  assert.deepEqual(familiesIn(list), [
    { family: 'Menu', fonts: [{ asset: 'assets/fonts/Menu.ttf' }, { asset: 'assets/fonts/Menu Bold.ttf', weight: 700, style: 'italic' }, { weight: 300, asset: 'assets/fonts/Light.ttf' }] },
    { family: 'Signs', fonts: [{ asset: 'packages/note/signs.ttf' }] },
  ])
  assert.deepEqual(familiesIn('name: shop\nflutter:\n  uses-material-design: true\n'), [])
  assert.deepEqual(familiesIn('name: shop\nfonts:\n  - family: Menu\n    fonts:\n      - asset: a.ttf\n'), [])
})

test('новый шрифт встаёт в pubspec.yaml так, как там уже написаны остальные', () => {
  const inter = { family: 'Inter', fonts: [{ asset: 'fonts/Inter.ttf' }, { asset: 'fonts/Inter Bold (new).ttf', weight: 700, style: 'italic' }] }
  const lines = (far) => ['- asset: fonts/Inter.ttf', '- asset: "fonts/Inter Bold (new).ttf"', '  weight: 700', '  style: italic'].map((line) => `${' '.repeat(far)}${line}\n`).join('')
  const whole = `  fonts:\n    - family: Inter\n      fonts:\n${lines(8)}`
  const cases = [
    ['name: a\n\ndependencies:\n  flutter:\n    sdk: flutter\n\n', `name: a\n\ndependencies:\n  flutter:\n    sdk: flutter\n\nflutter:\n${whole}`],
    ['name: a\nflutter:\n', `name: a\nflutter:\n${whole}`],
    ['flutter:\n  uses-material-design: true\n\n  # fonts:\n  #   - family: Schyler\n', `flutter:\n  uses-material-design: true\n${whole}\n  # fonts:\n  #   - family: Schyler\n`],
    ['flutter:\n  fonts: []\n  generate: true\n', `flutter:\n  fonts:\n    - family: Inter\n      fonts:\n${lines(8)}  generate: true\n`],
    ['flutter:\n  fonts:\n    - family: Mine\n      fonts:\n        - asset: mine.ttf\n          weight: 400\n  assets:\n    - a/\n', `flutter:\n  fonts:\n    - family: Mine\n      fonts:\n        - asset: mine.ttf\n          weight: 400\n    - family: Inter\n      fonts:\n${lines(8)}  assets:\n    - a/\n`],
    // Lists may be written without another step to the right, and with a line between two of them.
    ['flutter:\n  fonts:\n  - family: A\n    fonts:\n    - asset: a.ttf\n\n  - family: B\n    fonts:\n    - asset: b.ttf\n\n  # The end.\n\nother: 1\n', `flutter:\n  fonts:\n  - family: A\n    fonts:\n    - asset: a.ttf\n\n  - family: B\n    fonts:\n    - asset: b.ttf\n\n  - family: Inter\n    fonts:\n${lines(4)}\n  # The end.\n\nother: 1\n`],
    // Of a family that is there already only those come that it lacks.
    ['flutter:\n  fonts:\n    - family: Inter\n      fonts:\n        - asset: fonts/Inter.ttf\n          weight: 400\n    - family: B\n      fonts:\n        - asset: b.ttf\n', `flutter:\n  fonts:\n    - family: Inter\n      fonts:\n        - asset: fonts/Inter.ttf\n          weight: 400\n${lines(8).split('\n').slice(1).join('\n')}    - family: B\n      fonts:\n        - asset: b.ttf\n`],
  ]
  for (const [text, now] of cases) {
    assert.equal(withFamilies(text, [inter]), now)
    assert.equal(withFamilies(now, [inter]), now)
    assert.deepEqual(familiesIn(now).find(({ family }) => family === 'Inter').fonts.map(({ asset }) => asset), inter.fonts.map(({ asset }) => asset))
  }
  const windows = cases[2].map((text) => text.replaceAll('\n', '\r\n'))
  assert.equal(withFamilies(windows[0], [inter]), windows[1])
})

test('библиотеке шрифтов её файлы достаются среди остальных, и только те, которых там ещё нет', () => {
  const list = 'flutter:\n  assets:\n    - assets/fonts/\n    - google/Inter-Regular.ttf\n'
  assert.equal(withLetters(list, { takes: ['assets/fonts/Inter-Bold.ttf', 'google/Inter-Regular.ttf'] }), list)
  assert.equal(withLetters(list, { takes: ['google/Inter-Bold.ttf'] }), `${list}    - google/Inter-Bold.ttf\n`)
})

test('странице отдаётся то, что приложение берёт с собой сейчас, и ничего больше', async (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-taken-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), text)
  }
  const files = {
    'copy/pubspec.yaml': 'name: shop\nflutter:\n  assets:\n    - assets/data/\n    - .env\n    - packages/note/hint.json\n    - assets/none.json\n  fonts:\n    - family: Menu\n      fonts:\n        - asset: assets/fonts/Menu.ttf\n',
    'copy/assets/data/menu.json': '{}', 'copy/assets/data/чай и кофе.json': '{}', 'copy/assets/data/song.mp3': '', 'copy/assets/data/more/deep.json': '{}', 'copy/assets/fonts/Menu.ttf': '', 'copy/assets/secret.json': '{}', 'copy/.env': 'A=1', 'copy/lib/own.json': '{}',
    'note/pubspec.yaml': 'name: note\nflutter:\n  assets:\n    - assets/signs.txt\n  fonts:\n    - family: Signs\n      fonts:\n        - asset: lib/fonts/signs.otf\n', 'note/assets/signs.txt': '', 'note/lib/fonts/signs.otf': '', 'note/lib/hint.json': '', 'note/lib/other.json': '',
    'made/pubspec.yaml': 'name: made\nflutter:\n  assets:\n    - path: assets/plan.json\n      transformers:\n        - package: planner\n', 'made/assets/plan.json': '{}',
  }
  for (const [file, text] of Object.entries(files)) put(file, text)
  const taken = new Taken({ dir: path.join(dir, 'copy'), name: 'shop', packages: () => new Map(['note', 'made', 'shop'].map((name) => [name, { root: path.join(dir, name), lib: path.join(dir, name, 'lib') }])) })
  const at = (name) => {
    const { file, type, isPlain } = taken.at(`/assets/${name}`) ?? {}
    return file ? [path.relative(dir, file).split(path.sep).join('/'), type.split(';')[0], isPlain] : null
  }
  assert.deepEqual(at('assets/data/menu.json'), ['copy/assets/data/menu.json', 'application/json', true])
  const name = encodeURIComponent('чай и кофе.json')
  for (const wrapped of [name, encodeURIComponent(name)]) assert.equal(at(`assets/data/${wrapped}`)?.[0], 'copy/assets/data/чай и кофе.json')
  assert.deepEqual(at('.env'), ['copy/.env', 'text/plain', true])
  assert.deepEqual(at('assets/fonts/Menu.ttf'), ['copy/assets/fonts/Menu.ttf', 'application/octet-stream', true])
  // Flutter knows better what a browser is to hear of a song, as long as it has it.
  assert.deepEqual(at('assets/data/song.mp3'), ['copy/assets/data/song.mp3', 'application/octet-stream', false])
  assert.deepEqual(at('packages/note/assets/signs.txt'), ['note/assets/signs.txt', 'text/plain', true])
  assert.deepEqual(at('packages/note/lib/fonts/signs.otf'), ['note/lib/fonts/signs.otf', 'application/octet-stream', true])
  assert.equal(at('packages/note/hint.json')?.[0], 'note/lib/hint.json')
  // Only Flutter can make this one.
  assert.deepEqual(at('packages/made/assets/plan.json'), ['made/assets/plan.json', 'application/json', false])
  for (const none of ['assets/secret.json', 'assets/none.json', 'assets/data/more/deep.json', 'assets/data/../secret.json', 'assets/data/%2E%2E/secret.json', 'packages/note/other.json', 'packages/gone/a.json', 'packages/shop/own.json', 'pubspec.yaml', '', '%', 'assets/data/']) assert.equal(at(none), null, none)
  assert.equal(taken.at('/other/assets/data/menu.json'), null)

  const list = [{ family: 'MaterialIcons', fonts: [{ asset: 'fonts/m.otf' }] }, { family: 'Menu', fonts: [{ weight: 400, asset: 'assets/fonts/Menu.ttf' }] }]
  assert.deepEqual(taken.among(list), list)
  taken.renew()
  assert.deepEqual(taken.among(list), [...list, { family: 'packages/note/Signs', fonts: [{ asset: 'packages/note/lib/fonts/signs.otf' }] }])
  put('copy/pubspec.yaml', `${files['copy/pubspec.yaml']}        - asset: assets/fonts/Menu Bold.ttf\n          weight: 700\n`)
  const both = { family: 'Menu', fonts: [{ weight: 400, asset: 'assets/fonts/Menu.ttf' }, { asset: 'assets/fonts/Menu Bold.ttf', weight: 700 }] }
  assert.deepEqual(taken.among(list)[1], both)
  const asFlutterSays = [{ ...both, fonts: [both.fonts[0], { weight: 700, asset: 'assets/fonts/Menu%20Bold.ttf' }] }]
  assert.deepEqual(taken.among(asFlutterSays)[0], asFlutterSays[0])
  // Those of the drafts are not in the folder of the app yet.
  put('kept/inter.ttf', '')
  taken.letters = () => ({ families: [{ family: 'Inter', fonts: [{ asset: 'assets/fonts/Inter.ttf' }] }], at: (asset) => (asset === 'assets/fonts/Inter.ttf' ? path.join(dir, 'kept/inter.ttf') : null) })
  assert.deepEqual(taken.among([]).map(({ family }) => family), ['Menu', 'Inter', 'packages/note/Signs'])
  assert.deepEqual(at('assets/fonts/Inter.ttf'), ['kept/inter.ttf', 'application/octet-stream', true])
  assert.equal(at('assets/fonts/Lora.ttf'), null)
  assert.deepEqual(at('assets/fonts/Menu.ttf'), ['copy/assets/fonts/Menu.ttf', 'application/octet-stream', true])
})

test('о том, что появилось у приложения, сказано один раз и только когда это действительно новое', async (t) => {
  const { root, put, onDisk } = await shop()
  const change = (by) => put(LIST, JSON.stringify(by(JSON.parse(onDisk(LIST)))))
  change((config) => ({ ...config, flutterVersion: '3.50.0' }))
  const [supplies, brought] = [new Supplies(root), []]
  supplies.watch((what) => brought.push(what))
  t.after(() => supplies.close())
  /** So long it takes until something is told, if anything is. */
  const after = async (make) => {
    make()
    await new Promise((done) => setTimeout(done, 1300))
    return brought.splice(0)
  }
  const none = { isOfAnother: false, hasPackages: false, hasLetters: false, gone: [], isFull: false }
  assert.deepEqual(await after(() => {}), [])
  assert.deepEqual(await after(() => change((config) => ({ ...config, generated: 'now' }))), [])
  assert.deepEqual(await after(() => change((config) => ({ ...config, packages: config.packages.slice(1) }))), [{ ...none, hasPackages: true, isFull: true }])
  const settings = onDisk('pubspec.yaml')
  assert.deepEqual(await after(() => put('pubspec.yaml', `${settings}  assets:\n    - assets/tea.png\n`)), [none])
  // It is there only now, and no app has to begin anew for a picture.
  assert.deepEqual(await after(() => put('assets/tea.png', 'tea')), [none])
  assert.deepEqual(await after(() => put('pubspec.yaml', settings.replace('uses-material-design: true', 'uses-material-design: false'))), [{ ...none, isFull: true }])
  // What the app reads once is not looked at by anybody else.
  const more = `${settings}  assets:\n    - .env\n  fonts:\n    - family: Menu\n      fonts:\n        - asset: assets/Menu.ttf\n`
  assert.deepEqual(await after(() => (put('.env', 'A=1'), put('assets/Menu.ttf', 'one'), put('pubspec.yaml', more))), [{ ...none, hasLetters: true, isFull: true }])
  assert.deepEqual(await after(() => put('.env', 'A=22')), [{ ...none, isFull: true }])
  // The page has read this file already, and would not read it again.
  assert.deepEqual(await after(() => put('assets/Menu.ttf', 'another')), [{ ...none, isFull: true }])
  assert.deepEqual(await after(() => put('assets/Other.ttf', 'of nobody')), [])
  // New letters come onto the page while the app runs. Of those that are gone the code may have words left.
  const tea = `${more}    - family: Tea\n      fonts:\n        - asset: assets/Tea.ttf\n`
  assert.deepEqual(await after(() => put('pubspec.yaml', tea)), [{ ...none, hasLetters: true }])
  assert.deepEqual(await after(() => put('assets/Tea.ttf', 'tea')), [{ ...none, hasLetters: true }])
  assert.deepEqual(await after(() => put('pubspec.yaml', more)), [{ ...none, gone: ['Tea'] }])
  const whole = onDisk(LIST)
  assert.deepEqual(await after(() => put(LIST, whole.slice(0, 90))), [])
  assert.deepEqual(await after(() => put(LIST, whole)), [])
  assert.deepEqual(await after(() => change((config) => ({ ...config, flutterVersion: '3.51.0' }))), [{ ...none, isOfAnother: true }])
})

test('проект, у которого сменились пакеты, читается так же, как открытый заново, но остальное не читает ещё раз', async (t) => {
  const note = (text) => `import 'package:flutter/material.dart';\n\nclass Note extends StatelessWidget {\n  const Note(this.${text}, {super.key, this.size = 8});\n\n  final String ${text};\n  final double size;\n\n  @override\n  Widget build(BuildContext context) => Text(${text});\n}\n`
  const kept = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-pub-')))
  t.after(() => fs.rmSync(kept, { recursive: true, force: true }))
  for (const [file, text] of Object.entries({ 'note/lib/note.dart': note('text'), 'note-2/lib/note.dart': note('label'), 'kit/lib/kit.dart': "export 'package:note/note.dart';\n" })) {
    fs.mkdirSync(path.dirname(path.join(kept, file)), { recursive: true })
    fs.writeFileSync(path.join(kept, file), text)
  }
  const { root, put, onDisk, project } = await shop({
    'lib/notes.dart': "import 'package:flutter/material.dart';\nimport 'package:kit/kit.dart';\n\nclass Notes extends StatelessWidget {\n  const Notes({super.key});\n\n  @override\n  Widget build(BuildContext context) => const Column(children: [Note('Чай', size: 12), Text('Кофе')]);\n}\n",
  })
  const config = JSON.parse(onDisk(LIST))
  let time = Date.now()
  const bring = (...names) => {
    put(LIST, JSON.stringify({ ...config, packages: [...config.packages, ...names.map((name) => ({ name: name.split('-')[0], rootUri: pathToFileURL(path.join(kept, name)).href, packageUri: 'lib/', languageVersion: '3.8' }))] }))
    // Some systems count the time of a file in whole seconds.
    time += 1000
    fs.utimesSync(path.join(root, LIST), time / 1000, time / 1000)
  }
  const anew = async () => {
    const other = new FlutterProject({ root, options: {}, base: '/__tasweer', publicDir: '', resolve: async () => null })
    await other.loadPalette()
    return other.model()
  }
  await project.model()
  const material = path.join(packagesOf(root).dirs.get('flutter').lib, 'material.dart')
  const had = project.libraries.unit(material)
  const seen = []
  // The page takes the widget from a package that has it from another one, and only that other one changes.
  for (const names of [['kit', 'note'], ['kit', 'note-2'], ['kit'], [], ['kit', 'note']]) {
    bring(...names)
    const model = await project.model()
    assert.deepEqual(model, await anew())
    seen.push(Object.values(model.elements).find(({ file, tag }) => file === 'lib/notes.dart' && tag === 'Note')?.props ?? null)
    assert.equal(project.libraries.unit(material), had, 'Flutter остался тем же, и читать его заново незачем')
  }
  assert.deepEqual(seen, [{ text: 'Чай', size: 12 }, { label: 'Чай', size: 12 }, null, null, { text: 'Чай', size: 12 }])
  // With nothing in the place of the list all goes on as it was.
  const { packages } = project.lib
  put(LIST, null)
  project.learn()
  assert.equal(project.lib.packages, packages)
  put(LIST, '{"packages": [')
  project.learn()
  assert.equal(project.lib.packages, packages)
})

test('пакеты другого Flutter – другие, хотя стоят там же', async () => {
  const { root } = await shop()
  const found = packagesOf(root)
  assert.deepEqual([...movedIn(found, packagesOf(root))], [])
  assert.deepEqual([...movedIn(found, { ...found, version: '3.51.0' })], [...found.dirs.keys()])
  const dirs = new Map([...found.dirs].filter(([name]) => name !== 'gap'))
  assert.deepEqual([...movedIn(found, { ...found, dirs })], ['gap'])
  assert.deepEqual([...movedIn({ ...found, dirs }, found)], ['gap'])
  assert.equal(found.homeOf(path.join(found.dirs.get('gap').lib, 'src', 'gap.dart')), 'gap')
  assert.equal(found.homeOf(path.join(root, 'pubspec.yaml')), null)
})

test('список файлов приложения читается и пишется так же, как у Flutter', () => {
  // Written by Flutter 3.50 itself, for a picture with finer ones beside it.
  const said = '"DQEHE2Fzc2V0cy/Qp9Cw0LkgMC5wbmcMAw0BBwVhc3NldAcTYXNzZXRzL9Cn0LDQuSAwLnBuZw0CBwVhc3NldAcRYXNzZXRzLzIuMHgvMC5wbmcHA2RwcgYAAAAAAAAAAAAAAAAAAEANAgcFYXNzZXQHEGFzc2V0cy8zLjV4Ly5wbmcHA2RwcgYAAAAAAAAAAAAAAAAADEA="'
  const files = readFiles(said)
  assert.deepEqual([...files].map(([name, kinds]) => [name, kinds.map((one) => Object.fromEntries(one))]), [['assets/Чай 0.png', [{ asset: 'assets/Чай 0.png' }, { asset: 'assets/2.0x/0.png', dpr: 2 }, { asset: 'assets/3.5x/.png', dpr: 3.5 }]]])
  assert.equal(writeFiles(files), said)
  // With many of them the head of the list is longer, and so is the name of one.
  for (const many of [253, 254, 70_000]) {
    const all = new Map(Array.from({ length: many }, (_, i) => [`${'long/'.repeat(i % 60)}${i}.png`, [new Map([['asset', `${i}.png`], ['dpr', i / 2]])]]))
    assert.deepEqual(readFiles(writeFiles(all)), all, String(many))
  }
})
