// Adds and drops imports the way a person would: in the right group, in alphabetical order.
import MagicString from 'magic-string'
import { EditError } from './errors.js'
import { indentAt, lineStart, step } from './layout.js'
import { parts } from './names.js'
import { parseModule } from './parse.js'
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
 * @param {{ component: string, key?: string, imported?: string, importPath: string | null, local?: string, other?: string, resolved?: string[], typeOnly?: boolean, whole?: string, part?: string }[]} wanted `other` is what it goes by where its own name is taken.
 *   One with a `part` comes with all others of its family: `import * as Card` for `<Card.Header>`, where `whole` is "Card"
 * @param {Set<string>} [taken] names that mean something else here. A component called Error or Map would take the place of the built-in one this file uses
 * @returns {Map<string, string>} the local name of each, by its `key` where several have the same one
 */
export function addImports(s, mod, wanted, place, taken = new Set([...mod.names, ...used(mod.ast)])) {
  const locals = new Map()
  const hidden = hiddenAt(mod, place)
  const missing = new Map()
  const fresh = []
  const families = new Map()
  for (const { component, key: called = component, imported = component, importPath, local: own = component, other, resolved = [], typeOnly = false, whole, part } of wanted) {
    if (part && families.has(importPath)) {
      locals.set(called, `${families.get(importPath)}.${part}`)
      continue
    }
    const sources = [importPath, ...resolved]
    const alone = /^(\*|default)$/.test(imported)
    // React is the same by either of its two names.
    const same = (i) => i.imported === imported || (importPath === 'react' && alone && /^(\*|default)$/.test(i.imported))
    const known = mod.imports.find((i) => !i.meant && same(i) && sources.includes(i.source) && (typeOnly || !i.typeOnly) && !hidden(i.local))
    // Without a path the component lives in this very file.
    if (!importPath && hidden(own)) throw new EditError(`Здесь именем ${own} названо другое, и блок показал бы не то.`)
    const local = known?.local ?? (!importPath ? own : [whole ?? component, other].find((name) => name && !taken.has(name)) ?? rename(whole ?? component, taken))
    if (part) families.set(importPath, local)
    locals.set(called, part ? `${local}.${part}` : local)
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
  if (lines.length) (mod.sfc && mod.sfc.lang !== 'angular' ? addScript : addFirst)(s, mod, lines.join('\n'))
  if (mod.sfc?.lang === 'vue' && !mod.sfc.setup) tellOptions(s, mod, fresh)
  return locals
}

/** Whether the script of a component is one of TypeScript, or would be if it had any. */
export const isTyped = ({ code, sfc }) => Boolean(sfc.typed) || /^(astro|angular)$/.test(sfc.lang) || [sfc.setup, sfc.plain].some((block) => block && /\blang=["']tsx?["']/.test(code.slice(code.lastIndexOf('<script', block.start - 1), block.start)))

/** The first imports of a file that is one component go to its script. One that is all markup gets one. */
function addScript(s, mod, lines) {
  const { code, sfc } = mod
  const isSvelte = sfc.lang === 'svelte'
  // A mark of the encoding is the very first thing in a file.
  if (sfc.lang === 'astro' && !sfc.setup) return void s.prependLeft(code.startsWith('\uFEFF') ? 1 : 0, `---\n${lines}\n---\n\n`)
  // The module script of Svelte is for all copies of a component, and its markup has a script of its own.
  const block = sfc.setup ?? (isSvelte ? null : sfc.plain)
  const inner = block ? code.slice(block.start, block.end) : ''
  const indent = inner.match(/^([ \t]*)\S/m)?.[1] ?? (isSvelte ? step(code) : '')
  const said = lines.replace(/^(?=.)/gm, indent)
  if (block) return void s.appendRight(block.start, `\n${said}${inner.trim() ? '\n' : /\n[ \t]*$/.test(inner) ? '' : '\n'}`)
  const at = sfc.head ?? 0
  s.prependLeft(at, `${at ? '\n\n' : ''}<script${isSvelte ? '' : ' setup'}${isTyped(mod) ? ' lang="ts"' : ''}>\n${said}\n</script>${at ? '' : '\n\n'}`)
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

/** Markup and styles beside a script say nothing about how that one is written. */
const scriptOf = ({ code, sfc }) => (sfc && sfc.lang !== 'angular' ? [sfc.plain, sfc.setup].flatMap((block) => (block ? code.slice(block.start, block.end) : [])).join('\n') : code)
/** The quotes that a file is written with: those of its imports, or of its first string when it has none. */
export const quoteOf = (mod) => (mod.code.match(/\bfrom\s+(["'])/) ?? scriptOf(mod).match(/(["'])/))?.[1] ?? (mod.sfc ? "'" : '"')
const endOf = (mod) => ((/\bfrom\s+["']/.test(mod.code) ? /\bfrom\s+["'][^"']+["'];/ : /;[^\S\n]*$/m).test(scriptOf(mod)) ? ';' : '')

/** What is said of a line behind it stays there, and what a remark above says of the next one goes on being about that. */
const REMARK = /^[^\S\n]*(\/\/[^\r\n]*|\/\*[^\r\n]*\*\/)(?=[^\S\n]*(\n|$))/
const OF_NEXT = /^(\/\/|\/\*).*(-next-line|@ts-(ignore|expect-error)|prettier-ignore)/
function startWith(code, at) {
  const above = lineStart(code, lineStart(code, at) - 1)
  const line = code.slice(above, lineStart(code, at))
  return above < lineStart(code, at) && !code.slice(lineStart(code, at), at).trim() && OF_NEXT.test(line.trim()) ? startWith(code, above + line.search(/\S/)) : at
}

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
  const quote = quoteOf(mod)
  const names = [base, named.length && `{ ${named.map((n) => n.spec).join(', ')} }`].filter(Boolean).join(', ')
  const line = `import ${typeOnly ? 'type ' : ''}${names} from ${quote}${importPath}${quote}${endOf(mod)}`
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
  // The script of a Svelte file stands a step from the margin.
  const last = group.at(-1)
  if (next) s.appendLeft(startWith(code, next.start), `${line}\n${indentAt(code, next.start)}`)
  else s.appendRight(last.end + (code.slice(last.end).match(REMARK)?.[0].length ?? 0), `\n${indentAt(code, last.start)}${line}`)
}

const usedIn = new WeakMap()
/** Names used anywhere outside the import lines. */
export function used(ast) {
  if (usedIn.has(ast)) return usedIn.get(ast)
  const names = new Set()
  usedIn.set(ast, names)
  const visit = (node) => {
    if (node.type === 'ImportDeclaration') return
    // A class of Angular stands here as a function, and what it is told in `@Component({ … })` and by its members, `@ViewChild(Card) card`, is known from the class itself.
    if (node.whole) visit(node.whole)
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

/** What JSX itself is made with: a file may need it though nothing there speaks of it. */
const MAKERS = /^(react|preact|solid-js)(\/|$)/
/**
 * Remove imports that the drafts left without use, and pictures and components that they brought for a block that has gone since. Imports that were already unused stay.
 * @param {Set<string>} [owed] names that are there for such blocks only. What Claude has written may be needed though nothing speaks of it
 */
export function dropImports(s, mod, before, owed) {
  const { code } = mod
  const [was, now] = [used(before.ast), used(mod.ast)]
  const own = new Set(before.imports.map((i) => i.local))
  const goneOf = ({ source: { value }, specifiers }) => {
    const isNew = ({ local: { name } }) => !own.has(name) && (isPicture(value) || (!mod.sfc && owed?.has(name) && !MAKERS.test(value)))
    return specifiers.filter((x) => (was.has(x.local.name) || isNew(x)) && !now.has(x.local.name))
  }
  // The line behind the imports is theirs too, where the file had none.
  const isAll = !own.size && mod.importNodes.every((node) => node.specifiers.length && goneOf(node).length === node.specifiers.length)
  for (const node of mod.importNodes) {
    const all = node.specifiers
    const gone = goneOf(node)
    if (!gone.length) continue
    if (gone.length === all.length) {
      const from = lineStart(code, node.start)
      const rest = code.slice(node.end).match(isAll && node === mod.importNodes.at(-1) ? /^[ \t]*(\/\/.*)?(\r?\n){1,2}/ : /^[ \t]*(\/\/.*)?(\r?\n|$)/)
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

/** New code of a file without the imports that nobody in it needs any more. They go when what has come instead is there: both may stand in one line. */
export function tidied(before, code, now = parseModule(before.file, code), owed) {
  const s = new MagicString(code)
  dropImports(s, now, before, owed)
  return s.toString()
}
