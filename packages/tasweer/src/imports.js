// Adds and drops imports the way a person would: in the right group, in alphabetical order.
import { EditError } from './errors.js'
import { parts } from './names.js'
import { hiddenAt } from './reach.js'

/** The order most import sorters use. */
const { compare } = new Intl.Collator('en', { caseFirst: 'upper', numeric: true })

const common = (a, b) => {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(0, i).split('/').length - 1
}

/** Another name for what comes to a file where its own is taken. A hook stays a hook. */
function rename(name, taken) {
  const next = /^use[A-Z]/.test(name) ? `useUi${name.slice(3)}` : /^[a-z]/.test(name) ? `ui${name[0].toUpperCase()}${name.slice(1)}` : `Ui${name}`
  let n = 1
  while (taken.has(n > 1 ? next + n : next)) n++
  return n > 1 ? next + n : next
}

/**
 * Make names of other files available in this module, at one place of it at least.
 * @param {{ component: string, imported?: string, importPath: string | null, local?: string, resolved?: string[], typeOnly?: boolean }[]} wanted
 * @returns {Map<string, string>} the local name of each
 */
export function addImports(s, mod, wanted, place) {
  const locals = new Map()
  const hidden = hiddenAt(mod, place)
  // A component called Error or Map would take the place of the built-in one this file uses.
  const taken = new Set([...mod.names, ...used(mod.ast)])
  const missing = new Map()
  for (const { component, imported = component, importPath, local: own = component, resolved = [], typeOnly = false } of wanted) {
    const sources = [importPath, ...resolved]
    const alone = /^(\*|default)$/.test(imported)
    // React is the same by either of its two names.
    const same = (i) => i.imported === imported || (importPath === 'react' && alone && /^(\*|default)$/.test(i.imported))
    const known = mod.imports.find((i) => same(i) && sources.includes(i.source) && (typeOnly || !i.typeOnly) && !hidden(i.local))
    // Without a path the component lives in this very file.
    if (!importPath && hidden(own)) throw new EditError(`Блок использует ${own}, а в этом месте так называется другое.`)
    const local = known?.local ?? (!importPath ? own : taken.has(component) ? rename(component, taken) : component)
    locals.set(component, local)
    if (known || !importPath) continue
    taken.add(local)
    // A line of types takes either such a name or a list of them.
    const key = `${importPath} ${typeOnly} ${typeOnly && alone ? local : ''}`
    const from = missing.get(key) ?? { importPath, typeOnly, named: [], sources }
    if (imported === '*') from.base = `* as ${local}`
    else if (imported === 'default') from.base = local
    else from.named.push({ name: imported, spec: local === imported ? local : `${imported} as ${local}` })
    missing.set(key, from)
  }
  for (const from of [...missing.values()].sort((a, b) => compare(a.importPath, b.importPath))) addLine(s, mod, from)
  return locals
}

function addLine(s, mod, { importPath, typeOnly, base, named, sources }) {
  const { code, importNodes: nodes } = mod
  named.sort((a, b) => compare(a.name, b.name))
  const host = !base && nodes.find((n) => sources.includes(n.source.value) && (n.importKind === 'type') === typeOnly && n.specifiers.some((x) => x.type === 'ImportSpecifier'))
  if (host) {
    const present = host.specifiers.filter((x) => x.type === 'ImportSpecifier')
    for (const { name, spec } of named) {
      const next = present.find((x) => compare(x.imported.name, name) > 0)
      next ? s.appendLeft(next.start, `${spec}, `) : s.appendLeft(present.at(-1).end, `, ${spec}`)
    }
    return
  }
  const quote = /from\s+'/.test(code) ? "'" : '"'
  const semi = /from\s+["'][^"']+["'];/.test(code) ? ';' : ''
  const names = [base, named.length && `{ ${named.map((n) => n.spec).join(', ')} }`].filter(Boolean).join(', ')
  const line = `import ${typeOnly ? 'type ' : ''}${names} from ${quote}${importPath}${quote}${semi}`
  if (!nodes.length) {
    // Directives such as "use client" stay on top.
    const top = mod.ast.program.directives.at(-1)
    return void (top ? s.appendRight(top.end, `\n\n${line}`) : s.prepend(`${line}\n\n`))
  }
  const kin = (n) => (n.source.value.startsWith('.') === importPath.startsWith('.') ? common(n.source.value, importPath) + 1 : 0)
  const best = Math.max(...nodes.map(kin))
  // Closest relatives; of several groups set apart by blank lines, the last one.
  const relatives = nodes.filter((n) => kin(n) === best)
  let group = relatives
  relatives.forEach((n, i) => {
    if (i && /\n[ \t]*\n/.test(code.slice(relatives[i - 1].end, n.start))) group = relatives.slice(i)
  })
  const next = best > 0 && group.find((n) => compare(n.source.value, importPath) > 0)
  if (next) s.appendLeft(next.start, `${line}\n`)
  else s.appendRight(group.at(-1).end, `\n${line}`)
}

/** Names used anywhere outside the import lines. */
function used(ast) {
  const names = new Set()
  const visit = (node) => {
    if (node.type === 'ImportDeclaration') return
    // <time> is a tag, and <time.Zone> begins with a name of the code.
    const { name } = node.type === 'JSXMemberExpression' ? node.object : node
    if (node.type === 'Identifier' || node.type === 'JSXMemberExpression' || (node.type === 'JSXIdentifier' && /^[A-Z]/.test(name))) names.add(name)
    for (const child of parts(node)) visit(child)
  }
  visit(ast.program)
  return names
}

/** Remove imports that the drafts left without use. Imports that were already unused stay. */
export function dropImports(s, mod, before) {
  const [was, now] = [used(before.ast), used(mod.ast)]
  const gone = (x) => was.has(x.local.name) && !now.has(x.local.name)
  for (const node of mod.importNodes) {
    const keep = node.specifiers.filter((x) => !gone(x))
    if (keep.length === node.specifiers.length) continue
    if (!keep.length) {
      const end = mod.code.indexOf('\n', node.end)
      s.remove(node.start, end < 0 ? node.end : end + 1)
      continue
    }
    const named = keep.filter((x) => x.type === 'ImportSpecifier').map((x) => mod.code.slice(x.start, x.end))
    const other = keep.filter((x) => x.type !== 'ImportSpecifier').map((x) => mod.code.slice(x.start, x.end))
    if (named.length) other.push(`{ ${named.join(', ')} }`)
    const head = mod.code.slice(node.start).match(/^import\s+(type\s+)?/)[0]
    s.overwrite(node.start + head.length, mod.code.lastIndexOf('from', node.source.start), `${other.join(', ')} `)
  }
}
