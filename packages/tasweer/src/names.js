// Which names a piece of markup needs from the code around it.
import { children, parseSource, readMarkup } from './nodes.js'

function bind(pattern, into) {
  if (!pattern) return
  if (pattern.type === 'Identifier') into.add(pattern.name)
  else if (pattern.type === 'ObjectPattern') for (const p of pattern.properties) bind(p.value ?? p.argument, into)
  else if (pattern.type === 'ArrayPattern') for (const p of pattern.elements) bind(p, into)
  else if (pattern.type === 'AssignmentPattern') bind(pattern.left, into)
  else if (pattern.type === 'RestElement') bind(pattern.argument, into)
}

/** Names that a pattern makes. */
export function namesOf(pattern, into = new Set()) {
  bind(pattern, into)
  return into
}

/** Names that a function, a block or a loop makes for what is inside it. */
export function madeBy(node) {
  const names = new Set()
  for (const p of [...(node.params ?? []), node.param]) bind(p, names)
  for (const { name } of [node.typeParameters?.params ?? [], node.typeParameter ?? []].flat()) if (typeof name === 'string') names.add(name)
  if (/^(Function|Class)Expression$/.test(node.type) && node.id) names.add(node.id.name)
  for (const name of node.made ?? []) names.add(name)
  // A part of a template of Angular knows what is called by a name anywhere in it: `#field` and `@let total`.
  for (const { name } of node.called ?? []) names.add(name)
  // Blocks of Svelte know the names that their markup makes: `{@const}` and `{#snippet}`.
  for (const child of /^JSX(Element|Fragment)$/.test(node.type) ? node.children : []) {
    for (const d of (child.isForAll ? null : child.declarations) ?? []) bind(d.id, names)
    if (child.expression?.type === 'SnippetExpression') names.add(child.expression.name)
  }
  const lines =
    node.type === 'BlockStatement' ? node.body
    : node.type === 'SwitchStatement' ? node.cases.flatMap((c) => c.consequent)
    : /^For.*Statement$/.test(node.type) ? [node.init ?? node.left]
    : []
  for (const line of lines) {
    for (const d of line?.declarations ?? []) bind(d.id, names)
    if (line?.id?.name) names.add(line.id.name)
  }
  return names
}

const pieces = new WeakMap()
/** What a constant gives names to. In `const { tone } = look` it is a part of something: `look.tone`. */
export function* valuesOf({ id, init }) {
  if (id.type === 'Identifier') yield [id.name, init]
  const of = id.type === 'ObjectPattern' ? id.properties.map((p) => [p, p.value, p.key, p.computed]) : id.type === 'ArrayPattern' ? id.elements.map((e, i) => [e, e, { type: 'NumericLiteral', value: i }, true]) : []
  for (const [part, name, property, computed] of init ? of : []) {
    if (name?.type !== 'Identifier' || (computed && id.type === 'ObjectPattern')) continue
    // It is the same piece of code each time that it is asked for.
    if (!pieces.has(part)) pieces.set(part, { type: 'MemberExpression', object: init, property, computed, start: init.start, end: init.end })
    yield [name.name, pieces.get(part)]
  }
}

/**
 * What the functions and blocks around a piece of the code make for it: each name with what it is there, or null when only the page that runs knows that.
 * @param {boolean} [inParts] names of parts of something are told too
 */
export function madeAround(ast, { start, end }, inParts = false) {
  const found = new Map()
  const visit = (node) => {
    for (const name of madeBy(node)) found.set(name, null)
    const lines = node.type === 'BlockStatement' ? node.body.filter((line) => line.kind === 'const') : []
    for (const made of lines.flatMap((line) => line.declarations)) for (const [name, value] of made.id.type === 'Identifier' || inParts ? valuesOf(made) : []) found.set(name, value)
    for (const child of children(node)) if (child.start <= start && child.end >= end) return visit(child)
  }
  visit(ast.program)
  return found
}

/** Names that stand for nothing by themselves: `price` in `x.price`, `{ price: 1 }` or `<Row price="1">`. */
const LABELS = {
  MemberExpression: 'property', OptionalMemberExpression: 'property', JSXMemberExpression: 'property', JSXAttribute: 'name',
  ObjectProperty: 'key', ObjectMethod: 'key', ClassProperty: 'key', ClassMethod: 'key', TSPropertySignature: 'key', TSMethodSignature: 'key',
  LabeledStatement: 'label', BreakStatement: 'label', ContinueStatement: 'label',
}
/** What is inside a node, without such a name of its own. */
export function* parts(node) {
  // A pipe of Angular goes by a name of its own, which is none of the code.
  const label = node.isPipe ? node.callee : !node.computed && node[LABELS[node.type]]
  for (const child of children(node)) if (child !== label) yield child
}

const rootOf = (name) => (name.object || name.left ? rootOf(name.object ?? name.left) : name)
/**
 * Every place in `node` where something made outside of it is used.
 * @returns {{ name: string, start: number, end: number, type: boolean, short: boolean }[]} `type` is set where only a type is meant, and `short` for `{ name }`
 */
export function references(node) {
  const found = []
  const visit = (n, bound, type) => {
    const add = ({ name, start, end }, more) => bound.has(name) || found.push({ name, start, end, type: false, short: false, ...more })
    if (n.type === 'MetaProperty') return
    if (n.type === 'Identifier') {
      if (!type) add(n)
      return void (n.typeAnnotation && visit(n.typeAnnotation, bound, true))
    }
    if (n.type === 'TSTypeReference' || n.type === 'TSTypeQuery') add(rootOf(n.typeName ?? n.exprName), { type: true })
    if (n.type === 'JSXOpeningElement' || n.type === 'JSXClosingElement') {
      const name = rootOf(n.name)
      if (name !== n.name || /^[A-Z]/.test(name.name)) add(name)
    }
    if (n.type === 'ObjectProperty' && n.shorthand && n.value.type === 'Identifier') return add(n.value, { short: true })
    const own = madeBy(n)
    const inner = own.size ? new Set([...bound, ...own]) : bound
    for (const child of parts(n)) visit(child, inner, type || (/^TS/.test(n.type) && !/(Expression|Assertion)$/.test(n.type)))
  }
  visit(node, new Set(), false)
  return found
}

/** Names used in `node` and not made in it. */
export const freeNames = (node) => [...new Set(references(node).map((r) => r.name))]

/**
 * The same code with other names for what it takes from around it.
 * @param {import('./dialect.js').Lang} [lang] for markup: how it is written
 */
export function renamed(code, names, lang) {
  if (![...names].some(([name, local]) => name !== local)) return code
  const { program, lead } = lang ? readMarkup(code, lang) : { program: parseSource(code).program, lead: 0 }
  let out = code
  for (const { name, start, end, short } of references(program).sort((a, b) => b.start - a.start)) {
    const local = names.get(name) ?? name
    if (local !== name) out = out.slice(0, start - lead) + (short ? `${name}: ${local}` : local) + out.slice(end - lead)
  }
  return out
}

/** Names declared at the top of a module, imports included. */
export function topNames(ast) {
  const names = new Set()
  for (const node of ast.program.body) {
    const d = node.declaration ?? node
    if (node.type === 'ImportDeclaration') for (const s of node.specifiers) names.add(s.local.name)
    for (const v of d.declarations ?? []) bind(v.id, names)
    if (d.id?.name) names.add(d.id.name)
  }
  return names
}
