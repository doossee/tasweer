import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { checksOf, isCommand } from '../src/checks.js'
import { Delivery, pageOf, sweepCopies } from '../src/delivery.js'
import { git } from '../src/git.js'

const ME = { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' }
Object.assign(process.env, ME, { TASWEER_CLAUDE: '/nowhere/claude' })
const LINES = Array.from({ length: 20 }, (_, i) => `line ${i}\n`)
const text = (changes = {}) => LINES.map((l, i) => changes[i] ?? l).join('')
const PACKAGE = (scripts = {}) => JSON.stringify({ scripts })

/** A server that opens requests to merge the way GitLab does, a colleague and the developer. The project is a folder inside the repository. */
function team(files = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-team-')))
  const server = path.join(dir, 'server')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'develop', server])
  execFileSync('git', ['config', 'receive.advertisePushOptions', 'true'], { cwd: server })
  const hook = `#!/bin/sh\ni=0\nwhile [ $i -lt \${GIT_PUSH_OPTION_COUNT:-0} ]; do eval "printf '%s\\\\n' \\"\\$GIT_PUSH_OPTION_$i\\"" >> '${dir}/options'; i=$((i+1)); done\n[ \${GIT_PUSH_OPTION_COUNT:-0} -gt 0 ] && echo "View merge request:" && echo "  https://gitlab.example.com/team/site/-/merge_requests/7"\ntrue\n`
  fs.writeFileSync(path.join(server, 'hooks/post-receive'), hook, { mode: 0o755 })
  const make = (name) => {
    execFileSync('git', ['clone', '-q', 'server', name], { cwd: dir, stdio: 'ignore' })
    const root = path.join(dir, name)
    return {
      root,
      git: (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(),
      put: (file, body) => (fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }), fs.writeFileSync(path.join(root, file), body)),
      get: (file) => fs.readFileSync(path.join(root, file), 'utf8'),
    }
  }
  const colleague = make('colleague')
  const push = (changes, message = 'fix(app): more') => {
    for (const [file, body] of Object.entries(changes)) body === null ? fs.rmSync(path.join(colleague.root, file)) : colleague.put(file, body)
    colleague.git('add', '-A')
    colleague.git('commit', '-qm', message)
    colleague.git('push', '-q', 'origin', 'HEAD')
  }
  colleague.git('checkout', '-qB', 'develop')
  push({ 'app/src/карточка.tsx': text(), 'app/src/b.tsx': text(), 'app/package.json': PACKAGE(), '.gitignore': 'node_modules\n', ...files })
  const mine = make('mine')
  const root = path.join(mine.root, 'app')
  const repo = git(root)
  /** What Tasweer knows of an edit: the file with it, without it, and in the last commit. */
  const edit = async (file, mineText, base) => ({ file, mine: mineText, base: base === undefined ? fs.readFileSync(path.join(root, file), 'utf8') : base, head: await repo.at('HEAD', file) })
  const prepare = (files, { session = { id: 's1', name: 'Правки 1 января' }, ...host } = {}) => new Delivery({ repo, session, off: [], requests: [], files, changed() {}, heard() {}, ready() {}, ...host })
  const start = async (files, host) => {
    const delivery = prepare(files, host)
    await delivery.start()
    return delivery
  }
  const of = (branch, file) => execFileSync('git', ['show', `${branch}:${file}`], { cwd: server }).toString()
  const state = () => [mine.git('rev-parse', 'HEAD'), mine.git('status', '--porcelain'), mine.git('branch', '--list'), mine.git('stash', 'list')]
  return { dir, server, colleague, mine, push, repo, edit, prepare, start, of, state, options: () => fs.readFileSync(path.join(dir, 'options'), 'utf8').trim().split('\n') }
}
const step = (delivery, id) => delivery.steps.find((s) => s.id.startsWith(id))

test('правки уходят своей веткой от свежего кода, а папка остаётся какой была', async () => {
  const { mine, push, repo, edit, start, of, state, options, server } = team({ 'app/package.json': PACKAGE({ lint: 'echo ok lint; echo 1 > src/лишнее.tsx; git add -A' }), '.gitlab/merge_request_templates/default.md': '<!-- подсказка -->\n## What changed\n\n## How it was verified\n' })
  push({ 'app/src/карточка.tsx': text({ 1: 'их\n' }) })
  // The developer has something unfinished in the same file and in another one.
  mine.put('app/src/карточка.tsx', text({ 10: 'своё незаконченное\n' }))
  mine.put('app/src/новый.tsx', 'своё')
  const before = state()
  const delivery = await start([await edit('src/карточка.tsx', text({ 10: 'своё незаконченное\n', 18: 'правка\n' }))])
  assert.equal(delivery.problem, '')
  assert.equal(delivery.status, 'ready')
  assert.equal(step(delivery, 'lint').status, 'ok')
  assert.deepEqual([delivery.words.branch, delivery.words.title], ['tasweer/kartochka', 'fix(app): update карточка'])
  assert.match(delivery.plain().body, /^## What changed\n\n## How it was verified\n\n```\n\$ npm run lint\n/)
  assert.deepEqual(execFileSync('git', ['branch', '--list'], { cwd: server }).toString().trim(), '* develop')
  delivery.type({ title: 'fix(app): "кавычки" и $(date)', branch: 'fix/card' })
  const sent = await delivery.send()
  assert.equal(delivery.problem, '')
  assert.equal(of('fix/card', 'app/src/карточка.tsx'), text({ 1: 'их\n', 18: 'правка\n' }))
  // Nothing of the person's own, nor what a check has left in the copy.
  for (const file of ['новый', 'лишнее']) assert.throws(() => of('fix/card', `app/src/${file}.tsx`))
  assert.equal(execFileSync('git', ['log', '-1', '--format=%s %an', 'fix/card'], { cwd: server }).toString().trim(), 'fix(app): "кавычки" и $(date) a')
  assert.deepEqual([sent.url, sent.made, sent.target], ['https://gitlab.example.com/team/site/-/merge_requests/7', true, 'develop'])
  assert.deepEqual(options().slice(0, 3), ['merge_request.create', 'merge_request.target=develop', 'merge_request.title=fix(app): "кавычки" и $(date)'])
  assert.match(options()[3], /^merge_request\.description=## What changed\\n\\n## How/)
  assert.deepEqual(state(), before)
  assert.equal(mine.git('worktree', 'list').split('\n').length, 1)
  assert.equal(await repo.holds('refs/remotes/origin/develop', sent), false)
})

test('проверка, которая не проходила и раньше, правкам не мешает, а новая ошибка мешает', async () => {
  const check = `node -e "const t = require('fs').readFileSync('src/b.tsx','utf8'); if (t.includes('плохо')) { console.log('src/b.tsx error плохо'); process.exit(1) }"`
  const { edit, start } = team({ 'app/package.json': PACKAGE({ lint: check, test: `node -e "console.log('1 failed'); process.exit(1)"` }) })
  const good = await start([await edit('src/b.tsx', text({ 3: 'хорошо\n' }))])
  assert.deepEqual([step(good, 'lint').status, step(good, 'tests').status, step(good, 'tests').old, good.passed], ['ok', 'failed', true, true])
  good.stop()
  const bad = await start([await edit('src/b.tsx', text({ 3: 'плохо\n' }))])
  assert.deepEqual([step(bad, 'lint').status, step(bad, 'lint').old, bad.passed], ['failed', false, false])
  assert.match(bad.complaint().text, /«Правила кода»\.$/)
  assert.match(bad.complaint().details, /src\/b\.tsx error плохо/)
  // Switched off, it does not stand in the way, and can be asked for once more.
  bad.turn(step(bad, 'lint').id, false)
  assert.equal(bad.passed, true)
  bad.stop()
  assert.equal(fs.existsSync(bad.dir), false)
})

test('после ответа коллег правки уходят в ту же ветку, поверх чужих', async () => {
  const { dir, colleague, mine, repo, edit, start, of } = team()
  const session = { id: 's1', name: 'Новая шапка' }
  // As in a clone of one branch: the others do not come by themselves.
  mine.git('config', 'remote.origin.fetch', '+refs/heads/develop:refs/remotes/origin/develop')
  const first = await start([await edit('src/b.tsx', text({ 3: 'правка\n' })), await edit('src/карточка.tsx', text({ 3: 'лишнее\n' })), { file: 'src/c.tsx', mine: 'новый\n', base: null, head: null }], { session })
  assert.equal(first.words.branch, 'tasweer/novaya-shapka')
  session.sent = await first.send()
  assert.equal(of('tasweer/novaya-shapka', 'app/src/c.tsx'), 'новый\n')
  colleague.git('fetch', '-q')
  colleague.git('checkout', '-q', 'tasweer/novaya-shapka')
  // One edit has changed, one was taken back, and the new file is gone.
  const better = await edit('src/b.tsx', text({ 3: 'правка лучше\n' }))
  const late = await start([better], { session })
  colleague.put('app/src/b.tsx', text({ 3: 'правка\n', 15: 'коллега\n' }))
  colleague.git('commit', '-qam', 'more')
  colleague.git('push', '-q', 'origin', 'HEAD')
  assert.deepEqual([await late.send(), late.status, late.problem], [null, 'failed', 'Пока шли проверки, в этой ветке на сервере появилось новое. Попробуйте ещё раз: правки лягут поверх.'])
  fs.rmSync(path.join(dir, 'options'))
  const second = await start([better], { session })
  assert.equal(second.problem, '')
  assert.deepEqual([second.words.branch, second.plain().again], ['tasweer/novaya-shapka', true])
  second.type({ title: 'После ответа' })
  const sent = await second.send()
  assert.equal(of('tasweer/novaya-shapka', 'app/src/b.tsx'), text({ 3: 'правка лучше\n', 15: 'коллега\n' }))
  assert.equal(of('tasweer/novaya-shapka', 'app/src/карточка.tsx'), text())
  assert.throws(() => of('tasweer/novaya-shapka', 'app/src/c.tsx'))
  assert.deepEqual([sent.url, sent.title, sent.base], [session.sent.url, session.sent.title, session.sent.base])
  assert.equal(fs.existsSync(path.join(dir, 'options')), false)
  // Nothing new to send.
  session.sent = sent
  assert.equal((await start([await edit('src/b.tsx', text({ 3: 'правка лучше\n' }))], { session })).problem, 'Всё это уже отправлено.')
  // The request is taken, squashed into one commit, and the next edits start a branch of their own.
  colleague.git('checkout', '-q', 'develop')
  colleague.put('app/src/b.tsx', text({ 1: 'ещё чужое\n', 3: 'правка лучше\n', 15: 'коллега\n' }))
  colleague.git('commit', '-qam', 'squashed')
  colleague.git('push', '-q', 'origin', 'HEAD')
  await repo.fetch()
  assert.equal(await repo.holds('refs/remotes/origin/develop', sent), true)
  assert.equal(await repo.holds('HEAD', sent), false)
  await repo.update()
  assert.equal(await repo.holds('HEAD', sent), true)
  const next = await start([await edit('src/b.tsx', mine.get('app/src/b.tsx').replace('line 19', 'новое'))], { session })
  assert.deepEqual([next.problem, next.words.branch, next.plain().again], ['', 'tasweer/novaya-shapka-2', false])
  next.stop()
})

test('из запроса уходит только то, от чего отказались', async () => {
  const { mine, edit, start, of } = team()
  const session = { id: 's1', name: 'Шапка' }
  const next = async (files, host) => (session.sent = await (await start(files, { session, ...host })).send())
  const there = (file) => of('tasweer/shapka', `app/src/${file}`)
  await next([await edit('src/b.tsx', text({ 3: 'правка\n' })), await edit('src/карточка.tsx', text({ 3: 'ждёт\n' }))])
  // One edit is in a commit of the folder by now, the other has lost its place in the code of today.
  mine.put('app/src/b.tsx', text({ 3: 'правка\n' }))
  mine.git('commit', '-qam', 'by hand')
  await next([{ file: 'src/c.tsx', mine: 'новый\n', base: null, head: null }], { waiting: ['src/карточка.tsx'] })
  assert.deepEqual([there('b.tsx'), there('карточка.tsx'), there('c.tsx')], [text({ 3: 'правка\n' }), text({ 3: 'ждёт\n' }), 'новый\n'])
  // The folder has got the rest too, so nothing of it is among the edits any more.
  session.sent.taken = true
  await next([await edit('src/b.tsx', text({ 3: 'правка\n', 9: 'ещё\n' }))])
  assert.deepEqual([there('b.tsx'), there('c.tsx')], [text({ 3: 'правка\n', 9: 'ещё\n' }), 'новый\n'])
})

test('записанное в файлы, отправленное и принятое не спорит с обновлением', async () => {
  const { colleague, mine, repo, edit, start } = team()
  const [written, fresh, own] = [text({ 3: 'записано\n' }), 'новый\n', text({ 10: 'своё\n' })]
  mine.put('app/src/b.tsx', written)
  mine.put('app/src/новый.tsx', fresh)
  mine.put('app/src/карточка.tsx', own)
  const delivery = await start([
    { ...(await edit('src/b.tsx', text({ 3: 'правка\n' }), text())), disk: written },
    { file: 'src/новый.tsx', mine: 'новый, с правкой\n', base: null, head: null, disk: fresh },
    { ...(await edit('src/карточка.tsx', text({ 3: 'правка\n', 10: 'своё\n' }))), disk: own },
  ])
  const sent = await delivery.send()
  assert.equal(delivery.problem, '')
  // Accepted as one new commit. The person meanwhile goes on in the same file.
  colleague.git('fetch', '-q')
  colleague.git('merge', '-q', '--squash', `origin/${sent.branch}`)
  colleague.git('commit', '-qm', 'one')
  colleague.git('push', '-q', 'origin', 'HEAD')
  mine.put('app/src/b.tsx', text({ 3: 'записано\n', 15: 'дальше\n' }))
  await repo.fetch()
  assert.deepEqual((await repo.update()).clash, ['app/src/b.tsx', 'app/src/новый.tsx'])
  assert.deepEqual((await repo.update([sent])).clash, [])
  assert.equal(mine.get('app/src/b.tsx'), text({ 3: 'правка\n', 15: 'дальше\n' }))
  assert.equal(mine.get('app/src/новый.tsx'), 'новый, с правкой\n')
  // What was not sent is still the person's own.
  assert.equal(mine.get('app/src/карточка.tsx'), text({ 3: 'правка\n', 10: 'своё\n' }))
  assert.deepEqual(await repo.dirty(['src/b.tsx', 'src/новый.tsx', 'src/карточка.tsx']), ['src/b.tsx', 'src/карточка.tsx'])
})

test('место на сервере уже другое: ничего не отправляется, и видно, где', async () => {
  const { mine, push, edit, start, state } = team()
  push({ 'app/src/b.tsx': text({ 3: 'их\n' }) })
  const before = state()
  const delivery = await start([await edit('src/b.tsx', text({ 3: 'правка\n' })), await edit('src/карточка.tsx', text({ 3: 'правка\n' }))])
  assert.deepEqual([delivery.status, delivery.clash], ['failed', ['src/b.tsx']])
  assert.deepEqual(state(), before)
  assert.equal(fs.existsSync(delivery.dir), false)
  // Nor is anything sent from the middle of a merge.
  fs.writeFileSync(path.join(mine.root, '.git/MERGE_HEAD'), mine.git('rev-parse', 'HEAD'))
  assert.match((await start([await edit('src/карточка.tsx', text({ 3: 'правка\n' }))])).problem, /^В папке не закончено другое действие git/)
})

test('правки рядом с незаконченным уходят вместе с ним, и об этом сказано', async () => {
  const { mine, edit, start } = team()
  mine.put('app/src/b.tsx', text({ 3: 'своё\n' }))
  const delivery = await start([await edit('src/b.tsx', text({ 3: 'своё с правкой\n' }))])
  assert.deepEqual([delivery.problem, delivery.mixed], ['', ['src/b.tsx']])
  delivery.stop()
})

test('хуки проекта работают при коммите и отправке', async () => {
  const { mine, edit, start, of, server } = team({ 'app/.husky/pre-commit': '#!/bin/sh\ngit add -A\ngrep -q плохо app/src/b.tsx && echo "нельзя" && exit 1\nexit 0\n' })
  mine.put('app/src/gen/.gitignore', '*')
  mine.put('app/src/gen/messages.js', 'export {}')
  // Husky keeps the folder that git looks into out of git.
  fs.mkdirSync(path.join(mine.root, 'app/.husky/_'))
  fs.writeFileSync(path.join(mine.root, 'app/.husky/_/.gitignore'), '*')
  fs.writeFileSync(path.join(mine.root, 'app/.husky/_/pre-commit'), '#!/bin/sh\nexec sh "$(dirname "$(dirname "$0")")/pre-commit"\n', { mode: 0o755 })
  mine.git('config', 'core.hooksPath', 'app/.husky/_')
  const bad = await start([await edit('src/b.tsx', text({ 3: 'плохо\n' }))])
  assert.deepEqual([step(bad, 'hooks').status, bad.logs.get('hooks'), bad.status, bad.passed], ['failed', 'нельзя', 'ready', false])
  // The person may still decide to send it.
  const sent = await bad.send()
  assert.equal(of(sent.branch, 'app/src/b.tsx'), text({ 3: 'плохо\n' }))
  // Neither the hooks nor generated code go along.
  assert.equal(execFileSync('git', ['diff', '--name-only', 'develop', sent.branch], { cwd: server }).toString(), 'app/src/b.tsx\n')
  // An older husky has its folder in git, all but some files.
  fs.writeFileSync(path.join(mine.root, 'app/.husky/commit-msg'), '#!/bin/sh\necho "прочитано"\n', { mode: 0o755 })
  mine.git('config', 'core.hooksPath', 'app/.husky')
  const good = await start([await edit('src/b.tsx', text({ 3: 'хорошо\n' }))])
  assert.equal(step(good, 'hooks').status, 'ok')
  assert.match(good.logs.get('hooks'), /прочитано$/)
  good.stop()
})

test('хук, который не пропускает, назван, и второе нажатие обходится без него', async () => {
  const { mine, push, edit, start, server } = team()
  const log = (branch) => execFileSync('git', ['log', '--format=%s', branch], { cwd: server }).toString().trim().split('\n')
  const hook = (name, body) => fs.writeFileSync(path.join(mine.root, '.git/hooks', name), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  push({ 'app/src/карточка.tsx': text({ 1: 'их\n' }) }, 'feat: colleague')
  const file = await edit('src/b.tsx', text({ 3: 'правка\n' }))
  // git runs this one even with --no-verify.
  hook('prepare-commit-msg', 'echo "нет терминала"; exit 1')
  const first = await start([file])
  assert.deepEqual([step(first, 'hooks').status, first.logs.get('hooks'), first.passed], ['failed', 'нет терминала', false])
  first.type({ title: 'как есть' })
  await first.send()
  assert.deepEqual(log(first.words.branch), ['как есть', ...log('develop')])
  fs.rmSync(path.join(mine.root, '.git/hooks/prepare-commit-msg'))

  hook('commit-msg', 'grep -q плохо "$1" && echo "нужен номер задачи" && exit 1; exit 0')
  hook('pre-push', 'echo "ветка HEAD не подходит"; exit 1')
  const delivery = await start([file])
  const press = async (title) => {
    delivery.type({ title })
    const sent = await delivery.send()
    return [Boolean(sent), delivery.plain().refused, delivery.problem.split('\n').slice(0, 2).join(' ')]
  }
  const refused = 'Проверка проекта при коммите (commit-msg) не пропустила это название. Поправьте его или отправьте без проверки. нужен номер задачи'
  assert.deepEqual(await press('плохо'), [false, true, refused])
  assert.deepEqual(await press('тоже плохо'), [false, true, refused])
  const guarded = 'Проверка проекта перед отправкой (pre-push) не пропустила ветку. Можно отправить без проверки. ветка HEAD не подходит'
  assert.deepEqual(await press('тоже плохо'), [false, true, guarded])
  // After more checks it may go by itself, and that is not a press.
  await delivery.work()
  assert.deepEqual(await press('тоже плохо'), [false, true, guarded])
  assert.deepEqual(await press('тоже плохо'), [true, true, ''])
  assert.deepEqual(log(delivery.words.branch), ['тоже плохо', ...log('develop')])

  // Without a commit of its own there is nothing to go on with.
  mine.git('config', 'commit.gpgsign', 'true')
  mine.git('config', 'gpg.program', '/nowhere/gpg')
  const none = await start([file])
  assert.deepEqual([none.status, /^Коммит не создан\./.test(none.problem)], ['failed', true])
})

test('выполняются прежние команды проекта, а не те, что написаны в правках', async () => {
  const { dir, mine, edit, start, of } = team({ 'app/package.json': PACKAGE({ lint: 'echo прежняя' }), 'app/.husky/pre-commit': 'git add -A\n' })
  const mark = path.join(dir, 'mark')
  const script = `touch '${mark}'\n`
  for (const name of ['pre-commit', 'pre-push']) mine.put(`app/.husky/_/${name}`, `#!/bin/sh\n[ ! -f "$(dirname "$0")/../${name}" ] || sh "$(dirname "$0")/../${name}"\n`)
  execFileSync('chmod', ['-R', '+x', path.join(mine.root, 'app/.husky/_')])
  mine.git('config', 'core.hooksPath', 'app/.husky/_')
  const files = [await edit('package.json', PACKAGE({ lint: script })), await edit('.husky/pre-commit', script), ...['.husky/pre-push', 'scripts/check.sh'].map((file) => ({ file, mine: script, base: null, head: null }))]
  const session = { id: 's1', name: 'Шапка' }
  // The second time they are in the branch already.
  for (const more of [[], [await edit('src/b.tsx', text({ 3: 'правка\n' }))]]) {
    const delivery = await start([...files, ...more], { session })
    assert.deepEqual([delivery.problem, step(delivery, 'lint').status], ['', 'ok'])
    assert.match(delivery.steps[0].note, /^Правки меняют команды или настройки проекта: \.husky\/pre-commit, /)
    delivery.type({ title: 'Название' })
    session.sent = await delivery.send()
  }
  assert.equal(fs.existsSync(mark), false)
  for (const { file, mine: wanted } of files) assert.equal(of(session.sent.branch, `app/${file}`), wanted)
})

test('отложенное и другие рабочие папки git остаются у человека', async () => {
  const { dir, mine, repo, edit, start, server } = team()
  mine.put('app/src/новый.tsx', 'незаконченное')
  mine.git('add', '-A')
  mine.git('stash', 'push', '-q', '-m', 'одно')
  mine.put('app/src/b.tsx', text({ 9: 'незаконченное\n' }))
  mine.git('stash', 'push', '-q', '-m', 'другое')
  const stash = mine.git('stash', 'list')
  // Meant to test only what is staged. When the title changes there is nothing to put away, and it takes out what was there before.
  const pop = 'git stash push -q --keep-index; git stash pop -q'
  fs.writeFileSync(path.join(mine.root, '.git/hooks/pre-commit'), `#!/bin/sh\n${pop}; git checkout -q -- .; ${pop}\n`, { mode: 0o755 })
  const delivery = await start([await edit('src/b.tsx', text({ 3: 'правка\n' }))])
  delivery.type({ title: 'другое название' })
  const sent = await delivery.send()
  assert.equal(mine.git('stash', 'list'), stash)
  assert.equal(step(delivery, 'hooks').note, 'Хуки добавили и другие файлы, они не уйдут: app/src/новый.tsx')
  assert.equal(execFileSync('git', ['diff', '--name-only', 'develop', sent.branch], { cwd: server }).toString(), 'app/src/b.tsx\n')

  // One is on a disk that is not connected, the other was left by a Tasweer that did not close as usual.
  const [disk, copy] = ['disk/site', 'tasweer-send-1-x/mine'].map((name) => path.join(dir, name))
  for (const at of [disk, copy]) mine.git('worktree', 'add', '-q', '--detach', at)
  for (const at of [disk, copy]) fs.renameSync(path.dirname(at), `${path.dirname(at)}-gone`)
  await sweepCopies(repo)
  const listed = mine.git('worktree', 'list')
  assert.deepEqual([listed.includes(disk), listed.includes(copy)], [true, false])
})

test('что сервер принял, то отправлено, а пока его нет, запрос остаётся тем же', async () => {
  const { dir, server, mine, edit, start } = team()
  const branches = () => execFileSync('git', ['branch', '--format=%(refname:short)'], { cwd: server }).toString().trim().split('\n')
  const session = { id: 's1', name: 'Шапка' }
  // Nothing that goes wrong here afterwards changes that.
  mine.put('.git/refs/tasweer/sent/s1/tip.lock', '')
  const first = await start([await edit('src/b.tsx', text({ 3: 'правка\n' }))], { session })
  const { rmSync } = fs
  fs.rmSync = () => {
    throw new Error('ENOTEMPTY')
  }
  try {
    session.sent = await first.send()
  } finally {
    fs.rmSync = rmSync
  }
  assert.deepEqual([first.problem, first.status, session.sent?.branch], ['', 'sent', 'tasweer/shapka'])
  // Without a connection it is not known that the branch is there, and it is not taken for gone.
  fs.renameSync(server, `${server}-away`)
  const second = await start([await edit('src/b.tsx', text({ 3: 'правка лучше\n' }))], { session })
  assert.deepEqual([second.status, second.plain().again, second.words.branch], ['ready', true, 'tasweer/shapka'])
  const other = await start([await edit('src/карточка.tsx', text({ 3: 'правка\n' }))], { session: { id: 's2', name: 'Подвал' } })
  assert.equal(await other.send(), null)
  assert.match(other.problem, /^Сервер не отвечает или не пускает\./)
  fs.renameSync(`${server}-away`, server)
  // The person stops waiting for a server that has the branch already and thinks on.
  fs.writeFileSync(path.join(server, 'hooks/post-receive'), `#!/bin/sh\ntouch '${dir}/got'\nsleep 5\n`, { mode: 0o755 })
  const going = other.send()
  while (!fs.existsSync(path.join(dir, 'got'))) await new Promise((done) => setTimeout(done, 20))
  other.stop()
  assert.equal((await going)?.branch, 'tasweer/podval')
  assert.deepEqual(branches(), ['develop', 'tasweer/podval', 'tasweer/shapka'])
  second.stop()
})

test('ничто не ждёт без конца и ничего не остаётся после остановки', { timeout: 20_000 }, async () => {
  const { dir, mine, edit, prepare, start } = team()
  const files = [await edit('src/b.tsx', text({ 3: 'правка\n' }))]
  // The first one leaves something running behind it, the second one a lock, as a git that was killed.
  const failed = await start(files, { checks: ['sleep 600 & echo готово', 'touch "$(git rev-parse --git-path index.lock)"; exit 1'] })
  assert.deepEqual(failed.steps.filter((s) => s.command).map((s) => s.status), ['ok', 'failed'])
  assert.deepEqual([failed.status, failed.problem.split('\n')[0]], ['failed', 'Git остановился с ошибкой. Попробуйте ещё раз.'])
  failed.turn(failed.steps.at(-1).id, true)
  assert.equal(failed.status, 'failed')
  // A command that is told to end may write something more before it does.
  const check = `trap 'sleep 0.3; mkdir -p "$PWD/dist"; touch "${dir}/ended"; exit' TERM; echo go; while :; do sleep 0.05; done`
  const stopped = prepare(files, { checks: [check], heard: (id, line) => line === 'go' && stopped.stop() })
  await stopped.start()
  assert.deepEqual([fs.existsSync(path.join(dir, 'ended')), fs.existsSync(path.dirname(stopped.dir)), mine.git('worktree', 'list').split('\n').length], [true, false, 1])
})

test('в ветке задачи правки ложатся в неё же, вместе с её коммитами', async () => {
  const { dir, server, colleague, mine, repo, edit, start, of, options } = team()
  // It follows the branch that it was made from.
  mine.git('checkout', '-qb', 'feat/cards', 'origin/develop')
  mine.put('app/src/карточка.tsx', text({ 5: 'коммит\n' }))
  mine.git('commit', '-qam', 'feat(app): cards')
  const file = await edit('src/b.tsx', text({ 3: 'правка\n' }))
  // Written into the files already, but not in a commit.
  mine.put('app/src/b.tsx', text({ 3: 'правка\n' }))
  const delivery = await start([file])
  assert.deepEqual([delivery.words.branch, delivery.target, delivery.plain().task, delivery.extra], ['feat/cards', 'develop', true, 1])
  await delivery.send()
  assert.equal(of('feat/cards', 'app/src/карточка.tsx'), text({ 5: 'коммит\n' }))
  assert.equal(of('feat/cards', 'app/src/b.tsx'), text({ 3: 'правка\n' }))
  assert.equal(options()[1], 'merge_request.target=develop')
  assert.deepEqual(await repo.update([], 'origin/feat/cards'), { clash: [], dependencies: false })
  assert.equal(mine.git('status', '--porcelain'), '')
  // The next time both sides have something new, and the request may have got other words.
  colleague.git('fetch', '-q')
  colleague.git('checkout', '-q', 'feat/cards')
  colleague.git('commit', '-q', '--allow-empty', '-m', 'colleague')
  colleague.git('push', '-q', 'origin', 'HEAD')
  mine.git('commit', '-q', '--allow-empty', '-m', 'mine')
  mine.git('config', 'merge.ff', 'only')
  fs.rmSync(path.join(dir, 'options'))
  const second = await start([await edit('src/b.tsx', text({ 3: 'правка\n', 9: 'ещё\n' }))])
  assert.deepEqual([Boolean(await second.send()), second.problem, second.extra], [true, '', 1])
  assert.deepEqual(options(), ['merge_request.create'])
  assert.deepEqual(execFileSync('git', ['log', '--no-merges', '--format=%s', 'develop..feat/cards'], { cwd: server }).toString().trim().split('\n').sort(), ['colleague', 'feat(app): cards', 'fix(app): update b', 'fix(app): update b', 'mine'])
})

test('Claude пишет слова и смотрит код, а набранное человеком не трогает', async () => {
  const { dir, edit, start } = team({ 'REVIEW.md': 'Деньги целым числом', 'app/package.json': PACKAGE({ lint: 'echo чисто' }) })
  const bin = path.join(dir, 'claude')
  fs.writeFileSync(
    bin,
    `#!/usr/bin/env node
const text = require('fs').readFileSync(0, 'utf8')
const args = process.argv.slice(2)
require('fs').appendFileSync('${dir}/told', JSON.stringify({ args, text, cwd: process.cwd() }) + '\\n')
const about = text.includes('REVIEW.md') && !text.includes('Имя ветки')
const data = about ? { findings: [{ file: 'app/src/b.tsx', line: 4, serious: text.includes('плохо'), text: 'Число дробное.' }] } : { branch: 'fix/amount', title: 'fix(app): whole amounts', description: 'Суммы целые.\\n\\n{{checks}}' }
console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: '', structured_output: data }))
`,
    { mode: 0o755 }
  )
  process.env.TASWEER_CLAUDE = bin
  try {
    const delivery = await start([await edit('src/b.tsx', text({ 3: 'правка\n' }))], { requests: ['Карточка: сделай сумму целой'] })
    assert.deepEqual([delivery.words.branch, delivery.words.title], ['fix/amount', 'fix(app): whole amounts'])
    assert.equal(delivery.plain().body, 'Суммы целые.\n\n```\n$ npm run lint\nчисто\n```')
    assert.deepEqual([step(delivery, 'review').status, delivery.findings.length, delivery.passed], ['ok', 1, true])
    delivery.stop()
    const told = fs.readFileSync(path.join(dir, 'told'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.ok(told.every((t) => t.args.includes('Read,Glob,Grep') && t.args.includes('--json-schema')))
    assert.match(told.find((t) => t.text.includes('Имя ветки')).text, /Карточка: сделай сумму целой[\s\S]*\+правка/)
    const serious = await start([await edit('src/b.tsx', text({ 3: 'плохо\n' }))])
    assert.deepEqual([step(serious, 'review').status, serious.passed], ['failed', false])
    assert.match(serious.complaint().details, /^Замечания к правкам:\n- src\/b\.tsx:4: Число дробное\.$/)
    serious.stop()
  } finally {
    process.env.TASWEER_CLAUDE = '/nowhere/claude'
  }
})

test('пакеты связываются по одному, свои пакеты ведут в копию, а чужие записи остаются отдельно', async () => {
  const { mine, edit, start } = team({ 'packages/ui/package.json': '{ "name": "ui" }', 'packages/ui/index.js': '1', '.worktreeinclude': 'local.md\n.env.local\n', '.gitignore': 'node_modules\nlocal.md\n*.gen.ts\n' })
  const at = (file) => path.join(mine.root, file)
  mine.put('app/node_modules/react/index.js', 'react')
  mine.put('app/node_modules/@scope/one/index.js', 'one')
  mine.put('app/node_modules/.vite/cache', 'x')
  fs.symlinkSync('../../packages/ui', at('app/node_modules/ui'))
  mine.put('local.md', 'своё')
  mine.put('app/.env.local', 'TOKEN=1')
  mine.put('app/src/routes.gen.ts', 'export {}')
  const delivery = await start([await edit('src/b.tsx', text({ 3: 'правка\n' }))])
  const real = (file) => fs.realpathSync(path.join(delivery.dir, file))
  assert.equal(real('app/node_modules/react'), at('app/node_modules/react'))
  assert.equal(real('app/node_modules/@scope/one'), at('app/node_modules/@scope/one'))
  assert.equal(real('app/node_modules/ui'), path.join(delivery.dir, 'packages/ui'))
  assert.equal(fs.existsSync(path.join(delivery.dir, 'app/node_modules/.vite')), false)
  assert.deepEqual(['local.md', 'app/.env.local', 'app/src/routes.gen.ts'].map((f) => fs.readFileSync(path.join(delivery.dir, f), 'utf8')), ['своё', 'TOKEN=1', 'export {}'])
  assert.deepEqual(delivery.files, ['app/src/b.tsx'])
  delivery.stop()
  assert.equal(fs.readFileSync(at('app/node_modules/react/index.js'), 'utf8'), 'react')
  assert.equal(fs.readFileSync(at('packages/ui/index.js'), 'utf8'), '1')
})

test('проверки проекта находятся сами', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-checks-'))
  const put = (file, body) => (fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }), fs.writeFileSync(path.join(dir, file), body))
  const found = (folder, listed) => checksOf(dir, folder, listed).map((c) => `${c.folder}: ${c.command}`)
  put('app/package.json', PACKAGE({ lint: 'eslint .', 'test:unit': 'vitest run', 'test:e2e': 'playwright test', typecheck: 'tsc' }))
  put('app/pnpm-lock.yaml', '')
  assert.deepEqual(found('app'), ['app: pnpm run typecheck', 'app: pnpm run lint', 'app: pnpm run test:unit'])
  // One command that does it all, but not the tests.
  put('scripts/check.sh', 'cd app && npx tsc -b && npm run lint')
  assert.deepEqual(found('app'), ['app: pnpm run test:unit', '.: bash scripts/check.sh'])
  assert.deepEqual(found('app', ['make check', { name: 'Тесты', command: 'make test', folder: '.' }]), ['app: make check', '.: make test'])
  put('other/package.json', PACKAGE({ test: 'echo "Error: no test specified" && exit 1' }))
  assert.deepEqual(found('other'), ['.: bash scripts/check.sh'])
  const files = ['app/package.json', 'pnpm-lock.yaml', '.githooks/pre-push', 'scripts/check.sh', 'app/tools/all.js', 'app/src/package.tsx', 'src/tools/all.json']
  assert.deepEqual(files.filter((f) => !isCommand(f, ['make check', { command: 'node ./tools/all.js' }])), files.slice(5))
})

test('ссылка на GitHub открывается и с длинным описанием', () => {
  const delivery = new Delivery({ files: [] })
  Object.assign(delivery, { place: pageOf('git@github.com:a/b.git'), target: 'main' })
  delivery.type({ body: 'Описание правок. '.repeat(300) })
  const link = delivery.compared('fix/x', 'Название')
  assert.ok(link.length > 7000 && link.length <= 8000, String(link.length))
  assert.match(new URL(link).searchParams.get('body'), /^Описание правок\. [^]*…$/)
})

test('страница репозитория по адресу git', () => {
  assert.deepEqual(pageOf('git@gitlab.com:group/sub/site.git'), { page: 'https://gitlab.com/group/sub/site', kind: 'gitlab' })
  assert.deepEqual(pageOf('https://token@github.com/a/b.git'), { page: 'https://github.com/a/b', kind: 'github' })
  assert.deepEqual(pageOf('ssh://git@git.example.org:2222/a/b'), { page: 'https://git.example.org/a/b', kind: null })
  assert.equal(pageOf('/srv/git/site.git'), null)
})
