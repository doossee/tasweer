// What the look of a component is when a copy of it says nothing: `radius` in its code is then the 12 of `this.radius = 12`, and `color ?? Colors.red` is red.
// Its look is read that way, and a change of it goes to that place, so each copy can still be told another one.
import { children } from '../nodes.js'
import { askedAs, madeBy, usedIn } from './names.js'
import { argOf, bare, madeOnce, UNITS } from './values.js'

/**
 * Something that a widget or a function is told. `by` is the name that a copy tells it by, `value` what it is when nobody does, and `param` what has that value. One that is `isOpen` may be missing then,
 * and of the rest nobody knows what it is. `home` is the class or the function.
 * @typedef {{ by: string, value: object | null, isOpen: boolean, param?: object, home: object }} Told
 * What is known of a node that stands there for another one, or for itself with something else in it.
 * @typedef {object} Mark
 * @property {object} of the node of the code that says it
 * @property {object} place what the code has in this place: a name that leads there
 * @property {Told} [told] what is told in this way
 * @property {object} [asker] where the code asks for that by the name of the setting itself
 * @property {object} [beside] the `a ?? b` that it is the end of
 */

/** @type {WeakMap<object, Mark>} */
const marks = new WeakMap()
/** @param {object} node @param {Partial<Mark> & { of: object }} mark */
const stand = (node, mark) => {
  const copy = { ...node }
  marks.set(copy, { place: mark.of, ...mark })
  return copy
}
/** What the code there cannot say: each copy tells it, or the app finds it out while it runs. */
const asked = (node) => stand({ type: 'Told', start: node.start, end: node.end }, { of: node })

/** Whether something in it is told from outside. */
export const isTold = (node) => marks.has(node)
/** The node of the code that says something, wherever that is. */
export const real = (node) => marks.get(node)?.of ?? node
/** What stands in the code at this place. */
export const placed = (node) => marks.get(node)?.place ?? node
/** @returns {Partial<Mark>} */
export const markOf = (node) => marks.get(node) ?? {}
/** Whether it is only made of what is told: each part of it has a place of its own. */
export const isMixed = (node) => marks.has(node) && [...children(node)].some(isTold)
/** What a call is told there and is not seen, since it may be missing: `color: color`. */
export const openIn = (call, name) => (name && marks.has(call) && !argOf(call, name) ? argOf(real(call), name) : null)

const PICKED = new Set(['Choice', 'Switch', 'Binary', 'Function', 'Assign', 'Cascade', 'Await', 'Throw', 'Told'])
/** What the code picks itself while it runs. */
export const isPicked = (node) => PICKED.has(bare(node)?.type)

// --- What a class or a function is told -------------------------------------------------------------------------------------------

const asksFor = (node, name) => (node.type === 'Name' && node.name === name) || [...children(node)].some((child) => asksFor(child, name))
const goesOn = ({ value }) => value?.type === 'Call' && (value.callee.type === 'This' || value.callee.value?.type === 'This')
const byParam = (param, home) => ({ by: askedAs(param), value: param.value, isOpen: param.optional && !param.value, param, home })
/** What a constructor does with the fields. */
function filledBy({ params, starts }, home) {
  const own = new Map((params?.list ?? []).map((param) => [param.name, param]))
  const found = new Map([...own.values()].filter((param) => param.from === 'this' || param.field).map((param) => [param.name, byParam(param, home)]))
  for (const { value } of starts ?? []) {
    if (value?.type !== 'Assign') continue
    const right = bare(value.right)
    // `this.color = color ?? Colors.red`, or only `color`.
    const isUsual = right.type === 'Binary' && right.sign === '??'
    const from = own.get((isUsual ? bare(right.left) : right).name)
    const isFixed = !from && ![...own.keys()].some((name) => asksFor(right, name))
    found.set(value.left.name, from && !isUsual ? byParam(from, home) : { by: from?.name ?? '', value: from ? right.right : isFixed ? value.right : null, isOpen: false, home })
  }
  return found
}
const NONE = new Map()
const tells = new WeakMap()
/** @returns {Map<string, Told>} what a class or a function is told, by the names that its code has for it */
function toldTo(home) {
  if (!['Class', 'Method', 'NamedFunction'].includes(home.type)) return NONE
  if (tells.has(home)) return tells.get(home)
  const found = new Map()
  if (home.type !== 'Class') {
    for (const param of home.params?.list ?? []) if (param.of?.name !== 'BuildContext' && param.name !== 'context') found.set(param.name, byParam(param, home))
  } else {
    const all = home.list.filter((m) => m.type === 'Constructor' && !m.words.has('factory') && !m.to && !(m.starts ?? []).some(goesOn))
    const makers = [...(home.params ? [{ params: home.params, starts: all.find((m) => m.primary)?.starts }] : []), ...all.filter((m) => !m.primary)].map((maker) => filledBy(maker, home))
    for (const name of new Set(makers.flatMap((one) => [...one.keys()]))) {
      const ways = makers.map((one) => one.get(name))
      // Each constructor may have another value for it, and nobody here knows which of them has made the copy that is seen.
      found.set(name, ways.length === 1 || ways.every((one) => one?.isOpen) ? ways[0] : { by: ways.find(Boolean).by, value: null, isOpen: false, home })
    }
  }
  tells.set(home, found)
  return found
}

const moving = new WeakMap()
/** The names that the code of a class or a function gives another value while the app runs. */
function changedBy(home) {
  if (!moving.has(home)) {
    const names = new Set()
    const visit = (node) => {
      const to = node.type === 'Assign' ? node.left : node.type === 'Postfix' || (node.type === 'Unary' && /^(\+\+|--)$/.test(node.sign)) ? node.value : null
      if (to?.type === 'Name' || (to?.type === 'Member' && to.value.type === 'This')) names.add(to.name)
      for (const child of children(node)) visit(child)
    }
    // What a constructor puts into a field is there from the beginning.
    for (const child of children(home)) if (child.type !== 'Constructor') visit(child)
    moving.set(home, names)
  }
  return moving.get(home)
}
/** Whether the code of a class works it out each time that it is asked for. */
const isWorkedOut = (home, name) => home.type === 'Class' && home.list.some((m) => m.type === 'Getter' && m.name === name)

/** Whether the code goes on without it: it has a value then, or is missing. @param {Told} told */
export const hasUsual = ({ value, isOpen }) => isOpen || value !== null
/** The type of something that is told, where the code says it for that alone. @param {Told} told */
export function typeOf({ param, home }) {
  if (!param?.value) return null
  const field = home.type === 'Class' && param.from === 'this' ? home.list.find((m) => m.type === 'Field' && m.list.some(({ name }) => name === param.name)) : null
  const type = field && !param.of ? field.of : home.type !== 'Class' || param.field ? param.of : null
  return type?.type === 'Type' && (type.maybe || !field || field.list.length === 1) ? type : null
}
/** Where the code asks for something that is told. @param {Told} told @param {object} file @returns {object[][]} the ways to these places */
export function askersOf({ param, home }, file) {
  const { name } = param
  const found = []
  const visit = (way, isState) => {
    const node = way.at(-1)
    // What fills it does not ask for it.
    if (node.type === 'Constructor' || node.type === 'Params') return
    if (node.type === 'Name' ? node.name === name && !isState : node.type === 'Member' && node.name === name && (node.value.type === 'This' ? !isState : bare(node.value).name === 'widget')) found.push(way)
    for (const child of children(node)) visit([...way, child], isState)
  }
  visit([home], false)
  if (home.type === 'Class') for (const line of file.list) if (line.type === 'Class' && line.parent?.args?.list[0]?.name === home.name) visit([line], true)
  return found
}
/** In how many places the code counts on what stands at the end of a way. With `final height = widget.height;` it does so wherever it says `height`, and where it names the type of that as well. */
export function reliedOn(way) {
  const [home, making, made] = way.slice(-4)
  if (made?.type !== 'Made') return 1
  if (making.type !== 'Making' || (making.of && !making.of.maybe)) return Infinity
  return [...usedIn(made.name, way.slice(0, way.indexOf(home) + 1))].reduce((n, use) => n + reliedOn(use), 0)
}

// --- A widget without what it is told ---------------------------------------------------------------------------------------------

/** Layers of a style: what comes before them is seen through. */
const LAYERS = /^(copyWith|merge|apply)$/
/** So many names may lead from one to another. */
const DEEP = 8

/**
 * A widget in the code of a component, as it is when nobody tells the component anything.
 * @param {object} call
 * @param {object[]} way from the file down to it
 * @param {{ widget: object | null, holds: RegExp, isWidget(call: object): boolean, isMade(call: object): boolean, isShare(node: object, way: object[]): boolean, but?: string | null }} about `widget` is the class whose state it stands in, or that itself, `holds` are the names of what a widget is told to have in it,
 *   `isMade` tells what is made of its parts from what is worked out of them, `isShare` is a size that is one of the screen, `size.width * 0.5`, and `but` is something that is read in the other way: nobody knows it then where it has a usual value, and where it has none it stands there like any other name
 * @returns {{ call: object, names: Map<string, Told> }} `names` are those that a copy tells it by
 */
export function untold(call, way, { widget, holds, isWidget, isMade, isShare, but = null }) {
  const names = new Map()
  /** @returns {object | null} what stands for a name: null for something that may be missing */
  const known = (node, told) => {
    const isOwn = told.home === widget && told.by
    if (isOwn) names.set(told.by, told)
    if (isOwn && told.by === but) return hasUsual(told) ? asked(node) : node
    if (told.isOpen) return null
    return told.value ? stand(told.value, { of: told.value, place: node, told, asker: node }) : asked(node)
  }
  /** The same value by another name. */
  const under = (value, place, more) => value && stand(value, { ...markOf(value), of: real(value), place, ...more })
  const behind = (node, at, deep) => {
    const home = at.findLast((one) => one.type !== 'File' && madeBy(one).has(node.name))
    if (!home) return node
    const told = toldTo(home).get(node.name)
    if (told) return known(node, told)
    // What the app changes while it runs is no value to change here.
    if (changedBy(home).has(node.name)) return asked(node)
    const made = deep < DEEP ? madeOnce(node.name, { way: at }) : null
    if (!made) return isWorkedOut(home, node.name) ? asked(node) : node
    const value = visit(made.node, made.way, deep + 1)
    return value !== made.node ? under(value, node) : isPicked(value) && !isShare(value, made.way) ? asked(node) : node
  }
  /** Something that comes out of others. Nobody can tell from it what they have to be. */
  const mixed = (node, at, deep) => ([...children(node)].some((child) => child.type !== 'Function' && visit(child, at, deep) !== child) ? asked(node) : node)
  /** @returns {object | null} the node itself where nothing in it is told */
  const visit = (node, at, deep) => {
    switch (node.type) {
      case 'Name': return behind(node, at, deep)
      case 'Member': {
        const of = bare(node.value)
        if (of.type === 'This') return behind(node, at.slice(0, at.findLastIndex((one) => one.type === 'Class') + 1), deep)
        const told = widget && of.type === 'Name' && of.name === 'widget' && at.findLast((one) => madeBy(one).has('widget'))?.type === 'Class' ? toldTo(widget).get(node.name) : null
        if (told) return known(node, told)
        const value = visit(node.value, at, deep)
        if (value === node.value) return node
        if (value === null) return node.sign === '?.' ? null : asked(node)
        return UNITS.has(node.name) ? stand({ ...node, value }, { of: node }) : asked(node)
      }
      case 'Brackets': case 'Sure': case 'Const': {
        const value = visit(node.value, at, deep)
        if (value === null) return node.type === 'Sure' ? asked(node) : null
        return value === node.value ? node : stand({ ...node, value }, { of: node })
      }
      case 'Binary': {
        if (node.sign !== '??') return mixed(node, at, deep)
        const left = visit(node.left, at, deep)
        if (left !== null) return left === node.left ? node : under(left, node)
        return under(visit(node.right, at, deep), node, { beside: node })
      }
      case 'Call': return visitCall(node, at, deep)
      case 'List': {
        const list = node.list.map((one) => visit(one, at, deep) ?? asked(one))
        return list.every((one, i) => one === node.list[i]) ? node : stand({ ...node, list }, { of: node })
      }
      case 'Unary': case 'Index': case 'As': case 'Is': case 'Postfix': case 'String': return mixed(node, at, deep)
    }
    return node
  }
  const visitCall = (node, at, deep, isTop = false) => {
    if (!isTop && isWidget(node)) return node
    let { callee } = node
    if (callee.type === 'Member' && !(callee.value.type === 'Name' && /^_?[A-Z]/.test(callee.value.name))) {
      const value = visit(callee.value, at, deep)
      if (value !== callee.value) {
        if (!LAYERS.test(callee.name)) return asked(node)
        callee = stand({ ...callee, value: value ?? asked(callee.value) }, { of: callee })
      }
    }
    let isOther = callee !== node.callee
    const list = node.args.list.flatMap((arg) => {
      if (holds.test(arg.name)) return [arg]
      const value = visit(arg.value, at, deep)
      if (value === arg.value) return [arg]
      isOther = true
      if (value === null && arg.name) return []
      return [stand({ ...arg, value: value ?? asked(arg.value) }, { of: arg })]
    })
    if (!isOther) return node
    // `max(size, 20)` is worked out, and nobody sees there what it is told.
    if (!isTop && !LAYERS.test(callee.name) && !isMade(node)) return asked(node)
    return stand({ ...node, callee, args: stand({ ...node.args, list }, { of: node.args }) }, { of: node })
  }
  return { call: visitCall(call, way, 0, true), names }
}
