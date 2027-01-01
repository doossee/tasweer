// What a block of Dart takes from the code around it, and whether another place has the same.
import { EditError } from '../errors.js'
import { unmarked } from '../ids.js'
import { children } from '../nodes.js'
import { contextFor } from './context.js'
import { librariesNow } from './module.js'
import { askedOf, freeNames, homeOf, isStatic, madeBy, references, topNames, wayTo } from './names.js'
import { isSureAt } from './narrow.js'
import { standing } from './standing.js'
import { heldBy, isDoubted } from './sure.js'
import { bare, isSettledBy, textOf } from './values.js'

const elementAt = (mod, place) => mod.elements.get(place.into ?? place.before ?? place.after)
/** All that stands around a place, from the whole file down to the block that it is beside, or in. */
export function wayToPlace(mod, place) {
  const element = elementAt(mod, place)
  if (!element) return []
  const { way, node, unitNode } = place.into ? element : standing(element)
  return place.into || !unitNode ? way : way.slice(0, way.indexOf(unitNode) + 1 || way.indexOf(node) + 1)
}
/** The same for a block that is in the file. */
function wayToBlock(mod, node) {
  const all = [...mod.elements.values()]
  return (all.map(standing).find((el) => el.whole === node) ?? all.find((el) => el.whole === node || el.node === node))?.way ?? wayTo(mod.ast, node)
}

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

const MEMBER = /^(Class|Method|NamedFunction|Getter|Setter|Constructor)$/
/**
 * What makes a name for the code at the end of a way, in the words of the code.
 * @returns {{ words: string, asks: string[], around: object | null, isLine: boolean }} also the names that these words ask for, and the call that gives a function what it is told
 */
function makerOf(mod, way, home, name) {
  const at = way.indexOf(home)
  const said = (start, end) => unmarked(mod.code.slice(start, end)).replace(/\s+/g, ' ').trim()
  const whose = way.slice(0, at + 1).filter((n) => MEMBER.test(n.type)).map((n) => n.name).join('.')
  const made = (start, end, { asks = [], around = null, isLine = false } = {}) => ({ words: `${whose} ${said(start, end)}`, asks: asks.filter(Boolean).flatMap(freeNames), around, isLine })
  const line = home.type === 'Class' ? null : home.list?.find((one) => madeBy({ type: 'Block', list: [one] }).has(name))
  if (line) return made(line.start, line.type === 'NamedFunction' ? line.body.start : line.end, { asks: line.type === 'NamedFunction' ? [] : [line], isLine: true })
  if (home.type !== 'Function') {
    // A class has its names by itself, and a function by its own name.
    if (MEMBER.test(home.type)) return made(0, 0)
    const value = way.slice(0, at).findLast((n) => n.type === 'Switch' || n.type === 'SwitchLine')?.value
    return made(home.start, (home.yes ?? home.body ?? home).start, { asks: [home.of, home.test, home.type === 'Case' ? value : null] })
  }
  const call = way.slice(0, at).findLast((n) => n.type === 'Call' || MEMBER.test(n.type))
  const arg = way[at - 1]?.type === 'Arg' ? way[at - 1] : null
  if (call?.type !== 'Call' || !arg) return made(home.start, home.body.start)
  const told = `${said(call.callee.start, call.callee.end)} ${arg.name ?? ''}`
  return { ...made(home.params.start, home.params.end, { asks: [call.callee], around: call }), told, rest: `${said(call.start, home.body.start)}…${said(home.body.end, call.end)}` }
}
/**
 * Whether a name is the same thing in two versions of a file: then a block that asks for it may stand there as well.
 * @param {object} from the file as it was, with the way to the block there
 * @param {object} to the file as it is, with the way to the other place
 */
function isSame({ mod: from, way: here }, { mod: to, way: there }, name, known = new Set()) {
  const [home, theirs] = [homeOf(here, name), homeOf(there, name)]
  if (!isLocal(home) || !isLocal(theirs)) return !isLocal(home) && !isLocal(theirs)
  if (from === to) return home === theirs
  if (known.has(name) || home.type !== theirs.type) return known.has(name)
  const [one, other] = [makerOf(from, here, home, name), makerOf(to, there, theirs, name)]
  if (one.words !== other.words || one.told !== other.told) return false
  // Two lists of a page may tell their rows apart by the same words. So it has to be the same list, or one that is written like it.
  const idOf = (mod, node) => [...mod.elements.values()].find((element) => element.node === node)?.id
  if (one.around && one.rest !== other.rest && (!idOf(from, one.around) || idOf(from, one.around) !== idOf(to, other.around))) return false
  const [inner, outer] = [[from, here, home], [to, there, theirs]].map(([mod, way, node]) => ({ mod, way: way.slice(0, way.indexOf(node) + (one.isLine ? 1 : 0)) }))
  return one.asks.every((ask) => ask === name || isSame(inner, outer, ask, new Set([...known, name])))
}
const isContext = (home, name) => name === 'context' || Boolean(home.params?.list.find((p) => p.name === name)?.of?.name === 'BuildContext')
/** Ways to write a value that need no brackets before a dot. */
const TIGHT = new Set(['Name', 'Member', 'Call', 'Index', 'Sure', 'Number', 'String', 'Bool', 'Null', 'This', 'Brackets', 'List', 'Table'])

/**
 * A value that is the same wherever it is written: `final theme = Theme.of(context);`, or one that is known beforehand.
 * @returns {{ node: object, text: string } | null} the value without the name
 */
function sameAnywhere(mod, name, home, way) {
  if (home.type !== 'Block') return null
  const made = home.list.flatMap((line) => (line.type === 'Making' && !line.words.has('late') && isSettledBy(line, name, home) ? line.list : [])).find((m) => m.name === name)
  if (!made?.value) return null
  const inner = way.slice(0, way.indexOf(home) + 1)
  const free = references(made.value).filter((r) => isLocal(homeOf(inner, r.name)))
  const isAsked = free.length && free.every((r) => isContext(homeOf(inner, r.name), r.name)) && !/\bnew\b|=>|\{/.test(textOf(mod, made.value))
  const isPlain = ['Number', 'String', 'Bool', 'Null'].includes(bare(made.value).type) && !references(made.value).length
  if (!isAsked && !isPlain) return null
  const text = textOf(mod, made.value)
  return { node: made.value, text: TIGHT.has(made.value.type) ? text : `(${text})` }
}

/** Whether a block hands something on to what takes nothing less, `Text(message)`. @param {object[]} way down to the block */
function isHanded(mod, way, thing) {
  const node = way.at(-1)
  const isIt = way.at(-2)?.type === 'Arg' && textOf(mod, node).replace(/\s+/g, '') === thing
  if (isIt) return isSureAt(way, { code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way })
  return [...children(node)].some((child) => isHanded(mod, [...way, child], thing))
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
  const goal = elementAt(to, place)
  const outer = here.slice(0, here.indexOf(node) < 0 ? undefined : here.indexOf(node))
  const uses = new Map()
  const names = new Map()
  const open = new Set()
  const missing = []
  const context = contextFor({ way: there, scope: to.unit, libraries: librariesNow().libraries })
  // The block may be copied from the same file as it was a little earlier.
  const isHome = from.file === to.file
  const [ours, theirs] = [outer, there].map((way) => way.findLast((n) => n.type === 'Class'))
  /** What a class has from the one that it is made of, `query` of a search, is written nowhere in its file. */
  const isHeir = (name) => /^_?[a-z]/.test(name) && Boolean(ours?.parent) && !(isHome && ours.name === theirs?.name) && !librariesNow().libraries.find(from.unit, name)
  /** Names of the whole file, and of what it imports. */
  const take = (name) => {
    if (isLocal(homeOf(there, name))) throw new EditError(`Здесь именем ${name} названо другое, и блок показал бы не то.`)
    if (name === goal?.owner && isHome && !here.includes(from.components.get(name)?.fn)) throw new EditError(`${name} нельзя положить внутрь него самого.`)
    if (top.has(name) || !isHome) uses.set(name, false)
  }
  for (const name of freeNames(node)) {
    const home = homeOf(outer, name)
    if (!isLocal(home)) {
      if (!home && isHeir(name)) missing.push(name)
      else take(name)
      continue
    }
    if (isHome && isSame({ mod: from, way: outer }, { mod: to, way: there }, name)) {
      if (!isReady(there, homeOf(there, name), name)) missing.push(name)
      continue
    }
    if (isContext(home, name)) {
      if (!context) missing.push(name)
      else if (context !== name) names.set(name, context)
      continue
    }
    if (home.type === 'Class' && home.name && isStatic(home, name)) {
      // What a class has once for all can be asked from anywhere, with the name of the class before it.
      if (name.startsWith('_') && !isHome) missing.push(name)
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
  // `Shelf._title` is known in no other file, though the class before it is.
  if (!isHome) missing.push(...[...askedOf(node).keys()].filter((name) => name.startsWith('_')))
  if (missing.length) throw new EditError('Этот блок показывает данные, которых здесь нет.')

  const code = from.code.slice(node.start, node.end).replace(/\s+/g, '')
  const around = here.slice(0, here.indexOf(node) < 0 ? here.length : here.indexOf(node) + 1)
  const [held, typed] = [heldBy(to, there), heldBy(from, around, true)]
  for (const thing of heldBy(from, around)) {
    // Outside of the condition there may be no user to read from.
    if (!held.has(thing) && (new RegExp(`(^|[^.\\w$])${thing.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(!|\\.|\\[)`).test(code) || (typed.has(thing) && isHanded(from, [...outer, node], thing)))) {
      throw new EditError(`Этот блок виден, только когда есть ${thing}, а здесь этого никто не проверяет.`)
    }
  }
  return { uses, hooks: [], names, open }
}
