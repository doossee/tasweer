import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { colleague, open } from './site.js'

Object.assign(process.env, { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' })

/** The project's check does not like a word, and Claude knows a better one when it is asked again. */
const CLAUDE = `
  const data = (d) => print({ type: 'result', subtype: 'success', is_error: false, result: '', structured_output: d })
  if (text.includes('название ветки')) data({ branch: 'fix/title', title: 'fix: the title', description: 'About it\\n\\n{{checks}}' })
  else if (text.includes('замечания')) data({ findings: [] })
  else if (text.includes('слово плохо') && text.includes('Нечего менять')) { swap('плохо', 'хорошо'); say('Поменял слово.') }
  else say('Нечего менять.')`
const CHECK = `const text = require('fs').readFileSync('src/Page.tsx', 'utf8'); if (text.includes('плохо')) { console.log('слово плохо'); process.exit(1) }`
const files = { 'package.json': JSON.stringify({ type: 'module', scripts: { check: 'node check.cjs' } }), 'check.cjs': CHECK, '.gitignore': '.tasweer\n' }
const over = (m) => m.delivery && ['ready', 'failed'].includes(m.delivery.status) && !m.delivery.fixing

test('правки проверяются, Claude исправляет найденное, а после приёма они уходят из набора', async () => {
  const site = await open(CLAUDE, { files, shared: true })
  const word = (value) => site.call('edit', { edit: { type: 'text', id: site.id('h1'), index: 0, value } })
  try {
    // Written into the file first and edited more after that.
    const [{ uid }] = (await word('Приходы')).edits
    // What is in the files keeps the words it had as an edit.
    let model = await site.call('apply', { said: { [uid]: { text: 'Текст: Приходы', about: 'h1' } } })
    assert.deepEqual([model.edits.length, model.sessions[0].status, model.told], [0, 'applied', [{ uid, file: 'src/Page.tsx', text: 'Текст: Приходы', about: 'h1' }]])
    model = await word('Это плохо')
    assert.deepEqual([model.git.server, model.told.length], [true, 1])
    await site.call('send-start', {})
    model = await site.until(over)
    assert.equal(model.delivery.passed, false, JSON.stringify(model.delivery))
    assert.deepEqual(model.delivery.steps.filter((s) => s.status === 'failed').map((s) => s.label), ['Проверки проекта'])
    assert.match((await site.call('send-log', { id: model.delivery.steps.find((s) => s.status === 'failed').id })).log, /слово плохо/)

    // What the person has typed meanwhile stays, and what the checks say in it is new each time.
    const quote = '\n\n```\n$ npm run check\nслово плохо\n```'
    assert.equal(model.delivery.body, `About it${quote}`)
    await site.call('send-words', { words: { title: 'Моё', body: `О правке${quote}\nИ ещё` } })
    const fix = () => site.call('send-fix', { where: { page: '/', width: 1280, within: [] } })
    await fix()
    model = await site.until(over)
    assert.deepEqual([model.tasks[0].status, model.delivery.passed], ['answered', false])
    await fix()
    model = await site.until((m) => over(m) && m.delivery.passed)
    assert.deepEqual([model.tasks[0].label, model.tasks[0].element, model.edits.length], ['Проверки', null, 2])
    const { branch, title, body, outdated } = model.delivery
    assert.deepEqual([branch, title, body, outdated], ['fix/title', 'Моё', 'О правке\n\n```\n$ npm run check\n```\nИ ещё', false])

    // It goes by itself when the person has allowed that, and the folder is as it was.
    await site.call('send-stop', {})
    await site.call('send-start', { auto: true })
    model = await site.until((m) => m.sessions[0].sent)
    assert.deepEqual([model.delivery, model.sessions[0].status, model.edits.length], [null, 'sent', 2])
    assert.match(fs.readFileSync(path.join(site.root, 'src/Page.tsx'), 'utf8'), /Приходы/)
    assert.match(site.git('show', 'refs/remotes/origin/fix/title:src/Page.tsx'), /Это хорошо/)

    // What goes into the files after that has not been sent.
    await word('Новое')
    assert.equal((await site.call('apply', {})).sessions[0].status, 'applied')
    await site.call('undo', {})
    model = await site.call('undo', {})
    assert.deepEqual([model.sessions[0].status, model.told.length], ['sent', 1])
    // The same edits that were sent may go there.
    assert.equal((await site.call('apply', {})).sessions[0].status, 'sent')
    await site.call('undo', {})

    // Accepted: the update brings the edits with the code, and nothing of them is left here.
    site.git('push', '-q', 'origin', 'refs/remotes/origin/fix/title:refs/heads/main')
    const order = []
    const ask = (name, body) => site.call(name, body).then((answer) => (order.push(name), answer))
    // Whoever asks meanwhile whether the project is open does not wait.
    ;[model] = await Promise.all([ask('git-update', {}), ask('ping')])
    assert.deepEqual(order, ['ping', 'git-update'])
    assert.deepEqual([model.clash, model.edits.length, model.written, model.git.behind, model.sessions[0].status], [[], 0, [], 0, 'merged'])
    assert.match(fs.readFileSync(path.join(site.root, 'src/Page.tsx'), 'utf8'), /Это хорошо/)
    assert.equal(site.git('status', '--porcelain', '--untracked-files=no'), '')
  } finally {
    await site.close()
  }
})

test('правки остаются в наборе, пока их нет в ветке, для которой они', async () => {
  const site = await open(CLAUDE, { files: { ...files, 'src/Other.tsx': 'export const Other = () => (\n  <section>\n    <b>Один</b>\n    <p>Между</p>\n    <i>Два</i>\n  </section>\n)\n' }, shared: true })
  const other = path.join(site.root, 'src/Other.tsx')
  const word = async (tag, value) => {
    const { elements } = await site.call('model')
    return site.call('edit', { edit: { type: 'text', id: Object.values(elements).find((e) => e.tag === tag).id, index: 0, value } })
  }
  const send = async () => {
    await site.call('send-start', { auto: true })
    return site.until((m) => !m.delivery)
  }
  const values = (m) => m.edits.map((e) => e.value)
  try {
    await word('h1', 'Приходы')
    assert.deepEqual(values(await send()), ['Приходы'])
    // The person looks at the branch that was sent and comes back.
    await site.call('git-switch', { branch: 'fix/title' })
    assert.deepEqual(values(await site.call('git-switch', { branch: 'main' })), ['Приходы'])
    await word('b', 'Важная')
    fs.writeFileSync(other, fs.readFileSync(other, 'utf8').replace('<b>Один</b>', '<u>Не то</u>'))
    await word('i', 'Три')
    let model = await send()
    assert.deepEqual(model.edits.map((e) => [e.value, e.stale]), [['Приходы', false], ['Важная', true], ['Три', false]])
    assert.match(site.git('show', 'refs/remotes/origin/fix/title:src/Page.tsx'), /Приходы/)
    // Accepted. The edit that was not sent waits on.
    site.git('checkout', '-q', '--', 'src/Other.tsx')
    site.git('push', '-q', 'origin', 'refs/remotes/origin/fix/title:refs/heads/main')
    model = await site.call('git-update', {})
    assert.deepEqual([model.clash, values(model), model.sessions[0].status], [[], ['Важная'], 'draft'])
    // In the branch of a task the folder gets the commit at once, whatever that branch was made from. What a hook refuses waits for a press that says so.
    site.git('switch', '-qc', 'feat/x', 'origin/main')
    fs.writeFileSync(path.join(site.root, '.git/hooks/pre-push'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    await site.call('send-start', { auto: true })
    for (const anyway of [false, true]) {
      await site.until((m) => over(m) && m.delivery.refused)
      await site.call('send-go', { anyway })
    }
    model = await site.until((m) => !m.delivery && !m.edits.length)
    assert.equal(site.git('log', '-1', '--format=%s', 'refs/heads/feat/x'), 'fix: the title')
    assert.match(fs.readFileSync(other, 'utf8'), /<b>Важная<\/b>/)
  } finally {
    await site.close()
  }
})

test('вместе с чем-то ещё правки ждут нажатия, а незаконченное остаётся в папке', async () => {
  const site = await open(CLAUDE, { files, shared: true })
  const page = path.join(site.root, 'src/Page.tsx')
  try {
    fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('</main>', '  <i>не для коллег</i>\n    </main>'))
    await site.call('edit', { edit: { type: 'text', id: site.id('h1'), index: 0, value: 'Приходы' } })
    await site.call('apply', {})
    await site.call('send-start', { auto: true })
    let model = await site.until(over)
    assert.deepEqual([model.delivery.passed, model.delivery.mixed, model.sessions[0].sent], [true, ['src/Page.tsx'], null])
    // As an edit it can be told apart from the rest of the file. A commit that nobody has seen waits too.
    await site.call('undo', {})
    site.git('commit', '-q', '--allow-empty', '-m', 'mine')
    await site.call('send-start', { auto: true })
    model = await site.until(over)
    assert.deepEqual([model.delivery.passed, model.delivery.mixed, model.delivery.extra, model.sessions[0].sent], [true, [], 1, null])
    // The disk is full, and that does not end the server.
    const full = path.join(site.root, '.tasweer/sessions.json.tmp')
    fs.mkdirSync(full)
    await site.call('send-go', {})
    await site.until((m) => m.sessions[0].sent)
    fs.rmdirSync(full)
    const there = site.git('show', 'refs/remotes/origin/fix/title:src/Page.tsx')
    assert.deepEqual([/Приходы/.test(there), /не для коллег/.test(there)], [true, false])
    site.git('push', '-q', 'origin', 'refs/remotes/origin/fix/title:refs/heads/main')
    model = await site.call('git-update', {})
    assert.deepEqual([model.clash, model.edits.length], [[], 0])
    assert.match(fs.readFileSync(page, 'utf8'), /Приходы[\s\S]*не для коллег/)
  } finally {
    await site.close()
  }
})

test('запрос, который уже не сольётся, оживает: обновить ветку, выбрать и отправить ещё раз', async () => {
  const site = await open(CLAUDE, { files, shared: true })
  const maria = colleague(site)
  const word = async (value) => site.call('edit', { edit: { type: 'text', id: Object.values((await site.call('model')).elements).find((e) => e.tag === 'h1').id, index: 0, value } })
  const send = async () => {
    await site.call('send-start', { auto: true })
    return site.until((m) => !m.delivery)
  }
  const told = ({ sessions: [{ status, sent }], edits }) => [status, sent.needs, edits.map((e) => e.value)]
  const there = () => site.git('show', 'refs/remotes/origin/fix/title:src/Page.tsx').match(/<h1[^>]*>(.*)<\/h1>/)[1]
  try {
    await word('Приходы')
    assert.deepEqual(told(await send()), ['sent', null, ['Приходы']])
    // What others do elsewhere moves the edits, and there is nothing new to send because of that.
    maria.push({ 'src/Page.tsx': [['export function', '// О странице\nexport function']] })
    site.git('fetch', '-q')
    assert.deepEqual(told(await site.call('git-update', {})), ['sent', null, ['Приходы']])
    maria.push({ 'src/Page.tsx': [['Платежи', 'Сводка']] })
    site.git('fetch', '-q')
    let model = await site.call('git-update', {})
    assert.deepEqual([told(model), model.choice.disputes.length], [['sent', null, ['Приходы']], 1])
    model = await site.call('decide', {})
    assert.deepEqual(told(model), ['sent', 'sending', ['Приходы']])
    assert.deepEqual([told(await send()), there()], [['sent', null, ['Приходы']], 'Приходы'])
    assert.equal(site.git('merge-base', 'refs/remotes/origin/main', 'refs/remotes/origin/fix/title'), site.git('rev-parse', 'refs/remotes/origin/main'))
    // Now the word of the colleague is better, and nothing is left to send but that.
    maria.push({ 'src/Page.tsx': [['Сводка', 'Обзор']] })
    site.git('fetch', '-q')
    model = await site.call('git-update', {})
    await site.call('choose', { choices: { [model.choice.disputes[0].key]: 'theirs' } })
    assert.deepEqual(told(await site.call('decide', {})), ['empty', 'sending', []])
    model = await send()
    assert.deepEqual([told(model), model.sessions[0].sent.held, there()], [['empty', null, []], 0, 'Сводка'])
  } finally {
    await site.close()
  }
})

test('о принятых правках редактор узнаёт сам, даже если в папке от этого ничего не поменялось', async () => {
  const site = await open(CLAUDE, { files, shared: true })
  const maria = colleague(site)
  const closing = new AbortController()
  let heard = ''
  try {
    site.git('switch', '-qc', 'feat/x', 'origin/main')
    await site.call('edit', { edit: { type: 'text', id: site.id('h1'), index: 0, value: 'Приходы' } })
    await site.call('send-start', { auto: true })
    assert.equal((await site.until((m) => m.sessions[0].sent && !m.delivery)).sessions[0].sent.merged, false)
    const events = await fetch(`${site.url}/__tasweer/events`, { signal: closing.signal })
    ;(async () => { for await (const piece of events.body) heard += Buffer.from(piece) })().catch(() => {})
    // They take the branch as it is, so nobody is behind anybody.
    maria.git('fetch', '-q')
    maria.git('push', '-q', 'origin', 'origin/feat/x:main')
    await site.call('git-look', {})
    for (let i = 0; i < 100 && !heard.includes('event: message'); i++) await new Promise((done) => setTimeout(done, 20))
    assert.match(heard, /event: message/)
    const { git, sessions } = await site.call('model')
    assert.deepEqual([git.base.fresh, sessions[0].status], [0, 'merged'])
  } finally {
    closing.abort()
    await site.close()
  }
})

test('в ветке задачи новое из основной берут там же, и она знает, когда её приняли', async () => {
  const site = await open(CLAUDE, { files, shared: true })
  const maria = colleague(site)
  const word = async (value) => site.call('edit', { edit: { type: 'text', id: Object.values((await site.call('model')).elements).find((e) => e.tag === 'h1').id, index: 0, value } })
  const send = async () => {
    await site.call('send-start', { auto: true })
    return site.until((m) => !m.delivery)
  }
  const told = ({ sessions: [{ status, sent }], edits, git }) => [status, sent.merged, sent.needs, sent.held, edits.length, git.base.fresh]
  const page = () => fs.readFileSync(path.join(site.root, 'src/Page.tsx'), 'utf8').match(/<h1[^>]*>(.*)<\/h1>/)[1]
  const look = async () => {
    site.git('fetch', '-q')
    // Nothing is new in the branch itself, but Tasweer looks around.
    return site.call('git-update', {})
  }
  try {
    assert.equal((await site.call('model')).git.base, null)
    site.git('switch', '-qc', 'feat/x', 'origin/main')
    await word('Приходы')
    assert.deepEqual([told(await send()), page()], [['sent', false, null, 1, 0, 0], 'Приходы'])
    maria.push({ 'src/Page.tsx': [['Платежи', 'Сводка'], ['Сегодня', 'Вчера']] })
    let model = await look()
    assert.deepEqual([told(model), model.git.base], [['sent', false, 'update', 1, 0, 1], { name: 'main', fresh: 1, over: false }])
    model = await site.call('git-update', { from: 'main' })
    assert.deepEqual([model.choice.from, model.choice.disputes.map((d) => [d.mine.said, d.theirs.said, d.who.name]), page()], ['main', [['Приходы', 'Сводка', 'Мария Петрова']], 'Приходы'])
    // Put off and begun anew, it is the same question.
    await site.call('choose', {})
    await site.call('git-update', { from: 'main' })
    model = await site.call('decide', {})
    assert.deepEqual([told(model), model.choice, model.git.back, page()], [['sent', false, 'sending', 1, 0, 0], null, true, 'Приходы'])
    assert.match(fs.readFileSync(path.join(site.root, 'src/Page.tsx'), 'utf8'), /Вчера/)
    // It can be taken back, and done again.
    assert.deepEqual([told(await site.call('git-back', {})), page()], [['sent', false, 'update', 1, 0, 1], 'Приходы'])
    await site.call('git-update', { from: 'main' })
    await site.call('decide', {})
    assert.deepEqual(told(await send()), ['sent', false, null, 1, 0, 0])
    assert.equal(site.git('rev-parse', 'refs/remotes/origin/feat/x'), site.git('rev-parse', 'HEAD'))
    // The colleagues take it as one commit of their own.
    maria.push({ 'src/Page.tsx': [['Сводка', 'Приходы']] })
    assert.deepEqual(told(await look()), ['merged', true, null, 1, 0, 1])
    await assert.rejects(site.call('git-update', { from: 'nowhere' }), /Ветки nowhere на сервере нет/)
    // Nothing is left to do in this one, and main opens as it is by now.
    model = await site.call('model')
    assert.equal(model.git.base.over, true)
    model = await site.call('git-switch', { branch: 'main' })
    assert.deepEqual([model.git.branch, model.git.behind, page(), model.edits.length], ['main', 0, 'Приходы', 0])
  } finally {
    await site.close()
  }
})
