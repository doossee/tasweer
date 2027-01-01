// Where a piece of Dart code says how round something is: `RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))`, whatever is around the number. Read for the whole app at once, and written again with another number.
import { aroundOf, nodeAt } from './paths.js'
import { argOf, bare, chosenIn, madeIn, numberOf, placesOf, sizeOf } from './values.js'

/** Forms that are told their corners, and how round those are when they are not. */
const CUT = { RoundedRectangleBorder: '0', RoundedSuperellipseBorder: '0', ContinuousRectangleBorder: '0', BeveledRectangleBorder: '0', OutlineInputBorder: '4' }
/** As round as can be, in the words of a look. */
export const WHOLE = 'full'
/** Forms that are that. */
const ROUND = new Set(['StadiumBorder', 'CircleBorder'])
const RADIUS = /^(BorderRadius(Directional|Geometry)?|Radius)$/
/** What a button is told that is the same in each of its states: `WidgetStatePropertyAll(StadiumBorder())`. */
const STATES = /^(Widget|Material)StateProperty(All)?$/

/** Whether a call makes a form, or the corners of one. */
export const isForm = (node) => {
  const name = madeIn(node)?.name ?? ''
  return Object.hasOwn(CUT, name) || ROUND.has(name) || RADIUS.test(name)
}

/**
 * The places in a value where it says how round something is, one for each corner that it tells apart.
 * @typedef {{ node: object, kind: 'size' | 'none' | 'whole' | 'unsaid' | 'other', said: string | null }} End what stands at such a place: a size, a word for no corners at all, a form that is round as a whole, a form that is not told of its corners, or
 *   something `other`, a name for one. `said` is how round that is, where nothing has to be followed for it
 * @returns {End[]}
 */
export function endsIn(node) {
  const e = bare(node)
  const made = madeIn(e)
  const inner = (args) => args.flatMap((arg) => endsIn(arg.value))
  if (made) {
    const { name, way } = made
    const [first] = placesOf(e)
    if (ROUND.has(name)) return [{ node: e, kind: 'whole', said: WHOLE }]
    if (Object.hasOwn(CUT, name ?? '') && !way) {
      const arg = argOf(e, 'borderRadius')
      return arg ? endsIn(arg.value) : [{ node: e, kind: 'unsaid', said: CUT[name] }]
    }
    if (STATES.test(name ?? '') && ['', 'all'].includes(way) && first) return endsIn(first.value)
    if (name === null || RADIUS.test(name)) {
      if (way === 'circular' && first) return [{ node: bare(first.value), kind: 'size', said: null }]
      if (way === 'all' && first) return endsIn(first.value)
      if (/^(only|vertical|horizontal)$/.test(way) && e.args.list.length) return inner(e.args.list)
    }
  }
  // Another line around the same form.
  if (e?.type === 'Call' && e.callee.type === 'Member' && e.callee.name === 'copyWith') {
    const arg = argOf(e, 'borderRadius')
    return endsIn(arg ? arg.value : e.callee.value)
  }
  if (chosenIn(e) === 'zero') return [{ node: e, kind: 'none', said: '0' }]
  return [{ node: e, kind: 'other', said: null }]
}

/** How round a size is, `12`, `12.r` or `AppRadius.card`, or null for what is none. @param {Parameters<typeof sizeOf>[1]} at */
export function roundOf(node, at) {
  const said = sizeOf(node, at)
  if (said && /^[\d.]+(\.[a-zA-Z]\w*)?$/.test(said)) return Number.parseFloat(said) >= 999 ? WHOLE : said
  const n = numberOf(node, at)
  return n === null || !(n >= 0) ? null : n >= 999 ? WHOLE : String(n)
}
/** How round something is at the end of a way, as it is now, in the words of a look. @param {string[]} way */
export function roundAt(mod, way, libraries) {
  const node = nodeAt(mod.ast, way)
  const sizes = node ? endsIn(node).map((end) => end.said ?? roundOf(end.node, { code: mod.code, scope: mod.unit, libraries, way: aroundOf(mod.ast, end.node).slice(0, -1) })) : []
  return sizes.length && sizes.every((size) => size && size === sizes[0]) ? `rounded-${sizes[0]}` : ''
}
