// One place of a widget of the project gets a copy of its class. What is changed in the copy is seen there, and all the other places stay as they are.
import MagicString from 'magic-string'
import { EditError } from '../errors.js'
import { unmarked } from '../ids.js'
import { children } from '../nodes.js'
import { cutLines, doesShow, functionsIn, isWordOf, writeBehind } from './along.js'
import { givenBy } from './built.js'
import { addImports } from './imports.js'
import { MARKED } from './lex.js'
import { librariesNow } from './module.js'
import { askedOf, comesTo, freeNames, madeByLine, membersOf, renames, usedIn } from './names.js'
import { narrowAt, widen } from './narrow.js'
import { startOf } from './rows.js'
import { pieceOf } from './steps.js'
import { argOf, bare, madeIn } from './values.js'

/** A name without what keeps it in its file, `_Card`. */
export const openName = (name) => name.replace(/^_+/, '')
const upper = (name) => name[0].toUpperCase() + name.slice(1)
const lower = (name) => name[0].toLowerCase() + name.slice(1)
const isStatic = ({ words }) => Boolean(words?.has('static'))
const holds = (line, { start, end }) => start >= line.start && end <= line.end

/**
 * What a copy of a widget is made of.
 * @param {string} name that of its class
 * @returns {{ own: object[], all: object[], gone: object[], kept: Set<string> }} `own` are its class and those of its states, and `all` has the functions beside them too that give a part of what it shows, all in their order.
 *   `gone` is what the class has for others, `static Route route()`: that is there once. `kept` are names of such things that the copy asks the first one for, or there would be two of what changes
 */
export function partsOf(mod, name) {
  const component = mod.components.get(name)
  if (!component) throw new EditError('Этого компонента в коде уже нет.')
  const { fn: home, states } = component
  const maker = home.list.find((m) => m.name === 'createState')
  // What it shows may come from a class that it is made of, or from a state in another file.
  const isWhole = [...mod.elements.values()].some(({ owner }) => owner === name) && (!maker || states.some((state) => state.name === madeIn(comesTo(maker.body))?.name))
  if (!isWhole) throw new EditError(`${openName(name)} собирается в коде из частей, и отдельной копии у него не сделать. Поручите это Claude.`)
  const own = [home, ...states]
  const statics = home.list.filter(isStatic)
  const shows = functionsIn(mod.ast).filter((way) => way.length === 2 && doesShow(mod, way[1])).map(([, fn]) => fn)
  const asked = new Set()
  const ask = (node, isInside) => {
    const names = new Set(freeNames(node))
    const told = new Set(asksOf(node, name))
    for (const one of [...statics, ...shows]) {
      const isAsked = (word) => told.has(word) || ((isInside || !statics.includes(one)) && names.has(word))
      if (asked.has(one) || !madeByLine(one).some(isAsked)) continue
      asked.add(one)
      ask(one, statics.includes(one))
    }
  }
  for (const one of [...home.list.filter((m) => !isStatic(m)), ...(home.params ? [home.params] : [])]) ask(one, true)
  for (const state of states) ask(state, false)
  const isShared = (one) => one.type === 'Field' && !one.words.has('const')
  const byPlace = (a, b) => a.start - b.start
  return {
    own: own.toSorted(byPlace),
    all: [...own, ...shows.filter((fn) => asked.has(fn))].toSorted(byPlace),
    gone: statics.filter((one) => !asked.has(one) || isShared(one)),
    kept: new Set(statics.filter((one) => asked.has(one) && isShared(one)).flatMap(madeByLine)),
  }
}
/** What is asked of a class by its name: `height` in `Card.height`. */
function* asksOf(node, name) {
  if (node.type === 'Member' && node.value.type === 'Name' && node.value.name === name) yield node.name
  for (const child of children(node)) yield* asksOf(child, name)
}

/** The blocks that a copy has, by the ids of those that they are made of, in the order that they stand in the copy. */
export function blocksOf(mod, name) {
  const { all, gone } = partsOf(mod, name)
  return [...mod.elements.values()].filter(({ node }) => all.some((line) => holds(line, node)) && !gone.some((line) => holds(line, node))).map(({ id }) => id)
}

/** Whether a name in a string has no brackets around it, `$name`. */
const isShort = ({ type, start, end, value }) => type === 'Slot' && end - start === value.end - value.start + 1

/**
 * Writes the copy behind the widget that it is made of.
 * @param {{ name: string, as: string }} edit
 */
export function addTwin(s, mod, { name, as }) {
  const { own, all, gone, kept } = partsOf(mod, name)
  const [was, is] = [openName(name), openName(as)]
  const place = is.endsWith(was) ? is.slice(0, -was.length) : is
  const names = new Map([[name, as]])
  for (const line of all) {
    if (line.name === name) continue
    const own = openName(line.name)
    // `_CardState` is `_HomeCardState`, and `_price` `_homePrice`.
    const next = own.includes(was) ? own.replace(was, is) : line.type === 'Class' ? place + own : lower(place) + upper(own)
    names.set(line.name, freeName((line.name.startsWith('_') ? '_' : '') + next, (one) => [...names.values()].includes(one) || isWordOf(mod.code, one)))
  }
  const words = [...names].map(([from, to]) => [new RegExp(`(?<![\\w$])${from.replace(/\$/g, '\\$&')}(?![\\w$])`, 'g'), to])
  const textOf = (line) => {
    const copy = new MagicString(mod.code)
    const start = startOf(mod, line)
    /** Where the name of the class goes on to mean the first one. */
    const still = new Set()
    const visit = (node) => {
      if (node.type === 'Member' && node.value.type === 'Name' && node.value.name === name && kept.has(node.name)) still.add(node.value.start)
      for (const child of children(node)) visit(child)
    }
    if (kept.size) visit(line)
    for (const { start, end, text } of renames(line, names)) if (!still.has(start)) copy.overwrite(start, end, text)
    copy.overwrite(line.at.start, line.at.end, names.get(line.name))
    for (const { s: from, e: to } of mod.notes) {
      const note = mod.code.slice(from, to)
      const next = from >= start && to <= line.end && !note.match(MARKED) ? words.reduce((text, [word, other]) => text.replace(word, other), note) : note
      if (next !== note) copy.overwrite(from, to, next)
    }
    if (line.name === name) {
      for (const { type, start, params } of line.list) {
        const at = type === 'Constructor' && params ? mod.code.slice(start, params.start).search(new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$&')}(?=(\\s*\\.\\s*\\w+)?\\s*$)`)) : -1
        if (at >= 0) copy.overwrite(start + at, start + at + name.length, as)
      }
      for (const one of kept) for (const way of usedIn(one, [line])) copy.overwrite(way.at(-1).start, way.at(-1).end, isShort(way.at(-2)) ? `{${name}.${one}}` : `${name}.${one}`)
      cutLines(copy, mod, gone)
    }
    return unmarked(pieceOf(copy, mod, start, line.end))
  }
  writeBehind(s, mod, own.at(-1), all.map(textOf).join('\n\n'))
}
/** The same name, or one with a number that nothing has yet. */
export function freeName(name, isTaken) {
  for (let n = 1; ; n++) if (!isTaken(n > 1 ? name + n : name)) return n > 1 ? name + n : name
}

/** The type in the code that is there for this one thing alone: `CardBar _top() => CardBar(…)`, and `final CardBar bar = CardBar(…);`. */
function sayingOf(way, name) {
  let i = way.length - 1
  while (['Brackets', 'Const', 'Sure'].includes(way[i - 1]?.type)) i--
  const up = way[i - 1]
  const fn = up?.type === 'Gives' ? way[i - 2] : up?.type === 'Return' ? way.slice(0, i).findLast(({ type }) => /^(Function|NamedFunction|Method|Getter)$/.test(type)) : null
  const type = fn ? givenBy(fn).length === 1 && fn.returns : up?.type === 'Made' && way[i - 2].list.length === 1 && way[i - 2].of
  return type && type.name === name ? type : null
}

/**
 * A place shows another widget from now on, and tells it the same.
 * @param {object} element
 * @param {{ name: string, component: string, importPath: string | null }} edit `name` is the one that it has shown
 */
export function swapTo(s, mod, element, { name, component, importPath }) {
  const { node, nameAt, way } = element
  const local = addImports(s, mod, [{ component, importPath }]).get(component)
  const narrow = narrowAt(way, { code: mod.code, scope: mod.unit, libraries: librariesNow().libraries, way: way.slice(0, -1) })
  if (narrow?.name === name) {
    const type = sayingOf(way, name)
    if (type) s.overwrite(type.start, type.start + (type.prefix ? type.prefix.length + 1 : 0) + name.length, local)
    else widen(s, narrow)
  }
  s.overwrite(node.callee.start, nameAt.end, local)
}

/** What a class is only a word for, and looks for none around itself: `GlobalKey<CardState>`, `push<Page>(…)`. */
const WORD = /(Key|Route|Page)$|^(push|pop|maybePop|show|replace|List|Set|Map|Iterable|Future)/
const isKey = (name) => /Key$/.test(name)

/**
 * How other code goes by the class of a widget and by those of its states. It may look for one around itself, `findAncestorStateOfType<CardState>()`, ask what something is, `child is Card`, or be handed the widget itself: it would not know a copy.
 * @param {Iterable<object>} mods all files of the project
 * @param {string} name that of the class, in the file `home`
 * @returns {{ isKnown: boolean, keys: Set<string> }} `keys` are those of the states that a key can be for: `GlobalKey<CardState>`
 */
export function knownBy(mods, home, name) {
  const { libraries } = librariesNow()
  const { own, all } = partsOf(home, name)
  const names = new Set(own.map((line) => line.name))
  const isIt = (mod, { name, prefix }) => names.has(name) && libraries.find(mod.unit, name, prefix)?.unit.path === home.unit.path
  /** The call that is told a type: `of` in `of<Card>()`. */
  const callOf = (way, type) => way.findLast((node) => node.type === 'Call' && node.types && holds(node.types, type))
  const typesIn = function* (mod, node, way = []) {
    if (node.type === 'Type' && isIt(mod, node)) yield { node, way }
    for (const child of children(node)) yield* typesIn(mod, child, [...way, node])
  }
  const isLooking = (way, type) => {
    const call = callOf(way, type)
    return Boolean(call) && !WORD.test(call.callee.name)
  }
  /** What the class has to get at it from below, `static CardState of(BuildContext context)`, and what leads there. */
  const ways = new Set()
  const statics = own.find((line) => line.name === name).list.filter((m) => isStatic(m) && m.type !== 'Field')
  for (let n = -1; n !== ways.size; ) {
    n = ways.size
    for (const one of statics) if ([...typesIn(home, one)].some(({ node, way }) => isLooking(way, node)) || freeNames(one).some((word) => ways.has(word))) ways.add(one.name)
  }
  /** Whether those who use the widget are handed it or its state, `Widget Function(CardState card) builder`, and so may have a word for it. */
  const isHanded = own.find((line) => line.name === name).list.some((m) => !isStatic(m) && [m.type === 'Field' ? m.of : m.type === 'Constructor' ? m.params : null].some((of) => of && !typesIn(home, of).next().done))
  const asked = new Set(all.flatMap((line) => freeNames(line)))
  /** Whether the copy asks for something by a name that a line makes. What an extension has is called on something. */
  const isAsked = (line) => (line.kind === 'extension' ? membersOf(line).some((one) => asked.has(one) || all.some((line) => askedOf(line).has(one))) : madeByLine(line).some((one) => asked.has(one)))
  /** What keeps the widget for somebody, and never asks for it: `class CardModel extends FlutterFlowModel<CardWidget>`. */
  const isWord = (line, type) => line.type === 'Class' && Boolean(line.parent) && holds(line.parent, type) && !freeNames(line).includes('widget')
  const keys = new Set()
  const isTelling = (mod, { node, way }) => {
    const call = callOf(way, node)
    if (call && isKey(call.callee.name)) return void keys.add(node.name)
    const kind = way.findLast(({ type }) => type === 'Type')
    if (kind && isKey(kind.name)) keys.add(node.name)
    if (call) return !WORD.test(call.callee.name)
    return isHanded || ['Is', 'As'].includes(way.at(-1).type) || (isAsked(way[1]) && !isWord(way[1], node))
  }
  /** Whether something goes one of these ways, or compares with the class itself: `child.runtimeType == Card`. */
  const isAbout = (mod, node, up) => {
    if (node.type === 'Member' && ways.has(node.name)) {
      const { type, name, value } = node.value
      if (isIt(mod, { name, prefix: type === 'Member' && value.type === 'Name' ? value.name : null })) return true
    }
    if (node.type === 'Name' && !/^(Call|Member|Class|Import|Export)$/.test(up.type) && isIt(mod, node)) return true
    return [...children(node)].some((child) => !all.includes(child) && isAbout(mod, child, node))
  }
  let isKnown = false
  for (const mod of mods) {
    if (!mod.dart || ![...names].some((one) => mod.code.includes(one))) continue
    for (const found of typesIn(mod, mod.ast)) if (!(mod === home && all.some((line) => holds(line, found.node))) && isTelling(mod, found)) isKnown = true
    if (isAbout(mod, mod.ast, null)) isKnown = true
  }
  return { isKnown, keys }
}
/** Whether a place has a key that stands for it somewhere else in the code, `key: _cardKey`, and not only a word of its own, `key: ValueKey(id)`. */
export function isHeld({ node }, keys) {
  const key = argOf(node, 'key')
  return keys.size > 0 && Boolean(key) && bare(key.value).type !== 'Call'
}
