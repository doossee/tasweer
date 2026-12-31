// What stands around a widget in the code and is none itself: a condition, what says how it stands among others, and calls that only hand it on.
import { children } from '../nodes.js'
import { AROUND } from './look.js'
import { read } from './syntax.js'
import { argOf, bare, madeIn } from './values.js'

/** Calls that give a widget back with nothing around it that can be seen, `wrapWithModel(model: …, child: ProductCard())`. Only who knows the files can tell them from others. */
const handing = new WeakSet()

/** What a value may turn out to be: the ways of `a ? b : c` and of `if (a) b else c`, what a call hands on, and what something is called on, `Card().animate()`. */
export function ways(e) {
  switch (e?.type) {
    case 'Choice': case 'IfElement': return [e.yes, e.no].filter(Boolean)
    case 'Brackets': case 'Maybe': case 'Sure': case 'As': case 'Const': return [e.value]
    case 'Binary': return e.sign === '??' ? [e.left, e.right] : []
    case 'Switch': return e.cases.map((c) => c.body)
    case 'Call': {
      if (AROUND.has(madeIn(e)?.name) || handing.has(e)) return e.args.list.filter((a) => a.name === 'child').map((a) => a.value)
      const from = e.callee.type === 'Member' ? e.callee.value : null
      return ['Call', 'Choice', 'Switch'].includes(bare(from)?.type) ? [from] : []
    }
  }
  return []
}
export const leadsTo = (e, node) => e === node || ways(e).some((way) => leadsTo(way, node))

/** Widgets that nobody sees: they know something, or hear what is done to what is in them. */
const UNSEEN = /(Provider|Builder|Listener|Consumer|Selector|Scope|Theme|Region|Detector|Boundary|Subtree|Semantics|Focus|Shortcuts|Actions|Query|Style|Transition|InkWell|Hero|Tooltip)$/
const drawing = new WeakMap()
/** Whether a function makes something that is seen. */
function draws(node, unit, libraries) {
  if (!drawing.has(node)) {
    const visit = (at) => {
      const made = madeIn(at)
      const thing = made?.name && !UNSEEN.test(made.name) ? libraries.find(unit, made.name, made.prefix) : null
      return (thing && libraries.sortOf(thing) === 'widget') || [...children(at)].some(visit)
    }
    drawing.set(node, visit(node))
  }
  return drawing.get(node)
}
const functions = new WeakMap()
/** The function of another file, read anew: of those only their names are kept. */
export function functionOf(thing) {
  if (!functions.has(thing)) functions.set(thing, read(thing.unit.code).file.list.find((line) => line.type === 'NamedFunction' && line.name === thing.name) ?? null)
  return functions.get(thing)
}
/**
 * Looks whether a call only hands a widget on. A function that draws a card around it is a block of its own.
 * @param {{ tree: object, unit: import('./libraries.js').Unit, libraries: import('./libraries.js').Libraries }} at
 */
export function meet(call, { tree, unit, libraries }) {
  const { callee } = call
  if (callee.type !== 'Name' || !/^[_$]*[a-z]/.test(callee.name) || !argOf(call, 'child')) return
  const own = tree.list.flatMap((line) => (line.type === 'Class' ? line.list : line)).find((line) => /^(Method|NamedFunction)$/.test(line.type) && line.name === callee.name)
  const thing = own ? null : libraries.find(unit, callee.name)
  const found = own ?? (thing?.sort === 'function' ? functionOf(thing) : null)
  if (found ? !draws(found, own ? unit : thing.unit, libraries) : /^_*wrap/i.test(callee.name)) handing.add(call)
}

/** Goes up from a widget for as long as what is around it only hands it on. With `isAll` it goes on over what says how it stands among others. */
function upFrom(way, isAll) {
  let found = way.length - 1
  for (let i = found - 1; i >= 0; i--) {
    const at = way[i]
    if (['Args', 'Arg', 'Member', 'Brackets'].includes(at.type)) continue
    if (at.type !== 'Call' || !(at.callee === way[i + 1] || way[i + 2]?.name === 'child')) break
    if (!(at.callee === way[i + 1] || handing.has(at) || (isAll && AROUND.has(madeIn(at)?.name)))) break
    found = i
  }
  return way[found]
}
/** A widget with the calls that it goes through: `Card().animate()`. */
export const coverOf = (way) => upFrom(way, false)
/** The same with what says how it stands among others: `Expanded(child: Card().animate())`. */
export const topOf = (way) => upFrom(way, true)
