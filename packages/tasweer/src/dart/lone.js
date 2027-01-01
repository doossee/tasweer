// Lists of the code where each thing has a place of its own: the code asks for it by its number, or something else has as many. What comes to one of them, or goes, leaves the others where they are.
import { children } from '../nodes.js'
import { OF_FLUTTER } from './libraries.js'
import { listIn } from './lists.js'
import { wayTo } from './names.js'
import { plain, siteOf } from './room.js'
import { isPiece, textAround } from './spans.js'
import { standing } from './standing.js'
import { argOf, bare, madeIn, placesOf } from './values.js'

/**
 * A value as the code writes it out: right there, or behind a name of the same file, `children: _pages`.
 * @param {object[]} way from the file down to what is told that value
 */
export function writtenOut(mod, value, way) {
  if (!value) return null
  const said = listIn(value) ?? plain({ node: value, site: siteOf(way, { unit: mod.unit }) })
  return said && typeof said === 'object' && wayTo(mod.ast, said).at(-1) === said ? said : null
}
/** The same for a list. */
export function listAt(mod, value, way) {
  const said = writtenOut(mod, value, way)
  return said?.type === 'List' ? said : null
}
/** The list that a widget is told by a name. */
export const listOf = (mod, { node, way }, name) => listAt(mod, argOf(node, name)?.value, way)

/** What is pressed as one thing, whatever it is made of, and what a person chooses from. A widget of the project may be called an item and still be a box. */
const PRESSED = /(Button|Chip|Tile|Tab|Avatar)$/
const CHOSEN = /(Item|Destination|Action|Option)$/
/** What is used by itself wherever it stands. */
const USED = /(Field|Switch|Checkbox|Radio|Slider|Picker)$/
const classOf = ({ tag }) => tag.split('.')[0]
const isPressed = (element) => PRESSED.test(classOf(element)) || (CHOSEN.test(classOf(element)) && OF_FLUTTER.test(element.thing.unit.path))
const WORDS = ['child', 'label', 'title', 'text']
/** The name that a widget is told another one by, whatever stands between them in the code. */
const nameIn = ({ way, holds }) => way[way.indexOf(holds.node) + 2]?.name ?? ''
/** Whether it is what the one around it shows: the words, or an icon in place of them. */
function isCoreOf(element, { node, told }) {
  const name = nameIn(element)
  const isNeeded = told.find((t) => t.name === name)?.required
  if (!isNeeded && (isPressed(element) || USED.test(classOf(element)))) return false
  return WORDS.includes(name) || (name === 'icon' && Boolean(isNeeded || (told.some((t) => WORDS.includes(t.name)) && !WORDS.some((one) => argOf(node, one)))))
}
/**
 * The words of a button or of a row in a list are widgets of their own, and yet the whole of it is meant when a person takes them. So it is with a piece of a text.
 * @returns {{ grip: string, core?: true } | null} the widget that is pulled when this one is, by its id. With `core` it is nothing without this one, and both are copied and removed together too
 */
export function gripOf(one) {
  const element = standing(one)
  if (isPiece(element)) {
    const whole = textAround(element)
    return whole && { grip: gripOf(whole)?.grip ?? whole.id }
  }
  if (element.holds && !element.listNode && isPressed(element.holds) && isCoreOf(element, element.holds)) return { grip: element.holds.id, core: true }
  if (!element.words && !/Text$/.test(classOf(element))) return null
  for (let at = element; at.holds; at = standing(at.holds)) if (isPressed(at.holds)) return nameIn(at) === 'children' ? null : { grip: at.holds.id }
  return null
}

/** What shows one of the things that it holds, and the code tells it which. */
export const isPicking = ({ tag }) => /^(TabBarView|IndexedStack)$/.test(tag)

/** What a list belongs to: the call that is told it, or what has a name for it. */
const homeOf = (way, listNode) => way.slice(0, way.indexOf(listNode)).findLast(({ type }) => /^(Call|Made|Getter|Method|NamedFunction|Function)$/.test(type))
/**
 * What the code takes one thing out of by its number: `_pages[_index]`, or `IndexedStack(index: _index, children: […])`.
 * @returns {{ list: object, at: object } | null}
 */
export function pickedIn(node) {
  if (node.type === 'Index') return { list: node.value, at: node.at }
  if (node.type !== 'Call') return null
  if (node.callee.type === 'Member' && node.callee.name === 'elementAt' && placesOf(node).length === 1) return { list: node.callee.value, at: placesOf(node)[0].value }
  const [list, at] = madeIn(node)?.name === 'IndexedStack' ? ['children', 'index'].map((name) => argOf(node, name)?.value) : []
  return list && at ? { list, at } : null
}
const asked = new WeakMap()
/** The names of all that a file takes things out of by their number. */
function askedIn(file) {
  if (!asked.has(file)) {
    const names = new Set()
    const visit = (node) => {
      const e = bare(pickedIn(node)?.list)
      if (e) names.add(e.type === 'Call' ? e.callee.name : e.name)
      for (const child of children(node)) visit(child)
    }
    visit(file)
    asked.set(file, names)
  }
  return asked.get(file)
}

/** Of these, by the end of their name, the places that have more room to the sides. @type {[RegExp, RegExp][]} */
const SIDEWAYS = [[/(Tile|NavigationBar)$/, /^(leading|trailing|secondary)$/], [/^(InputDecoration|ButtonSegment)$/, /^(icon|label)$/], [/./, /^((prefix|suffix)(Icon)?|(leading|trailing)Icon)$/]]
/** Whether there is more room beside a block than under it: at the ends of a tile or of a bar over a page, and in a field to write in. */
export const isSideways = ({ listNode, slot }) => Boolean(slot) && !listNode && SIDEWAYS.some(([holder, name]) => holder.test(slot.holder?.tag) && name.test(slot.attr.name))
/** Whether a block has a place that is for it alone, as what is told as a `child` does: a page under its tab, or a cell of a table. */
export function isLone(mod, { listNode, way }) {
  if (!listNode) return true
  const home = homeOf(way, listNode)
  if (home?.type === 'Call' && madeIn(home)) return madeIn(home).name === 'TableRow' || isPicking({ tag: madeIn(home).name ?? '' })
  if (!home?.name) return false
  return askedIn(mod.ast).has(home.name) || [...mod.elements.values()].some((one) => isPicking(one) && listOf(mod, one, 'children') === listNode)
}
