// A part of a screen may have a function of its own: what stands in a column is `_header()`, and the row that a person sees there is written further down, `Widget _header() => Row(…)`. Where only one
// place of the code calls that function, the row stands in that place. There it is taken from, and there another block comes beside it.
import { children } from '../nodes.js'
import { callsOf, outerIn } from './context.js'
import { leadsTo } from './ways.js'

/**
 * A function that gives a widget, and the only place that calls it.
 * @typedef {{ fn: object, home: object, way: object[], given: object, call: object }} Step `home` is what the function is in, a class or the file, and `way` leads from the file down to what it gives, `given`
 * @typedef {{ steps: Step[], way: object[], ctx: object }} Seat where a widget stands: `steps` go from the innermost function to the outermost one, `way` leads down to the last call, and `ctx` is what is known of the
 * place there
 */

/** Lines of a function that only say which of its ways it goes. */
const LINES = /^(Block|If|SwitchLine|CaseLines|Labeled|Try)$/
/** Whether a function gives this back itself, and no other one inside of it. @param {object[]} way from the function down to it */
function isGiven(way, node) {
  const i = way.findLastIndex(({ type }) => type === 'Gives' || type === 'Return')
  return i > 0 && !way[0].body.later && way.slice(1, i).every(({ type }) => LINES.test(type)) && leadsTo(way[i].value, node)
}

/** All that a function gives back, be it at the end of a loop or of a condition. @returns {object[]} */
export function givenBy({ body }) {
  const found = []
  const visit = (node) => {
    if (node.type === 'Gives' || node.type === 'Return') return node.value && found.push(node.value)
    if (!/^(Named)?Function$/.test(node.type)) for (const child of children(node)) visit(child)
  }
  visit(body)
  return found
}

/** So many functions may hand on what another one gives. */
const DEEP = 12
/**
 * Finds where the widgets stand that functions give.
 * @param {Map<object, object>} calls what is known of the place of each call
 * @param {import('./context.js').Place} at
 * @returns {(way: object[], given: object) => Seat | null}
 */
function seats(calls, at) {
  const known = new Map()
  /** The way to the only call of a function. */
  const callOf = (way) => {
    const fn = way.at(-1)
    if (!known.has(fn)) {
      const uses = callsOf(way, { ...at, way })
      known.set(fn, uses?.length === 1 ? uses[0].slice(0, -1) : null)
    }
    return known.get(fn)
  }
  return function find(way, given, steps = []) {
    const i = outerIn(way)
    const up = i > 0 && steps.length < DEEP && isGiven(way.slice(i), given) ? callOf(way.slice(0, i + 1)) : null
    const ctx = up && calls.get(up.at(-1))
    if (!ctx) return null
    const all = [...steps, { fn: way[i], home: way[i - 1], way: way.slice(0, way.indexOf(given) + 1), given, call: up.at(-1) }]
    // A function may only hand on what this one gives.
    return ctx.unitNode ? { steps: all, way: up, ctx } : find(up, up.at(-1), all)
  }
}

/** What holds an element on the page. */
const holderOf = ({ stand, holds }) => (stand ?? { holds }).holds
/**
 * Gives every widget of a function the place of the call, where there is only one.
 * @param {object} mod
 * @param {Map<object, object>} calls
 * @param {{ at: import('./context.js').Place, placeOf: (call: object, way: object[], ctx: object) => object, dress: (element: object, at: object, parent: object | null) => void, isGround: (element: object) => boolean }} about
 */
export function settle(mod, calls, { at, placeOf, dress, isGround }) {
  const all = [...mod.elements.values()]
  const seatOf = seats(calls, at)
  const settled = new Map()
  for (const element of all) {
    const seat = element.unitNode ? null : seatOf(element.way, element.top)
    if (!seat) continue
    const { steps, way, ctx } = seat
    settled.set(element, ctx)
    const place = placeOf(way.at(-1), way, ctx)
    element.stand = { ...place, top: place.cover, steps }
    if (ctx.holds) ctx.holds.hasElements = true
    // In a row a widget can be told what share of it it takes.
    if (/^(Row|Column|Flex)$/.test(ctx.parent?.tag)) dress(element, element.stand, ctx.parent)
  }
  for (const [element, { page, isSite, holds }] of settled) {
    if (!page && !isSite) continue
    // A page may begin with things that nobody sees, and without any of them it is not there.
    const line = [element]
    const inside = () => all.find((one) => [one, one.stand].some((at) => at?.slot?.holder === line.at(-1) && at.slot.attr.name === 'child'))
    while (!isGround(line.at(-1)) && inside()) line.push(inside())
    const isWhole = isGround(line.at(-1))
    const above = []
    if (isWhole && page?.base) for (let up = holds; up && above.at(-1) !== page.base; up = holderOf(up)) above.push(up)
    if (page) for (const one of [...above, ...(isWhole ? line : [element])]) for (const part of [one, one.stand ?? {}]) Object.assign(part, { page: true, moves: false })
    if (isSite && isWhole) for (const one of line) one.pages = true
  }
  for (const element of settled.keys()) if (element.pages) for (let up = holderOf(element); up; up = holderOf(up)) up.pages = true
}
