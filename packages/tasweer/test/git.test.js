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

test('если git отказал в самом конце, папка не остаётся наполовину новой', async () => {
  for (const own of [{}, { 'app/страница.tsx': text({ 15: 'моё\n' }) }]) {
    const { mine, push, repo } = pair()
    push({ 'app/страница.tsx': text({ 1: 'их\n' }), 'app/b.tsx': null, 'app/c.tsx': 'новый' })
    await repo.fetch()
    for (const [file, body] of Object.entries(own)) mine.put(file, body)
    const state = () => [mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain'), fs.readdirSync(path.join(mine.root, 'app')).sort(), mine.get('app/страница.tsx')]
    const before = state()
    // The files are in their places already, but the branch cannot be moved.
    const lock = path.join(mine.root, '.git/refs/heads/develop.lock')
    fs.writeFileSync(lock, '')
    await assert.rejects(repo.update())
    assert.deepEqual(state(), before)
    fs.rmSync(lock)
    const point = await repo.carryOut(await repo.plan(await repo.ground()))
    assert.deepEqual([mine.get('app/страница.tsx'), mine.get('app/c.tsx')], [text({ 1: 'их\n', ...(own['app/страница.tsx'] && { 15: 'моё\n' }) }), 'новый'])
    // The way back is no different.
    const after = state()
    fs.writeFileSync(lock, '')
    await assert.rejects(repo.back(point))
    assert.deepEqual(state(), after)
    fs.rmSync(lock)
    await repo.back(point)
    assert.deepEqual(state(), before)
  }
})

test('если git остановили, когда всё уже на месте, обновление остаётся', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/страница.tsx': text({ 1: 'их\n' }) })
  await repo.fetch()
  // Somebody is tired of waiting for a hook of the project.
  fs.writeFileSync(path.join(mine.root, '.git/hooks/post-merge'), '#!/bin/sh\nkill -9 $PPID\n', { mode: 0o755 })
  await repo.carryOut(await repo.plan(await repo.ground()))
  assert.deepEqual([mine.git('status', '--porcelain'), mine.get('app/страница.tsx'), (await repo.status()).behind], ['', text({ 1: 'их\n' }), 0])
})

test('отправленное без правок не считается принятым, пока его коммита нет в ветке', async () => {
  const { mine, repo } = pair()
  mine.put('app/b.tsx', 'своё')
  mine.git('commit', '-qam', 'mine')
  const tip = mine.git('rev-parse', 'HEAD')
  const sent = { base: tip, commit: tip, tip }
  assert.deepEqual([await repo.holds('refs/remotes/origin/develop', sent), await repo.holds('HEAD', sent)], [false, true])
})

test('принятое узнают, даже если рядом с ним поменяли что-то ещё', async () => {
  const { mine, colleague, push, repo } = pair()
  push({ 'app/Page.tsx': CODE })
  mine.git('pull', '-q')
  const base = mine.git('rev-parse', 'HEAD')
  mine.put('app/Page.tsx', CODE.replace('Платежи', 'Выплаты'))
  mine.git('commit', '-qam', 'mine')
  const sent = { base, commit: mine.git('rev-parse', 'HEAD'), tip: mine.git('rev-parse', 'HEAD') }
  mine.git('reset', '-q', '--hard', base)
  const holds = async (code, more = {}) => {
    push({ 'app/Page.tsx': code, ...more })
    await repo.fetch()
    return repo.holds('origin/develop', sent)
  }
  assert.equal(await holds(CODE.replace('"Заказы"', '"Покупки"')), false)
  const taken = CODE.replace('Платежи', 'Выплаты').replace('"Заказы"', '"Покупки"')
  assert.equal(await holds(taken), true)
  assert.equal(await holds(taken.replace('text-xl', 'text-2xl')), true)
  // Somebody has taken it back, or has said it in another way.
  assert.equal(await holds(taken.replace('Выплаты', 'Платежи')), false)
  assert.equal(await holds(taken.replace('Выплаты', 'Приходы')), false)
  colleague.git('mv', 'app/Page.tsx', 'app/Home.tsx')
  colleague.put('app/Home.tsx', taken)
  colleague.git('commit', '-qam', 'name')
  colleague.git('push', '-q')
  await repo.fetch()
  assert.equal(await repo.holds('origin/develop', sent), true)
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

test('ветка задачи знает, для какой она и сколько там нового', async () => {
  const { colleague, mine, push, repo } = pair()
  const standing = async () => {
    const { branch, upstream, behind } = await repo.status()
    const at = await repo.standing(branch, 'origin', upstream)
    return [upstream, behind, at.isTask, at.base, at.ahead]
  }
  assert.deepEqual(await standing(), ['origin/develop', 0, false, null, 0])
  // Right after a release main has all of develop, and one commit more that has only joined them.
  colleague.git('checkout', '-qb', 'main')
  colleague.git('commit', '-q', '--allow-empty', '-m', 'release')
  colleague.git('push', '-q', 'origin', 'HEAD')
  mine.git('checkout', '-qb', 'feat/cards', 'origin/develop')
  mine.put('app/b.tsx', text({ 5: 'задача\n' }))
  mine.git('commit', '-qam', 'task')
  colleague.git('checkout', '-q', 'develop')
  colleague.git('checkout', '-qb', 'feat/other')
  push({ 'app/страница.tsx': text({ 1: 'их\n' }) })
  colleague.git('checkout', '-q', 'develop')
  colleague.git('merge', '-q', '--no-ff', '-m', 'join', 'feat/other')
  colleague.git('push', '-q', 'origin', 'HEAD')
  await repo.fetch()
  // It follows develop until it has a place of its own on the server.
  assert.deepEqual(await standing(), ['origin/develop', 2, true, 'develop', 1])
  mine.git('push', '-q', 'origin', 'HEAD:feat/cards')
  assert.deepEqual(await standing(), ['origin/feat/cards', 0, true, 'develop', 1])
  assert.deepEqual(await repo.update([], 'origin/develop'), { clash: [], dependencies: false })
  assert.deepEqual([mine.get('app/страница.tsx'), mine.get('app/b.tsx')], [text({ 1: 'их\n' }), text({ 5: 'задача\n' })])
  assert.deepEqual([mine.git('log', '-1', '--format=%s'), await standing()], ["Merge remote-tracking branch 'origin/develop' into feat/cards", ['origin/feat/cards', 0, true, 'develop', 0]])
  // It goes to develop, and there is one more commit in it that only joins. That is nothing new.
  mine.git('push', '-q', 'origin', 'HEAD:feat/cards')
  colleague.git('fetch', '-q')
  colleague.git('merge', '-q', '--no-ff', '-m', 'join', 'origin/feat/cards')
  colleague.git('push', '-q', 'origin', 'HEAD')
  await repo.fetch()
  assert.deepEqual(await standing(), ['origin/feat/cards', 0, true, 'develop', 0])
  mine.git('checkout', '-q', '--detach')
  assert.deepEqual((await standing()).slice(2), [false, null, 0])
})

test('принятая ветка задачи закончена, и develop после неё открывается сразу свежим', async () => {
  const { colleague, mine, push, repo } = pair()
  const isOver = async () => (await repo.standing((await repo.status()).branch, 'origin')).over
  const develop = async (...merge) => {
    colleague.git('fetch', '-q')
    colleague.git('merge', '-q', ...merge)
    if (merge.includes('--squash')) colleague.git('commit', '-qm', 'feat: другая')
    colleague.git('push', '-q', 'origin', 'HEAD')
    await repo.fetch()
  }
  const task = (name, line) => {
    mine.git('checkout', '-q', '--no-track', '-B', name, 'origin/develop')
    mine.put('app/b.tsx', mine.get('app/b.tsx').replace(line, `${name}\n`))
    mine.git('commit', '-qam', name)
    mine.git('push', '-q', 'origin', `HEAD:${name}`)
  }
  assert.equal(await isOver(), false)
  // Nobody has done anything in it yet, and develop goes on.
  mine.git('checkout', '-q', '--no-track', '-b', 'feat/new')
  assert.equal(await isOver(), false)
  push({ 'other.txt': 'y' })
  await repo.fetch()
  assert.equal(await isOver(), false)
  const [first, , , fourth] = text().match(/[^\n]*\n/g)
  task('feat/a', first)
  assert.equal(await isOver(), false)
  await develop('--no-ff', '-m', 'join', 'origin/feat/a')
  assert.equal(await isOver(), true)
  // Its commits have become one, and somebody has gone on from there.
  task('feat/b', fourth)
  await develop('--squash', 'origin/feat/b')
  push({ 'other.txt': 'z' })
  await repo.fetch()
  assert.equal(await isOver(), true)
  mine.put('app/b.tsx', `${mine.get('app/b.tsx')}ещё\n`)
  mine.git('commit', '-qam', 'more')
  assert.equal(await isOver(), false)

  assert.deepEqual(await repo.switch('develop'), { clash: [], dependencies: false })
  assert.deepEqual([mine.git('rev-parse', 'HEAD', 'develop'), mine.get('app/b.tsx').includes('feat/b')], [`${mine.git('rev-parse', 'origin/develop')}\n`.repeat(2).trim(), true])
  // With something of the person's own in it, it waits for an update.
  mine.put('other.txt', 'моё')
  mine.git('commit', '-qam', 'own')
  const own = mine.git('rev-parse', 'HEAD')
  mine.git('checkout', '-q', 'feat/a')
  push({ 'other.txt': 'их' })
  await repo.fetch()
  assert.deepEqual(await repo.switch('develop'), { clash: [], dependencies: false })
  assert.equal(mine.git('rev-parse', 'HEAD'), own)
  assert.deepEqual(await repo.status(), { repo: true, branch: 'develop', upstream: 'origin/develop', ahead: 1, behind: 1 })
  // A task that was begun from develop follows it, but it is not develop.
  mine.git('branch', '--track', 'feat/c', 'origin/develop')
  const begun = mine.git('rev-parse', 'feat/c')
  push({ 'other.txt': 'ещё' })
  await repo.fetch()
  await repo.switch('feat/c')
  assert.deepEqual([mine.git('rev-parse', 'HEAD'), (await repo.status()).behind], [begun, 1])
})

test('обновление, которое начали в терминале и которое встало на споре, отступает и ничего не забирает', async () => {
  const { mine, push, repo } = pair()
  const [PAGE, there] = ['app/страница.tsx', 'origin/develop']
  push({ [PAGE]: text({ 1: 'их\n', 15: 'их\n' }), 'app/новый.tsx': 'новый', 'other.txt': null })
  mine.put(PAGE, text({ 1: 'моё\n' }))
  mine.git('commit', '-qam', 'моё')
  mine.put('app/b.tsx', text({ 3: 'ещё не в git\n' }))
  mine.put('app/заметка.txt', 'моя')
  mine.git('fetch', '-q')
  const state = () => [mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain'), ...['app/b.tsx', 'app/заметка.txt', PAGE].map(mine.get)]
  const before = state()
  assert.equal(await repo.stuck([there]), null)
  await repo.setAside(there)
  assert.deepEqual(state(), before)

  const begin = (branch = there) => assert.throws(() => mine.git('merge', branch))
  begin()
  assert.match(mine.get(PAGE), /^<{7} HEAD$/m)
  assert.deepEqual(await repo.stuck([null, 'origin/main', there]), { by: there })
  await assert.rejects(repo.update(), /не закончено/)
  // The branch that this one is for is another matter.
  await repo.setAside('origin/HEAD~1')
  assert.deepEqual(await repo.stuck([there]), { by: there })
  await repo.setAside(there)
  assert.deepEqual(state(), before)
  assert.equal(await repo.stuck([there]), null)
  assert.deepEqual((await repo.update()).clash, [PAGE])

  // Whatever somebody has done since then stays, and nothing else moves either.
  const solved = text({ 1: 'вместе\n', 15: 'их\n' })
  const works = {
    'спор решён': () => mine.put(PAGE, solved),
    'спор решён и отмечен': () => (mine.put(PAGE, solved), mine.git('add', PAGE)),
    'решено не всё': () => mine.put(PAGE, mine.get(PAGE).replace('моё\n', 'моё и новое\n')),
    'поправлено то, что соединил git': () => mine.put('app/новый.tsx', 'новый и лучше'),
    'удалённое вернули': () => mine.put('other.txt', 'нужен'),
    'добавлено своё': () => (mine.put('app/мой.tsx', 'мой'), mine.git('add', 'app/мой.tsx')),
  }
  for (const [what, work] of Object.entries(works)) {
    begin()
    work()
    const now = () => [...state(), fs.readdirSync(path.join(mine.root, 'app')).map((file) => mine.get(`app/${file}`)), fs.existsSync(path.join(mine.root, 'other.txt'))]
    const then = now()
    await assert.rejects(repo.setAside(there), /Вы уже соединяете сами: \S+\. /, what)
    assert.deepEqual(now(), then, what)
    mine.git('add', '-A')
    mine.git('reset', '-q', '--hard')
    mine.put('app/b.tsx', text({ 3: 'ещё не в git\n' }))
    mine.put('app/заметка.txt', 'моя')
  }

  // Tasweer takes its updates from the server only, and what else somebody joins is theirs to finish.
  mine.git('switch', '-q', '-c', 'other', 'HEAD~1')
  mine.git('stash', '-q')
  mine.put(PAGE, text({ 1: 'другое\n' }))
  mine.git('commit', '-qam', 'другое')
  mine.git('switch', '-q', 'develop')
  begin('other')
  assert.deepEqual(await repo.stuck([there]), { by: null })
  await repo.setAside(there)
  await repo.setAside(null)
  assert.deepEqual(await repo.stuck([there]), { by: null })
})

test('обновление с переносом коммитов, которое встало на споре, отступает так же', async () => {
  const { mine, push, repo } = pair()
  const [PAGE, there] = ['app/страница.tsx', 'origin/develop']
  mine.git('config', 'rebase.autoStash', 'true')
  push({ [PAGE]: text({ 1: 'их\n', 15: 'их\n', 18: 'их\n' }), 'app/новый.tsx': 'новый', 'other.txt': null })
  mine.put('app/b.tsx', text({ 7: 'первый\n' }))
  mine.git('commit', '-qam', 'первый')
  mine.put(PAGE, text({ 1: 'моё\n' }))
  mine.git('commit', '-qam', 'второй')
  mine.put(PAGE, text({ 1: 'моё\n', 18: 'третий\n' }))
  mine.git('commit', '-qam', 'третий')
  mine.put('app/package.json', '{ "ещё": "не в git" }')
  mine.put('app/заметка.txt', 'моя')
  const state = () => [mine.git('rev-parse', 'HEAD'), mine.git('branch', '--show-current'), mine.git('status', '--porcelain'), mine.git('stash', 'list'), ...['app/b.tsx', 'app/package.json', 'app/заметка.txt', PAGE].map(mine.get)]
  const before = state()

  const begin = () => assert.throws(() => mine.git('pull', '-q', '--rebase'))
  begin()
  assert.equal(mine.git('branch', '--show-current'), '')
  // The branch is the one whose commits are on their way.
  assert.deepEqual([(await repo.status()).branch, (await repo.status()).upstream, await repo.stuck([there])], ['develop', there, { by: there }])
  const news = async () => (await repo.standing('develop', 'origin', there)).fresh
  assert.equal(await news(), 0)
  await repo.setAside(there)
  assert.deepEqual(state(), before)
  assert.equal(await news(), 1)
  assert.equal(await repo.stuck([there]), null)
  assert.deepEqual((await repo.update()).clash, [PAGE])

  const works = {
    'спор решён': () => mine.put(PAGE, text({ 1: 'вместе\n', 15: 'их\n', 18: 'их\n' })),
    'поправлено и другое': () => mine.put('app/b.tsx', text({ 7: 'лучше\n' })),
    'удалённое вернули': () => mine.put('other.txt', 'нужен'),
    // The next commit has its own dispute, and nothing in the folder tells any more of what was joined by hand in the one before.
    'перенос пошёл дальше': () => {
      mine.put(PAGE, text({ 1: 'вместе\n', 15: 'их\n', 18: 'их\n' }))
      mine.git('add', PAGE)
      assert.throws(() => mine.git('-c', 'core.editor=true', 'rebase', '--continue'))
      assert.match(mine.get(PAGE), /^<{7} HEAD\nих$/m)
    },
  }
  for (const [what, work] of Object.entries(works)) {
    begin()
    work()
    const now = () => [mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain'), ...['app/b.tsx', PAGE].map(mine.get), fs.existsSync(path.join(mine.root, 'other.txt'))]
    const then = now()
    await assert.rejects(repo.setAside(there), /Вы уже соединяете сами/, what)
    assert.deepEqual(now(), then, what)
    fs.rmSync(path.join(mine.root, 'other.txt'), { force: true })
    mine.git('rebase', '--abort')
    assert.deepEqual(state(), before, what)
  }

  // Whoever goes over their own commits does not bring anything.
  mine.git('-c', "sequence.editor=sed -i.old '1s/^pick/edit/'", 'rebase', '-q', '-i', 'HEAD~3')
  assert.deepEqual([(await repo.status()).branch, await repo.stuck([there, 'origin/HEAD'])], ['develop', { by: null }])
  await repo.setAside(there)
  assert.deepEqual(await repo.stuck([there]), { by: null })
})

test('слияние, которое соединили руками посреди переноса коммитов, не теряется', async () => {
  const { mine, push, repo } = pair()
  const [PAGE, B, there] = ['app/страница.tsx', 'app/b.tsx', 'origin/develop']
  push({ [PAGE]: text({ 18: 'их\n' }) })
  const commit = (file, changes, message) => (mine.put(file, text(changes)), mine.git('commit', '-qam', message))
  mine.git('switch', '-qc', 'aside')
  commit(B, { 7: 'сбоку\n' }, 'сбоку')
  mine.git('switch', '-q', 'develop')
  commit(B, { 7: 'моё\n' }, 'моё')
  assert.throws(() => mine.git('merge', '-q', 'aside'))
  commit(B, { 7: 'моё и сбоку\n' }, 'вместе')
  commit(PAGE, { 18: 'моё\n' }, 'позже')
  mine.git('fetch', '-q')
  assert.throws(() => mine.git('rebase', '-q', '--rebase-merges', there))
  // Both have a mark in the folder of git now, and it is the commits that are on their way.
  assert.deepEqual([(await repo.status()).branch, await repo.stuck([there])], ['develop', { by: there }])
  mine.put(B, text({ 7: 'вместе и лучше\n' }))
  mine.git('add', B)
  assert.throws(() => mine.git('-c', 'core.editor=true', 'rebase', '--continue'))
  assert.match(mine.get(PAGE), /^<{7} HEAD$/m)
  await assert.rejects(repo.setAside(there), /Вы уже соединяете сами/)
  assert.deepEqual([mine.get(B), await repo.stuck([there])], [text({ 7: 'вместе и лучше\n' }), { by: there }])
})

test('отложенное, которое не легло обратно, тоже не закончено', async () => {
  const { mine, push, repo } = pair()
  const [PAGE, there] = ['app/страница.tsx', 'origin/develop']
  mine.put(PAGE, text({ 1: 'моё\n' }))
  mine.git('stash', '-q')
  push({ [PAGE]: text({ 1: 'их\n' }) })
  mine.git('pull', '-q')
  assert.throws(() => mine.git('stash', 'pop'))
  push({ 'app/b.tsx': text({ 1: 'их\n' }) })
  await repo.fetch()
  assert.deepEqual(await repo.stuck([there]), { by: null })
  const left = mine.get(PAGE)
  await assert.rejects(repo.update(), /не закончено/)
  assert.equal(mine.get(PAGE), left)
  mine.put(PAGE, text({ 1: 'вместе\n' }))
  mine.git('add', PAGE)
  assert.equal(await repo.stuck([there]), null)
})

test('что нового: принятый запрос это одно изменение, с его названием и автором', async () => {
  const { colleague, mine, push, repo } = pair()
  const by = (name) => colleague.git('config', 'user.name', name) || Object.assign(process.env, { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: `${name}@localhost` })
  /** A branch that somebody has worked in, and what a server says when it is merged. */
  const request = (name, branch, title, words) => {
    colleague.git('checkout', '-q', 'develop')
    colleague.git('checkout', '-qb', branch)
    by(name)
    push({ [`app/${name}.txt`]: 'a' }, 'first')
    push({ [`app/${name}.txt`]: 'b' }, 'second')
    colleague.git('checkout', '-q', 'develop')
    by('server')
    colleague.git('merge', '-q', '--no-ff', '-m', words(branch, title), branch)
    colleague.git('push', '-q', 'origin', 'HEAD')
  }
  try {
    request('maria', 'fix/a', 'Новый заголовок', (branch, title) => `Merge branch '${branch}' into 'develop'\n\n${title}\n\nSee merge request team/site!7`)
    by('igor')
    push({ 'app/b.tsx': text({ 1: 'их\n' }) }, 'fix: цены (#8)')
    request('olga', 'fix/b', 'Подвал', (branch, title) => `Merge pull request #9 from team/${branch}\n\n${title}`)
    // Nobody has said what for, so it is told by what is in it.
    request('anna', 'fix/c', '', (branch) => `Merge branch '${branch}'\n\n# Conflicts:\n#\tapp/b.tsx`)
    await repo.fetch()
    assert.deepEqual((await repo.changes('origin/develop')).map(({ title, name }) => `${title} · ${name}`), ['second · anna', 'first · anna', 'Подвал · olga', 'fix: цены (#8) · igor', 'Новый заголовок · maria'])
    // The person has made one of them on another computer.
    mine.git('config', 'user.email', 'igor@localhost')
    assert.deepEqual((await repo.changes('origin/develop'))[3].name, null)
    assert.deepEqual([(await repo.standing('develop', 'origin', 'origin/develop')).fresh, (await repo.status()).behind], [5, 10])
    await repo.update()
    assert.deepEqual([await repo.changes('origin/develop'), (await repo.standing('develop', 'origin', 'origin/develop')).fresh], [[], 0])
  } finally {
    Object.assign(process.env, ME)
  }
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

test('о каждом спорном месте известно, кто его поменял, когда и для чего, даже когда файл правили все', async () => {
  const { colleague, mine, push, repo } = pair()
  const PAGE = (words, extra = '') => `export function Page() {
  return (
    <main className="${words.box ?? 'p-4'}">
      <h1>${words.title ?? 'Платежи'}</h1>
      <p>${words.text ?? 'Сегодня'}</p>
${words.link === null ? '' : `      <a href="/all" title="${words.link ?? 'Все'}">Показать</a>\n`}      <b>${words.sum ?? 'Итого'}</b>${extra}
    </main>
  )
}
`
  push({ 'app/Page.tsx': PAGE({}), 'app/notes.css': 'a {}\n\n\nb {}\n' })
  await repo.fetch()
  await repo.update()
  const as = (name) => Object.assign(process.env, { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: `${name}@localhost` })
  try {
    colleague.git('checkout', '-qb', 'feat/title')
    as('maria')
    push({ 'app/Page.tsx': PAGE({ title: 'Приходы' }) }, 'wip')
    colleague.git('checkout', '-q', 'develop')
    as('timur')
    push({ 'app/Page.tsx': PAGE({ sum: 'Всего' }), 'app/notes.css': 'a { top: 0 }\n\n\nb {}\n' }, 'feat: сумма')
    as('server')
    colleague.git('merge', '-q', '--no-ff', '-m', "Merge branch 'feat/title' into 'develop'\n\nfeat(home): новый заголовок\n\nSee merge request team/site!7", 'feat/title')
    as('olga')
    push({ 'app/Page.tsx': PAGE({ title: 'Приходы', sum: 'Всего', link: null }) }, 'убрала ссылку')
    as('me')
    push({ 'app/Page.tsx': PAGE({ title: 'Приходы', sum: 'Всего', link: null, box: 'p-8' }) }, 'с другого компьютера')
  } finally {
    Object.assign(process.env, ME)
  }
  mine.git('config', 'user.email', 'me@localhost')
  mine.put('app/Page.tsx', PAGE({ title: 'Выплаты', sum: 'Сумма', link: 'Каждая', box: 'p-6' }, '\n      <i>Новое</i>'))
  mine.put('app/notes.css', 'a { left: 0 }\n\n\nb {}\n')
  await repo.fetch()
  const ground = await repo.ground()
  const { disputes } = await repo.plan(ground)
  const authors = await repo.authorsOf(disputes, ground.head, ground.tip, ground.moved)
  assert.deepEqual(Object.fromEntries(disputes.map((d) => [d.kind === 'text' ? d.theirs.own : d.kind, Object.values({ ...authors.get(d.key), at: undefined })])), {
    'Приходы': ['maria', undefined, 'feat(home): новый заголовок'],
    'Всего': ['timur', undefined, 'feat: сумма'],
    gone: ['olga', undefined, 'убрала ссылку'],
    class: [null, undefined, 'с другого компьютера'],
    lines: ['timur', undefined, 'feat: сумма'],
  })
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

test('изменённое и ещё не сохранённое в git едет за файлом, который коллеги назвали иначе', async () => {
  const { mine, push, repo } = pair()
  const card = (tone) => `import { cn } from '../lib/cn'\n\nexport const Card = () => <i className={cn('${tone}')} />\n`
  push({ 'app/pages/Page.tsx': CODE, 'app/pages/Card.tsx': card('calm'), 'app/menu.tsx': 'export const Menu = () => <nav />\n' })
  await repo.fetch()
  await repo.update()
  const files = ['app/pages/Page.tsx', 'app/pages/Card.tsx', 'app/menu.tsx', 'app/New.tsx']
  const mark = (code, menu) => code.replace('Платежи', 'Выплаты').replace(/import .*/, `$&\nimport { Menu } from '${menu}'`).replace('/>\n', '/>\n    <Menu />\n')
  mine.put('app/pages/Page.tsx', mark(CODE, '../menu'))
  mine.put('app/pages/Card.tsx', card('loud'))
  // Nobody else knows of this one, and it takes something from the others too.
  mine.put('app/New.tsx', "import { Card } from './pages/Card'\n\nexport const New = () => <Card />\n")
  const before = [mine.git('status', '--porcelain'), ...files.map(mine.get)]
  push({
    'app/pages/Page.tsx': null, 'app/Home.tsx': CODE.replace('./Card', './ui/Card').replace('text-xl', 'text-2xl'),
    'app/pages/Card.tsx': null, 'app/ui/Card.tsx': card('calm'),
    'app/menu.tsx': null, 'app/menu/index.tsx': 'export const Menu = () => <nav />\n',
  })
  await repo.fetch()
  const ground = await repo.ground()
  const plan = await repo.plan(ground)
  assert.deepEqual([plan.clash, plan.disputes, ground.dependencies], [[], [], false])
  const point = await repo.carryOut(plan)
  const lines = (code) => code.split('\n').sort()
  assert.deepEqual([lines(mine.get('app/Home.tsx')), mine.get('app/ui/Card.tsx')], [lines(mark(CODE.replace('./Card', './ui/Card').replace('text-xl', 'text-2xl'), './menu')), card('loud')])
  assert.match(mine.get('app/New.tsx'), /'\.\/ui\/Card'/)
  assert.deepEqual(['app/pages/Page.tsx', 'app/pages/Card.tsx', 'app/menu.tsx'].map((file) => fs.existsSync(path.join(mine.root, file))), [false, false, false])
  assert.equal(mine.git('status', '--porcelain'), 'M app/Home.tsx\n M app/ui/Card.tsx\n?? app/New.tsx')
  await repo.back(point)
  assert.deepEqual([mine.git('status', '--porcelain'), ...files.map(mine.get)], before)
  assert.equal(fs.existsSync(path.join(mine.root, 'app/Home.tsx')), false)
})

test('имя файла, в котором поменялась только большая буква', async () => {
  const { mine, push, repo, colleague } = pair()
  push({ 'app/page.tsx': CODE, 'app/card.tsx': 'export const Card = () => <i />\n' })
  await repo.fetch()
  await repo.update()
  mine.put('app/page.tsx', CODE.replace('Платежи', 'Выплаты'))
  // For a Mac both names are one file, so git has to be told.
  for (const name of ['page', 'card']) colleague.git('mv', `app/${name}.tsx`, `app/${name[0].toUpperCase()}${name.slice(1)}.tsx`)
  push({ 'app/Page.tsx': CODE.replace('text-xl', 'text-2xl') })
  await repo.fetch()
  const names = () => fs.readdirSync(path.join(mine.root, 'app')).filter((name) => /^(page|card)/i.test(name)).sort()
  const ground = await repo.ground()
  const plan = await repo.plan(ground)
  assert.deepEqual([plan.clash, plan.disputes], [[], []])
  const point = await repo.carryOut(plan)
  assert.deepEqual([names(), mine.get('app/Page.tsx')], [['Card.tsx', 'Page.tsx'], CODE.replace('Платежи', 'Выплаты').replace('text-xl', 'text-2xl')])
  assert.equal(mine.git('status', '--porcelain'), 'M app/Page.tsx')
  await repo.back(point)
  assert.deepEqual([names(), mine.get('app/page.tsx'), mine.git('status', '--porcelain')], [['card.tsx', 'page.tsx'], CODE.replace('Платежи', 'Выплаты'), 'M app/page.tsx'])
})

test('папка, в имени которой поменялась большая буква, хотя в ней лежит что-то ещё', async () => {
  const { mine, push, repo, colleague } = pair()
  push({ '.gitignore': '.DS_Store\n', 'app/ui/page.tsx': CODE, 'app/ui/card.tsx': text() })
  await repo.fetch()
  await repo.update()
  const folders = () => fs.readdirSync(path.join(mine.root, 'app')).filter((name) => /^ui$/i.test(name))
  // The Finder of a Mac has been there, and git does not take away a folder that is not empty.
  mine.put('app/ui/.DS_Store', '')
  mine.put('app/ui/page.tsx', CODE.replace('Платежи', 'Выплаты'))
  colleague.git('checkout', '-qb', 'other')
  colleague.git('mv', 'app/ui', 'app/old')
  colleague.git('mv', 'app/old', 'app/Ui')
  push({ 'app/Ui/page.tsx': CODE.replace('text-xl', 'text-2xl') })
  colleague.git('push', '-q', 'origin', 'other:develop')
  await repo.fetch()
  const point = await repo.carryOut(await repo.plan(await repo.ground()))
  assert.ok(folders().includes('Ui'))
  assert.deepEqual([mine.git('status', '--porcelain'), mine.get('app/Ui/page.tsx')], ['M app/Ui/page.tsx', CODE.replace('Платежи', 'Выплаты').replace('text-xl', 'text-2xl')])
  await repo.back(point)
  assert.ok(folders().includes('ui'))
  assert.deepEqual([mine.git('status', '--porcelain'), mine.get('app/ui/page.tsx')], ['M app/ui/page.tsx', CODE.replace('Платежи', 'Выплаты')])
  // Another branch may call it so as well.
  mine.git('checkout', '-q', '--', 'app/ui/page.tsx')
  mine.git('branch', 'before')
  for (const [branch, name] of [['other', 'Ui'], ['before', 'ui']]) {
    assert.deepEqual((await repo.switch(branch)).clash, [])
    assert.ok(folders().includes(name))
    assert.deepEqual([mine.git('status', '--porcelain'), fs.readdirSync(path.join(mine.root, 'app', name)).filter((file) => file.endsWith('.tsx')).sort()], ['', ['card.tsx', 'page.tsx']])
  }
})

/** On a Mac the size of a letter does not matter. git does not notice there when somebody has changed it, and goes on under the old name. */
const isMac = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
  fs.writeFileSync(path.join(dir, 'a'), '')
  return fs.existsSync(path.join(dir, 'A'))
}
test('букву в имени файла поменяли вы сами, а git этого не заметил', { skip: !isMac() && 'этот диск различает большие и маленькие буквы' }, async () => {
  const names = ({ root }) => fs.readdirSync(path.join(root, 'app')).filter((name) => /^page/i.test(name))
  const mineOnly = CODE.replace('Платежи', 'Выплаты')
  for (const [theirs, isRenamed, side, wanted] of [
    [CODE.replace('text-xl', 'text-2xl'), false, undefined, mineOnly.replace('text-xl', 'text-2xl')],
    [CODE.replace('Платежи', 'Приходы'), false, 'theirs', CODE.replace('Платежи', 'Приходы')],
    [CODE.replace('Платежи', 'Приходы'), false, 'mine', mineOnly],
    // They have made the same letter a capital one.
    [CODE.replace('text-xl', 'text-2xl'), true, undefined, mineOnly.replace('text-xl', 'text-2xl')],
  ]) {
    const { mine, push, repo, colleague } = pair()
    push({ 'app/page.tsx': CODE })
    await repo.fetch()
    await repo.update()
    fs.renameSync(path.join(mine.root, 'app/page.tsx'), path.join(mine.root, 'app/Page.tsx'))
    mine.put('app/Page.tsx', mineOnly)
    if (isRenamed) colleague.git('mv', 'app/page.tsx', 'app/Page.tsx')
    push({ [isRenamed ? 'app/Page.tsx' : 'app/page.tsx']: theirs })
    await repo.fetch()
    const plan = await repo.plan(await repo.ground(), { pick: () => side })
    assert.deepEqual([plan.clash, plan.disputes.map((d) => [d.kind, d.by])], [[], side ? [['text', undefined]] : []])
    const point = await repo.carryOut(plan)
    assert.deepEqual([names(mine), mine.get('app/Page.tsx')], [['Page.tsx'], wanted])
    await repo.back(point)
    assert.deepEqual([names(mine).length, mine.get('app/Page.tsx')], [1, mineOnly])
  }
})

test('новый файл остаётся в своей папке, даже если коллеги её переименовали', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/parts/One.tsx': CODE, 'app/parts/Two.tsx': text() })
  await repo.fetch()
  await repo.update()
  mine.put('app/parts/hero.png', PICTURE(1))
  mine.put('app/b.tsx', text({ 3: "import hero from './parts/hero.png'\n" }))
  mine.git('add', '-A')
  mine.git('commit', '-qm', 'mine')
  push({ 'app/parts/One.tsx': null, 'app/parts/Two.tsx': null, 'app/ui/One.tsx': CODE, 'app/ui/Two.tsx': text() })
  await repo.fetch()
  assert.deepEqual(await repo.update(), { clash: [], dependencies: false })
  assert.deepEqual([mine.git('ls-files', 'app/parts', 'app/ui').split('\n'), mine.git('status', '--porcelain')], [['app/parts/hero.png', 'app/ui/One.tsx', 'app/ui/Two.tsx'], ''])
})

test('под каким именем файл теперь, видно по тому, где папка уже была', async () => {
  const { mine, push, repo } = pair()
  push({ 'app/Page.tsx': CODE })
  mine.git('pull', '-q')
  mine.git('branch', 'old')
  push({ 'app/Page.tsx': null, 'app/pages/Page.tsx': CODE.replace('Платежи', 'Приходы') })
  push({ 'app/pages/Page.tsx': null, 'app/pages/Home.tsx': CODE.replace('Платежи', 'Приходы'), 'app/b.tsx': null })
  assert.equal(await repo.nameNow('app/Page.tsx'), null)
  mine.git('pull', '-q')
  assert.deepEqual([await repo.nameNow('app/Page.tsx'), await repo.nameNow('app/b.tsx'), await repo.nameNow('app/none.tsx')], ['app/pages/Home.tsx', null, null])
  mine.git('switch', '-q', 'old')
  assert.equal(await repo.nameNow('app/pages/Home.tsx'), 'app/Page.tsx')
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
