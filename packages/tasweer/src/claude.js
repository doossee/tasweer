// Claude Code on this computer, run without a terminal.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { createInterface } from 'node:readline'

const SIGN_IN = 'Claude Code не вошёл в аккаунт. Откройте терминал, выполните claude и войдите, затем повторите. В приложении Tasweer есть кнопка входа в списке слева.'
/** Where the pictures of a request lie in the copy: a folder that is never compared, so they do not count as changes. */
export const SHOWN = '.tasweer'

/** The conversation that was to be continued is no longer on this computer. */
export class Lost extends Error {}

/** What a tool call looks like to someone who just waits. */
const progress = ({ name, input }) => {
  const file = String(input?.file_path ?? input?.path ?? '')
  if (path.basename(path.dirname(file)) === SHOWN) return 'Смотрит картинку'
  return name === 'Edit' || name === 'Write' ? `Меняет ${path.basename(file)}` : name === 'Read' ? `Читает ${path.basename(file)}` : 'Ищет в коде'
}

/** "resets 5:30pm (Asia/Tashkent)", "resets Oct 9 at 5pm": the time is the one of this computer. */
function backAt(reason) {
  const [, month, day, hour, minutes = '00', half] = /resets? (?:at )?(?:([a-z]{3})[a-z]* (\d+),? (?:\d{4},? )?(?:at )?)?(\d{1,2})(?::(\d\d))? ?([ap])m\b/i.exec(reason) ?? []
  if (!hour) return 'Попробуйте позже.'
  const date = month ? `${new Date(`${month} ${day}, 2000`).toLocaleDateString('ru', { day: 'numeric', month: 'long' })} ` : ''
  return `Снова заработает ${date}в ${(hour % 12) + (/p/i.test(half) ? 12 : 0)}:${minutes}.`
}

/** In words for the person, who does not see the terminal. */
export function explain(reason) {
  if (/not logged in|n't signed in|authentication error|\/login\b|invalid api key|authentication_error|OAuth token/i.test(reason)) return SIGN_IN
  if (/hit your .*limit|(usage|session|weekly|hour) limit|rate.?limit/i.test(reason)) return `Лимит Claude исчерпан. ${backAt(reason)}`
  return reason
}

/** Claude must not go on alone after the editor is closed. */
const children = new Set()
process.on('exit', () => children.forEach((c) => c.kill()))

const nothing = () => {}

/**
 * One run of Claude Code. It gets the tools it is given and nothing else.
 * @param {{
 *   tools: string[],
 *   flags?: string[][],
 *   model?: string | null,
 *   resume?: string,
 *   schema?: object,
 *   onStep?(step: string): void,
 *   onWords?(text: string): void,
 *   onSession?(id: string): void,
 * }} options `schema` asks for an answer in this shape, `resume` continues an earlier conversation
 * @returns {Promise<{ text: string, data?: object }>} the answer, empty when the run was stopped
 */
export function ask(text, cwd, signal, options, without = []) {
  const { tools, flags = [], model, resume, schema, onStep = nothing, onWords = nothing, onSession = nothing } = options
  const all = [
    ['--output-format', 'stream-json'], ['--verbose'], ['--include-partial-messages'], ['--tools', tools.join(',')], ['--strict-mcp-config'], ...flags,
    ...(schema ? [['--json-schema', JSON.stringify(schema)]] : []), ...(model ? [['--model', model]] : []), ...(resume ? [['--resume', resume]] : []),
  ]
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.TASWEER_CLAUDE ?? 'claude', ['-p', ...all.filter(([name]) => !without.includes(name)).flat()], { cwd, stdio: ['pipe', 'pipe', 'pipe'], signal })
    children.add(child)
    child.on('close', () => children.delete(child))
    let errors = ''
    let result = null
    let words = ''
    child.stderr.on('data', (d) => (errors = (errors + d).slice(-2000)))
    child.stdin.on('error', nothing)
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
      if (signal.aborted) return resolve({ text: '' })
      reject(new Error(error.code === 'ENOENT' ? 'Claude Code не найден. Установите его, выполните в терминале claude и войдите, затем попробуйте ещё раз.' : error.message))
    })
    child.on('close', () => {
      if (signal.aborted) return resolve({ text: '' })
      if (result && !result.is_error && !/^error/.test(result.subtype ?? '')) return resolve({ text: String(result.result ?? '').trim(), data: result.structured_output })
      const reason = String(result?.result || result?.errors?.join('\n') || errors || 'Claude Code завершился без ответа.').trim()
      if (resume && /no conversation found/i.test(`${reason} ${errors}`)) return reject(new Lost(reason))
      // An older Claude Code does without what it does not know yet.
      const unknown = reason.match(/unknown option '(--[\w-]+)/)?.[1]
      if (unknown && !without.includes(unknown) && unknown !== '--tools') return resolve(ask(text, cwd, signal, options, [...without, unknown]))
      reject(new Error(explain(reason)))
    })
  })
}

/** The answer in the shape that was asked for. An older Claude Code writes it as text, sometimes with words around it. */
export function dataOf({ text, data }) {
  if (data && typeof data === 'object') return data
  const [from, to] = [text.indexOf('{'), text.lastIndexOf('}')]
  try {
    return from < 0 ? null : JSON.parse(text.slice(from, to + 1))
  } catch {
    return null
  }
}
