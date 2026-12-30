// Values of a file in YAML: lists of data, and what an article tells of itself before it begins. All that matters here is where each value stands,
// what it says, and how another one is written in its place. What is not read is left alone.

/** What may stand before a value and is no part of it: `&tea`, `!!str`. */
const MARKS = /(?:[&!][^\s,[\]{}]*(?:[ \t]+|(?=\r?\n|$)))*/y
/** What a value is called, with the colon after it. Within a name a colon has something right after it. */
const NAME = /(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\n]|'')*)'|((?![-?:](?:\s|$))[^\s#&*!|>'"%@`,[\]{}](?:[^\n#:]|:(?=\S)|(?<=\S)#)*?))[ \t]*:(?=\s|$)/y
/** What begins a text of several lines: `about: >-`. It may tell how far these are from the edge. */
const BLOCK = /[|>](?:[-+]?([1-9])?|([1-9])[-+])(?:[ \t]+#[^\n]*|[ \t]*)(?=\r?\n|$)/y
const ESCAPE = /\\(?:x([\dA-Fa-f]{2})|u([\dA-Fa-f]{4})|U([\dA-Fa-f]{8})|(\r?\n[ \t]*)|([^]))/y
const SIGNS = { 0: '\0', a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', N: '\x85', _: '\xa0', L: '\u2028', P: '\u2029' }
const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?$/

/**
 * @typedef {object} Value
 * @property {string} text what it says, with one space for every gap
 * @property {number[]} at where each sign of the text stands in the file, and where the last one ends
 * @property {number} start where it begins, together with its quote
 * @property {number} end
 * @property {string | null} name what it is called, or the list that it is in
 * @property {'' | '"' | "'" | '|'} way bare, in quotes, or as a text of several lines
 * @property {boolean} isFlow it is between brackets, where a comma ends it
 * @property {object} of the same for all values of one thing
 */

/** What signs with their places say. */
function said(signs, end) {
  let text = ''
  const at = []
  for (const [sign, place] of signs) {
    const isGap = /\s/.test(sign)
    if (isGap && (!text || text.endsWith(' '))) continue
    text += isGap ? ' ' : sign
    at.push(place)
  }
  if (!text.endsWith(' ')) return { text, at: [...at, end] }
  return { text: text.slice(0, -1), at }
}

/** Every value of a piece of a file, in order. @returns {Value[]} */
export function valuesIn(code, from = 0, to = code.length) {
  /** @type {Value[]} */
  const values = []
  const lineEnd = (at) => {
    const end = code.indexOf('\n', at)
    return end < 0 || end > to ? to : end
  }
  const after = (way, at) => {
    way.lastIndex = at
    return way.exec(code)
  }

  function quoted(start) {
    const quote = code[start]
    const signs = []
    let at = start + 1
    for (; at < to && (code[at] !== quote || (quote === "'" && code[at + 1] === quote)); ) {
      const [all, x, u, U, line, sign] = (quote === '"' && code[at] === '\\' && after(ESCAPE, at)) || [code[at], '', '', '', undefined, code[at]]
      const hex = x || u || U
      const says = hex ? String.fromCodePoint(Math.min(Number.parseInt(hex, 16), 0x10ffff)) : line !== undefined ? '' : all.length > 1 ? (SIGNS[sign] ?? sign) : sign
      for (const one of says.split('')) signs.push([one, at])
      at += quote === "'" && sign === quote ? 2 : all.length
    }
    return at < to ? { ...said(signs, at), start, end: at + 1, way: quote } : null
  }

  /** Words without quotes. In a list between brackets they end with a comma, and elsewhere with the line, unless the next one is further from the edge. */
  function bare(start, depth, isFlow) {
    const signs = []
    let [at, end] = [start, start]
    for (;;) {
      const stop = lineEnd(at)
      let isLast = false
      for (; at < stop; at++) {
        const sign = code[at]
        isLast = (sign === '#' && /\s/.test(code[at - 1])) || (isFlow && (/[,[\]{}]/.test(sign) || (sign === ':' && /[\s,[\]{}]/.test(code[at + 1] ?? ' '))))
        if (isLast) break
        signs.push([sign, at])
        if (!/\s/.test(sign)) end = at + 1
      }
      if (isLast) break
      let next = stop + 1
      while (next < to && !code.slice(next, lineEnd(next)).trim()) next = lineEnd(next) + 1
      if (next >= to) break
      const first = next + code.slice(next, lineEnd(next)).search(/\S/)
      if (code[first] === '#' || (!isFlow && (first - next <= depth || after(NAME, first)))) break
      signs.push([' ', end])
      at = first
    }
    return { ...said(signs, end), start, end, way: '' }
  }

  function block(start, depth) {
    const head = after(BLOCK, start)
    if (!head) return null
    const given = Number(head[1] ?? head[2] ?? 0)
    let far = given && Math.max(depth, 0) + given
    const signs = []
    let [at, end] = [lineEnd(start) + 1, 0]
    for (; at < to; at = lineEnd(at) + 1) {
      const stop = lineEnd(at)
      const line = code.slice(at, stop)
      if (line.trim()) {
        const column = line.search(/[^ ]/)
        far ||= column
        if (column < far || column <= depth) break
        for (let i = at + far; i < stop; i++) signs.push([code[i], i])
        end = at + line.trimEnd().length
      }
      signs.push(['\n', stop])
    }
    const { text, at: places } = said(signs, end)
    return { text, at: places, start: places[0] ?? at, end, way: '|', next: at }
  }

  /** `[tea, { name: cups }]`. Returns where it ends. Nobody writes that many brackets into one another. */
  function flow(start, name, deep = 0) {
    if (deep > 100) return to
    const [isList, of] = [code[start] === '[', {}]
    let [at, called] = [start + 1, null]
    while (at < to) {
      const sign = code[at]
      if (sign === '#' && /\s/.test(code[at - 1])) at = lineEnd(at)
      else if (/[\s,]/.test(sign)) {
        if (sign === ',') called = null
        at++
      } else if (sign === ']' || sign === '}') return at + 1
      else if (sign === '[' || sign === '{') {
        at = flow(at, called ?? name, deep + 1)
        called = null
      } else {
        at += after(MARKS, at)[0].length
        const isQuoted = code[at] === '"' || code[at] === "'"
        const one = isQuoted ? quoted(at) : bare(at, 0, true)
        if (!one) return to
        const next = one.end + code.slice(one.end, lineEnd(one.end)).search(/\S|$/)
        if (code[next] === ':' && (isQuoted || /[\s,[\]{}]/.test(code[next + 1] ?? ' '))) {
          called = one.text
          at = next + 1
          continue
        }
        // What stands alone in `{ tea }` is a name without a value.
        if (one.text && (isList || called !== null) && !(one.way === '' && one.text.startsWith('*'))) values.push({ ...one, name: called ?? name, isFlow: true, of: isList ? {} : of })
        called = null
        at = Math.max(one.end, at + 1)
      }
    }
    return to
  }

  /** What the next line may be a part of: names and marks of lists, with how far each is from the edge. */
  const over = []
  const all = {}
  for (let line = from; line < to; ) {
    const stop = lineEnd(line)
    let at = line + code.slice(line, stop).search(/\S|$/)
    if (/^(#|(---|\.\.\.)(\s|$)|%|\?\s)/.test(code.slice(at, stop))) at = stop
    while (at < stop) {
      const column = at - line
      const isItem = code[at] === '-' && /\s/.test(code[at + 1] ?? ' ')
      // A list may be as far from the edge as its name.
      while (over.length && (over.at(-1).column > column || (over.at(-1).column === column && (!isItem || over.at(-1).isItem)))) over.pop()
      const parent = over.at(-1)
      if (isItem) {
        over.push({ column, name: parent?.name ?? null, isItem })
        at += 1 + code.slice(at + 1, stop).search(/\S|$/)
        if (code[at] === '#') at = stop
        continue
      }
      const named = after(NAME, at)
      if (!named) break
      over.push({ column, name: named[1] ?? named[2] ?? named[3], of: parent ?? all })
      at = NAME.lastIndex
      break
    }
    line = stop + 1
    at += code.slice(at, stop).search(/\S|$/)
    at += after(MARKS, at)[0].length
    if (at >= stop || /[\r#*%@`,\]}]/.test(code[at])) continue
    const { column: depth = -1, name = null, of } = over.at(-1) ?? {}
    if (code[at] === '[' || code[at] === '{') {
      line = lineEnd(flow(at, name)) + 1
      continue
    }
    const one = /["']/.test(code[at]) ? quoted(at) : /[|>]/.test(code[at]) ? block(at, depth) : bare(at, depth, false)
    if (!one) continue
    const { next, ...value } = one
    if (value.text) values.push({ ...value, name, isFlow: false, of: of ?? {} })
    line = next ?? lineEnd(value.end) + 1
  }
  return values
}

/** Without quotes these are read as words, and not as a number, a day, or a part of YAML. */
const isBare = (words, was, isFlow) =>
  (NUMBER.test(was) && NUMBER.test(words)) ||
  (/^(\p{L}|\p{N}.*\p{L}{2}|[«„“”‘’—–…(№$€£₽•→←])/u.test(words) && !/:(\s|$)|\s#|[\u0000-\u001f]/.test(words) && !/^(true|false|yes|no|on|off|null|y|n)$/i.test(words) && !(isFlow && /[,[\]{}]/.test(words)))

/**
 * The file with other words in a value of it.
 * @param {Value} value
 * @param {{ from: number, to: number, words: string }[]} changes in order, by the signs of what it says
 */
export function withWords(code, { text, at, start, end, way, isFlow }, changes) {
  const made = (all, write, place = (i) => i) => changes.reduceRight((all, { from, to, words }) => all.slice(0, place(from)) + write(words) + all.slice(place(to)), all)
  const put = (write = String) => made(code, write, (i) => at[i])
  const next = made(text, String)
  if (way === '|') return put()
  if (way === '"') return put((words) => JSON.stringify(words).slice(1, -1))
  if (way === "'" ? !changes.some(({ words }) => /['\\\n]/.test(words)) : isBare(next, text, isFlow)) return put()
  return code.slice(0, start) + JSON.stringify(next) + code.slice(end)
}
