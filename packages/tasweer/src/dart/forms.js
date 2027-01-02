// The same block in the two kinds of places that the code has for it: among others in a list, where a condition is `if (a) b`, and alone, where it is `a ? b : null`.
import { kindOf } from './libraries.js'
import { homeOf, typeAround } from './names.js'
import { givenIn, handedAs } from './narrow.js'
import { heldBy } from './sure.js'
import { bare, madeOnce } from './values.js'

/** Something that takes room and shows nothing: it stands where a widget has to be told that it holds something. */
export const NOTHING = 'SizedBox.shrink()'

/**
 * @typedef {'one of many' | 'maybe' | 'sure'} Form how something stands in its place: in a list, alone where there may be nothing, or alone where there has to be something
 * @typedef {import('./values.js').Place & { isFixed?: boolean }} At `isFixed` is set where everything is made once for the whole app
 */

/** Only a list can hold these. */
const isListed = (node) => ['IfElement', 'ForElement', 'Spread', 'Maybe'].includes(node?.type)
/** Whether only a list can hold it, however it is written: there may be several of them, or a condition gives them a name. */
export const isMany = (node) => ['ForElement', 'Spread'].includes(node.type) || (node.type === 'IfElement' && (Boolean(node.shape) || [node.yes, node.no].some(isListed)))

/**
 * The type of a value, where the code says it: of a name, of what a list has, `cards[index]`, and of what a thing has, `widget.child`.
 * @returns {{ kind: import('./libraries.js').Kind, scope: object } | null} the type, and the file that names it
 */
function typeOfValue(node, at) {
  const { way, scope, libraries } = at
  const e = bare(node)
  if (e?.type === 'Name' && e.name === 'widget' && !typeAround('widget', at)) {
    const kind = kindOf(way.findLast((one) => one.type === 'Class')?.parent?.args?.list[0])
    return kind && { kind, scope }
  }
  if (e?.type === 'Name' || (e?.type === 'Member' && e.value.type === 'This')) {
    const kind = kindOf(typeAround(e.name, at))
    return kind && { kind, scope }
  }
  const of = e?.type === 'Index' || e?.type === 'Member' ? typeOfValue(e.value, at) : null
  if (!of || of.kind.makes) return null
  if (e.type === 'Index') {
    const [kind] = of.kind.args.slice(-1)
    // What a map has not is nothing.
    return kind ? { ...of, kind: of.kind.name === 'Map' ? { ...kind, maybe: true } : kind } : null
  }
  const thing = libraries.find(of.scope, of.kind.name, of.kind.prefix)
  const kind = libraries.fieldOf(thing, e.name)
  return kind && { kind, scope: thing.unit }
}
/** Whether a function that the code only has a name for may give nothing: with `final NullableIndexedWidgetBuilder rowFor` it may. */
function mayGiveNone(node, at) {
  const of = at.libraries ? typeOfValue(node, at) : null
  const meant = of && !of.kind.makes ? at.libraries.find(of.scope, of.kind.name, of.kind.prefix) : null
  const kind = meant?.sort === 'type' ? meant.kind : of?.kind
  return Boolean(kind?.makes && kind.gives)
}
/** Whether nothing is left of a value without what it comes from: of `user?.badge(context)` where there is no user. */
function isLeftOut(node) {
  for (let one = node; one; one = one.type === 'Call' ? one.callee : /^(Member|Index|Sure|Typed)$/.test(one.type) ? one.value : null) if (one.sign === '?.' || (one.type === 'Index' && one.maybe)) return true
  return false
}
/**
 * Whether a value may turn out to be nothing, as far as the code says it.
 * @returns {boolean}
 */
export function isOpen(node, at) {
  if (isLeftOut(node)) return true
  switch (node?.type) {
    case 'Null': return true
    case 'Brackets': case 'Const': return isOpen(node.value, at)
    case 'Choice': return isOpen(node.yes, at) || isOpen(node.no, at)
    case 'Switch': return node.cases.some((one) => isOpen(one.body, at))
    case 'Binary': return node.sign === '??' && isOpen(node.right, at)
    case 'Name': return (typeAround(node.name, at) ?? handedAs(node.name, at))?.maybe ?? isOpen(madeOnce(node.name, at)?.node, at)
    case 'Member': return Boolean(typeOfValue(node, at)?.kind.maybe)
    case 'Index': return typeOfValue(node, at)?.kind.maybe ?? (node.value.type === 'Name' && bare(madeOnce(node.value.name, at)?.node)?.type === 'Table')
    case 'Call': return givenIn(node, at)?.maybe ?? mayGiveNone(node.callee, at)
  }
  return false
}

/** What stands between the brackets around a value. */
const within = (node) => (node.type === 'Brackets' ? within(node.value) : node)
const TURNED = { '==': '!=', '!=': '==', '<': '>=', '>': '<=', '<=': '>', '>=': '<' }
/** What needs no brackets for a sign before it or behind it. */
const TIGHT = new Set(['Name', 'Member', 'Call', 'Index', 'Sure', 'Brackets'])
/** Turns a condition into the opposite one. */
function turn(s, e) {
  if (e.type === 'Unary' && e.sign === '!') return void s.remove(e.start, e.value.start)
  if (e.type === 'Binary' && TURNED[e.sign]) return void s.overwrite(e.left.end, e.right.start, ` ${TURNED[e.sign]} `)
  const isTight = TIGHT.has(e.type)
  s.prependRight(e.start, isTight ? '!' : '!(')
  if (!isTight) s.appendLeft(e.end, ')')
}

/** `a ? b : null` becomes `if (a) b`. */
function listed(s, node, isTurned) {
  const [shown, gone] = isTurned ? [node.no, node.yes] : [node.yes, node.no]
  const test = within(node.test)
  if (isTurned) turn(s, test)
  if (test.start > node.start) s.overwrite(node.start, test.start, 'if (')
  else s.prependRight(node.start, 'if (')
  s.overwrite(test.end, isTurned ? gone.start : shown.start, ') ')
  if (isTurned) s.remove(gone.start, shown.start)
  if (shown.end < node.end) s.remove(shown.end, node.end)
  return shown
}

/** Writes a value as one of a list, where nothing cannot stand. */
function asOneOfMany(s, node, at) {
  if (isListed(node) || !isOpen(node, at)) return
  if (node.type === 'Choice') {
    if (bare(node.no).type === 'Null') return asOneOfMany(s, listed(s, node, false), at)
    if (bare(node.yes).type === 'Null') return asOneOfMany(s, listed(s, node, true), at)
  }
  if (node.type === 'Name' || (node.type === 'Member' && !isLeftOut(node))) {
    const text = at.code.slice(node.start, node.end)
    // Dart follows what a condition says of a name that a function has, but not of one that others may change.
    const isFollowed = node.type === 'Name' && homeOf(at.way, node.name)?.type !== 'Class'
    if (!heldBy(at, at.way).has(text)) s.prependRight(node.start, `if (${text} != null) `)
    if (!isFollowed) s.appendLeft(node.end, '!')
    return
  }
  orNothing(s, node, at)
}

/** Writes what may be nothing so that there always is something. */
function orNothing(s, node, { isFixed }) {
  const nothing = (isFixed ? '' : 'const ') + NOTHING
  if (node.type === 'Choice' && [node.yes, node.no].some((way) => way.type === 'Null')) {
    const [gone] = [node.yes, node.no].filter((way) => way.type === 'Null')
    return void s.overwrite(gone.start, gone.end, nothing)
  }
  const isTight = TIGHT.has(node.type)
  if (!isTight) s.prependRight(node.start, '(')
  s.appendLeft(node.end, `${isTight ? '' : ')'} ?? ${nothing}`)
}

/** Writes one of a list as a value that stands alone. */
function asOne(s, node, isSure, at) {
  const nothing = isSure ? (at.isFixed ? '' : 'const ') + NOTHING : 'null'
  if (node.type === 'Maybe') {
    s.remove(node.start, node.value.start)
    if (isSure) s.appendLeft(node.end, ` ?? ${nothing}`)
    return
  }
  if (node.type !== 'IfElement') return isSure && isOpen(node, at) ? orNothing(s, node, at) : undefined
  const test = within(node.test)
  const isTight = !['Choice', 'Assign', 'Function', 'Throw'].includes(test.type)
  s.overwrite(node.start, test.start, isTight ? '' : '(')
  s.overwrite(test.end, node.yes.start, `${isTight ? '' : ')'} ? `)
  if (node.no) s.overwrite(node.yes.end, node.no.start, ' : ')
  else s.appendLeft(node.end, ` : ${nothing}`)
}

/**
 * Writes a block the way that its place asks for. What `isMany` gets something around it before, or stays in a list.
 * @param {import('magic-string').default} s the file that the block is in, or a copy of it
 * @param {object} node
 * @param {Form} form
 * @param {At} at where the names in it are known
 */
export function inForm(s, node, form, at) {
  if (form === 'one of many') asOneOfMany(s, node, at)
  else asOne(s, node, form === 'sure', at)
}

/** What is there when a value is not nothing: of `a ? b : null` it is `b`. */
export function shownIn(node) {
  const e = bare(node)
  if (e?.type !== 'Choice') return node
  const left = [e.yes, e.no].filter((way) => bare(way).type !== 'Null')
  return left.length === 1 ? shownIn(left[0]) : node
}
