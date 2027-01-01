// Talks with Claude Code about elements of the page. It works on a copy of the project, so nothing
// of the developer's changes: what it has done joins the drafts, where it can be taken back.
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { applyPatch, createTwoFilesPatch } from 'diff'
import { called } from './called.js'
import { ask, Lost, SHOWN } from './claude.js'
import { isPicture, names } from './sources.js'

/** Three, so that variants of one element are made side by side. */
const PARALLEL = 3
/** What makes the variants differ. Without a direction of its own each run comes to about the same. */
export const DIRECTIONS = [
  'сдержанно: оставь нынешнюю идею и доведи её до ума – порядок, отступы, иерархия текста',
  'выразительнее: другой акцент и расстановка, чтобы главное было видно сразу',
  'смело: другая композиция того же содержимого, непохожая на нынешнюю',
]
/** Claude Code knows them by these names, and picks the newest of each itself. */
export const MODELS = ['opus', 'sonnet', 'haiku']
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.tasweer', '.dart_tool'])
const LIMIT = 1 << 20
/** So much of the project's own pictures Claude can look at. More would take long to copy. */
const PICTURES = 100 << 20
/** What Claude Code reads by itself wherever it works. */
const NOTES = ['CLAUDE.md', '.claude/CLAUDE.md']
/** Hooks and permissions of the project are made for the project itself, not for a copy without its packages. */
const SETTINGS = /(^|\/)\.claude\/settings[\w.]*\.json$/

/**
 * A message and what came of it. Messages written while Claude is busy are answered together, in the last of them.
 * @typedef {{ text: string, details?: string, isOwn?: boolean, failure?: string, pictures: string[], originals?: Record<string, Original>, answer: string, patches: Patch[], assets?: { file: string, kept: string }[], applied?: boolean }} Turn
 *   `details` go to Claude and are not shown: the person has seen them elsewhere. One that `isOwn` nobody has written: Tasweer has said it by itself. `failure` is what was wrong with its first answer, which
 *   nobody has seen. `originals` are the files behind the pictures, for those that may go on the site itself, and `assets` the ones that the answer has put there
 * @typedef {{ file: string, created?: boolean, patch: string }} Patch
 * @typedef {{ kept: string, name: string, width?: number, height?: number }} Original
 * @typedef {{ shown: string, name?: string, kept: string, file: string, address: string | null, fresh: boolean, width?: number, height?: number }} Given
 *   where a picture of the talk is going to be in the project. `shown` is what Claude looks at, `name` what the person calls it, `address`
 *   how a page names the file, unless it is imported, and it is not `fresh` when the project has it already
 */

const turn = (text, { pictures = [], originals = {}, details, isOwn } = {}) => ({ text, ...(details && { details }), ...(isOwn && { isOwn }), pictures, ...(Object.keys(originals).length && { originals }), answer: '', patches: [] })
/** The messages after the last answer. */
const unanswered = ({ turns }) => turns.slice(turns.findLastIndex((t) => t.answer) + 1)
export const answered = ({ turns }) => turns.findLastIndex((t) => t.answer)
/** Whether a message has changed anything. */
export const didChange = ({ patches, assets = [] }) => patches.length + assets.length > 0
/** Edits that came from a message carry this mark, so they can be told apart and taken back together. */
export const pairOf = (task, i) => (i ? `${task.id}/${i}` : task.id)
const patchOf = ({ file, before, after }) => ({ file, ...(before === null && { created: true }), patch: createTwoFilesPatch(file, file, before ?? '', after, '', '', { context: 3 }) })

/** Tasks of versions before 1.16 had one answer for all the messages, and the changes as whole files. */
export function adopt({ text, more = [], pictures = [], answer = '', changes = [], ...task }) {
  if (!task.turns) {
    const turns = [text, ...more].map((said, i) => turn(said, { pictures: pictures[i] }))
    const failed = task.status === 'failed'
    Object.assign(turns.at(-1), { answer: failed ? '' : answer, patches: changes.map(patchOf) })
    task = { ...task, turns, problem: failed ? answer : '', ...(task.status === 'review' && !task.group && { status: 'done' }) }
  }
  return ['running', 'waiting'].includes(task.status) ? { ...task, status: 'failed', step: '', problem: 'Прервано: Tasweer был закрыт.' } : task
}

function* walk(root, dir = '') {
  let entries = []
  try {
    entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  } catch {} // It may not be read.
  for (const e of entries) {
    if (SKIP.has(e.name) || /^\.env/.test(e.name)) continue
    const rel = path.posix.join(dir, e.name)
    if (e.isDirectory()) yield* walk(root, rel)
    else if (e.isFile()) yield rel
  }
}

const git = (root, args) => new Promise((resolve) => execFile('git', args, { cwd: root, maxBuffer: 1 << 26 }, (error, out) => resolve(error ? null : out)))

/** Files git knows or would add. Ignored ones, such as .env with its secrets, stay out of the copy. */
const listFiles = async (root) =>
  ((await git(root, ['ls-files', '-coz', '--exclude-standard']))?.split('\0').filter(Boolean) ?? [...walk(root)]).filter(
    (f) => !f.split('/').some((p) => SKIP.has(p)) && !/^\.env/.test(path.posix.basename(f)) && !SETTINGS.test(f)
  )

const isText = (buffer) => !buffer.subarray(0, 8000).includes(0)

function readText(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.size > LIMIT) return null
  const content = fs.readFileSync(file)
  return isText(content) ? content.toString() : null
}

/**
 * The rules for Claude that lie above the project, when one repository holds several, together with
 * what they bring in by "@path". Claude finds them by itself as long as they stand in the same places.
 */
async function rulesAbove(root) {
  const top = (await git(root, ['rev-parse', '--show-toplevel']))?.trim()
  const prefix = (await git(root, ['rev-parse', '--show-prefix']))?.trim() ?? ''
  const rules = new Map()
  if (!top || !prefix) return { prefix: '', rules }
  const read = (file, depth) => {
    const at = path.relative(top, file).split(path.sep).join('/')
    if (at.startsWith('..') || rules.has(at) || /(^|\/)\.env/.test(at)) return
    const text = readText(file)
    if (text === null) return
    rules.set(at, text)
    if (depth) for (const [, next] of text.matchAll(/(?:^|\s)@((?:\.{1,2}\/)*[\w.-][\w./-]*)/g)) read(path.resolve(path.dirname(file), next), depth - 1)
  }
  const folders = prefix.split('/').filter(Boolean)
  for (let i = 0; i <= folders.length; i++) {
    const dir = path.join(top, ...folders.slice(0, i))
    for (const name of NOTES) read(path.join(dir, name), 3)
    const own = path.join(dir, '.claude/rules')
    if (fs.existsSync(own)) for (const file of walk(own)) if (file.endsWith('.md')) read(path.join(own, file), 3)
  }
  // What lies in the project itself is copied with it.
  for (const file of rules.keys()) if (file.startsWith(prefix)) rules.delete(file)
  return { prefix, rules }
}

/** Copies hold the code of the project, so they do not outlive Tasweer. */
const copies = new Set()
const drop = (dir) => {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    copies.delete(dir)
  } catch {}
}
process.on('exit', () => copies.forEach(drop))

/** On a Mac such a copy takes neither time nor room. */
const lay = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(from, to, fs.constants.COPYFILE_FICLONE)
}

/** The copy of a talk always stands in the same place: by it Claude Code finds what was said before. */
async function copyProject(id, root, drafted) {
  const dir = path.join(fs.realpathSync(os.tmpdir()), `tasweer-task-${id}`)
  drop(dir)
  copies.add(dir)
  fs.mkdirSync(dir, { mode: 0o700 })
  const put = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), content)
  }
  const { prefix, rules } = await rulesAbove(root)
  for (const [file, text] of rules) put(file, text)
  const before = new Map()
  let room = PICTURES
  for (const file of await listFiles(root)) {
    const from = path.join(root, file)
    const text = readText(from)
    if (text !== null) before.set(file, text)
    else if (isPicture(file)) {
      const stat = fs.lstatSync(from, { throwIfNoEntry: false })
      if (!stat?.isFile() || (room -= stat.size) < 0) continue
      lay(from, path.join(dir, prefix, file))
    }
  }
  for (const { file, code } of drafted) if (code !== null) before.set(file, code)
  for (const [file, text] of before) put(prefix + file, text)
  return { dir, cwd: path.join(dir, prefix), before }
}

/** What Claude left different, as whole files. `but` are pictures that the project does not have yet: a drawing among them is no new code. */
function changesIn(dir, before, but) {
  const changes = []
  for (const file of walk(dir)) {
    if (but.has(file)) continue
    const after = readText(path.join(dir, file))
    if (after !== null && after !== before.get(file)) changes.push({ file, before: before.get(file) ?? null, after })
  }
  return changes
}

/** So much of a change is enough to know it again. */
const MUCH = 20_000
/** What Claude hears of code that an app cannot be made with. Nothing of it has stayed in the copy. */
export const failureOf = ({ said }, patches) =>
  `С твоей правкой к этому приложение не собралось, поэтому её нет ни на странице, ни в файлах. Инструменты пишут:\n${said}\n\nВот эта правка:\n${patches.map(({ patch }) => patch).join('\n').slice(0, MUCH)}\n\nСделай то же так, чтобы приложение собралось.`

const PLACED = { page: 'Эта правка сейчас на странице.', files: 'Эта правка уже записана в файлы проекта.', off: 'Эту правку человек убрал со страницы, в файлах её нет.' }
const short = (text) => (text.length > 200 ? `${text.slice(0, 200)}…` : text).replace(/\s+/g, ' ')

/** A site is to look right everywhere, and sizes in pixels stand in the way of that. */
const RULES = ['- Вид должен работать и на телефоне, и на компьютере: без отступов и размеров в пикселях.']

/**
 * What Claude is told.
 * @param {{ uiDir: string | null, title?: string, platform?: string, rules?: string[], resumed?: boolean, place?: (turn: number) => string | null, others?: { label: string, text: string, answer: string }[], given?: Given[] }} about
 *   `title` – what the code is written for, `rules` – what is to be known about such code. `resumed` – Claude remembers the talk itself. `place` – where the changes of an earlier message are now. `others` – what was asked about other elements.
 */
export function prompt(task, { uiDir, title = 'React', platform, rules = RULES, resumed = false, place = () => null, others = [], given = [] }) {
  const site = called(platform)
  const asked = unanswered(task)
  const earlier = task.turns.slice(0, task.turns.length - asked.length)
  const said = ({ text, details, failure, pictures }) => [text, details, failure].filter(Boolean).join('\n\n') + (pictures.length ? `\n(К этому приложены картинки: ${pictures.map((name) => `${SHOWN}/${name}`).join(', ')})` : '')
  const { page, width, within = [], nth, also = [], thing, piece } = task.where ?? {}
  const where = [
    page && `Страница: ${page}${width ? `, ширина экрана ${width}` : ''}`,
    within.length > 0 && `Компоненты вокруг, от ближнего к дальнему: ${within.map((key) => key.replace(/^(.*)#(.*)$/, '$2 ($1)')).join(', ')}`,
    thing && `В нём человек выбрал одно из списка: ${thing.name}. В коде это ${thing.file}:${thing.line}: ${thing.code}`,
    piece && `В нём человек выбрал часть «${piece.name}»${piece.code ? `, на странице это ${piece.code}` : ''}. Её рисует библиотека, и вид ей задают стили или тема проекта`,
    nth && `Таких элементов на странице ${nth[1]}, человек выбрал ${nth[0]}-й по порядку`,
    also.length > 0 && `Вместе с ним выбраны и другие, просьба касается всех: ${also.map((o) => `${o.label} (${o.file}:${o.line})`).join(', ')}`,
  ].filter(Boolean)
  const parts = [
    !resumed && `Ты правишь код ${site.of} на ${title} вместе с человеком. Он смотрит на страницу в визуальном редакторе, выбирает на ней элемент и пишет, что изменить. Твои правки сразу появляются у него на странице.`,
    resumed && `Человек пишет дальше. ${PLACED[place(earlier.length - 1)] ?? ''} Код мог измениться с прошлого раза, поэтому перед правкой прочитай файл заново.`.replace('  ', ' '),
    [...(task.element ? [`Элемент: ${task.label}`, `Место: ${task.file}:${task.line}`] : []), ...where, ...(task.element ? ['Код элемента:', task.code] : [])].join('\n'),
    !resumed && others.length > 0 && `Недавно человек просил и о другом:\n${others.map((o) => `- ${o.label}: «${short(o.text)}». Ответ: ${short(o.answer)}`).join('\n')}`,
    !resumed && earlier.length > 0 && `Ваш разговор до этого:\n\n${earlier.map((t, i) => [`Человек: ${said(t)}`, t.answer && `Ты: ${t.answer}`, PLACED[place(i)] && `(${PLACED[place(i)]})`].filter(Boolean).join('\n')).join('\n\n')}`,
    `Комментарий:\n${asked.map(said).join('\n\nУточнение: ')}`,
    task.variant && `Это вариант ${task.variant} из ${DIRECTIONS.length}, остальные делают другие. Твоё направление – ${DIRECTIONS[task.variant - 1]}. Содержание и смысл сохрани.`,
    [
      'Правила:',
      '- Сделай только то, о чём просит комментарий. Остальной код не меняй.',
      `- Используй готовые компоненты${uiDir ? ` из ${uiDir}` : ''} и токены проекта. Не пиши свои кнопки, поля и цвета, если такие уже есть.`,
      '- Если элемент стоит в нескольких местах, а просьба только про это место, меняй место, где он используется, а не общий компонент.',
      '- Если тексты лежат в файлах перевода, меняй и добавляй их там, на всех языках проекта.',
      ...rules,
      asked.some((t) => t.pictures.length) && `- Сначала открой приложенные картинки инструментом Read. Обычно они показывают, что имеется в виду: снимок этого ${site.of} или образец. Рамка вокруг выбранного элемента – от редактора. На папку ${SHOWN} в коде не ссылайся: ${site.at} её не будет.`,
      given.length > 0 && `- Бывает, что человек просит поставить ${site.to} саму приложенную картинку: «поставь это фото», «вот логотип». Тогда бери её файл, он уже лежит в проекте, и подключай его так, как в проекте подключают другие картинки. Если картинка только образец, на её файл не ссылайся.\n${given.map(({ shown, name, file, address, width, height }) => `  ${SHOWN}/${shown}${name ? ` («${short(name)}»)` : ''}: ${file}${address ? `, в коде её адрес ${address}` : ''}${width && height ? `, ${width} × ${height}` : ''}`).join('\n')}`,
      '- Не добавляй зависимости и не меняй настройки сборки.',
      '- Если просьбу нельзя выполнить, ничего не меняй и коротко объясни почему.',
      '- В конце напиши одним-двумя предложениями простыми словами, что изменилось. На языке комментария. О том, что сборка, тесты и браузер не запускались, не пиши: их проверят отдельно.',
    ].filter(Boolean).join('\n'),
  ]
  return `${parts.filter(Boolean).join('\n\n')}\n`
}

export class Tasks {
  /**
   * @param {{
   *   root: string,
   *   uiDir: () => string | null,
   *   title?: string,
   *   platform?: string,
   *   rules?: string[],
   *   drafted: (task: object) => { file: string, code: string }[],
   *   beside?: (task: object) => Map<string, string>,
   *   picture?: (name: string) => string,
   *   assets?: { read: (kept: string) => Buffer, put: (bytes: Buffer, kind: string) => string },
   *   waiting?: (task: object) => { file: string, kept: string }[],
   *   given?: (task: object) => Promise<Given[]>,
   *   locate?: (task: object) => object | null,
   *   place?: (task: object, turn: number) => 'page' | 'files' | 'off' | null,
   *   others?: (task: object) => { label: string, text: string, answer: string }[],
   *   heard?: (task: object, words: string | null) => void,
   *   finished?: (task: object) => Promise<void>,
   *   changed: () => void,
   * }} host `beside` are files that Claude may look into, by their places in its copy, where they are no part of the project. `waiting` are the pictures of the drafts, and `given` those of the talk that may go on the site. `locate` finds the element in the code of today, `heard` follows Claude word by word, `finished` puts the result where it belongs
   */
  constructor(host) {
    this.host = host
    this.running = new Map()
    this.waiting = []
  }

  create({ text, details, pictures, originals, ...about }) {
    return { id: randomBytes(4).toString('hex'), created: new Date().toISOString(), status: 'waiting', step: '', problem: '', turns: [turn(text, { pictures, originals, details })], ...about }
  }

  start(task) {
    Object.assign(task, { status: 'waiting', step: '', problem: '' })
    if (!this.waiting.includes(task)) this.waiting.push(task)
    this.next()
  }

  /** One more message. While Claude is at work it waits for the answer to the ones before it. */
  say(task, text, more) {
    task.turns.push(turn(text, more))
    if (!['running', 'waiting'].includes(task.status)) this.start(task)
  }

  next() {
    while (this.running.size < PARALLEL) {
      // Stopped and started again, a task waits until its first run is over.
      const at = this.waiting.findIndex((t) => !this.running.has(t.id))
      if (at < 0) return
      const [task] = this.waiting.splice(at, 1)
      const control = new AbortController()
      this.running.set(task.id, control)
      this.run(task, control.signal)
        .then(() => control.signal.aborted || this.host.finished?.(task))
        .catch((error) => control.signal.aborted || Object.assign(task, { status: 'failed', problem: error.message, claude: null }))
        .finally(() => {
          this.running.delete(task.id)
          if (!control.signal.aborted) {
            task.step = ''
            if (task.status !== 'failed' && unanswered(task).length) this.start(task)
          }
          this.host.changed()
          this.next()
        })
    }
  }

  stop(task) {
    this.waiting = this.waiting.filter((t) => t !== task)
    this.running.get(task.id)?.abort()
    // What Claude remembers of a half-done job is not true of the files.
    if (['running', 'waiting'].includes(task.status)) Object.assign(task, { status: 'failed', problem: 'Остановлено.', step: '', claude: null })
  }

  async run(task, signal) {
    Object.assign(task, { status: 'running', step: 'Готовит копию проекта' }, this.host.locate?.(task))
    this.host.changed()
    const { dir, cwd, before } = await copyProject(task.id, this.host.root, this.host.drafted(task))
    const put = (file, content) => {
      fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true })
      fs.writeFileSync(path.join(cwd, file), content)
    }
    try {
      for (const [file, from] of this.host.beside?.(task) ?? []) lay(from, path.join(cwd, file))
      // A variant is not one of the drafts until it is chosen, so its next version starts from itself.
      const { patches: own = [], assets: brought = [] } = (task.group && task.turns[answered(task)]) || {}
      for (const { file, patch } of own) {
        const next = applyPatch(before.get(file) ?? '', patch, { fuzzFactor: 1 })
        if (next !== false) put(file, next)
      }
      for (const name of task.turns.flatMap((t) => t.pictures)) put(`${SHOWN}/${name}`, fs.readFileSync(this.host.picture(name)))
      const given = (await this.host.given?.(task)) ?? []
      /** Pictures that the project does not have yet. Claude finds them where they are going to be. */
      const waiting = new Map([...given.filter((g) => g.fresh), ...(this.host.waiting?.(task) ?? []), ...brought].map(({ file, kept }) => [file, kept]))
      for (const { file, kept } of given) if (!waiting.has(file) && !fs.existsSync(path.join(cwd, file))) put(file, this.host.assets.read(kept))
      for (const [file, kept] of waiting) put(file, this.host.assets.read(kept))
      const on = {
        tools: ['Read', 'Edit', 'Write', 'Glob', 'Grep'],
        flags: [['--permission-mode', 'acceptEdits']],
        model: task.model,
        onStep: (step) => this.hear(task, signal, { step }),
        onWords: (words) => this.hear(task, signal, {}, words),
        onSession: (id) => signal.aborted || (task.claude = id),
      }
      this.hear(task, signal, { step: 'Думает' })
      // From here on a new message belongs to the next run.
      const asked = unanswered(task)
      const { title, platform, rules } = this.host
      const about = { uiDir: this.host.uiDir(), title, platform, rules, place: (i) => this.host.place?.(task, i) ?? null, others: this.host.others?.(task), given }
      const [whole, next] = [prompt(task, about), prompt(task, { ...about, resumed: true })]
      const again = () => ask(whole, cwd, signal, on)
      const { text: answer } = await (task.claude
        ? ask(next, cwd, signal, { ...on, resume: task.claude }).catch((error) => {
            if (error instanceof Lost) return again()
            throw error
          })
        : again())
      if (signal.aborted) return
      const patches = changesIn(cwd, before, waiting).map(patchOf)
      const assets = this.taken(patches, waiting, cwd)
      // The new version of a variant holds the changes of the ones before it.
      if (task.group) for (const t of task.turns) Object.assign(t, { patches: [], assets: [] })
      Object.assign(asked.at(-1), { answer: answer || 'Готово.', patches, ...(assets.length && { assets }) })
      task.status = didChange(asked.at(-1)) ? 'review' : 'answered'
    } finally {
      drop(dir)
    }
  }

  /** Which of the pictures come to the project with the answer: those that the new code names, and drawings that Claude has changed. */
  taken(patches, waiting, cwd) {
    const added = patches.flatMap(({ patch }) => patch.split('\n').filter((l) => l[0] === '+')).join('\n')
    return [...waiting].flatMap(([file, kept]) => {
      const now = fs.readFileSync(path.join(cwd, file))
      if (!now.equals(this.host.assets.read(kept))) return [{ file, kept: this.host.assets.put(now, path.extname(file).slice(1)) }]
      return names(added, file) ? [{ file, kept }] : []
    })
  }

  hear(task, signal, news, words = null) {
    if (signal.aborted) return
    Object.assign(task, news)
    this.host.heard?.(task, words)
  }
}

/** Without the header lines, as the editor shows it. */
export const plainPatch = (patch) => patch.split('\n').slice(4).join('\n')
const count = (patch, sign) => plainPatch(patch).split('\n').filter((l) => l[0] === sign).length

/** For the editor: the sizes of the changes, without the code itself. */
export const plainTask = ({ turns, claude, code, ...task }, place = () => null) => ({
  ...task,
  // Between the answer and the page there is a moment that nobody has to see.
  status: task.status === 'review' && !task.group ? 'running' : task.status,
  text: turns[0].text,
  turns: turns.map(({ patches, assets = [], applied, details, failure, originals, ...t }, i) => ({
    ...t,
    files: [...patches.map(({ file, patch }) => ({ file, added: count(patch, '+'), removed: count(patch, '-') })), ...assets.map(({ file }) => ({ file, added: 0, removed: 0 }))],
    place: place(i),
  })),
})
