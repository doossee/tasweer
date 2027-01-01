import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { deskFor, shop } from './flutter.js'
import { colleague, temp } from './site.js'

Object.assign(process.env, { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null', TASWEER_OFFLINE: '1' })
const [HOME, CART, WORDS] = ['lib/pages/home_page.dart', 'lib/pages/cart_page.dart', 'lib/l10n/app_ru.arb']

/** The shop in a folder of a repository that a colleague works in too. */
async function shared(t, files = {}) {
  const top = temp('repository')
  const { root: made } = await shop(files)
  const root = path.join(top, 'app')
  fs.renameSync(made, root)
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  const origin = temp('origin')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  execFileSync('git', ['init', '-q', '-b', 'main', top])
  fs.writeFileSync(path.join(root, '.gitignore'), '.dart_tool\n.tasweer\n')
  git('add', '-A')
  git('commit', '-qm', 'start')
  git('remote', 'add', 'origin', origin)
  git('push', '-qu', 'origin', 'main')
  const { call: ask, desk } = await deskFor(t, root)
  const call = async (...asked) => {
    const answer = await ask(...asked)
    assert.equal(answer.error, undefined)
    return answer
  }
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
  const change = (file, pieces) => fs.writeFileSync(path.join(root, file), pieces.reduce((code, [from, to]) => (assert.ok(code.includes(from), from), code.replace(from, () => to)), read(file)))
  return {
    root, git, call, desk, read, change, maria: colleague({ git }),
    find: async (test) => Object.values((await call('model')).elements).find(test),
    async update() {
      git('fetch', '-q')
      return call('git-update', {})
    },
  }
}

test('обновление из git: файлы Dart и фразы соединяются по смыслу, а не построчно', async (t) => {
  const arb = (title, cart) => `{\n  "@@locale": "ru",\n  "title": "${title}",\n  "cart": "${cart}"\n}\n`
  const { change, git, maria, read, update } = await shared(t, { [WORDS]: arb('Лавка', 'Корзина') })
  // Git would ask about each of these lines.
  change(HOME, [["ProductCard(title: 'Ржаной'", "ProductCard(title: 'Ржаной с тмином'"], ["title: const Text('Лавка'),\n", "title: const Text('Лавка'),\n        toolbarHeight: 64,\n"]])
  change(WORDS, [['"Лавка"', '"Наша лавка"']])
  git('commit', '-qam', 'feat: тмин')
  maria.push({
    [`app/${HOME}`]: [["title: 'Ржаной', price: '120'", "title: 'Ржаной', price: '130'"], ['backgroundColor: AppColors.sand', 'backgroundColor: AppColors.brand']],
    [`app/${WORDS}`]: [['"Корзина"', '"Ваша корзина"']],
  })
  const { choice, git: state } = await update()
  assert.deepEqual([choice, state.behind], [null, 0])
  assert.match(read(HOME), /ProductCard\(title: 'Ржаной с тмином', price: '130', isNew: true\)/)
  assert.match(read(HOME), /title: const Text\('Лавка'\),\n {8}toolbarHeight: 64,\n {8}backgroundColor: AppColors\.brand,\n/)
  assert.equal(read(WORDS), arb('Наша лавка', 'Ваша корзина'))
})

test('git соединил строки, а приложение бы не собралось: const уходит сам', async (t) => {
  const page = (row, last) => `import 'package:flutter/material.dart';

class Notes extends StatelessWidget {
  const Notes({super.key});

  @override
  Widget build(BuildContext context) {
    return ${row}Column(
      children: [
        Text('Раз'),
        Text('Два'),
        Text('Три'),
        Text('Четыре'),
        ${last},
      ],
    );
  }
}
`
  const { change, git, maria, read, update } = await shared(t, { 'lib/notes.dart': page('', "Text('Пять')") })
  change('lib/notes.dart', [["Text('Пять')", "Text('Пять', style: Theme.of(context).textTheme.bodySmall)"]])
  git('commit', '-qam', 'feat: мелкий')
  maria.push({ 'app/lib/notes.dart': [['return Column', 'return const Column']] })
  assert.equal((await update()).choice, null)
  assert.equal(read('lib/notes.dart'), page('', "Text('Пять', style: Theme.of(context).textTheme.bodySmall)").replaceAll(/Text\('(?!Пять)/g, "const Text('"))
})

test('вы и коллега поменяли один отступ: вопрос о нём одном, а черновики находят свои места', async (t) => {
  const { call, change, find, git, maria, read, update } = await shared(t)
  const list = (n) => `padding: const EdgeInsets.all(${n}),\n        children: [\n          // The first`
  change(HOME, [[list(24), list(32)]])
  git('commit', '-qam', 'feat: просторнее')
  // One of the drafts is in the file that both change, and the others have put lines above it.
  await call('edit', { edit: { type: 'text', id: (await find((e) => e.file === HOME && e.texts[0]?.value === 'Свежий хлеб каждый день')).id, index: 0, value: 'Хлеб из печи' } })
  await call('edit', { edit: { type: 'class', target: (await find((e) => e.file === CART && e.tag === 'Column')).id, changes: { '/gap': 'gap-20' } } })
  maria.push({ [`app/${HOME}`]: [[list(24), list(16)], ['int _count = 0;', 'int _count = 0;\n  bool _isOpen = true;']] }, 'feat: плотнее')
  let model = await update()
  const [dispute, ...rest] = model.choice.disputes
  assert.deepEqual([rest, dispute.kind, dispute.file, dispute.changes.mine, dispute.changes.theirs, dispute.who.name], [[], 'class', `app/${HOME}`, { '/p': 'p-32' }, { '/p': 'p-16' }, 'Мария Петрова'])
  assert.equal(model.elements[dispute.id].tag, 'ListView')
  await call('choose', { choices: { [dispute.key]: 'mine' } })
  model = await call('decide', {})
  assert.deepEqual([model.choice, model.git.behind, model.edits.map((e) => [e.type, e.stale])], [null, 0, [['text', false], ['class', false]]])
  assert.match(read(HOME), /int _count = 0;\n {2}bool _isOpen = true;[^]*body: ListView\(\n {8}padding: const EdgeInsets\.all\(32\)/)
  model = await call('apply', {})
  assert.deepEqual(model.edits, [])
  assert.match(read(HOME), /'Хлеб из печи'/)
  assert.match(read(CART), /spacing: 20/)
})

test('коллега поменял то, что в черновике: правка ждёт ответа и с ним записывается', async (t) => {
  const { call, find, git, maria, read } = await shared(t)
  await call('edit', { edit: { type: 'text', id: (await find((e) => e.file === HOME && e.texts[0]?.value === 'Свежий хлеб каждый день')).id, index: 0, value: 'Хлеб из печи' } })
  await call('edit', { edit: { type: 'text', id: (await find((e) => e.file === HOME && e.texts[0]?.value === 'Лавка')).id, index: 0, value: 'Наша лавка' } })
  maria.push({ [`app/${HOME}`]: [['Свежий хлеб каждый день', 'Хлеб к завтраку'], ['headlineSmall', 'headlineMedium']] })
  // Somebody has brought it up to date in a terminal.
  git('pull', '-q')
  let model = await call('model')
  for (let i = 0; i < 100 && !model.edits.some((e) => e.waits); i++) {
    await new Promise((done) => setTimeout(done, 40))
    model = await call('model')
  }
  assert.deepEqual(model.edits.map((e) => [e.value, Boolean(e.waits)]), [['Хлеб из печи', true], ['Наша лавка', false]])
  model = await call('choose', { about: 'edits' })
  const [{ key, kind, id, base, mine, theirs }] = model.choice.disputes
  assert.deepEqual([kind, model.elements[id].tag, base.said, mine.said, theirs.said], ['text', 'Text', 'Свежий хлеб каждый день', 'Хлеб из печи', 'Хлеб к завтраку'])
  await call('choose', { choices: { [key]: 'mine' } })
  await call('decide', {})
  await call('apply', {})
  assert.match(read(HOME), /'Хлеб из печи',\n {12}style: theme\.textTheme\.headlineMedium,/)
  assert.match(read(HOME), /'Наша лавка'/)
})

test('коллега разложил файлы Dart по другим папкам: черновики и то, чего нет в git, нашли их', async (t) => {
  const CARD = 'lib/widgets/product_card.dart'
  const { call, find, git, maria, read, root, update } = await shared(t, { 'lib/pages/list_page.dart': `import 'package:flutter/material.dart';
import 'package:shop/widgets/app_button.dart';
import '../widgets/product_card.dart';

class ListPage extends StatelessWidget {
  const ListPage({super.key});

  @override
  Widget build(BuildContext context) => const Column(children: [ProductCard(title: 'Сыр', price: '90'), AppButton(label: 'Ещё')]);
}
` })
  // A draft in the file that goes elsewhere, one that brings an import of it, and a file of the person's own that git does not know of.
  await call('edit', { edit: { type: 'class', target: (await find((e) => e.file === CARD && e.shells?.includes('Container'))).id, changes: { '/p': 'p-20' } } })
  await call('edit', { edit: { type: 'insert', place: { into: (await find((e) => e.file === CART && e.tag === 'Column')).id, index: 0 }, componentKey: `${CARD}#ProductCard` } })
  fs.writeFileSync(path.join(root, 'lib/own.dart'), "import 'widgets/product_card.dart';\nimport 'package:shop/widgets/app_button.dart';\nimport '/widgets/app_badge.dart';\nimport '/widgets/product_card.dart' as cards;\n\nconst own = [ProductCard(title: 'Мёд', price: '1'), AppButton(label: 'Да')];\n")
  const card = read(CARD)
  maria.push({
    [`app/${CARD}`]: null,
    'app/lib/design/cards/product_card.dart': card.replace("'../theme/colors.dart'", "'../../theme/colors.dart'").replace("'app_badge.dart'", "'../../widgets/app_badge.dart'"),
    'app/lib/widgets/app_button.dart': null,
    'app/lib/design/app_button.dart': read('lib/widgets/app_button.dart'),
    [`app/${HOME}`]: [["'../widgets/product_card.dart'", "'../design/cards/product_card.dart'"], ["'../widgets/app_button.dart'", "'../design/app_button.dart'"]],
    [`app/${CART}`]: [["'../widgets/app_button.dart'", "'../design/app_button.dart'"]],
    'app/lib/pages/list_page.dart': [["'../widgets/product_card.dart'", "'../design/cards/product_card.dart'"], ['shop/widgets/', 'shop/design/']],
  })
  let model = await update()
  assert.deepEqual([model.choice, model.git.behind, model.edits.map((e) => [e.type, e.file, e.stale])], [null, 0, [['class', 'lib/design/cards/product_card.dart', false], ['insert', CART, false]]])
  assert.match(read('lib/own.dart'), /^import 'design\/cards\/product_card\.dart';\nimport 'package:shop\/design\/app_button\.dart';\nimport '\/widgets\/app_badge\.dart';\nimport '\/design\/cards\/product_card\.dart' as cards;\n/)
  model = await call('apply', {})
  assert.deepEqual(model.edits, [])
  assert.match(read('lib/design/cards/product_card.dart'), /EdgeInsets\.all\(20\)/)
  assert.match(read(CART), /import '\.\.\/design\/cards\/product_card\.dart';/)
  assert.deepEqual(git('ls-files', '--modified', '--others', '--exclude-standard').split('\n').sort(), ['lib/design/cards/product_card.dart', 'lib/own.dart', CART])
})

test('тяжёлая картинка, вместо которой встала лёгкая, уходит и из коммита, и из запроса на проверку', async (t) => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]), Buffer.alloc(1 << 20)])
  const webp = Buffer.concat([Buffer.from('RIFF\x10\0\0\0WEBPVP8 ', 'latin1'), Buffer.alloc(8, 3)])
  const CARD = 'lib/widgets/photo.dart'
  const list = (name) => `name: shop\n\nflutter:\n  assets:\n    - assets/${name}\n`
  const files = { 'assets/tea.png': png, 'pubspec.yaml': list('tea.png'), [CARD]: `import 'package:flutter/material.dart';\n\nclass Photo extends StatelessWidget {\n  const Photo({super.key});\n\n  @override\n  Widget build(BuildContext context) => Image.asset('assets/tea.png');\n}\n` }
  const lighten = async (call) => call('picture-lighten', { pictures: [{ src: '/assets/assets/tea.png', kept: (await call('picture-keep', { data: webp.toString('base64') })).kept }], title: 'Картинка легче' })
  const namesIn = (git, commit) => git('show', '--name-status', '--format=', '--no-renames', commit).split('\n').sort()
  const wanted = ['A\tapp/assets/tea.webp', 'D\tapp/assets/tea.png', `M\tapp/${CARD}`, 'M\tapp/pubspec.yaml']

  // A commit in the branch that the person works in.
  const mine = await shared(t, files)
  await lighten(mine.call)
  const { commit, commitError } = await mine.call('commit', { target: 'current', message: 'perf: лёгкая картинка' })
  assert.equal(commitError, undefined)
  assert.deepEqual([namesIn(mine.git, commit), mine.git('status', '--short')], [wanted, ''])

  // A commit in the branch of the set of edits: the files stay as they are.
  const apart = await shared(t, files)
  await lighten(apart.call)
  const { branch } = await apart.call('commit', { target: 'session', message: 'perf: лёгкая картинка' })
  assert.deepEqual([namesIn(apart.git, branch), apart.git('status', '--short')], [wanted, ''])

  // And a request for a review.
  const sent = await shared(t, files)
  await lighten(sent.call)
  const until = async (test) => {
    for (let i = 0; i < 400; i++) {
      const model = await sent.call('model')
      if (test(model)) return model
      await new Promise((done) => setTimeout(done, 40))
    }
    throw new Error(`Не дождались: ${JSON.stringify((await sent.call('model')).delivery)}`)
  }
  await sent.call('send-start', {})
  const { delivery } = await until((m) => m.delivery && ['ready', 'failed'].includes(m.delivery.status))
  assert.equal(delivery.status, 'ready', delivery.problem)
  await sent.call('send-go', { words: { branch: 'light', title: 'perf: лёгкая картинка' } })
  await until((m) => !m.delivery && m.sessions[0].status === 'sent')
  assert.deepEqual(namesIn(sent.git, 'refs/remotes/origin/light'), wanted)
  // It comes to the main branch, and with it to the folder of the person.
  sent.git('push', '-q', 'origin', 'refs/remotes/origin/light:main')
  await sent.update()
  assert.deepEqual([fs.existsSync(path.join(sent.root, 'assets/tea.png')), fs.existsSync(path.join(sent.root, 'assets/tea.webp')), (await sent.call('model')).edits.length], [false, true, 0])
})
