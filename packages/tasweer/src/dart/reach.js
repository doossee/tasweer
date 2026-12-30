// What a block of Dart takes from the code around it, and whether another place has the same.
import { EditError } from '../errors.js'
import { freeNames, homeOf, madeBy, references, topNames } from './names.js'
import { bare, contextAt, textOf } from './values.js'

const elementAt = (mod, place) => mod.elements.get(place.into ?? place.before ?? place.after)
/** All that stands around a place, from the whole file down to the block that it is beside, or in. */
export function wayToPlace(mod, place) {
  const element = elementAt(mod, place)
  if (!element) return []
  const { way, node, unitNode } = element
  return place.into || !unitNode ? way : way.slice(0, way.indexOf(unitNode) + 1 || way.indexOf(node) + 1)
}
/** The same for a block that is in the file. */
const wayToBlock = (mod, node) => [...mod.elements.values()].find((el) => el.whole === node || el.node === node)?.way ?? [mod.ast]

/** Whether the name is there before the code that asks for it. */
function isReady(way, home, name) {
  if (home.type !== 'Block') return true
  const line = home.list.find((l) => madeBy({ type: 'Block', list: [l] }).has(name))
  return !line || line.end <= (way[way.indexOf(home) + 1]?.start ?? way.at(-1).start)
}

/** The home of a name that not the whole file knows. */
const isLocal = (home) => Boolean(home) && home.type !== 'File'
const isContext = (home, name) => name === 'context' || Boolean(home.params?.list.find((p) => p.name === name)?.of?.name === 'BuildContext')
/** Ways to write a value that need no brackets before a dot. */
const TIGHT = new Set(['Name', 'Member', 'Call', 'Index', 'Sure', 'Number', 'String', 'Bool', 'Null', 'This', 'Brackets', 'List', 'Table'])

/**
 * A value that is the same wherever it is written: `final theme = Theme.of(context);`, or one that is known beforehand.
 * @returns {{ node: object, text: string } | null} the value without the name
 */
function sameAnywhere(mod, name, home, way) {
  if (home.type !== 'Block') return null
  const made = home.list.flatMap((line) => (line.type === 'Making' && !line.words.has('late') && /final|const/.test([...line.words]) ? line.list : [])).find((m) => m.name === name)
  if (!made?.value) return null
  const inner = way.slice(0, way.indexOf(home) + 1)
  const free = references(made.value).filter((r) => isLocal(homeOf(inner, r.name)))
  const isAsked = free.length && free.every((r) => isContext(homeOf(inner, r.name), r.name)) && !/\bnew\b|=>|\{/.test(textOf(mod, made.value))
  const isPlain = ['Number', 'String', 'Bool', 'Null'].includes(bare(made.value).type) && !references(made.value).length
  if (!isAsked && !isPlain) return null
  const text = textOf(mod, made.value)
  return { node: made.value, text: TIGHT.has(made.value.type) ? text : `(${text})` }
}

/** What a condition asks about: of `user != null` it is `user`, and of `items.isNotEmpty` it is `items`. */
function askedBy(mod, test, holds) {
  const e = bare(test)
  if (!e) return []
  if (e.type === 'Unary' && e.sign === '!') return askedBy(mod, e.value, !holds)
  if (e.type === 'Binary' && e.sign === (holds ? '&&' : '||')) return [e.left, e.right].flatMap((part) => askedBy(mod, part, holds))
  if (e.type === 'Binary' && e.sign === (holds ? '!=' : '==')) return [[e.left, e.right], [e.right, e.left]].flatMap(([one, other]) => (bare(other).type === 'Null' ? [mod.code.slice(one.start, one.end)] : []))
  if (e.type === 'Is' && holds) return [mod.code.slice(e.value.start, e.value.end)]
  return e.type === 'Member' && /^(isNotEmpty|has[A-Z]\w*)$/.test(e.name) === holds && /^(is(Not)?Empty|has[A-Z]\w*)$/.test(e.name) ? [mod.code.slice(e.value.start, e.value.end)] : []
}
const leaves = (line) => /^(Return|Leave)$/.test((line?.type === 'Block' ? line.list.at(-1) : line)?.type)
/** Things that are there for sure at the end of the way: inside of `if (user != null) …`, and after `if (user == null) return …;`. */
function heldBy(mod, way) {
  const found = new Set()
  const add = (test, holds) => { for (const one of askedBy(mod, test, holds)) found.add(one.replace(/\s+/g, '')) }
  way.forEach((n, i) => {
    const next = way[i + 1]
    if (/^(Choice|If|IfElement)$/.test(n.type) && next && next !== n.test) add(n.test, next === n.yes)
    if (n.type === 'Binary' && n.sign === '&&' && next === n.right) add(n.left, true)
    if (n.type === 'Block') for (const line of n.list.slice(0, Math.max(n.list.indexOf(next), 0))) if (line.type === 'If' && !line.no && leaves(line.yes)) add(line.test, false)
  })
  return found
}

/**
 * @param {object} from the file the block is in, or was in when it was copied
 * @param {object} node the block
 * @param {object} to the file of the other place
 * @param {{ into?: string, before?: string, after?: string }} place
 * @returns {{ uses: Map<string, boolean>, hooks: [], names: Map<string, string> }} what the block takes from its file, and what stands there for names that are not known in the other place
 */
export function reach(from, node, to, place) {
  const top = topNames(from.ast)
  const here = wayToBlock(from, node)
  const there = wayToPlace(to, place)
  // The same file a little earlier: the other place is known there under the same id.
  const before = from.file === to.file ? wayToPlace(from, place) : []
  const goal = elementAt(to, place)
  const outer = here.slice(0, here.indexOf(node) < 0 ? undefined : here.indexOf(node))
  const uses = new Map()
  const names = new Map()
  const missing = []
  const context = contextAt(there)
  /** Names of the whole file, and of what it imports. */
  const take = (name) => {
    if (isLocal(homeOf(there, name))) throw new EditError(`Блок использует ${name}, а в этом месте так называется другое.`)
    if (name === goal?.owner && from.file === to.file && !here.includes(from.components.get(name)?.fn)) throw new EditError(`${name} нельзя положить внутрь него самого.`)
    if (top.has(name) || from.file !== to.file) uses.set(name, false)
  }
  for (const name of freeNames(node)) {
    const home = homeOf(outer, name)
    if (!isLocal(home)) {
      take(name)
      continue
    }
    if (homeOf(before, name) === home) {
      if (!isReady(before, home, name)) missing.push(name)
      continue
    }
    if (isContext(home, name)) {
      if (!context) missing.push(name)
      else if (context !== name) names.set(name, context)
      continue
    }
    const own = home.type === 'Class' && home.list.find((m) => (m.words?.has('static')) && (m.name === name || m.list?.some((f) => f.name === name)))
    if (own && home.name) {
      // What a class has once for all can be asked from anywhere, with the name of the class before it.
      if (name.startsWith('_') && from.file !== to.file) missing.push(name)
      else {
        names.set(name, `${home.name}.${name}`)
        take(home.name)
      }
      continue
    }
    const same = sameAnywhere(from, name, home, here)
    const theirs = homeOf(there, name)
    const known = same && isLocal(theirs) && isReady(there, theirs, name) && sameAnywhere(to, name, theirs, there)
    if (known && known.text === same.text) continue
    if (!same || (!context && /\bcontext\b/.test(same.text))) {
      missing.push(name)
      continue
    }
    for (const r of references(same.node)) if (!isLocal(homeOf(outer, r.name))) take(r.name)
    names.set(name, context && context !== 'context' ? same.text.replace(/\bcontext\b/g, context) : same.text)
  }
  if (missing.length) throw new EditError(`Блок использует данные, которых в этом месте нет: ${missing.join(', ')}.`)

  const code = from.code.slice(node.start, node.end).replace(/\s+/g, '')
  const held = heldBy(to, there)
  for (const thing of heldBy(from, here.slice(0, here.indexOf(node) < 0 ? here.length : here.indexOf(node) + 1))) {
    // Outside of the condition there may be no user to read from.
    if (!held.has(thing) && new RegExp(`(^|[^.\\w$])${thing.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(!|\\.|\\[)`).test(code)) {
      throw new EditError(`Блок показывается, только когда есть ${thing}, и берёт из него данные. Там, куда вы его несёте, этого условия нет.`)
    }
  }
  return { uses, hooks: [], names }
}
