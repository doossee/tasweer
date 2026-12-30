// Cuts Dart code into words. A string may have code in it, `'$n of ${items.length}'`, and that is cut into words too.

/** Kinds of words. */
export const END = 0
export const NAME = 1
export const NUMBER = 2
export const STRING = 3
export const SIGN = 4

/**
 * `v` is the word as it is written, `s` and `e` are its place in the code. A bracket knows the number of its other half, `m`, and a string has `parts`:
 * pieces of plain text, names after `$`, and code with words of its own.
 * @typedef {{ t: number, v: string, s: number, e: number, m: number, mark?: Mark, raw?: boolean, quote?: string, parts?: Part[] }} Word
 * @typedef {{ text: true, s: number, e: number } | { name: true, s: number, e: number } | { words: Word[], s: number, e: number }} Part
 * @typedef {{ id: string, s: number, e: number }} Mark the address that a draft has written before a widget
 */

/** What a draft writes into each widget to know it again, between its name and what it is told: a comment, which may stand anywhere. */
export const MARKED = /\/\*tsv [^*]*\*\//g
export const markOf = (id) => `/*tsv ${id}*/`

const LETTER = /[A-Za-z_$]/
const NAMED = /[A-Za-z_$][\w$]*/y
const COUNT = /0[xX][\da-fA-F_]+|(?:\d[\d_]*(?:\.\d[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?/y
// `>` always stands alone here: two of them may close two lists of types, or be one sign, and only the reader knows which.
const SIGNS = /\.\.\.\?|\.\.\.|\?\.\.|\.\.|\?\.|\?\?=|\?\?|=>|==|!=|<<=|<<|<=|&&|\|\||\+\+|--|\+=|-=|\*=|\/=|~\/=|~\/|%=|&=|\|=|\^=|[<>=!~?:;,.()[\]{}@#+\-*/%&|^]/y
const OTHER = { ')': '(', ']': '[', '}': '{' }

export class DartError extends SyntaxError {
  /** @param {number} at where in the code */
  constructor(message, at) {
    super(message)
    this.at = at
  }
}

const matchAt = (re, code, at) => {
  re.lastIndex = at
  return re.exec(code)?.[0]
}

/**
 * @param {string} code
 * @param {{ s: number, e: number }[]} comments all that are met go here
 * @param {number} [from]
 * @param {boolean} [inside] the code stands in a string, and ends with the bracket that nothing has opened
 * @returns {{ words: Word[], end: number }}
 */
export function lex(code, comments, from = 0, inside = false) {
  const words = []
  const open = []
  let mark
  let at = from
  const add = (t, s, e, more) => {
    const word = { t, v: code.slice(s, e), s, e, m: -1, ...more }
    if (mark) word.mark = mark
    mark = undefined
    words.push(word)
    at = e
    return word
  }
  if (!inside && code.startsWith('#!')) at = code.indexOf('\n') < 0 ? code.length : code.indexOf('\n')
  while (at < code.length) {
    const c = code[at]
    if (c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\uFEFF') {
      at++
      continue
    }
    if (c === '/' && code[at + 1] === '/') {
      const end = code.indexOf('\n', at)
      comments.push({ s: at, e: end < 0 ? code.length : end })
      at = end < 0 ? code.length : end
      continue
    }
    if (c === '/' && code[at + 1] === '*') {
      const end = noteEnd(code, at)
      const id = code.startsWith('/*tsv ', at) && code.slice(at + 6, end - 2)
      if (id) mark = { id, s: at, e: end }
      else comments.push({ s: at, e: end })
      at = end
      continue
    }
    if (c === '"' || c === "'" || (c === 'r' && (code[at + 1] === '"' || code[at + 1] === "'"))) {
      const s = at
      const { e, ...more } = readString(code, at, comments)
      add(STRING, s, e, more)
      continue
    }
    if (LETTER.test(c)) {
      add(NAME, at, at + matchAt(NAMED, code, at).length)
      continue
    }
    if ((c >= '0' && c <= '9') || (c === '.' && code[at + 1] >= '0' && code[at + 1] <= '9')) {
      add(NUMBER, at, at + matchAt(COUNT, code, at).length)
      continue
    }
    const sign = matchAt(SIGNS, code, at)
    if (!sign) throw new DartError(`Непонятный знак ${JSON.stringify(c)}`, at)
    if (sign === '(' || sign === '[' || sign === '{') open.push(words.length)
    else if (OTHER[sign]) {
      if (inside && !open.length && sign === '}') {
        words.push({ t: END, v: '', s: at, e: at, m: -1 })
        return { words, end: at }
      }
      const other = open.pop()
      if (other === undefined || words[other].v !== OTHER[sign]) throw new DartError(`Скобка ${sign} без пары`, at)
      words[other].m = words.length
      add(SIGN, at, at + 1).m = other
      continue
    }
    add(SIGN, at, at + sign.length)
  }
  if (open.length || inside) throw new DartError('Скобка не закрыта', open.length ? words[open.at(-1)].s : from)
  words.push({ t: END, v: '', s: code.length, e: code.length, m: -1 })
  return { words, end: at }
}

/** Notes of this kind may stand in one another. */
function noteEnd(code, from) {
  let deep = 1
  let at = from + 2
  while (deep) {
    const next = /\/\*|\*\//g
    next.lastIndex = at
    const found = next.exec(code)
    if (!found) throw new DartError('Комментарий не закрыт', from)
    deep += found[0] === '/*' ? 1 : -1
    at = next.lastIndex
  }
  return at
}

function readString(code, from, comments) {
  const raw = code[from] === 'r'
  let at = from + (raw ? 1 : 0)
  const one = code[at]
  const quote = code.startsWith(one.repeat(3), at) ? one.repeat(3) : one
  at += quote.length
  const parts = []
  let s = at
  const text = (e) => void (e > s && parts.push({ text: true, s, e }))
  for (;;) {
    if (at >= code.length || (quote.length === 1 && code[at] === '\n')) throw new DartError('Строка не закрыта', from)
    if (code.startsWith(quote, at)) {
      text(at)
      return { e: at + quote.length, parts, quote, raw }
    }
    if (!raw && code[at] === '\\') at += 2
    else if (!raw && code[at] === '$' && code[at + 1] === '{') {
      text(at)
      const { words, end } = lex(code, comments, at + 2, true)
      parts.push({ words, s: at, e: end + 1 })
      s = at = end + 1
    } else if (!raw && code[at] === '$') {
      const name = code.slice(at + 1).match(/^[A-Za-z_]\w*/)?.[0]
      if (!name) throw new DartError('После $ нужно имя', at)
      text(at)
      parts.push({ name: true, s: at, e: at + 1 + name.length })
      s = at = at + 1 + name.length
    } else at++
  }
}

const ESCAPES = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v' }
/** What a piece of a string says. */
export function said(code, { s, e }, { raw, quote }) {
  const text = code.slice(s, e)
  const plain = raw ? text : text.replace(/\\(?:u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|([\s\S]))/g, (_, long, short, two, one) => (one === undefined ? String.fromCodePoint(Number.parseInt(long ?? short ?? two, 16)) : (ESCAPES[one] ?? one)))
  return plain.replace(/\r\n/g, '\n')
}

/** Words as they go between such quotes. */
export function written(value, { raw, quote }) {
  if (raw) return value.includes(quote[0]) || (quote.length === 1 && /[\r\n]/.test(value)) ? null : value
  const text = value.replace(/[\\$]/g, '\\$&').replaceAll(quote[0], `\\${quote[0]}`)
  return quote.length === 1 ? text.replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') : text
}
