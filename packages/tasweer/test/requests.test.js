// An open request falls behind the branch that it is for, or gets commits of others, and the same edits are sent once more.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { team, text } from './team.js'

/** A set that is sent time and again, while others go on in its request and in the branch that it is for. */
function review(files) {
  const all = team(files)
  const session = { id: 's1', name: 'Шапка' }
  const inside = (...args) => execFileSync('git', args, { cwd: all.server, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  return {
    ...all,
    session,
    async send(files, host) {
      const delivery = await all.start(files, { session, ...host })
      if (delivery.status === 'ready') session.sent = await delivery.send()
      return delivery
    },
    async others(branch, changes) {
      all.colleague.git('fetch', '-q')
      all.colleague.git('checkout', '-q', '-B', branch, `origin/${branch}`)
      all.push(changes)
      await all.repo.fetch()
    },
    /** What the request has in these files. */
    there: (...names) => names.map((name) => all.of('tasweer/shapka', `app/src/${name}`)),
    merges: () => all.repo.goTogether('refs/remotes/origin/tasweer/shapka', 'refs/remotes/origin/develop'),
    subjects: () => inside('log', '--first-parent', '--format=%s', 'develop..tasweer/shapka').split('\n'),
  }
}

test('в запрос, который разошёлся с веткой, попадает её свежий код и выбор человека', async () => {
  const { repo, edit, send, others, there, merges, subjects, session } = review()
  const mine = { 3: 'правка\n' }
  await send([await edit('src/b.tsx', text(mine)), await edit('src/карточка.tsx', text(mine))])
  await others('tasweer/shapka', { 'app/src/b.tsx': text({ ...mine, 15: 'по просьбе\n' }) })
  await others('develop', { 'app/src/b.tsx': text({ 3: 'их\n', 18: 'их далеко\n' }) })
  // Until the person has seen the new code, more edits may go to the colleagues, and what argues with it is left alone.
  const early = await send([await edit('src/b.tsx', text(mine)), await edit('src/карточка.tsx', text({ ...mine, 9: 'ещё\n' }))])
  assert.deepEqual([early.problem, early.renewed, await merges()], ['', false, false])
  await repo.update()
  const edits = async (more) => [await edit('src/b.tsx', text({ ...mine, ...more, 18: 'их далеко\n' })), await edit('src/карточка.tsx', text({ ...mine, 9: 'ещё\n' }))]
  const second = await send(await edits())
  assert.deepEqual([second.problem, second.status, second.plain().named, await merges()], ['', 'sent', false, true])
  assert.deepEqual(there('b.tsx', 'карточка.tsx'), [text({ ...mine, 15: 'по просьбе\n', 18: 'их далеко\n' }), text({ ...mine, 9: 'ещё\n' })])
  assert.deepEqual(subjects().slice(0, 2), ["Merge branch 'develop' into tasweer/shapka", 'fix(app): update карточка'])
  assert.equal((await send(await edits())).status, 'same')
  // From here on the edits stand on the new code.
  assert.equal((await send(await edits({ 9: 'новое\n' }))).renewed, false)
  assert.deepEqual(there('b.tsx'), [text({ ...mine, 9: 'новое\n', 15: 'по просьбе\n', 18: 'их далеко\n' })])
  await others('develop', { 'app/src/b.tsx': there('b.tsx')[0], 'app/src/карточка.tsx': there('карточка.tsx')[0] })
  assert.equal(await repo.holds('refs/remotes/origin/develop', session.sent), true)
})

test('от чего отказались ради чужого, того в запросе больше нет', async () => {
  const { repo, edit, send, others, there, merges } = review()
  await send([await edit('src/b.tsx', text({ 3: 'правка\n', 9: 'ещё\n' })), await edit('src/карточка.tsx', text({ 3: 'правка\n' }))])
  await others('develop', { 'app/src/b.tsx': text({ 3: 'их\n' }), 'app/src/карточка.tsx': text({ 3: 'их\n' }) })
  await repo.update()
  await send([await edit('src/b.tsx', text({ 3: 'их\n', 9: 'ещё\n' }))])
  assert.deepEqual([there('b.tsx', 'карточка.tsx'), await merges()], [[text({ 9: 'ещё\n' }), text()], true])
  // Nothing is left of the edits at all.
  const last = await send([])
  assert.deepEqual([last.problem, last.status, there('b.tsx'), last.steps.some((s) => s.id === 'review')], ['', 'sent', [text()], false])
})

test('файл назвали иначе, и отправленное находит его', async () => {
  const { repo, edit, send, others, there, merges } = review()
  await send([await edit('src/b.tsx', text({ 3: 'правка\n' })), await edit('src/карточка.tsx', text({ 3: 'правка\n' }))])
  await others('tasweer/shapka', { 'app/src/b.tsx': text({ 3: 'правка\n', 15: 'по просьбе\n' }) })
  await others('develop', { 'app/src/b.tsx': null, 'app/src/ui/b.tsx': text({ 3: 'их\n' }), 'app/src/карточка.tsx': null, 'app/src/ui/карточка.tsx': text() })
  await repo.update()
  const second = await send([await edit('src/ui/b.tsx', text({ 3: 'правка\n' })), await edit('src/ui/карточка.tsx', text({ 3: 'правка\n', 9: 'ещё\n' }))])
  assert.deepEqual([second.problem, second.renewed, await merges()], ['', true, true])
  assert.deepEqual(there('ui/b.tsx', 'ui/карточка.tsx'), [text({ 3: 'правка\n', 15: 'по просьбе\n' }), text({ 3: 'правка\n', 9: 'ещё\n' })])
  for (const file of ['b.tsx', 'карточка.tsx']) assert.throws(() => there(file))
})

test('вместе с правками в запрос возвращаются и свои коммиты, как их соединили с чужими', async () => {
  const { mine, repo, edit, send, others, there, merges } = review()
  mine.put('app/src/карточка.tsx', text({ 3: 'мой коммит\n' }))
  mine.git('commit', '-qam', 'mine')
  await send([await edit('src/b.tsx', text({ 3: 'правка\n' }))])
  await others('develop', { 'app/src/карточка.tsx': text({ 3: 'их\n' }), 'app/src/b.tsx': text({ 3: 'их\n' }) })
  // Without the update nobody knows what the commit is going to be.
  assert.match((await send([await edit('src/b.tsx', text({ 3: 'правка лучше\n' }))])).problem, /^$/)
  assert.equal(await merges(), false)
  mine.git('merge', '-q', '-X', 'ours', '-m', 'together', 'origin/develop')
  assert.equal(mine.get('app/src/карточка.tsx'), text({ 3: 'мой коммит\n' }))
  const second = await send([await edit('src/b.tsx', text({ 3: 'правка\n' }))])
  assert.deepEqual([second.problem, second.extra, there('b.tsx', 'карточка.tsx'), await merges()], ['', 0, [text({ 3: 'правка\n' }), text({ 3: 'мой коммит\n' })], true])
  // A later commit goes along when the edits stand on it, and that is told.
  mine.put('app/src/b.tsx', text({ 3: 'их\n', 9: 'мой коммит\n' }))
  mine.git('commit', '-qam', 'mine again')
  const third = await send([await edit('src/b.tsx', text({ 3: 'правка\n', 9: 'мой коммит с правкой\n' }))])
  assert.deepEqual([third.problem, third.extra, there('b.tsx')], ['', 1, [text({ 3: 'правка\n', 9: 'мой коммит с правкой\n' })]])
  assert.equal(await repo.isIn('HEAD', 'refs/remotes/origin/tasweer/shapka'), true)
})

test('картинка в разошедшемся запросе остаётся той, которую выбрали', async () => {
  const [old, own, theirs] = ['old', 'own', 'theirs'].map((words) => Buffer.from(`\x89PNG\0${words}`))
  const { server, repo, send, others, merges } = review({ 'app/public/a.png': old, 'app/public/b.png': old })
  const picture = async (file) => {
    const head = await repo.bytes('HEAD', file)
    return { file, mine: own, base: head, head }
  }
  await send([await picture('public/a.png'), await picture('public/b.png')])
  await others('develop', { 'app/public/a.png': theirs, 'app/public/b.png': theirs })
  await repo.update()
  assert.equal((await send([await picture('public/a.png')])).problem, '')
  const there = (file) => execFileSync('git', ['show', `tasweer/shapka:app/public/${file}`], { cwd: server })
  assert.deepEqual([there('a.png').equals(own), there('b.png').equals(theirs), await merges()], [true, true, true])
})

test('коллега поправил сам запрос: его ветка подскажет, что с этим делать, а чужое соединение не мешает', async () => {
  const { colleague, repo, edit, send, others, there, merges } = review()
  await send([await edit('src/b.tsx', text({ 3: 'правка\n' }))])
  await others('tasweer/shapka', { 'app/src/b.tsx': text({ 3: 'их слово\n' }) })
  const second = await send([await edit('src/b.tsx', text({ 3: 'правка лучше\n' }))])
  assert.deepEqual([second.status, second.clash, second.plain().elsewhere], ['failed', ['src/b.tsx'], 'tasweer/shapka'])
  assert.deepEqual(there('b.tsx'), [text({ 3: 'их слово\n' })])
  // They have merged the branch into it themselves and thrown the edit out. Whoever sends it again wants it there.
  await others('develop', { 'app/src/b.tsx': text({ 3: 'их\n' }) })
  colleague.git('checkout', '-q', 'tasweer/shapka')
  colleague.git('merge', '-q', '-X', 'theirs', '-m', 'together', 'origin/develop')
  colleague.git('push', '-q', 'origin', 'HEAD')
  await repo.fetch()
  await repo.update()
  assert.equal((await send([await edit('src/b.tsx', text({ 3: 'правка\n' }))])).problem, '')
  assert.deepEqual([there('b.tsx'), await merges()], [[text({ 3: 'правка\n' })], true])
})

test('в ветке задачи спор решают в ней же', async () => {
  const { mine, repo, edit, send, others } = review()
  mine.git('checkout', '-qb', 'feat/cards', 'origin/develop')
  await send([await edit('src/b.tsx', text({ 3: 'правка\n' }))])
  await repo.update([], 'origin/feat/cards')
  await others('feat/cards', { 'app/src/b.tsx': text({ 3: 'их слово\n' }) })
  const second = await send([await edit('src/b.tsx', text({ 3: 'правка лучше\n' }))])
  assert.deepEqual([second.status, second.clash, second.plain().elsewhere], ['failed', ['src/b.tsx'], null])
  assert.match(second.problem, /Обновите ветку/)
})

test('ветка задачи берёт новое из своей основной, и уходит без единой новой правки', async () => {
  const { mine, server, repo, edit, send, others, session } = review()
  const merges = () => repo.goTogether('refs/remotes/origin/feat/cards', 'refs/remotes/origin/develop')
  mine.git('checkout', '-qb', 'feat/cards', 'origin/develop')
  await send([await edit('src/b.tsx', text({ 3: 'правка\n' }))])
  await repo.update([], 'origin/feat/cards')
  await others('develop', { 'app/src/b.tsx': text({ 3: 'их\n' }), 'app/src/карточка.tsx': text({ 9: 'их\n' }) })
  assert.deepEqual([(await send([])).problem, await merges()], ['Отправлять пока нечего.', false])
  await repo.carryOut(await repo.plan(await repo.ground([], 'origin/develop'), { pick: () => 'mine' }))
  const again = await send([])
  assert.deepEqual([again.problem, again.plain().named, again.extra, again.steps.map((s) => s.id), await merges()], ['', false, 0, ['copy'], true])
  const there = (file) => execFileSync('git', ['show', `feat/cards:app/src/${file}`], { cwd: server }).toString()
  assert.deepEqual([there('b.tsx'), there('карточка.tsx')], [text({ 3: 'правка\n' }), text({ 9: 'их\n' })])
  assert.deepEqual([session.sent.target, session.sent.tip], ['develop', mine.git('rev-parse', 'HEAD')])
  // Taken as one commit, with what others have done since then.
  const holds = () => repo.holds('refs/remotes/origin/develop', session.sent)
  await others('develop', { 'app/src/b.tsx': text({ 3: 'их\n', 15: 'ещё\n' }) })
  assert.equal(await holds(), false)
  await others('develop', { 'app/src/b.tsx': text({ 3: 'правка\n', 15: 'ещё\n' }) })
  assert.equal(await holds(), true)
})
