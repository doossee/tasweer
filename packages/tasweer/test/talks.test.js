import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { createServer } from 'vite'
import tasweer from '../src/plugin.js'
import { adopt } from '../src/tasks.js'

const temp = (name) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `tasweer-${name}-`)))
const PAGE = `export function Page() {
  return (
    <main className="p-4">
      <h1 className="text-xl">Платежи</h1>
      <p>Сегодня</p>
    </main>
  )
}
`

/**
 * A project with the editor's server and a stand-in for Claude Code. `script` is run in the copy with
 * what Claude was told in "text" and its options in "args", and answers with say(message).
 */
async function open(script, { inside = '', files = {} } = {}) {
  const top = temp('talk')
  const root = path.join(top, inside)
  const put = (name, text, at = root) => {
    fs.mkdirSync(path.dirname(path.join(at, name)), { recursive: true })
    fs.writeFileSync(path.join(at, name), text)
  }
  put('src/Page.tsx', PAGE)
  put('package.json', '{"type":"module"}')
  for (const [name, text] of Object.entries(files)) put(name, text, top)
  const bin = path.join(temp('bin'), 'claude')
  const log = path.join(path.dirname(bin), 'log.jsonl')
  fs.writeFileSync(
    bin,
    `#!/usr/bin/env node
import('node:fs').then(async ({ default: fs }) => {
  const args = process.argv.slice(2)
  const text = fs.readFileSync(0, 'utf8')
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  const print = (m) => console.log(JSON.stringify(m))
  const swap = (from, to, file = 'src/Page.tsx') => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(from, to))
  const say = (result) => print({ type: 'result', subtype: 'success', is_error: false, result })
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, text, cwd: process.cwd() }) + '\\n')
  ${script}
})
`,
    { mode: 0o755 }
  )
  const was = process.env.TASWEER_CLAUDE
  process.env.TASWEER_CLAUDE = bin
  process.env.TASWEER_OFFLINE = '1'
  const server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: [tasweer({}, true)], server: { port: 0, host: '127.0.0.1' }, optimizeDeps: { noDiscovery: true } })
  await server.listen()
  const url = `http://127.0.0.1:${server.httpServer.address().port}`
  const call = async (name, body) => {
    const res = await fetch(`${url}/__tasweer/${name}`, body && { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body: JSON.stringify(body) })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error)
    return data
  }
  /** The model once it is as wanted. */
  const until = async (wanted) => {
    for (let i = 0; i < 100; i++) {
      const model = await call('model')
      if (wanted(model)) return model
      await new Promise((done) => setTimeout(done, 40))
    }
    throw new Error(`Не дождались: ${JSON.stringify((await call('model')).tasks)}`)
  }
  const model = await call('model')
  const id = (tag) => Object.values(model.elements).find((e) => e.tag === tag).id
  return {
    root, call, until, id,
    told: () => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)),
    async close() {
      await server.close()
      if (was === undefined) delete process.env.TASWEER_CLAUDE
      else process.env.TASWEER_CLAUDE = was
    },
  }
}
const idle = (m) => m.tasks.length > 0 && m.tasks.every((t) => !['running', 'waiting'].includes(t.status))
const places = (m) => m.tasks[0].turns.map((t) => t.place)

test('сделанное Claude сразу на странице, снимается, возвращается и пишется в файлы', async () => {
  const site = await open(`
    print({ type: 'system', subtype: 'init', session_id: 'talk-1' })
    if (text.includes('крупнее')) swap('text-xl', 'text-3xl')
    if (text.includes('жирнее')) swap('text-3xl', 'text-3xl font-bold')
    say(text.includes('жирнее') ? 'Сделал жирнее.' : 'Сделал крупнее.')`)
  try {
    await site.call('task-new', { id: site.id('h1'), text: 'Сделай крупнее', label: 'Заголовок' })
    let model = await site.until(idle)
    const [task] = model.tasks
    assert.deepEqual([task.status, places(model), model.edits.length], ['done', ['page'], 1])
    assert.match(model.elements[site.id('h1')].className.classes, /text-3xl/)
    assert.match(fs.readFileSync(path.join(site.root, 'src/Page.tsx'), 'utf8'), /text-xl/, 'файлы ещё не тронуты')

    // The talk goes on from what is on the page, and Claude is asked in the same conversation.
    await site.call('task-more', { id: task.id, text: 'И жирнее' })
    model = await site.until((m) => idle(m) && m.tasks[0].turns[1]?.answer)
    assert.deepEqual([places(model), model.edits.length], [['page', 'page'], 2])
    assert.match(model.elements[site.id('h1')].className.classes, /text-3xl font-bold/)
    const [first, second] = site.told()
    assert.ok(!first.args.includes('--resume'))
    assert.equal(second.args[second.args.indexOf('--resume') + 1], 'talk-1')
    assert.equal(second.cwd, first.cwd, 'Claude Code находит разговор по папке')
    assert.match(second.text, /Эта правка сейчас на странице/)
    assert.deepEqual((await site.call('task-code', { id: task.id, turn: 1 })).files.map((f) => f.file), ['src/Page.tsx'])

    model = await site.call('task-hide', { id: task.id, turn: 1 })
    assert.deepEqual(places(model), ['page', 'off'])
    assert.doesNotMatch(model.elements[site.id('h1')].className.classes, /font-bold/)
    model = await site.call('task-show', { id: task.id, turn: 1 })
    assert.deepEqual(places(model), ['page', 'page'])

    assert.deepEqual(places(await site.call('apply', {})), ['files', 'files'])
    assert.match(fs.readFileSync(path.join(site.root, 'src/Page.tsx'), 'utf8'), /text-3xl font-bold/)
    assert.deepEqual(places(await site.call('undo', {})), ['page', 'page'])
    assert.deepEqual(places(await site.call('undo', {})), ['page', 'off'])
  } finally {
    await site.close()
  }
})

test('потерянный разговор и старый Claude Code не мешают: история пересказывается', async () => {
  const site = await open(`
    if (args.includes('--include-partial-messages')) { console.error("error: unknown option '--include-partial-messages'"); process.exit(1) }
    if (args.includes('--resume')) { console.error('No conversation found with session ID: x'); print({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['No conversation found'] }); process.exit(1) }
    print({ type: 'system', subtype: 'init', session_id: 'x' })
    say(text.includes('А почему?') ? 'Потому что так задумано.' : 'Это заголовок страницы.')`)
  try {
    await site.call('task-new', { id: site.id('h1'), text: 'Что это?', label: 'Заголовок' })
    const { tasks: [task] } = await site.until(idle)
    assert.deepEqual([task.status, task.turns[0].answer, task.turns[0].place], ['answered', 'Это заголовок страницы.', null])
    await site.call('task-more', { id: task.id, text: 'А почему?' })
    const model = await site.until((m) => idle(m) && m.tasks[0].turns[1]?.answer)
    assert.equal(model.tasks[0].turns[1].answer, 'Потому что так задумано.')
    const { text, args } = site.told().at(-1)
    assert.ok(!args.includes('--resume'))
    assert.match(text, /Ваш разговор до этого:\n\nЧеловек: Что это\?\nТы: Это заголовок страницы\./)

    // About another element Claude knows what has been asked before.
    await site.call('task-new', { id: site.id('p'), text: 'А это?', label: 'Подпись' })
    await site.until((m) => idle(m) && m.tasks.length === 2)
    assert.match(site.told().at(-1).text, /Недавно человек просил и о другом:\n- Заголовок: «А почему\?»/)
  } finally {
    await site.close()
  }
})

test('сообщение во время работы дожидается ответа, остановка ничего не ломает', async () => {
  const site = await open(`
    await wait(250)
    const second = text.includes('оттенок')
    second ? swap('Платежи</h1>', 'Оплаты</h1>') : swap('text-xl', 'text-2xl')
    print({ type: 'system', subtype: 'init', session_id: 'q' })
    say(second ? 'Второе.' : 'Первое.')`)
  try {
    const { tasks: [{ id }] } = await site.call('task-new', { id: site.id('h1'), text: 'Размер', label: 'Заголовок' })
    await site.until((m) => m.tasks[0].step === 'Думает')
    await site.call('task-more', { id, text: 'И оттенок' })
    let model = await site.until((m) => idle(m) && m.tasks[0].turns[1].answer)
    assert.deepEqual(model.tasks[0].turns.map((t) => t.answer), ['Первое.', 'Второе.'])
    assert.equal(site.told().length, 2)

    // Stopped and asked again at once: the runs do not step on each other.
    await site.call('task-more', { id, text: 'Ещё раз оттенок' })
    await site.until((m) => m.tasks[0].status === 'running')
    model = await site.call('task-stop', { id })
    assert.deepEqual([model.tasks[0].status, model.tasks[0].problem], ['failed', 'Остановлено.'])
    await site.call('task-more', { id })
    model = await site.until(idle)
    assert.equal(model.tasks[0].turns.length, 3)
    assert.equal(model.tasks[0].turns[2].answer, 'Второе.')
  } finally {
    await site.close()
  }
})

test('первый готовый вариант показывается сам, следующий только по выбору', async () => {
  const site = await open(`
    const n = Number(text.match(/вариант (\\d)/)?.[1] ?? 0)
    await wait(n * 150)
    if (text.includes('Больше')) swap('text-' + (n + 1) + 'xl', 'text-6xl')
    else swap('text-xl', 'text-' + (n + 1) + 'xl')
    print({ type: 'system', subtype: 'init', session_id: 'v' + n })
    say('Вариант ' + n)`)
  const size = (m) => m.elements[site.id('h1')].className.classes
  try {
    const { tasks } = await site.call('task-new', { id: site.id('h1'), text: '', label: 'Заголовок', variants: true })
    const { group } = tasks[0]
    let model = await site.until((m) => m.edits.length > 0)
    assert.match(size(model), /text-2xl/)
    model = await site.until((m) => m.tasks.every((t) => t.status === 'review'))
    assert.match(size(model), /text-2xl/, 'остальные ждут, пока их выберут')
    model = await site.call('variant-try', { group, id: tasks[1].id })
    assert.match(size(model), /text-3xl/)
    assert.equal(model.edits.length, 1)

    // A variant can be improved before it is chosen, and stays one step.
    await site.call('task-more', { id: tasks[1].id, text: 'Больше' })
    model = await site.until((m) => /text-6xl/.test(size(m)))
    assert.equal(model.edits.length, 1)

    model = await site.call('variant-keep', { group })
    assert.equal(model.kept, tasks[1].id)
    assert.deepEqual(model.tasks.map((t) => [t.id, t.group, t.status]), [[tasks[1].id, null, 'done']])
    assert.deepEqual(places(model), [null, 'page'])
  } finally {
    await site.close()
  }
})

test('ответ приходит в свой набор правок, даже если открыт другой', async () => {
  const site = await open(`await wait(300); swap('text-xl', 'text-4xl'); say('Готово')`)
  try {
    const first = await site.call('task-new', { id: site.id('h1'), text: 'Крупнее', label: 'Заголовок' })
    await site.call('session-new', { name: 'Другое' })
    await site.until((m) => m.sessions.every((s) => !s.working))
    let model = await site.call('model')
    assert.equal(model.edits.length, 0)
    model = await site.call('session-open', { id: first.session })
    assert.deepEqual([places(model), model.edits.length, model.canUndo], [['page'], 1, true])
    assert.match(model.elements[site.id('h1')].className.classes, /text-4xl/)
  } finally {
    await site.close()
  }
})

test('место изменилось, пока Claude работал: правка не теряется молча', async () => {
  const site = await open(`await wait(400); swap('text-xl', 'text-4xl'); say('Готово')`)
  try {
    await site.call('task-new', { id: site.id('h1'), text: 'Крупнее', label: 'Заголовок' })
    await site.until((m) => m.tasks[0].step === 'Думает')
    await site.call('edit', { edit: { type: 'remove', id: site.id('h1'), name: 'Заголовок' } })
    const model = await site.until(idle)
    assert.equal(model.tasks[0].status, 'failed')
    assert.match(model.tasks[0].problem, /изменилось/)
    assert.equal(model.edits.length, 1)
  } finally {
    await site.close()
  }
})

test('в общем репозитории Claude знает правила сверху, но не чужой код и не хуки', async () => {
  const site = await open(
    `const list = []
    const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) e.isDirectory() ? walk(dir + '/' + e.name) : list.push(dir + '/' + e.name) }
    walk('../..')
    say(list.sort().join(' '))`,
    {
      inside: 'apps/web',
      files: {
        'CLAUDE.md': 'Правила. @docs/ui.md и @.env',
        'docs/ui.md': 'Кнопки',
        'docs/other.md': 'Не нужно',
        '.env': 'SECRET=1',
        '.claude/rules/texts.md': 'Тексты',
        '.claude/settings.json': '{}',
        'apps/web/.claude/settings.json': '{}',
        'apps/web/CLAUDE.md': 'Правила приложения',
        'apps/api/index.js': '',
      },
    }
  )
  try {
    execFileSync('git', ['init', '-q'], { cwd: path.join(site.root, '../..') })
    await site.call('task-new', { id: site.id('h1'), text: 'Что?', label: 'Заголовок' })
    const { tasks: [task] } = await site.until(idle)
    assert.deepEqual(task.turns[0].answer.split(' '), ['../../.claude/rules/texts.md', '../../CLAUDE.md', '../../apps/web/CLAUDE.md', '../../apps/web/package.json', '../../apps/web/src/Page.tsx', '../../docs/ui.md'])
  } finally {
    await site.close()
  }
})

test('задачи прежних версий открываются как разговоры', () => {
  const old = { id: 'a', label: 'Карточка', text: 'Лучше', more: ['Ещё'], pictures: [['1.png']], answer: 'Сделал', changes: [{ file: 'a.tsx', before: 'a\n', after: 'b\n' }], status: 'review' }
  const { turns, status, ...rest } = adopt(old)
  assert.equal(status, 'done')
  assert.deepEqual(turns.map((t) => [t.text, t.pictures, t.answer, t.patches.length]), [['Лучше', ['1.png'], '', 0], ['Ещё', [], 'Сделал', 1]])
  assert.deepEqual(Object.keys(rest).sort(), ['id', 'label', 'problem'])
  assert.equal(adopt({ ...old, group: 'g' }).status, 'review')
  assert.equal(adopt({ ...old, status: 'running' }).status, 'failed')
  const failed = adopt({ ...old, status: 'failed', answer: 'Нужно войти', changes: [] })
  assert.deepEqual([failed.problem, failed.turns[1].answer], ['Нужно войти', ''])
})
