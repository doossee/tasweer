import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { checksOf, isCommand, makerOf } from '../src/checks.js'
import { sweepCopies } from '../src/delivery.js'
import { PACKAGE, step, team, text } from './team.js'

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
  const { mine, push, edit, prepare, start, server } = team()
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
  let shown
  const delivery = prepare([file], { changed: () => (shown = delivery.plain()) })
  await delivery.start()
  const press = async (title, anyway) => {
    delivery.type({ title })
    const sent = await delivery.send(anyway)
    return [Boolean(sent), shown.refused, shown.problem.split('\n').slice(0, 2).join(' ')]
  }
  const refused = 'Проверка проекта при коммите (commit-msg) не пропустила это название. Поправьте его или отправьте без проверки. нужен номер задачи'
  assert.deepEqual(await press('плохо'), [false, true, refused])
  assert.deepEqual(await press('тоже плохо'), [false, true, refused])
  const guarded = 'Проверка проекта перед отправкой (pre-push) не пропустила ветку. Можно отправить без проверки. ветка HEAD не подходит'
  assert.deepEqual(await press('тоже плохо', true), [false, true, guarded])
  // Only the button that says so goes without the hook, and after more checks it does not say so.
  assert.deepEqual(await press('тоже плохо'), [false, true, guarded])
  await delivery.work()
  assert.equal(shown.refused, false)
  assert.deepEqual(await press('тоже плохо', true), [false, true, guarded])
  assert.deepEqual(await press('тоже плохо', true), [true, true, ''])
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
  const script = `#!/bin/sh\ntouch '${mark}'\n`
  for (const name of ['pre-commit', 'pre-push']) mine.put(`app/.husky/_/${name}`, `#!/bin/sh\n[ ! -f "$(dirname "$0")/../${name}" ] || sh "$(dirname "$0")/../${name}"\n`)
  execFileSync('chmod', ['-R', '+x', path.join(mine.root, 'app/.husky/_')])
  mine.git('config', 'core.hooksPath', 'app/.husky/_')
  const files = [await edit('package.json', PACKAGE({ lint: script })), await edit('.husky/pre-commit', script), ...['.husky/pre-push', 'hooks/pre-push', 'scripts/check.sh'].map((file) => ({ file, mine: script, base: null, head: null }))]
  const session = { id: 's1', name: 'Шапка' }
  // The second time they are in the branch already, and in the folder too.
  for (const [title, ...more] of [['Название'], ['', await edit('src/b.tsx', text({ 3: 'правка\n' }))]]) {
    const delivery = await start([...files, ...more], { session })
    assert.deepEqual([delivery.problem, step(delivery, 'lint').status], ['', 'ok'])
    assert.match(delivery.steps[0].note, /^Правки меняют команды или настройки проекта: \.husky\/pre-commit, /)
    delivery.type({ title })
    session.sent = await delivery.send()
    mine.put('app/hooks/pre-push', script)
    fs.chmodSync(path.join(mine.root, 'app/hooks/pre-push'), 0o755)
    mine.git('config', 'core.hooksPath', 'app/hooks')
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
  mine.put('app/src/b.tsx', text({ 12: 'незаконченное\n' }))
  mine.git('stash', 'push', '-q', '-m', 'третье')
  // Meant to test only what is staged. When the title changes there is nothing to put away, and it takes out what was there before.
  const pop = 'git stash push -q --keep-index; git stash pop -q'
  fs.writeFileSync(path.join(mine.root, '.git/hooks/pre-commit'), `#!/bin/sh\n${pop}; git checkout -q -- .; ${pop}\n`, { mode: 0o755 })
  // While the checks run, the person goes on and takes out what they need.
  const delivery = await start([await edit('src/b.tsx', text({ 3: 'правка\n' }))], { checks: [`git -C '${mine.root}' stash drop -q`] })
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
  // An app of Flutter has no scripts, and those of the repository around it are about something else.
  put('package.json', PACKAGE({ typecheck: 'tsc', lint: 'eslint functions' }))
  put('shop/pubspec.yaml', 'name: shop\n')
  put('shop/test/helpers/pump.dart', '')
  assert.deepEqual(found('shop'), ['.: bash scripts/check.sh'])
  fs.rmSync(path.join(dir, 'scripts/check.sh'))
  assert.deepEqual(found('shop'), ['shop: flutter analyze'])
  put('shop/test/pages/home_test.dart', '')
  assert.deepEqual(found('shop'), ['shop: flutter analyze', 'shop: flutter test'])
  put('scripts/check.sh', '(cd shop && flutter analyze)')
  assert.deepEqual(found('shop'), ['shop: flutter test', '.: bash scripts/check.sh'])
  const files = ['app/package.json', 'pnpm-lock.yaml', '.githooks/pre-push', 'scripts/check.sh', 'app/tools/all.js', 'shop/pubspec.yaml', 'analysis_options.yaml', 'app/src/package.tsx', 'src/tools/all.json', 'shop/lib/pubspec.dart']
  assert.deepEqual(files.filter((f) => !isCommand(f, ['make check', { command: 'node ./tools/all.js' }])), files.slice(7))
})

test('приложение на Flutter проверяют его же инструменты, а код, который они сделали, приносят с собой', async () => {
  const { dir, mine, edit, start } = team({ 'app/pubspec.yaml': 'name: shop\n', 'app/lib/main.dart': text(), 'app/test/main_test.dart': '', 'packages/ui/lib/ui.dart': '1', '.gitignore': '*.g.dart\n.dart_tool\n.tasweer\nbuild\n' })
  const sdk = path.join(dir, 'sdk/bin')
  fs.mkdirSync(sdk, { recursive: true })
  // It is not known to the whole computer.
  fs.writeFileSync(path.join(sdk, 'flutter'), `#!/bin/sh
echo "$1: $(cat lib/order.g.dart ../packages/ui/lib/color.g.dart | tr '\\n' ' ')$(ls -d .dart_tool .tasweer build 2>/dev/null)"
grep -n плохо lib/main.dart && exit 1
exit 0
`, { mode: 0o755 })
  mine.put('app/lib/order.g.dart', 'order\n')
  mine.put('packages/ui/lib/color.g.dart', 'color\n')
  for (const file of ['.dart_tool/x/lib/a.g.dart', '.tasweer/flutter/lib/a.g.dart', 'build/x/lib/a.dart']) mine.put(`app/${file}`, '')
  const good = await start([await edit('lib/main.dart', text({ 3: 'правка\n' }))], { platform: 'flutter', tools: [sdk] })
  assert.deepEqual([good.problem, good.passed, ...['lint', 'tests'].map((id) => [step(good, id).command, good.logs.get(step(good, id).id)])], ['', true, ['flutter analyze', 'analyze: order color'], ['flutter test', 'test: order color']])
  assert.deepEqual(good.files, ['app/lib/main.dart'])
  good.stop()
  const bad = await start([await edit('lib/main.dart', text({ 3: 'плохо\n' }))], { platform: 'flutter', tools: [sdk] })
  assert.deepEqual([step(bad, 'lint').status, bad.passed], ['failed', false])
  bad.stop()
})

test('типы проверяет программа, которая понимает файлы проекта, а без неё никто', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-types-'))
  const put = (file, body = '') => (fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }), fs.writeFileSync(path.join(dir, file), body))
  const found = (folder) => checksOf(dir, folder).map((c) => c.command)
  const make = (folder, packages, tools, files = {}) => {
    put(`${folder}/package.json`, JSON.stringify({ devDependencies: Object.fromEntries(packages.map((name) => [name, '*'])) }))
    put(`${folder}/tsconfig.json`, files['tsconfig.json'] ?? '{}')
    for (const [name, text] of Object.entries(files)) put(`${folder}/${name}`, text)
    for (const tool of ['tsc', ...tools]) put(`${folder}/node_modules/.bin/${tool}`)
  }
  const SPLIT = { 'tsconfig.json': '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }', 'tsconfig.app.json': '{}' }
  make('react', ['react'], [])
  make('split', ['react'], [], SPLIT)
  make('vue', ['vue'], ['vue-tsc'])
  make('vues', ['vue'], ['vue-tsc'], SPLIT)
  make('nuxt', ['nuxt', 'vue'], ['vue-tsc'])
  make('svelte', ['svelte'], ['svelte-check'], SPLIT)
  make('kit', ['svelte', '@sveltejs/kit'], ['svelte-check'])
  assert.deepEqual(['react', 'split', 'vue', 'vues', 'nuxt', 'svelte', 'kit'].flatMap(found), [
    'npx tsc --noEmit', 'npx tsc -b', 'npx vue-tsc --noEmit', 'npx vue-tsc -b', 'npx nuxt typecheck', 'npx svelte-check --tsconfig ./tsconfig.app.json', 'npx svelte-check --tsconfig ./tsconfig.json',
  ])
  // To `tsc` alone every import of such a file is an error.
  make('vue', ['vue'], [])
  make('kits', ['svelte', '@sveltejs/kit'], [])
  fs.rmSync(path.join(dir, 'vue/node_modules'), { recursive: true })
  put('vue/node_modules/.bin/tsc')
  assert.deepEqual([...found('vue'), ...found('kits')], [])
  put('kit/package.json', PACKAGE({ check: 'svelte-kit sync && svelte-check --tsconfig ./tsconfig.json' }))
  assert.deepEqual(found('kit'), ['npm run check'])
  // Astro may have files of Svelte too. What it checks with is a package of its own.
  make('astro', ['astro', 'svelte'], ['svelte-check'])
  assert.deepEqual(found('astro'), [])
  put('astro/node_modules/@astrojs/check/package.json', '{ "version": "0.9.6" }')
  assert.deepEqual(found('astro'), ['npx astro check'])
  put('astro/package.json', JSON.stringify({ scripts: { check: 'astro check && prettier --check .' }, dependencies: { astro: '*' } }))
  assert.deepEqual(found('astro'), ['npm run check'])

  assert.deepEqual(['react', 'vue', 'nuxt', 'kits', 'astro'].map((name) => makerOf(path.join(dir, name))), [null, null, 'npx nuxt prepare', 'npx svelte-kit sync', 'npx astro sync'])
  const next = (version) => {
    make('next', ['next'], [])
    put('next/node_modules/next/package.json', JSON.stringify({ version }))
    return makerOf(path.join(dir, 'next'))
  }
  assert.deepEqual(['15.4.9', '15.5.0', '16.0.1'].map(next), [null, 'npx next typegen', 'npx next typegen'])
})

test('у сайта на Angular проверяются и шаблоны, а его тесты идут, только если они сами заканчиваются', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-ng-'))
  const put = (file, body = '') => (fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }), fs.writeFileSync(path.join(dir, file), body))
  const found = (tests, script = 'ng test') => {
    const architect = { build: { builder: '@angular/build:application', options: { tsConfig: 'apps/shop/tsconfig.app.json' } }, serve: { builder: '@angular/build:dev-server' }, ...(tests && { test: tests }) }
    put('angular.json', JSON.stringify({ projects: { kit: { projectType: 'library' }, shop: { projectType: 'application', architect } } }))
    put('package.json', JSON.stringify({ scripts: { test: script }, dependencies: { '@angular/core': '*' } }))
    return checksOf(dir, '.').map((c) => c.command)
  }
  put('tsconfig.json', '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }')
  put('node_modules/.bin/tsc')
  assert.deepEqual(found(null), [], 'без компилятора Angular шаблоны проверить нечем')
  put('node_modules/.bin/ngc')
  const TYPES = 'npx ngc -p apps/shop/tsconfig.app.json --noEmit'
  assert.deepEqual(found(null), [TYPES])
  assert.deepEqual(found({ builder: '@angular/build:unit-test' }), [TYPES, 'npm run test'])
  assert.deepEqual(found({ builder: '@angular/build:karma' }), [TYPES], 'Karma открывает браузер и ждёт')
  assert.deepEqual(found({ builder: '@angular/build:unit-test', options: { runner: 'karma' } }), [TYPES])
  assert.deepEqual(found({ builder: '@angular/build:unit-test', options: { browsers: ['chromium'] } }), [TYPES])
  assert.deepEqual(found({ builder: '@angular/build:karma' }, 'jest'), [TYPES, 'npm run test'])
  put('angular.json', '{ projects')
  assert.deepEqual(checksOf(dir, '.').map((c) => c.command), ['npm run test'], 'настройки не прочитать')
})

test('перед проверками есть всё, что делает сам фреймворк, и в папке человека при этом ничего не меняется', async () => {
  const says = { scripts: { lint: 'node look.cjs' }, devDependencies: { '@sveltejs/kit': '^3' } }
  const { mine, edit, start } = team({ 'app/package.json': JSON.stringify(says), 'app/server/start.ts': '1', 'app/look.cjs': "for (const f of ['.svelte-kit/tsconfig.json', 'node_modules/$app/made', 'auto-imports.d.ts', 'server/gen/api.ts']) require('fs').readFileSync(f)", '.gitignore': 'node_modules\n.svelte-kit\n*.d.ts\ngen\ndist\n' })
  const at = (file) => path.join(mine.root, 'app', file)
  mine.put('app/node_modules/$app/made', 'в папке')
  mine.put('app/node_modules/kit/sync.js', `#!/usr/bin/env node\nconst fs = require('fs')\nfs.mkdirSync('.svelte-kit', { recursive: true })\nfs.writeFileSync('.svelte-kit/tsconfig.json', '{}')\nfs.writeFileSync('node_modules/$app/made', 'в копии')\n`)
  fs.chmodSync(at('node_modules/kit/sync.js'), 0o755)
  fs.mkdirSync(at('node_modules/.bin'), { recursive: true })
  fs.symlinkSync('../kit/sync.js', at('node_modules/.bin/svelte-kit'))
  mine.put('app/auto-imports.d.ts', 'export {}')
  mine.put('app/server/gen/api.ts', 'export {}')
  mine.put('app/dist/all.js', 'собрано')
  const delivery = await start([await edit('src/b.tsx', text({ 3: 'правка\n' }))], { src: '.' })
  assert.equal(step(delivery, 'lint').status, 'ok', delivery.logs.get(step(delivery, 'lint').id))
  const copied = (file) => fs.existsSync(path.join(delivery.dir, 'app', file)) && fs.readFileSync(path.join(delivery.dir, 'app', file), 'utf8')
  assert.deepEqual([copied('node_modules/$app/made'), copied('dist/all.js')], ['в копии', false])
  assert.equal(fs.readFileSync(at('node_modules/$app/made'), 'utf8'), 'в папке')
  assert.equal(fs.existsSync(at('.svelte-kit')), false)
  assert.deepEqual(delivery.files, ['app/src/b.tsx'])
  delivery.stop()
})
