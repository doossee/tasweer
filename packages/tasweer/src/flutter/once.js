// What of another code an app that runs does not show by itself. It draws its widgets anew with every change, and goes on with all else that it
// has made when it started: lists of data, the state of its pages, themes and routes that are kept in a variable.
import { isAddress } from '../dart/pictures.js'
import { read } from '../dart/syntax.js'
import { stringsInDart } from '../dart/words.js'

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
  const words = stringsInDart(code).filter(({ value }) => !isShown(value))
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

/** A word that a person can read has a letter or a number in it. */
const isRead = (word) => /[\p{L}\p{N}]/u.test(word)

/**
 * Words that a file does not have any more.
 * @returns {[string, string | null][]} each with what stands in its place now, when that is known
 */
export function wordsGone(before, after) {
  const [was, is] = [before, after].map((code) => (code === null ? [] : stringsInDart(code).map(({ value }) => value)))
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
   * @param {[string | null, string | null][]} changes the code of each before and after
   * @param {(word: string) => boolean} isSomewhere whether the code has this word still
   */
  after(changes, isSomewhere) {
    const words = new Map(this.words)
    const fresh = new Map()
    for (const [before, after] of changes) for (const [was, is] of wordsGone(before, after)) fresh.set(was, fresh.has(was) && fresh.get(was) !== is ? null : is)
    for (const [was, is] of fresh) {
      for (const [word, now] of words) if (now === was) words.set(word, is)
      words.set(was, is)
    }
    for (const [word, now] of words) if (word === now || isSomewhere(word)) words.delete(word)
    return new Gone(words)
  }
}
