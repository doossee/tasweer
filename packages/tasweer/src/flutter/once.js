// What of another code an app that runs does not show by itself. It draws its widgets anew with every change, and goes on with all else that it
// has made when it started: lists of data, the state of its pages, themes and routes that are kept in a variable.
import { isAddress } from '../dart/pictures.js'
import { read } from '../dart/syntax.js'
import { bare, madeIn } from '../dart/values.js'
import { stringsInDart } from '../dart/words.js'
import { children } from '../nodes.js'
import { isTelling, piecesOf } from '../slots.js'

/** The same for code that is only laid out in another way. */
export const plainly = (code) => code.replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '')

/** What of a state is asked for only when it begins. */
const FIRST = new Set(['initState'])

/**
 * A part of a file by its name, `AppTheme.light` or `main`.
 * @typedef {object} Part
 * @property {string} name
 * @property {string | null} home the class that it is in
 * @property {object} node
 * @property {boolean} isOnce it has run when the app has started, or when a thing was made, and is not asked again
 * @property {boolean} isShared others may ask for it by its name
 * @property {string} [gives] what a function comes to
 */

/** A constant is looked up each time that a widget is drawn, but a list of them may have been taken by somebody already. */
const isKept = (words, value) => !words.has('const') || /^(List|Table)$/.test(value.type)
function* fieldsOf(line, home, isAsked) {
  const isShared = !home || line.words.has('static')
  for (const { name, value } of line.list) if (value) yield { name: home ? `${home}.${name}` : name, home, node: value, isOnce: isAsked && isKept(line.words, value), isShared }
}
/**
 * @param {object} tree
 * @param {(name: string) => 'widget' | 'state' | null} sortOf what a class of this file is
 * @returns {Generator<Part>}
 */
function* partsOf(tree, sortOf) {
  for (const line of tree.list) {
    if (line.type === 'Field') yield* fieldsOf(line, null, true)
    else if (line.type === 'NamedFunction' || line.type === 'Getter') yield { name: line.name, home: null, node: line.body ?? line, isOnce: line.name === 'main', isShared: true, gives: line.returns?.name }
    else if (line.type !== 'Class' || line.kind === 'extension') continue
    // Each of its constants has all that the class has.
    else if (line.kind === 'enum') yield { name: line.name, home: line.name, node: line, isOnce: false, isShared: true }
    else {
      const sort = line.kind === 'mixin' ? 'state' : sortOf(line.name)
      for (const m of line.list) {
        const isShared = Boolean(m.words?.has('static'))
        if (m.type === 'Field') yield* fieldsOf(m, line.name, isShared || sort !== 'widget')
        else yield { name: `${line.name}.${m.name ?? ''}`, home: line.name, node: m, isOnce: !isShared && sort !== 'widget' && (!sort || m.type === 'Constructor' || FIRST.has(m.name)), isShared, gives: m.returns?.name }
      }
    }
  }
}

/**
 * The code of a file that has run once, and that of each part which others may ask for by its name. Words are left out of it: the page can put others in their place.
 * @param {string} code
 * @param {(name: string) => 'widget' | 'state' | null} sortOf
 * @param {(word: string) => boolean} [isShown] what is no words but the address of something that is shown: the app goes on with the old one
 * @returns {{ once: Map<string, string>, shared: Map<string, string>, names: Set<string> } | null} `once` by the class that it is in or by its own name, and `names` are all of these that the file has. Null for a file that cannot be read
 */
export function codeIn(code, sortOf, isShown = isAddress) {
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
  const once = new Map()
  const shared = new Map()
  const names = new Set(tree.list.filter(({ type }) => type === 'Class').map(({ name }) => name))
  for (const { name, home, node, isOnce, isShared } of partsOf(tree, sortOf)) {
    const whole = home ?? name
    names.add(whole)
    if (isOnce) once.set(whole, `${once.get(whole) ?? ''}${name} ${said(node)}\n`)
    else if (isShared) shared.set(name, said(node))
  }
  return { once, shared, names }
}
/** Whether something that has run once is another one in the second code. Nobody has asked yet for what only that one has, and nobody asks any more for what only the first one has. */
export const isOnceOther = (was, is) => [...is.names].some((name) => was.names.has(name) && was.once.get(name) !== is.once.get(name))

/**
 * Whether something that the app has made once is made of parts that are others now: a theme that is kept in a variable goes on with the colours that were there then.
 * @param {object[]} mods the files of the app as they are now
 * @param {import('../dart/libraries.js').Libraries} libraries
 * @param {{ file: string, name: string }[]} changed
 */
export function isMadeOf(mods, libraries, changed) {
  const byPath = new Map(mods.map((mod) => [mod.unit.path, mod]))
  const known = new Map()
  /** @returns {Map<string, Part>} */
  const partsIn = (mod) => {
    if (!known.has(mod)) known.set(mod, new Map([...partsOf(mod.ast, (name) => libraries.sortOf(libraries.find(mod.unit, name)))].map((part) => [part.name, part])))
    return known.get(mod)
  }
  const isWidget = (mod, name, prefix = null) => Boolean(name) && libraries.sortOf(libraries.find(mod.unit, name, prefix)) === 'widget'
  const inFile = function* (mod, name) {
    const part = mod && partsIn(mod).get(name)
    if (part) yield { mod, part }
  }
  const partOf = (thing, name) => inFile(thing && byPath.get(thing.unit.path), name)
  /** The parts that a name stands for. */
  const namedBy = function* (mod, home, node) {
    const of = node.type === 'Member' ? bare(node.value) : null
    if (of?.type === 'This') yield* inFile(mod, `${home}.${node.name}`)
    else if (of?.type === 'Name') {
      const thing = libraries.find(mod.unit, of.name)
      yield* thing ? partOf(thing, `${of.name}.${node.name}`) : partOf(libraries.find(mod.unit, node.name, of.name), node.name)
    } else if (node.type === 'Name') {
      const own = home ? [...inFile(mod, `${home}.${node.name}`)] : []
      yield* own.length ? own : partOf(libraries.find(mod.unit, node.name), node.name)
    }
  }
  /** The parts that the outcome of a piece of code goes by. A widget that a function makes for a page is made anew every time, by the function that is there then. */
  const askedIn = function* (mod, home, node, isLater = false, isCalled = false) {
    if (isLater && node.type === 'Call') {
      const made = madeIn(node)
      if (made && isWidget(mod, made.name, made.prefix)) return
    }
    for (const next of namedBy(mod, home, node)) if ((isCalled && !isLater) || !isWidget(next.mod, next.part.gives)) yield next
    for (const child of children(node)) yield* askedIn(mod, home, child, isLater || node.type === 'Function', node.type === 'Call' && child === node.callee)
  }

  const queue = changed.map(({ file, name }) => ({ mod: mods.find((mod) => mod.file === file), part: { name, isShared: true } }))
  const seen = new Set()
  for (const { mod: at, part: { name, isShared } } of queue) {
    const word = name.slice(name.lastIndexOf('.') + 1)
    // What belongs to one thing is asked for by the class itself.
    for (const mod of isShared ? mods : [at]) {
      if (!mod.code.includes(word)) continue
      for (const part of partsIn(mod).values()) {
        if (seen.has(part) || !mod.code.slice(part.node.start, part.node.end).includes(word)) continue
        if (![...askedIn(mod, part.home, part.node)].some((one) => one.mod === at && one.part.name === name)) continue
        if (part.isOnce) return true
        seen.add(part)
        queue.push({ mod, part })
      }
    }
  }
  return false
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
