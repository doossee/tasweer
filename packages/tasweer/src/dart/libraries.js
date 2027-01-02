// What the Dart files of a project can take from each other and from packages: classes with all that they can be told, choices and constants.
import path from 'node:path'
import { askedAs, comesTo, membersOf } from './names.js'
import { read } from './syntax.js'

/**
 * @typedef {{ name: string, prefix: string | null, args: Kind[], maybe: boolean, makes?: boolean, gives?: boolean, takes?: { name: string | null, kind: Kind | null }[] }} Kind the type of a value. `makes` is set for a function, and then the name is that of what it gives,
 *   `gives` tells whether that may be nothing, and `takes` is what the function is told, with null for the name of what is told by its place
 * @typedef {{ name: string, inside?: string, named: boolean, required: boolean, kind: Kind | null, value: string | null, note?: string, fields?: string[], goes?: Goes[] }} Told what a constructor is told. `inside` is what its class calls that, where it
 *   is not the same, `fields` are those where the thing keeps it just as it is, and `goes` tells where else that is done
 * @typedef {{ to?: Kind, isOwn?: boolean, way: string, as: string | number }} Goes what a constructor is told goes on to another one, and there it is told `as` this, or as the nth of those without a name. That one is of the class before it, of another class
 *   that it stands for, or `isOwn`
 * @typedef {{ name: string, isConst: boolean, told: Told[], hands?: string, asks?: string[], isFree?: boolean, to?: { kind: Kind, way: string } }} Way one way to make a thing. The usual one has the name '', `hands` is what it tells the class before:
 *   `super(code, fontFamily: 'Lucide')`, and `asks` is what has to be so with what it is told: `assert(text != null || icon != null)`. A factory `isFree` to give whatever it likes, or stands for a constructor of another class: `factory Product(…) = _Product;`
 * @typedef {{
 *   sort: 'class' | 'enum' | 'extension' | 'function' | 'value' | 'type' | 'file', name: string, unit: Unit, parent?: Kind | null, also?: Kind[], isAbstract?: boolean, ways?: Map<string, Way>,
 *   values?: string[], fixed?: Map<string, { kind: Kind | null, value: string | null, isConst: boolean }>, kind?: Kind | null, value?: string | null, isConst?: boolean, note?: string,
 *   members?: string[], on?: Kind | null, says?: Map<string, Said>, fields?: Map<string, { kind: Kind }>, isAdded?: boolean, of?: Kind | null, gives?: Map<string, { told: Told[], body: string }>, styles?: Map<string, Told[]>, told?: Told[],
 * }} Thing `also` are the classes that one says it is as well, `fixed` is what a class has for all of its things together, `values` the choices of an enum, `members` what an extension adds to the things that it is `on`, and `says` those of them that only stand for something else.
 *   `fields` are what each thing of a class has for others, `isAdded` is set for what an app adds to its theme, `class Palette extends ThemeExtension<Palette>`, and `of` is what `Palette.of(context)` gives. `gives` are functions that give an icon, `PhosphorIcons.house()`,
 *   and `styles` those that give a style of text, `GoogleFonts.inter(fontSize: 16)`, by what they are told. A function of a file that gives one has that in `told`
 * @typedef {{ kind: Kind | null, value: string }} Said
 * @typedef {{ uri: string, as: string | null, isLater?: boolean, only: string[] | null, but: string[] }} Brought a line that brings names from another file. One that `isLater` gives them only when the app asks for them
 * @typedef {{ path: string, code: string, imports: Brought[], exports: Brought[], parts: string[], of: string | null, things: Map<string, Thing>, language?: string }} Unit one file, with the version of Dart if it names one itself
 */

/**
 * The type that is written there.
 * @returns {Kind | null}
 */
export function kindOf(type) {
  if (!type) return null
  if (type.type === 'Shape') return { ...(kindOf(type.returns) ?? { name: 'dynamic', prefix: null, args: [] }), maybe: type.maybe, makes: true, gives: type.returns?.maybe ?? false, takes: (type.params?.list ?? []).map((p) => ({ name: p.named ? p.name : null, kind: kindOf(p.of) })) }
  if (type.type !== 'Type') return null
  return { name: type.name, prefix: type.prefix, args: type.args?.list.map(kindOf).filter(Boolean) ?? [], maybe: type.maybe }
}
const sliceOf = (code, node) => (node ? code.slice(node.start, node.end) : null)

/** What is written about a thing above it: the first sentence of `/// …`. */
function noteAbove(code, start) {
  const lines = []
  for (let at = code.lastIndexOf('\n', start - 1); at > 0; ) {
    const from = code.lastIndexOf('\n', at - 1)
    const line = code.slice(from + 1, at).trim()
    at = from
    if (line.startsWith('///')) lines.unshift(line.slice(3).trim())
    else if (!line.startsWith('@')) break
  }
  const said = lines.slice(0, lines.includes('') ? lines.indexOf('') : undefined).join(' ').replace(/\[([\w.]+)\]/g, '$1')
  return said || undefined
}

/** What a constructor is told. `this.title` has the type of the field, and `super.key` that of the same thing in the class before. */
function toldBy(params, fields, code, kept = new Map()) {
  return params.list.map((p) => ({
    name: askedAs(p), ...(askedAs(p) !== p.name && { inside: p.name }), named: p.named, required: !p.optional, kind: kindOf(p.of) ?? (p.from === 'this' ? (fields.get(p.name)?.kind ?? null) : null),
    value: sliceOf(code, p.value), ...(p.from === 'super' && { above: true }), note: noteAbove(code, p.start) ?? fields.get(p.name)?.note, ...kept.get(p),
  }))
}
/** Which of these a piece of code hands on as it is, `title` or `title ?? ''`. */
const handedOn = (params, value) => {
  const e = value?.type === 'Binary' && value.sign === '??' ? value.left : value
  return e?.type === 'Name' ? params.find((p) => p.name === e.name && !p.from) : undefined
}
/** The constructor that a factory stands for. `= Card.small` looks like a class of a library that goes by the name of Card. */
function standsFor({ to, toWay }) {
  if (!to) return null
  const isWay = /^_*[A-Z]/.test(to.prefix ?? '')
  return { kind: { ...kindOf(to), ...(isWay && { name: to.prefix, prefix: null }) }, way: isWay ? to.name : (toWay ?? '') }
}
/**
 * Where a thing keeps what a constructor is told: in fields of its own, `this.title` or `: _title = title`, or wherever the one keeps it that it is handed on to.
 * @returns {Map<object, { fields?: string[], goes?: Goes[] }>}
 */
function keptBy({ params: { list }, starts = [], ...way }) {
  const kept = new Map()
  const add = (p, sort, one) => p && kept.set(p, { ...kept.get(p), [sort]: [...(kept.get(p)?.[sort] ?? []), one] })
  const nthOf = (one, all, isNamed) => all.filter((other) => !isNamed(other)).indexOf(one)
  const asOf = (p, all) => (p.named ? askedAs(p) : nthOf(p, all, ({ named }) => named))
  const other = standsFor(way)
  if (other) {
    for (const p of list) add(p, 'goes', { to: other.kind, way: other.way, as: asOf(p, list) })
    return kept
  }
  const call = starts.map(({ value }) => value).find((value) => value?.type === 'Call' && /^(This|Super)$/.test((value.callee.value ?? value.callee).type))
  const goal = { ...((call?.callee.value ?? call?.callee)?.type === 'This' && { isOwn: true }), way: call?.callee.type === 'Member' ? call.callee.name : '' }
  const above = list.filter(({ from }) => from === 'super')
  for (const p of list) if (p.from === 'this' || p.field) add(p, 'fields', p.name)
  for (const p of above) add(p, 'goes', { ...goal, as: asOf(p, above) })
  for (const { value } of starts) if (value?.type === 'Assign') add(handedOn(list, value.right), 'fields', value.left.name)
  const all = call?.args.list ?? []
  for (const arg of all) add(handedOn(list, arg.value), 'goes', { ...goal, as: arg.name ?? nthOf(arg, all, ({ name }) => name) })
  return kept
}

const styles = new Map()
/** The same for a function that gives a style of text. A library of fonts has a thousand of them, and all are told the same. */
function toldOfStyle({ params, body }, code) {
  const text = sliceOf(code, params)
  if (!styles.has(text)) {
    if (styles.size > 500) styles.clear()
    styles.set(text, toldBy(params, new Map(), code))
  }
  const told = styles.get(text)
  // Flutter counts the height of a line in sizes of the letters, and some functions are told it in pixels.
  const line = told.find((one) => /^line_?height$/i.test(one.name))?.name
  return !line || new RegExp(`\\bheight:\\s*${line}\\s*(?:[,)]|\\?\\?)`).test(sliceOf(code, body) ?? '') ? told : told.filter((one) => one.name !== line)
}
const isStyle = (type) => type?.name === 'TextStyle' && !type.maybe

/** What a constructor says to the class before. */
const handedBy = ({ starts }) => starts.find(({ value }) => value?.type === 'Call' && [value.callee.type, value.callee.value?.type].includes('Super'))?.value

const codes = new WeakMap()
/** The code of a thing of another file, read anew: only its name is kept, and what it can be told. */
const codeOf = (thing, type) => {
  if (!codes.has(thing)) codes.set(thing, read(thing.unit.code).file.list.find((line) => line.type === type && line.name === thing.name) ?? null)
  return codes.get(thing)
}
export const functionOf = (thing) => codeOf(thing, 'NamedFunction')
/** The letters that a class has for types that only whoever makes one knows: `T` of `Pick<T>`. */
export const lettersOf = (thing) => codeOf(thing, 'Class')?.makes?.list.map(({ name }) => name) ?? []
/** What a letter of a class has to be at least: `Enum` for `T extends Enum`. */
export const leastOf = (thing, letter) => kindOf(codeOf(thing, 'Class')?.makes?.list.find(({ name }) => name === letter)?.bound)
/** A function that a class has for everybody, `Toast.show(…)`, or one that each of its things has. */
export const methodOf = (thing, name, isShared = true) => codeOf(thing, 'Class')?.list.find((line) => line.type === 'Method' && line.name === name && line.words.has('static') === isShared) ?? null

/**
 * What each thing of a class keeps, also what it has for nobody else, without what the class before has.
 * @returns {{ name: string, value: string | null, isFinal: boolean, isLate: boolean }[]} `value` is what such a field begins with
 */
export function keptIn(thing) {
  const { code } = thing.unit
  const { list = [], params } = codeOf(thing, 'Class') ?? {}
  return [
    ...(params?.list.filter((p) => p.field).map(({ name }) => ({ name, value: null, isFinal: true, isLate: false })) ?? []),
    ...list.flatMap(({ type, words, list }) => (type === 'Field' && !words.has('static') ? list.map(({ name, value }) => ({ name, value: sliceOf(code, value), isFinal: words.has('final'), isLate: words.has('late') })) : [])),
  ]
}

/**
 * What one of the constructors of a class puts into the fields by itself, `: _type = _kMode`.
 * @returns {Map<string, string>}
 */
export function setBy(thing, way) {
  const { starts = [] } = codeOf(thing, 'Class')?.list.find((line) => line.type === 'Constructor' && (line.name ?? '') === way) ?? {}
  return new Map(starts.flatMap(({ value }) => (value?.type === 'Assign' ? [[value.left.name, sliceOf(thing.unit.code, value.right)]] : [])))
}

/** The code of Flutter itself. Newer apps take Material from a package of its own, which has its version in its name. */
export const OF_FLUTTER = /\/(packages\/flutter|(material|cupertino)_ui(-[\w.+-]+)?)\/lib\//

function classOf(node, code, unit) {
  const fields = new Map()
  /** What others may ask of a thing of this class, without what they should not ask any more. */
  const open = new Map()
  const fixed = new Map()
  const says = new Map()
  const gives = new Map()
  const styled = new Map()
  const show = (m, name, type) => type && !name.startsWith('_') && !m.words.has('static') && !m.notes?.some((note) => /^deprecated$/i.test(note.name)) && open.set(name, { kind: kindOf(type) })
  for (const m of node.list) {
    if (m.type === 'Method' && isStyle(m.returns) && m.words.has('static') === (node.kind !== 'extension')) styled.set(m.name, toldOfStyle(m, code))
    if (m.type === 'Getter') show(m, m.name, m.returns)
    if (m.type === 'Method' && m.words.has('static') && /Icon/.test(m.returns?.name) && m.params.list.every((p) => p.optional)) gives.set(m.name, { told: toldBy(m.params, fields, code), body: sliceOf(code, m.body) })
    const given = m.type === 'Getter' ? comesTo(m.body) : null
    if (given) (m.words.has('static') ? fixed : says).set(m.name, { kind: kindOf(m.returns), value: sliceOf(code, given), ...(m.words.has('static') && { isConst: false }) })
    if (m.type !== 'Field') continue
    const kind = kindOf(m.of)
    for (const { name, value } of m.list) {
      show(m, name, m.of)
      if (m.words.has('static')) fixed.set(name, { kind, value: sliceOf(code, value), isConst: m.words.has('const') })
      else fields.set(name, { kind, note: noteAbove(code, m.start) })
    }
  }
  const ways = new Map()
  const add = (name, isConst, way) => {
    const { params, starts = [] } = way
    const [hands, to] = [way.type === 'Constructor' && handedBy(way), standsFor(way)]
    const asks = starts.filter((one) => one.type === 'Assert').map((one) => sliceOf(code, one.list[0].value))
    ways.set(name, { name, isConst, told: toldBy(params, fields, code, keptBy(way)), ...(hands && { hands: sliceOf(code, hands) }), ...(asks.length && { asks }), ...(to ? { to } : way.words?.has('factory') && { isFree: true }) })
  }
  if (node.params) add('', node.words.has('const'), { params: node.params, starts: node.list.find((m) => m.primary)?.starts })
  for (const m of node.list) if (m.type === 'Constructor' && !m.primary) add(m.name ?? '', m.words.has('const'), m)
  if (!ways.size && node.kind === 'class') add('', false, { params: { list: [] } })
  // `static Palette of(BuildContext context)`.
  const of = node.list.find((m) => m.type === 'Method' && m.name === 'of' && m.words.has('static') && /^BuildContext$/.test(m.params.list[0]?.of?.name ?? 'BuildContext') && m.params.list.filter((p) => !p.optional).length === 1)
  const also = [...node.mixed, ...node.keeps].map(kindOf).filter(Boolean)
  return {
    sort: node.kind === 'enum' ? 'enum' : node.kind === 'extension' ? 'extension' : 'class', name: node.name, unit, parent: kindOf(node.parent), ...(also.length && { also }), isAbstract: node.words.has('abstract') || node.words.has('sealed'),
    ways, fixed, note: noteAbove(code, node.start), ...(node.kind === 'enum' && { values: node.constants.map(({ name }) => name) }), ...(node.kind === 'extension' && { members: membersOf(node), on: kindOf(node.on[0]), says }), ...(node.kind === 'class' && open.size && !OF_FLUTTER.test(unit.path) && { fields: open }),
    ...(node.parent?.name === 'ThemeExtension' && { isAdded: true }), ...(of && { of: kindOf(of.returns) }), ...(gives.size && { gives }), ...(styled.size && { styles: styled }),
  }
}

const broughtBy = (line) => ({ uri: line.address.value, as: line.as?.name ?? line.as ?? null, ...(line.isLater && { isLater: true }), only: line.only.length ? line.only.map(({ name }) => name) : null, but: line.but.map(({ name }) => name) })

/** What one file has, without the rest of its code. */
export function unitOf(file, code, tree = read(code).file) {
  /** @type {Unit} */
  const unit = { path: file, code, imports: [], exports: [], parts: [], of: null, things: new Map() }
  const [, language] = /^\/\/ *@dart *= *(\d+\.\d+)/m.exec(code.slice(0, tree.list[0]?.start ?? 0)) ?? []
  if (language) unit.language = language
  // An extension without a name works only in its own file.
  const add = (thing) => unit.things.set(thing.name ?? `_${unit.things.size}`, { ...thing, unit })
  for (const line of tree.list) {
    if (line.type === 'Import') unit.imports.push(broughtBy(line))
    else if (line.type === 'Export') unit.exports.push(broughtBy(line))
    else if (line.type === 'Part') unit.parts.push(line.address.value)
    else if (line.type === 'PartOf') unit.of = line.address?.value ?? line.name
    else if (line.type === 'Class') add(classOf(line, code, unit))
    else if (line.type === 'Alias') add({ sort: 'type', name: line.name, kind: kindOf(line.of) })
    else if (line.type === 'NamedFunction') add({ sort: 'function', name: line.name, kind: kindOf(line.returns), note: noteAbove(code, line.start), ...(isStyle(line.returns) && { told: toldOfStyle(line, code) }) })
    else if (line.type === 'Getter') add({ sort: 'value', name: line.name, kind: kindOf(line.returns), value: sliceOf(code, comesTo(line.body)), isConst: false })
    else if (line.type === 'Field') for (const { name, value } of line.list) add({ sort: 'value', name, kind: kindOf(line.of), value: sliceOf(code, value), isConst: line.words.has('const') })
  }
  return unit
}

/** What a file has for others, and what it takes from them. What its functions do is no part of it. */
const faceOf = ({ imports, exports, parts, of, things }) => JSON.stringify([imports, exports, parts, of, [...things.values()]], (key, value) => (key === 'unit' ? undefined : value instanceof Map ? [...value] : value))

const OF_DART = /^dart:/
/** Flutter has very much to look through, and no extension that an app would ask for. */
const OWN = /^(dart:|package:(flutter|material_ui|cupertino_ui)\/)/

export const isLet = ({ only, but }, name) => (!only || only.includes(name)) && !but.includes(name)

/** All the libraries that a project can see. */
export class Libraries {
  /**
   * @param {object} host
   * @param {(uri: string) => string | null} host.resolve where a library with an address like `package:flutter/material.dart` or `dart:ui` is
   * @param {(file: string) => string | null} host.read what is written in a file now
   * @param {(file: string) => boolean} [host.isFixed] a file of a package, which nobody changes
   * @param {(file: string) => string | null} [host.libOf] the folder `lib` of the package that a file is in
   * @param {(file: string) => string | null} [host.headOf] what a look puts before a constant that is in no class, `lib_ui_sizes.kGap`: its file. Null for one that no look can name
   * @param {(file: string) => string | null} [host.languageOf] the version of Dart that the package of a file is written for, `3.4`
   */
  constructor({ resolve, read: readFile, isFixed = () => false, libOf = () => null, headOf = () => null, languageOf = () => null }) {
    this.host = { resolve, read: readFile, isFixed, libOf, headOf, languageOf }
    this.units = new Map()
    this.given = new Map()
    this.sorts = new Map()
    this.added = new Map()
    this.found = new WeakMap()
    this.contexts = new WeakMap()
    this.styles = new WeakMap()
    this.palettes = new WeakMap()
    /** The files that the parts of others belong to. */
    this.mains = new Map()
    /** Goes up whenever a file of the project has something else for others, or takes something else from them. */
    this.version = 0
  }

  /** @returns {Unit | null} */
  unit(file) {
    const known = this.units.get(file)
    const isFixed = this.host.isFixed(file)
    if (known && isFixed) return known
    const code = this.host.read(file)
    if (code === null) {
      if (known) this.forget(file)
      return null
    }
    if (known?.code === code) return known
    let unit
    try {
      unit = unitOf(file, code)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      // Somebody is in the middle of changing it. What it had before is most likely there still.
      if (known) return Object.assign(known, { code })
      unit = { path: file, code, imports: [], exports: [], parts: [], of: null, things: new Map() }
    }
    if (isFixed) {
      this.units.set(file, unit)
      return unit
    }
    const face = faceOf(unit)
    // Most changes are about how a widget is built, and nobody else has to know.
    if (known?.face === face) return Object.assign(known, { code })
    this.forget(file)
    this.units.set(file, Object.assign(unit, { face }))
    return unit
  }
  /** A file of the project is another one now, or is gone. Nobody but the project itself depends on it. */
  forget(file) {
    this.units.delete(file)
    this.version++
    for (const kept of [this.given, this.sorts, this.added]) for (const [key, { isFixed }] of kept) if (!isFixed) kept.delete(key)
  }

  /**
   * Some packages have come, are gone or stand elsewhere. Only what is in those is read anew, and what leads to them.
   * @param {Set<string>} moved their names
   * @param {(file: string) => string | null} homeOf the package that a file has been in until now
   */
  move(moved, homeOf) {
    const homes = new Map([...this.units.keys()].map((file) => [file, homeOf(file)]))
    /** By the name of a package: those that take something from it. */
    const takers = new Map()
    for (const [file, { imports, exports }] of this.units) for (const { uri } of [...imports, ...exports]) {
      const [, name] = /^package:([^/]+)\//.exec(uri) ?? []
      if (name) takers.set(name, (takers.get(name) ?? new Set()).add(homes.get(file)))
    }
    const stale = new Set(moved)
    for (const name of stale) for (const taker of takers.get(name) ?? []) stale.add(taker)
    for (const [file, home] of homes) if (home === null || stale.has(home)) this.forget(file)
    for (const kept of [this.given, this.sorts, this.added]) kept.clear()
  }

  /** Where the file is that a line of another one names. */
  where(uri, from) {
    if (/^(package|dart):/.test(uri)) return this.host.resolve(uri)
    if (uri.startsWith('/')) {
      const lib = this.host.libOf(from)
      return lib && path.join(lib, decodeURIComponent(uri))
    }
    return path.resolve(path.dirname(from), decodeURIComponent(uri))
  }
  /** The same for a line that brings names, which is asked for again and again. */
  fileOf(line, from) {
    return (line.file ??= { path: this.where(line.uri, from) }).path
  }

  /** Whether the project itself says something in one of its files. */
  isSaid(words) {
    for (const { path: file, code } of this.units.values()) if (!this.host.isFixed(file) && words.test(code)) return true
    return false
  }

  /** The file that a part belongs to. Older ones only say its name, `part of shop;`, and it is the other file that knows where its parts are. */
  mainOf({ path: file, of }) {
    if (/\.dart$/.test(of)) return this.unit(this.where(of, file))
    const has = (unit) => Boolean(unit?.parts.some((uri) => this.where(uri, unit.path) === file))
    const known = this.units.get(this.mains.get(file))
    return has(known) ? known : ([...this.units.values()].find(has) ?? null)
  }
  /** The file that a part belongs to, and all of its parts. */
  libraryOf(unit) {
    const main = (unit.of && this.mainOf(unit)) || unit
    if (!main.parts.length) return [main]
    const parts = main.parts.flatMap((uri) => this.unit(this.where(uri, main.path)) ?? [])
    for (const { path: file } of parts) this.mains.set(file, main.path)
    return [main, ...parts]
  }
  /** The file that has the imports of this one: of a part it is the file that it belongs to. */
  headOf(scope) {
    return (scope.of && this.mainOf(scope)) || scope
  }
  /** Whether a file calls another library by this name, `import 'colors.dart' as colors;`. */
  isPrefix(scope, name) {
    return Boolean(this.headOf(scope).imports?.some((line) => line.as === name))
  }

  /**
   * What a library lets others use by this name, its own or that of a library that it hands on.
   * @returns {Thing | null}
   */
  named(file, name, seen = new Set()) {
    if (!file || seen.has(file) || name.startsWith('_')) return null
    const key = `${file} ${name}`
    const known = this.given.get(key)
    if (known) return known.thing
    const isFirst = !seen.size
    seen.add(file)
    const unit = this.unit(file)
    if (!unit) return null
    let thing = this.libraryOf(unit).map(({ things }) => things.get(name)).find(Boolean) ?? null
    for (const line of unit.exports) {
      if (thing) break
      if (isLet(line, name)) thing = this.named(this.fileOf(line, file), name, seen)
    }
    // One that is asked on the way of another may have been passed by.
    if (thing || isFirst) this.given.set(key, { thing, isFixed: this.host.isFixed(file) })
    return thing
  }
  /** Everything that a library lets others use, or only what is not Flutter's own. */
  *all(file, { isOwn = false, seen = new Set() } = {}) {
    if (!file || seen.has(file)) return
    seen.add(file)
    const unit = this.unit(file)
    if (!unit) return
    for (const { things } of this.libraryOf(unit)) for (const [name, thing] of things) if (!name.startsWith('_')) yield thing
    for (const line of unit.exports) if (!isOwn || !OWN.test(line.uri)) for (const thing of this.all(this.fileOf(line, file), { isOwn, seen })) if (isLet(line, thing.name)) yield thing
  }

  /**
   * What a name stands for in a file.
   * @param {{ path: string, imports: Brought[], things?: Map<string, Thing> }} scope the file, maybe with changes that are nowhere else yet
   * @returns {Thing | null}
   */
  find(scope, name, prefix = null) {
    const unit = this.unit(scope.path)
    let known = this.found.get(scope)
    if (known?.version !== this.version) this.found.set(scope, (known = { version: this.version, things: new Map() }))
    const key = prefix ? `${prefix}.${name}` : name
    if (!known.things.has(key)) known.things.set(key, this.lookUp(scope, unit, name, prefix))
    return known.things.get(key)
  }
  lookUp(scope, unit, name, prefix) {
    const own = unit ? this.libraryOf(unit) : []
    if (!prefix) {
      const thing = scope.things?.get(name) ?? own.map(({ things }) => things.get(name)).find(Boolean)
      if (thing) return thing
    }
    return this.gives(this.headOf(scope), name, prefix)?.thing ?? (prefix ? null : (this.named(this.host.resolve('dart:core'), name) ?? this.fileBy(name)))
  }
  /**
   * A file by the name that stands before its constants in a look, as if it were a class of them.
   * @returns {Thing | null}
   */
  fileBy(head) {
    if (this.heads?.version !== this.version) {
      const found = new Map()
      for (const unit of this.units.values()) {
        const name = this.host.headOf(unit.path)
        const fixed = name && new Map([...unit.things].flatMap(([key, { sort, kind, value, isConst = false }]) => (sort === 'value' && !key.startsWith('_') ? [[key, { kind, value, isConst }]] : [])))
        if (fixed?.size) found.set(name, { sort: 'file', name, unit, fixed })
      }
      this.heads = { version: this.version, found }
    }
    return this.heads.found.get(head) ?? null
  }
  /** The line of imports that a name comes from. What Dart has itself stands back where another library has the same name: `TextStyle` is that of Flutter, also below `import 'dart:ui'`. */
  gives({ path: from, imports }, name, prefix = null) {
    let found = null
    for (const line of imports) {
      if ((line.as ?? null) !== prefix || !isLet(line, name) || (found && OF_DART.test(line.uri))) continue
      const thing = this.named(this.fileOf(line, from), name)
      if (thing) found = { line, thing }
      if (thing && !OF_DART.test(line.uri)) break
    }
    return found
  }

  /** Whether two lines of imports bring different things by the same name. That is no matter until somebody asks for it there. */
  isTwofold(scope, name) {
    const { path: from, imports } = this.headOf(scope)
    const all = imports.flatMap((line) => (line.as || OF_DART.test(line.uri) ? [] : (this.gives({ path: from, imports: [line] }, name)?.thing ?? [])))
    return all.some((thing) => thing.unit.path !== all[0].unit.path)
  }

  /**
   * Extensions that a library lets others use. Nobody names them, so all that it has is looked through.
   * @returns {Thing[]}
   */
  extensionsOf(file, seen = new Set()) {
    if (!file || seen.has(file)) return []
    const known = this.added.get(file)
    if (known) return known.things
    const isFirst = !seen.size
    seen.add(file)
    const unit = this.unit(file)
    if (!unit) return []
    const things = [
      ...this.libraryOf(unit).flatMap((part) => [...part.things.values()].filter(({ sort, name }) => sort === 'extension' && name && !name.startsWith('_'))),
      ...unit.exports.filter(({ uri }) => !OWN.test(uri)).flatMap((line) => this.extensionsOf(this.fileOf(line, file), seen).filter(({ name }) => isLet(line, name))),
    ]
    // One that is asked on the way of another may have been passed by.
    if (isFirst) this.added.set(file, { things, isFixed: this.host.isFixed(file) })
    return things
  }
  /**
   * Those that a file has from others.
   * @returns {{ line: Brought, thing: Thing }[]}
   */
  extensionsIn(scope) {
    const { path: from, imports } = this.headOf(scope)
    return imports.filter(({ uri }) => !OWN.test(uri)).flatMap((line) => this.extensionsOf(this.fileOf(line, from)).flatMap((thing) => (isLet(line, thing.name) ? { line, thing } : [])))
  }
  /** All that a file knows, those of its own library first. @returns {Thing[]} */
  extensionsFor(scope) {
    const unit = this.unit(scope.path)
    const own = [scope, ...(unit ? this.libraryOf(unit).filter(({ path: file }) => file !== scope.path) : [])].flatMap(({ things }) => [...(things?.values() ?? [])])
    return [...own.filter(({ sort }) => sort === 'extension'), ...this.extensionsIn(scope).map(({ thing }) => thing)]
  }
  /**
   * What the extensions of a file say of the context, by names: `context.colors` may be the colours of the theme.
   * @returns {Map<string, Said & { thing: Thing }>}
   */
  ofContext(scope) {
    const known = this.contexts.get(scope)
    if (known?.version === this.version) return known.said
    const said = new Map()
    for (const thing of this.extensionsFor(scope)) {
      if (thing.on?.name !== 'BuildContext') continue
      for (const [name, one] of thing.says) if (!said.has(name)) said.set(name, { ...one, thing })
    }
    this.contexts.set(scope, { version: this.version, said })
    return said
  }

  /**
   * What an app has for its pages beside the theme of Flutter: a part that it has added to that, `class Palette extends ThemeExtension<Palette>`, or what its own `Palette.of(context)` gives.
   * @returns {Thing | null} the class that has the colours and the styles
   */
  heldBy(thing) {
    if (thing?.sort !== 'class') return null
    if (thing.isAdded) return thing
    const held = !thing.of ? null : thing.of.name === thing.name ? thing : this.find(thing.unit, thing.of.name, thing.of.prefix)
    return held?.sort === 'class' && this.paletteOf(held).size ? held : null
  }
  /**
   * The colours and the styles of text that a thing of a class has, by the ways to them: `primary`, or `colors.primary` where a part of it has them.
   * @returns {Map<string, Kind>}
   */
  paletteOf(thing, around = []) {
    const known = around.length ? null : this.palettes.get(thing)
    if (known?.version === this.version) return known.found
    const way = [...around, thing]
    const found = new Map()
    const parts = []
    for (let at = thing, n = 0; at?.fields && n < 5; at = this.parentOf(at), n++) {
      for (const [name, { kind }] of at.fields) {
        if (/^(Color|TextStyle)$/.test(kind.name)) found.has(name) || found.set(name, kind)
        else if (way.length < 3 && !kind.maybe && !kind.makes && /^_?[A-Z]/.test(kind.name)) parts.push([name, this.find(at.unit, kind.name, kind.prefix)])
      }
    }
    for (const [name, part] of parts) {
      // A part may know the whole that it is in.
      if (part?.sort !== 'class' || !part.fields || way.includes(part)) continue
      // One that hands on what a part of it has needs no longer way to the same.
      for (const [key, kind] of this.paletteOf(part, way)) if (!found.has(key)) found.set(`${name}.${key}`, kind)
    }
    if (!around.length) this.palettes.set(thing, { version: this.version, found })
    return found
  }

  /**
   * What extensions of a file make of a style of text, by names: `style.bold`, or `style.sized(20)`.
   * @returns {Map<string, { told: Told[] } | (Said & { unit: Unit })>}
   */
  ofStyle(scope) {
    const known = this.styles.get(scope)
    if (known?.version === this.version) return known.found
    const found = new Map()
    for (const thing of this.extensionsFor(scope)) {
      if (thing.on?.name !== 'TextStyle') continue
      for (const [name, told] of thing.styles ?? []) if (!found.has(name)) found.set(name, { told })
      for (const [name, one] of thing.says) if (!found.has(name)) found.set(name, { ...one, unit: thing.unit })
    }
    this.styles.set(scope, { version: this.version, found })
    return found
  }
  /** What a function of a class is told that gives a style of text: `GoogleFonts.inter`, wherever that class has it from. */
  styleBy(thing, name) {
    const told = thing?.styles?.get(name)
    const [, home, key] = told || !thing?.fixed ? [] : (thing.fixed.get(name)?.value?.match(/^(\w+)\.(\w+)$/) ?? [])
    return told ?? (home ? this.find(thing.unit, home)?.styles?.get(key) : null) ?? null
  }

  /** Whether others may ask a thing of this class for that. */
  hasField(thing, name) {
    for (let at = thing, n = 0; at && n < 20; at = this.parentOf(at), n++) if (at.fields?.has(name)) return true
    return false
  }
  /** The type of what a thing of a class has by such a name. Of Flutter's own only what they are told is known here. */
  fieldOf(thing, name) {
    return thing?.fields?.get(name)?.kind ?? [...(thing?.ways?.keys() ?? [])].flatMap((way) => this.toldBy(thing, way)).find((one) => one.name === name)?.kind ?? null
  }
  /** Whether the code of a file is from before Dart 3. Such an app may be made with any Flutter. */
  isOld(unit) {
    return Number.parseInt(unit.language ?? this.host.languageOf(unit.path) ?? '3', 10) < 3
  }
  /** The class that a class is made of. */
  parentOf(thing) {
    return thing.parent ? this.find(thing.unit, thing.parent.name, thing.parent.prefix) : null
  }
  /** Whether the things of a class are also things of another one. */
  isKindOf(thing, goal, deep = 0) {
    if (!thing || deep > 20) return false
    if (thing.name === goal.name && thing.unit.path === goal.unit.path) return true
    return [thing.parent, ...(thing.also ?? [])].some((kind) => kind && this.isKindOf(this.find(thing.unit, kind.name, kind.prefix), goal, deep + 1))
  }
  /** Whether a class is a widget, or the state of one, whatever stands between them. */
  sortOf(thing) {
    if (thing?.sort !== 'class') return null
    const key = `${thing.unit.path}#${thing.name}`
    const known = this.sorts.get(key)
    if (known?.thing === thing) return known.sort
    let sort = null
    for (let at = thing, n = 0; at && !sort && n < 40; at = this.parentOf(at), n++) {
      if (/^(Widget|State)$/.test(at.name) && /\/packages\/flutter\/lib\//.test(at.unit.path)) sort = at.name === 'Widget' ? 'widget' : 'state'
      if (at.sort === 'type') at = at.kind ? this.find(at.unit, at.kind.name, at.kind.prefix) : null
      if (!at) break
    }
    this.sorts.set(key, { thing, sort, isFixed: this.host.isFixed(thing.unit.path) })
    return sort
  }

  /** What a constructor is told, with what it only hands on to the class before. */
  toldBy(thing, name = '', deep = 0) {
    const way = thing.ways?.get(name)
    return (way?.told ?? []).map((told) => {
      if (told.kind || !told.above) return told
      for (let at = this.parentOf(thing), n = 0; at && n < 40; at = this.parentOf(at), n++) {
        const same = [...(at.ways?.values() ?? [])].flatMap((w) => w.told).find((t) => t.name === told.name && t.kind)
        if (same) return { ...told, kind: same.kind }
      }
      // What goes up by its place only may be called otherwise there.
      const { way, as } = told.goes?.find(({ to, isOwn }) => !to && !isOwn) ?? {}
      const up = typeof as === 'number' && deep < 20 ? this.parentOf(thing) : null
      const kind = up && this.toldBy(up, way, deep + 1).filter((one) => !one.named)[as]?.kind
      return kind ? { ...told, kind } : told
    })
  }
  /**
   * The names under which a thing has what one of its constructors is told, just as it is told.
   * @param {Told} told one of those of `way`
   * @returns {string[]}
   */
  fieldsFor(thing, told, deep = 0) {
    const further = (deep < 20 && told.goes ? told.goes : []).flatMap(({ to, isOwn, way, as }) => {
      const home = isOwn ? thing : to ? this.find(thing.unit, to.name, to.prefix) : this.parentOf(thing)
      const theirs = home?.ways?.get(way)?.told ?? []
      const next = typeof as === 'number' ? theirs.filter((one) => !one.named)[as] : theirs.find((one) => one.named && one.name === as)
      return next ? this.fieldsFor(home, next, deep + 1) : []
    })
    return [...new Set([...(told.fields ?? []), ...further])]
  }
  /**
   * The class of what a constructor makes. A factory may stand for one of another class, `const factory Product(…) = _Product;`.
   * @returns {Thing | null} null where only the code of the factory knows it
   */
  madeBy(thing, name, deep = 0) {
    const { to, isFree } = thing.ways.get(name) ?? { isFree: true }
    if (!to) return isFree ? null : thing
    const next = this.find(thing.unit, to.kind.name, to.kind.prefix)
    return next?.ways?.has(to.way) && deep < 20 ? this.madeBy(next, to.way, deep + 1) : null
  }
  /** The enum behind the type of a value: what there is to choose from. */
  choicesOf(thing, kind) {
    const found = kind && !kind.makes ? this.find(thing.unit, kind.name, kind.prefix) : null
    return found?.sort === 'enum' ? found : null
  }
}
