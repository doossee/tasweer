import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { git } from '../src/git.js'

const ME = { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' }
Object.assign(process.env, ME)
const LINES = Array.from({ length: 20 }, (_, i) => `line ${i}\n`)
const text = (changes = {}) => LINES.map((l, i) => changes[i] ?? l).join('')

/** A colleague's folder and the developer's, with one server between them. The project is a folder inside the repository. */
function pair() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-git-'))
  const make = (name) => {
    const root = path.join(dir, name)
    return {
      root,
      git: (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(),
      put: (file, body) => (fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }), fs.writeFileSync(path.join(root, file), body)),
      get: (file) => fs.readFileSync(path.join(root, file), 'utf8'),
    }
  }
  execFileSync('git', ['init', '-q', '--bare', '-b', 'develop', path.join(dir, 'server')])
  execFileSync('git', ['clone', '-q', 'server', 'colleague'], { cwd: dir, stdio: 'ignore' })
  const colleague = make('colleague')
  const push = (files, message = 'more') => {
    for (const [file, body] of Object.entries(files)) body === null ? fs.rmSync(path.join(colleague.root, file)) : colleague.put(file, body)
    colleague.git('add', '-A')
    colleague.git('commit', '-qm', message)
    colleague.git('push', '-q', 'origin', 'HEAD')
  }
  colleague.git('checkout', '-qB', 'develop')
  push({ 'app/страница.tsx': text(), 'app/b.tsx': text(), 'app/package.json': '{}', 'other.txt': 'x' })
  execFileSync('git', ['clone', '-q', 'server', 'mine'], { cwd: dir, stdio: 'ignore' })
  const mine = make('mine')
  return { colleague, mine, push, repo: git(path.join(mine.root, 'app')) }
}

test('отставание видно после проверки, а обновление не трогает чужие для него файлы', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/b.tsx': text({ 1: 'new\n' }), 'app/package.json': '{ "a": 1 }' })
  assert.equal((await repo.status()).behind, 0)
  await repo.fetch()
  assert.deepEqual(await repo.status(), { repo: true, branch: 'develop', upstream: 'origin/develop', ahead: 0, behind: 1 })
  mine.put('app/страница.tsx', 'своё')
  mine.put('app/новый.tsx', 'новое')
  assert.deepEqual(await repo.update(), { clash: [], dependencies: true })
  assert.equal(mine.get('app/b.tsx'), text({ 1: 'new\n' }))
  assert.equal(mine.get('app/страница.tsx'), 'своё')
  assert.equal(mine.get('app/новый.tsx'), 'новое')
  assert.equal((await repo.status()).behind, 0)
})

test('разные строки одного файла соединяются, прежний файл сохраняется', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/страница.tsx': text({ 1: 'их\n' }) })
  await repo.fetch()
  mine.put('app/страница.tsx', text({ 15: 'моё\n' }))
  mine.git('add', '-A')
  // It may install packages for a minute, and Tasweer may be closed before that.
  fs.writeFileSync(path.join(mine.root, '.git/hooks/post-merge'), '#!/bin/sh\ncp app/страница.tsx .git/seen\n', { mode: 0o755 })
  assert.deepEqual((await repo.update()).clash, [])
  for (const file of ['app/страница.tsx', '.git/seen']) assert.equal(mine.get(file), text({ 1: 'их\n', 15: 'моё\n' }))
  const kept = mine.git('for-each-ref', '--format=%(refname)', 'refs/tasweer')
  assert.equal(mine.git('show', `${kept}:app/страница.tsx`), text({ 15: 'моё\n' }).trim())
})

test('вложенный репозиторий, который остался на прежнем коммите, обновлению не мешает', async () => {
  const { colleague, mine, repo } = pair()
  const point = (to) => {
    colleague.git('update-index', '--add', '--cacheinfo', `160000,${to.repeat(40)},shared`)
    colleague.git('commit', '-qm', `shared ${to}`)
    colleague.git('push', '-q', 'origin', 'HEAD')
  }
  point('1')
  await repo.fetch()
  await repo.update()
  execFileSync('git', ['init', '-q', path.join(mine.root, 'shared')])
  mine.git('-C', 'shared', 'commit', '-q', '--allow-empty', '-m', 'inside')
  point('2')
  await repo.fetch()
  assert.deepEqual((await repo.update()).clash, [])
  assert.match(mine.git('ls-files', '-s', 'shared'), /^160000 2{40}/)
})

test('одни и те же строки, удалённый и новый файл: ничего не меняется', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/страница.tsx': text({ 1: 'их\n' }), 'app/b.tsx': null, 'app/c.tsx': 'их' })
  await repo.fetch()
  mine.put('app/страница.tsx', text({ 1: 'моё\n' }))
  mine.put('app/b.tsx', text({ 3: 'моё\n' }))
  mine.put('app/c.tsx', 'моё')
  const before = [mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain')]
  assert.deepEqual((await repo.update()).clash.sort(), ['app/b.tsx', 'app/c.tsx', 'app/страница.tsx'])
  assert.deepEqual([mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain')], before)
  assert.equal(mine.get('app/c.tsx'), 'моё')
})

test('свои коммиты соединяются с новыми, а при споре остаются как были', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/страница.tsx': text({ 1: 'их\n' }) })
  mine.put('app/страница.tsx', text({ 10: 'коммит\n' }))
  mine.git('commit', '-qam', 'mine')
  mine.put('app/страница.tsx', text({ 10: 'коммит\n', 18: 'не в коммите\n' }))
  await repo.fetch()
  assert.deepEqual((await repo.update()).clash, [])
  assert.equal(mine.get('app/страница.tsx'), text({ 1: 'их\n', 10: 'коммит\n', 18: 'не в коммите\n' }))
  assert.equal((await repo.status()).behind, 0)
  assert.equal(mine.git('log', '-1', '--format=%s'), "Merge remote-tracking branch 'origin/develop' into develop")
  push({ 'app/b.tsx': text({ 5: 'их\n' }) })
  mine.put('app/b.tsx', text({ 5: 'моё\n' }))
  mine.git('commit', '-qm', 'mine', '--', 'app/b.tsx')
  await repo.fetch()
  const head = mine.git('rev-parse', 'HEAD')
  assert.deepEqual((await repo.update()).clash, ['app/b.tsx'])
  assert.equal(mine.git('rev-parse', 'HEAD'), head)
  assert.equal(fs.existsSync(path.join(mine.root, '.git/MERGE_HEAD')), false)
})

test('если git отказал посреди обновления, файлы возвращаются', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/страница.tsx': text({ 1: 'их\n' }) })
  mine.put('other.txt', 'коммит')
  mine.git('commit', '-qam', 'mine')
  await repo.fetch()
  mine.put('app/страница.tsx', text({ 15: 'моё\n' }))
  mine.put('app/b.tsx', 'в индексе')
  mine.git('add', 'app/b.tsx')
  // Another git is at work.
  mine.put('.git/index.lock', '')
  const head = mine.git('rev-parse', 'HEAD')
  await assert.rejects(repo.update())
  assert.deepEqual([mine.git('rev-parse', 'HEAD'), mine.get('app/страница.tsx')], [head, text({ 15: 'моё\n' })])
  fs.rmSync(path.join(mine.root, '.git/index.lock'))
  assert.deepEqual((await repo.update()).clash, [])
  assert.equal(mine.get('app/страница.tsx'), text({ 1: 'их\n', 15: 'моё\n' }))
  // What was staged beside it is staged still.
  assert.equal(mine.git('diff', '--cached', '--name-only'), 'app/b.tsx')
})

test('отправленное без правок не считается принятым, пока его коммита нет в ветке', async () => {
  const { mine, repo } = pair()
  mine.put('app/b.tsx', 'своё')
  mine.git('commit', '-qam', 'mine')
  const tip = mine.git('rev-parse', 'HEAD')
  const sent = { base: tip, commit: tip, tip }
  assert.deepEqual([await repo.holds('refs/remotes/origin/develop', sent), await repo.holds('HEAD', sent)], [false, true])
})

test('ветку можно сменить, незаконченное едет с собой, а спорное останавливает', async () => {
  const { colleague, mine, push, repo } = pair()
  colleague.git('checkout', '-qb', 'feature/login')
  push({ 'app/b.tsx': text({ 1: 'login\n' }) })
  await repo.fetch()
  assert.deepEqual((await repo.branches()).map((b) => [b.name, b.remote]).sort(), [['develop', null], ['feature/login', 'origin']])
  mine.put('app/b.tsx', 'моё')
  assert.deepEqual((await repo.switch('feature/login')).clash, ['app/b.tsx'])
  assert.equal((await repo.status()).branch, 'develop')
  mine.git('checkout', '-q', '--', 'app/b.tsx')
  mine.put('app/страница.tsx', 'моё')
  assert.deepEqual((await repo.switch('feature/login')).clash, [])
  assert.equal(mine.get('app/страница.tsx'), 'моё')
  assert.equal((await repo.status()).upstream, 'origin/feature/login')
  await assert.rejects(repo.switch('--detach'), /нет/)
})

const CODE = `import { Card } from './Card'

export const Page = () => (
  <main>
    <h1 className="text-xl">Платежи</h1>
    <Card title="Заказы" />
  </main>
)
`
const DRAWING = (color) => `<svg xmlns="http://www.w3.org/2000/svg">\n  <path fill="${color}" />\n</svg>\n`
const PICTURE = (n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, n, 0, 255])
/** One file for each way to argue: how it was, what the person has made of it, and what the others have. */
const ARGUED = {
  'app/Page.tsx': [CODE, CODE.replace('Платежи', 'Выплаты').replace('"Заказы"', '"Покупки"'), CODE.replace('Платежи', 'Приходы').replace('text-xl', 'text-2xl')],
  'app/ru.json': ['{\n  "a": "Один"\n}\n', '{\n  "a": "Моё"\n}\n', '{\n  "a": "Чужое"\n}\n'],
  'app/index.css': ['a {\n  color: red;\n}\n', 'a {\n  color: blue;\n}\n', 'a {\n  color: green;\n}\n'],
  'app/logo.png': [PICTURE(1), PICTURE(2), PICTURE(3)],
  'app/icon.svg': [DRAWING('red'), DRAWING('blue'), DRAWING('green')],
  // Nothing alike, or git takes one of them for another under a new name.
  'app/dropped.tsx': [text(), null, text({ 1: 'их\n' })],
  'app/kept.tsx': ['a\nb\n', 'моё\nb\n', null],
  'app/new.tsx': [null, 'export const mine = 1\n', 'export const theirs = 2\n'],
}
const version = (n) => Object.fromEntries(Object.entries(ARGUED).map(([file, versions]) => [file, versions[n]]))
/** The folder as the person sees it. */
const folder = ({ root }) => Object.fromEntries(Object.keys(ARGUED).map((file) => [file, fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file)).toString('latin1') : null]))
const plain = (files) => Object.fromEntries(Object.entries(files).map(([file, body]) => [file, body === null ? null : Buffer.from(body).toString('latin1')]))

for (const isCommitted of [false, true]) {
  test(`ответ по каждому файлу решает, что в нём останется, и всё можно вернуть: ${isCommitted ? 'свои коммиты' : 'незаконченное'}`, async () => {
    const { mine, push, repo } = pair()
    push(Object.fromEntries(Object.entries(version(0)).filter(([, body]) => body !== null)))
    await repo.fetch()
    await repo.update()
    for (const [file, body] of Object.entries(version(1))) body === null ? fs.rmSync(path.join(mine.root, file)) : mine.put(file, body)
    if (isCommitted) {
      mine.git('add', '-A')
      mine.git('commit', '-qm', 'mine')
    }
    push(version(2))
    await repo.fetch()
    const state = () => [mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain'), folder(mine)]
    const before = state()
    const ground = await repo.ground()
    const open = await repo.plan(ground)
    assert.deepEqual([open.clash, [...new Set(open.disputes.map((d) => d.file))].sort()], [[], Object.keys(ARGUED).sort()])
    assert.deepEqual(open.disputes.filter((d) => d.kind === 'file').map((d) => [d.file, d.by]).sort(), [['app/dropped.tsx', 'mine'], ['app/icon.svg', undefined], ['app/kept.tsx', 'theirs'], ['app/logo.png', undefined], ['app/new.tsx', undefined]])
    assert.deepEqual(state(), before)

    for (const [side, n] of [['mine', 1], ['theirs', 2]]) {
      const plan = await repo.plan(ground, { pick: () => side })
      assert.ok(plan.disputes.every((d) => d.side === side))
      const point = await repo.carryOut(plan)
      const wanted = plain(version(n))
      // What only one of them has changed is there with any answer.
      wanted['app/Page.tsx'] = plain({ a: CODE.replace('Платежи', side === 'mine' ? 'Выплаты' : 'Приходы').replace('"Заказы"', '"Покупки"').replace('text-xl', 'text-2xl') }).a
      const { behind, ahead } = await repo.status()
      assert.deepEqual([folder(mine), behind, ahead], [wanted, 0, isCommitted ? 2 : 0], side)
      assert.equal(mine.git('rev-parse', isCommitted ? 'HEAD^2' : 'HEAD'), mine.git('rev-parse', 'origin/develop'))
      if (isCommitted) assert.equal(mine.git('status', '--porcelain'), '')
      await repo.back(point)
      assert.deepEqual(state(), before, side)
    }
  })
}

test('о файле, который git велено не замечать, тоже спрашивают, а прежний сохраняется', async () => {
  const { colleague, mine, push, repo } = pair()
  push({ '.gitignore': '*.local.json\n' })
  await repo.fetch()
  await repo.update()
  mine.put('app/keys.local.json', '{ "a": "моё" }')
  colleague.put('app/keys.local.json', '{ "a": "их" }')
  colleague.git('add', '-f', 'app/keys.local.json')
  push({ 'app/b.tsx': text({ 1: 'их\n' }) })
  await repo.fetch()
  assert.deepEqual((await repo.update()).clash, ['app/keys.local.json'])
  const ground = await repo.ground()
  const point = await repo.carryOut(await repo.plan(ground, { pick: () => 'theirs' }))
  assert.equal(mine.get('app/keys.local.json'), '{ "a": "их" }')
  const kept = mine.git('for-each-ref', '--format=%(refname)', 'refs/tasweer')
  assert.equal(mine.git('show', `${kept}:app/keys.local.json`), '{ "a": "моё" }')
  await repo.back(point)
  assert.deepEqual([mine.get('app/keys.local.json'), mine.get('app/b.tsx'), mine.git('status', '--porcelain')], ['{ "a": "моё" }', text(), ''])
  colleague.git('checkout', '-qb', 'other')
  colleague.git('push', '-q', 'origin', 'HEAD')
  await repo.fetch()
  assert.deepEqual((await repo.switch('other')).clash, ['app/keys.local.json'])
})

test('строки сошлись, а код нет: файл соединяется по смыслу', async () => {
  const { mine, push, repo } = pair()
  const lines = (...own) => `${own.join('\n')}\nexport const a = 1\nexport const b = 2\nexport const c = 3\nexport const d = 4\nexport const e = 5\n`
  push({ 'app/Page.tsx': lines("import { A } from './a'") })
  await repo.fetch()
  await repo.update()
  // Both have brought the same name, each at another end of the file.
  mine.put('app/Page.tsx', lines("import { Row } from './row'", "import { A } from './a'").replace('a = 1', 'a = Row'))
  push({ 'app/Page.tsx': `${lines("import { A } from './a'").replace('e = 5', 'e = Row')}import { Row } from './row'\n` })
  await repo.fetch()
  assert.deepEqual(await repo.update(), { clash: [], dependencies: false })
  const code = mine.get('app/Page.tsx')
  assert.deepEqual([code.match(/import \{ Row \}/g).length, /a = Row[^]*e = Row/.test(code)], [1, true])
})

test('автора чужой версии называют, когда он один, а себя не называют', async () => {
  const { colleague, mine, push, repo } = pair()
  const as = (name) => (colleague.git('config', 'user.name', name), colleague.git('config', 'user.email', `${name}@localhost`))
  const env = ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL'].map((name) => [name, process.env[name]])
  for (const [name] of env) delete process.env[name]
  try {
    as('maria')
    push({ 'app/b.tsx': text({ 1: 'их\n' }), 'other.txt': 'y' })
    as('timur')
    push({ 'other.txt': 'z' })
    as('me')
    push({ 'app/страница.tsx': text({ 1: 'с другого компьютера\n' }) })
  } finally {
    for (const [name, value] of env) process.env[name] = value
  }
  mine.git('config', 'user.email', 'me@localhost')
  await repo.fetch()
  const authors = await repo.authorsOf(['app/b.tsx', 'other.txt', 'app/страница.tsx'], 'HEAD', 'origin/develop')
  assert.deepEqual([...authors].map(([file, { name }]) => [file, name]).sort(), [['app/b.tsx', 'maria'], ['app/страница.tsx', null]])
})

test('файл, который коллеги назвали иначе, получает то, что в нём поменяли в своих коммитах', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/Page.tsx': CODE })
  await repo.fetch()
  await repo.update()
  mine.put('app/Page.tsx', CODE.replace('Платежи', 'Выплаты').replace('"Заказы"', '"Покупки"'))
  mine.git('commit', '-qam', 'mine')
  push({ 'app/Page.tsx': null, 'app/pages/Home.tsx': CODE.replace('Платежи', 'Приходы') })
  await repo.fetch()
  const ground = await repo.ground()
  const [dispute, ...rest] = (await repo.plan(ground)).disputes
  assert.deepEqual([rest, dispute.file, dispute.kind, dispute.mine.own, dispute.theirs.own], [[], 'app/pages/Home.tsx', 'text', 'Выплаты', 'Приходы'])
  await repo.carryOut(await repo.plan(ground, { pick: () => 'mine' }))
  assert.equal(mine.get('app/pages/Home.tsx'), CODE.replace('Платежи', 'Выплаты').replace('"Заказы"', '"Покупки"'))
  assert.deepEqual([fs.existsSync(path.join(mine.root, 'app/Page.tsx')), mine.git('status', '--porcelain')], [false, ''])
})

test('когда git сам запутался в именах, выбирать не предлагают', async () => {
  const { mine, push, repo } = pair()
  const other = CODE.replace('Платежи', 'Скидки')
  push({ 'app/One.tsx': CODE, 'app/Two.tsx': other })
  await repo.fetch()
  await repo.update()
  // Two files have become one, each side has made it from another one, and each has changed what the other one has renamed.
  mine.git('mv', 'app/One.tsx', 'app/Both.tsx')
  mine.put('app/Both.tsx', CODE.replace('Платежи', 'Выплаты'))
  mine.put('app/Two.tsx', other.replace('Скидки', 'Акции'))
  mine.git('commit', '-qam', 'mine')
  push({ 'app/Two.tsx': null, 'app/Both.tsx': other.replace('Скидки', 'Подарки'), 'app/One.tsx': CODE.replace('Платежи', 'Приходы') })
  await repo.fetch()
  const { clash, disputes } = await repo.plan(await repo.ground())
  assert.ok(clash.length || disputes.every((d) => !/^<{7}/m.test(`${d.texts.mine}${d.texts.theirs}${d.bytes?.mine}${d.bytes?.theirs}`)))
  assert.deepEqual(clash, ['app/Both.tsx'])
})
