// What a block of Dart takes from the code around it, and whether another place has the same.
import { EditError } from '../errors.js'
import { children } from '../nodes.js'
import { librariesNow } from './module.js'
import { freeNames, homeOf, isStatic, madeBy, references, topNames } from './names.js'
import { heldBy, isDoubted } from './sure.js'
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

const gives = (node, name) => (node.type === 'Assign' && node.left.type === 'Name' && node.left.name === name) || [...children(node)].some((child) => gives(child, name))
/** Whether the name is there before the code that asks for it, with its value. */
function isReady(way, home, name) {
  if (home.type !== 'Block') return true
  const here = way[way.indexOf(home) + 1]?.start ?? way.at(-1).start
  const line = home.list.find((l) => madeBy({ type: 'Block', list: [l] }).has(name))
  if (line?.end > here) return false
  // `Widget tabs;` gets one further on, in the ways of a condition.
  const isEmpty = line?.type === 'Making' && line.list.some((made) => made.name === name && !made.value)
  return !isEmpty || !home.list.some((l) => l.end > here && gives(l, name))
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

/**
 * @param {object} from the file the block is in, or was in when it was copied
 * @param {object} node the block
 * @param {object} to the file of the other place
 * @param {{ into?: string, before?: string, after?: string }} place
 * @returns {{ uses: Map<string, boolean>, hooks: [], names: Map<string, string>, open: Set<string> }} what the block takes from its file, what stands there for names that are not known in the other place, and which of these may be nothing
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
  const open = new Set()
  const missing = []
  const context = contextAt(there)
  const [ours, theirs] = [outer, before].map((way) => way.findLast((n) => n.type === 'Class'))
  /** What a class has from the one that it is made of, `query` of a search, is written nowhere in its file. */
  const isHeir = (name) => /^_?[a-z]/.test(name) && Boolean(ours?.parent) && ours !== theirs && !librariesNow().libraries.find(from.unit, name)
  /** Names of the whole file, and of what it imports. */
  const take = (name) => {
    if (isLocal(homeOf(there, name))) throw new EditError(`Блок использует ${name}, а в этом месте так называется другое.`)
    if (name === goal?.owner && from.file === to.file && !here.includes(from.components.get(name)?.fn)) throw new EditError(`${name} нельзя положить внутрь него самого.`)
    if (top.has(name) || from.file !== to.file) uses.set(name, false)
  }
  for (const name of freeNames(node)) {
    const home = homeOf(outer, name)
    if (!isLocal(home)) {
      if (!home && isHeir(name)) missing.push(name)
      else take(name)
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
    if (home.type === 'Class' && home.name && isStatic(home, name)) {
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
    if (isDoubted(home, name)) open.add(name)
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
  return { uses, hooks: [], names, open }
}
