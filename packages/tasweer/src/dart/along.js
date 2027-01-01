// What goes along with a block. A part of a screen may have a function of its own, and then all that stands in the code where a person sees it is a call, `_header()`. A copy of such a part gets a copy of that
// function, or a change of the one would change the other as well, and with the last call gone nobody needs the function any more.
import { bornId, unmarked } from '../ids.js'
import { indentAt, lineStart } from '../layout.js'
import { givenBy } from './built.js'
import { asksFor, usesOf } from './context.js'
import { MARKED, markOf } from './lex.js'
import { librariesNow } from './module.js'
import { indented, lineEnd, noteAfter, startOf } from './rows.js'
import { copyOf, inSteps, pieceOf } from './steps.js'
import { madeIn } from './values.js'
import { ways } from './ways.js'

/** The ways to all functions of a file and of its classes, each with what it is in before it. */
const functionsIn = (file) => file.list.flatMap((line) => (line.type === 'Class' ? line.list.map((one) => [file, line, one]) : [[file, line]])).filter((way) => /^(Method|NamedFunction|Getter)$/.test(way.at(-1).type))

/** Whether a function gives something that stands on a page. */
function doesShow(mod, fn) {
  const { libraries } = librariesNow()
  const isWidget = ({ name, prefix }) => name === 'PreferredSizeWidget' || libraries.sortOf(libraries.find(mod.unit, name, prefix)) === 'widget'
  const isShown = (type) => (/^(List|Iterable)$/.test(type.name) ? Boolean(type.args?.list.some(isShown)) : isWidget(type))
  const isMade = (e) => (madeIn(e)?.name ? isWidget(madeIn(e)) : ways(e).some(isMade))
  return fn.returns ? isShown(fn.returns) : givenBy(fn).some(isMade)
}

/** All that asks for the function at the end of a way, but for itself. Null where nobody can tell. */
const askersOf = (mod, way) => usesOf(way, { way, scope: mod.unit, libraries: librariesNow().libraries })?.filter((use) => !use.includes(way.at(-1))) ?? null

// --- Lines of a file ----------------------------------------------------------------------------------------------------------------

/** The line of the code that a place is on. */
const lineAt = (code, at) => code.slice(lineStart(code, at), lineEnd(code, at))
const isBlank = (code, at) => at < code.length && !lineAt(code, at).trim()

/** Writes something behind a line, as far from it as those around it are from each other. */
function writeBehind(s, { code, ...mod }, line, text) {
  const [from, to] = [lineStart(code, startOf({ code, ...mod }, line)), lineEnd(code, line.end)]
  const indent = indentAt(code, line.start)
  // Short ones may stand one under the other without anything between them.
  const isNear = (at) => at >= 0 && at < code.length && /[^\s{}]/.test(lineAt(code, at)) && !/\{\s*$/.test(lineAt(code, at))
  const isTight = !/\n/.test(code.slice(line.start, line.end) + text) && (isNear(from - 1) || isNear(to + 1))
  s.appendLeft(line.end + noteAfter(code, line.end).length, `${isTight ? '\n' : '\n\n'}${indent}${indented(text, indent)}`)
}

/** Takes a line away with the notes above it, and with one of the blank lines around it. */
function cutLine(s, mod, line) {
  const { code } = mod
  const start = startOf(mod, line)
  const end = line.end + noteAfter(code, line.end).length
  if (code.slice(lineStart(code, start), start).trim() || code.slice(end, lineEnd(code, end)).trim()) return void s.remove(line.start, line.end)
  const [from, to] = [lineStart(code, start), Math.min(lineEnd(code, end) + 1, code.length)]
  const isApart = from > 0 && isBlank(code, from - 1)
  const isLast = /^\s*(\}|$)/.test(code.slice(to))
  s.remove(isApart && (isLast || isBlank(code, to)) ? lineStart(code, from - 1) : from, !isApart && isBlank(code, to) ? lineEnd(code, to) + 1 : to)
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
const isWordOf = (code, name) => new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$&')}(?![\\w$])`).test(code)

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
/** What a function goes by in its file. */
const nameOf = ([, ...way]) => way.map((one) => one.name ?? `at ${one.start}`).join(' ')
/** Whether only its own file can ask for a function: by a name that no other file knows, or because nobody holds a widget in hand to ask it for something. */
function isInner(mod, [, ...way]) {
  const { libraries, isTested } = librariesNow()
  const [home, { name }] = way.length > 1 ? way : [null, ...way]
  if (name.startsWith('_') || home?.name?.startsWith('_')) return true
  return Boolean(home?.name) && /^(widget|state)$/.test(libraries.sortOf(mod.unit.things.get(home.name))) && !isTested?.(name)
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
    mod = inSteps(mod, (s) => cutLine(s, mod, gone.at(-1)))
  }
  return mod
}
