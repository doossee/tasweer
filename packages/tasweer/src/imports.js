// Adds and drops imports the way a person would: in the right group, in alphabetical order.
import { EditError } from './errors.js'
import { lineStart } from './layout.js'
import { parts } from './names.js'
import { hiddenAt } from './reach.js'
import { isPicture } from './sources.js'

/** The order most import sorters use. */
const { compare } = new Intl.Collator('en', { caseFirst: 'upper', numeric: true })

const common = (a, b) => {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(0, i).split('/').length - 1
}

/** Packages come first, and the files next door last. */
const rank = (importPath) => (importPath.startsWith('.') ? 2 : /^[@~]\//.test(importPath) ? 1 : 0)

/** Another name for what comes to a file where its own is taken. A hook stays a hook. */
function rename(name, taken) {
  const next = /^use[A-Z]/.test(name) ? `useUi${name.slice(3)}` : /^[a-z]/.test(name) ? `ui${name[0].toUpperCase()}${name.slice(1)}` : `Ui${name}`
  let n = 1
  while (taken.has(n > 1 ? next + n : next)) n++
  return n > 1 ? next + n : next
}

/**
 * Make names of other files available in this module, at one place of it at least.
 * @param {{ component: string, imported?: string, importPath: string | null, local?: string, other?: string, resolved?: string[], typeOnly?: boolean }[]} wanted `other` is what it goes by where its own name is taken
 * @param {Set<string>} [taken] names that mean something else here. A component called Error or Map would take the place of the built-in one this file uses
 * @returns {Map<string, string>} the local name of each
 */
export function addImports(s, mod, wanted, place, taken = new Set([...mod.names, ...used(mod.ast)])) {
  const locals = new Map()
  const hidden = hiddenAt(mod, place)
  const missing = new Map()
  const fresh = []
  for (const { component, imported = component, importPath, local: own = component, other, resolved = [], typeOnly = false } of wanted) {
    const sources = [importPath, ...resolved]
    const alone = /^(\*|default)$/.test(imported)
    // React is the same by either of its two names.
    const same = (i) => i.imported === imported || (importPath === 'react' && alone && /^(\*|default)$/.test(i.imported))
    const known = mod.imports.find((i) => same(i) && sources.includes(i.source) && (typeOnly || !i.typeOnly) && !hidden(i.local))
    // Without a path the component lives in this very file.
    if (!importPath && hidden(own)) throw new EditError(`Блок использует ${own}, а в этом месте так называется другое.`)
    const local = known?.local ?? (!importPath ? own : [component, other].find((name) => name && !taken.has(name)) ?? rename(component, taken))
    locals.set(component, local)
    if (known || !importPath) continue
    taken.add(local)
    if (!typeOnly) fresh.push(local)
    // A line of types takes either such a name or a list of them.
    const key = `${importPath} ${typeOnly} ${typeOnly && alone ? local : ''}`
    const from = missing.get(key) ?? { importPath, typeOnly, named: [], sources }
    if (imported === '*') from.base = `* as ${local}`
    else if (imported === 'default') from.base = local
    else from.named.push({ name: imported, spec: local === imported ? local : `${imported} as ${local}` })
    missing.set(key, from)
  }
  const lines = [...missing.values()].sort((a, b) => rank(a.importPath) - rank(b.importPath) || compare(a.importPath, b.importPath)).map((from) => addLine(s, mod, from)).filter(Boolean)
  if (lines.length) (mod.sfc ? addScript : addFirst)(s, mod, lines.join('\n'))
  if (mod.sfc && !mod.sfc.setup) tellOptions(s, mod, fresh)
  return locals
}

/** The first imports of a Vue file go to its script. A file that is all template gets one. */
function addScript(s, { code, sfc }, lines) {
  const block = sfc.setup ?? sfc.plain
  if (!block) return void s.prependLeft(0, `<script setup>\n${lines}\n</script>\n\n`)
  s.appendRight(block.start, `\n${lines}${code.slice(block.start, block.end).trim() ? '\n' : ''}`)
}
/** Without `setup` a template knows only what the component names itself: `components: { Card }`. */
function tellOptions(s, { code, sfc }, names) {
  if (!names.length || !sfc.plain) return
  if (!sfc.options || names.some((name) => !/^[A-Z]/.test(name))) throw new EditError('Скрипт этого файла написан в старом виде Vue, и сюда это не поставить. Попросите Claude.')
  const known = sfc.options.properties.find((p) => (p.key?.name ?? p.key?.value) === 'components')
  if (known && known.value?.type !== 'ObjectExpression') throw new EditError('Список компонентов этого файла собирается в коде. Попросите Claude.')
  const last = known?.value.properties.at(-1)
  if (last) return void s.appendLeft(last.end, `, ${names.join(', ')}`)
  if (known) return void s.appendLeft(known.value.start + 1, ` ${names.join(', ')} `)
  const [first] = sfc.options.properties
  const gap = first ? code.slice(sfc.options.start + 1, first.start) : ' '
  s.appendLeft(sfc.options.start + 1, `${gap}components: { ${names.join(', ')} }${first ? ',' : ' '}`)
}

/** What has to stay above everything: `#!`, "use client", notes for tools and the license. */
const HEAD = /@ts-|@jsx|eslint|prettier|@license|copyright/i
/** Puts the first imports into a file that had none. */
function addFirst(s, { code, ast: { program } }, lines) {
  const isApart = ({ end }) => /^[^\S\n]*\n[^\S\n]*\n/.test(code.slice(end))
  const notes = (program.body[0]?.leadingComments ?? []).filter((c) => HEAD.test(c.value) || isApart(c))
  const top = [program.interpreter, program.directives.at(-1), notes.at(-1)].filter(Boolean).sort((a, b) => b.end - a.end)[0]
  if (top) s.appendRight(top.end, isApart(top) ? `\n\n${lines}` : `\n${lines}\n`)
  // A mark of the encoding is the very first thing in a file.
  else s.appendRight(code.startsWith('\uFEFF') ? 1 : 0, `${lines}\n\n`)
}

/** The quotes that a file is written with: those of its imports, or of its first string when it has none. Those of a Vue template say nothing about its script. */
export const quoteOf = (code) => (code.match(/\bfrom\s+(["'])/) ?? (/^<template\b/m.test(code) ? "''" : code).match(/(["'])/))?.[1] ?? '"'
const endOf = (code) => ((/\bfrom\s+["']/.test(code) ? /\bfrom\s+["'][^"']+["'];/ : /;[^\S\n]*$/m).test(code) ? ';' : '')

/** Adds to a line of imports, or makes a new one. Returns it when there is no other to put it next to. */
function addLine(s, mod, { importPath, typeOnly, base, named, sources }) {
  const { code, importNodes: nodes } = mod
  named.sort((a, b) => compare(a.name, b.name))
  const host = !base && nodes.find((n) => sources.includes(n.source.value) && (n.importKind === 'type') === typeOnly && n.specifiers.some((x) => x.type === 'ImportSpecifier'))
  if (host) {
    const present = host.specifiers.filter((x) => x.type === 'ImportSpecifier')
    // Where each name has a line of its own, a new one gets one too.
    const [indent, ...others] = present.map((x) => code.slice(lineStart(code, x.start), x.start))
    const gap = [indent, ...others].every((before) => !before.trim()) ? `,\n${indent}` : ', '
    for (const { name, spec } of named) {
      const next = present.find((x) => compare(x.imported.name, name) > 0)
      next ? s.appendLeft(next.start, `${spec}${gap}`) : s.appendLeft(present.at(-1).end, `${gap}${spec}`)
    }
    return
  }
  const quote = quoteOf(code)
  const names = [base, named.length && `{ ${named.map((n) => n.spec).join(', ')} }`].filter(Boolean).join(', ')
  const line = `import ${typeOnly ? 'type ' : ''}${names} from ${quote}${importPath}${quote}${endOf(code)}`
  if (!nodes.length) return line
  const kin = (n) => (n.source.value.startsWith('.') === importPath.startsWith('.') ? common(n.source.value, importPath) + 1 : 0)
  const best = Math.max(...nodes.map(kin))
  // Closest relatives; of several groups set apart by blank lines, the last one.
  const relatives = nodes.filter((n) => kin(n) === best)
  let group = relatives
  relatives.forEach((n, i) => {
    if (i && /\n[ \t]*\r?\n/.test(code.slice(relatives[i - 1].end, n.start))) group = relatives.slice(i)
  })
  const next = best > 0 && group.find((n) => compare(n.source.value, importPath) > 0)
  if (next) s.appendLeft(next.start, `${line}\n`)
  else s.appendRight(group.at(-1).end, `\n${line}`)
}

const usedIn = new WeakMap()
/** Names used anywhere outside the import lines. */
function used(ast) {
  if (usedIn.has(ast)) return usedIn.get(ast)
  const names = new Set()
  usedIn.set(ast, names)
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

/** Cuts one name out of a list, with its line when it has one of its own. */
function cutName(s, code, list, gone, x) {
  const from = lineStart(code, x.start)
  const rest = code.slice(x.end).match(/^[ \t]*,?[ \t]*(\/\/.*)?\r?\n/)
  if (rest && !code.slice(from, x.start).trim()) return s.remove(from, x.end + rest[0].length)
  const next = list.slice(list.indexOf(x) + 1).find((y) => !gone.includes(y))
  s.remove(next ? x.start : list.findLast((y) => !gone.includes(y)).end, next ? next.start : x.end)
}

/** Remove imports that the drafts left without use, and pictures that they brought for a block that has gone since. Imports that were already unused stay. */
export function dropImports(s, mod, before) {
  const { code } = mod
  const [was, now] = [used(before.ast), used(mod.ast)]
  const own = new Set(before.imports.map((i) => i.local))
  for (const node of mod.importNodes) {
    const all = node.specifiers
    const isNew = (x) => !own.has(x.local.name) && isPicture(node.source.value)
    const gone = all.filter((x) => (was.has(x.local.name) || isNew(x)) && !now.has(x.local.name))
    if (!gone.length) continue
    if (gone.length === all.length) {
      const from = lineStart(code, node.start)
      const rest = code.slice(node.end).match(/^[ \t]*(\/\/.*)?(\r?\n|$)/)
      // Other code on the same line stays.
      if (rest && !code.slice(from, node.start).trim()) s.remove(from, node.end + rest[0].length)
      else s.remove(node.start, node.end + code.slice(node.end).match(/^[ \t]*/)[0].length)
      continue
    }
    const named = all.filter((x) => x.type === 'ImportSpecifier')
    const other = all.filter((x) => x.type !== 'ImportSpecifier')
    if (named.length && named.every((x) => gone.includes(x))) s.remove(other.at(-1).end, code.indexOf('}', named.at(-1).end) + 1)
    else for (const x of named) if (gone.includes(x)) cutName(s, code, named, gone, x)
    if (named.length && gone.includes(other[0])) s.remove(other[0].start, code.indexOf('{', other[0].end))
    else for (const x of other) if (gone.includes(x)) cutName(s, code, other, gone, x)
  }
}
