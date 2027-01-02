// The app and its copy that Tasweer shows: what is written in the folder and what is a draft comes into the copy, and the tool of Flutter is asked to go on with that or to begin anew.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFiles } from '../src/flutter/manifest.js'
import { visit } from '../src/flutter/socket.js'
import { shop } from './flutter.js'
import { standInGoogle } from './google.js'

const at = (name) => fileURLToPath(new URL(name, import.meta.url))
const HOME = 'lib/pages/home_page.dart'
/** The list of packages. */
const LIST = '.dart_tool/package_config.json'

/** Packages in a folder of their own, as pub keeps them. @returns {(name: string) => object} what stands in the list for one of them */
function kept(t, files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-pub-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), text)
  }
  return (name) => ({ name, rootUri: pathToFileURL(path.join(dir, name)).href, packageUri: 'lib/', languageVersion: '3.8' })
}
/** A file with a widget. */
const widget = (name, text = `'Заметка'`) => `import 'package:flutter/material.dart';\n\nclass ${name} extends StatelessWidget {\n  const ${name}({super.key});\n\n  @override\n  Widget build(BuildContext context) => const Text(${text});\n}\n`

/** The shop in the editor, with something in the place of Flutter that only says yes. `during` is what happens in its folder while the app is made for the first time, and `packages` are those that it has beside the usual ones. */
async function openShop(t, { files, during, packages = [] } = {}) {
  const { root, put, onDisk } = await shop(files)
  const listed = (change) => put(LIST, JSON.stringify(change(JSON.parse(onDisk(LIST)))))
  listed((config) => ({ ...config, packages: [...config.packages, ...packages], flutterRoot: at('./flutter/sdk'), flutterVersion: '3.50.0' }))
  const [copy, go] = [path.join(root, '.tasweer', 'flutter'), path.join(root, '.dart_tool', 'go')]
  const editor = fork(at('../bin/tasweer.js'), [root], { silent: true, env: { ...process.env, INIT_CWD: '', CI: '1', TASWEER_OFFLINE: '1', TOOL_WAITS: go } })
  t.after(() => new Promise((done) => (editor.once('exit', done), editor.kill())))
  let said = ''
  for (const from of [editor.stdout, editor.stderr]) from.setEncoding('utf8').on('data', (text) => (said += text))
  const wait = async (what) => {
    for (let n = 0; n < 400; n++) {
      const found = what()
      if (found) return found
      await new Promise((done) => setTimeout(done, 25))
    }
    throw new Error(`Не дождались: ${what}\n${said}`)
  }
  const asked = () => (fs.existsSync(path.join(copy, '.dart_tool', 'asked.txt')) ? fs.readFileSync(path.join(copy, '.dart_tool', 'asked.txt'), 'utf8').trim().split('\n') : [])
  let address = null
  editor.on('message', ({ url, error }) => (address = url ?? error ?? address))
  await wait(() => asked().length)
  await during?.({ put, root })
  fs.writeFileSync(go, '')
  const { origin } = new URL(await wait(() => address))
  const call = async (name, body) => (await fetch(`${origin}/__tasweer/${name}`, body && { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })).json()
  return {
    root, put, onDisk, asked, wait, call, origin,
    /** What stands at an address of the app. */
    seen: async (address) => (await fetch(`${origin}${address}`, { headers: { accept: 'text/html' } })).text(),
    /** Keeps the tool from making the app once more until it `goes`. */
    holds: () => fs.rmSync(go),
    goes: () => fs.writeFileSync(go, ''),
    /** Lets the tool hang up on the next one who asks for a file. */
    hangs: () => fs.writeFileSync(path.join(copy, '.dart_tool', 'hangs.txt'), ''),
    /** From now on a line with these words is code that cannot be made into an app. */
    refuses: (words) => fs.writeFileSync(path.join(copy, '.dart_tool', 'refuses.txt'), words),
    /** Lets the tool end by itself when it is asked the next time. */
    dies: () => fs.writeFileSync(path.join(copy, '.dart_tool', 'dies.txt'), ''),
    /** Changes a file of the project, as somebody does it in another program. */
    swap: (file, was, is) => put(file, onDisk(file).replace(was, () => is)),
    /** Writes the list of packages as pub does. */
    bring: (change) => listed((config) => ({ ...config, packages: change(config.packages) })),
    /** The line by which a page of the app hears the news. */
    listen: (page, heard = () => {}, from = origin) => visit(`${origin}/__tasweer/flutter/news?page=${page}`, { heard: (text) => heard(...JSON.parse(text)) }, { origin: from }),
    /** A page of the app that is there, and what it hears. */
    async page(name) {
      const news = []
      const told = (what) => news.filter(([name]) => name === what).map(([, said]) => said)
      const line = await this.listen(name, (...one) => news.push(one))
      await wait(() => news.length)
      const isHere = () => fetch(`${origin}/__tasweer/flutter/there?page=${name}`, { method: 'POST', headers: { origin } })
      await isHere()
      return {
        news, told, isHere, close: () => line.close(),
        /** What it has been told to be wrong, one after another. */
        problems: () => told('problem').map(({ text }) => text),
        /** How many widgets with such a name it knows in the first page by now. */
        known: (tag) => news.findLast(([what, { files }]) => what === 'places' && files['pages/home_page.dart'])[1].files['pages/home_page.dart'].filter((place) => place.tag === tag).length,
      }
    },
    /** A file as the app has it. */
    shown: (file) => (fs.existsSync(path.join(copy, file)) ? fs.readFileSync(path.join(copy, file), 'utf8') : null),
    /** The id of a widget. */
    at: async (tag, nth = 0) => Object.values((await call('model')).elements).filter((el) => el.file === HOME && el.tag === tag)[nth].id,
  }
}

test('что изменили в папке, пока приложение собиралось в первый раз, видно, как только оно готово', async (t) => {
  const lab = await openShop(t, {
    files: { 'lib/old.dart': 'const old = 1;\n' },
    during({ put, root }) {
      put('lib/main.dart', fs.readFileSync(path.join(root, 'lib/main.dart'), 'utf8').replace('Лавка', 'Пекарня'))
      put('lib/pages/new_page.dart', 'const fresh = 1;\n')
      put('lib/old.dart', null)
    },
  })
  // The system of a Mac may tell of one of these files a moment after the others, and by then the app is up.
  await lab.wait(() => lab.shown('lib/main.dart').includes('Пекарня') && lab.shown('lib/old.dart') === null && lab.shown('lib/pages/new_page.dart'))
  assert.match(lab.shown('lib/pages/new_page.dart'), /fresh = 1/)
  await lab.wait(() => lab.asked().length > 1)
  assert.deepEqual([...new Set(lab.asked())], ['run', 'reload'])
})

test('правка и изменения в папке приходят в приложение, а с тем, что оно сделало при запуске, оно начинает сначала', async (t) => {
  const lab = await openShop(t, { files: { 'lib/prices.dart': 'final prices = [120, 90];\n' } })
  const had = lab.onDisk(HOME)
  const said = await lab.call('edit', { edit: { type: 'text', id: await lab.at('Text'), index: 0, value: 'Пекарня' }, title: 'текст', page: '/' })
  assert.equal(said.error, undefined)
  assert.match(lab.shown(HOME), /const Text\('Пекарня'\)/)
  assert.equal(lab.onDisk(HOME), had)
  assert.deepEqual(lab.asked(), ['run', 'reload'])

  lab.put(HOME, `${had}\n// Заметка.\n`)
  await lab.wait(() => lab.shown(HOME).includes('// Заметка.'))
  assert.match(lab.shown(HOME), /const Text\('Пекарня'\)/)
  lab.put('lib/prices.dart', 'final prices = [120, 95];\n')
  await lab.wait(() => lab.asked().length > 3)
  assert.deepEqual(lab.asked(), ['run', 'reload', 'reload', 'restart'])
})

test('виджет, который пришёл в файл вместе с блоком, и правки в нём приложение показывает без перезапуска', async (t) => {
  const notes = `import 'package:flutter/material.dart';

class NotesPage extends StatelessWidget {
  const NotesPage({super.key});

  @override
  Widget build(BuildContext context) => Column(children: [const _Note('Чай'), const Text('конец')]);
}

class _Note extends StatelessWidget {
  const _Note(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(text, style: const TextStyle(fontSize: 14));
}
`
  const lab = await openShop(t, { files: { 'lib/pages/notes_page.dart': notes } })
  const idOf = async (tag, file) => Object.values((await lab.call('model')).elements).find((one) => one.tag === tag && one.file === file).id
  const pasted = await lab.call('paste', { place: { after: await lab.at('Text') }, clip: [await idOf('_Note', 'lib/pages/notes_page.dart')], name: 'Записка', title: 'вставка', page: '/' })
  assert.equal(pasted.error, undefined)
  assert.match(lab.shown(HOME), / _Note\('Чай'\)[^]*class _Note extends/)
  const inside = Object.values((await lab.call('model')).elements).filter((one) => one.tag === 'Text' && one.file === HOME).at(-1)
  assert.equal((await lab.call('edit', { edit: { type: 'class', target: inside.className.target, changes: { '/fontSize': 'text-20' } }, title: 'размер', page: '/' })).error, undefined)
  assert.match(lab.shown(HOME), /fontSize: 20/)
  await lab.call('undo', {})
  await lab.call('undo', {})
  assert.doesNotMatch(lab.shown(HOME), /_Note/)
  assert.deepEqual([...new Set(lab.asked())], ['run', 'reload'])
})

test('правка, с которой приложение не собирается, в него не попадает', async (t) => {
  const lab = await openShop(t)
  const edit = async (value) => lab.call('edit', { edit: { type: 'text', id: await lab.at('Text'), index: 0, value }, title: 'текст', page: '/' })
  await edit('Пекарня')
  const shown = lab.shown(HOME)
  const { error } = await edit('BROKEN')
  assert.match(error, /^С этой правкой приложение не собирается, поэтому её здесь нет\. Flutter пишет: Not found: 'BROKEN'\./)
  assert.equal(lab.shown(HOME), shown)
  assert.equal((await lab.call('model')).edits.length, 1)
  assert.equal((await edit('Булочная')).error, undefined)
  assert.match(lab.shown(HOME), /Булочная/)
})

test('приложение, код которого не собирается, открывается без страницы и собирается само, когда код исправлен', async (t) => {
  const lab = await openShop(t, { files: { 'lib/prices.dart': 'final prices = [BROKEN];\n' } })
  const { told, close } = await lab.page('one')
  const lack = "Not found: 'BROKEN'. (lib/prices.dart, строка 1)"
  await lab.wait(() => told('unbuilt').length)
  assert.deepEqual(told('unbuilt'), [{ problem: lack, isLack: false, isTried: false }])
  for (const address of ['/', '/bread']) {
    const page = await lab.seen(address)
    assert.match(page, /<script src="\/__tasweer\/flutter\/mirror\.js" data-app="shop"><\/script>/)
    assert.match(page, /<body data-tasweer="unbuilt"[^>]*><\/body>/)
  }

  // The rest of the editor works: an edit becomes a draft, and the app is tried with it.
  const edit = async (value) => lab.call('edit', { edit: { type: 'text', id: await lab.at('Text'), index: 0, value }, title: 'текст', page: '/' })
  assert.equal((await edit('Пекарня')).error, undefined)
  assert.match(lab.shown(HOME), /const Text\('Пекарня'\)/)
  await lab.wait(() => told('unbuilt').length > 2)
  assert.deepEqual(told('unbuilt').slice(1).map(({ problem, isTried }) => [problem, isTried]), [[lack, true], [lack, false]])
  assert.deepEqual(lab.asked(), ['run', 'run'])

  lab.put('lib/prices.dart', 'final prices = [120, 90];\n')
  await lab.wait(() => told('reload').length)
  assert.equal(await lab.seen('/'), 'app')
  assert.deepEqual([lab.asked(), told('problem'), told('unbuilt').length], [['run', 'run', 'run'], [], 4])

  // From here on it is an app as any other one.
  assert.equal((await edit('Булочная')).error, undefined)
  assert.match((await edit('BROKEN')).error, /^С этой правкой приложение не собирается/)
  assert.deepEqual(lab.asked(), ['run', 'run', 'run', 'reload', 'reload'])
  close()
})

test('что изменили, пока приложение собирается заново, в него попадает, а правок по одной никто не ждёт', async (t) => {
  const lab = await openShop(t, { files: { 'lib/prices.dart': 'final prices = [BROKEN];\n' } })
  const { told, close } = await lab.page('one')
  const edit = async (value) => lab.call('edit', { edit: { type: 'text', id: await lab.at('Text'), index: 0, value }, title: 'текст', page: '/' })
  lab.holds()
  lab.put('lib/prices.dart', 'final prices = [120, 90];\n')
  await lab.wait(() => lab.asked().length > 1)
  for (const value of ['Пекарня', 'Булочная', 'Кондитерская']) assert.equal((await edit(value)).error, undefined)
  assert.match(lab.shown(HOME), /Кондитерская/)
  assert.deepEqual([lab.asked(), told('reload').length, told('unbuilt').at(-1).isTried], [['run', 'run'], 0, true])
  lab.goes()
  await lab.wait(() => told('reload').length)
  // However many of them have come, they are one more.
  assert.deepEqual(lab.asked(), ['run', 'run', 'restart'])

  // And so are those with which it cannot be made: it is tried with the last of them.
  close()
})

test('Flutter закончил работу сам: приложение собирается заново, и правка в нём есть', async (t) => {
  const lab = await openShop(t)
  const { told, close } = await lab.page('one')
  const edit = async (value) => lab.call('edit', { edit: { type: 'text', id: await lab.at('Text'), index: 0, value }, title: 'текст', page: '/' })
  await edit('Пекарня')
  lab.dies()
  assert.equal((await edit('Булочная')).error, undefined)
  await lab.wait(() => told('reload').length)
  assert.deepEqual([lab.asked(), told('unbuilt').map(({ isTried }) => isTried)], [['run', 'reload', 'run'], [true]])
  assert.match(lab.shown(HOME), /Булочная/)

  // When it does so again before it has done anything, it is left alone until there is something new.
  lab.dies()
  await edit('Кондитерская')
  await lab.wait(() => told('unbuilt').length > 1)
  assert.equal(told('unbuilt')[1].isTried, false)
  assert.equal(lab.asked().length, 3)
  await edit('Пекарня')
  await lab.wait(() => told('reload').length > 1)
  assert.equal((await edit('Булочная')).error, undefined)
  assert.deepEqual(lab.asked().slice(3), ['run', 'reload'])
  close()
})

test('приложение, которое просит начать сначала, начинает один раз с одним и тем же кодом', async (t) => {
  const lab = await openShop(t)
  await lab.call('edit', { edit: { type: 'text', id: await lab.at('Text'), index: 0, value: 'Пекарня' }, title: 'текст', page: '/' })
  const again = (version, from = lab.origin) => fetch(`${lab.origin}/__tasweer/flutter/again?version=${version}`, { method: 'POST', headers: { origin: from } })
  await Promise.all([again(1), again(1)])
  await again(1)
  assert.deepEqual(lab.asked(), ['run', 'reload', 'restart'])
  await again(2, 'http://elsewhere.test')
  assert.deepEqual(lab.asked(), ['run', 'reload', 'restart'])
})

test('страница приложения слышит, где в коде её виджеты и что с ним стало, а чужая не слышит ничего', async (t) => {
  const lab = await openShop(t)
  const news = []
  const line = await lab.listen('one', (...one) => news.push(one))
  await lab.wait(() => news.length)
  assert.ok(news[0][1].files['pages/home_page.dart'].length)
  await fetch(`${lab.origin}/__tasweer/flutter/there?page=one`, { method: 'POST', headers: { origin: lab.origin } })
  await lab.call('edit', { edit: { type: 'text', id: await lab.at('Text'), index: 0, value: 'Пекарня' }, title: 'текст', page: '/' })
  await lab.wait(() => news.length > 2)
  assert.deepEqual(news.map(([name, { version }]) => [name, version]), [['places', 0], ['places', 1], ['ran', 1]])
  line.close()
  await assert.rejects(lab.listen('two', () => {}, 'http://elsewhere.test'), /403/)
})

test('страница узнаёт виджет, файл которого появился вместе с ней или позже неё', async (t) => {
  const lab = await openShop(t)
  const { known, close } = await lab.page('one')
  const put = (name) => lab.put(HOME, `import '../widgets/${name}.dart';\n${lab.onDisk(HOME).replace('const SizedBox(height: 8),', `const SizedBox(height: 8),\n          const ${name}(),`)}`)

  put('Note')
  lab.put('lib/widgets/Note.dart', widget('Note'))
  await lab.wait(() => known('Note') === 1)
  put('Later')
  await lab.wait(() => lab.shown(HOME).includes('const Later()'))
  assert.equal(known('Later'), 0)
  const reloads = lab.asked().length
  lab.put('lib/widgets/Later.dart', widget('Later'))
  await lab.wait(() => known('Later') === 1)
  assert.match(lab.shown('lib/widgets/Later.dart') ?? '', /class Later/)
  assert.ok(lab.asked().length > reloads)
  close()
})

/** The first page of the shop with one more widget in it, out of a file of its own. */
const withOne = (code, name, uri) => `import '${uri}';\n${code.replace('const SizedBox(height: 8),', `const SizedBox(height: 8),\n          const ${name}(),`)}`

test('пакет, который появился при открытом редакторе, приложение берёт само, а пока его нет, сказано, чего не хватает', async (t) => {
  const lab = await openShop(t)
  const note = kept(t, { 'note/pubspec.yaml': 'name: note\nflutter:\n  fonts:\n    - family: Signs\n      fonts:\n        - asset: fonts/signs.ttf\n          weight: 700\n', 'note/lib/note.dart': widget('Note'), 'note/fonts/signs.ttf': 'signs' })('note')
  const { problems, told, known, close, isHere } = await lab.page('one')
  lab.put(HOME, withOne(lab.onDisk(HOME), 'Note', 'package:note/note.dart'))
  await lab.wait(() => problems().length)
  assert.deepEqual(problems(), ['Код берёт пакет note, а в pubspec.yaml его нет. Выполните flutter pub add note в папке проекта, и приложение соберётся само.'])
  assert.equal(told('problem')[0].isError, false, 'в самом коде править нечего')
  assert.equal(known('Note'), 0)

  // Pub writes it into the settings first, and into the list when it has brought it.
  lab.swap('pubspec.yaml', 'dependencies:\n', 'dependencies:\n  note: ^1.0.0\n')
  lab.bring((all) => [...all, note])
  await lab.wait(() => problems().length > 1)
  assert.equal(problems().at(-1), null)
  assert.equal(lab.asked().at(-1), 'restart')
  await lab.wait(() => known('Note') === 1)
  await isHere()
  // Its letters come along, whatever the page has kept of the list.
  const letters = await (await fetch(`${lab.origin}/assets/FontManifest.json`, { headers: { 'if-none-match': 'one' } })).json()
  assert.deepEqual(letters.map(({ family, fonts }) => [family, fonts.length]), [['MaterialIcons', 1], ['packages/note/Signs', 1]])
  assert.deepEqual(letters[1].fonts, [{ asset: 'packages/note/fonts/signs.ttf', weight: 700 }])
  assert.equal(await (await fetch(`${lab.origin}/assets/packages/note/fonts/signs.ttf`)).text(), 'signs')

  // The same packages once more are nothing new.
  const asked = lab.asked().length
  lab.bring((all) => all)
  await sleep(1200)
  assert.equal(lab.asked().length, asked)

  // While somebody writes the list, or has none at all, the app goes on with the packages that it has.
  const whole = lab.onDisk(LIST)
  for (const [text, words] of [[whole.slice(0, 200), 'Пекарня'], [null, 'Булочная']]) {
    lab.put(LIST, text)
    lab.swap(HOME, /const Text\('[^']*'\)/, `const Text('${words}')`)
    await lab.wait(() => lab.shown(HOME).includes(words))
    await sleep(700)
  }
  lab.put(LIST, whole)
  await sleep(1000)
  assert.equal(problems().at(-1), null)
  assert.equal(known('Note'), 1)
  assert.ok(!lab.asked().slice(asked).includes('restart'))
  close()
})

test('часть плагина для браузера работает и тогда, когда плагин появился позже приложения, а без ушедшего оно собирается', async (t) => {
  const plugin = (name, made) => ({
    [`${name}/pubspec.yaml`]: `name: ${name}\nflutter:\n  plugin:\n    platforms:\n      web:\n        pluginClass: ${made}\n        fileName: ${name}_web.dart\n`,
    [`${name}/lib/${name}_web.dart`]: `class ${made} {\n  static void registerWith(Object registrar) {}\n}\n`,
  })
  const at = kept(t, { ...plugin('till', 'TillWeb'), ...plugin('shelf', 'ShelfWeb'), 'flutter_web_plugins/lib/flutter_web_plugins.dart': 'final webPluginRegistrar = Object();\n' })
  const lab = await openShop(t, { packages: [at('till'), at('flutter_web_plugins')] })
  const begins = () => lab.shown('lib/tasweer_bridge/main.dart')
  // Flutter begins this one by itself.
  assert.doesNotMatch(begins(), /till|TillWeb/)

  lab.bring((all) => [...all, at('shelf')])
  await lab.wait(() => lab.asked().length > 1)
  assert.match(begins(), /import 'package:shelf\/shelf_web\.dart' as (part\d+);[^]*\(\) => \1\.ShelfWeb\.registerWith\(plugins\.webPluginRegistrar\)/)
  assert.doesNotMatch(begins(), /till|TillWeb/)

  // What Flutter has written down for the start goes on asking for that plugin, and for the package that all of them begin by.
  lab.bring((all) => all.filter(({ name }) => !['till', 'shelf', 'flutter_web_plugins'].includes(name)))
  await lab.wait(() => lab.asked().length > 2)
  assert.doesNotMatch(begins(), /shelf/)
  const { packages } = JSON.parse(lab.shown(LIST))
  assert.equal(lab.shown('.dart_tool/tasweer/till/lib/till_web.dart'), 'class TillWeb {\n  static void registerWith(Object registrar) {}\n}\n')
  assert.match(packages.find(({ name }) => name === 'till').rootUri, /\/\.dart_tool\/tasweer\/till$/)
  assert.ok(packages.some(({ name }) => name === 'flutter_web_plugins'))
  assert.ok(!packages.some(({ name }) => name === 'shelf'))
  assert.deepEqual(lab.asked(), ['run', 'restart', 'restart'])
})

test('данные приложение получает, когда начинает сначала, а новые картинки и шрифты – без этого', async (t) => {
  const lab = await openShop(t)
  const { isHere, close, told } = await lab.page('one')
  const settings = lab.onDisk('pubspec.yaml')
  const next = async (how, change) => {
    const { length } = lab.asked()
    change()
    await lab.wait(() => lab.asked().length > length)
    await sleep(200)
    assert.deepEqual(lab.asked().slice(length), [how])
    await isHere()
  }
  const letters = '  fonts:\n    - family: Menu\n      fonts:\n        - asset: assets/fonts/Menu.ttf\n'
  await next('reload', () => {
    lab.put('assets/fonts/Menu.ttf', 'letters')
    lab.put('pubspec.yaml', `${settings}${letters}`)
  })
  assert.equal(told('letters').length, 1)
  await next('restart', () => lab.put('assets/fonts/Menu.ttf', 'other letters'))
  lab.put('assets/fonts/Menu.ttf', 'letters')
  await sleep(1000)
  await isHere()
  await next('reload', () => {
    lab.put('assets/pictures/tea.png', 'tea')
    lab.put('pubspec.yaml', `${settings}  assets:\n    - assets/pictures/\n${letters}`)
  })
  await next('restart', () => {
    lab.put('assets/data/menu.txt', 'чай')
    lab.put('pubspec.yaml', `${settings}  assets:\n    - assets/pictures/\n    - assets/data/\n${letters}`)
  })
  /** What the app gets by the name of a file. */
  const given = async (name) => {
    const res = await fetch(`${lab.origin}/assets/${name}`)
    return [res.status, res.status === 200 ? await res.text() : '', res.headers.get('content-type')]
  }
  assert.deepEqual(await given('assets/data/menu.txt'), [200, 'чай', 'text/plain; charset=utf-8'])
  assert.deepEqual(await given('assets/fonts/Menu.ttf'), [200, 'letters', 'application/octet-stream'])
  assert.deepEqual((await given('pubspec.yaml'))[0], 404)
  assert.deepEqual(JSON.parse((await given('FontManifest.json'))[1]).map(({ family }) => family), ['MaterialIcons', 'Menu'])
  // The folder is known by now, and so is what is in it.
  await next('restart', () => lab.put('assets/data/menu.txt', 'кофе'))
  assert.equal((await given('assets/data/menu.txt'))[1], 'кофе')
  await next('restart', () => lab.put('assets/data/more.txt', 'сок'))
  // One that is named before it is there.
  await next('reload', () => lab.put('pubspec.yaml', `${settings}  assets:\n    - assets/pictures/\n    - assets/data/\n    - assets/later.txt\n${letters}`))
  await next('restart', () => lab.put('assets/later.txt', 'вода'))
  close()
})

test('другой шрифт приходит на страницу раньше кода, который им пишет, а в проект – только когда правку применят', async (t) => {
  await standInGoogle(t)
  // The app takes the whole folder along, and with it the terms of the font. That is no reason to begin anew.
  const settings = `${fs.readFileSync(new URL('./flutter/shop/pubspec.yaml', import.meta.url), 'utf8')}  assets:\n    - assets/fonts/\n`
  const lab = await openShop(t, { files: { 'pubspec.yaml': settings, 'assets/fonts/about.txt': 'Our letters' } })
  const { isHere, close, news, told } = await lab.page('one')
  const file = 'assets/fonts/Lobster-Regular.ttf'
  const given = async (name) => {
    const res = await fetch(`${lab.origin}/assets/${name}`)
    return res.status === 200 ? Buffer.from(await res.arrayBuffer()) : null
  }
  const families = async () => JSON.parse(await given('FontManifest.json')).map(({ family }) => family)
  const from = news.length
  const edit = lab.call('edit', { edit: { type: 'font', was: null, value: 'Lobster' }, title: 'Шрифт', page: '/' })
  await lab.wait(() => told('ran').length)
  await isHere()
  assert.equal((await edit).error, undefined)
  const heard = news.slice(from).map(([name]) => name)
  assert.ok(heard.indexOf('letters') >= 0 && heard.indexOf('letters') < heard.indexOf('places'), heard.join())
  assert.match(lab.shown('lib/main.dart'), /fontFamily: 'Lobster'/)
  assert.deepEqual(await families(), ['MaterialIcons', 'Lobster'])
  assert.match((await given(file)).toString('latin1'), /Lobster%20400$/)
  // Nothing of it is in the folder, and the tool goes by what is there.
  assert.equal(lab.onDisk('pubspec.yaml'), settings)
  assert.equal(lab.shown(file), null)

  const applied = await lab.call('apply', {})
  assert.deepEqual(applied.written.toSorted(), [file, 'assets/fonts/Lobster-OFL.txt', 'lib/main.dart', 'pubspec.yaml'].toSorted())
  assert.match(lab.onDisk(file), /Lobster%20400$/)
  assert.match(lab.onDisk('pubspec.yaml'), /- family: Lobster/)
  await lab.wait(() => told('ran').length > 1)
  await isHere()
  assert.deepEqual(await families(), ['MaterialIcons', 'Lobster'])

  // Taken back, it is a draft again, and the page has its letters as before.
  const back = await lab.call('undo', {})
  assert.equal(back.edits.filter(({ type }) => type === 'font').length, 2)
  assert.equal(lab.onDisk('pubspec.yaml'), settings)
  assert.equal(fs.existsSync(path.join(lab.root, file)), false)
  await sleep(300)
  assert.deepEqual(await families(), ['MaterialIcons', 'Lobster'])
  assert.match((await given(file)).toString('latin1'), /Lobster%20400$/)
  assert.equal(lab.asked().includes('restart'), false)
  close()
})

test('библиотека шрифтов, которой нельзя ничего скачивать, находит новые буквы среди файлов приложения', async (t) => {
  await standInGoogle(t)
  const settings = `${fs.readFileSync(new URL('./flutter/shop/pubspec.yaml', import.meta.url), 'utf8')}  assets:\n    - google_fonts/\n`
  const lab = await openShop(t, { files: {
    'pubspec.yaml': settings, 'google_fonts/Inter-Regular.ttf': 'a font',
    'lib/letters.dart': "import 'package:flutter/material.dart';\nimport 'package:google_fonts/google_fonts.dart';\n\nfinal isAlone = GoogleFonts.config.allowRuntimeFetching = false;\nfinal title = GoogleFonts.inter(fontSize: 20);\n",
  } })
  const { isHere, close } = await lab.page('one')
  const listed = async () => [...readFiles(await (await fetch(`${lab.origin}/assets/AssetManifest.bin.json`)).text()).keys()]
  assert.deepEqual(await listed(), [])
  const turn = async (was, value) => {
    const asked = lab.asked().length
    const edit = lab.call('edit', { edit: { type: 'font', was, value }, title: 'Шрифт', page: '/' })
    await lab.wait(() => lab.asked().length > asked)
    await isHere()
    assert.equal((await edit).error, undefined)
    return lab.asked().slice(asked)
  }
  // It looks for them once, so the app begins anew.
  assert.deepEqual(await turn('Inter', 'Outfit'), ['restart'])
  const files = ['Regular', 'Medium', 'SemiBold', 'Bold'].map((one) => `google_fonts/Outfit-${one}.ttf`)
  assert.deepEqual(await listed(), files)
  assert.match(await (await fetch(`${lab.origin}/assets/${files[0]}`)).text(), /Outfit%20400$/)
  // They stay in the list when they are files of the project, also for a Flutter that does not look again.
  assert.equal((await lab.call('apply', {})).error, undefined)
  await sleep(300)
  assert.deepEqual(await listed(), files)
  await lab.call('undo', {})
  assert.deepEqual(await listed(), files)
  await lab.call('undo', {})
  await sleep(300)
  assert.deepEqual(await listed(), [])
  close()
})

/** The code of the component that the editor shows by itself. */
const SAMPLES = 'lib/tasweer_bridge/sampled.dart'
const BUTTON = 'lib/widgets/app_button.dart#AppButton'
const LOOKS = [{ id: 'usual', props: { tone: 'primary' } }, { id: 'quiet', props: { tone: 'quiet' } }, { id: 'again', props: { tone: 'primary' } }]

test('компонент, который смотрят сам по себе, приложение собирает рядом со своим кодом, а в проект из этого ничего не идёт', async (t) => {
  const lab = await openShop(t)
  const { told, isHere, close } = await lab.page('one')
  const none = lab.shown(SAMPLES)
  assert.match(none, /get ways => \{\};/)
  const ask = (more) => lab.call('samples', { key: BUTTON, cells: LOOKS, id: null, ...more })
  assert.deepEqual(await ask(), { number: 1, lacks: [], same: ['again'] })
  await isHere()
  assert.match(lab.shown(SAMPLES), /'usual': \[\n.*AppButton\(label: 'Открыть корзину', onPressed: \(\) \{\}, tone: \w+\.ButtonTone\.primary\)/)
  // The page knows each of them as the place of the code that it is like.
  const { version, files } = told('places').at(-1)
  assert.deepEqual([version, Object.keys(files)], [1, ['tasweer_bridge/sampled.dart']])
  const all = Object.values((await lab.call('model')).elements).filter(({ tag }) => tag === 'AppButton').map(({ id }) => id)
  assert.deepEqual([...new Set(files['tasweer_bridge/sampled.dart'].map(({ id, tag }) => `${tag} ${all.includes(id)} ${id}`))].toSorted(), all.map((id) => `AppButton true ${id}`).toSorted())
  // Asked for the same once more, it has them already.
  assert.deepEqual(await ask(), { number: 1, lacks: [], same: ['again'] })
  assert.deepEqual(lab.asked(), ['run', 'reload'])

  // What is edited meanwhile comes into them as well.
  assert.equal((await lab.call('edit', { edit: { type: 'prop', id: await lab.at('AppButton', 1), name: 'label', value: 'Взять' }, title: 'слова', page: '/' })).error, undefined)
  await isHere()
  assert.match(lab.shown(SAMPLES), /'usual': \[\n.*AppButton\(label: 'Взять'/)
  assert.deepEqual([await ask(), lab.asked()], [{ number: 2, lacks: [], same: ['again'] }, ['run', 'reload', 'reload']])

  // And then the page has itself back.
  assert.deepEqual(await ask({ key: null }), { number: null })
  assert.equal(lab.shown(SAMPLES), none)
  assert.deepEqual(await ask({ key: 'lib/widgets/app_button.dart#Nobody' }), { number: null })
  assert.deepEqual([lab.asked().length, (await lab.call('model')).edits.length, (await lab.call('apply', {})).written], [3, 1, [HOME]])
  close()
})

test('образец, с которым приложение не собирается, остаётся в стороне, и больше ни на чём это не сказывается', async (t) => {
  const lab = await openShop(t)
  const { told, isHere, problems, close } = await lab.page('one')
  lab.refuses('.ButtonTone.quiet')
  assert.deepEqual(await lab.call('samples', { key: BUTTON, cells: LOOKS, id: null }), { number: 1, lacks: ['quiet'], same: ['again'] })
  await isHere()
  assert.match(lab.shown(SAMPLES), /'quiet': \[\n {2}\],/)
  assert.match(lab.shown(SAMPLES), /'usual': \[\n.*AppButton\(label: 'Открыть корзину'/)
  assert.equal(new Set(lab.asked().slice(1)).size, 1)
  assert.deepEqual(problems(), [])
  // The page knows only those that are left.
  assert.equal(told('places').at(-1).files['tasweer_bridge/sampled.dart'].length, lab.shown(SAMPLES).match(/^ {4}\(context\) => /gm).length)

  // An edit that cannot be made leaves the samples as they were.
  const shown = lab.shown(SAMPLES)
  const text = async (value) => lab.call('edit', { edit: { type: 'prop', id: await lab.at('AppButton', 1), name: 'label', value }, title: 'слова', page: '/' })
  assert.match((await text('BROKEN')).error, /^С этой правкой приложение не собирается, поэтому её здесь нет\. Flutter пишет: Not found: 'BROKEN'\./)
  assert.equal(lab.shown(SAMPLES), shown)
  assert.equal((await text('Взять')).error, undefined)
  assert.match(lab.shown(SAMPLES), /'usual': \[\n.*AppButton\(label: 'Взять'/)
  close()
})

test('приложение, которое не собралось, образцов не показывает', async (t) => {
  const lab = await openShop(t, { files: { 'lib/prices.dart': 'final prices = [BROKEN];\n' } })
  const none = lab.shown(SAMPLES)
  assert.deepEqual(await lab.call('samples', { key: BUTTON, cells: LOOKS, id: null }), { number: null })
  assert.equal(lab.shown(SAMPLES), none)
  assert.deepEqual(lab.asked(), ['run'])
})

test('Flutter, который бросил трубку, спрашивают ещё раз', async (t) => {
  const lab = await openShop(t)
  lab.hangs()
  const res = await fetch(`${lab.origin}/assets/FontManifest.json`)
  assert.deepEqual([res.status, (await res.json()).map(({ family }) => family)], [200, ['MaterialIcons']])
  lab.hangs()
  assert.equal((await fetch(`${lab.origin}/assets/none.json`)).status, 404)
})

test('правки в пакете рядом с проектом видны так же, как в нём самом', async (t) => {
  const ui = { name: 'ui', rootUri: '../packages/ui', packageUri: 'lib/', languageVersion: '3.8' }
  const lab = await openShop(t, {
    packages: [ui],
    files: {
      [HOME]: withOne((await shop()).onDisk(HOME), 'Sign', 'package:ui/ui.dart'),
      'packages/ui/pubspec.yaml': 'name: ui\n', 'packages/ui/lib/ui.dart': `import 'words.dart';\n${widget('Sign', 'label')}`, 'packages/ui/lib/words.dart': "final label = 'Лавка'.trim();\n", 'packages/ui/lib/other.dart': '// Nobody takes this one.\n',
    },
  })
  const { isHere, close } = await lab.page('one')
  assert.deepEqual(lab.asked(), ['run'])
  lab.swap('packages/ui/lib/ui.dart', 'const Text(label)', 'const Center(child: Text(label))')
  await lab.wait(() => lab.asked().length > 1)
  assert.equal(lab.asked().at(-1), 'reload')
  // What has been made once is made anew only when all begins anew.
  lab.swap('packages/ui/lib/words.dart', 'Лавка', 'Пекарня')
  await lab.wait(() => lab.asked().length > 2)
  assert.equal(lab.asked().at(-1), 'restart')
  await isHere()
  lab.put('packages/ui/lib/other.dart', '// Nor now.\n')
  await sleep(600)
  assert.deepEqual(lab.asked(), ['run', 'reload', 'restart'])
  close()
})

test('начало, которое не удалось, не задерживает следующую правку', async (t) => {
  const lab = await openShop(t, { files: { 'lib/prices.dart': 'final prices = [120, 90];\n' } })
  const { problems, told, close } = await lab.page('one')
  lab.put('lib/prices.dart', 'final prices = [BROKEN];\n')
  await lab.wait(() => problems().length)
  assert.equal(told('problem')[0].isError, true)
  assert.match(problems()[0], /^Not found: 'BROKEN'\. \(lib\/prices\.dart, строка 1\)$/)
  const from = Date.now()
  lab.put('lib/prices.dart', 'final prices = [120, 95];\n')
  await lab.wait(() => problems().length > 1)
  assert.equal(problems()[1], null)
  assert.ok(Date.now() - from < 2000, 'страница никуда не уходила, и ждать её не нужно')
  assert.deepEqual(lab.asked(), ['run', 'restart', 'restart'])
  close()
})

test('приложение, которому пора начать сначала, начинает и тогда, когда его код собрался не сразу', async (t) => {
  const lab = await openShop(t, { files: { 'lib/prices.dart': 'final prices = [120, 90];\n', 'lib/notes.dart': '// Заметки.\n' } })
  const { problems, close } = await lab.page('one')
  // As when a branch is switched: what was made at the beginning is another thing now, and some file is not whole yet.
  lab.put('lib/notes.dart', '// BROKEN\n')
  lab.put('lib/prices.dart', 'final prices = [120, 95];\n')
  await lab.wait(() => problems().length)
  lab.put('lib/notes.dart', '// Заметки.\n')
  await lab.wait(() => problems().length > 1)
  assert.equal(problems()[1], null)
  assert.deepEqual(lab.asked(), ['run', 'restart', 'restart'])
  // Once is enough.
  lab.put('lib/notes.dart', '// Другие заметки.\n')
  await lab.wait(() => lab.asked().length > 3)
  assert.equal(lab.asked().at(-1), 'reload')
  close()
})

test('пока приложение на странице ещё запускается, новая правка его ждёт, но не вечно', async (t) => {
  const lab = await openShop(t)
  /** A page of the app: it hears the news, and says when its app is there. */
  const open = async (page) => {
    const line = await lab.listen(page)
    return { close: () => line.close(), isThere: (from = lab.origin) => fetch(`${lab.origin}/__tasweer/flutter/there?page=${page}`, { method: 'POST', headers: { origin: from } }) }
  }
  const id = await lab.at('Text')
  const edit = (value) => lab.call('edit', { edit: { type: 'text', id, index: 0, value }, title: 'текст', page: '/' })
  const soon = () => new Promise((done) => setTimeout(done, 250))

  const [one, two] = [await open('one'), await open('two')]
  const first = edit('Пекарня')
  await one.isThere()
  await two.isThere('http://elsewhere.test')
  await soon()
  assert.deepEqual(lab.asked(), ['run'], 'вторая страница ещё не готова, а чужой за неё не скажет')
  await two.isThere()
  assert.equal((await first).error, undefined)
  assert.deepEqual(lab.asked(), ['run', 'reload'])

  // It begins anew, and is on its way once more. The page that is closed is not waited for.
  await fetch(`${lab.origin}/__tasweer/flutter/again?version=9`, { method: 'POST', headers: { origin: lab.origin } })
  const second = edit('Булочная')
  await soon()
  assert.deepEqual(lab.asked(), ['run', 'reload', 'restart'])
  two.close()
  await one.isThere()
  assert.equal((await second).error, undefined)
  assert.deepEqual(lab.asked(), ['run', 'reload', 'restart', 'reload'])

  // One that never comes.
  const three = await open('three')
  const from = Date.now()
  assert.equal((await edit('Кондитерская')).error, undefined)
  assert.ok(Date.now() - from > 2500)
  assert.match(lab.shown(HOME), /Кондитерская/)
  for (const page of [one, three]) page.close()
})
