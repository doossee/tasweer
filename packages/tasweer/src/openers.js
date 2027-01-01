// What brings a block to the page that is not there: a window opens, a row unfolds, another tab is chosen.
// The editor makes that press by itself. So only those are told of that do nothing else but say what is open.
import { namesOf, parts, valuesOf } from './names.js'
import { bare, children, isMember, keyOf } from './nodes.js'
import { attributeOf, givenBy, isFunction, saidBy, stringOf } from './paints.js'
import { finder, homeOf, nameOf } from './settings.js'

const DEEP = 16
/** So many calls go through one another before a handler comes to what it does. */
const CALLS = 5
/** How windows are told whether they are open. */
const OPEN = /^(is)?(open|opened|visible|shown?)$/i
/** Calls that change nothing but fields, and those that only work something out. */
const QUIET = /^(preventDefault|stopPropagation|persist|setFields?Values?|resetFields|clearErrors|reset|map|filter|find|includes|trim|toString|slice|concat|some|every|join|split|at|get|has)$/
const PURE = /^(Math|Object|Array|String|Number|Boolean|Date|t)$/
/** What is no press but writes, waits or makes something. */
const DOES = /^(Assignment|Update|Await|Yield|New|TaggedTemplate)Expression$/
/** Words of a function that does more than work something out. */
const ACTS = /\b(await|async|fetch|axios|api|client|mutate\w*|navigate|dispatch|emit|send|save|post|put|patch|delete|remove\w*|\w*Storage|document|window|console)\b/

const isCall = (node) => /^(Optional)?CallExpression$/.test(node?.type)
const hookOf = (node) => (isCall(node) ? nameOf(node.callee.property ?? node.callee) : null)
const holds = (outer, { start, end }) => outer.start <= start && outer.end >= end

/** Where a pattern takes a name from: the way to it in what the pattern is given. */
function wayIn(pattern, name) {
  if (pattern?.type === 'AssignmentPattern') return wayIn(pattern.left, name)
  if (pattern?.type === 'Identifier') return pattern.name === name ? [] : null
  for (const [key, part] of pattern?.type === 'ObjectPattern' ? pattern.properties.map((p) => [String(nameOf(p.key)), p.value]) : pattern?.type === 'ArrayPattern' ? pattern.elements.map((e, i) => [String(i), e]) : []) {
    const way = part && wayIn(part, name)
    if (way) return [key, ...way]
  }
  return null
}

const calls = new WeakMap()
/** Every call in a file of something that goes by a name: what it is told. */
function callsIn(ast) {
  if (calls.has(ast)) return calls.get(ast)
  const all = new Map()
  const visit = (node) => {
    if (isCall(node) && node.callee.type === 'Identifier') all.set(node.callee.name, [...(all.get(node.callee.name) ?? []), node.arguments])
    for (const child of children(node)) visit(child)
  }
  visit(ast.program)
  calls.set(ast, all)
  return all
}

/** What gives a name its value at a place of the code: something that is written there, or a function that is told it. */
function madeAt(ast, place, name) {
  let found = null
  const visit = (node) => {
    if (isFunction(node)) node.params.forEach((param, index) => { const way = wayIn(param, name); if (way) found = { fn: node, index, way } })
    for (const line of node.type === 'BlockStatement' ? node.body : []) {
      if (line.type === 'FunctionDeclaration' && line.id.name === name) found = { node: line }
      for (const made of line.declarations ?? []) for (const [own, value] of valuesOf(made)) if (own === name) found = { node: value }
    }
    for (const child of children(node)) if (holds(child, place)) return visit(child)
  }
  visit(ast.program)
  return found
}

/** What has to be so for a block to be there, the outermost first: each condition with what it must come to. */
function gatesOf(ast, element) {
  const gates = []
  const visit = (node) => {
    if (isFunction(node)) gates.length = 0
    const inside = [...children(node)].find((child) => holds(child, element))
    if (node.type === 'ConditionalExpression' || node.type === 'IfStatement') if (inside !== node.test) gates.push([node.test, inside === node.consequent])
    if (node.type === 'LogicalExpression' && inside === node.right && node.operator !== '??') gates.push([node.left, node.operator === '&&'])
    for (const line of node.type === 'BlockStatement' ? node.body.slice(0, node.body.indexOf(inside)) : []) if (line.type === 'IfStatement' && !line.alternate && leaves(line.consequent)) gates.push([line.test, false])
    for (const { name, value } of node.type === 'JSXElement' ? node.openingElement.attributes : []) if (OPEN.test(nameOf(name)) && value?.expression) gates.push([value.expression, true])
    if (inside) visit(inside)
  }
  visit(ast.program)
  return gates
}
/** A button of the project does in each place what it is told there. */
const isUnclear = (found) => found.length > 1 && found.some((one) => one.isShared)
/** What a handler has to be told, so that something of it, `event.target.value`, is a certain value. */
const argsFor = ({ index, way }, value) => [...Array(index).fill(null), way.toReversed().reduce((inner, key) => ({ [key]: inner }), value)]
/** Handlers that are told whether something is on. */
const SWITCHED = /^on((Open|Checked|Expanded|Pressed)Change|Toggle)$/
/** Whether a handler makes something of what it is told. To stop an event is not that. */
function asks(fn) {
  const names = fn.params.reduce((all, param) => namesOf(param, all), new Set())
  const visit = (node) => {
    if (node.type === 'Identifier') return names.has(node.name)
    if (isCall(node) && QUIET.test(nameOf(node.callee.property)) && names.has(node.callee.object.name)) return false
    return [...parts(node)].some(visit)
  }
  return names.size > 0 && visit(fn.body)
}
const leaves = (node) => node.type === 'ReturnStatement' || (node.type === 'BlockStatement' && node.body.at(-1)?.type === 'ReturnStatement')

/**
 * The presses among those `seen` on the page that bring a block there. The one that opens the outermost thing comes first.
 * @param {{ file: string, ast: object, elements: Map<string, object> }} mod
 * @param {string[]} seen blocks of the page that something can be done with
 * @param {{ read: Parameters<typeof finder>[0], modOf: (id: string) => object, usesOf: (file: string, fn: object) => string[] }} site
 * @returns {Promise<{ openers: { id: string, name: string, args?: unknown[], given?: true }[], closed: boolean }>} `args` is what the handler has to be told: which tab
 *   is chosen. `given` is set for one that is told what has been pressed, a row of a table. `closed` says that the block waits for something to be opened, not for data
 */
export async function openersOf({ file, code, ast, elements }, id, seen, { read, modOf, usesOf }) {
  const codes = new Map([[file, code]])
  const find = finder(async (source, from) => {
    const found = await read(source, from)
    if (found) codes.set(found.file, found.code)
    return found
  })
  const every = async (list, more) => (await Promise.all(list.map(more))).flat()

  /** Each call of a hook of the project has states of its own, so those go by the calls that lead to them. */
  const placeOf = (node, home, told) => [...(told.by ?? []), `${home.file}:${node.start}`]
  /** What a piece of code may turn out to be: a state, what changes that, a function, or what is written there. `told` has what functions are called with. */
  async function look({ node: some, home, told }, deep = 0) {
    const node = bare(some)
    if (!node || deep > DEEP) return []
    const go = (node) => look({ node, home, told }, deep + 1)
    if (node.type === 'Identifier') return named(node, home, told, deep)
    if (isMember(node)) return every(await go(node.object), (holder) => partOf(holder, keyOf(node), deep + 1))
    if (node.type === 'ConditionalExpression') return every([node.consequent, node.alternate], go)
    if (node.type === 'LogicalExpression') return every([node.left, node.right], go)
    if (isFunction(node)) return [{ fn: node, home, told }]
    if (!isCall(node)) return [{ node, home, told }]
    const hook = hookOf(node)
    if (hook === 'useState') return [{ pair: String(placeOf(node, home, told)), node, home }]
    if (hook === 'useCallback') return go(node.arguments[0])
    if (hook === 'useMemo') return isFunction(node.arguments[0]) ? every(givenBy(node.arguments[0]), go) : []
    return every((await go(node.callee)).filter((one) => one.fn), (one) => {
      const inner = new Map(one.told).set(one.fn, node.arguments.map((node) => ({ node, home, told })))
      inner.by = /^use[A-Z]/.test(hook) ? placeOf(node, home, told) : one.told.by
      return every(givenBy(one.fn), (node) => look({ node, home: one.home, told: inner }, deep + 1))
    })
  }
  async function named(node, home, told, deep) {
    const made = madeAt(home.ast, node, node.name)
    if (made?.node) return look({ node: made.node, home, told }, deep + 1)
    const along = (list, way) => way.reduce(async (list, key) => every(await list, (one) => partOf(one, key, deep + 1)), list)
    if (made) {
      const { fn, index, way } = made
      const given = [{ given: fn, index, way }]
      if (told.has(fn)) return told.get(fn)[index] ? along(look(told.get(fn)[index], deep + 1), way) : given
      const uses = index ? [] : usesOf(home.file, fn)
      if (uses.length) return along([{ props: uses }], way)
      // Columns of a table are often made by a function that is told what their buttons do.
      const asked = (fn.id && callsIn(home.ast).get(fn.id.name)) ?? []
      const all = await every(asked.filter((some) => some[index]), (some) => along(look({ node: some[index], home, told: new Map() }, deep + 1), way))
      return all.length ? all : given
    }
    const found = await find('values', node.name, home)
    return found?.node ? look({ node: found.node, home: found.home, told: new Map() }, deep + 1) : []
  }
  /** What stands under a name in something. */
  async function partOf(one, key, deep) {
    if (key === null) return []
    if (one.pair) return key === '0' ? [{ state: one.pair, made: one.node, home: one.home, way: [] }] : key === '1' ? [{ sets: one.pair }] : []
    if (one.state || one.given) return [{ ...one, way: [...one.way, key] }]
    if (one.props) return every(one.props, async (id) => {
      const isShared = one.props.length > 1
      const mod = modOf(id)
      const element = mod?.elements.get(id)
      const go = async (node) => (await look({ node, home: homeOf(mod), told: new Map() }, deep + 1)).map((found) => (isShared ? { ...found, isShared } : found))
      const node = element && saidBy(attributeOf(element, key))
      if (node) return go(node)
      // `<Modal {...props}>` hands on what it has been told itself.
      const all = element?.node.openingElement.attributes.filter((a) => a.type === 'JSXSpreadAttribute') ?? []
      return every(all, async (spread) => every(await go(spread.argument), (from) => partOf(from, key, deep + 1)))
    })
    if (one.node?.type !== 'ObjectExpression') return []
    const own = one.node.properties.find((p) => p.type !== 'SpreadElement' && !p.computed && String(nameOf(p.key)) === key)
    if (own) return look({ ...one, node: own.type === 'ObjectMethod' ? own : own.value }, deep + 1)
    return every(one.node.properties.filter((p) => p.type === 'SpreadElement'), async (p) => every(await look({ ...one, node: p.argument }, deep + 1), (from) => partOf(from, key, deep + 1)))
  }

  /** The strings that a state may be, as its type has them: `useState<'people' | 'roles'>()`. */
  async function namesIn({ made, home }) {
    const [type] = (made.typeParameters ?? made.typeArguments)?.params ?? []
    const found = type?.type === 'TSTypeReference' ? await find('types', nameOf(type.typeName), home) : { node: type }
    return found?.node?.type === 'TSUnionType' ? found.node.types.flatMap(({ literal }) => (typeof literal?.value === 'string' ? [literal.value] : [])) : []
  }

  /** The states that a condition asks about, and what each has to be for it: something or nothing, or a certain string, or `not` that one. */
  async function needs(piece, wanted, deep = 0) {
    const node = bare(piece.node)
    if (!node || deep > DEEP) return []
    const go = (node, so = wanted) => needs({ ...piece, node }, so, deep + 1)
    if (node.type === 'UnaryExpression') return node.operator === '!' ? go(node.argument, !wanted) : []
    if (node.type === 'LogicalExpression') return every([node.left, node.right], (side) => go(side))
    if (hookOf(node) === 'Boolean') return go(node.arguments[0])
    if (node.type === 'BinaryExpression') {
      const isSame = /^={2,3}$/.test(node.operator)
      if (!isSame && !/^!={1,2}$/.test(node.operator)) return []
      const [left, right] = await Promise.all([node.left, node.right].map((side) => look({ ...piece, node: side })))
      const states = [...left, ...right].filter((one) => one.state)
      const said = [...left, ...right].filter((one) => one.node)
      const isNothing = said.some(({ node }) => node.type === 'NullLiteral') || [node.left, node.right].some((side) => side.name === 'undefined')
      const names = said.map(({ node }) => stringOf(node)).filter((name) => name !== null)
      return states.flatMap((one) => (isNothing ? [{ ...one, is: isSame !== wanted }] : isSame === wanted ? names.map((is) => ({ ...one, is })) : names.length ? [{ ...one, not: names }] : []))
    }
    return every(await look(piece), (one) => (one.state ? [{ ...one, is: wanted }] : one.node && one.node !== node ? needs(one, wanted, deep + 1) : []))
  }

  /** What a handler does to states: each with what it is made. Null when it does something else as well. */
  async function doneBy({ fn, home, told }, args, deep = 0) {
    const inner = new Map(told).set(fn, args)
    inner.by = told.by
    const calls = []
    let isMore = deep > CALLS
    const visit = (node, by) => {
      isMore ||= DOES.test(node.type)
      if (isCall(node)) calls.push([node, by])
      for (const child of children(node)) if (!isFunction(child)) visit(child, isCall(node) && child !== node.callee ? node : by)
    }
    visit(fn.body, null)
    const done = []
    const setters = new Set()
    for (const [call, by] of isMore ? [] : calls) {
      const callee = bare(call.callee)
      // `const { reset: clear } = form` gives such a call another name.
      const named = callee.type === 'Identifier' ? madeAt(home.ast, callee, callee.name)?.node : callee
      if (QUIET.test(nameOf(named?.property)) || PURE.test(nameOf(callee.object ?? callee))) continue
      const given = call.arguments.map((node) => ({ node, home, told: inner }))
      const found = await look({ node: callee, home, told: inner })
      if (isUnclear(found)) return null
      // What a state is made may be worked out first.
      if (setters.has(by) && found.length && found.every((one) => one.fn && !ACTS.test(codeOf(one)))) continue
      const all = await Promise.all(found.map((one) => (one.sets ? [{ state: one.sets, to: given[0] }] : one.fn ? doneBy(one, given, deep + 1) : null)))
      if (!all.length || all.includes(null)) return null
      if (found.every((one) => one.sets)) setters.add(call)
      done.push(...all.flat())
    }
    return isMore ? null : done
  }
  const codeOf = ({ fn, home }) => codes.get(home.file)?.slice(fn.start, fn.end) ?? 'await'

  /** Whether that makes a state what it has to be, or what it is `given` when that depends on what has been pressed. */
  async function fits(to, { way, is }, handler) {
    if (!to) return is === false
    const node = bare(to.node)
    // `setOpen((open) => !open)`
    if (isFunction(node)) return typeof is === 'boolean' && givenBy(node).some((given) => bare(given).type === 'UnaryExpression')
    if (node.type === 'UnaryExpression') return typeof is === 'boolean'
    const found = await look(to)
    const pressed = found.find((one) => one.given === handler)
    if (pressed) return pressed
    const at = await way.reduce(async (list, key) => every(await list, (one) => partOf(one, key, 0)), found)
    const said = at.filter((one) => one.node).map(({ node }) => (node.type === 'NullLiteral' ? false : node.type === 'BooleanLiteral' ? node.value : (stringOf(node) ?? true)))
    if (typeof is === 'string') return said.includes(is)
    return said.length ? said.some((value) => Boolean(value) === is) : is && node.name !== 'undefined'
  }

  const home = homeOf({ file, ast })
  const gates = await Promise.all(gatesOf(ast, elements.get(id).node).map(([node, wanted]) => needs({ node, home, told: new Map() }, wanted)))
  const asked = gates.flat()
  if (!asked.length) return { openers: [], closed: false }
  // The last of several tabs is often what is left when it is none of the others.
  const wanted = await every(asked, async (need) => {
    if (!need.not) return [need]
    const others = need.way.length ? [] : (await namesIn(need)).filter((name) => !asked.some((one) => one.state === need.state && one.not?.includes(name)))
    return others.slice(0, 1).map((is) => ({ ...need, is }))
  })
  const openers = await every(seen, async (id) => {
    const mod = modOf(id)
    const element = mod?.elements.get(id)
    return every((element?.dynamic ?? []).filter((name) => /^on[A-Z]/.test(name) && !/^on(Close|Cancel|Dismiss|Blur|Mouse|Pointer|Key|Focus)/.test(name)), async (name) => {
      const here = { home: homeOf(mod), told: new Map() }
      const handlers = await look({ node: saidBy(attributeOf(element, name)), ...here })
      const found = await Promise.all((isUnclear(handlers) ? [] : handlers).map(async (one) => {
        const done = one.sets ? [{ state: one.sets, to: null }] : one.fn ? await doneBy(one, []) : null
        for (const [rank, need] of done?.length ? wanted.entries() : []) {
          for (const { state, to } of done.filter(({ state }) => state === need.state)) {
            const fit = one.sets ? { given: one.sets, index: 0, way: [] } : await fits(to, need, one.fn)
            if (!fit) continue
            // A button tells nothing but that it has been pressed.
            if (!fit.given) return { id, name, rank, ...(name !== 'onClick' && asks(one.fn) && { given: true }) }
            const isSaid = !need.way.length && (typeof need.is === 'string' || (need.is && (SWITCHED.test(name) || fit.way.at(-1) === 'checked')))
            return { id, name, rank, ...(isSaid ? { args: argsFor(fit, need.is) } : { given: true }) }
          }
        }
        return done && {}
      }))
      // `isNew ? create : change`: nothing of that may be more than to open something.
      return found.includes(null) ? [] : found.filter((one) => one.id).slice(0, 1).map((one) => ({ ...one, rank: one.rank + (found.every((one) => one.id) ? 0 : 0.5) }))
    })
  })
  return { openers: openers.toSorted((a, b) => a.rank - b.rank || Boolean(a.given) - Boolean(b.given)).map(({ rank, ...one }) => one), closed: true }
}
