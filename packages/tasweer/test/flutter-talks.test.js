import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { BuildError } from '../src/errors.js'
import { unbuilt } from '../src/flutter/troubles.js'
import { deskFor, shop } from './flutter.js'
import { standIn } from './site.js'

process.env.TASWEER_OFFLINE = '1'
const HOME = 'lib/pages/home_page.dart'
const idle = (m) => m.tasks.length > 0 && m.tasks.every((t) => !['running', 'waiting'].includes(t.status))

/** The shop with a stand-in for Claude. Like the real app, it cannot be made with code that names `Nothing`. */
async function talking(t, script, files, host) {
  const { root, onDisk } = await shop(files)
  const claude = standIn(script, HOME)
  t.after(claude.end)
  const { call, desk } = await deskFor(t, root, host)
  const { project } = desk
  project.compile = async (files) => {
    if (files.some((file) => project.current(file).includes('Nothing('))) throw new BuildError('С этой правкой приложение не собирается, поэтому её здесь нет. Flutter пишет: No Nothing', `${HOME}:30:9: Error: No Nothing\n    Nothing()\n    ^^^^^^^`)
  }
  const until = async (wanted) => {
    for (let i = 0; i < 300; i++) {
      const model = await call('model')
      if (wanted(model)) return model
      await new Promise((done) => setTimeout(done, 40))
    }
    throw new Error(`Не дождались: ${JSON.stringify((await call('model')).tasks)}`)
  }
  const find = async (words) => Object.values((await call('model')).elements).find((e) => e.file === HOME && e.texts[0]?.value === words)
  return { root, call, project, until, find, onDisk, told: claude.told }
}

test('Claude знает, что перед ним приложение, а его правка ждёт среди черновиков', async (t) => {
  const { call, find, onDisk, told, until } = await talking(t, `
    swap("'Свежий хлеб каждый день'", "'Хлеб из печи'")
    say('Поменял слова.')`)
  await call('task-new', { id: (await find('Свежий хлеб каждый день')).id, text: 'Короче', label: 'Текст' })
  const model = await until(idle)
  assert.deepEqual([model.tasks[0].status, model.tasks[0].turns[0].place, model.edits.length], ['done', 'page', 1])
  assert.ok(await find('Хлеб из печи'))
  assert.match(onDisk(HOME), /Свежий хлеб каждый день/)
  const [{ text }] = told()
  assert.match(text, /^Ты правишь код приложения на Flutter вместе с человеком\./)
  assert.match(text, /Используй готовые компоненты из lib\/widgets и токены проекта/)
  assert.doesNotMatch(text, /сайт/)
  await call('apply', {})
  assert.match(onDisk(HOME), /'Хлеб из печи'/)
})

test('приложение не собирается с правкой Claude: он узнаёт почему и исправляет, а человек этого не видит', async (t) => {
  const { call, find, told, until } = await talking(t, `
    print({ type: 'system', subtype: 'init', session_id: 'talk' })
    if (text.includes('И жирнее')) swap("'Хлеб из печи'", "'Хлеб прямо из печи'")
    else swap("'Свежий хлеб каждый день'", text.includes('No Nothing') ? "'Хлеб из печи'" : "Nothing()")
    say('Готово.')`)
  const { id } = await find('Свежий хлеб каждый день')
  await call('task-new', { id, text: 'Короче', label: 'Текст' })
  let model = await until(idle)
  assert.deepEqual([model.tasks[0].status, model.tasks[0].turns.map((turn) => [turn.answer, turn.place]), model.edits.length], ['done', [['Готово.', 'page']], 1])
  const [first, second] = told()
  assert.doesNotMatch(first.text, /не собралось/)
  assert.ok(second.args.includes('--resume'))
  assert.match(second.text, /Комментарий:\nКороче\n\nС твоей правкой к этому приложение не собралось[^]*home_page\.dart:30:9: Error: No Nothing[^]*\+\s+Nothing\(\)/)
  // What was wrong is over and forgotten.
  await call('task-more', { id: model.tasks[0].id, text: 'И жирнее' })
  model = await until((m) => idle(m) && m.tasks[0].turns[1]?.answer)
  assert.ok(await find('Хлеб прямо из печи'))
  assert.doesNotMatch(told()[2].text, /не собралось/)
})

test('и со второго раза не собирается: человек узнаёт почему, а страница остаётся какой была', async (t) => {
  const { call, find, told, until } = await talking(t, `
    swap("'Свежий хлеб каждый день'", text.includes('Уточнение') ? "'Хлеб'" : "Nothing()")
    say('Готово.')`)
  const { id } = await find('Свежий хлеб каждый день')
  await call('edit', { edit: { type: 'text', id: (await find('Лавка')).id, index: 0, value: 'Наша лавка' } })
  await call('task-new', { id, text: 'Короче', label: 'Текст' })
  let model = await until(idle)
  assert.deepEqual([model.tasks[0].status, model.edits.length, told().length], ['failed', 1, 2])
  assert.equal(model.tasks[0].problem, 'Claude попробовал дважды. С этой правкой приложение не собирается, поэтому её здесь нет. Flutter пишет: No Nothing')
  // Asked in other words it works out, and begins from the beginning.
  await call('task-more', { id: model.tasks[0].id, text: 'Просто «Хлеб»' })
  model = await until((m) => idle(m) && m.tasks[0].status !== 'failed')
  assert.deepEqual([model.tasks[0].status, model.edits.length], ['done', 2])
  assert.doesNotMatch(told()[2].text, /не собралось/)
  assert.ok(await find('Хлеб'))
})

test('вариант, с которым приложение не собирается, Claude исправляет, а остальные на месте', async (t) => {
  const { call, find, told, until } = await talking(t, `
    const n = Number(text.match(/вариант (\\d)/)[1])
    await wait(n * 300)
    swap("'Свежий хлеб каждый день'", n === 2 && !text.includes('No Nothing') ? 'Nothing()' : "'Вариант " + n + "'")
    say('Вариант ' + n)`)
  await call('task-new', { id: (await find('Свежий хлеб каждый день')).id, text: 'Лучше', label: 'Текст', variants: true })
  let model = await until(idle)
  const byNumber = (n) => model.tasks.find((task) => task.variant === n)
  assert.ok(await find('Вариант 1'))
  // The others are tried only when somebody looks at them.
  const { error } = await call('variant-try', { group: byNumber(2).group, id: byNumber(2).id })
  assert.equal(error, 'С этим вариантом приложение не собирается. Claude его исправляет.')
  assert.ok(await find('Вариант 1'))
  model = await until(idle)
  await call('variant-try', { group: byNumber(2).group, id: byNumber(2).id })
  assert.ok(await find('Вариант 2'))
  assert.equal(told().length, 4)
})

test('новая фраза от Claude приходит вместе с файлами перевода', async (t) => {
  const arb = (locale, more = '') => `{\n  "@@locale": "${locale}",\n  "title": "${locale}"${more}\n}\n`
  const { call, find, onDisk, until } = await talking(t, `
    const path = (name) => 'lib/l10n/app_' + name + '.arb'
    for (const [name, words] of [['ru', 'Хлеб'], ['uz', 'Non']]) swap(/"title": "(..)"/, '"title": "$1",\\n  "bread": "' + words + '"', path(name))
    swap("'Свежий хлеб каждый день'", 'AppLocalizations.of(context)!.bread')
    say('Добавил фразу.')`, { [path.join('lib/l10n', 'app_ru.arb')]: arb('ru'), 'lib/l10n/app_uz.arb': arb('uz') })
  await call('task-new', { id: (await find('Свежий хлеб каждый день')).id, text: 'Вынеси в перевод', label: 'Текст' })
  const model = await until(idle)
  assert.deepEqual([model.tasks[0].status, model.edits.map((e) => e.file).sort()], ['done', ['lib/l10n/app_ru.arb', 'lib/l10n/app_uz.arb', HOME]])
  await call('apply', {})
  assert.equal(onDisk('lib/l10n/app_uz.arb'), arb('uz', ',\n  "bread": "Non"'))
  assert.match(onDisk(HOME), /AppLocalizations\.of\(context\)!\.bread/)
})

test('приложение без первого экрана Claude чинит в одном разговоре, пока оно не откроется', async (t) => {
  const { call, told, until } = await talking(t, `
    print({ type: 'system', subtype: 'init', session_id: 'talk' })
    swap(text.includes('всё ещё') ? 'await second();' : 'await first();', '')
    say('Убрал.')`, { [HOME]: 'Future<void> main() async {\n  await first();\n  await second();\n}\n' })
  const where = { page: '/', width: 390, within: [] }
  await call('start-fix', { start: { state: 'failed', problem: 'Bad state: first', files: [`${HOME}:2`], said: ['Начинаю'] }, where })
  let model = await until(idle)
  const [task] = model.tasks
  assert.deepEqual([task.about, task.element, task.label, task.turns[0].text, task.turns[0].place], ['start', null, 'Запуск', 'Приложение останавливается до первого экрана. Найди причину и исправь.', 'page'])
  // What Claude is told beside that the person does not have to read, and the set of edits has a name that says what it is for.
  assert.equal(task.turns[0].details, undefined)
  assert.equal(model.sessions.find((one) => one.id === model.session).name, 'Запуск приложения')
  assert.match(told()[0].text, /Ошибка: Bad state: first\n\nМесто в коде, от ближнего к дальнему: lib\/pages\/home_page\.dart:2\n\n[^]*Начинаю/)
  await call('start-fix', { start: { state: 'failed', problem: 'Bad state: second', files: [], said: [] }, where })
  model = await until((m) => idle(m) && m.tasks[0].turns[1]?.answer)
  assert.deepEqual([model.tasks.length, model.edits.length, model.tasks[0].turns[1].text], [1, 2, 'Приложение всё ещё останавливается до первого экрана.'])
  assert.ok(told()[1].args.includes('--resume'))
  assert.match(told()[1].text, /Ошибка: Bad state: second/)
})

test('приложение, которое не собирается, Claude чинит сам, пока ошибки не кончатся или пока он не перестанет их исправлять', async (t) => {
  const steps = (...names) => ({ [HOME]: `Future<void> main() async {\n${names.map((name) => `  await ${name}();\n`).join('')}}\n` })
  const where = { page: '/', width: 390, within: [] }
  /** An app that stumbles over the first step that is still there, and says nothing of the others. */
  const mending = async (script, files) => {
    let lab = null
    const wrong = () => {
      const [, name] = /await (\w+)\(\);/.exec(lab.project.current(HOME)) ?? []
      return name ? unbuilt(`${HOME}:2:9: Error: Method not found: '${name}'.\n`, { version: '3.50.4', dirs: new Map() }) : null
    }
    lab = await talking(t, script, files, { stuck: wrong, left: async () => wrong() })
    await lab.call('start-fix', { start: { state: 'unbuilt' }, where })
    return lab
  }
  const script = `
    print({ type: 'system', subtype: 'init', session_id: 'talk' })
    const name = text.match(/Method not found: '(\\w+)'/)[1]
    swap('await ' + name + '();', '')
    say('Убрал ' + name + '.')`
  const { told, until } = await mending(script, steps('first', 'second', 'third'))
  const { tasks: [task], ...model } = await until((m) => idle(m) && m.tasks[0].turns.at(-1).answer === 'Убрал third.')
  assert.deepEqual(task.turns.map(({ text, isOwn = false, answer }) => [text, isOwn, answer]), [
    ['Приложение не собирается. Найди причины и исправь.', false, 'Убрал first.'],
    ['Приложение всё ещё не собирается.', true, 'Убрал second.'],
    ['Приложение всё ещё не собирается.', true, 'Убрал third.'],
  ])
  assert.deepEqual([model.tasks, model.edits.length, task.status], [undefined, 3, 'done'])
  assert.match(told()[2].text, /Приложение всё ещё не собирается\.[^]*Method not found: 'third'/)
  await new Promise((done) => setTimeout(done, 300))
  assert.equal(told().length, 3, 'когда оно собралось, разговор окончен')

  // What does not help it does not try once more, and it does not go on without an end either.
  const idler = await mending(`swap('Future<void> main', '/// Запуск.\\nFuture<void> main')\n    say('Добавил слова.')`, steps('first'))
  await idler.until((m) => idle(m) && m.edits.length)
  await new Promise((done) => setTimeout(done, 300))
  assert.deepEqual([idler.told().length, (await idler.call('model')).tasks[0].turns.length], [1, 1])
  const names = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
  const long = await mending(script, steps(...names))
  await long.until((m) => idle(m) && m.tasks[0].turns.length === 6)
  await new Promise((done) => setTimeout(done, 300))
  assert.equal(long.told().length, 6)
  // The person lets it go on, and it has as many rounds again.
  await long.call('start-fix', { start: { state: 'unbuilt' }, where })
  await long.until((m) => idle(m) && m.tasks[0].turns.at(-1).answer === 'Убрал eight.')
  assert.equal(long.told().length, 8)
})

test('код пакетов Claude видит рядом с проектом, а то, что он там изменит, в проект не попадает', async (t) => {
  const { root } = await shop()
  const button = path.join(root, 'lib/widgets/app_button.dart')
  const beside = (task) => (task.about === 'start' ? new Map([['.dart_tool/packages/ui/lib/ui.dart', button]]) : new Map())
  const { call, until } = await talking(t, `
    const file = '.dart_tool/packages/ui/lib/ui.dart'
    const there = fs.existsSync(file)
    if (there) fs.appendFileSync(file, '// Моё.')
    say(there ? 'Вижу.' : 'Не вижу.')`, {}, { beside })
  await call('start-fix', { start: { state: 'failed', problem: 'Bad state' }, where: { page: '/', width: 390, within: [] } })
  const model = await until(idle)
  assert.deepEqual([model.tasks[0].turns[0].answer, model.tasks[0].status, model.edits.length], ['Вижу.', 'answered', 0])
  assert.doesNotMatch(fs.readFileSync(button, 'utf8'), /Моё/)
  await call('task-new', { id: Object.values((await call('model')).elements)[0].id, text: 'Короче', label: 'Текст' })
  assert.equal((await until((m) => idle(m) && m.tasks.length === 2)).tasks.find((one) => !one.about).turns[0].answer, 'Не вижу.')
})

test('страница редактора с самого начала знает, что в проекте приложение', { skip: !fs.existsSync(new URL('../dist/index.html', import.meta.url)) }, async (t) => {
  const { root } = await shop()
  const { url } = await deskFor(t, root)
  assert.match(await (await fetch(`${url}/__tasweer/`)).text(), /<html [^>]*data-platform="flutter"/)
})
