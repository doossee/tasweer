// Asks Claude for the words of other languages, when a phrase was changed in one of them only.
import os from 'node:os'
import { ask, dataOf } from './claude.js'

const shape = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const ANSWER = shape({ phrases: { type: 'array', items: shape({ number: { type: 'integer' }, language: { type: 'string' }, text: { type: 'string' } }) } })
/** What the code puts into a phrase, and the tags in it. Forms for one and many inside of one phrase are words too. */
const holes = (text) => (/\{\s*\w+\s*,/.test(text) ? '' : (text.match(/\{\{?[^{}]*\}\}?|<\/?[\w-]+\s*\/?>/g) ?? []).sort().join())

/**
 * @param {ReturnType<import('./project.js').Project['behind']>} asked
 * @returns {Promise<Record<string, string>[]>} the words by language, for each of the phrases. Those that have lost a part the code fills in are left out
 */
export async function translate(asked, signal) {
  const said = (words) => Object.entries(words).map(([language, text]) => `${language}: ${JSON.stringify(text)}`).join(', ')
  const near = [...new Set(asked.flatMap((p) => p.near.map(said)))].slice(0, 40)
  const text = [
    'Человек изменил слова на сайте на одном языке. Переведи их на остальные языки сайта.',
    ...asked.map((p, i) => [`Фраза ${i + 1}, ключ ${p.key}`, ...p.own.map((e) => `${e.locale}, новые слова: ${JSON.stringify(e.value)}`), ...p.left.map((l) => `${l.locale}, как сейчас: ${JSON.stringify(l.value)}`)].join('\n')),
    near.length > 0 && `Другие фразы сайта рядом с ними:\n${near.join('\n')}`,
    [
      'Правила:',
      '- Для каждой фразы нужен перевод новых слов на каждый язык, у которого написано «как сейчас». Если слова на этом языке и так говорят то же самое, верни их без изменений.',
      '- Это надписи на сайте. Термины, тон, заглавные буквы и точка в конце такие же, как в словах «как сейчас» и в фразах рядом.',
      '- Части в фигурных скобках и теги в угловых скобках перенеси без изменений.',
      '- number: номер фразы, language: язык так, как он назван здесь, text: только сам перевод.',
    ].join('\n'),
  ].filter(Boolean).join('\n\n')
  const answer = await ask(text, os.tmpdir(), AbortSignal.any([signal, AbortSignal.timeout(180_000)]), { tools: [], flags: [['--no-session-persistence']], schema: ANSWER, model: 'haiku' })
  const found = dataOf(answer)?.phrases
  if (!Array.isArray(found)) throw new Error('Claude не ответил.')
  return asked.map((p, i) => Object.fromEntries(p.left.flatMap(({ locale }) => {
    const words = found.find((f) => f?.number === i + 1 && f.language === locale)?.text?.trim?.()
    return words && holes(words) === holes(p.own[0].value) ? [[locale, words]] : []
  })))
}
