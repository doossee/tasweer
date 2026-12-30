// Words that a site keeps in files of their own: long texts, like help and articles, and lists of data. Nothing on the page tells which words of such a file
// are which, so they are found by what they say and by what stands around them. Marks, links and lines of the file stay as they are, and only the words change.
import { diffArrays } from 'diff'
import { findLiterals, literalsBy, plainText, TECHNICAL } from './literals.js'
import { valuesIn, withWords } from './yaml.js'

export const isText = (file) => /\.(md|mdx|markdown)$/i.test(file)
/** Whether a file may have long texts: articles, and data in YAML, which articles begin with too. */
export const mayTell = (file) => isText(file) || /\.ya?ml$/i.test(file)
export const isProse = (file) => mayTell(file) || /\.json$/i.test(file)

/** What a sign on the page may be written as, beside itself. */
const WRITTEN = {
  '&': ['&amp;'], '<': ['&lt;'], '>': ['&gt;'], '"': ['&quot;'], "'": ['&#39;', '&apos;'], '«': ['&laquo;'], '»': ['&raquo;'], '“': ['&ldquo;', '"'], '”': ['&rdquo;', '"'], '„': ['&bdquo;'], '‘': ['&lsquo;', "'"], '’': ['&rsquo;', "'"],
  '—': ['&mdash;', '---', '--'], '–': ['&ndash;', '--'], '…': ['&hellip;', '...'], '©': ['&copy;', '(c)', '(C)'], '→': ['&rarr;'], '←': ['&larr;'],
  '\\': ['&#92;'], '`': ['&#96;'], '*': ['&#42;'], _: ['&#95;'], '[': ['&#91;'], ']': ['&#93;'],
}
/** A line of a long text may go on in the next one, that of a quote too. */
const GAP = /(?:[ \t\u00a0]|&nbsp;|\r?\n[ \t]*(?:>[ \t]*)*(?=\S))+/y
const isLetter = (sign) => /[\p{L}\p{N}]/u.test(sign ?? '')

/** Where each sign of a text stands in the code, with the end of the last one, when the text begins at this place. */
function readAt(code, start, text) {
  const signs = [start]
  let at = start
  for (const sign of text.split('')) {
    if (sign === ' ') {
      GAP.lastIndex = at
      const gap = GAP.exec(code)
      if (!gap) return null
      at += gap[0].length
    } else if (code[at] === sign) at++
    else if (code[at] === '\\' && code[at + 1] === sign) at += 2
    else {
      const other = WRITTEN[sign]?.find((other) => code.startsWith(other, at))
      if (!other) return null
      at += other.length
    }
    signs.push(at)
  }
  // A piece of a longer word is another word.
  return (isLetter(code[at]) && isLetter(text.at(-1))) || (isLetter(code[start - 1]) && isLetter(text[0])) ? null : signs
}

/** What a file tells of itself before the text begins. One with data does nothing else. */
const aboutIn = (code, file = '') => (/\.ya?ml$/i.test(file) ? code.length : (code.match(/^---\r?\n[^]*?\n---[ \t]*(?:\r?\n|$)/)?.[0].length ?? 0))

/** `"title": ` before a place of a file with data. */
const nameAt = (code, at) => code.slice(Math.max(0, at - 200), at).match(/"([^"\n]*)"\s*:\s*$/)?.[1] ?? null
const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?$/
/** Words of a file with data, `"title": "Orders"`, and its numbers. */
function findData(code, text) {
  const found = []
  const [first] = text.split(' ')
  if (NUMBER.test(text)) for (const { index } of code.matchAll(new RegExp(`(?<=[:[,]\\s*)${text.replace('.', '\\.')}(?=\\s*[,\\]}])`, 'g'))) found.push({ text, start: index, end: index + text.length, name: nameAt(code, index), isNumber: true })
  for (const { 0: said, index: start } of code.matchAll(/"(?:[^"\\\n]|\\["\\/bfnrt]|\\u[\da-f]{4})*"/gi)) {
    const end = start + said.length
    if ((!said.includes('\\') && !said.includes(first)) || /^\s*:/.test(code.slice(end, end + 40)) || plainText(JSON.parse(said)) !== text) continue
    found.push({ text, start, end, name: nameAt(code, start) })
  }
  return found.filter((place) => !TECHNICAL.has(place.name)).sort((a, b) => a.start - b.start)
}

/** What only shows how something is written: blocks of code, and words between backticks. */
const SAMPLES = /^[ \t>]*(`{3,}|~{3,})[^\n]*\n[^]*?(?:^[ \t>]*\1[`~]*[ \t]*$|$(?![^]))|(?<![`\\])(`+)(?!`)[^\n]*?(?<!`)\2(?!`)/gm
/** How a long text names a picture: `![Tea](/images/tea.jpg "Green tea")`, `<img src="/images/tea.jpg">`, and `[tea]: /images/tea.jpg` for a `![Tea][tea]` before it. */
const PICTURES = [
  /!\[(?<about>(?:[^\]\\]|\\.)*)\]\(\s*(?:<(?<whole>[^<>\n]*)>|(?<address>(?:[^\s()<>\\]|\\.|\([^\s()]*\))+))/dg,
  /<[\w.]+\s[^<>]*?(?<![\w-])(?!(?:href|to|alt|title|id|class|className)\b)\w+\s*=\s*(["'])(?<address>[^"'\n]+)\1/dg,
  /^ {0,3}\[[^\]\n]+\]:\s*<?(?<address>[^\s<>]+)/dgm,
]
/** `cover: /images/tea.jpg`, or one of a list of them. */
const ADDRESS = /^(?=.*[./])[^\s"'#][^"'\n]*$/
/** What tells of a thing what it is. */
const CALLED = ['title', 'name', 'label']

/**
 * Places of a long text that may name a picture.
 * @returns {{ address: string, start: number, end: number, about: string | null, isSign: boolean }[]} `about` is what the text says of it, and one that `isSign` stands for the text itself, before it begins
 */
export function picturesIn(code, file) {
  const body = aboutIn(code, file)
  const values = body ? valuesIn(code, 0, body) : []
  const names = new Map()
  for (const { name, text, of } of values) if (CALLED.includes(name) && !names.has(of)) names.set(of, text)
  const title = isText(file) ? values.find((value) => value.name === 'title')?.text : null
  const signs = values.flatMap(({ text, at, of }) => {
    // One that is written in an unusual way is better left alone.
    const isIt = ADDRESS.test(text) && code.slice(at[0], at.at(-1)) === text
    return isIt ? [{ address: text, start: at[0], end: at.at(-1), about: names.get(of) ?? title ?? null, isSign: true }] : []
  })
  const read = body < code.length ? code.replace(SAMPLES, (all) => all.replace(/[^\n]/g, ' ')) : ''
  const found = PICTURES.flatMap((way) => [...read.matchAll(way)]).filter((m) => m.index >= body).map(({ groups, indices }) => {
    const name = groups.whole === undefined ? 'address' : 'whole'
    const [start, end] = indices.groups[name]
    return { address: groups[name].replace(/&amp;/g, '&').replace(/\\([!-/:-@[-`{-~])/g, '$1'), start, end, about: groups.about || null, isSign: false }
  })
  return [...signs, ...found].sort((a, b) => a.start - b.start)
}

/** Where a text says this, from its first sign to the last one. */
function* readIn(code, text, from = 0) {
  const isPlain = isLetter(text[0])
  for (let at = from; text && at < code.length; at++) {
    if (isPlain && (at = code.indexOf(text[0], at)) < 0) return
    const signs = readAt(code, at, text)
    if (!signs) continue
    yield signs
    at = signs.at(-1) - 1
  }
}

/** What nobody reads of all that data say. */
const UNREAD = new Set(['id', 'key', 'slug', 'layout', 'class', 'className', 'href', 'src', 'to', 'path'])
/** The longest word tells soon enough that a file has nothing of it. */
const wordOf = (text) => (text.match(/[\p{L}\p{N}]+/gu) ?? ['']).reduce((most, word) => (word.length > most.length ? word : most))
/**
 * Values of YAML that say this, `title: Orders`, and those that say it among other things: the page makes several texts of `about: Tea **from Kenya**`.
 * `signs` are those of the value.
 */
function findValues(code, to, text) {
  if (!code.slice(0, to).includes(wordOf(text)) && !/\\[xuU]/.test(code.slice(0, to))) return []
  return valuesIn(code, 0, to).flatMap((value) => {
    if (UNREAD.has(value.name)) return []
    return [...readIn(value.text, text)].map((signs) => {
      const [first, last] = [signs[0], signs.at(-1)]
      return { text, start: value.at[first], end: value.at[last], name: value.name, signs, value, isPiece: first > 0 || last < value.text.length, isNumber: NUMBER.test(text) }
    })
  })
}

/** Every place of a file that says this, in order. `signs` tells where each sign of a long text stands. */
export function findProse(file, code, text) {
  if (!mayTell(file)) return findData(code, text)
  const body = aboutIn(code, file)
  return [...(body ? findValues(code, body, text) : []), ...[...readIn(code, text, body)].map((signs) => ({ text, start: signs[0], end: signs.at(-1), signs }))]
}

/** Between words that stand side by side on the page the file has only marks, the address of a link, or the sign of the next line. */
const NEAR = 160
/** How many of the texts that stand around on the page, the nearest ones first, stand around this place of a long text too. */
export function around(file, code, { start, end }, before, after) {
  let count = 0
  for (const text of after) {
    const [next] = findProse(file, code.slice(end, end + NEAR + text.length * 2), text)
    if (!next) continue
    end += next.end
    count++
  }
  for (const text of before) {
    const from = Math.max(0, start - NEAR - text.length * 2)
    const next = findProse(file, code.slice(from, start), text).at(-1)
    if (!next) continue
    start = from + next.start
    count++
  }
  return count
}
/**
 * The same for a list of data, and for what a file tells of itself: these may be shown in any order. Fewer than one more tells how close the texts are.
 * The things of a list are alike, so what is read next to a place tells more than what is read further on.
 */
function beside(file, code, before, after) {
  const texts = [before, after].flatMap((all) => all.map((text, i) => ({ starts: findProse(file, code, text).map((place) => place.start), part: 1 / 2 ** i })))
  return ({ start }) => {
    const far = texts.flatMap(({ starts, part }) => {
      let least = Infinity
      for (const other of starts) if (other !== start) least = Math.min(least, Math.abs(other - start))
      return least < Infinity ? [least * part] : []
    })
    return far.length + 1 / (2 + far.reduce((sum, one) => sum + one, 0))
  }
}
/** How well each of these places of a file fits what is read around it on the page. */
export function fitting(file, code, places, before, after) {
  const isInText = (place) => place.isSign === false || Boolean(place.signs && !place.value)
  const near = places.every(isInText) ? null : beside(file, code, before, after)
  return places.map((place) => (isInText(place) ? around(file, code, place, before, after) : near(place)))
}

/** Words that stand in a file more often than this are everywhere, and nothing tells which are meant. */
const EVERYWHERE = 300
/**
 * The places that words of the page come from. The same words may stand in many files and many times in one, and those around tell which are meant.
 * @param {[string, string][]} files names with contents
 * @param {{ text: string, before?: string[], after?: string[], prose?: boolean }} asked what stands before and after them on the page, the nearest first. `prose`: they stand in a long text
 * @returns {{ file: string, line: number, name: string | null, index: number }[]} `index` tells which of the same words in the file it is
 */
export function proseAt(files, { text, before = [], after = [], prose = false }) {
  const words = plainText(text)
  const [left, right] = [before, after].map((all) => all.map(plainText).filter(Boolean))
  const found = files.flatMap(([file, code]) => {
    const places = findProse(file, code, words)
    if (places.length > EVERYWHERE) return []
    const counts = fitting(file, code, places, left, right)
    return places.map((place, index) => {
      const kind = place.isPiece ? 'piece' : place.signs && !place.value ? 'text' : 'whole'
      // There are few words that a page and a file share by chance, and many numbers.
      return { at: { file, index, name: place.name ?? null, line: code.slice(0, place.start).split('\n').length }, kind, count: counts[index], enough: kind === 'whole' && !place.isNumber ? 1 : 2 }
    })
  })
  const best = (all) => {
    const most = Math.max(...all.map((f) => f.count))
    // Words that nothing around confirms are the same only by chance, unless there are many of them.
    const isSure = all.some((f) => f.count === most && most >= f.enough) || (all.length === 1 && words.split(' ').length > 3)
    return isSure ? all.filter((f) => f.count === most).map((f) => f.at) : []
  }
  // In a long text those of a text are meant, even with one of the others beside them, unless the values say more of what is around.
  const [inText, inValues] = ['text', 'whole'].map((kind) => Math.floor(Math.max(0, ...found.filter((f) => f.kind === kind).map((f) => f.count))))
  if (prose && inValues && inText >= inValues) for (const one of found) if (one.kind === 'text') one.enough = 1
  // A title often stands in the text, and once more in what the file tells of itself.
  for (const kind of prose ? ['text', 'whole', 'piece'] : ['whole', 'text', 'piece']) {
    const places = best(found.filter((f) => f.kind === kind))
    if (places.length) return places
  }
  return []
}

/** How words are written so that they are read as words. Where the file shows code, every sign is one already. */
function coded(file, code, at, words) {
  const line = code.slice(code.lastIndexOf('\n', at - 1) + 1, at)
  const fences = code.slice(0, at).match(/^[ \t>]*(```|~~~)/gm)?.length ?? 0
  if (fences % 2 || (line.match(/`/g)?.length ?? 0) % 2) return words
  const safe = words
    .replace(/[\\`*[\]<]|&(?=#?\w+;)|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\$&')
    .replace(/[{}]/g, /\.mdx$/i.test(file) ? '\\$&' : '$&')
    .replace(/\|/g, /^\s*\|/.test(line) ? '\\|' : '|')
  // At the beginning of a line these would make a heading, a quote or a list of it.
  return /^[\s>]*$/.test(line) ? safe.replace(/^(#{1,6}|[-+>=~]+)(?=\s|$)/, '\\$1').replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2') : safe
}

/** A value with marks of its own may be Markdown and may be HTML, and these are signs for both of them. */
const asSigns = (words) => words.replace(/[\\`*[\]<]|&(?=#?\w+;)|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, (sign) => (sign === '&' ? '&amp;' : sign === '<' ? '&lt;' : `&#${sign.charCodeAt(0)};`))

/** What makes other words of these, piece by piece. @returns {{ from: number, to: number, words: string }[]} */
function changesIn(was, words) {
  const cut = (text) => text.split(/(\s+)/)
  const found = []
  let at = 0
  for (const { value, added, removed } of diffArrays(cut(was), cut(words))) {
    const text = value.join('')
    if ((added || removed) && found.at(-1)?.to !== at) found.push({ from: at, to: at, words: '' })
    if (added) found.at(-1).words += text
    else at += text.length
    if (removed) found.at(-1).to = at
  }
  return found.map(({ from, to, words }) => {
    const most = Math.min(to - from, words.length)
    let [left, right] = [0, 0]
    while (left < most && was[from + left] === words[left]) left++
    while (right < most - left && was[to - 1 - right] === words.at(-1 - right)) right++
    return { from: from + left, to: to - right, words: words.slice(left, words.length - right) }
  })
}

/** Puts other words in a place. What is the same in both stays as it is written, so a small change is a small one in the file too. */
export function writeProse(file, code, { text: was, start, end, signs, value, isPiece, isNumber }, words) {
  if (!signs) return code.slice(0, start) + (isNumber && NUMBER.test(words) ? words : JSON.stringify(words)) + code.slice(end)
  const changes = changesIn(was, words).map(({ from, to, words }) => ({ from: signs[from], to: signs[to], words }))
  if (value) return withWords(code, value, isPiece || value.text !== was ? changes.map((one) => ({ ...one, words: asSigns(one.words) })) : changes)
  return changes.reduceRight((all, { from, to, words }) => all.slice(0, from) + coded(file, code, from, words) + all.slice(to), code)
}

/** What is a mark in a long text and not a word: `**`, the address of a link, a tag. A sign after `\` is a word. */
const MARKS = /\\([!-/:-@[-`{-~])|!?\[((?:\\.|[^\]\\])*)\](?:\((?:\\.|[^()\\]|\([^()]*\))*\)|\[[^\]]*\])|<((?:https?|mailto):[^>\s]+)>|<\/?[a-z][^>]*>|\*+(?=\S)|(?<=\S)\*+|(?<![\p{L}\p{N}])_+(?=\S)|(?<=\S)_+(?![\p{L}\p{N}])|~~|`+/giu
const SIGNS = Object.entries(WRITTEN).flatMap(([sign, ways]) => ways.filter((way) => way.startsWith('&')).map((way) => [way, sign]))
/** What a piece of a long text says when it is read on the page. */
export const readable = (text) =>
  plainText(
    SIGNS.reduce((all, [way, sign]) => all.replaceAll(way, sign), text.replace(/^[ \t]*(?:>[ \t]*)*(?:#{1,6}[ \t]+|[-*+][ \t]+|\d+[.)][ \t]+)?/gm, '').replace(MARKS, (mark, sign, words, address) => sign ?? (words === undefined ? (address ?? '') : readable(words)))).replaceAll('&nbsp;', ' '),
  )

/** A long text cut into sentences and what stands between them: a paragraph is often one long line. */
export const sentencesOf = (text) => text.split(/(\n+|(?<=[.!?…]["»”’)\]*_~`]*)[ \t]+(?=["«“„(\[*_~`]*[\p{Lu}\d]))/u).filter(Boolean)
/** The same in words, each heading, thing of a list and paragraph in a line of its own. */
export const saidIn = (text) => text.split(/\n(?=[ \t>]*(?:\n|#{1,6}[ \t]|[-*+][ \t]|\d+[.)][ \t]|\|))/).map(readable).filter(Boolean).join('\n')

/** The heading that a line of a long text stands under, or what the text itself is called. */
export function headingOver(code, line) {
  let isCode = false
  let found = null
  const lines = code.split('\n')
  for (const one of lines.slice(0, line - 1)) {
    if (/^[ \t>]*(```|~~~)/.test(one)) isCode = !isCode
    else if (!isCode && /^#{1,6}[ \t]+\S/.test(one)) found = readable(one)
  }
  const title = found === null && code.slice(0, aboutIn(code)).match(/^title:[ \t]*(["']?)(.*?)\1[ \t]*\r?$/m)?.[2]
  return found ?? (title || null)
}

/** Every place of a file that says this, in order, whatever the file is. */
export const findSaid = (file, code, text) => (isProse(file) ? findProse : findLiterals)(file, code, text)
/** What a place of a file says, and nothing when these are no words. */
function saidAt(file, code, start, end) {
  if (!isProse(file)) return literalsBy(file, code).get(start)?.was
  if (mayTell(file)) return readable(code.slice(start, end))
  try {
    return plainText(String(JSON.parse(code.slice(start, end))))
  } catch {
    return null
  }
}
/**
 * An edit has written `value` where something else was said: `was`, as far as it knows. The others may have said something else there by now, and have put the same words in other places.
 * @returns {{ index: number, was: string, value: string, at: number } | null} `index` tells which of the same words the edit has changed, and `at` which of the new ones they are now. Null when nothing tells them from the code around them, or when the edit brings more than words
 */
export function placeOf(file, before, after, { was, value }) {
  let same = 0
  while (same < after.length && before[same] === after[same]) same++
  const off = ({ start, end }) => Math.max(start - same, same - end, 0)
  const places = findSaid(file, after, value)
  const [place] = places.toSorted((a, b) => off(a) - off(b))
  if (!place) return null
  /** Everything around the words is as it was. The edit may have put them in quotes. */
  const isIt = ({ start, end }) => {
    const quote = place.start - start
    return (quote === 0 || quote === 1) && same >= start && before.slice(end) === after.slice(place.end + quote)
  }
  for (const words of [was, saidAt(file, before, place.start, before.length - after.length + place.end)]) {
    const index = words ? findSaid(file, before, words).findIndex(isIt) : -1
    if (index >= 0) return { index, was: words, value, at: places.indexOf(place) }
  }
  return null
}

const [HEADING, RULE, LIST, QUOTE, FENCE] = [/^ {0,3}#{1,6}(\s|$)/, /^ {0,3}([-*_])[ \t]*(\1[ \t]*){2,}$/, /^ {0,3}([-+*]|\d{1,9}[.)])\s/, /^ {0,3}>/, /^[ \t>]*(`{3,}|~{3,})/]
const kindOf = (line) => (HEADING.test(line) ? 'heading' : RULE.test(line) ? 'rule' : LIST.test(line) ? 'list' : QUOTE.test(line) ? 'quote' : /^ {0,3}(`{3,}|~{3,})/.test(line) ? 'code' : 'text')
/** Notes, addresses for links, and code: the page does not show them. */
const UNSEEN = /^(\s*<!--(?:(?!-->)[^])*-->|\s*\[[^\]\n]+\]:[^\n]*|(import|export)\s[^\n]*)+\s*$/
/**
 * The pieces of a long text that stand one under another on the page: headings, paragraphs, lists, tables, pictures and blocks of code.
 * @returns {{ start: number, end: number }[]}
 */
export function piecesOf(code) {
  const pieces = []
  /** The piece that the next line may belong to, and the sign that ends a block of code. */
  let [now, fence] = [null, null]
  const end = (at) => (at < 0 ? code.length : at)
  for (let at = aboutIn(code), to; at < code.length; at = to + 1) {
    to = end(code.indexOf('\n', at))
    const line = code.slice(at, to).trimEnd()
    const sign = line.match(FENCE)?.[1]
    if (fence) {
      now.end = at + line.length
      if (!sign?.startsWith(fence) || !line.endsWith(sign)) continue
      now = fence = null
    } else if (!line) now = null
    else {
      const kind = kindOf(line)
      // Words with a line of signs under them are a heading too.
      const isUnder = now?.kind === 'text' && /^ {0,3}(=+|-+)$/.test(line)
      // The lines of a list and of a quote are one piece, and so are lines of words.
      if (!now || (!isUnder && kind !== 'text' && kind !== now.kind)) pieces.push((now = { start: at, end: 0, kind }))
      now.end = at + line.length
      if (sign) fence = sign
      else if (isUnder || kind === 'heading' || kind === 'rule') now = null
    }
  }
  return pieces.filter((piece) => !UNSEEN.test(code.slice(piece.start, piece.end))).map(({ start, end }) => ({ start, end }))
}

/** What stands beside words in the code and is not read: pictures, addresses of links, tags, and marks of lists and of code. */
const SILENT = /!\[(?:[^\]\\]|\\.)*\]\((?:[^()\n]|\([^()\n]*\))*\)|\]\((?:[^()\n]|\([^()\n]*\))*\)|\]\[[^\]\n]*\]|\{[^{}\n]*\}|<[^<>]*>|^\s*(?:`{3,}|~{3,})[^\n]*|^[\s>]*(?:[-+*]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s)?/g
const isRead = (code) => /[\p{L}\p{N}]/u.test(code.replace(SILENT, ''))

/**
 * Where a long text has a place between two of its pieces.
 * @param {[string, string][]} files names with contents
 * @param {{ prev?: Side, next?: Side, before?: string[], after?: string[] }} seam the pieces before and after the place, and what is read there, the nearest first. A piece is known by its last or first `words`, or by the address of its picture. Without one the text begins or ends there
 * @param {(file: string, address: string, src: string) => boolean} isIt whether an address of a file leads to a picture of the page
 * @returns {{ file: string, code: string, at: number, isFirst: boolean } | null} nothing too when there are several such places
 * @typedef {{ words?: string, src?: string }} Side
 */
export function seamIn(files, { prev, next, before = [], after = [] }, isIt) {
  const texts = [before, after].map((all) => all.map(plainText).filter(Boolean))
  const found = files.flatMap(([file, code]) => {
    const pieces = piecesOf(code)
    const pictures = [prev, next].some((side) => side?.src) ? picturesIn(code) : []
    const holds = ({ start, end }, place) => place.start >= start && place.end <= end
    /** The pieces that have this at the side of the place. */
    const like = (side, isEnd) => {
      if (side?.src) return new Set(pieces.filter((piece) => pictures.some((one) => holds(piece, one) && isIt(file, one.address, side.src))))
      const words = plainText(side?.words ?? '')
      return new Set(!words ? [] : findProse(file, code, words).flatMap((place) => {
        const piece = pieces.find((one) => holds(one, place))
        return piece && !isRead(isEnd ? code.slice(place.end, piece.end) : code.slice(piece.start, place.start)) ? [piece] : []
      }))
    }
    const sides = [{ side: prev, all: like(prev, true) }, { side: next, all: like(next, false) }]
    return [...pieces, undefined].flatMap((right, i) => {
      const left = pieces[i - 1]
      const said = sides.map(({ side, all }, n) => (all.has(n ? right : left) ? 'yes' : all.size ? 'no' : side?.words || side?.src ? 'other' : 'nothing'))
      if (!said.includes('yes') || said.includes('no')) return []
      const at = left ? left.end : right.start
      const count = around(file, code, { start: at, end: at }, ...texts)
      // A few words may be the same by chance. What makes a page of the text may put words of its own there, such as those of a button.
      const { side } = sides[said.indexOf('yes')]
      const isSure = count > 1 || !said.some((one) => one !== 'yes') || (!said.includes('other') && (side.src || plainText(side.words).split(' ').length > 3))
      return isSure ? [{ file, code, at, isFirst: !left, count }] : []
    })
  })
  const most = Math.max(...found.map((one) => one.count))
  const [one, other] = found.filter(({ count }) => count === most)
  return one && !other ? one : null
}

/** What may hold a picture and nothing else, and is of no use without it: `[![](a.jpg)](/a)`, a frame with words under the picture, a tag that puts it in the middle. */
const HOLDERS = [
  [/\[\s*$/, /^\s*\]\((?:[^()\n]|\([^()\n]*\))*\)/],
  [/<(figure)\b[^<>]*>(?:(?!<\/?figure|<img|!\[)[^])*$/i, /^(?:(?!<figure|<img|!\[)[^])*?<\/figure>/i],
  [/<(picture)\b[^<>]*>(?:\s*<source\b[^<>]*>)*\s*$/i, /^\s*<\/picture>/i],
  [/<(a|p|div|span|center)\b[^<>]*>\s*$/i, /^\s*<\/(a|p|div|span|center)>/i],
]
/** Nothing but a mark of a list, of a quote or of a heading. */
const BARE = /^[\s>]*(?:(?:[-+*]|\d{1,9}[.)]|#{1,6})\s+)?$/
const isThing = (mark) => /[-+*\d]/.test(mark)
/**
 * A long text without one of its pictures.
 * @param {{ start: number, end: number }} place where the text has the address of it
 * @returns {string | null} nothing where the picture stands for the text itself, or the address for several pictures
 */
export function withoutPicture(code, { start, end }) {
  const pieces = piecesOf(code)
  const index = pieces.findIndex((piece) => piece.start <= start && end <= piece.end)
  if (index < 0) return null
  const piece = pieces[index]
  const [before, after] = [code.slice(piece.start, start), code.slice(end, piece.end)]
  const [sign] = before.match(/!\[(?:[^\]\\]|\\.)*\]\(\s*<?$/) ?? []
  const [tag] = before.match(/<img\s[^<>]*$/i) ?? []
  const [rest] = after.match(sign ? /^>?(?:\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?\s*\)(?:\{[^{}\n]*\})?/ : /^[^<>]*>/) ?? []
  if (!(sign ?? tag) || rest === undefined) return null
  let [from, to] = [start - (sign ?? tag).length, end + rest.length]
  for (let i = 0; i < HOLDERS.length; i++) {
    const [open, close] = HOLDERS[i]
    const [left, right] = [code.slice(piece.start, from).match(open), code.slice(to, piece.end).match(close)]
    if (!left || !right || (left[1] && right[1] && left[1].toLowerCase() !== right[1].toLowerCase())) continue
    from -= left[0].length
    to += right[0].length
    i = -1
  }
  const [left, right] = [code.slice(piece.start, from), code.slice(to, piece.end)]
  const next = pieces[index + 1]
  if (BARE.test(left) && !right.trim()) {
    // A thing of a list may go on after an empty line.
    const more = isThing(left) && next && code.slice(next.start).match(/^[ \t]+(?=\S)/)
    if (more) return code.slice(0, from) + code.slice(next.start + more[0].length)
    // With a piece one of the gaps beside it goes too.
    return next ? code.slice(0, piece.start) + code.slice(next.start) : code.slice(0, piece.start).trimEnd() + code.slice(piece.end)
  }
  const [ahead, behind] = [left.slice(left.lastIndexOf('\n') + 1), right.match(/^[^\n]*/)[0]]
  if (BARE.test(ahead) && !behind.trim()) {
    // And under the picture as well.
    const more = isThing(ahead) && right.slice(behind.length).match(/^\n[ \t]+(?![-+*]\s|\d{1,9}[.)]\s)(?=\S)/)
    if (more) return code.slice(0, from) + code.slice(to + behind.length + more[0].length)
    const isLast = to + behind.length === piece.end
    return code.slice(0, from - ahead.length - Number(isLast)) + code.slice(to + behind.length + Number(!isLast))
  }
  // Of two spaces one is left, and none at the beginning and before a comma.
  if (/^[ \t]/.test(right) && /(^|[\s([>«"])$/.test(left)) to++
  else if (/[ \t]$/.test(left) && /^([.,:;!?)]|$)/.test(right)) from--
  return code.slice(0, from) + code.slice(to)
}
