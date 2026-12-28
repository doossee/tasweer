// Which names a piece of markup needs from the code around it.
import { children } from './parse.js'

const BROWSER = new Set([
  'undefined', 'NaN', 'Infinity', 'globalThis', 'window', 'document', 'location', 'navigator', 'history', 'localStorage', 'sessionStorage',
  'console', 'fetch', 'alert', 'confirm', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'crypto', 'performance', 'process', 'React', 'JSX',
  ...Object.getOwnPropertyNames(globalThis),
])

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

/** Names used in `node` and not made in it. */
export function freeNames(node) {
  const free = new Set()
  const visit = (n, bound) => {
    if (/^TS/.test(n.type) && !/Expression$/.test(n.type)) {
      if (n.type === 'TSTypeReference' && n.typeName.name && !bound.has(n.typeName.name)) free.add(n.typeName.name)
      return
    }
    if (n.type === 'Identifier') return void (bound.has(n.name) || free.add(n.name))
    if (n.type === 'JSXOpeningElement' || n.type === 'JSXClosingElement') {
      let name = n.name
      const member = name.type === 'JSXMemberExpression'
      while (name.type === 'JSXMemberExpression') name = name.object
      if (name.type === 'JSXIdentifier' && (member || /^[A-Z]/.test(name.name)) && !bound.has(name.name)) free.add(name.name)
      for (const a of n.attributes ?? []) visit(a, bound)
      return
    }
    if (n.type === 'JSXAttribute') return void (n.value && visit(n.value, bound))
    if (n.type === 'MemberExpression' || n.type === 'OptionalMemberExpression') {
      visit(n.object, bound)
      if (n.computed) visit(n.property, bound)
      return
    }
    if (n.type === 'ObjectProperty') {
      if (n.computed) visit(n.key, bound)
      return visit(n.value, bound)
    }
    let inner = bound
    if (/Function|BlockStatement/.test(n.type)) {
      inner = new Set(bound)
      for (const p of n.params ?? []) bind(p, inner)
      if (n.id) inner.add(n.id.name)
      for (const s of n.body?.body ?? (Array.isArray(n.body) ? n.body : [])) {
        for (const d of s.declarations ?? []) bind(d.id, inner)
        if (s.id) inner.add(s.id.name)
      }
      for (const p of n.params ?? []) if (p.type === 'AssignmentPattern') visit(p.right, inner)
      return void (Array.isArray(n.body) ? n.body.forEach((s) => visit(s, inner)) : visit(n.body, inner))
    }
    if (n.type === 'VariableDeclarator') return void (n.init && visit(n.init, bound))
    for (const child of children(n)) visit(child, inner)
  }
  visit(node, new Set())
  return [...free].filter((name) => !BROWSER.has(name) || name === 'React')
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
