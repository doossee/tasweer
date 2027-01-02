// Imports of a Dart file: adds those that new code needs, and drops those that nothing uses any more.
import path from 'node:path'
import { EditError } from '../errors.js'
import { lineStart } from '../layout.js'
import { children } from '../nodes.js'
import { written } from './lex.js'
import { isLet } from './libraries.js'
import { librariesNow } from './module.js'
import { askedOf, freeNames } from './names.js'
import { treeOf } from './uses.js'
import { isTaken } from './values.js'

/** Dart itself comes first, then packages, and the files next door last. The usual rules for its code ask for that. */
const rank = (uri) => (uri.startsWith('dart:') ? 0 : uri.startsWith('package:') ? 1 : 2)
/** What the first word of a line of imports ends with. */
const lineEnd = (code, at) => {
  const end = code.indexOf('\n', at)
  return end < 0 ? code.length : end + 1
}
export const uriOf = (node) => node.address.value

/** The quotes that a file is written with: those of its imports, or of its first string. */
export const quoteOf = (code) => code.match(/\b(?:import|export|part)\s+(["'])/)?.[1] ?? code.match(/(["'])/)?.[1] ?? "'"
/** A string of code that says these words. */
export const stringOf = (value, code) => {
  const quote = quoteOf(code)
  return quote + written(value, { raw: false, quote }) + quote
}

/**
 * How files of a project name each other: by the package that they are in, by the way from one to the other, or by the way from the top, `/pages/home.dart`.
 * @param {string[]} uris
 * @param {string} own what the first of these begins with
 * @returns {'whole' | 'near' | 'top' | null} null when none of them is of the project
 */
export function wayOf(uris, own) {
  const count = { near: 0, top: 0, whole: 0 }
  for (const uri of uris) if (uri.startsWith(own)) count.whole++; else if (!/^\w+:/.test(uri)) count[uri.startsWith('/') ? 'top' : 'near']++
  const [[way, most]] = Object.entries(count).sort(([, a], [, b]) => b - a)
  return most ? way : null
}
/** How a file names a library: a file of the same project the way it does with others, or as most of the project does. */
function addressFor(mod, uri) {
  const { root, name, way } = librariesNow()
  const own = `package:${name}/`
  if (!uri.startsWith(own) || !mod.file.startsWith('lib/')) return uri
  const file = uri.slice(own.length)
  switch (wayOf(mod.importNodes.map(uriOf), own) ?? way) {
    case 'near': return path.posix.relative(path.posix.dirname(`${root}/${mod.file}`), `${root}/lib/${file}`)
    case 'top': return `/${file}`
    default: return uri
  }
}

function lineFor(mod, uri, tail = '') {
  if (mod.unit.of) throw new EditError(`Этот файл – часть другого, ${mod.unit.of}, и импорты хранятся там. Попросите Claude.`)
  const address = addressFor(mod, uri)
  return { address, line: `import ${stringOf(address, mod.code)}${tail};` }
}
/** Puts several of them, each where it belongs. Those of a kind that the file has none of yet stand together. @param {{ address: string, line: string }[]} lines */
function putLines(s, mod, lines) {
  const isNew = ({ address }) => !mod.importNodes.some((node) => rank(uriOf(node)) === rank(address))
  for (const { address, line } of lines.filter((one) => !isNew(one))) putLine(s, mod, address, line)
  for (const nth of [0, 1, 2]) {
    const kin = lines.filter((one) => isNew(one) && rank(one.address) === nth)
    if (kin.length) putLine(s, mod, kin[0].address, kin.map((one) => one.line).join('\n'))
  }
}
/** Puts a line of imports where it belongs among the others. */
export function putLine(s, mod, address, line) {
  const { code, importNodes: nodes } = mod
  const kin = nodes.filter((node) => rank(uriOf(node)) === rank(address))
  const next = kin.find((node) => uriOf(node) > address)
  if (next) return void s.appendLeft(lineStart(code, next.start), `${line}\n`)
  if (kin.length) return void s.appendRight(kin.at(-1).end, `\n${line}`)
  const before = nodes.findLast((node) => rank(uriOf(node)) < rank(address))
  if (before) return void s.appendRight(before.end, `\n\n${line}`)
  if (nodes.length) return void s.appendLeft(lineStart(code, nodes[0].start), `${line}\n\n`)
  const top = mod.ast.list.find((node) => node.type === 'Library' || node.type === 'PartOf')
  if (top) return void s.appendRight(top.end, `\n\n${line}`)
  // A note about the whole file is set apart from the code by a blank line.
  const [note] = mod.notes
  const head = note && !code.slice(0, note.s).trim() && /^[^\S\n]*\n[^\S\n]*\n/.test(code.slice(note.e)) ? lineEnd(code, note.e) : 0
  s.appendRight(head, `${head ? '\n' : ''}${line}\n${head ? '' : '\n'}`)
}

/** The same name, or one like it that means nothing in the file yet. */
const freeName = (mod, name) => {
  const taken = new Set([...mod.names, ...freeNames(mod.ast)])
  for (let n = 0; ; n++) if (!taken.has(n ? `${name}_${n}` : name)) return n ? `${name}_${n}` : name
}

const isSame = (a, b) => a && b && a.name === b.name && a.unit.path === b.unit.path
/**
 * Whether a library has other things by names that the file takes from elsewhere: with both of them nobody could tell which is meant.
 * @param {string[]} names those of the file, and of what comes into it
 * @param {(name: string) => object | null} [coming] finds what the file does not know yet
 */
function clashes(mod, file, names, coming) {
  const { libraries } = librariesNow()
  return names.some((name) => {
    const theirs = mod.names.has(name) ? null : libraries.named(file, name)
    const own = theirs && (libraries.find(mod.unit, name) ?? coming(name))
    return Boolean(own) && !isSame(own, theirs)
  })
}

/**
 * Makes names of other libraries known in this file.
 * @param {{ component: string, importPath: string | null, isPrefix?: boolean, isLater?: boolean, isHidden?: boolean }[]} wanted `importPath` is the address of the library, and null is this very file. `isPrefix` is there for the name that a library as a whole goes by,
 *   `isLater` for one that an app loads only when it needs it, and `isHidden` for a name that means something nearer where it is going to stand
 * @param {string[]} [more] other names of the code that comes into the file, which it knows already
 * @returns {Map<string, string>} what each of them is called here
 */
export function addImports(s, mod, wanted = [], more = []) {
  const { libraries } = librariesNow()
  const { unit } = mod
  const head = libraries.headOf(unit)
  const all = () => [...freeNames(mod.ast), ...more, ...wanted.map((one) => one.component)]
  /** What one of the wanted names stands for. */
  const coming = (name) => {
    const uri = wanted.find((one) => one.component === name && !one.isPrefix)?.importPath
    return uri ? libraries.named(libraries.where(uri, unit.path), name) : null
  }
  const locals = new Map()
  const lines = new Map()
  for (const { component: name, importPath: uri, isPrefix, isLater = false, isHidden = false } of wanted) {
    locals.set(name, name)
    if (!uri) continue
    if (isPrefix) {
      const file = libraries.where(uri, unit.path)
      const known = head.imports.find((line) => line.as && libraries.fileOf(line, head.path) === file && Boolean(line.isLater) === isLater)
      const as = known?.as ?? freeName(mod, name)
      locals.set(name, as)
      if (!known) putLines(s, mod, [lineFor(mod, uri, `${isLater ? ' deferred' : ''} as ${as}`)])
      continue
    }
    const thing = libraries.named(libraries.where(uri, unit.path), name)
    const there = libraries.find(unit, name)
    const isTwofold = !mod.names.has(name) && libraries.isTwofold(unit, name)
    if (!isHidden && !isTwofold && (isSame(there, thing) || (there && !thing))) continue
    const known = head.imports.find((line) => line.as && isSame(libraries.gives({ path: head.path, imports: [line] }, name, line.as)?.thing, thing))
    if (known) {
      locals.set(name, `${known.as}.${name}`)
      continue
    }
    // Two things of one name cannot stand side by side, so one of them goes by the name of its library too.
    const isApart = isHidden || Boolean(there) || mod.names.has(name)
    const line = lines.get(uri) ?? { isApart: false, names: [] }
    lines.set(uri, { isApart: line.isApart || isApart, names: [...line.names, name] })
  }
  const added = []
  for (const [uri, { isApart, names }] of [...lines].sort(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : 1))) {
    const file = libraries.where(uri, unit.path)
    const node = mod.importNodes.find((n) => !n.as && n.only.length && libraries.where(uriOf(n), unit.path) === file)
    if (!isApart && node) {
      s.appendLeft(node.only.at(-1).end, names.map((name) => `, ${name}`).join(''))
      continue
    }
    if (!isApart) {
      added.push(lineFor(mod, uri, clashes(mod, file, all(), coming) ? ` show ${names.join(', ')}` : ''))
      continue
    }
    const as = freeName(mod, path.posix.basename(uri, '.dart').replace(/\W+/g, '_'))
    added.push(lineFor(mod, uri, ` as ${as}`))
    for (const name of names) locals.set(name, `${as}.${name}`)
  }
  putLines(s, mod, added)
  return locals
}

/** Names that say of themselves that they come from a library: those of classes, and of its constants, `kElevationToShadow`. */
export const isFromFar = (name) => /^(_?[A-Z]|k[A-Z])/.test(name)
/** Such names in a piece of code that is written here. Words in quotes are no names. */
const namesIn = (text) => new Set([...text.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''").matchAll(/(?<![\w$.])[A-Za-z_]\w*/g)].map(([name]) => name).filter(isFromFar))

/** What a piece of new code takes from libraries that this file does not have yet. */
export function lackOf(mod, text) {
  const { libraries, homes } = librariesNow()
  return [...namesIn(text)].flatMap((name) => {
    if (mod.names.has(name) || libraries.find(mod.unit, name)) return []
    const importPath = homes?.(name)
    if (!importPath) throw new EditError(`В этом файле нет ${name}, и где это взять, неизвестно.`)
    return [{ component: name, importPath }]
  })
}

/**
 * A constant that is in no class goes by its file in a look, `lib__sizes.kGap`, and so it does in the code that an edit has just written. Here it gets the name that this file has for it, and an import where it has none.
 * @param {import('magic-string').default} s
 */
export function nameConstants(s, mod) {
  if (!/\blib_\w*\.\w/.test(mod.code)) return
  const { libraries, uriOf } = librariesNow()
  const taken = new Set(mod.unit.imports.map((line) => line.as))
  /** @type {Map<string, { node: object, isHidden: boolean }[]>} */
  const found = new Map()
  const visit = (node, way) => {
    const head = node.type === 'Member' && node.value.type === 'Name' && /^lib_/.test(node.value.name) && !taken.has(node.value.name) ? node.value.name : null
    const home = head && libraries.find(mod.unit, head)
    if (head && !isTaken(head, way) && (!home || home.sort === 'file')) {
      if (!home?.fixed.has(node.name)) throw new EditError(`В проекте больше нет ${node.name}.`)
      return void found.set(head, [...(found.get(head) ?? []), { node, isHidden: isTaken(node.name, way) }])
    }
    for (const child of children(node)) visit(child, [...way, node])
  }
  visit(mod.ast, [])
  const own = new Set(libraries.libraryOf(mod.unit).map((unit) => unit.path))
  for (const [head, places] of found) {
    const { unit } = libraries.find(mod.unit, head)
    const hidden = new Set(places.flatMap(({ node, isHidden }) => (isHidden ? node.name : [])))
    if (own.has(unit.path) && hidden.size) throw new EditError(`Здесь именем ${[...hidden][0]} названо другое.`)
    const importPath = own.has(unit.path) ? null : uriOf(libraries.libraryOf(unit)[0].path)
    const locals = addImports(s, mod, [...new Set(places.map(({ node }) => node.name))].map((component) => ({ component, importPath, isHidden: hidden.has(component) })))
    for (const { node } of places) s.overwrite(node.start, node.end, locals.get(node.name))
  }
}

const signs = new WeakMap()
/** The operators in a file, each as what its class has it by: `[]` for `list[0]`. */
function signsIn(ast) {
  if (!signs.has(ast)) {
    const found = new Set()
    const visit = (node) => {
      if (node.type === 'Index') found.add('[]')
      else if (/^(Binary|Unary|Postfix|Assign)$/.test(node.type)) found.add(node.sign.replace(/^(\+\+|--)$/, (sign) => sign[0]).replace(/(?<=[^=!<>])=$/, ''))
      for (const child of children(node)) visit(child)
    }
    visit(ast)
    signs.set(ast, found)
  }
  return signs.get(ast)
}
/** Whether a file may ask for something by such a name. An operator, `Text('a') + Text('b')`, comes without a dot. */
const mayAsk = ({ code, ast }, name) => (/^\w+$/.test(name) ? new RegExp(`\\.\\s*${name}\\b`).test(code) : signsIn(ast).has(name.replace(/^unary|(?<=^\[\])=$/, '')))
/** A library whose things are used without a name: `list.firstOrNull` comes with `package:collection`. @param {object} line the import that brings it @param {{ code: string, ast: object }} mod the code that may ask for them */
export function isUsedInside(libraries, line, file, mod) {
  for (const thing of libraries.all(file)) if (isLet(line, thing.name) && thing.members?.some((name) => mayAsk(mod, name))) return true
  return false
}

/** The other files of the library that this one belongs to, as the drafts make them. What stands in one of them is known in all. */
export function besideOf({ unit }) {
  const { libraries, nowIn } = librariesNow()
  return libraries.libraryOf(unit).filter((one) => one.path !== unit.path).map((one) => nowIn?.(one) ?? { ast: treeOf(one), code: one.code })
}
/** Those that are parts of this one. They have no imports of their own, and get all that they need by those here. */
export const partsOf = (mod) => (mod.unit.parts.length ? besideOf(mod) : [])
/** Names that a file takes from others, and those that whole libraries go by in it. The lines that bring and give them, `import 'a.dart' show A`, use none themselves. */
const takenIn = ({ ast }) => new Set(freeNames({ ...ast, list: ast.list.filter(({ type }) => !/^(Import|Export)$/.test(type)) }))

/** Removes the lines that the drafts have left without use. Those that were already unused stay. */
export function dropImports(s, mod, before) {
  const { libraries } = librariesNow()
  const parts = partsOf(mod)
  // Nobody can tell what a file needs that cannot be read.
  if (parts.some(({ ast }) => !ast)) return
  const [was, now] = [before, mod].map(takenIn)
  for (const part of parts) for (const name of takenIn(part)) now.add(name)
  const [had, has] = [before, mod].map((one) => new Set(askedOf(one.ast).keys()))
  if ([...was].every((name) => now.has(name)) && [...had].every((name) => has.has(name)) && mod.importNodes.length === before.importNodes.length) return
  const old = new Set(before.importNodes.map(uriOf))
  for (const [i, node] of mod.importNodes.entries()) {
    const line = mod.unit.imports[i]
    const file = libraries.fileOf(line, mod.unit.path)
    const gives = (names) => (line.as ? names.has(line.as) : [...names].some((name) => libraries.gives({ path: mod.unit.path, imports: [line] }, name)))
    const isNew = !old.has(uriOf(node))
    if (gives(now) || !file || [mod, ...parts].some((one) => isUsedInside(libraries, line, file, one))) {
      // Of the names that a line asks for, `show A, B`, those go that the drafts have left without use.
      const isIdle = ({ name }) => !now.has(name) && (was.has(name) || isNew) && !libraries.named(file, name)?.members
      if (file && !line.as) takeNames(s, node.only, node.only.filter(isIdle))
      continue
    }
    if (!isNew && !gives(was) && !isUsedInside(libraries, line, file, before)) continue
    // Another line may give the same names, and then this one was not needed before either.
    takeLine(s, mod, node)
  }
}
/** Takes some of several names out of a list of them, each with its comma. */
function takeNames(s, all, gone) {
  if (gone.length === all.length) return
  const first = all.find((one) => !gone.includes(one))
  for (const one of gone) {
    const at = all.indexOf(one)
    if (one.start < first?.start) s.remove(one.start, all[at + 1].start)
    else s.remove(all[at - 1].end, one.end)
  }
}
/** Takes a line of imports out. */
export function takeLine(s, { code }, node) {
  const from = lineStart(code, node.start)
  const end = lineEnd(code, node.end)
  if (code.slice(from, node.start).trim() || code.slice(node.end, end).trim()) return void s.remove(node.start, node.end)
  // Of two blank lines that would meet, one stays.
  const isApart = /(^|\n)[ \t]*\r?\n$/.test(code.slice(0, from)) && /^[ \t]*\r?\n/.test(code.slice(end))
  s.remove(from, isApart ? lineEnd(code, end) : end)
}
