// Comments on elements that Claude Code carries out. It works on a copy of the project, so
// nothing of the developer's changes until the result has been looked at and accepted.
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { createTwoFilesPatch } from 'diff'

/** Three, so that variants of one element are made side by side. */
const PARALLEL = 3
/** What makes the variants differ. Without a direction of its own each run comes to about the same. */
export const DIRECTIONS = [
  'сдержанно: оставь нынешнюю идею и доведи её до ума – порядок, отступы, иерархия текста',
  'выразительнее: другой акцент и расстановка, чтобы главное было видно сразу',
  'смело: другая композиция того же содержимого, непохожая на нынешнюю',
]
const SIGN_IN = 'Claude Code не вошёл в аккаунт. Откройте терминал, выполните claude и войдите, затем повторите задачу. В приложении Tasweer есть кнопка входа на экране проектов.'
const TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep']
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.tasweer'])
const LIMIT = 1 << 20
/** Where the pictures of a request lie in the copy: a folder that is never compared, so they do not count as changes. */
const SHOWN = '.tasweer'

function* walk(root, dir = '') {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (SKIP.has(e.name) || /^\.env/.test(e.name)) continue
    const rel = path.posix.join(dir, e.name)
    if (e.isDirectory()) yield* walk(root, rel)
    else if (e.isFile()) yield rel
  }
}

/** Files git knows or would add. Ignored ones, such as .env with its secrets, stay out of the copy. */
const listFiles = (root) =>
  new Promise((resolve) => {
    execFile('git', ['ls-files', '-coz', '--exclude-standard'], { cwd: root, maxBuffer: 1 << 26 }, (error, out) =>
      resolve((error ? [...walk(root)] : out.split('\0').filter(Boolean)).filter((f) => !f.split('/').some((p) => SKIP.has(p)) && !/^\.env/.test(path.posix.basename(f)))))
  })

const isText = (buffer) => !buffer.subarray(0, 8000).includes(0)

async function copyProject(root, drafted) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-task-')))
  const before = new Map()
  const put = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), content)
    before.set(file, content.toString())
  }
  for (const file of await listFiles(root)) {
    const stat = fs.lstatSync(path.join(root, file), { throwIfNoEntry: false })
    if (!stat?.isFile() || stat.size > LIMIT) continue
    const content = fs.readFileSync(path.join(root, file))
    if (isText(content)) put(file, content)
  }
  for (const { file, code } of drafted) if (code !== null) put(file, code)
  return { dir, before }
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

/** The request and the later remarks to it, each with its pictures. */
const messages = ({ text, more = [], pictures = [] }) => [text, ...more].map((said, i) => ({ said, pictures: pictures[i] ?? [] }))

export function prompt(task, { uiDir }) {
  const said = messages(task).map(({ said, pictures }) => said + (pictures.length ? `\n(К этому приложены картинки: ${pictures.map((name) => `${SHOWN}/${name}`).join(', ')})` : ''))
  const shown = messages(task).some((m) => m.pictures.length)
  return `Ты правишь код сайта на React по комментарию, который оставили прямо на элементе страницы.

Элемент: ${task.label}
Место: ${task.file}:${task.line}
Код элемента:
${task.code}

Комментарий:
${said.join('\n\nУточнение: ')}

${task.variant ? `Это вариант ${task.variant} из ${DIRECTIONS.length}, остальные делают другие. Твоё направление – ${DIRECTIONS[task.variant - 1]}. Содержание и смысл сохрани.\n\n` : ''}Правила:
- Сделай только то, о чём просит комментарий. Остальной код не меняй.
- Используй готовые компоненты из ${uiDir} и токены проекта. Не пиши свои кнопки, поля и цвета, если такие уже есть.
- Вид должен работать и на телефоне, и на компьютере: без отступов и размеров в пикселях.
${shown ? `- Сначала открой приложенные картинки инструментом Read. Они показывают, что имеется в виду: снимок этого сайта или образец. Самих файлов на сайте не будет, не ссылайся на них в коде.\n` : ''}- Не добавляй зависимости и не меняй настройки сборки.
- Если просьбу нельзя выполнить, ничего не меняй и коротко объясни почему.
- В конце напиши одним-двумя предложениями простыми словами, что изменилось. На языке комментария.
`
}

/** What a tool call looks like to someone who just waits. */
const progress = ({ name, input }, dir) => {
  const file = String(input?.file_path ?? input?.path ?? '').replace(`${dir}/`, '')
  if (file.startsWith(`${SHOWN}/`)) return 'Смотрит картинку'
  return name === 'Edit' || name === 'Write' ? `Меняет ${file}` : name === 'Read' ? `Читает ${file}` : 'Ищет в коде'
}

/** A task must not go on alone after the editor is closed. */
const children = new Set()
process.on('exit', () => children.forEach((c) => c.kill()))

export class Tasks {
  /**
   * @param {{ root: string, uiDir: () => string, drafted: (task: object) => { file: string, code: string }[], picture?: (name: string) => string, changed: () => void }} host
   */
  constructor(host) {
    this.host = host
    this.running = new Map()
    this.waiting = []
  }

  create(input) {
    return { id: randomBytes(4).toString('hex'), created: new Date().toISOString(), status: 'waiting', step: '', answer: '', changes: [], more: [], pictures: [], ...input }
  }

  start(task) {
    Object.assign(task, { status: 'waiting', step: '', answer: '', changes: [] })
    this.waiting.push(task)
    this.next()
  }

  next() {
    while (this.running.size < PARALLEL && this.waiting.length) {
      const task = this.waiting.shift()
      const control = new AbortController()
      this.running.set(task.id, control)
      this.run(task, control.signal)
        .catch((error) => Object.assign(task, { status: 'failed', answer: error.message }))
        .finally(() => {
          this.running.delete(task.id)
          task.step = ''
          this.host.changed()
          this.next()
        })
    }
  }

  stop(task) {
    this.waiting = this.waiting.filter((t) => t !== task)
    this.running.get(task.id)?.abort()
    Object.assign(task, { status: 'failed', answer: 'Остановлено.', step: '' })
  }

  async run(task, signal) {
    task.status = 'running'
    task.step = 'Готовит копию проекта'
    this.host.changed()
    const { dir, before } = await copyProject(this.host.root, this.host.drafted(task))
    try {
      for (const name of messages(task).flatMap((m) => m.pictures)) {
        fs.mkdirSync(path.join(dir, SHOWN), { recursive: true })
        fs.copyFileSync(this.host.picture(name), path.join(dir, SHOWN, name))
      }
      const answer = await this.ask(prompt(task, { uiDir: this.host.uiDir() }), dir, signal, (step) => {
        task.step = step
        this.host.changed()
      })
      if (signal.aborted) return
      const changes = changesIn(dir, before)
      Object.assign(task, { answer, changes, status: changes.length ? 'review' : 'answered' })
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }

  /** One run of Claude Code without a terminal. It can read and edit the copy, and nothing else. */
  ask(text, cwd, signal, onStep) {
    return new Promise((resolve, reject) => {
      const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--tools', TOOLS.join(','), '--strict-mcp-config']
      const child = spawn(process.env.TASWEER_CLAUDE ?? 'claude', args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], signal })
      children.add(child)
      child.on('close', () => children.delete(child))
      let errors = ''
      let result = null
      child.stderr.on('data', (d) => (errors = (errors + d).slice(-2000)))
      child.stdin.on('error', () => {})
      child.stdin.end(text)
      createInterface({ input: child.stdout }).on('line', (line) => {
        let message
        try {
          message = JSON.parse(line)
        } catch {
          return
        }
        if (message.type === 'assistant') for (const part of message.message.content) if (part.type === 'tool_use') onStep(progress(part, cwd))
        if (message.type === 'result') result = message
      })
      child.on('error', (error) => {
        if (signal.aborted) return resolve('')
        reject(new Error(error.code === 'ENOENT' ? 'Claude Code не найден. Установите его, выполните в терминале claude и войдите, затем запустите задачу ещё раз.' : error.message))
      })
      child.on('close', () => {
        if (signal.aborted) return resolve('')
        if (result && !result.is_error) return resolve(String(result.result ?? '').trim())
        const reason = String(result?.result || errors || 'Claude Code завершился без ответа.').trim()
        reject(new Error(/not logged in|n't signed in|authentication error|\/login\b|invalid api key|authentication_error|OAuth token/i.test(reason) ? SIGN_IN : reason))
      })
    })
  }
}

/** For the editor: changes as patches, without whole files. */
export const plainTask = ({ changes, ...task }) => ({
  ...task,
  files: changes.map(({ file, before, after }) => ({
    file,
    patch: createTwoFilesPatch(file, file, before ?? '', after, '', '', { context: 2 }).split('\n').slice(4).join('\n'),
  })),
})
