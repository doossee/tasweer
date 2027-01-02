// What the code calls the thing that tells a widget where it stands, and how a function can get it that has none, `Widget _title() => …`: whoever calls it hands on its own.
import { children } from '../nodes.js'
import { homeOf, knowsItself, madeBy, membersOf, namedIn, typeAround } from './names.js'
import { handedAs } from './narrow.js'

/**
 * @typedef {{ way: object[], scope: object, libraries: import('./libraries.js').Libraries, codeOf?: (unit: object) => string }} Place what stands around a piece of the code. `codeOf` tells what is written in another file by now
 * @typedef {{ use: object[], name: string }[]} Calls all places that ask for a function or a getter, as the ways there, and what each of them can call the context
 */

const heard = new WeakMap()
/** What a function is told as the context where only those who call it say so: `builder: (ctx) => …`. */
function heardBy(way, { libraries, ...at }) {
  const node = way.at(-1)
  if (node.type !== 'Function' || !libraries) return undefined
  if (heard.get(node)?.version !== libraries.version) heard.set(node, { version: libraries.version, own: node.params.list.find((p) => !p.of && !/^_+$/.test(p.name) && handedAs(p.name, { ...at, libraries, way })?.name === 'BuildContext') })
  return heard.get(node).own
}
/**
 * What the code there calls the thing that tells a widget where it stands, or null where there is none.
 * @param {{ way: object[] } & Partial<Place>} at
 * @param {boolean} [isSure] false to name also one that may be missing, `BuildContext? context`: nothing new can count on that
 */
export function contextAt(at, isSure = true) {
  const { way } = at
  for (const [i, node] of [...way.entries()].reverse()) {
    const params = node.params?.list ?? []
    const own = params.find((p) => p.of?.name === 'BuildContext') ?? params.find((p) => p.name === 'context') ?? heardBy(way.slice(0, i + 1), at)
    // A painter may call its canvas so, and what is around it goes by another name there.
    if (own?.of && own.of.name !== 'BuildContext') return null
    if (own && own.name !== '_') return isSure && own.of?.maybe ? null : own.name
    // A state that is only being made has a context, but may ask nothing of it yet.
    if (node.type === 'Class') return madeBy(node).has('context') && !(isSure && typeAround('context', { way: way.slice(0, i + 1) })?.maybe) && knowsItself(way) && (way[i + 1]?.name !== 'initState' || way.slice(i + 2).some((one) => one.type === 'Function')) ? 'context' : null
  }
  return null
}

const CALLED = /^(NamedFunction|Method)$/
/** A getter can be made a function, and so be told something as well. */
const TOLD = /^(NamedFunction|Method|Getter)$/
/** The function of a file or of a class that a place is in, by its number on the way. */
export function outerIn(way, isIt = CALLED) {
  const i = way.findIndex(({ type }) => isIt.test(type))
  return i > 0 && way[i + 1] === way[i].body && /^(File|Class)$/.test(way[i - 1].type) ? i : -1
}
const isOwn = (name) => name.startsWith('_')

/** Whether some other file asks for something by this name. One with a line before it is known to its own library only. */
export function isKnownElsewhere(name, { scope, libraries, codeOf = ({ code }) => code }) {
  const unit = libraries.unit(scope.path)
  const files = !isOwn(name) ? [...libraries.units.values()].filter((one) => !libraries.host.isFixed(one.path)) : unit ? libraries.libraryOf(unit) : []
  // What is only told something by that name, `padding(top: 8)`, asks for nothing.
  const word = new RegExp(`(?<![\\w$])${name}(?![\\w$:])`)
  return files.some((one) => one.path !== scope.path && word.test(codeOf(one)))
}
/** Whether a class has a function of this name from one that it is made of. */
export function isFromBefore(home, name, { way: [file], scope, libraries }) {
  const line = new RegExp(`^[ \\t]*(?:[\\w<>?,.()[\\] ]+ )?${name}\\s*[<(=;]`, 'm')
  const visit = ({ parent, mixed = [], keeps = [], also = [] }, from, deep) => [parent, ...mixed, ...keeps, ...also].some((type) => {
    if (!type || deep > 20) return false
    const near = from === scope ? file.list.find((line) => line.type === 'Class' && line.name === type.name) : null
    if (near) return membersOf(near).includes(name) || visit(near, scope, deep + 1)
    const thing = libraries.find(from, type.name, type.prefix)
    // Nobody can tell what a class has that is not found.
    if (!thing) return !isOwn(name)
    return (!isOwn(name) && line.test(thing.unit.code)) || visit(thing, thing.unit, deep + 1)
  })
  return visit(home, scope, 0)
}

/** Whether a name in the code is that of a function of `home`, and null where nobody can tell. */
function isItsOwn(use, name, home, others) {
  const node = use.at(-1)
  const around = use.findLast((one) => one.type === 'Class')
  if (node.type === 'Name' || ['This', 'Super'].includes(node.value?.type)) {
    const owner = node.type === 'Name' ? homeOf(use, name) : around && membersOf(around).includes(name) ? around : null
    // What nobody around has may be what the class is made of.
    return owner ? owner === home : home.type === 'Class' && around?.parent ? null : false
  }
  if (home.type === 'File') return false
  const of = ['Name', 'Member'].includes(node.value?.type) ? node.value.name : ''
  if (/^_?[A-Z]/.test(of)) return of === home.name
  return isOwn(name) && !others.length ? true : null
}
const asked = new WeakMap()
/** The ways to all places of a file that have the name of one of its functions. They are looked for once for all of these. */
export function asksFor(name, file) {
  if (!asked.has(file)) {
    const own = file.list.flatMap((line) => (line.type === 'Class' ? line.list : line)).filter(({ type }) => /^(Method|NamedFunction|Getter)$/.test(type))
    const found = new Map(own.map((one) => [one.name, []]))
    const way = []
    const visit = (node) => {
      way.push(node)
      if (node.type === 'Name' || node.type === 'Member') found.get(node.name)?.push([...way])
      for (const child of children(node)) visit(child)
      way.pop()
    }
    visit(file)
    asked.set(file, found)
  }
  return asked.get(file).get(name) ?? []
}
/**
 * All places that ask for the function at the end of a way.
 * @returns {object[][] | null} the ways to its name there, or null where nobody can tell all of them
 */
export function usesOf(way, at) {
  const [home, { name, words, notes }] = way.slice(-2)
  const [file] = way
  const isClass = (line) => line.type === 'Class'
  if (!/^\w+$/.test(name) || words?.has('external') || notes?.some((note) => note.name === 'override')) return null
  const others = file.list.filter((line) => isClass(line) && line !== home && membersOf(line).includes(name))
  // One that stands for this one in a class made of it has to be told the same.
  const isMadeOfOurs = ({ parent, mixed, keeps }) => [parent, ...mixed, ...keeps].some((type) => type && file.list.some((line) => isClass(line) && line.name === type.name))
  if (isClass(home) && !words.has('static') && (others.some(isMadeOfOurs) || isFromBefore(home, name, at))) return null
  if (isKnownElsewhere(name, at)) return null
  const uses = []
  for (const use of asksFor(name, file)) {
    const isOurs = isItsOwn(use, name, home, others)
    if (isOurs === false) continue
    if (!isOurs) return null
    uses.push(use)
  }
  return uses
}
/** The same for one that is only ever called, and handed to nobody: that one can be told something more. */
export function callsOf(way, at) {
  const uses = usesOf(way, at)
  return uses?.every((use) => use.at(-2).type === 'Call' && use.at(-2).callee === use.at(-1)) ? uses : null
}
/** The same for a getter. Nobody gives a function a new value, and so one that is also set stays what it is. */
const readsOf = (way, at) => (way.at(-2).list.some(({ type, name }) => type === 'Setter' && name === way.at(-1).name) ? null : usesOf(way, at))

/**
 * The functions that have to be told the context so that a place knows it.
 * @param {Place} at
 * @returns {Map<object, Calls> | null} null where it is not to be had
 */
export function hearersOf(at, found = new Map()) {
  const { way } = at
  const i = outerIn(way, TOLD)
  if (i < 0) return null
  if (found.has(way[i])) return found
  // Something else goes by that name there.
  if (homeOf(way, 'context') || !at.libraries?.find(at.scope, 'BuildContext')) return null
  const uses = (way[i].type === 'Getter' ? readsOf : callsOf)(way.slice(0, i + 1), { ...at, way })
  if (!uses?.length) return null
  const calls = []
  found.set(way[i], calls)
  for (const use of uses) {
    const name = contextAt({ ...at, way: use })
    if (!name && !hearersOf({ ...at, way: use }, found)) return null
    calls.push({ use, name: name ?? 'context' })
  }
  return found
}

const kept = new WeakMap()
/** What new code may call the context there: the name that it has, or the one that it gets when the function is told it. @param {Place} at @returns {string | null} */
export function contextFor(at) {
  const name = contextAt(at)
  if (name || !at.libraries) return name
  const fn = at.way[outerIn(at.way, TOLD)]
  if (!fn || homeOf(at.way, 'context')) return null
  const { version } = at.libraries
  if (kept.get(fn)?.version !== version) kept.set(fn, { version, isHeard: Boolean(hearersOf(at)) })
  return kept.get(fn).isHeard ? 'context' : null
}

/** The functions of a file that ask for a context which nothing around them has. @returns {Map<string, object[]>} by their names, with the way to the first of these places */
export function askingIn(file) {
  const found = new Map()
  for (const way of namedIn('context', [file])) {
    const i = way.at(-1).type === 'Name' ? outerIn(way, TOLD) : -1
    const key = i > 0 ? `${way[i - 1].name ?? way[i - 1].start} ${way[i].name}` : null
    if (key && !found.has(key) && !homeOf(way, 'context')) found.set(key, way)
  }
  return found
}
