// What of another code an app that runs does not show by itself. It draws its widgets anew with every change, and goes on with all else that it
// has made when it started: lists of data, the state of its pages, themes and routes that are kept in a variable.
import { isAddress } from '../dart/pictures.js'
import { read } from '../dart/syntax.js'
import { stringsInDart } from '../dart/words.js'
import { isTelling, piecesOf } from '../slots.js'

/** The same for code that is only laid out in another way. */
export const plainly = (code) => code.replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '')

/** What of a state is asked for only when it begins. */
const FIRST = new Set(['initState'])

/**
 * The code of a file that has run once and is not asked again. Words are left out of it: the page can put others in their place.
 * @param {string} code
 * @param {(name: string) => 'widget' | 'state' | null} sortOf what a class of this file is
 * @param {(word: string) => boolean} [isShown] what is no words but the address of something that is shown: the app goes on with the old one
 * @returns {string | null} null for a file that cannot be read
 */
export function onceIn(code, sortOf, isShown = isAddress) {
  let tree
  try {
    const { file, errors } = read(code)
    if (errors.length) return null
    tree = file
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return null
  }
  // What an item of a list is known by is no word: `DropdownMenuItem(value: 'price', …)` is asked for by `_sort = 'price'`.
  const values = new Set([...code.matchAll(/\bvalue:\s*(['"])((?:(?!\1)[^\\\n])*)\1/g)].map(([, , said]) => said))
  const words = stringsInDart(code).filter(({ value }) => !isShown(value) && !values.has(value))
  const said = (node) => {
    let [out, at] = ['', node.start]
    for (const { start, end } of words) {
      if (start < at || end > node.end) continue
      out += `${code.slice(at, start)}''`
      at = end
    }
    return plainly(out + code.slice(at, node.end))
  }
  const found = []
  const add = (name, node) => node && found.push(`${name} ${said(node)}`)
  /** A constant is looked up each time that a widget is drawn, but a list of them may have been taken by somebody already. */
  const isKept = (words, value) => value && (!words.has('const') || /^(List|Table)$/.test(value.type))
  const fields = (line, home = '') => line.list.forEach(({ name, value }) => isKept(line.words, value) && add(home + name, value))
  for (const line of tree.list) {
    if (line.type === 'Field') fields(line)
    else if (line.type === 'NamedFunction' && line.name === 'main') add('main', line.body)
    else if (line.type === 'Class' && line.kind !== 'enum' && line.kind !== 'extension') {
      const sort = line.kind === 'mixin' ? 'state' : sortOf(line.name)
      for (const m of line.list) {
        const isShared = m.words?.has('static')
        if (m.type === 'Field' && (isShared || sort !== 'widget')) fields(m, `${line.name}.`)
        else if (isShared || sort === 'widget') continue
        else if (!sort || m.type === 'Constructor' || FIRST.has(m.name)) add(`${line.name}.${m.name ?? ''}`, m)
      }
    }
  }
  return found.join('\n')
}

/** The same for data that the app reads when it starts: translations as a rule. Null for a text that is something else. */
export function onceInData(text, isShown = isAddress) {
  try {
    return JSON.stringify(JSON.parse(text, (_, value) => (typeof value === 'string' && !isShown(value) ? '' : value)))
  } catch {
    return null
  }
}

function stringsInData(text) {
  const found = []
  try {
    JSON.parse(text, (_, value) => (typeof value === 'string' && found.push(value), value))
  } catch {} // Somebody is in the middle of changing it.
  return found
}
/** @typedef {[string | null, string | null, isData?: boolean]} Change what is in a file before and after: code, or data */
/** @param {Change} change */
const stringsOf = ([before, after, isData]) => [before, after].map((text) => (text === null ? [] : isData ? stringsInData(text) : stringsInDart(text).map(({ value }) => value)))

/** A word that a person can read has a letter or a number in it. */
const isRead = (word) => /[\p{L}\p{N}]/u.test(word)

/**
 * Words that a file does not have any more.
 * @param {Change} change
 * @returns {[string, string | null][]} each with what stands in its place now, when that is known
 */
export function wordsGone(...change) {
  const [was, is] = stringsOf(change)
  const now = new Set(is)
  const isAlike = was.length === is.length
  return was.flatMap((word, i) => (now.has(word) || !isRead(word) ? [] : [[word, isAlike ? is[i] : null]]))
}

/** All words that the app may still have from an older code, each with those that the code has instead now. */
export class Gone {
  constructor(words = new Map()) {
    this.words = words
  }

  /**
   * After some files have become others.
   * @param {Change[]} changes
   * @param {(word: string) => boolean} isSomewhere whether the code has this word still
   */
  after(changes, isSomewhere) {
    const words = new Map(this.words)
    const fresh = new Map()
    for (const change of changes) for (const [was, is] of wordsGone(...change)) fresh.set(was, fresh.has(was) && fresh.get(was) !== is ? null : is)
    for (const [was, is] of fresh) {
      for (const [word, now] of words) if (now === was) words.set(word, is)
      words.set(was, is)
    }
    for (const [word, now] of words) if (word === now || isSomewhere(word)) words.delete(word)
    return new Gone(words)
  }

  /**
   * Words that others have taken the place of, and nobody can tell on the page by themselves: the code has them in another place still, or they are hardly more than what the code puts into them.
   * @param {Change} change
   */
  left(change) {
    const [was, is] = stringsOf(change)
    const isPlain = (word) => piecesOf(word).length === 1 || isTelling(piecesOf(word))
    return new Set(was.length === is.length ? was.filter((word, i) => word !== is[i] && isRead(word) && !(this.words.get(word) === is[i] && isPlain(word))) : [])
  }

  /**
   * What the page has to know: each word with the one that stands there now. Those that the code fills in come in pieces too, `Привет, @name`, and with what else looks like them.
   * @param {(pattern: RegExp) => string[]} like finds words that the code still has
   */
  told(like) {
    return [...this.words].map(([was, is]) => {
      const pieces = piecesOf(was)
      if (pieces.length === 1 || !isTelling(pieces)) return [was, is]
      const pattern = new RegExp(`^${pieces.map((piece, i) => (i % 2 ? '[^]+' : piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`)
      return [was, is, pieces, is === null ? null : piecesOf(is), like(pattern).filter((one) => one !== is).map(piecesOf)]
    })
  }
}
