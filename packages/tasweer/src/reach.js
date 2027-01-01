// What a block takes from the code around it, and whether another place has the same.
import { reach as reachOfDart } from './dart/reach.js'
import { langOf } from './dialect.js'
import { EditError } from './errors.js'
import { askedOfThis, homeOf, isSame, wayFrom } from './homes.js'
import { indentAt } from './layout.js'
import { freeNames, madeBy, namesOf, parts, references, topNames } from './names.js'
import { children } from './parse.js'

/** What a name belongs to where this piece of the code stands. Null when the whole file knows it. */
export const homeIn = (mod, piece, name) => homeOf(wayFrom(mod.ast.program, piece), name)
/** What a piece of the code asks for right where it stands: `require('./tea.png')`, `import('./map')`. */
export function sourcesIn(piece, found = new Set()) {
  const [given] = (piece.type === 'CallExpression' && (piece.callee.type === 'Import' || piece.callee.name === 'require') && piece.arguments) || []
  if (given?.type === 'StringLiteral') found.add(given.value)
  for (const child of children(piece)) sourcesIn(child, found)
  return found
}
const elementAt = (mod, place) => mod.elements.get(place.into ?? place.before ?? place.after)
const goalOf = (element, place) => (place.into ? element.node : (element.unitNode ?? element.node))
const wayToPlace = (mod, place) => {
  const element = elementAt(mod, place)
  return element ? wayFrom(mod.ast.program, goalOf(element, place)) : []
}
/** What all stands around a place. Beside a block nobody knows the names that it makes for what is in it. */
const around = (way, place) => (place.into ? way : way.slice(0, -1))
export const wayAt = (mod, place) => around(wayToPlace(mod, place), place)
/** Where exactly in the code something will stand. */
export const spotOf = (mod, place) => {
  const element = elementAt(mod, place)
  return element ? goalOf(element, place)[place.before ? 'start' : 'end'] : 0
}

/** Tells which function or block around the place a name belongs to. */
export const homesAt = (mod, place) => {
  const way = place ? wayAt(mod, place) : []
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

/**
 * @param {object} from the module the block is in, or was in when it was copied
 * @param {object} node the block
 * @param {object} to the module of the other place
 * @param {{ into?: string, before?: string, after?: string }} place
 * @param {{ along?: Set<string>, lost?: Set<string> }} [about] `along` are names that come there together with it, on another block. `lost` takes those that are not to be had there: without it they are a reason to refuse
 * @returns {{ uses: Map<string, boolean>, hooks: { name: string, line: string }[] }} what the block takes from its file, with true where only a type is meant, and the hooks that it needs in another component
 */
export function reach(from, node, to, place, { along = new Set(), lost } = {}) {
  const lack = (names, why) => {
    if (!lost) throw new EditError(why)
    for (const name of names) lost.add(name)
  }
  if (from.dart) return reachOfDart(from, node, to, place)
  const top = topNames(from.ast)
  const here = wayFrom(from.ast.program, node)
  const way = wayToPlace(to, place)
  const there = around(way, place)
  const { owner } = elementAt(to, place) ?? {}
  const fn = to.components.get(owner)?.fn
  const spot = spotOf(to, place)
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
      if (hidden) {
        lack([name], `Здесь именем ${name} названо другое, и блок показал бы не то.`)
        continue
      }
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
  const own = askedOfThis(from, node)
  if (own.length && (langOf(from) === 'angular' ? isAway : from.file !== to.file || !isSame(from, here, to, there, 'this'))) missing.push(...own)
  if (langOf(from) === 'angular' && there.some(isOneText) && hasOneText(node)) throw new EditError('Здесь всё переводится на другие языки одним текстом (i18n), и блок со своим переводом внутрь него не положить.')
  const code = from.code.slice(node.start, node.end)
  // What a component of Astro is given, and the place for what is put into it, are there without a name of their own.
  if (langOf(from) === 'astro' && from.file !== to.file) missing.push(...(code.match(/\bAstro\.(props|slots|params)\b|<slot\b/g) ?? []).map((said) => said.replace('<slot', '<slot />')))
  if (missing.length) lack(missing, 'Этот блок показывает данные, которых здесь нет.')

  const held = guardsOf(to, way)
  for (const [guard, names] of guardsOf(from, here)) {
    // Outside of the condition there may be no user to read from.
    const name = !held.has(guard) && names.find((x) => !held.has(`true ${x}`) && new RegExp(`(^|[^.\\w$])${x.replace(/\$/g, '\\$')}!?\\s*[.[]`).test(code))
    if (name) lack([name], 'Этот блок виден не всегда, а здесь никто не проверит, когда его показывать.')
  }
  return { uses, hooks }
}

/**
 * A block that has its place for itself, `if (canEdit) actions = <Button />`, leaves behind what the code around it asks before it is shown.
 * Nothing on the page would tell that, and what only some may see would be there for everyone.
 */
export function checkGuards(from, { slot, unitNode }, to, place) {
  if (!slot?.seat) return
  const [here, there] = [wayFrom(from.ast.program, unitNode), wayToPlace(to, place)]
  const held = guardsOf(to, there)
  if (here.some((n) => n.type === 'SwitchCase' && !there.includes(n)) || [...guardsOf(from, here).keys()].some((guard) => !held.has(guard)))
    throw new EditError('Этот блок виден не всегда: условие стоит в коде отдельно от него и на новое место с ним не перейдёт.')
}

/** Gives a component the hooks that a block has come with and that it does not have yet, before all that it does itself. */
export function addHooks(s, mod, place, hooks = []) {
  const there = wayAt(mod, place)
  const lines = hooks.filter(({ name, line }) => hooked(mod, name, homeOf(there, name))?.line !== line).map(({ line }) => line)
  const body = mod.components.get(elementAt(mod, place)?.owner)?.fn.body
  if (!lines.length || body?.type !== 'BlockStatement') return
  if (mod.sfc) {
    const { setup, importEnd } = mod.sfc
    if (!setup) throw new EditError('Этот блок показывает данные, которых здесь нет.')
    const inner = mod.code.slice(setup.start, setup.end)
    const indent = inner.match(/^([ \t]*)\S/m)?.[1] ?? ''
    return void s.appendRight(importEnd ?? setup.start, lines.map((line) => `\n${indent}${line}${/;\s*$/m.test(inner) ? ';' : ''}`).join(''))
  }
  const [first] = body.body
  const indent = first ? indentAt(mod.code, first.start) : `${indentAt(mod.code, body.start)}  `
  const end = /;\s*$/m.test(mod.code) ? ';' : ''
  s.appendLeft(body.start + 1, lines.map((line) => `\n${indent}${line}${end}`).join(''))
}

/** The names that several blocks of a template of Angular know each other by: a button with `(click)="field.focus()"` goes together with the `<input #field>`. */
export function alongWith(mod, ids) {
  const nodes = ids.flatMap((id) => mod.elements.get(id)?.whole ?? [])
  return new Set(nodes.flatMap((node) => {
    const asked = new Set(freeNames(node))
    const others = nodes.filter((one) => one !== node)
    return wayFrom(mod.ast.program, node).flatMap((n) => n.called ?? []).filter(({ name, start, end }) => asked.has(name) && others.some((one) => one.start <= start && one.end >= end)).map(({ name }) => name)
  }))
}

/**
 * What the blocks of a template of Angular and its class name that the template itself has: `#field` on a tag, `@let total`. Each as the id of the block with the name.
 * @returns {{ there: Map<string, string>, gone: Map<string, string> }} `there` with what stands for the name, and `gone` with the names that nothing in the template goes by, or not yet
 */
function namedIn(mod) {
  if (mod.named) return mod.named
  const [there, gone] = [new Map(), new Map()]
  const blocks = new Map()
  for (const { id, whole, node } of mod.elements.values()) blocks.set(blocks.has(whole) ? node : whole, id).set(node, id)
  const tags = new Set()
  const visit = (node, known, at, depth, isLate) => {
    const id = blocks.get(node) ?? at
    if (node.type === 'Identifier') {
      const { own, deep } = known.get(node.name) ?? {}
      // The line itself that gives the name.
      if (own?.at === node.start) return
      const isThere = own && (!own.isLet || own.end <= node.start || deep < depth || isLate)
      if (isThere) there.set(`${id} ${node.name}`, own.said)
      else gone.set(`${id} ${node.name}`, node.name)
      return
    }
    const deeper = node.called ? depth + 1 : depth
    for (const one of node.called ?? []) if (!one.isLet) tags.add(one.name)
    const made = madeBy(node)
    const names = made.size ? new Map(known) : known
    for (const name of made) names.set(name, { own: node.called?.find((one) => one.name === name), deep: deeper })
    for (const child of parts(node)) visit(child, names, id, deeper, node.called ? false : isLate || (node.type === 'JSXAttribute' && /^on/.test(node.name.name)))
  }
  for (const { name, fn } of mod.components.values()) {
    tags.clear()
    for (const child of children(fn.body)) if (child.type === 'ReturnStatement') visit(child, new Map(), '', 0, false)
    // The class may ask for a tag by its name as well.
    for (const need of fn.needs ?? []) tags.has(need) ? there.set(`${name} ${need}`, '') : gone.set(`${name} ${need}`, need)
  }
  return (mod.named = { there, gone })
}
/** Names that blocks of a template have lost, with what they are for no longer in their reach: `(click)="field.focus()"` without the `<input #field>`. */
export const lostNames = (before, after) => {
  const { there } = namedIn(before)
  if (!there.size) return []
  const now = namedIn(after)
  const gone = [...now.gone].flatMap(([key, name]) => (there.has(key) ? name : []))
  // Another one may go by the same name, further out in the template.
  const others = [...now.there].flatMap(([key, said]) => (there.has(key) && there.get(key) !== said ? key.split(' ').at(-1) : []))
  return [...new Set([...gone, ...others])]
}
