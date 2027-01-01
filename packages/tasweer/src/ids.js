// Addresses: "src/App.tsx:12:5" is the element that begins there in the file, "src/App.tsx:+a1b2c3d4:0" one that an edit has brought.
import { MARKED } from './dart/lex.js'
import { EditError } from './errors.js'
import { MARK } from './parse.js'

/** Id of the n-th element that an edit brought to the page. */
export const bornId = (file, uid, n = 0) => `${file}:+${uid}:${n}`

/**
 * Ids for all that an edit has brought, one after another, but for those that stand there already.
 * @returns {() => string} gives the next one
 */
export function bornIn({ file, elements }, uid) {
  let n = 0
  return () => {
    while (elements.has(bornId(file, uid, n))) n++
    return bornId(file, uid, n++)
  }
}

/** Why there is no such block among the drafts: the page may show one that is only being tried on. */
export const missing = (id) => new EditError(id?.includes(':+trial:') ? 'Этого блока пока нет в коде. Сначала закончите выбор в «Изменениях».' : 'Элемент не найден: файл изменился. Обновите страницу редактора.')

/** Whatever comes or goes beside a text shifts it, so it is known by its words too. */
export function placeOf(texts, { index, was }) {
  if (was === undefined || texts.some((t) => t.index === index && t.value === was)) return index
  const same = texts.filter((t) => t.value === was)
  return same.length === 1 ? same[0].index : -1
}

/** In a class of Angular a tag may stand between quotes, with a sign before its own, and what the class says of its tag has the address in a comment. */
const IN_TAG = new RegExp(` /\\* ${MARK}="[^"]*" \\*/| ${MARK}=(\\\\?)"[^"\\\\]*\\1"`, 'g')
/** Code of a draft without the addresses that its elements carry. */
export const unmarked = (code) => code.replace(IN_TAG, '').replace(MARKED, '')
/** What a piece of code says, wherever it stands. */
export const sourceOf = (mod, node) => unmarked(mod.code.slice(node.start, node.end)).replace(/\s+/g, ' ')
