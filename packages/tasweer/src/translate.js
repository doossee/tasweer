// Asks Claude for the words of other languages, when a phrase was changed in one of them only.
import os from 'node:os'
import { called } from './called.js'
import { ask, dataOf } from './claude.js'
import { slotsOf } from './slots.js'

const shape = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const ANSWER = shape({ phrases: { type: 'array', items: shape({ number: { type: 'integer' }, language: { type: 'string' }, text: { type: 'string' } }) } })
/** What the code puts into a phrase, and the tags in it. Forms for one and many inside of one phrase are words too. */
const holes = (text) => (/\{\s*\w+\s*,/.test(text) ? '' : [...slotsOf(text), ...(text.match(/<\/?[\w-]+\s*\/?>/g) ?? [])].sort().join())

/**
 * @param {ReturnType<import('./project.js').Project['behind']>} asked
 * @param {AbortSignal} signal
 * @param {string} [platform] the kind of the project
 * @returns {Promise<Record<string, string>[]>} the words by what the languages are named `as`, for each of the phrases. Those that have lost a part the code fills in are left out
 */
export async function translate(asked, signal, platform) {
  const { of, at } = called(platform)
  const said = (words) => Object.entries(words).map(([language, text]) => `${language}: ${JSON.stringify(text)}`).join(', ')
  const near = [...new Set(asked.flatMap((p) => p.near.map(said)))].slice(0, 40)
  const text = [
    `Человек изменил слова ${at} на одном языке. Переведи их на остальные языки ${of}.`,
    ...asked.map((p, i) => [`Фраза ${i + 1}, ключ ${p.key}`, ...p.own.map((e) => `${e.as}, новые слова: ${JSON.stringify(e.value)}`), ...p.left.map((l) => `${l.as}, как сейчас: ${JSON.stringify(l.value)}`)].join('\n')),
    near.length > 0 && `Другие фразы ${of} рядом с ними:\n${near.join('\n')}`,
    [
      'Правила:',
      '- Для каждой фразы нужен перевод новых слов на каждый язык, у которого написано «как сейчас». Если слова на этом языке и так говорят то же самое, верни их без изменений.',
      `- Это надписи ${at}. Термины, тон, заглавные буквы и точка в конце такие же, как в словах «как сейчас» и в фразах рядом.`,
      '- Части в фигурных скобках, такие части, как %s и @name, и теги в угловых скобках перенеси без изменений.',
      asked.some((p) => p.left.some((l) => l.as !== l.locale)) && '- ru_one, ru_few, ru_many, en_other и подобные – формы одной фразы для разных чисел. Каждая нужна отдельно, со словом в форме для своего числа, и на языке новых слов тоже.',
      '- number: номер фразы, language: язык или форма так, как они названы здесь, text: только сам перевод.',
    ].filter(Boolean).join('\n'),
  ].filter(Boolean).join('\n\n')
  const answer = await ask(text, os.tmpdir(), AbortSignal.any([signal, AbortSignal.timeout(180_000)]), { tools: [], flags: [['--no-session-persistence']], schema: ANSWER, model: 'haiku' })
  const found = dataOf(answer)?.phrases
  if (!Array.isArray(found)) throw new Error('Claude не ответил.')
  return asked.map((p, i) => Object.fromEntries(p.left.flatMap(({ locale, as, value }) => {
    const words = found.find((f) => f?.number === i + 1 && f.language === as)?.text?.trim?.()
    // "{{count}} минут" may well say "минута" for one.
    const fits = [p.own[0].value, ...(as !== locale ? [value] : [])].some((said) => holes(said) === holes(words ?? ''))
    return words && fits ? [[as, words]] : []
  })))
}
