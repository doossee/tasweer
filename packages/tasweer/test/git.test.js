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
