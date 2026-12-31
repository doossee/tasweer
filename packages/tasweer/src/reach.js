// What a block takes from the code around it, and whether another place has the same.
import { reach as reachOfDart } from './dart/reach.js'
import { langOf } from './dialect.js'
import { EditError } from './errors.js'
import { indentAt } from './layout.js'
import { freeNames, madeBy, namesOf, parts, references, topNames } from './names.js'
import { children } from './parse.js'

/** What a node stands in, from another one down to itself. */
function wayFrom(top, node) {
  const way = [top]
  while (way.at(-1) !== node) {
    const next = [...children(way.at(-1))].find((child) => child.start <= node.start && child.end >= node.end)
    if (!next) break
    way.push(next)
  }
  return way
}
const elementAt = (mod, place) => mod.elements.get(place.into ?? place.before ?? place.after)
const goalOf = (element, place) => (place.into ? element.node : (element.unitNode ?? element.node))
const wayToPlace = (mod, place) => {
  const element = elementAt(mod, place)
  return element ? wayFrom(mod.ast.program, goalOf(element, place)) : []
}
/** What all stands around a place. Beside a block nobody knows the names that it makes for what is in it. */
const around = (way, place) => (place.into ? way : way.slice(0, -1))

/** The function, block or loop that a name belongs to at the end of the way. Null when the whole file knows it, or the whole browser. */
const homeOf = (way, name) => way.findLast((n) => madeBy(n).has(name)) ?? null
/** Tells which function or block around the place a name belongs to. */
export const homesAt = (mod, place) => {
  const way = place ? around(wayToPlace(mod, place), place) : []
  return (name) => homeOf(way, name)
}
/** Tells names that a function or a block around the place has taken for its own. */
export const hiddenAt = (mod, place) => {
  const home = homesAt(mod, place)
  return (name) => home(name) !== null
}

/** Whether something in a template of Angular is asked for only when all of the template is there: by what a person does, or in a part of it that is made by itself. */
const isLater = (node, use) => wayFrom(node, use).some((n) => n.called || (n.type === 'JSXAttribute' && /^on/.test(n.name.name)))

/**
 * Whether the code there runs only after the line that makes the name.
 * @param {number} spot where exactly it will stand
 * @param {() => boolean} isLate whether it asks for the name only later
 */
function isReady(way, home, name, spot, isLate) {
  const own = home.called?.find((one) => one.name === name)
  if (own) return !own.isLet || own.end <= spot || way.slice(way.indexOf(home) + 1).some((n) => n.called) || isLate()
  // The whole script of such a file runs before its markup, wherever it stands.
  if (home.sfc) return true
  const line = home.type === 'BlockStatement' && home.body.find((l) => /^(Variable|Class)Declaration$/.test(l.type) && madeBy({ type: 'BlockStatement', body: [l] }).has(name))
  if (!line || line.end <= way.at(-1).start) return true
  const inner = way.slice(way.indexOf(home) + 1)
  const first = inner.findIndex((n) => /Function|Method|^Return/.test(n.type))
  // A function that is only made here is called later. One that is given to a call, as in `rows.map(() => …)`, may run at once.
  return /Function|Method/.test(inner[first]?.type) && !/CallExpression$/.test(inner[first - 1]?.type)
}

const OUTER = /^((Optional)?CallExpression|JSX(OpeningElement|ExpressionContainer)|VariableDeclarator)$|(Statement|Declaration)$/
/**
 * What makes a name, in the words of the code, and all that this names itself. With `rows.map((row) => …)` around both of two places `row` is the same thing in them.
 * @returns {{ words: string, asks: string[], isLine?: boolean } | null} `isLine` is set for a line that stands among others, and may name them. Null when nobody can tell
 */
function makerOf(mod, way, home, name) {
  const read = ({ start, end } = {}, hole) => (start === undefined ? '' : hole ? `${mod.code.slice(start, hole.start)}…${mod.code.slice(hole.end, end)}` : mod.code.slice(start, end)).replace(/\s+/g, ' ')
  const [component] = [...mod.components].find(([, { fn }]) => fn === home || fn.body === home) ?? []
  if (component) return { words: component, asks: [] }
  const own = home.called?.find((one) => one.name === name)
  if (own) return { words: own.said, asks: own.asks ? freeNames(own.asks) : [], isLine: true }
  // Blocks of Svelte have lines among what they show: `{@const sum = a + b}`, `{#snippet cell(row)}`.
  const lines = home.type === 'BlockStatement' ? home.body : (home.children ?? []).map((c) => (c.expression?.type === 'SnippetExpression' ? { type: 'Snippet', id: { type: 'Identifier', name: c.expression.name } } : c))
  const line = lines.flatMap((l) => l.declarations ?? l).find((l) => l.id && namesOf(l.id).has(name))
  if (line) return { ...(line.init ? { words: read(line), asks: freeNames(line.init) } : { words: `${line.type} ${name}`, asks: [] }), isLine: true }
  // A table gives each of its rows to the cells: `*matCellDef="let row"`.
  const near = home.params && !/Function/.test(home.type) ? way.slice(0, way.indexOf(home)).findLast((n) => n.type === 'JSXElement' && !/^ng-(container|template)$/.test(n.said))?.openingElement : null
  if (home.given) {
    const { words, asks } = home.given
    return asks.length || !near ? { words, asks: asks.flatMap(freeNames) } : { words: `${words} | ${read(near)}`, asks: freeNames(near) }
  }
  const outer = home.type === 'JSXElement' ? home.openingElement : /Function/.test(home.type) ? way.slice(0, way.indexOf(home)).findLast((n, i) => OUTER.test(n.type) && way[i - 1]?.type !== 'JSXAttribute') : home
  if (!outer) return null
  const hole = home.body
  // With `v-for="row in rows"` the code stands in the very thing that it makes.
  const list = outer.callee?.object ?? outer.callee
  const asks = [near, outer, list].flatMap((node) => (node ? references(node) : [])).filter(({ start }) => !hole || start < hole.start || start >= hole.end || (list && start >= list.start && start < list.end))
  return { words: [near, list, ...(home.params ?? [])].map((node) => (node ? read(node) : '')).concat(read(outer, hole)).join(' | '), asks: [...new Set(asks.map((one) => one.name))] }
}
/** Whether a name stands for the same in two places of a file. They may be in two versions of it, as when a block was copied, something was put beside it, and then comes the block. */
function isSame(from, here, to, there, name, known = new Set()) {
  const [home, theirs] = [homeOf(here, name), homeOf(there, name)]
  if (home === theirs || known.has(name)) return true
  if (!home || !theirs) return false
  const [one, other] = [makerOf(from, here, home, name), makerOf(to, there, theirs, name)]
  if (!one || one.words !== other?.words) return false
  const [out, beyond] = [[here, home], [there, theirs]].map(([way, at]) => way.slice(0, way.indexOf(at) + (one.isLine ? 1 : 0)))
  return one.asks.every((ask) => isSame(from, out, to, beyond, ask, new Set([...known, name])))
}

const linesIn = (home) => (home?.type === 'BlockStatement' ? home.body.flatMap((line) => line.declarations ?? []) : [])
/** Names that come together: with `isLoading` of `const { data, isLoading } = useRows()` also `data`. */
const madeWith = (home, name) => linesIn(home).map((line) => namesOf(line.id)).find((names) => names.has(name)) ?? [name]

const LITERAL = /^(String|Numeric|Boolean|Null)Literal$/
const plain = (node) => LITERAL.test(node.type) || (node.type === 'ArrayExpression' && node.elements.every((n) => n && plain(n))) || (node.type === 'ObjectExpression' && node.properties.every((p) => p.type === 'ObjectProperty' && !p.computed && plain(p.value)))

/**
 * A name that a hook gives: `const { t } = useTranslation()`. Wherever else the same is written, it is the same thing.
 * @returns {{ name: string, line: string, uses: ReturnType<typeof references>, simple: boolean } | null}
 */
function hooked(mod, name, home) {
  for (const { id, init } of linesIn(home)) {
    if (!namesOf(id).has(name)) continue
    const key = id.type === 'Identifier' ? '' : id.type === 'ObjectPattern' ? id.properties.find((p) => p.value?.name === name)?.key?.name : null
    if (init?.type !== 'CallExpression' || !/^use[A-Z]/.test(init.callee.name) || typeof key !== 'string') return null
    const call = mod.code.slice(init.start, init.end).replace(/\s+/g, ' ')
    return { name, line: `const ${key ? `{ ${key === name ? name : `${key}: ${name}`} }` : name} = ${call}`, uses: references(init), simple: init.arguments.every(plain) }
  }
  return null
}

/** The function with this name at the top of a file: `function useCart() {}` or `const useCart = () => {}`. */
export function functionOf(ast, name) {
  const lines = ast.program.body.map((line) => line.declaration ?? line)
  const made = lines.flatMap((line) => (line.id?.name === name ? line : (line.declarations?.find((d) => d.id.name === name)?.init ?? [])))[0]
  return /Function/.test(made?.type) ? made : null
}

const hookIn = (node) => {
  const name = node?.type === 'CallExpression' && (node.callee.name ?? node.callee.property?.name)
  return /^use[A-Z]/.test(name) ? name : null
}
/** Hooks that a piece of code calls. */
export const hooksIn = (node) => [hookIn(node), ...[...children(node)].flatMap(hooksIn)].filter(Boolean)

/** Whether something in a block answers to what a person does: `onClick={…}`. */
export const doesAnswer = (node) => (node.type === 'JSXAttribute' && /^(on[A-Z]\w*|ref)$/.test(node.name.name) && node.value?.type === 'JSXExpressionContainer') || [...children(node)].some(doesAnswer)

/**
 * Whether a hook hands out what it keeps for one component only: a ref, or a way to change its state.
 * What just follows the screen, the address or the server is the same for all.
 * @param {(hook: string) => boolean} isOwn the same about the hooks that it calls itself
 */
export function handsOwn(fn, isOwn) {
  const own = new Set()
  const has = (node) => hooksIn(node).some(isOwn) || freeNames(node).some((name) => own.has(name))
  const given = []
  const visit = (node) => {
    if (node.type === 'ReturnStatement') given.push(node)
    if (node.type === 'FunctionDeclaration' && has(node)) own.add(node.id.name)
    if (node.type === 'VariableDeclarator' && node.init && has(node.init)) {
      // Of `[open, setOpen]` only the second is a way to change it.
      const { id } = node
      const pair = id.type === 'ArrayPattern' && id.elements.length > 1 && hookIn(node.init)
      namesOf(pair ? { ...id, elements: id.elements.slice(1) } : id, own)
    }
    if (!/Function/.test(node.type)) for (const child of children(node)) visit(child)
  }
  if (fn.body.type === 'BlockStatement') visit(fn.body)
  else given.push(fn.body)
  return given.some(has)
}

/** A name that a whole file knows, told apart from the same name in another file. */
const originOf = (mod, name) => {
  const i = mod.imports.find((x) => x.local === name)
  if (!i) return topNames(mod.ast).has(name) ? `${mod.file}#${name}` : name
  return `${i.source.startsWith('.') ? new URL(i.source, `file:///${mod.file}`).pathname : i.source}#${i.imported}`
}

/** React lends its types to every file, also without an import: `React.MouseEvent`. */
const isLent = (mod, name) => /^(React|JSX)$/.test(name) && mod.imports.some((i) => i.local === name && i.source === 'react')

const leaves = (line) => /^(Return|Throw|Break|Continue)Statement$/.test((line.type === 'BlockStatement' ? line.body.at(-1) : line)?.type)
/** Conditions that hold at the end of the way: of `{user && …}`, and of all that comes after `if (!user) return`. Each with the names that it says something about. */
function guardsOf(mod, way) {
  const found = new Map()
  const add = (test, holds, namesIn = freeNames) => {
    if (test.type === 'UnaryExpression' && test.operator === '!') add(test.argument, !holds, namesIn)
    else if (test.type === 'LogicalExpression' && test.operator === (holds ? '&&' : '||')) for (const part of [test.left, test.right]) add(part, holds, namesIn)
    else found.set(`${holds} ${mod.code.slice(test.start, test.end).replace(/\s+/g, ' ')}`, namesIn(test))
  }
  way.forEach((n, i) => {
    const next = way[i + 1]
    if (/^(ConditionalExpression|IfStatement)$/.test(n.type) && next && next !== n.test) add(n.test, next === n.consequent)
    if (n.type === 'LogicalExpression' && n.operator !== '??' && next === n.right) add(n.left, n.operator === '&&')
    if (n.type === 'BlockStatement') for (const line of n.body.slice(0, Math.max(n.body.indexOf(next), 0))) if (line.type === 'IfStatement' && leaves(line.consequent)) add(line.test, false, (test) => freeNames(test).flatMap((name) => [...madeWith(n, name)]))
  })
  return found
}

/** Names that every template of Angular knows. */
const ANGULAR_KNOWS = /^(\$event|\$any|undefined)$/
/** Whether all that is in a tag goes to translators of Angular as one text: `<p i18n>`. */
const isOneText = (node) => node.type === 'JSXElement' && node.openingElement.attributes.some((a) => a.name?.name === 'i18n')
const hasOneText = (node) => isOneText(node) || [...children(node)].some(hasOneText)
const usesThis = (node) => node.type === 'ThisExpression' || [...children(node)].some(usesThis)

/**
 * @param {object} from the module the block is in, or was in when it was copied
 * @param {object} node the block
 * @param {object} to the module of the other place
 * @param {{ into?: string, before?: string, after?: string }} place
 * @param {Set<string>} [along] names that come there together with it, on another block
 * @returns {{ uses: Map<string, boolean>, hooks: { name: string, line: string }[] }} what the block takes from its file, with true where only a type is meant, and the hooks that it needs in another component
 */
export function reach(from, node, to, place, along = new Set()) {
  if (from.dart) return reachOfDart(from, node, to, place)
  const top = topNames(from.ast)
  const here = wayFrom(from.ast.program, node)
  const way = wayToPlace(to, place)
  const there = around(way, place)
  const goal = elementAt(to, place)
  const { owner } = goal ?? {}
  const fn = to.components.get(owner)?.fn
  const spot = goal ? goalOf(goal, place)[place.before ? 'start' : 'end'] : 0
  // What a class has from another one, its own file does not tell. In the same class it is there everywhere.
  const isAway = langOf(from) === 'angular' && !(from.file === to.file && here.includes(from.components.get(owner)?.fn))
  // A tag of Angular is no name of the code: which component it stands for is known by its selector.
  const used = references(node).filter(({ name }) => !from.sfc?.uses?.has(name))
  const uses = new Map()
  const take = (found) => found.forEach(({ name, type }) => top.has(name) && uses.set(name, type && (uses.get(name) ?? true)))
  const hooks = []
  const missing = []
  for (const name of new Set(used.map((x) => x.name))) {
    const home = homeOf(here, name)
    const theirs = homeOf(there, name)
    if (along.has(name)) continue
    // `#field` on a tag inside of the block goes with it.
    const own = home?.called?.find((one) => one.name === name)
    if (own && own.start >= node.start && own.end <= node.end) continue
    if (!home) {
      if (isAway) {
        if (!ANGULAR_KNOWS.test(name)) missing.push(name)
        continue
      }
      // An import finds a name of its own in another file.
      const hidden = top.has(name) ? theirs && from.file === to.file : theirs || (topNames(to.ast).has(name) && !isLent(to, name))
      if (hidden) throw new EditError(`Блок использует ${name}, а в этом месте так называется другое.`)
      if (name === owner && from.file === to.file && !here.includes(from.components.get(owner)?.fn)) throw new EditError(`${name} нельзя положить внутрь него самого.`)
      take(used.filter((x) => x.name === name))
      continue
    }
    if (from.file === to.file && isSame(from, here, to, there, name)) {
      if (!isReady(way, theirs, name, spot, () => used.every((use) => use.name !== name || isLater(node, use)))) missing.push(name)
      continue
    }
    const hook = hooked(from, name, home)
    const same = hook?.uses.every((x) => !homeOf(here, x.name))
    const known = same && theirs && hooked(to, name, theirs)?.line === hook.line && isReady(way, theirs, name, spot) && hook.uses.every((x) => originOf(from, x.name) === originOf(to, x.name))
    const fits = same && hook.simple && !theirs && fn?.body.type === 'BlockStatement' && !freeNames(fn).includes(name)
    if (!known && !fits) missing.push(name)
    else {
      hooks.push({ name, line: hook.line })
      take(hook.uses)
    }
  }
  if (isAway && usesThis(node)) missing.push('this')
  if (langOf(from) === 'angular' && there.some(isOneText) && hasOneText(node)) throw new EditError('Здесь всё переводится на другие языки одним текстом (i18n), и блок со своим переводом внутрь него не положить.')
  const code = from.code.slice(node.start, node.end)
  // What a component of Astro is given, and the place for what is put into it, are there without a name of their own.
  if (langOf(from) === 'astro' && from.file !== to.file) missing.push(...(code.match(/\bAstro\.(props|slots|params)\b|<slot\b/g) ?? []).map((said) => said.replace('<slot', '<slot />')))
  if (missing.length) throw new EditError(`Блок использует данные, которых в этом месте нет: ${[...new Set(missing)].join(', ')}.`)

  const held = guardsOf(to, way)
  for (const [guard, names] of guardsOf(from, here)) {
    // Outside of the condition there may be no user to read from.
    const name = !held.has(guard) && names.find((x) => !held.has(`true ${x}`) && new RegExp(`(^|[^.\\w$])${x.replace(/\$/g, '\\$')}!?\\s*[.[]`).test(code))
    if (name) throw new EditError(`Блок показывается, только когда есть ${name}, и берёт из него данные. Там, куда вы его несёте, этого условия нет.`)
  }
  return { uses, hooks }
}

/** Gives a component the hooks that a block has come with and that it does not have yet, before all that it does itself. */
export function addHooks(s, mod, place, hooks = []) {
  const there = around(wayToPlace(mod, place), place)
  const lines = hooks.filter(({ name, line }) => hooked(mod, name, homeOf(there, name))?.line !== line).map(({ line }) => line)
  const body = mod.components.get(elementAt(mod, place)?.owner)?.fn.body
  if (!lines.length || body?.type !== 'BlockStatement') return
  if (mod.sfc) {
    const { setup, importEnd } = mod.sfc
    if (!setup) throw new EditError('Блок использует данные, которых в этом месте нет.')
    const inner = mod.code.slice(setup.start, setup.end)
    const indent = inner.match(/^([ \t]*)\S/m)?.[1] ?? ''
    return void s.appendRight(importEnd ?? setup.start, lines.map((line) => `\n${indent}${line}${/;\s*$/m.test(inner) ? ';' : ''}`).join(''))
  }
  const [first] = body.body
  const indent = first ? indentAt(mod.code, first.start) : `${indentAt(mod.code, body.start)}  `
  const end = /;\s*$/m.test(mod.code) ? ';' : ''
  s.appendLeft(body.start + 1, lines.map((line) => `\n${indent}${line}${end}`).join(''))
}

/**
 * What several blocks of a template of Angular name on each other: a button with `(click)="field.focus()"` goes together with the `<input #field>`.
 * @returns {Map<string, Set<string>>} by the ids of the blocks
 */
export function alongWith(mod, ids) {
  const nodes = ids.flatMap((id) => mod.elements.get(id)?.whole ?? [])
  return new Map(ids.map((id) => {
    const node = mod.elements.get(id)?.whole
    const way = node ? wayFrom(mod.ast.program, node) : []
    const names = way.flatMap((n) => n.called ?? []).filter(({ start, end }) => nodes.some((one) => one !== node && one.start <= start && one.end >= end)).map(({ name }) => name)
    return [id, new Set(names)]
  }))
}

/**
 * What the blocks of a template of Angular name that the template itself has: `#field` on a tag, `@let total`. Each as the id of the block with the name.
 * @returns {{ there: Set<string>, gone: Map<string, string> }} `gone` with the names that nothing in the template goes by, or not yet
 */
function namedIn(mod) {
  if (mod.named) return mod.named
  const [there, gone] = [new Set(), new Map()]
  const blocks = new Map()
  for (const { id, whole, node } of mod.elements.values()) blocks.set(blocks.has(whole) ? node : whole, id).set(node, id)
  const visit = (node, known, at, depth, isLate) => {
    const id = blocks.get(node) ?? at
    if (node.type === 'Identifier') {
      const { own, deep } = known.get(node.name) ?? {}
      const isThere = own && (!own.isLet || own.end <= node.start || deep < depth || isLate)
      if (isThere) there.add(`${id} ${node.name}`)
      else gone.set(`${id} ${node.name}`, node.name)
      return
    }
    const deeper = node.called ? depth + 1 : depth
    const made = madeBy(node)
    const names = made.size ? new Map(known) : known
    for (const name of made) names.set(name, { own: node.called?.find((one) => one.name === name), deep: deeper })
    for (const child of parts(node)) visit(child, names, id, deeper, node.called ? false : isLate || (node.type === 'JSXAttribute' && /^on/.test(node.name.name)))
  }
  for (const { fn } of mod.components.values()) for (const child of children(fn.body)) if (child.type === 'ReturnStatement') visit(child, new Map(), '', 0, false)
  return (mod.named = { there, gone })
}
/** Names that blocks of a template have lost, with what they are for no longer in their reach: `(click)="field.focus()"` without the `<input #field>`. */
export const lostNames = (before, after) => {
  const { there } = namedIn(before)
  return there.size ? [...new Set([...namedIn(after).gone].flatMap(([key, name]) => (there.has(key) ? name : [])))] : []
}
