// The app and its copy that Tasweer shows: what is written in the folder and what is a draft comes into the copy, and the tool of Flutter is asked to go on with that or to begin anew.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { visit } from '../src/flutter/socket.js'
import { shop } from './flutter.js'

const at = (name) => fileURLToPath(new URL(name, import.meta.url))
const HOME = 'lib/pages/home_page.dart'

/** The shop in the editor, with something in the place of Flutter that only says yes. `during` is what happens in its folder while the app is made for the first time. */
async function openShop(t, { files, during } = {}) {
  const { root, put, onDisk } = await shop(files)
  const packages = path.join(root, '.dart_tool', 'package_config.json')
  fs.writeFileSync(packages, JSON.stringify({ ...JSON.parse(fs.readFileSync(packages, 'utf8')), flutterRoot: at('./flutter/sdk'), flutterVersion: '3.50.0' }))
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
    put, onDisk, asked, wait, call, origin,
    /** The line by which a page of the app hears the news. */
    listen: (page, heard = () => {}, from = origin) => visit(`${origin}/__tasweer/flutter/news?page=${page}`, { heard: (text) => heard(...JSON.parse(text)) }, { origin: from }),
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
  const news = []
  const line = await lab.listen('one', (...one) => news.push(one))
  await lab.wait(() => news.length)
  /** How many widgets with such a name the page knows by now. */
  const known = (tag) => news.findLast(([name, { files }]) => name === 'places' && files['pages/home_page.dart'])[1].files['pages/home_page.dart'].filter((place) => place.tag === tag).length
  const note = (name) => `import 'package:flutter/material.dart';\n\nclass ${name} extends StatelessWidget {\n  const ${name}({super.key});\n\n  @override\n  Widget build(BuildContext context) => const Text('Заметка');\n}\n`
  const put = (name) => lab.put(HOME, `import '../widgets/${name}.dart';\n${lab.onDisk(HOME).replace('const SizedBox(height: 8),', `const SizedBox(height: 8),\n          const ${name}(),`)}`)

  put('Note')
  lab.put('lib/widgets/Note.dart', note('Note'))
  await lab.wait(() => known('Note') === 1)
  put('Later')
  await lab.wait(() => lab.shown(HOME).includes('const Later()'))
  assert.equal(known('Later'), 0)
  const reloads = lab.asked().length
  lab.put('lib/widgets/Later.dart', note('Later'))
  await lab.wait(() => known('Later') === 1)
  assert.match(lab.shown('lib/widgets/Later.dart') ?? '', /class Later/)
  assert.ok(lab.asked().length > reloads)
  line.close()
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
