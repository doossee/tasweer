// Talks with Claude Code about elements of the page. It works on a copy of the project, so nothing
// of the developer's changes: what it has done joins the drafts, where it can be taken back.
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { applyPatch, createTwoFilesPatch } from 'diff'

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
const SIGN_IN = 'Claude Code не вошёл в аккаунт. Откройте терминал, выполните claude и войдите, затем повторите задачу. В приложении Tasweer есть кнопка входа в списке слева.'
const TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep']
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.tasweer'])
const LIMIT = 1 << 20
/** Where the pictures of a request lie in the copy: a folder that is never compared, so they do not count as changes. */
const SHOWN = '.tasweer'
/** What Claude Code reads by itself wherever it works. */
const NOTES = ['CLAUDE.md', '.claude/CLAUDE.md']
/** Hooks and permissions of the project are made for the project itself, not for a copy without its packages. */
const SETTINGS = /(^|\/)\.claude\/settings[\w.]*\.json$/

/**
 * A message and what came of it. Messages written while Claude is busy are answered together, in the last of them.
 * @typedef {{ text: string, pictures: string[], answer: string, patches: Patch[], applied?: boolean }} Turn
 * @typedef {{ file: string, created?: boolean, patch: string }} Patch
 */

const turn = (text, pictures = []) => ({ text, pictures, answer: '', patches: [] })
/** The messages after the last answer. */
const unanswered = ({ turns }) => turns.slice(turns.findLastIndex((t) => t.answer) + 1)
export const answered = ({ turns }) => turns.findLastIndex((t) => t.answer)
/** Edits that came from a message carry this mark, so they can be told apart and taken back together. */
export const pairOf = (task, i) => (i ? `${task.id}/${i}` : task.id)
const patchOf = ({ file, before, after }) => ({ file, ...(before === null && { created: true }), patch: createTwoFilesPatch(file, file, before ?? '', after, '', '', { context: 3 }) })

/** Tasks of versions before 1.16 had one answer for all the messages, and the changes as whole files. */
export function adopt({ text, more = [], pictures = [], answer = '', changes = [], ...task }) {
  if (!task.turns) {
    const turns = [text, ...more].map((said, i) => turn(said, pictures[i] ?? []))
    const failed = task.status === 'failed'
    Object.assign(turns.at(-1), { answer: failed ? '' : answer, patches: changes.map(patchOf) })
    task = { ...task, turns, problem: failed ? answer : '', ...(task.status === 'review' && !task.group && { status: 'done' }) }
  }
  return ['running', 'waiting'].includes(task.status) ? { ...task, status: 'failed', step: '', problem: 'Прервано: Tasweer был закрыт.' } : task
}

function* walk(root, dir = '') {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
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

/** The copy of a talk always stands in the same place: by it Claude Code finds what was said before. */
async function copyProject(id, root, drafted) {
  const dir = path.join(fs.realpathSync(os.tmpdir()), `tasweer-task-${id}`)
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { mode: 0o700 })
  const put = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), content)
  }
  const { prefix, rules } = await rulesAbove(root)
  for (const [file, text] of rules) put(file, text)
  const before = new Map()
  for (const file of await listFiles(root)) {
    const text = readText(path.join(root, file))
    if (text !== null) before.set(file, text)
  }
  for (const { file, code } of drafted) if (code !== null) before.set(file, code)
  for (const [file, text] of before) put(prefix + file, text)
  return { dir, cwd: path.join(dir, prefix), before }
}

/** What Claude left different, as whole files. */
function changesIn(dir, before) {
  const changes = []
  for (const file of walk(dir)) {
    const content = fs.readFileSync(path.join(dir, file))
    if (content.length > LIMIT || !isText(content)) continue
    const after = content.toString()
    if (after !== before.get(file)) changes.push({ file, before: before.get(file) ?? null, after })
  }
  return changes
}

const PLACED = { page: 'Эта правка сейчас на странице.', files: 'Эта правка уже записана в файлы проекта.', off: 'Эту правку человек убрал со страницы, в файлах её нет.' }
const short = (text) => (text.length > 200 ? `${text.slice(0, 200)}…` : text).replace(/\s+/g, ' ')

/**
 * What Claude is told.
 * @param {{ uiDir: string, resumed?: boolean, place?: (turn: number) => string | null, others?: { label: string, text: string, answer: string }[] }} about
 *   `resumed` – Claude remembers the talk itself. `place` – where the changes of an earlier message are now. `others` – what was asked about other elements.
 */
export function prompt(task, { uiDir, resumed = false, place = () => null, others = [] }) {
  const asked = unanswered(task)
  const earlier = task.turns.slice(0, task.turns.length - asked.length)
  const said = ({ text, pictures }) => text + (pictures.length ? `\n(К этому приложены картинки: ${pictures.map((name) => `${SHOWN}/${name}`).join(', ')})` : '')
  const { page, width, within = [], nth } = task.where ?? {}
  const where = [
    page && `Страница: ${page}${width ? `, ширина экрана ${width}` : ''}`,
    within.length > 0 && `Компоненты вокруг, от ближнего к дальнему: ${within.map((key) => key.replace(/^(.*)#(.*)$/, '$2 ($1)')).join(', ')}`,
    nth && `Таких элементов на странице ${nth[1]}, человек выбрал ${nth[0]}-й по порядку`,
  ].filter(Boolean)
  const parts = [
    !resumed && 'Ты правишь код сайта на React вместе с человеком. Он смотрит на страницу в визуальном редакторе, выбирает на ней элемент и пишет, что изменить. Твои правки сразу появляются у него на странице.',
    resumed && `Человек пишет дальше. ${PLACED[place(earlier.length - 1)] ?? ''} Код мог измениться с прошлого раза, поэтому перед правкой прочитай файл заново.`.replace('  ', ' '),
    [`Элемент: ${task.label}`, `Место: ${task.file}:${task.line}`, ...where, 'Код элемента:', task.code].join('\n'),
    !resumed && others.length > 0 && `Недавно человек просил и о другом:\n${others.map((o) => `- ${o.label}: «${short(o.text)}». Ответ: ${short(o.answer)}`).join('\n')}`,
    !resumed && earlier.length > 0 && `Ваш разговор до этого:\n\n${earlier.map((t, i) => [`Человек: ${said(t)}`, t.answer && `Ты: ${t.answer}`, PLACED[place(i)] && `(${PLACED[place(i)]})`].filter(Boolean).join('\n')).join('\n\n')}`,
    `Комментарий:\n${asked.map(said).join('\n\nУточнение: ')}`,
    task.variant && `Это вариант ${task.variant} из ${DIRECTIONS.length}, остальные делают другие. Твоё направление – ${DIRECTIONS[task.variant - 1]}. Содержание и смысл сохрани.`,
    [
      'Правила:',
      '- Сделай только то, о чём просит комментарий. Остальной код не меняй.',
      `- Используй готовые компоненты из ${uiDir} и токены проекта. Не пиши свои кнопки, поля и цвета, если такие уже есть.`,
      '- Если элемент стоит в нескольких местах, а просьба только про это место, меняй место, где он используется, а не общий компонент.',
      '- Если тексты лежат в файлах перевода, меняй и добавляй их там, на всех языках проекта.',
      '- Вид должен работать и на телефоне, и на компьютере: без отступов и размеров в пикселях.',
      asked.some((t) => t.pictures.length) && '- Сначала открой приложенные картинки инструментом Read. Они показывают, что имеется в виду: снимок этого сайта или образец. Рамка вокруг выбранного элемента – от редактора. Самих файлов на сайте не будет, не ссылайся на них в коде.',
      '- Не добавляй зависимости и не меняй настройки сборки.',
      '- Если просьбу нельзя выполнить, ничего не меняй и коротко объясни почему.',
      '- В конце напиши одним-двумя предложениями простыми словами, что изменилось. На языке комментария. О том, что сборка, тесты и браузер не запускались, не пиши: их проверят отдельно.',
    ].filter(Boolean).join('\n'),
  ]
  return `${parts.filter(Boolean).join('\n\n')}\n`
}

/** What a tool call looks like to someone who just waits. */
const progress = ({ name, input }) => {
  const file = String(input?.file_path ?? input?.path ?? '')
  if (path.basename(path.dirname(file)) === SHOWN) return 'Смотрит картинку'
  return name === 'Edit' || name === 'Write' ? `Меняет ${path.basename(file)}` : name === 'Read' ? `Читает ${path.basename(file)}` : 'Ищет в коде'
}

/** A task must not go on alone after the editor is closed. */
const children = new Set()
process.on('exit', () => children.forEach((c) => c.kill()))

/** The conversation that was to be continued is no longer on this computer. */
class Lost extends Error {}

/** In words for the person, who does not see the terminal. */
function explain(reason) {
  if (/not logged in|n't signed in|authentication error|\/login\b|invalid api key|authentication_error|OAuth token/i.test(reason)) return SIGN_IN
  if (/hit your .*limit|usage limit|rate.?limit/i.test(reason)) return `Лимит Claude на сейчас исчерпан. ${reason}`
  return reason
}

/**
 * One run of Claude Code without a terminal. It can read and edit the copy, and nothing else.
 * @param {{ model?: string, resume?: string, onStep(step: string): void, onWords(text: string): void, onSession(id: string): void }} options
 * @returns {Promise<string>} the answer
 */
function runClaude(text, cwd, signal, options, without = []) {
  const { model, resume, onStep, onWords, onSession } = options
  const flags = [
    ['--output-format', 'stream-json'], ['--verbose'], ['--include-partial-messages'], ['--permission-mode', 'acceptEdits'],
    ['--tools', TOOLS.join(',')], ['--strict-mcp-config'], ...(model ? [['--model', model]] : []), ...(resume ? [['--resume', resume]] : []),
  ]
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.TASWEER_CLAUDE ?? 'claude', ['-p', ...flags.filter(([name]) => !without.includes(name)).flat()], { cwd, stdio: ['pipe', 'pipe', 'pipe'], signal })
    children.add(child)
    child.on('close', () => children.delete(child))
    let errors = ''
    let result = null
    let words = ''
    child.stderr.on('data', (d) => (errors = (errors + d).slice(-2000)))
    child.stdin.on('error', () => {})
    child.stdin.end(text)
    const hear = {
      system: (m) => m.subtype === 'init' && m.session_id && onSession(m.session_id),
      stream_event({ event }) {
        if (event?.type === 'content_block_start') {
          words = ''
          if (event.content_block?.type === 'thinking') onStep('Думает')
        }
        if (event?.type === 'content_block_delta' && event.delta?.type === 'text_delta') onWords((words += event.delta.text))
      },
      assistant({ message }) {
        for (const part of message?.content ?? []) {
          if (part.type === 'tool_use') onStep(progress(part))
          if (part.type === 'text') onWords(part.text)
        }
      },
      result: (m) => (result = m),
    }
    createInterface({ input: child.stdout }).on('line', (line) => {
      let message
      try {
        message = JSON.parse(line)
      } catch {
        return
      }
      if (Object.hasOwn(hear, message?.type)) hear[message.type](message)
    })
    child.on('error', (error) => {
      if (signal.aborted) return resolve('')
      reject(new Error(error.code === 'ENOENT' ? 'Claude Code не найден. Установите его, выполните в терминале claude и войдите, затем запустите задачу ещё раз.' : error.message))
    })
    child.on('close', () => {
      if (signal.aborted) return resolve('')
      if (result && !result.is_error && !/^error/.test(result.subtype ?? '')) return resolve(String(result.result ?? '').trim() || 'Готово.')
      const reason = String(result?.result || result?.errors?.join('\n') || errors || 'Claude Code завершился без ответа.').trim()
      if (resume && /no conversation found/i.test(`${reason} ${errors}`)) return reject(new Lost(reason))
      // An older Claude Code does without what it does not know yet.
      const unknown = reason.match(/unknown option '(--[\w-]+)/)?.[1]
      if (unknown && !without.includes(unknown) && unknown !== '--tools') return resolve(runClaude(text, cwd, signal, options, [...without, unknown]))
      reject(new Error(explain(reason)))
    })
  })
}

export class Tasks {
  /**
   * @param {{
   *   root: string,
   *   uiDir: () => string,
   *   drafted: (task: object) => { file: string, code: string }[],
   *   picture?: (name: string) => string,
   *   locate?: (task: object) => object | null,
   *   place?: (task: object, turn: number) => 'page' | 'files' | 'off' | null,
   *   others?: (task: object) => { label: string, text: string, answer: string }[],
   *   heard?: (task: object, words: string | null) => void,
   *   finished?: (task: object) => Promise<void>,
   *   changed: () => void,
   * }} host `locate` finds the element in the code of today, `heard` follows Claude word by word, `finished` puts the result where it belongs
   */
  constructor(host) {
    this.host = host
    this.running = new Map()
    this.waiting = []
  }

  create({ text, pictures, ...about }) {
    return { id: randomBytes(4).toString('hex'), created: new Date().toISOString(), status: 'waiting', step: '', problem: '', turns: [turn(text, pictures)], ...about }
  }

  start(task) {
    Object.assign(task, { status: 'waiting', step: '', problem: '' })
    if (!this.waiting.includes(task)) this.waiting.push(task)
    this.next()
  }

  /** One more message. While Claude is at work it waits for the answer to the ones before it. */
  say(task, text, pictures) {
    task.turns.push(turn(text, pictures))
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
      // A variant is not one of the drafts until it is chosen, so its next version starts from itself.
      const own = task.group ? (task.turns[answered(task)]?.patches ?? []) : []
      for (const { file, patch } of own) {
        const next = applyPatch(before.get(file) ?? '', patch, { fuzzFactor: 1 })
        if (next !== false) put(file, next)
      }
      for (const name of task.turns.flatMap((t) => t.pictures)) put(`${SHOWN}/${name}`, fs.readFileSync(this.host.picture(name)))
      const on = {
        model: task.model,
        onStep: (step) => this.hear(task, signal, { step }),
        onWords: (words) => this.hear(task, signal, {}, words),
        onSession: (id) => signal.aborted || (task.claude = id),
      }
      this.hear(task, signal, { step: 'Думает' })
      // From here on a new message belongs to the next run.
      const asked = unanswered(task)
      const about = { uiDir: this.host.uiDir(), place: (i) => this.host.place?.(task, i) ?? null, others: this.host.others?.(task) }
      const [whole, next] = [prompt(task, about), prompt(task, { ...about, resumed: true })]
      const again = () => runClaude(whole, cwd, signal, on)
      const answer = await (task.claude
        ? runClaude(next, cwd, signal, { ...on, resume: task.claude }).catch((error) => {
            if (error instanceof Lost) return again()
            throw error
          })
        : again())
      if (signal.aborted) return
      const patches = changesIn(cwd, before).map(patchOf)
      // The new version of a variant holds the changes of the ones before it.
      if (task.group) for (const t of task.turns) t.patches = []
      Object.assign(asked.at(-1), { answer, patches })
      task.status = patches.length ? 'review' : 'answered'
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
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
  turns: turns.map(({ patches, applied, ...t }, i) => ({ ...t, files: patches.map(({ file, patch }) => ({ file, added: count(patch, '+'), removed: count(patch, '-') })), place: patches.length ? place(i) : null })),
})
