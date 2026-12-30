// What a row holds when the code does something with its list first: `children: […].divide(SizedBox(height: 12)).toList()`.
import { children } from '../nodes.js'
import { argOf, bare, chosenIn, madeIn, placesOf } from './values.js'

/** Of these Dart makes another list: the things in it may be numbers yet, or stand in another order. */
const OTHER = /^(map\w*|expand\w*|where\w*|take\w*|skip\w*|fold|reduce|cast|reversed|sublist|getRange|elementAt|generate|followedBy|asMap|join)$/
/** What is called on a list, the last call first, and what the first of them was called on. */
function chainOf(value) {
  const calls = []
  let from = bare(value)
  while (from?.type === 'Call' && from.callee.type === 'Member' && !OTHER.test(from.callee.name)) {
    calls.push(from)
    from = bare(from.callee.value)
  }
  return { calls, from }
}
const heldBy = (row) => chainOf(argOf(row, 'children')?.value)
/** The list as it is written out there. */
export function listIn(value) {
  const { from } = chainOf(value)
  return from?.type === 'List' ? from : null
}

/** An empty box that only takes room. */
const emptyIn = (e) => {
  const made = madeIn(e)
  return made && !made.way && /^(SizedBox|Gap)$/.test(made.name) && !argOf(made.call, 'child') ? made : null
}
const DIVIDES = /^(divide|separate|intersperse|interleave|between|space|gap)/i
/** Whether a call puts something between all widgets of a list. */
const divides = ({ callee, args }) => DIVIDES.test(callee.name) && args.list.filter((arg) => !arg.name).length === 1 && emptyIn(args.list.find((arg) => !arg.name).value)

/** Rows that say themselves, or by what they hold, how far their widgets are apart. */
const SPACED = /^(Row|Column|ListView)$/
/**
 * What the code puts between all the widgets of a row: `SizedBox(height: 12)`. It is no block of its own then, but the gap of that row.
 * @param {{ call: object, tag: string, known?: (call: object) => object }} row `known` gives a widget in it as it is when nobody tells the component anything
 * @returns {{ call: object, fill: object, name: string, arg?: object } | null} the call that does it, the widget, and what tells that how large it is, by its `name` or by its place
 */
export function fillIn({ call: row, tag, known = (call) => call }) {
  if (!SPACED.test(tag) || argOf(row, 'spacing')) return null
  const call = heldBy(row).calls.find(divides)
  if (!call) return null
  const { call: own, name: kind } = divides(call)
  const fill = known(own)
  const isAcross = tag === 'Row' || chosenIn(argOf(row, 'scrollDirection')?.value) === 'horizontal'
  const name = kind === 'Gap' ? '' : isAcross ? 'width' : 'height'
  return { call, fill, name, arg: name ? argOf(fill, name) : placesOf(fill)[0] }
}
/** Whether what is left without a call is a list as well. */
export const isList = (e) => {
  const from = bare(e)
  return from.type === 'List' || (from.type === 'Call' && /^(toList|generate|add\w*|around|divide\w*)$/.test(from.callee.name))
}

/** What stands in a list, whatever the conditions for it are. */
const thingsIn = (e) => (['List', 'IfElement', 'Spread', 'Brackets', 'Choice', 'ForElement'].includes(e.type) ? [...children(e)].flatMap(thingsIn) : [e])
/** What says how large the empty boxes in a row are, when they are of one size only: the `width: 8` of `SizedBox(width: 8)`. */
export function roomsIn(row) {
  const { calls, from } = heldBy(row)
  return [...calls.flatMap(({ args }) => args.list.map((arg) => arg.value)), ...(from ? thingsIn(from) : [])].flatMap((e) => {
    const sizes = emptyIn(e)?.call.args.list.filter((arg) => arg.name !== 'key') ?? []
    return sizes.length === 1 && sizes[0].name ? sizes : []
  })
}
