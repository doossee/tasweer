import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { colleague, open } from './site.js'

Object.assign(process.env, { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' })

/** These projects have no packages, and the page would not get its code without this one. */
const react = { name: 'react', enforce: 'pre', resolveId: (id) => (id.startsWith('react/') ? '\0react' : null), load: (id) => (id === '\0react' ? 'export const jsxDEV = () => {}, Fragment = 0' : null) }
const png = (n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 0, 255, 254])

/** A project that a colleague works on too, with short ways to what the person does and sees. */
async function shared(t, files, { script = '', plugins = [], ...options } = {}) {
  const site = await open(script, { files: { '.gitignore': '.tasweer\nnode_modules\n', ...files }, shared: true, plugins: [react, ...plugins], ...options })
  t.after(() => site.close())
  const { inside = '' } = options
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
      site.git('fetch', '-q')
      return site.call('git-update', {})
    },
    /** Gives Claude something to do, and waits for what comes of it. */
    async ask(text, tag = 'h1') {
      await site.call('task-new', { id: Object.values((await site.call('model')).elements).find((e) => e.tag === tag).id, text, label: 'Заголовок' })
      const done = await site.until((m) => m.tasks.every((task) => !['running', 'waiting'].includes(task.status)))
      assert.equal(done.tasks.at(-1).status, 'done', done.tasks.at(-1).problem)
      return done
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

test('обновление начали в терминале, и оно встало на споре: Tasweer спрашивает и заканчивает его', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': HERO, 'src/About.tsx': HERO.replace('Page', 'About') })
  await site.edit({ type: 'text', id: site.by('h1', 'src/About.tsx'), index: 0, value: 'О чае' })
  site.put('src/Page.tsx', HERO.replace('Чай', 'Зелёный чай'))
  site.git('commit', '-qam', 'feat: зелёный')
  site.maria.push({ 'src/Page.tsx': [['Чай', 'Чай с гор'], ['alt="Ещё"', 'alt="Пачка"']] }, 'feat: чай с гор')
  const [before, mine] = [site.state(), site.git('rev-parse', 'HEAD')]
  assert.throws(() => site.git('pull', '-q', '--no-rebase'))
  let model = await site.until((m) => m.git.stuck)
  assert.deepEqual([model.git.stuck, model.broken.map((b) => b.file)], [{ here: true, from: null }, ['src/Page.tsx']])
  await assert.rejects(site.call('git-switch', { branch: 'main' }), /не закончено/)

  // The page is whole again, and shows what the person had. The update has not begun.
  model = await site.update()
  const [{ key, who, theirs }] = model.choice.disputes
  assert.deepEqual([model.git.stuck, model.broken, model.choice.disputes.length, who.name, theirs.said, site.state()], [null, [], 1, 'Мария Петрова', 'Чай с гор', before])
  assert.match(await site.page('src/Page.tsx'), /Зелёный чай/)
  await site.choose({ [key]: 'theirs' })
  model = await site.decide()
  assert.deepEqual([model.choice, model.git.behind, model.git.back, model.edits.map((e) => [e.value, e.stale])], [null, 0, true, [['О чае', false]]])
  assert.equal(site.read('src/Page.tsx'), HERO.replace('Чай', 'Чай с гор').replace('alt="Ещё"', 'alt="Пачка"'))
  assert.deepEqual(site.git('rev-parse', 'HEAD^1', 'HEAD^2').split('\n'), [mine, site.git('rev-parse', 'origin/main')])

  // Taken back, it is as it was before anybody began.
  await site.call('git-back', {})
  assert.deepEqual(site.state(), before)
  // What the person has joined by hand is theirs.
  assert.throws(() => site.git('merge', 'origin/main'))
  site.put('src/Page.tsx', HERO.replace('Чай', 'Зелёный чай с гор'))
  await assert.rejects(site.update(), /Обновить не получилось\. Вы уже соединяете сами: src\/Page\.tsx\./)
  assert.equal(site.read('src/Page.tsx'), HERO.replace('Чай', 'Зелёный чай с гор'))
  // Finished there, it is nobody's business here any more.
  site.git('commit', '-qam', 'merge')
  await site.call('git-look', {})
  model = await site.until((m) => !m.git.stuck)
  assert.equal(model.git.behind, 0)

  // The same with what is new in the branch that a task is for, and with commits that are moved onto it.
  site.git('push', '-q')
  site.git('switch', '-qc', 'feat/tea')
  site.put('src/Page.tsx', site.read('src/Page.tsx').replace('Зелёный чай с гор', 'Белый чай'))
  site.git('commit', '-qam', 'feat: белый')
  site.git('push', '-qu', 'origin', 'feat/tea')
  site.maria.git('pull', '-q')
  site.maria.push({ 'src/Page.tsx': [['Зелёный чай с гор', 'Чёрный чай']] })
  site.git('fetch', '-q')
  assert.throws(() => site.git('rebase', 'origin/main'))
  model = await site.until((m) => m.git.stuck)
  assert.deepEqual([model.git.branch, model.git.stuck], ['feat/tea', { here: true, from: 'main' }])
  // It is not what the branch itself has to be brought up to.
  await assert.rejects(site.call('git-update', {}), /не закончено/)
  model = await site.call('git-update', { from: 'main' })
  assert.deepEqual([model.git.stuck, model.choice.from, model.choice.disputes.map((d) => [d.mine.said, d.theirs.said])], [null, 'main', [['Белый чай', 'Чёрный чай']]])
  model = await site.decide()
  assert.deepEqual([model.choice, model.git.branch, model.git.base.fresh], [null, 'feat/tea', 0])
  assert.match(site.read('src/Page.tsx'), /Белый чай/)
})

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

const WORDS = { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD, 'locales/ru.json': '{\n  "title": "Скидки"\n}\n', 'locales/uz.json': '{\n  "title": "Chegirmalar"\n}\n' }
const OTHERS = {
  'src/Page.tsx': [['Платежи', 'Приходы'], ['text-xl', 'text-2xl'], ['tone="calm"', 'tone="bright"'], ['До конца недели', 'До конца месяца'], ['Сегодня', 'Вчера']],
  'locales/ru.json': [['Скидки', 'Предложения']],
}
/** Five drafts, and a colleague argues with each of them. */
async function argue(t, options) {
  const site = await shared(t, WORDS, options)
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Выплаты' })
  await site.edit({ type: 'class', target: site.by('h1'), changes: { '/fontSize': 'text-3xl', '/weight': 'font-bold' } })
  await site.edit({ type: 'prop', id: site.by('Card'), name: 'tone', value: 'loud' })
  await site.edit({ type: 'remove', id: site.by('section'), name: 'Секция «Скидки»' })
  await site.edit({ type: 'locale', space: 'locales', path: ['title'], locale: 'ru', value: 'Акции' })
  return site
}

test('спорные места решаются одним обновлением, а до выбора не меняется ничего', async (t) => {
  const site = await argue(t)
  site.maria.push(OTHERS)
  const before = site.state()
  let model = await site.update()
  const [title, size, tone, section, phrase] = ['Приходы', 'text-2xl', 'bright', 'section', 'Предложения'].map((word) => model.choice.disputes.find((d) => JSON.stringify([d.theirs, d.changes]).includes(word)))
  assert.deepEqual([title, size, tone, section, phrase].map((d) => d.kind), ['text', 'class', 'value', 'gone', 'value'])
  assert.ok(model.choice.disputes.length === 5 && model.choice.disputes.every((d) => d.side === 'mine' && d.who.name === 'Мария Петрова' && d.who.title === 'feat: other words'))
  assert.deepEqual([title.base.said, title.mine.said, title.theirs.said, title.id], ['Платежи', 'Выплаты', 'Приходы', site.by('h1')])
  assert.deepEqual([size.changes.mine, size.changes.theirs], [{ '/fontSize': 'text-3xl' }, { '/fontSize': 'text-2xl' }])
  assert.deepEqual([phrase.phrase, phrase.mine.said, phrase.theirs.said], [{ key: 'title', locale: 'ru' }, 'Акции', 'Предложения'])
  assert.deepEqual([site.state(), model.git.behind, model.edits.length], [before, 1, 5])
  assert.match(await site.page('src/Page.tsx'), /Выплаты/)

  // The page shows what is chosen, and the folder and the edits are as they were.
  model = await site.choose({ [title.key]: 'theirs', [section.key]: 'theirs', [phrase.key]: 'theirs' })
  const shown = await site.page('src/Page.tsx')
  assert.deepEqual([/Приходы/.test(shown), /Выплаты/.test(shown), /До конца месяца/.test(shown), /text-3xl/.test(shown), /loud/.test(shown)], [true, false, true, true, true])
  // A block that comes back can be shown and called by its name.
  assert.match(model.choice.disputes.find((d) => d.key === section.key).id, /:\+trial:/)
  assert.deepEqual([site.state(), model.edits.length], [before, 5])
  assert.doesNotMatch(shown, /Вчера/)

  model = await site.decide()
  assert.deepEqual([model.choice, model.git.behind, model.git.back], [null, 0, true])
  assert.deepEqual(model.edits.map((e) => [e.type, e.stale]), [['class', false], ['prop', false]])
  assert.match(site.read('src/Page.tsx'), /text-2xl[^]*Приходы[^]*Вчера[^]*bright[^]*До конца месяца/)
  const diff = await site.diff()
  assert.deepEqual(Object.keys(diff), ['src/Page.tsx'])
  assert.match(diff['src/Page.tsx'], /\+ {6}<h1 className="text-3xl font-bold">Приходы<\/h1>/)
  assert.match(diff['src/Page.tsx'], /\+ {6}<Card title="Заказы" tone="loud" \/>/)
})

test('«везде ваше» оставляет все правки, а «везде от коллег» убирает только спорные', async (t) => {
  for (const side of ['mine', 'theirs']) {
    const site = await argue(t)
    site.maria.push(OTHERS)
    await site.choose(sideOf(await site.update(), side))
    const model = await site.decide()
    const page = site.read('src/Page.tsx')
    assert.match(page, /text-2xl[^]*Приходы[^]*Вчера[^]*bright[^]*До конца месяца/, 'the files are those of the branch')
    const code = Object.values(await site.diff()).join('\n')
    if (side === 'mine') {
      assert.equal(model.edits.length, 5)
      assert.match(code, /\+.*text-3xl font-bold">Выплаты/)
      assert.match(code, /\+.*tone="loud"/)
      assert.match(code, /-.*До конца месяца/)
      assert.match(code, /\+ {2}"title": "Акции"/)
    } else {
      // What nobody has argued with stays.
      assert.deepEqual([model.edits.map((e) => [e.type, e.changes]), code.match(/^[-+].*/gm)], [[['class', { '/weight': 'font-bold' }]], ['-      <h1 className="text-2xl font-semibold">Приходы</h1>', '+      <h1 className="text-2xl font-bold">Приходы</h1>']])
    }
  }
})

test('после обновления можно вернуть всё как было, пока ничего не поменяли', async (t) => {
  const site = await argue(t)
  site.put('src/Card.tsx', CARD.replace('p-4', 'p-6'))
  site.maria.push({ ...OTHERS, 'src/Card.tsx': [['p-4', 'p-8']] })
  const files = () => ['src/Page.tsx', 'src/Card.tsx', 'locales/ru.json'].map(site.read)
  const before = [site.state(), files(), await site.diff()]
  const was = (await site.call('model')).edits
  await site.choose(sideOf(await site.update(), 'theirs'))
  let model = await site.decide()
  assert.deepEqual([model.git.behind, model.git.back, /p-8/.test(site.read('src/Card.tsx'))], [0, true, true])
  model = await site.call('git-back', {})
  assert.deepEqual([model.git.behind, model.git.back, model.edits], [1, false, was])
  assert.deepEqual([site.state(), files(), await site.diff()], before)

  // Something has been done since the update, and taking it back would lose that.
  await site.update()
  await site.decide()
  await site.edit({ type: 'text', id: Object.values((await site.call('model')).elements).find((e) => e.tag === 'p' && e.file === 'src/Page.tsx').id, index: 0, value: 'Завтра' })
  await assert.rejects(site.call('git-back', {}), /уже что-то поменяли/)
  model = await site.call('undo', {})
  assert.equal(model.git.back, true)
  await site.call('git-back', {})
  assert.deepEqual([site.state(), files(), await site.diff()], before)
})

test('пока человек выбирает, он может править дальше, а с сервера может прийти новое', async (t) => {
  const site = await argue(t)
  site.maria.push(OTHERS)
  let model = await site.update()
  const find = (word) => model.choice.disputes.find((d) => JSON.stringify([d.theirs, d.changes]).includes(word))
  const [title, tone] = [find('Приходы').key, find('bright').key]
  model = await site.choose({ [title]: 'theirs', [tone]: 'theirs' })
  // Whoever writes their own words wants to see them.
  model = await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Переводы' })
  const [now, other] = [title, tone].map((key) => model.choice.disputes.find((d) => d.key === key))
  assert.deepEqual([now.side, now.mine.said, other.side], ['mine', 'Переводы', 'theirs'])
  assert.match(await site.page('src/Page.tsx'), /Переводы/)
  // An edit in another place takes no part in it.
  model = await site.edit({ type: 'text', id: site.by('h3'), index: 0, value: 'Мои дела' }).catch(() => model)
  assert.equal(model.choice.disputes.find((d) => d.key === tone).side, 'theirs')

  // What has been said is remembered, and only the new is asked about.
  site.maria.push({ 'src/Page.tsx': [['text-2xl font-semibold', 'text-2xl font-medium']] })
  model = await site.update()
  const weight = model.choice.disputes.find((d) => '/weight' in (d.changes?.theirs ?? {}))
  assert.deepEqual([model.git.behind, find('Приходы').side, find('bright').side, weight.side, weight.changes.theirs], [2, 'mine', 'theirs', 'mine', { '/weight': 'font-medium' }])
  // Something else to decide about has come while the person was looking.
  site.maria.push({ 'src/Page.tsx': [['Вчера', 'Позавчера']] })
  site.git('fetch', '-q')
  model = await site.decide()
  assert.deepEqual([model.choice, model.git.behind, model.edits.find((e) => e.type === 'text').value], [null, 0, 'Переводы'])
  assert.match(site.read('src/Page.tsx'), /Позавчера/)
})

test('отложенный выбор ничего не меняет, и другой набор правок его закрывает', async (t) => {
  const site = await argue(t)
  site.maria.push(OTHERS)
  const before = site.state()
  await site.choose(sideOf(await site.update(), 'theirs'))
  assert.match(await site.page('src/Page.tsx'), /Приходы/)
  let model = await site.call('choose', {})
  assert.deepEqual([model.choice, model.edits.length, model.git.behind, site.state()], [null, 5, 1, before])
  assert.match(await site.page('src/Page.tsx'), /Выплаты/)

  await site.choose(sideOf(await site.update(), 'theirs'))
  model = await site.call('session-new', {})
  assert.deepEqual([model.choice, model.edits], [null, []])
  assert.match(await site.page('src/Page.tsx'), /Платежи/)
  assert.deepEqual([(await site.decide()).git.behind, site.state()], [1, before])
  // With nothing to argue about the branch is brought up to date at once.
  model = await site.update()
  assert.deepEqual([model.choice, model.git.behind], [null, 0])
  // The edits of the first set have met the new code without anybody to ask. A phrase is written over by its key.
  model = await site.call('session-open', { id: model.sessions.find((s) => s.id !== model.session).id })
  assert.deepEqual(model.edits.filter((e) => !e.waits).map((e) => e.type), ['locale'])
  await site.call('choose', { about: 'edits' })
  model = await site.decide()
  assert.deepEqual([model.edits.length, model.edits.filter((e) => e.stale)], [5, []])
  assert.match(Object.values(await site.diff()).join('\n'), /\+.*text-3xl font-bold">Выплаты/)
})

test('правки, которым помешал чужой код, ждут, и человек решает по каждой', async (t) => {
  const site = await argue(t)
  // The same words as the person's own, another tone, and nothing else in the way.
  site.maria.push({ 'src/Page.tsx': [['Платежи', 'Выплаты'], ['tone="calm"', 'tone="bright"']] })
  site.git('pull', '-q')
  let model = await site.until((m) => m.edits.some((e) => e.waits))
  assert.deepEqual(model.edits.map((e) => [e.type, e.stale, Boolean(e.present), Boolean(e.waits)]).sort(), [['class', false, false, false], ['locale', false, false, false], ['prop', true, false, true], ['remove', false, false, false], ['text', true, true, false]])
  const waiting = async () => (await site.call('model')).edits.filter((e) => e.stale).length
  model = await site.call('choose', { about: 'edits' })
  const [{ key, mine, theirs, who }] = model.choice.disputes
  assert.deepEqual([model.choice.disputes.length, mine.said, theirs.said, who], [1, 'loud', 'bright', null])
  assert.match(await site.page('src/Page.tsx'), /loud/)
  await site.choose({ [key]: 'theirs' })
  assert.match(await site.page('src/Page.tsx'), /bright/)
  model = await site.decide()
  assert.deepEqual([model.choice, model.edits.map((e) => e.type).sort()], [null, ['class', 'locale', 'remove', 'text']])
  // It is a step like any other.
  await site.call('undo', {})
  assert.equal(await waiting(), 2)
  await site.call('choose', { about: 'edits' })
  await site.decide()
  assert.match((await site.diff())['src/Page.tsx'], /-.*tone="bright"[^]*\+.*tone="loud"/)
  assert.equal(await waiting(), 1)
})

test('в файлах, в коммитах и в правках одно место спрашивают один раз', async (t) => {
  const site = await shared(t, WORDS)
  // Three versions of the same words, and the person sees the last of them.
  site.put('src/Page.tsx', PAGE.replace('Платежи', 'Из коммита'))
  site.put('src/Card.tsx', CARD.replace('p-4', 'p-6'))
  site.git('commit', '-qam', 'wip')
  site.put('src/Page.tsx', PAGE.replace('Платежи', 'Из файла').replace('Сегодня', 'Сейчас'))
  await site.until((m) => Object.values(m.elements).some((e) => e.texts.some((one) => one.value === 'Из файла')))
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Из правки' })
  site.maria.push({ 'src/Page.tsx': [['Платежи', 'Приходы']], 'src/Card.tsx': [['p-4', 'p-8']] })

  let model = await site.update()
  assert.deepEqual(model.choice.disputes.map((d) => [d.file, d.kind, d.changes?.mine ?? d.mine.said]), [['src/Card.tsx', 'class', { '/p': 'p-6' }], ['src/Page.tsx', 'text', 'Из правки']])
  model = await site.decide()
  // The edit is still an edit, the file keeps its own words under it, and the commits are joined.
  assert.deepEqual([model.git.behind, model.git.ahead, model.edits.map((e) => [e.type, e.value, e.stale])], [0, 2, [['text', 'Из правки', false]]])
  assert.match(site.read('src/Page.tsx'), /Из файла[^]*Сейчас/)
  assert.match(site.git('show', 'HEAD:src/Page.tsx'), /Из коммита[^]*Сегодня/)
  assert.match(site.git('show', 'HEAD:src/Card.tsx'), /p-6/)
  assert.deepEqual([site.git('log', '-1', '--format=%P').split(' ').length, site.git('status', '--porcelain')], [2, 'M src/Page.tsx'])
  assert.equal((await site.call('git-back', {})).git.behind, 1)
  assert.deepEqual([site.git('log', '-1', '--format=%s'), /Из файла/.test(site.read('src/Page.tsx'))], ['wip', true])

  await site.choose(sideOf(await site.update(), 'theirs'))
  model = await site.decide()
  assert.deepEqual([model.edits, /Приходы[^]*Сейчас/.test(site.read('src/Page.tsx')), /p-8/.test(site.read('src/Card.tsx'))], [[], true, true])
})

test('новое в одном месте остаётся и у вас, и у коллег', async (t) => {
  const site = await shared(t, WORDS)
  let model = await site.edit({ type: 'insert', place: { after: site.by('h1') }, block: 'text' })
  await site.edit({ type: 'text', id: model.select, index: 0, value: 'Моё новое' })
  site.maria.push({ 'src/Page.tsx': [['      <p className="text-sm">Сегодня</p>', '      <p className="text-sm">Новое Марии</p>\n      <p className="text-sm">Сегодня</p>']] })
  model = await site.update()
  // Nothing is lost whatever the person says, so there is nothing that has to be asked.
  const page = async () => [site.read('src/Page.tsx'), Object.values(await site.diff()).join('\n')]
  if (model.choice) {
    assert.deepEqual(model.choice.disputes.map((d) => [d.kind, d.side]), [['added', 'both']])
    model = await site.decide()
  }
  assert.equal(model.git.behind, 0)
  const [code, diff] = await page()
  assert.match(code, /Новое Марии/)
  assert.match(diff, /^\+.*Моё новое/m)
  assert.doesNotMatch(diff, /^-/m)
})

test('о том, что оба заменили разным, спрашивают до обновления', async (t) => {
  const site = await shared(t, WORDS)
  site.put('src/Page.tsx', PAGE.replace(/<Card [^]*?\/>/, '<Table rows={12} />'))
  site.maria.push({ 'src/Page.tsx': [[PAGE.match(/<Card [^]*?\/>/)[0], '<Graph points={7} />']] })
  let model = await site.update()
  const [{ key, kind, side, base, mine, theirs }] = model.choice.disputes
  assert.deepEqual([model.git.behind, kind, side, base.blocks[0].tag, mine.code, theirs.code], [1, 'added', 'mine', 'Card', '<Table rows={12} />', '<Graph points={7} />'])
  await site.choose({ [key]: 'both' })
  model = await site.decide()
  assert.deepEqual([model.choice, model.git.behind], [null, 0])
  assert.match(site.read('src/Page.tsx'), /<Table rows=\{12\} \/>\s+<Graph points=\{7\} \/>/)
})

test('про иконку сказано, какая она и у чего стоит', async (t) => {
  const nav = "import { Cart, Home } from 'lucide-react'\n\nexport const NAV = [\n  { to: '/', label: 'Парк', icon: Home },\n  { to: '/orders', label: 'Заказы', icon: Cart },\n]\n"
  const page = "import { Star } from 'lucide-react'\n\nexport const Page = () => (\n  <a href=\"/\">\n    <Star />\n    Зерно\n  </a>\n)\n"
  const site = await shared(t, { 'src/Page.tsx': page, 'src/nav.ts': nav })
  const swap = { type: 'icon', source: 'lucide-react' }
  await site.edit({ ...swap, id: site.by('Star'), was: 'Star', name: 'Leaf' })
  await site.edit({ ...swap, file: 'src/nav.ts', way: 'NAV/1/icon', was: 'Cart', name: 'Truck' })
  site.maria.push({ 'src/Page.tsx': [['{ Star }', '{ Sun }'], ['<Star', '<Sun']], 'src/nav.ts': [['{ Cart, Home }', '{ Home, Package }'], ['icon: Cart', 'icon: Package']] })
  let model = await site.update()
  const icon = (name) => ({ source: 'lucide-react', name })
  assert.deepEqual(model.choice.disputes.map((d) => [d.kind, d.id, d.thing, ...['base', 'mine', 'theirs'].map((side) => d[side].icon)]), [
    ['tag', site.by('Star'), undefined, icon('Star'), icon('Leaf'), icon('Sun')],
    ['value', null, 'Заказы', icon('Cart'), icon('Truck'), icon('Package')],
  ])
  model = await site.decide()
  assert.deepEqual(model.edits.map((e) => [e.type, e.was, e.name, e.stale]), [['icon', 'Sun', 'Leaf', false], ['icon', 'Package', 'Truck', false]])
  assert.deepEqual(await site.diff(), {
    'src/Page.tsx': "-import { Sun } from 'lucide-react'\n+import { Leaf } from 'lucide-react'\n-    <Sun />\n+    <Leaf />",
    'src/nav.ts': "-import { Home, Package } from 'lucide-react'\n+import { Home, Truck } from 'lucide-react'\n-  { to: '/orders', label: 'Заказы', icon: Package },\n+  { to: '/orders', label: 'Заказы', icon: Truck },",
  })
})

test('страницу, которую коллега не дописал, правки пережидают', async (t) => {
  const site = await shared(t, WORDS)
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Выплаты' })
  site.maria.push({ 'src/Page.tsx': [['</main>', '</mai']] })
  let model = await site.update()
  assert.deepEqual([model.choice, model.git.behind, model.broken.map((b) => b.file), model.edits.map((e) => [e.value, e.stale])], [null, 0, ['src/Page.tsx'], [['Выплаты', true]]])
  site.maria.push({ 'src/Page.tsx': [['</mai', '</main>'], ['Сегодня', 'Вчера']] })
  model = await site.update()
  assert.deepEqual([model.broken, model.edits.map((e) => [e.value, e.stale])], [[], [['Выплаты', false]]])
  assert.match(await site.page('src/Page.tsx'), /Выплаты[^]*Вчера/)

  // In a file of the person's own the two versions are there to choose from, and the page shows only the one that it can.
  site.put('src/Card.tsx', CARD.replace('p-4', 'p-6'))
  site.maria.push({ 'src/Card.tsx': [[CARD.match(/.*p-4.*/)[0], '<<<<<<<']] })
  model = await site.update()
  const [{ key, kind, unseen }] = model.choice.disputes
  assert.deepEqual([kind, unseen], ['lines', undefined])
  assert.equal((await site.choose({ [key]: 'theirs' })).choice.disputes[0].unseen, true)
  await site.choose({ [key]: 'mine' })
  model = await site.decide()
  assert.deepEqual([model.git.behind, model.broken, /p-6/.test(site.read('src/Card.tsx'))], [0, [], true])
})

test('проект в папке репозитория: соседние папки обновляются сами', async (t) => {
  const site = await shared(t, { 'app/src/Page.tsx': PAGE, 'app/src/Card.tsx': CARD, 'app/package.json': '{"type":"module"}', 'api/index.js': 'one\n' }, { inside: 'app' })
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Выплаты' })
  site.put('../api/index.js', 'mine\n')
  site.maria.push({ 'app/src/Page.tsx': [['Платежи', 'Приходы']], 'api/index.js': 'theirs\n', 'api/new.js': 'new\n' })
  let model = await site.update()
  const seen = () => model.choice.disputes.map((d) => [d.file, d.id, d.unseen])
  assert.deepEqual(seen(), [['api/index.js', null, undefined], ['app/src/Page.tsx', site.by('h1'), undefined]])
  const [api, title] = model.choice.disputes.map((d) => d.key)
  model = await site.choose({ [api]: 'theirs', [title]: 'theirs' })
  assert.deepEqual(seen(), [['api/index.js', null, true], ['app/src/Page.tsx', site.by('h1'), undefined]])
  await site.choose({ [api]: 'mine' })
  model = await site.decide()
  assert.deepEqual([model.edits, model.git.behind, site.read('../api/index.js'), site.read('../api/new.js')], [[], 0, 'mine\n', 'new\n'])
})

test('цвет всего сайта страница показывает сразу, пока его выбирают', async (t) => {
  const sheet = '@import "tailwindcss";\n\n@theme {\n  --color-brand: #aa0000;\n}\n'
  const site = await shared(t, { 'src/Page.tsx': PAGE.replace('text-sm', 'text-brand'), 'src/Card.tsx': CARD, 'src/index.css': sheet }, { plugins: [tailwindcss()] })
  fs.mkdirSync(path.join(site.root, 'node_modules'), { recursive: true })
  fs.symlinkSync(path.dirname(fileURLToPath(import.meta.resolve('tailwindcss/package.json'))), path.join(site.root, 'node_modules/tailwindcss'), 'dir')
  const color = async () => (await site.page('src/index.css')).match(/--color-brand: (#\w+)/)?.[1]
  assert.equal(await color(), '#aa0000')
  site.put('src/index.css', sheet.replace('#aa0000', '#00bb00'))
  site.maria.push({ 'src/index.css': [['#aa0000', '#0000cc']] })
  let model = await site.update()
  const [{ key, kind, line, unseen, mine, theirs }, ...rest] = model.choice.disputes
  assert.deepEqual([rest, kind, line, unseen, mine.code, theirs.code], [[], 'lines', 4, undefined, '--color-brand: #00bb00;', '--color-brand: #0000cc;'])
  model = await site.choose({ [key]: 'theirs' })
  assert.deepEqual([model.choice.disputes[0].unseen, await color(), site.read('src/index.css').includes('#00bb00')], [undefined, '#0000cc', true])
  await site.choose({ [key]: 'mine' })
  assert.equal(await color(), '#00bb00')
  await site.choose({ [key]: 'theirs' })
  await site.decide()
  assert.deepEqual([await color(), site.read('src/index.css'), site.git('status', '--porcelain')], ['#0000cc', sheet.replace('#aa0000', '#0000cc'), ''])
})

test('файл, который коллеги убрали: правки в нём остаются вместе с ним или уходят с ним', async (t) => {
  for (const side of ['mine', 'theirs']) {
    const site = await shared(t, { 'src/Page.tsx': PAGE.replace("import { Card } from './Card'\n\n", '').replace('      <Card title="Заказы" tone="calm" />\n', ''), 'src/Card.tsx': CARD })
    await site.edit({ type: 'text', id: site.by('p', 'src/Card.tsx'), index: 0, value: 'До пятницы' })
    site.maria.push({ 'src/Card.tsx': null, 'src/Page.tsx': [['Платежи', 'Приходы']] })
    let model = await site.update()
    const [{ key, kind, by }, ...rest] = model.choice.disputes
    assert.deepEqual([rest, kind, by], [[], 'file', 'theirs'])
    await site.choose({ [key]: side })
    model = await site.decide()
    assert.deepEqual([model.choice, model.git.behind, fs.existsSync(path.join(site.root, 'src/Card.tsx')), model.edits.length], [null, 0, false, side === 'mine' ? 1 : 0])
    if (side === 'theirs') continue
    // The file is new now, and it holds all that the person has seen in it.
    assert.match((await site.diff())['src/Card.tsx'], /^\+.*До пятницы/m)
    await site.call('apply', {})
    assert.match(site.read('src/Card.tsx'), /className="rounded-lg p-4" data-tone=\{tone\}>\s+<h3>\{title\}<\/h3>\s+<p>До пятницы<\/p>/)
  }
})

test('рисунок, который меняли оба, не собирается из половин', async (t) => {
  const drawing = ['<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">', '  <rect width="40" height="40" fill="red" />', ...Array.from({ length: 6 }, (_, i) => `  <circle cx="${i}" cy="4" r="2" />`), '  <path d="M0 0h9" stroke="red" />', '</svg>', ''].join('\n')
  const site = await shared(t, { 'src/Page.tsx': HERO.replaceAll('/tea.png', '/tea.svg'), 'public/tea.svg': drawing }, { script: `swap('fill="red"', 'fill="blue"', 'public/tea.svg'); say('Готово')` })
  const colors = async () => (await site.picture('/tea.svg')).toString().match(/(?<=(fill|stroke)=")\w+/g)
  await site.ask('Синий фон')
  assert.deepEqual(await colors(), ['blue', 'red'])
  // Another line of it.
  site.maria.push({ 'public/tea.svg': [['stroke="red"', 'stroke="gold"']] })
  let model = await site.update()
  assert.deepEqual([model.choice, model.edits.map((e) => [e.type, e.stale]), await colors()], [null, [['patch', false]], ['blue', 'gold']])
  // The same one.
  site.maria.push({ 'public/tea.svg': [['fill="red"', 'fill="green"']] })
  model = await site.update()
  const [{ key, kind, picture, by }, ...rest] = model.choice.disputes
  assert.deepEqual([rest, kind, picture, by], [[], 'file', true, undefined])
  const version = async (side) => (await site.picture(`/__tasweer/version/${key}/${side}`)).toString().match(/fill="(\w+)"/)[1]
  assert.deepEqual([await version('mine'), await version('theirs'), await colors()], ['blue', 'green', ['blue', 'gold']])
  await site.choose({ [key]: 'theirs' })
  assert.deepEqual(await colors(), ['green', 'gold'])
  await site.choose({ [key]: 'mine' })
  model = await site.decide()
  assert.deepEqual([model.edits.map((e) => [e.type, e.name, e.stale]), await colors(), site.read('public/tea.svg').includes('green')], [[['patch', 'Синий фон', false]], ['blue', 'gold'], true])
  await site.call('apply', {})
  assert.equal(site.read('public/tea.svg'), drawing.replace('fill="red"', 'fill="blue"').replace('stroke="red"', 'stroke="gold"'))
})

/** Claude makes a block in a file of its own. */
const PROMO = `fs.writeFileSync('src/Promo.tsx', "export function Promo() {\\n  return (\\n    <aside>\\n      <h4>Скидки</h4>\\n      <p>Всю неделю</p>\\n    </aside>\\n  )\\n}\\n")
  swap("import { Card } from './Card'", "import { Card } from './Card'\\nimport { Promo } from './Promo'")
  swap('      <section>', '      <Promo />\\n      <section>')
  say('Готово')`

test('файл, который есть только в правках: у коллег появился такой же', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD }, { script: PROMO })
  let model = await site.ask('Сделай блок со скидками')
  const title = Object.values(model.elements).find((e) => e.tag === 'h4').id
  await site.edit({ type: 'text', id: title, index: 0, value: 'Акции' })
  site.maria.push({ 'src/Promo.tsx': 'export function Promo() {\n  return <h4>Реклама</h4>\n}\n' })
  model = await site.update()
  assert.deepEqual(model.choice.disputes.map((d) => [d.kind, d.file, d.by]), [['file', 'src/Promo.tsx', undefined]])
  assert.match(await site.page('src/Promo.tsx'), /Акции[^]*Всю неделю/)
  model = await site.decide()
  // Each of the edits is still there, and all that they have made.
  assert.deepEqual(model.edits.filter((e) => e.file === 'src/Promo.tsx').map((e) => [e.type, e.like?.type, e.stale]), [['patch', undefined, false], ['patch', 'text', false]])
  assert.match(site.read('src/Promo.tsx'), /Реклама/)
  await site.call('apply', {})
  assert.match(site.read('src/Promo.tsx'), /<h4>Акции<\/h4>\s+<p>Всю неделю<\/p>/)
})

test('новый файл принят, а человек уже пошёл дальше: спорить не о чем', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD }, { script: PROMO })
  let model = await site.ask('Сделай блок со скидками')
  await site.call('send-start', {})
  await site.until((m) => m.delivery && ['ready', 'failed'].includes(m.delivery.status))
  await site.call('send-go', { words: { branch: 'promo', title: 'Скидки' } })
  await site.until((m) => !m.delivery && m.sessions[0].status === 'sent')
  const title = Object.values(model.elements).find((e) => e.tag === 'h4').id
  await site.edit({ type: 'text', id: title, index: 0, value: 'Акции' })
  site.maria.git('fetch', '-q')
  site.maria.git('merge', '-q', '--no-ff', '-m', 'Merge', 'origin/promo')
  site.maria.push({ 'src/Promo.tsx': [['Всю неделю', 'До пятницы']] })
  model = await site.update()
  assert.deepEqual([model.choice, model.edits.map((e) => [e.type, e.value, e.stale])], [null, [['text', 'Акции', false]]])
  assert.deepEqual(await site.diff(), { 'src/Promo.tsx': '-      <h4>Скидки</h4>\n+      <h4>Акции</h4>' })
  assert.match(site.read('src/Promo.tsx'), /Скидки[^]*До пятницы/)
})

test('порядок, который поменяли оба, выбирают целиком', async (t) => {
  const columns = ["{ key: 'name', header: t('name') }", "{ key: 'mail', header: t('mail') }", "{ key: 'status', header: 'Статус' }", "{ key: 'more', header: 'Ещё' }"]
  const page = `import { t } from './words'

export function Page() {
  const columns = [
    ${columns.join(',\n    ')},
  ]
  return (
    <main>
      <h1>Люди</h1>
      <p>Все, кто работает</p>
      <section><h2>Таблица</h2></section>
      <footer>Итого</footer>
    </main>
  )
}
`
  const site = await shared(t, { 'src/Page.tsx': page, 'src/words.ts': "export const t = (key: string) => key\n", 'locales/ru.json': '{\n  "name": "Имя",\n  "mail": "Почта"\n}\n' })
  const move = (index, to) => site.edit({ type: 'list', file: 'src/Page.tsx', path: 'Page/columns', index, was: columns[index], act: 'move', to, name: 'Колонка' })
  await move(0, 1)
  await site.edit({ type: 'move', id: site.by('footer'), place: { before: site.by('h1') }, name: 'Подвал' })
  // Both have moved the first column and the last block, and to other places.
  site.maria.push({ 'src/Page.tsx': [[columns.join(',\n    '), [1, 2, 3, 0].map((i) => columns[i]).join(',\n    ')], ['      <footer>Итого</footer>\n', ''], ['      <p>', '      <footer>Итого</footer>\n      <p>']] })
  let model = await site.update()
  const orders = () => model.choice.disputes.map((d) => [d.kind, d.id, d.mine.blocks.map((b) => b.text || b.tag), d.theirs.blocks.map((b) => b.text || b.tag)])
  assert.deepEqual(orders(), [
    ['order', null, ['Почта', 'Имя', 'Статус', 'Ещё'], ['Почта', 'Статус', 'Ещё', 'Имя']],
    ['order', site.by('main'), ['Итого', 'Люди', 'Все, кто работает', 'Таблица'], ['Люди', 'Итого', 'Все, кто работает', 'Таблица']],
  ])
  const shown = async () => {
    const code = await site.page('src/Page.tsx')
    return [code.match(/(?<=key: ["'])\w+/g).join(' '), ['Люди', 'Все', 'Таблица', 'Итого'].toSorted((a, b) => code.indexOf(a) - code.indexOf(b)).join(' ')]
  }
  assert.deepEqual(await shown(), ['mail name status more', 'Итого Люди Все Таблица'])
  const [first, second] = model.choice.disputes.map((d) => d.key)
  await site.choose({ [first]: 'theirs' })
  assert.deepEqual(await shown(), ['mail status more name', 'Итого Люди Все Таблица'])
  await site.choose({ [first]: 'mine', [second]: 'theirs' })
  assert.deepEqual(await shown(), ['mail name status more', 'Люди Итого Все Таблица'])
  model = await site.decide()
  // What stays of the person's is the same edit as before.
  assert.deepEqual([model.choice, model.edits.map((e) => [e.type, e.act, e.stale])], [null, [['list', 'move', false]]])
  assert.deepEqual(await shown(), ['mail name status more', 'Люди Итого Все Таблица'])
})

/** Names for folders, as most projects have them. */
const alias = { name: 'alias', config: ({ root }) => ({ resolve: { alias: { '@': path.join(root, 'src') } } }) }
const APP = `import { Page } from './Page'

export function App() {
  return (
    <div>
      <h4>Мой сайт</h4>
      <Page />
    </div>
  )
}
`
/** A colleague puts the page into a folder, and the card into another one. Whoever moves a file with a code editor gets the imports right. */
const goAway = (page = [], card = []) => {
  const changed = (text, pairs) => pairs.reduce((all, [from, to]) => all.replace(from, to), text)
  return {
    'src/Page.tsx': null, 'src/pages/Home.tsx': changed(PAGE.replace('./Card', '@/ui/Card'), page),
    'src/Card.tsx': null, 'src/ui/Card.tsx': changed(CARD, card),
    'src/App.tsx': [["from './Page'", "from './pages/Home'"]],
  }
}

test('файл, который коллеги перенесли в другую папку, забирает правки с собой', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD, 'src/App.tsx': APP }, { plugins: [alias] })
  // Some of it is in the files already, and in no commit.
  await site.edit({ type: 'text', id: site.by('p', 'src/Page.tsx'), index: 0, value: 'Завтра' })
  await site.edit({ type: 'insert', place: { after: site.by('h4') }, componentKey: 'src/Card.tsx#Card', name: 'Card' })
  await site.call('apply', {})
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Выплаты' })
  await site.edit({ type: 'class', target: site.by('h3'), changes: { '/weight': 'font-bold' } })
  const files = () => ['src/App.tsx', 'src/Page.tsx', 'src/Card.tsx'].map(site.read)
  const before = [site.state(), files(), await site.diff(), (await site.call('model')).edits]
  site.maria.push(goAway([['До конца недели', 'До конца месяца']], [['p-4', 'p-8']]))

  let model = await site.update()
  assert.deepEqual([model.choice, model.clash, model.git.behind, model.git.back], [null, [], 0, true])
  assert.deepEqual(model.edits.map((e) => [e.file, e.stale]), [['src/pages/Home.tsx', false], ['src/ui/Card.tsx', false]])
  assert.deepEqual([fs.existsSync(path.join(site.root, 'src/Page.tsx')), fs.existsSync(path.join(site.root, 'src/Card.tsx'))], [false, false])
  assert.match(site.read('src/pages/Home.tsx'), /@\/ui\/Card[^]*Платежи[^]*Завтра[^]*До конца месяца/)
  // Whoever takes something from such a file finds it, also where only the person does.
  assert.match(site.read('src/App.tsx'), /from '\.\/ui\/Card'\nimport \{ Page \} from '\.\/pages\/Home'/)
  assert.deepEqual([...model.written].sort(), ['src/App.tsx', 'src/pages/Home.tsx'])
  assert.deepEqual(await site.diff(), {
    'src/pages/Home.tsx': '-      <h1 className="text-xl font-semibold">Платежи</h1>\n+      <h1 className="text-xl font-semibold">Выплаты</h1>',
    'src/ui/Card.tsx': '-      <h3>{title}</h3>\n+      <h3 className="font-bold">{title}</h3>',
  })
  assert.match(await site.page('src/pages/Home.tsx'), /Выплаты/)

  model = await site.call('git-back', {})
  assert.deepEqual([site.state(), files(), await site.diff(), model.edits], before)
  assert.equal(fs.existsSync(path.join(site.root, 'src/pages/Home.tsx')), false)
})

test('спор в файле, который назвали иначе, виден на странице ещё под прежним именем', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD, 'src/App.tsx': APP }, { plugins: [alias] })
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Выплаты' })
  await site.edit({ type: 'insert', place: { after: site.by('h1') }, componentKey: 'src/Card.tsx#Card', name: 'Card' })
  site.maria.push(goAway([['Платежи', 'Приходы'], ['Сегодня', 'Вчера']]))
  const before = site.state()
  let model = await site.update()
  const [{ key, kind, file, id, mine, theirs, who }, ...rest] = model.choice.disputes
  assert.deepEqual([rest, kind, file, id, mine.said, theirs.said, who.name], [[], 'text', 'src/pages/Home.tsx', site.by('h1'), 'Выплаты', 'Приходы', 'Мария Петрова'])
  await site.choose({ [key]: 'theirs' })
  assert.match(await site.page('src/Page.tsx'), /Приходы/)
  assert.deepEqual(site.state(), before)
  await site.choose({ [key]: 'mine' })
  assert.match(await site.page('src/Page.tsx'), /Выплаты/)
  model = await site.decide()
  assert.deepEqual([model.choice, model.edits.map((e) => [e.type, e.file, e.stale]), Object.keys(await site.diff())], [null, [['text', 'src/pages/Home.tsx', false], ['insert', 'src/pages/Home.tsx', false]], ['src/pages/Home.tsx']])
  // A step back goes to the edits as they were, in the file that is there now.
  model = await site.call('undo', {})
  assert.deepEqual([...new Set(model.edits.map((e) => e.file))], ['src/pages/Home.tsx'])
})

test('чужое обновление и другая ветка не теряют правки, когда у файла другое имя', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD, 'src/App.tsx': APP }, { plugins: [alias] })
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Выплаты' })
  await site.edit({ type: 'text', id: site.by('h4'), index: 0, value: 'Наш сайт' })
  site.git('branch', 'old')
  site.maria.push(goAway([['Сегодня', 'Вчера']]))
  site.git('pull', '-q')
  const places = (model) => model.edits.map((e) => [e.file, e.stale]).sort()
  let model = await site.until((m) => !m.edits.some((e) => e.stale))
  assert.deepEqual(places(model), [['src/App.tsx', false], ['src/pages/Home.tsx', false]])
  assert.match((await site.diff())['src/pages/Home.tsx'], /\+.*Выплаты/)
  // On a branch from before that the file has its old name.
  model = await site.call('git-switch', { branch: 'old' })
  assert.deepEqual(places(model), [['src/App.tsx', false], ['src/Page.tsx', false]])
  model = await site.call('git-switch', { branch: 'main' })
  assert.deepEqual(places(model), [['src/App.tsx', false], ['src/pages/Home.tsx', false]])
  assert.deepEqual(Object.keys(await site.diff()).sort(), ['src/App.tsx', 'src/pages/Home.tsx'])
})

test('за файлом едет всё, что о нём помнят: слова на языках, соседний набор правок и разговор с Claude', async (t) => {
  const script = "swap('Сегодня', 'Каждый день', 'src/Page.tsx'); say('Готово')"
  const site = await shared(t, Object.fromEntries(Object.entries({ ...WORDS, 'src/App.tsx': APP }).map(([file, text]) => [`site/${file}`, text])), { inside: 'site', plugins: [alias], script })
  await site.edit({ type: 'locale', space: 'locales', path: ['title'], locale: 'ru', value: 'Акции' })
  await site.ask('Другие слова')
  const other = (await site.call('model')).session
  await site.call('session-new', {})
  await site.edit({ type: 'text', id: site.by('h2'), index: 0, value: 'Подарки' })
  await site.call('apply', {})
  const inside = (all) => Object.fromEntries(Object.entries(all).map(([file, body]) => [`site/${file}`, body]))
  site.maria.push(inside({ ...goAway([['Платежи', 'Приходы']]), 'locales/ru.json': null, 'src/i18n/ru.json': WORDS['locales/ru.json'].replace('}', '  ,"more": "Ещё"\n}'), 'locales/uz.json': null, 'src/i18n/uz.json': WORDS['locales/uz.json'] }))

  let model = await site.update()
  assert.deepEqual([model.choice, model.git.behind, model.edits, model.written], [null, 0, [], ['src/pages/Home.tsx']])
  assert.match(site.read('src/pages/Home.tsx'), /Приходы[^]*Подарки/)
  await assert.rejects(site.call('undo', {}), /этот код изменили ещё раз/)

  model = await site.call('session-open', { id: other })
  assert.deepEqual(model.edits.map((e) => [e.type, e.file, e.stale]).sort(), [['locale', 'src/i18n/ru.json', false], ['patch', 'src/pages/Home.tsx', false]])
  assert.equal(model.tasks[0].element.split(':')[0], 'src/pages/Home.tsx')
  // The words are the same ones, and saying them anew goes on with that edit.
  model = await site.edit({ type: 'locale', space: 'src/i18n', path: ['title'], locale: 'ru', value: 'Скидки недели' })
  assert.deepEqual(model.edits.filter((e) => e.type === 'locale').map((e) => [e.space, e.value]), [['src/i18n', 'Скидки недели']])
  assert.match(Object.values(await site.diff()).join('\n'), /\+.*Каждый день[^]*\+.*Скидки недели|\+.*Скидки недели[^]*\+.*Каждый день/)
  model = await site.call('session-open', { id: model.sessions.find((s) => s.id !== other).id })
  model = await site.call('git-back', {})
  assert.equal(model.git.behind, 1)
  model = await site.call('session-open', { id: other })
  assert.deepEqual([model.edits.map((e) => e.file).sort(), model.tasks[0].element.split(':')[0]], [['locales/ru.json', 'src/Page.tsx'], 'src/Page.tsx'])
})

test('отправленное приняли одним коммитом, а файл потом назвали иначе', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD, 'src/App.tsx': APP }, { plugins: [alias] })
  const say = (value) => site.edit({ type: 'text', id: site.by('h1'), index: 0, value })
  await say('Выплаты')
  await site.edit({ type: 'text', id: site.by('h2'), index: 0, value: 'Акции' })
  await site.call('send-start', {})
  await site.until((m) => m.delivery && ['ready', 'failed'].includes(m.delivery.status))
  await site.call('send-go', { words: { branch: 'words', title: 'Слова' } })
  await site.until((m) => !m.delivery && m.sessions[0].status === 'sent')
  await say('Переводы')
  site.maria.git('fetch', '-q')
  site.maria.git('merge', '-q', '--squash', 'origin/words')
  site.maria.git('commit', '-qm', 'feat: words')
  site.maria.push(goAway([['Платежи', 'Выплаты'], ['Скидки', 'Акции'], ['Сегодня', 'Вчера']]))
  const model = await site.update()
  // What has come back is no edit any more, and what the person has made of it since then is theirs.
  assert.deepEqual([model.choice, model.git.behind, model.edits.map((e) => [e.file, e.stale, e.value])], [null, 0, [['src/pages/Home.tsx', false, 'Переводы']]])
  assert.match((await site.diff())['src/pages/Home.tsx'], /-.*Выплаты<\/h1>\n\+.*Переводы<\/h1>/)
})

test('страница, которая попросила файл посреди обновления или правки, получает его с правками', async (t) => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  // Other plugins of a project take their time, and so do its hooks.
  let slow = 0
  const late = { name: 'late', transform: async (_, id) => void (slow && id.includes('Page.tsx') && (await wait(slow))) }
  const site = await shared(t, { 'src/Page.tsx': PAGE, 'src/Card.tsx': CARD }, { plugins: [late] })
  fs.writeFileSync(path.join(site.root, '.git/hooks/post-merge'), '#!/bin/sh\nsleep 0.5\n', { mode: 0o755 })
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Выплаты' })
  site.maria.push({ 'src/Page.tsx': [['Платежи', 'Приходы'], ['Сегодня', 'Вчера']] })
  assert.equal((await site.update()).choice.disputes.length, 1)
  // While git puts a file, there is none for a moment.
  const isHere = () => {
    try {
      return site.read('src/Page.tsx').includes('Приходы')
    } catch {
      return false
    }
  }
  const asked = (async () => {
    while (!isHere()) await wait(1)
    return site.page('src/Page.tsx')
  })()
  const updated = site.decide()
  assert.match(await asked, /Выплаты[^]*Вчера/)
  assert.deepEqual((await updated).edits.map((e) => [e.value, e.stale]), [['Выплаты', false]])
  assert.match(await site.page('src/Page.tsx'), /Выплаты[^]*Вчера/)

  // An edit that comes while the page still waits for the one before.
  slow = 300
  await site.edit({ type: 'text', id: site.by('h1'), index: 0, value: 'Переводы' })
  const first = site.page('src/Page.tsx')
  await wait(100)
  await site.edit({ type: 'text', id: site.by('h2'), index: 0, value: 'Акции' })
  assert.match(await site.page('src/Page.tsx'), /Переводы[^]*Акции/)
  await first
})

test('картинка, рядом с которой в коде поменяли коллеги, остаётся картинкой, и лёгкая тоже', async (t) => {
  const page = `const TEAS = [
  { photo: '/tea.png', title: 'Чай' },
]

export function Page() {
  return <main>{TEAS.map((tea) => <img key={tea.title} src={tea.photo} alt={tea.title} />)}</main>
}
`
  const files = { 'src/Page.tsx': page, 'src/tea.css': ".tea {\n  color: red;\n  background: url('/tea.png');\n}\n", 'public/tea.png': png(1) }
  const site = await shared(t, files)
  const keep = async (bytes) => (await site.call('picture-keep', { data: bytes.toString('base64') })).kept
  await site.edit({ type: 'picture', src: '/tea.png', ids: [site.by('img')], name: 'чашка.png', kept: await keep(png(2)), width: 8, height: 8 })
  site.maria.push({ 'src/Page.tsx': [["title: 'Чай'", "title: 'Чай с мятой'"]] })
  let model = await site.update()
  const told = () => model.edits.filter((e) => !e.quiet).map((e) => [e.type, e.stale, e.picture?.file, e.picture?.light])
  assert.deepEqual([model.choice, told()], [null, [['patch', false, 'public/chashka.png', undefined]]])
  assert.match(await site.page('src/Page.tsx'), /"\/chashka.png",\s+title: "Чай с мятой"/)

  await site.call('undo', {})
  await site.call('picture-lighten', { pictures: [{ src: '/tea.png', kept: await keep(png(3)) }], title: 'Картинка легче' })
  site.maria.push({ 'src/Page.tsx': [["title: 'Чай с мятой'", "title: 'Мята'"]], 'src/tea.css': [['color: red', 'color: green']] })
  model = await site.update()
  assert.deepEqual([model.choice, told()], [null, [['patch', false, 'public/tea-2.png', true]]])
  assert.match(await site.page('src/Page.tsx'), /"\/tea-2.png",\s+title: "Мята"/)
  assert.match((await site.diff())['src/tea.css'], /^-.*'\/tea\.png'.*\n\+.*'\/tea-2\.png'.*$/)
  assert.match(site.read('src/tea.css'), /green/)
})

test('слова, которые человек меняет ещё раз после обновления, меняются там же, а такие же слова коллеги остаются', async (t) => {
  const site = await shared(t, { 'src/Page.tsx': HERO, 'src/nav.ts': "export const NAV = [\n  { label: 'Войти', to: '/a' },\n  { label: 'Счета', to: '/b' },\n  { label: 'Войти', to: '/c' },\n]\n" })
  const say = (index, was, value) => site.edit({ type: 'literal', file: 'src/nav.ts', index, was, value })
  await say(1, 'Войти', 'Вход')
  site.maria.push({ 'src/nav.ts': [['= [\n', "= [\n  { label: 'Вход', to: '/' },\n"], ["to: '/c'", "to: '/d'"]] })
  await site.update()
  const once = await say(1, 'Вход', 'Вход в кабинет')
  assert.deepEqual(once.edits.map((e) => e.literal.value), ['Вход в кабинет'], 'это та же правка')
  await say(0, 'Вход', 'Начало')
  await site.call('apply', {})
  assert.deepEqual(site.read('src/nav.ts').match(/'[^']+'/g), ["'Начало'", "'/'", "'Войти'", "'/a'", "'Счета'", "'/b'", "'Вход в кабинет'", "'/d'"])
})

test('спор в справке показан словами, под своим заголовком, а новое в одном месте остаётся у обоих', async (t) => {
  const help = '---\ntitle: Помощь\n---\nКоротко о **главном**.\n\n## Вход\n\nОткройте [сайт](/login). Нажмите **Войти**, и всё готово.\n'
  const theme = '@theme {\n  --color-primary: #123456;\n}\n'
  const site = await shared(t, { 'src/Page.tsx': HERO, 'src/help.md': help, 'src/index.css': theme })
  site.put('src/help.md', help.replace('Войти', 'Вход').replace('Коротко', 'Кратко').replace('[сайт]', '[страницу]'))
  site.put('src/index.css', theme.replace('456;\n', '456;\n  --color-mine: #111;\n'))
  site.git('commit', '-qam', 'docs: понятнее')
  site.maria.push({ 'src/help.md': [['**Войти**', '**Отправить**'], ['о **главном**', 'обо **всём**']], 'src/index.css': [['456;\n', '456;\n  --color-maria: #222;\n']] }, 'docs: иначе')
  let { choice } = await site.update()
  assert.deepEqual(choice.disputes.map((d) => [d.kind, d.line, d.thing, d.base?.said, d.mine.said, d.theirs.said]), [
    ['lines', 4, 'Помощь', 'Коротко о главном.', 'Кратко о главном.', 'Коротко обо всём.'],
    ['lines', 8, 'Вход', 'Нажмите Войти, и всё готово.', 'Нажмите Вход, и всё готово.', 'Нажмите Отправить, и всё готово.'],
    ['added', 3, undefined, undefined, undefined, undefined],
  ])
  assert.deepEqual([choice.disputes[1].mine.code, choice.disputes[2].side], ['Нажмите **Вход**, и всё готово.', 'both'])
  await site.choose({ [choice.disputes[0].key]: 'theirs' })
  ;({ choice } = await site.decide())
  assert.equal(choice, null)
  assert.match(site.read('src/help.md'), /^Коротко обо \*\*всём\*\*\.\n\n## Вход\n\nОткройте \[страницу\]\(\/login\)\. Нажмите \*\*Вход\*\*, и всё готово\.$/m)
  assert.equal(site.read('src/index.css'), theme.replace('456;\n', '456;\n  --color-maria: #222;\n  --color-mine: #111;\n'))
})
