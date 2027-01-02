// What a block of Dart takes from the code around it, and whether another place has the same.
import { EditError, LACKS } from '../errors.js'
import { unmarked } from '../ids.js'
import { children } from '../nodes.js'
import { contextAt, contextFor } from './context.js'
import { librariesNow } from './module.js'
import { askedOf, classFor, freeNames, homeOf, isStatic, madeBy, madeByLine, membersOf, references, renames, topNames, wayTo } from './names.js'
import { handedAs, isSureAt } from './narrow.js'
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
/** Whether a name stands for the context, be it that only what calls a function says so: `builder: (ctx) => …`. */
function isContext(mod, home, name, way) {
  if (name === 'context') return true
  const param = home.params?.list.find((p) => p.name === name)
  const kind = param && !param.of ? handedAs(name, { code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way }) : param?.of
  return kind?.name === 'BuildContext'
}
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
  const isAsked = free.length && free.every((r) => isContext(mod, homeOf(inner, r.name), r.name, inner)) && !/\bnew\b|=>|\{/.test(textOf(mod, made.value))
  const isPlain = ['Number', 'String', 'Bool', 'Null'].includes(bare(made.value).type) && !references(made.value).length
  if (!isAsked && !isPlain) return null
  // Another place may call its context by another name.
  const { start: from } = made.value
  const text = renames(made.value, new Map(free.map((r) => [r.name, 'context']))).reduceRight((text, { start, end, text: next }) => text.slice(0, start - from) + next + text.slice(end - from), textOf(mod, made.value))
  return { node: made.value, text: TIGHT.has(made.value.type) ? text : `(${text})` }
}

/** Whether a block hands something on to what takes nothing less, `Text(message)`. @param {object[]} way down to the block */
function isHanded(mod, way, thing) {
  const node = way.at(-1)
  const isIt = way.at(-2)?.type === 'Arg' && textOf(mod, node).replace(/\s+/g, '') === thing
  if (isIt) return isSureAt(way, { code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way })
  return [...children(node)].some((child) => isHanded(mod, [...way, child], thing))
}

/** What can go along to another place: what does the same wherever it is written. What a class keeps in its things, and what stands for something of the class before it, cannot. */
function goesAlong(line) {
  if (line.type === 'Field') return line.words.has('const')
  return /^(Method|Getter|NamedFunction|Class|Alias)$/.test(line.type) && !line.words?.has('external') && !line.notes.some((note) => note.name === 'override')
}
/** The line of a class or of a file that makes a name. */
const lineOf = ({ list = [] }, name) => list.find((line) => madeByLine(line).includes(name))

/**
 * A line that a block needs, and that its new place does not have.
 * @typedef {{ way: object[], names: Map<string, string> }} Along `way` leads from the file down to it, and `names` tells what stands there for names that are not known in the new place
 */
/**
 * What a piece of code takes from its file to another place.
 * @typedef {object} Reached
 * @property {Map<string, boolean>} uses what comes from the file, or from what that imports
 * @property {[]} hooks
 * @property {Map<string, string>} names what stands there for names that are not known in the other place
 * @property {object[]} values those of it that are written out there
 * @property {Set<string>} open which of the names may be nothing
 * @property {Along[]} along the lines that have to come along
 * @property {{ name: string, words: string }[]} lacks what nobody knows there, and how to say that
 */
/**
 * @param {object} from the file the code is in, or was in when it was copied
 * @param {object} to the file of the other place
 * @param {{ into?: string, before?: string, after?: string }} place
 * @returns {(node: object, here: object[], own?: object[]) => Reached} asked about a piece of the code and the way down to it. `own` are functions that it is to have for itself, though its new place knows them as well
 */
export function reacher(from, to, place) {
  const { libraries } = librariesNow()
  const top = topNames(from.ast)
  const there = wayToPlace(to, place)
  const goal = elementAt(to, place)
  // The block may be copied from the same file as it was a little earlier.
  const isHome = from.file === to.file
  // What one file of a library keeps to itself, the others know as well.
  const isNear = isHome || libraries.libraryOf(from.unit)[0].path === libraries.libraryOf(to.unit)[0].path
  const context = contextFor({ way: there, scope: to.unit, libraries })
  const held = heldBy(to, there)
  return (node, here, own = []) => {
    const uses = new Map()
    const names = new Map()
    const values = []
    const open = new Set()
    const along = []
    const missing = []
    /** What stands in the way first, whatever else is not known. */
    const stops = []
    const bring = (way) => along.some((one) => one.way.at(-1) === way.at(-1)) || along.push({ way, names: new Map() })
    /** What a piece of code takes from around it. @param {object[]} outer what it stands in now @param {object[]} there and what it is going to stand in */
    const check = (piece, { outer, there, names, context }) => {
      const [ours, theirs] = [outer, there].map((way) => way.findLast((n) => n.type === 'Class'))
      /** What a class has from the one that it is made of, `query` of a search, is written nowhere in its file. */
      const isHeir = (name) => /^_?[a-z]/.test(name) && Boolean(ours?.parent) && !(isHome && ours.name === theirs?.name) && !libraries.find(from.unit, name) && !libraries.isPrefix(from.unit, name)
      /** Names of the whole file, and of what it imports. */
      const take = (name) => {
        if (isLocal(homeOf(there, name))) stops.push({ name, words: `Здесь именем ${name} названо другое, и блок показал бы не то.` })
        else if (name === goal?.owner && isHome && !here.includes(from.components.get(name)?.fn)) stops.push({ name, words: `${name} нельзя положить внутрь него самого.` })
        if (top.has(name) || !isHome) uses.set(name, false)
      }
      for (const name of freeNames(piece)) {
        const home = homeOf(outer, name)
        const line = home && /^(File|Class)$/.test(home.type) ? lineOf(home, name) : null
        const isMine = Boolean(line) && goesAlong(line)
        const way = isMine ? [...outer.slice(0, outer.indexOf(home) + 1), line] : null
        if (own.includes(line)) {
          bring(way)
          continue
        }
        if (!isLocal(home)) {
          if (!home && isHeir(name)) missing.push(name)
          else if (isMine && !isNear && name.startsWith('_')) bring(way)
          else take(name)
          continue
        }
        if (isHome && isSame({ mod: from, way: outer }, { mod: to, way: there }, name)) {
          if (!isReady(there, homeOf(there, name), name)) missing.push(name)
          continue
        }
        if (isContext(from, home, name, outer)) {
          if (!context) missing.push(name)
          else if (context !== name) names.set(name, context)
          continue
        }
        if (home.type === 'Class' && home.name && isStatic(home, name) && (isHome || !name.startsWith('_') || !isMine)) {
          // What a class has once for all can be asked from anywhere, with the name of the class before it.
          if (name.startsWith('_') && !isHome) missing.push(name)
          else {
            names.set(name, `${home.name}.${name}`)
            take(home.name)
          }
          continue
        }
        if (isMine) {
          bring(way)
          continue
        }
        const same = sameAnywhere(from, name, home, outer)
        const theirs = homeOf(there, name)
        const known = same && isLocal(theirs) && isReady(there, theirs, name) && sameAnywhere(to, name, theirs, there)
        if (known && known.text === same.text) continue
        if (!same || (!context && /\bcontext\b/.test(same.text))) {
          missing.push(name)
          continue
        }
        for (const r of references(same.node)) if (!isLocal(homeOf(outer, r.name))) take(r.name)
        values.push(same.node)
        names.set(name, context && context !== 'context' ? same.text.replace(/\bcontext\b/g, context) : same.text)
        if (isDoubted(home, name)) open.add(name)
      }
    }
    const outer = here.slice(0, here.indexOf(node) < 0 ? undefined : here.indexOf(node))
    check(node, { outer, there, names, context })
    const into = classFor(there)
    for (const { way, names } of along) {
      // A function that asks for the context is told it by all who call it.
      const place = way.length > 2 && into ? [to.ast, into] : [to.ast]
      check(way.at(-1), { outer: way.slice(0, -1), there: place, names, context: contextAt({ way: place }) ?? (context && 'context') })
    }
    // `Shelf._title` is known in no other file, though the class before it is.
    const lines = along.map(({ way }) => way.at(-1))
    const classes = new Map(lines.flatMap((line) => (line.type === 'Class' ? [[line.name, new Set([...membersOf(line), ...line.list.flatMap((m) => (m.type === 'Constructor' && m.name) || [])])]] : [])))
    const brought = new Set([...lines.flatMap(madeByLine), ...[...classes.values()].flatMap((all) => [...all])])
    const isClass = ({ type, name }) => type === 'Name' && /^(class|enum|extension)$/.test(libraries.find(from.unit, name)?.sort)
    const isBrought = (name, of) => (isClass(of) ? classes.get(of.name)?.has(name) : brought.has(name))
    const asked = [node, ...values, ...lines].flatMap((piece) => [...askedOf(piece)])
    if (!isNear) missing.push(...asked.flatMap(([name, all]) => (name.startsWith('_') && !all.every((of) => isBrought(name, of)) ? name : [])))

    const code = from.code.slice(node.start, node.end).replace(/\s+/g, '')
    const around = here.includes(node) ? [...outer, node] : here
    const typed = heldBy(from, around, true)
    // Outside of the condition there may be no user to read from.
    const unsure = [...heldBy(from, around)].filter((thing) => !held.has(thing) && (new RegExp(`(^|[^.\\w$])${thing.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(!|\\.|\\[)`).test(code) || (typed.has(thing) && isHanded(from, [...outer, node], thing))))
    const lacks = [
      ...stops, ...missing.map((name) => ({ name, words: LACKS })),
      ...unsure.map((name) => ({ name, words: `Этот блок виден, только когда есть ${name}, а здесь этого никто не проверяет.` })),
    ]
    return { uses, hooks: [], names, values, open, along, lacks }
  }
}

/**
 * The same for a whole block, which cannot go where something of it is not known.
 * @param {object} node the block
 * @returns {Reached}
 */
export function reach(from, node, to, place, own = []) {
  const found = reacher(from, to, place)(node, wayToBlock(from, node), own)
  if (found.lacks.length) throw new EditError(found.lacks[0].words)
  return found
}
