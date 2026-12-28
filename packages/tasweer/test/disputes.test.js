import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { colleague, open } from './site.js'

Object.assign(process.env, { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' })

const png = (n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 0, 255, 254])

/** A project that a colleague works on too, with short ways to what the person does and sees. */
async function shared(t, files, options) {
  const site = await open('', { files: { '.gitignore': '.tasweer\nnode_modules\n', ...files }, shared: true, ...options })
  t.after(() => site.close())
  const { inside = '' } = options ?? {}
  const model = await site.call('model')
  const raw = (file) => fs.readFileSync(path.join(site.root, file))
  return {
    ...site,
    maria: colleague(site),
    by: (tag, file, n = 0) => Object.values(model.elements).filter((e) => e.tag === tag && (!file || e.file === file))[n].id,
    edit: (edit) => site.call('edit', { edit }),
    raw,
    read: (file) => raw(file).toString(),
    put: (file, body) => fs.writeFileSync(path.join(site.root, file), body),
    /** What the page gets for a file. */
    page: async (file) => (await (await fetch(`${site.url}/${file}`)).text()).split('\n//# source')[0],
    picture: async (address) => Buffer.from(await (await fetch(`${site.url}${address}`)).arrayBuffer()),
    /** Edits as files. */
    async diff() {
      const { files } = await site.call('diff')
      return Object.fromEntries(files.map((f) => [f.file, f.picture ?? f.patch.split('\n').filter((l) => /^[-+]/.test(l)).join('\n')]))
    },
    /** Asks for the new version of the branch. */
    async update() {
      await site.call('git-look', {})
      return site.call('git-update', {})
    },
    choose: (choices) => site.call('choose', { choices }),
    decide: () => site.call('decide', {}),
    /** Everything that an update could spoil. */
    state: () => [site.git('rev-parse', 'HEAD'), site.git('status', '--porcelain'), site.git('stash', 'list')],
    inside,
  }
}
const sideOf = (model, side) => Object.fromEntries(model.choice.disputes.map((d) => [d.key, side]))

const HERO = `export function Page() {
  return (
    <main>
      <h1>Чай</h1>
      <img src="/tea.png" alt="" />
      <img src="/tea.png" alt="Ещё" />
    </main>
  )
}
`

test('две картинки под одним именем: остаётся та, которую выбрал человек', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': HERO, 'public/tea.png': png(1) })
  const keep = async (bytes) => (await site.call('picture-keep', { data: bytes.toString('base64') })).kept
  await site.edit({ type: 'picture', src: '/tea.png', ids: [site.by('img')], name: 'чашка.png', kept: await keep(png(2)), width: 8, height: 8 })
  assert.deepEqual([await site.picture('/chashka.png'), site.raw('public/tea.png')], [png(2), png(1)])
  // The same picture in the same place, but another file.
  site.maria.push({ 'public/chashka.png': png(3), 'src/Page.tsx': [['src="/tea.png" alt=""', 'src="/chashka.png" alt=""']] })

  const before = site.state()
  let model = await site.update()
  const [dispute, ...rest] = model.choice.disputes
  assert.deepEqual([rest, dispute.kind, dispute.picture, dispute.side, dispute.file, dispute.who.name], [[], 'file', true, 'mine', 'public/chashka.png', 'Мария Петрова'])
  const version = (side) => site.picture(`/__tasweer/version/${dispute.key}/${side}`)
  assert.deepEqual([await version('mine'), await version('theirs')], [png(2), png(3)])
  // The page shows the chosen one at once, and nothing has changed yet.
  await site.choose({ [dispute.key]: 'theirs' })
  assert.deepEqual([await site.picture('/chashka.png'), site.state()], [png(3), before])
  await site.choose({ [dispute.key]: 'mine' })
  assert.deepEqual(await site.picture('/chashka.png'), png(2))

  model = await site.decide()
  assert.deepEqual([model.choice, model.git.behind, model.edits.map((e) => [e.type, e.stale, e.quiet, e.picture])], [null, 0, [['asset', false, undefined, { file: 'public/chashka.png' }]]])
  assert.deepEqual([site.raw('public/chashka.png'), await site.picture('/chashka.png')], [png(3), png(2)])
  // Written down, it takes the place of the other one, and that one comes back.
  await site.call('apply', {})
  assert.deepEqual(site.raw('public/chashka.png'), png(2))
  model = await site.call('undo', {})
  assert.deepEqual([site.raw('public/chashka.png'), model.edits.length], [png(3), 1])
  // It goes to a review as another picture in the place of the known one.
  await site.call('send-start', {})
  model = await site.until((m) => m.delivery && ['ready', 'failed'].includes(m.delivery.status))
  assert.equal(model.delivery.status, 'ready', model.delivery.problem)
  await site.call('send-go', { words: { branch: 'pics', title: 'Чашка' } })
  await site.until((m) => !m.delivery && m.sessions[0].status === 'sent')
  const inBranch = (branch, file) => execFileSync('git', ['cat-file', 'blob', `${branch}:${file}`], { cwd: site.root, stdio: 'pipe' })
  assert.deepEqual([inBranch('refs/remotes/origin/pics', 'public/chashka.png'), inBranch('refs/remotes/origin/main', 'public/chashka.png')], [png(2), png(3)])
})

test('картинка коллеги под тем же именем после чужого обновления: правка ждёт, и её можно решить', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': HERO, 'public/tea.png': png(1) })
  const keep = async (bytes) => (await site.call('picture-keep', { data: bytes.toString('base64') })).kept
  const replace = async (n) => site.edit({ type: 'picture', src: '/tea.png', ids: [site.by('img')], name: 'чашка.png', kept: await keep(png(n)), width: 8, height: 8 })
  await replace(2)
  // Another place of the page shows theirs.
  site.maria.push({ 'public/chashka.png': png(3), 'src/Page.tsx': [['src="/tea.png" alt="Ещё"', 'src="/chashka.png" alt="Ещё"']] })
  site.git('pull', '-q')
  let model = await site.until((m) => m.edits.some((e) => e.waits))
  assert.deepEqual(model.edits.map((e) => [e.type, e.stale, e.waits]), [['asset', true, true], ['picture', true, true]].sort((a, b) => (a[0] === model.edits[0].type ? -1 : 1)))
  // While it waits, the page has the picture that is there.
  assert.deepEqual([await site.picture('/chashka.png'), await site.diff()], [png(3), {}])

  model = await site.call('choose', { about: 'edits' })
  const [{ key, kind, side }] = model.choice.disputes
  assert.deepEqual([model.choice.disputes.length, kind, side, await site.picture('/chashka.png')], [1, 'file', 'mine', png(2)])
  // Without theirs the edit has nothing to show, so it goes as a whole.
  await site.choose({ [key]: 'theirs' })
  model = await site.decide()
  assert.deepEqual([model.edits, model.choice, await site.diff()], [[], null, {}])
  model = await site.call('undo', {})
  assert.equal(model.edits.length, 2)
  await site.call('choose', { about: 'edits' })
  model = await site.decide()
  assert.deepEqual([model.edits.map((e) => e.stale), Object.keys(await site.diff()).sort()], [[false, false], ['public/chashka.png', 'src/Page.tsx']])
  await site.call('apply', {})
  assert.deepEqual([site.raw('public/chashka.png'), site.read('src/Page.tsx').match(/src="[^"]+"/g)], [png(2), ['src="/chashka.png"', 'src="/chashka.png"']])
})

const PAGE = `import { Card } from './Card'

export function Page() {
  return (
    <main className="p-4">
      <h1 className="text-xl font-semibold">Платежи</h1>
      <p className="text-sm">Сегодня</p>
      <Card title="Заказы" tone="calm" />
      <section>
        <h2>Скидки</h2>
        <p>До конца недели</p>
      </section>
    </main>
  )
}
`
const CARD = `export function Card({ title, tone }) {
  return (
    <div className="rounded-lg p-4" data-tone={tone}>
      <h3>{title}</h3>
      <p>До конца недели</p>
    </div>
  )
}
`

test('отправленное и принятое с тем, что человек поменял потом, не спорит', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD })
  const say = (value) => site.edit({ type: 'text', id: site.by('h1'), index: 0, value })
  await say('Выплаты')
  await site.edit({ type: 'text', id: site.by('h2'), index: 0, value: 'Акции' })
  await site.call('send-start', {})
  let model = await site.until((m) => m.delivery && ['ready', 'failed'].includes(m.delivery.status))
  await site.call('send-go', { words: { branch: 'words', title: 'Слова' } })
  await site.until((m) => !m.delivery && m.sessions[0].status === 'sent')
  await say('Переводы')
  // The request is merged, and somebody has gone on from there.
  site.maria.git('fetch', '-q')
  site.maria.git('merge', '-q', '--no-ff', '-m', 'Merge', 'origin/words')
  site.maria.push({ 'src/Page.tsx': [['Сегодня', 'Вчера']] })
  model = await site.update()
  assert.deepEqual([model.choice, model.git.behind, model.edits.map((e) => [e.stale, e.value])], [null, 0, [[false, 'Переводы']]])
  assert.deepEqual(await site.diff(), { 'src/Page.tsx': '-      <h1 className="text-xl font-semibold">Выплаты</h1>\n+      <h1 className="text-xl font-semibold">Переводы</h1>' })
  assert.match(site.read('src/Page.tsx'), /Выплаты[^]*Вчера[^]*Акции/)
})

test('одно и то же место в двух файлах спрашивают отдельно', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD })
  await site.edit({ type: 'text', id: site.by('p', 'src/Page.tsx', 1), index: 0, value: 'До пятницы' })
  await site.edit({ type: 'text', id: site.by('p', 'src/Card.tsx'), index: 0, value: 'До пятницы' })
  const month = [['До конца недели', 'До конца месяца']]
  site.maria.push({ 'src/Page.tsx': month, 'src/Card.tsx': month })
  let model = await site.update()
  const [one, two] = model.choice.disputes
  assert.deepEqual([model.choice.disputes.length, one.file === two.file, one.key === two.key], [2, false, false])
  model = await site.choose({ [one.key]: 'theirs' })
  assert.deepEqual(model.choice.disputes.map((d) => d.side), ['theirs', 'mine'])
  await site.decide()
  assert.deepEqual(Object.keys(await site.diff()), [two.file])
})
