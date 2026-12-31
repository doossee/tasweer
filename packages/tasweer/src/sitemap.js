// The pages of a site as its router names them, and the modules each of them is made of.
import { children, parseSource, tagName } from './parse.js'

/** What tells a route from any other object with a path in it. */
const PARTS = new Set(['element', 'Component', 'component', 'lazy', 'children', 'loader', 'getParentRoute', 'index', 'loadComponent', 'loadChildren', 'redirectTo'])
const DRAWS = /^(element|[Cc]omponent|lazy|loadComponent|loadChildren)$/
const GONE = /^(Navigate|[Rr]edirect|redirectTo)$/
/** What a page is called that says there is no such page. */
const LOST = /(not[-_]?found|404|error)[^/]*$/i

const nameOf = (node) => node?.name ?? node?.value
function* elementsIn(node) {
  if (node.type === 'JSXElement') yield node
  for (const child of children(node)) yield* elementsIn(child)
}
const propOf = (node, name) => node.properties.find((p) => p.type === 'ObjectProperty' && !p.computed && nameOf(p.key) === name)?.value
const attributeOf = (node, name) => {
  const value = node.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name)?.value
  return value?.type === 'JSXExpressionContainer' ? value.expression : value
}
const isRoute = (node) => {
  if (node.type === 'JSXElement') return /Route$/.test(tagName(node.openingElement.name)) && node.openingElement.attributes.length > 0
  if (node.type !== 'ObjectExpression') return false
  const names = node.properties.map((p) => nameOf(p.key))
  // A frame around several pages has no address of its own.
  return names.some((n) => PARTS.has(n)) && names.some((n) => n === 'path' || n === 'index' || (n === 'children' && names.some((o) => DRAWS.test(o))))
}

/** Every module that a file asks for, also at the moment it is needed. */
export const askedBy = (code) => [...code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*(['"])([^'"\n]+)\1/g)].map((m) => m[2])

/** A string, or an object of strings, as far as it is written out. */
export function writtenOut(node, named) {
  switch (node?.type) {
    case 'StringLiteral':
      return node.value
    case 'TemplateLiteral': {
      const parts = node.quasis.flatMap((q, i) => (i < node.expressions.length ? [q.value.cooked, writtenOut(node.expressions[i], named)] : [q.value.cooked]))
      return parts.every((p) => typeof p === 'string') ? parts.join('') : null
    }
    case 'TSAsExpression': case 'TSSatisfiesExpression':
      return writtenOut(node.expression, named)
    case 'ObjectExpression':
      return Object.fromEntries(node.properties.filter((p) => p.type === 'ObjectProperty' && !p.computed).map((p) => [nameOf(p.key), writtenOut(p.value, named)]))
    case 'CallExpression':
      return node.callee.property?.name === 'freeze' ? writtenOut(node.arguments[0], named) : null
    case 'Identifier':
      return named(node.name)
    case 'MemberExpression':
      return writtenOut(node.object, named)?.[node.computed ? writtenOut(node.property, named) : node.property.name] ?? null
  }
  return null
}

/** What the names at the top of a file stand for. */
export function constantsOf(ast) {
  const found = new Map()
  for (const node of ast.program.body) for (const d of (node.declaration ?? node).declarations ?? []) if (d.id.type === 'Identifier' && d.init) found.set(d.id.name, d.init)
  return found
}

/** The parts that Vue Router tells more about: `:id(\\d+)` is ":id", and `:slug(.*)*`, which stands for all that follows, is ":slug*". */
export const plainParts = (path) =>
  path.replace(/(:[\w-]+)\(((?:\\.|[^()])*)\)([*+?]?)/g, (_, name, what, many) => name + (!/^\.[*+]$/.test(what) || /[*+]/.test(many) ? many : what === '.*' || many ? '*' : '+'))

/** As it is written in the address line: without the parts that may be left out, and without names of layouts. */
function joined(parent, path) {
  const parts = (path.startsWith('/') ? path : `${parent}/${path}`).split('/')
  return `/${parts.filter((p) => p && !/^(\*\*?|\$)$/.test(p) && !p.endsWith('?') && !/^(_|\(.*\)$)/.test(p)).join('/')}`
}

/**
 * Every address that a file gives to the router. `own` are the modules that draw the page, `around` those of the routes it stands in.
 * A page that is drawn in the same file has none of its own. `isPart` tells of an address that begins in the file that takes these routes.
 * @param {(name: string) => unknown} named what a name from another file stands for
 * @returns {{ path: string, own: string[], around: string[], isPart?: true, below?: string[] }[]} one with `below` is no page: those modules have the routes below it
 */
export function routesIn(file, code, named = () => null) {
  if (!/[Rr]oute/.test(code) || !/\bpath\b|\bindex\b|createFileRoute|createLazyFileRoute/.test(code)) return []
  let ast
  try {
    ast = parseSource(code, file)
  } catch {
    return [] // The page shows what is wrong with the file.
  }
  const constants = constantsOf(ast)
  const value = (name) => (constants.has(name) ? writtenOut(constants.get(name), value) : named(name))
  /** Names of the file that bring a module: an import, or a component that loads later. */
  const brought = new Map()
  for (const node of ast.program.body) if (node.type === 'ImportDeclaration') for (const s of node.specifiers) brought.set(s.local.name, [node.source.value])
  const loads = (node, out = new Set()) => {
    if (node.type === 'CallExpression' && node.callee.type === 'Import') out.add(node.arguments[0].value)
    if (/^(Identifier|JSXIdentifier)$/.test(node.type)) for (const source of brought.get(node.name) ?? []) out.add(source)
    for (const child of children(node)) if (!isRoute(child)) loads(child, out)
    return out
  }
  for (const [name, init] of constants) if (/^(CallExpression|ArrowFunctionExpression|ConditionalExpression)$/.test(init.type) && !/[Rr]oute/.test(init.callee?.name ?? '')) brought.set(name, [...(brought.get(name) ?? []), ...loads(init)])

  const found = []
  const used = new Set()
  /** Components of the file that show nothing and only lead to another page. */
  const leading = new Set()
  for (const node of ast.program.body) {
    const d = node.declaration ?? node
    for (const [id, made] of d.type === 'FunctionDeclaration' ? [[d.id, d]] : (d.declarations ?? []).map(({ id, init }) => [id, init])) {
      const shown = /Function/.test(made?.type) ? [...elementsIn(made)] : []
      if (shown.length && shown.every((one) => GONE.test(nameOf(one.openingElement.name)))) leading.add(nameOf(id))
    }
  }
  const leaves = (node) => GONE.test(nameOf(node) ?? '') || leading.has(nameOf(node)) || [...children(node)].some((child) => !isRoute(child) && leaves(child))
  const add = (path, own, around, isPart) => found.push({ path, own: [...own].filter(Boolean), around, ...(isPart && { isPart }) })
  const at = (node) => (node.type === 'Identifier' && constants.get(node.name)) || node
  /** Another file has the pages below an address: `loadChildren: () => import('./admin.routes')`, or a list that comes from there. */
  const leave = (sources, path, around, isPart) => sources?.length && found.push({ path: path || '/', own: [], around, ...(isPart && { isPart }), below: sources })
  const visit = (node, parent, around, isPart = true) => {
    if (used.has(node)) return
    if (node.type === 'SpreadElement') return visit(at(node.argument), parent, around, isPart)
    if (isRoute(node)) {
      used.add(node)
      const written = node.type === 'JSXElement' ? attributeOf(node, 'path') : propOf(node, 'path')
      const given = writtenOut(written, value)
      const own = typeof given === 'string' ? plainParts(given) : given
      const path = typeof own === 'string' ? joined(parent, own) : parent
      const later = node.type === 'ObjectExpression' ? propOf(node, 'loadChildren') : null
      const modules = loads(node)
      const nested = node.type === 'JSXElement' ? node.children : [propOf(node, 'children')].filter(Boolean)
      const holds = later || nested.some((n) => isRoute(n) || (n.type === 'ArrayExpression' && n.elements.length) || n.type === 'Identifier')
      // A catch-all shows what is left when there is no such page.
      const isLost = /^(\*\*?|\$)$/.test(own) || (/^\/?:[\w-]+[*+]$/.test(own) && [...modules].some((one) => LOST.test(one)))
      const isRest = isPart && !(typeof own === 'string' && own.startsWith('/'))
      if ((typeof own === 'string' ? !isLost && !holds : !written && !holds && (node.type === 'JSXElement' || propOf(node, 'index'))) && !leaves(node)) add(path || '/', modules, around, isRest)
      if (later) leave([...loads(later)], path, around, isRest)
      for (const child of nested) {
        for (const e of child.elements ?? [child]) {
          const list = e?.type === 'SpreadElement' ? e.argument : e
          if (list?.type === 'Identifier' && !constants.has(list.name)) leave(brought.get(list.name), path, [...modules, ...around], isRest)
        }
        visit(at(child), path, [...modules, ...around], isRest)
      }
      return
    }
    // createFileRoute("/about")({ component: About })
    if (node.type === 'CallExpression' && /^create(Lazy)?FileRoute$/.test(node.callee.name ?? '') && node.arguments[0]?.type === 'StringLiteral') add(joined('', node.arguments[0].value), [], around)
    for (const child of children(node)) visit(child, parent, around, isPart)
  }
  // A list with a name of its own may belong inside of a route: then its addresses begin with those of the route.
  const inner = new Set()
  const look = (node) => {
    const list = node.type === 'SpreadElement' ? node.argument : isRoute(node) && node.type === 'ObjectExpression' ? propOf(node, 'children') : null
    if (list?.type === 'Identifier' && constants.has(list.name)) inner.add(constants.get(list.name))
    for (const child of children(node)) look(child)
  }
  look(ast.program)
  const holds = (node) => [...inner].some((init) => node.start <= init.start && init.end <= node.end)
  for (const node of ast.program.body) if (!holds(node)) visit(node, '', [])
  for (const init of inner) visit(init, '', [])
  return found
}
