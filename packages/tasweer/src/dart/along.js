// What goes along with a block. A part of a screen may have a function of its own, and then all that stands in the code where a person sees it is a call, `_header()`. In another class or file nobody knows that function,
// so it goes there with the block. A copy of such a part gets a copy of the function, or a change of the one would change the other as well. And with the last call gone nobody needs it any more.
import MagicString from 'magic-string'
import { EditError } from '../errors.js'
import { bornId, sourceOf, unmarked } from '../ids.js'
import { indentAt, lineStart } from '../layout.js'
import { children } from '../nodes.js'
import { givenBy } from './built.js'
import { asksFor, isFromBefore, isKnownElsewhere, usesOf } from './context.js'
import { besideOf } from './imports.js'
import { MARKED, markOf } from './lex.js'
import { librariesNow } from './module.js'
import { classFor, madeByLine, renames } from './names.js'
import { indented, lineEnd, noteAfter, startOf } from './rows.js'
import { copyOf, inSteps, pieceOf } from './steps.js'
import { read } from './syntax.js'
import { bare, madeIn } from './values.js'
import { ways } from './ways.js'

/** The ways to all lines of a file and of its classes, each with what it is in before it. */
const linesIn = (file) => file.list.flatMap((line) => [[file, line], ...(line.type === 'Class' ? line.list.map((one) => [file, line, one]) : [])])
const isFunction = ({ type }) => /^(Method|NamedFunction|Getter)$/.test(type)
export const functionsIn = (file) => linesIn(file).filter((way) => isFunction(way.at(-1)))
/** What a line goes by in its file. */
const nameOf = ([, ...way]) => way.map((one) => madeByLine(one)[0] ?? `at ${one.start}`).join(' ')

/** Whether a function gives something that stands on a page. @param {{ unit: object }} mod the file that it is in */
export function doesShow({ unit }, fn) {
  const { libraries } = librariesNow()
  // What gives several things at once, `(int, int)`, has no name.
  const isWidget = ({ name, prefix }) => Boolean(name) && (name === 'PreferredSizeWidget' || libraries.sortOf(libraries.find(unit, name, prefix)) === 'widget')
  const isShown = (type) => (/^(List|Iterable)$/.test(type.name) ? Boolean(type.args?.list.some(isShown)) : isWidget(type))
  const isMade = (e) => (madeIn(e)?.name ? isWidget(madeIn(e)) : ways(e).some(isMade))
  return fn.returns ? isShown(fn.returns) : givenBy(fn).some(isMade)
}

/** What belongs to the language itself, by its kinds: a number may be called by any of the first ones. */
const BUILT_IN = [['num', 'int', 'double'], ['String'], ['List', 'Iterable'], ['Map']]
const WRITTEN = { Number: 'num', String: 'String', List: 'List', Table: 'Map' }
/** What a value is, where its code tells that: it is written out, or it is the context, a style of the theme, `textTheme.bodyLarge`, or what a class has for all, `AppText.title`. */
function kindOfValue(value, unit, libraries) {
  const e = bare(value)
  const as = (name, at = unit, prefix = null) => ({ name, thing: libraries.find(at, name, prefix) })
  if (e.type !== 'Member') return WRITTEN[e.type] ? as(WRITTEN[e.type]) : e.type === 'Name' && e.name === 'context' ? as('BuildContext') : null
  const from = bare(e.value)
  if (from.type === 'Member' && from.name === 'textTheme') return as('TextStyle')
  const home = from.type === 'Name' ? libraries.find(unit, from.name) : null
  const kind = home?.fixed?.get(e.name)?.kind
  return kind ? as(kind.name, home.unit, kind.prefix) : null
}
/** Whether a value may be what an extension is on. Nobody can tell that where the code says nothing of the value, or the extension is on any thing. @param {object} unit the file of the value */
export function mayBeOn({ on, unit: home }, value, unit) {
  const { libraries } = librariesNow()
  const kind = on && kindOfValue(value, unit, libraries)
  if (!kind || kind.name === on.name) return true
  const own = BUILT_IN.find((names) => names.includes(on.name))
  if (own) return own.includes(kind.name)
  const goal = libraries.find(home, on.name, on.prefix)
  return !goal || libraries.isKindOf(kind.thing, goal)
}

/** The ways to all places of a file that ask for something by one of these names, whatever it stands for there. */
function* asking(names, way) {
  const node = way.at(-1)
  if (['Name', 'Member', 'Type'].includes(node.type) && (names.includes(node.name) || names.includes(node.prefix))) yield way
  for (const child of children(node)) yield* asking(names, [...way, child])
}
/** All that asks for the line at the end of a way, but for itself. Null where nobody can tell. */
function askersOf(mod, way) {
  const line = way.at(-1)
  const at = { way, scope: mod.unit, libraries: librariesNow().libraries }
  const names = madeByLine(line)
  const found = isFunction(line) ? usesOf(way, at) : names.some((name) => isKnownElsewhere(name, at)) ? null : [...asking(names, [mod.ast])]
  return found?.filter((use) => !use.includes(line)) ?? null
}

// --- Lines of a file ----------------------------------------------------------------------------------------------------------------

/** The line of the code that a place is on. */
const lineAt = (code, at) => code.slice(lineStart(code, at), lineEnd(code, at))
const isBlank = (code, at) => at < code.length && !lineAt(code, at).trim()

/** Whether two lines stand one under the other, with nothing between them. */
const isUnder = (code, above, start) => /^[^\n]*\n[^\S\n]*$/.test(code.slice(above, start))
/** Writes something behind a line, as far from it as those around it are from each other. @param {boolean} [isClose] set where nothing is to stand between the two */
export function writeBehind(s, { code, ...mod }, line, text, isClose = false) {
  const [from, to] = [lineStart(code, startOf({ code, ...mod }, line)), lineEnd(code, line.end)]
  const indent = indentAt(code, line.start)
  // Short ones may stand one under the other without anything between them.
  const isNear = (at) => at >= 0 && at < code.length && /[^\s{}]/.test(lineAt(code, at)) && !/\{\s*$/.test(lineAt(code, at))
  const isTight = isClose || (!/\n/.test(code.slice(line.start, line.end) + text) && (isNear(from - 1) || isNear(to + 1)))
  s.appendLeft(line.end + noteAfter(code, line.end).length, `${isTight ? '\n' : '\n\n'}${indent}${indented(text, indent)}`)
}

/** Takes lines away with the notes above them, and with one of the blank lines around them. */
export function cutLines(s, mod, lines) {
  const { code } = mod
  /** What goes at once: lines that stand one after the other. */
  const runs = []
  for (const line of lines.toSorted((a, b) => a.start - b.start)) {
    const start = startOf(mod, line)
    const end = line.end + noteAfter(code, line.end).length
    const last = runs.at(-1)
    if (last && !code.slice(last.end, start).trim()) last.end = end
    else runs.push({ start, end })
  }
  for (const { start, end } of runs) {
    if (code.slice(lineStart(code, start), start).trim() || code.slice(end, lineEnd(code, end)).trim()) {
      s.remove(start, end)
      continue
    }
    const [from, to] = [lineStart(code, start), Math.min(lineEnd(code, end) + 1, code.length)]
    const isApart = from > 0 && isBlank(code, from - 1)
    const isFirst = from === 0 || /\{\s*$/.test(lineAt(code, from - 1))
    const isLast = /^\s*(\}|$)/.test(code.slice(to))
    s.remove(isApart && (isLast || isBlank(code, to)) ? lineStart(code, from - 1) : from, isFirst && isBlank(code, to) ? lineEnd(code, to) + 1 : to)
  }
}

// --- Copies -------------------------------------------------------------------------------------------------------------------------

/**
 * The functions that give what is in these pieces of the code, where nothing else asks for them.
 * @param {object[]} nodes
 * @returns {{ fn: object, asks: object }[]} the functions, and the name that asks for each
 */
function soleIn(mod, nodes) {
  // What an extension has is called on something, and is for many.
  const all = functionsIn(mod.ast).filter((way) => way.at(-2).kind !== 'extension' && doesShow(mod, way.at(-1)))
  const left = new Map(all.map((way) => [way.at(-1), askersOf(mod, way)]).filter(([, uses]) => uses?.length === 1))
  const found = []
  for (let n = -1; n < found.length; ) {
    n = found.length
    for (const [fn, [use]] of left) {
      if (![...nodes, ...found.map((one) => one.fn)].some((node) => use.includes(node))) continue
      found.push({ fn, asks: use.at(-1) })
      left.delete(fn)
    }
    if (n === found.length) break
  }
  return found
}

/** A name like this one that is not taken: after `_row1` comes `_row2`, and after `_title` `_title2`. */
function nextName(name, isTaken) {
  const [, word, number] = name.match(/^(.*?)(\d*)$/)
  for (let n = Number(number || 1) + 1; ; n++) if (!isTaken(`${word}${n}`)) return `${word}${n}`
}
/** Whether a name is anywhere in a piece of code. */
export const isWordOf = (code, name) => new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$&')}(?![\\w$])`).test(code)

/**
 * Copies of blocks, with functions of their own for what is in them.
 * @param {object[]} items what is copied
 * @param {{ uid?: string, id?: string }} [edit] the block `id` is the one that a person has in hand, and then that is its copy
 */
export function copiesOf(mod, items, { uid, id } = {}) {
  const own = soleIn(mod, items)
  const names = new Map()
  for (const { fn } of own) names.set(fn, nextName(fn.name, (name) => [...names.values()].includes(name) || isWordOf(mod.code, name)))
  /** The code as it is for a copy of one of its pieces. */
  const of = (node, beside) => {
    const s = copyOf(mod, node, beside)
    for (const { fn, asks } of own) {
      const { start, end } = asks.at ?? asks
      if (start >= node.start && end <= node.end) s.overwrite(start, end, names.get(fn))
    }
    return s
  }
  /** A copy is another block than the one that it is made of. */
  const fresh = (text) => (uid ? text.replace(MARKED, (mark) => (mark === markOf(id) ? markOf(bornId(mod.file, uid)) : '')) : unmarked(text))
  return {
    of,
    words: (node, { s = of(node), start = startOf(mod, node) } = {}) => fresh(pieceOf(s, mod, start, node.end)),
    /** Writes each function behind the one that it is a copy of. */
    write(s) {
      for (const { fn } of own) {
        const copy = of(fn, items)
        copy.overwrite(fn.at.start, fn.at.end, names.get(fn))
        writeBehind(s, mod, fn, fresh(pieceOf(copy, mod, startOf(mod, fn), fn.end)))
      }
    },
  }
}

// --- What nobody needs any more -----------------------------------------------------------------------------------------------------

/** So many of them may hang on one block. */
const MANY = 50
/** Whether only its own file can ask for a function: by a name that no other file knows, or because nobody holds a widget in hand to ask it for something. */
function isInner(mod, [, ...way]) {
  const { libraries, isTested } = librariesNow()
  const [home, { name }] = way.length > 1 ? way : [null, ...way]
  if (name.startsWith('_') || home?.name?.startsWith('_')) return true
  return Boolean(home?.name) && /^(widget|state)$/.test(libraries.sortOf(mod.unit.things.get(home.name))) && !isTested?.(name)
}
/** Those of some lines that only these ask for. @param {object[][]} all the ways to them */
function leavingOf(mod, all) {
  let left = all.map((way) => ({ line: way.at(-1), uses: askersOf(mod, way) }))
  for (let n = -1; n !== left.length; ) {
    n = left.length
    left = left.filter(({ uses }) => uses?.every((use) => left.some(({ line }) => use.includes(line))))
  }
  return left.map(({ line }) => line)
}
/**
 * Takes functions away that have given something for a page and that nobody asks for since an edit.
 * @param {object} before the file as it was
 * @param {object} now the file with the edit
 */
export function withoutUnasked(before, now) {
  const known = new Map(functionsIn(before.ast).map((way) => [nameOf(way), way]))
  /** Whether it has lost all that has asked for it. What nobody has asked for before is not for this edit to take away. */
  const isLeft = (mod, way) => {
    const [was, { name }] = [known.get(nameOf(way)), way.at(-1)]
    if (!was || asksFor(name, mod.ast).length >= asksFor(name, before.ast).length) return false
    return isInner(mod, way) && doesShow(mod, way.at(-1)) && askersOf(mod, way)?.length === 0 && askersOf(before, was)?.length > 0
  }
  let mod = now
  for (let n = 0; n < MANY; n++) {
    const gone = functionsIn(mod.ast).find((way) => isLeft(mod, way))
    if (!gone) break
    mod = inSteps(mod, (s) => cutLines(s, mod, [gone.at(-1)]))
  }
  return mod
}

// --- To another class or file -------------------------------------------------------------------------------------------------------

/**
 * A line that a block brings along, as an edit keeps it.
 * @typedef {{ name: string, code: string, isMember: boolean, isUnder: boolean }} Brought `isMember` is set for one of a class, `isUnder` for one that has nothing between it and the one before it
 */
/** Stands by the widget that the page selects afterwards, until that has an address in its new place. */
const IN_HAND = markOf('in hand')
/** Code with the address that the widget in hand has by then. */
export const addressed = (code, { file }, uid) => code.replaceAll(IN_HAND, markOf(bornId(file, uid)))
/** Code without the addresses that it had, but for the widget `id`, which a person has in hand. */
export const inHand = (code, id) => code.replace(MARKED, (mark) => (mark === markOf(id) ? IN_HAND : ''))

/**
 * The lines that go along with a block to another class or file, in the order that they have in the code.
 * @param {import('./reach.js').Along[]} along
 * @param {(s: MagicString) => void} [change] takes away what has no meaning in the other place
 * @returns {Brought[]}
 */
export const broughtBy = (mod, along, change = () => {}) => inOrder(along).map(({ way, names }, n, all) => {
  const line = way.at(-1)
  const start = startOf(mod, line)
  const s = new MagicString(mod.code)
  change(s)
  for (const { start, end, text } of renames(line, names)) s.overwrite(start, end, text)
  return { name: madeByLine(line)[0], code: pieceOf(s, mod, start, line.end), isMember: way.length > 2, isUnder: n > 0 && isUnder(mod.code, all[n - 1].way.at(-1).end, start) }
})
const inOrder = (along) => along.toSorted((a, b) => a.way.at(-1).start - b.way.at(-1).start)

/** One line out of code that an edit has kept, with the code that it can be read in. */
function readLine({ code, isMember }) {
  const [head, tail] = isMember ? ['class _ {\n', '\n}'] : ['', '']
  const text = head + code + tail
  const { file } = read(text)
  return { text, from: head.length, to: text.length - tail.length, line: isMember ? file.list[0].list[0] : file.list[0] }
}
/** Where a line says its name. Null for one that has several or none. */
function nameIn({ type, at, list }) {
  const [only, ...more] = type === 'Field' ? list : []
  return at ?? (only && !more.length ? { start: only.start, end: only.start + only.name.length } : null)
}
/** A class says its own once more before each of its constructors. */
const namesBefore = ({ type, list }) => (type === 'Class' ? list.flatMap((line) => (line.type === 'Constructor' && line.at) || []) : [])
/** What the lines are that a block brings along. @param {Brought[]} lines */
export const readLines = (lines) => lines.map((one) => readLine(one).line)
/** The places of a line that go by one of these names, `this._top()` as well, and what stands there then. */
function placesOf(line, names) {
  const found = renames(line, names).map(({ start, end, text }) => ({ start, end, text }))
  const visit = (node) => {
    if (node.type === 'Member' && node.value.type === 'This' && names.has(node.name)) found.push({ start: node.at.start, end: node.at.end, text: names.get(node.name) })
    for (const child of children(node)) visit(child)
  }
  visit(line)
  return found
}

/**
 * Writes the lines that a block brings along, into the class of its new place or into the file. What stands there already stays one, but for functions that give a part of a screen.
 * @param {object[]} way to the new place
 * @param {Brought[]} lines
 * @param {Map<string, string>} [locals] what other names are called there
 * @returns {Map<string, string>} new names for those of the lines whose names mean something else there
 */
export function bring(s, mod, way, lines, locals = new Map()) {
  const [file, top] = way
  const into = classFor(way)
  const at = { way, scope: mod.unit, libraries: librariesNow().libraries }
  const homeOf = ({ isMember }) => (isMember && into) || file
  const plain = (text) => unmarked(text).replace(/\s+/g, ' ').trim()
  const lineFor = ({ name, ...one }) => homeOf(one).list.find((other) => madeByLine(other).includes(name))
  const isLike = (one) => {
    const line = lineFor(one)
    return Boolean(line) && plain(pieceOf(new MagicString(mod.code), mod, startOf(mod, line), line.end)) === plain(one.code)
  }
  // One that is the same word for word may ask for another one that is not.
  let same = lines.filter(isLike)
  for (let before = null; before !== same.length; ) {
    before = same.length
    same = same.filter(({ name, code }) => lines.every((one) => one.name === name || same.includes(one) || !isWordOf(code, one.name)))
  }
  const fresh = lines.filter((one) => !same.includes(one) || (isFunction(lineFor(one)) && doesShow(mod, lineFor(one))))
  const names = new Map()
  const own = fresh.map(({ name }) => name)
  // A name in another part of the same library is known here as well.
  const beside = new Set(besideOf(mod).flatMap(({ ast }) => ast?.list.flatMap(madeByLine) ?? []))
  for (const { name, ...one } of fresh) {
    const home = homeOf(one)
    const isTaken = (next) => [...names.values()].includes(next) || isWordOf(mod.code.slice(home.start, home.end), next) || (home === into ? isFromBefore(home, next, at) : beside.has(next))
    if (!isTaken(name)) continue
    if (!nameIn(readLine({ name, ...one }).line)) throw new EditError(`Здесь именем ${name} названо другое, и блок показал бы не то.`)
    names.set(name, nextName(name, (next) => own.includes(next) || isTaken(next)))
  }
  const all = new Map([...locals, ...names])
  // A widget and its state stand together, behind those two that have had their names before.
  const classes = fresh.map(lineFor).filter((line) => line?.type === 'Class').toSorted((a, b) => a.start - b.start)
  let last = null
  for (const one of fresh) {
    const { text, from, to, line: made } = readLine(one)
    const copy = new MagicString(text)
    for (const { start, end, text } of placesOf(made, all)) copy.overwrite(start, end, text)
    if (names.has(one.name)) for (const { start, end } of [nameIn(made), ...namesBefore(made)]) copy.overwrite(start, end, names.get(one.name))
    const home = homeOf(one)
    if (home === file && made.words?.has('static')) {
      const at = made.start + text.slice(made.start).search(/\bstatic\s/)
      copy.remove(at, at + 'static '.length)
    }
    const line = (made.type === 'Class' && classes.at(-1)) || lineFor(one) || (home === file ? top : home.list.at(-1))
    writeBehind(s, mod, line, copy.snip(from, to).toString(), one.isUnder && last?.line === line && lines.indexOf(one) === lines.indexOf(last.one) + 1)
    last = { one, line }
  }
  return names
}

/**
 * Lines go to another class of the same file together with a block. What others need as well stays, and a copy of it goes.
 * @param {object} mod the file without the block
 * @param {object[]} way to the new place
 * @param {import('./reach.js').Along[]} along as they were before
 */
export function follow(s, mod, way, along) {
  const now = new Map(linesIn(mod.ast).map((one) => [nameOf(one), one]))
  const all = inOrder(along.map(({ way, names }) => ({ way: now.get(nameOf(way)), names })))
  const leaving = leavingOf(mod, all.map((one) => one.way))
  const lines = broughtBy(mod, all).map((one, i) => (leaving.includes(all[i].way.at(-1)) ? one : { ...one, code: unmarked(one.code) }))
  const names = bring(s, mod, way, lines)
  cutLines(s, mod, leaving)
  return names
}

/** What lines are called in their file, so that they can be found there later. @param {import('./reach.js').Along[]} along */
export const namesOf = (along) => along.map(({ way }) => nameOf(way))
const found = (mod, names) => linesIn(mod.ast).filter((way) => names.includes(nameOf(way)))
/** The source of a block with that of the lines that go along with it. @param {string[]} names */
export const sourceWith = (mod, node, names) => [node, ...found(mod, names).map((way) => way.at(-1))].map((one) => sourceOf(mod, one)).join('\n')
/** Takes those of some lines away that nobody asks for any more. @param {string[]} names */
export const withoutThese = (mod, names) => inSteps(mod, (s) => cutLines(s, mod, leavingOf(mod, found(mod, names))))

/** Functions that a copied block is to have for itself, since the one that it is a copy of is still there with them. */
export function ownFor(mod, node, to) {
  if (mod.file !== to.file) return []
  const there = new Map(functionsIn(to.ast).map((way) => [nameOf(way), way]))
  const isUsed = (fn) => {
    const way = functionsIn(mod.ast).find((one) => one.at(-1) === fn)
    return there.has(nameOf(way)) && askersOf(to, there.get(nameOf(way)))?.length !== 0
  }
  return soleIn(mod, [node]).map(({ fn }) => fn).filter(isUsed)
}
