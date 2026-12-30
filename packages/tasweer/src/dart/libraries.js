// What the Dart files of a project can take from each other and from packages: classes with all that they can be told, choices and constants.
import path from 'node:path'
import { comesTo, membersOf } from './names.js'
import { read } from './syntax.js'

/**
 * @typedef {{ name: string, prefix: string | null, args: Kind[], maybe: boolean, makes?: boolean, gives?: boolean, takes?: (string | null)[] }} Kind the type of a value. `makes` is set for a function, and then the name is that of what it gives,
 *   `gives` tells whether that may be nothing, and `takes` holds the names of what the function is told, with null for what is told by its place
 * @typedef {{ name: string, named: boolean, required: boolean, kind: Kind | null, value: string | null, note?: string }} Told what a constructor is told
 * @typedef {{ name: string, isConst: boolean, told: Told[], hands?: string }} Way one way to make a thing. The usual one has the name '', and `hands` is what it tells the class before: `super(code, fontFamily: 'Lucide')`
 * @typedef {{
 *   sort: 'class' | 'enum' | 'extension' | 'function' | 'value' | 'type', name: string, unit: Unit, parent?: Kind | null, isAbstract?: boolean, ways?: Map<string, Way>,
 *   values?: string[], fixed?: Map<string, { kind: Kind | null, value: string | null, isConst: boolean }>, kind?: Kind | null, value?: string | null, isConst?: boolean, note?: string,
 *   members?: string[], on?: Kind | null, says?: Map<string, Said>, fields?: Map<string, { kind: Kind | null }>, hasOf?: boolean, gives?: Map<string, { told: Told[], body: string }>,
 * }} Thing `fixed` is what a class has for all of its things together, `values` the choices of an enum, `members` what an extension adds to the things that it is `on`, and `says` those of them that only stand for something else.
 *   `fields` are there for what an app adds to its theme, `class Palette extends ThemeExtension<Palette>`, and `hasOf` says that it is got by `Palette.of(context)`. `gives` are functions that give an icon, `PhosphorIcons.house()`
 * @typedef {{ kind: Kind | null, value: string }} Said
 * @typedef {{ uri: string, as: string | null, only: string[] | null, but: string[] }} Brought a line that brings names from another file
 * @typedef {{ path: string, code: string, imports: Brought[], exports: Brought[], parts: string[], of: string | null, things: Map<string, Thing> }} Unit one file
 */

/** @returns {Kind | null} */
function kindOf(type) {
  if (!type) return null
  if (type.type === 'Shape') return { ...(kindOf(type.returns) ?? { name: 'dynamic', prefix: null, args: [] }), maybe: type.maybe, makes: true, gives: type.returns?.maybe ?? false, takes: (type.params?.list ?? []).map((p) => (p.named ? p.name : null)) }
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
function toldBy(params, fields, code) {
  return params.list.map((p) => ({
    name: p.name, named: p.named, required: !p.optional, kind: kindOf(p.of) ?? (p.from === 'this' ? (fields.get(p.name)?.kind ?? null) : null),
    value: sliceOf(code, p.value), ...(p.from === 'super' && { above: true }), note: noteAbove(code, p.start) ?? fields.get(p.name)?.note,
  }))
}

/** What a constructor says to the class before. */
const handedBy = ({ starts }) => starts.find(({ value }) => value?.type === 'Call' && [value.callee.type, value.callee.value?.type].includes('Super'))?.value

function classOf(node, code, unit) {
  const fields = new Map()
  const fixed = new Map()
  const says = new Map()
  const gives = new Map()
  for (const m of node.list) {
    if (m.type === 'Method' && m.words.has('static') && /Icon/.test(m.returns?.name) && m.params.list.every((p) => p.optional)) gives.set(m.name, { told: toldBy(m.params, fields, code), body: sliceOf(code, m.body) })
    const given = m.type === 'Getter' ? comesTo(m.body) : null
    if (given) (m.words.has('static') ? fixed : says).set(m.name, { kind: kindOf(m.returns), value: sliceOf(code, given), ...(m.words.has('static') && { isConst: false }) })
    if (m.type !== 'Field') continue
    const kind = kindOf(m.of)
    for (const { name, value } of m.list) {
      if (m.words.has('static')) fixed.set(name, { kind, value: sliceOf(code, value), isConst: m.words.has('const') })
      else fields.set(name, { kind, note: noteAbove(code, m.start) })
    }
  }
  const ways = new Map()
  const add = (name, isConst, params, hands) => ways.set(name, { name, isConst, told: toldBy(params, fields, code), ...(hands && { hands: sliceOf(code, hands) }) })
  if (node.params) add('', node.words.has('const'), node.params)
  for (const m of node.list) if (m.type === 'Constructor' && !m.primary) add(m.name ?? '', m.words.has('const'), m.params, handedBy(m))
  if (!ways.size && node.kind === 'class') add('', false, { list: [] })
  return {
    sort: node.kind === 'enum' ? 'enum' : node.kind === 'extension' ? 'extension' : 'class', name: node.name, unit, parent: kindOf(node.parent), isAbstract: node.words.has('abstract') || node.words.has('sealed'),
    ways, fixed, note: noteAbove(code, node.start), ...(node.kind === 'enum' && { values: node.constants.map(({ name }) => name) }), ...(node.kind === 'extension' && { members: membersOf(node), on: kindOf(node.on[0]), says }), ...(node.parent?.name === 'ThemeExtension' && { fields, hasOf: node.list.some((m) => m.type === 'Method' && m.name === 'of' && m.words.has('static')) }), ...(gives.size && { gives }),
  }
}

const broughtBy = (line) => ({ uri: line.address.value, as: line.as?.name ?? line.as ?? null, only: line.only.length ? line.only.map(({ name }) => name) : null, but: line.but.map(({ name }) => name) })

/** What one file has, without the rest of its code. */
export function unitOf(file, code, tree = read(code).file) {
  /** @type {Unit} */
  const unit = { path: file, code, imports: [], exports: [], parts: [], of: null, things: new Map() }
  // An extension without a name works only in its own file.
  const add = (thing) => unit.things.set(thing.name ?? `_${unit.things.size}`, { ...thing, unit })
  for (const line of tree.list) {
    if (line.type === 'Import') unit.imports.push(broughtBy(line))
    else if (line.type === 'Export') unit.exports.push(broughtBy(line))
    else if (line.type === 'Part') unit.parts.push(line.address.value)
    else if (line.type === 'PartOf') unit.of = line.address?.value ?? null
    else if (line.type === 'Class') add(classOf(line, code, unit))
    else if (line.type === 'Alias') add({ sort: 'type', name: line.name, kind: kindOf(line.of) })
    else if (line.type === 'NamedFunction') add({ sort: 'function', name: line.name, kind: kindOf(line.returns), note: noteAbove(code, line.start) })
    else if (line.type === 'Getter') add({ sort: 'value', name: line.name, kind: kindOf(line.returns), value: null })
    else if (line.type === 'Field') for (const { name, value } of line.list) add({ sort: 'value', name, kind: kindOf(line.of), value: sliceOf(code, value), isConst: line.words.has('const') })
  }
  return unit
}

/** What a file has for others, and what it takes from them. What its functions do is no part of it. */
const faceOf = ({ imports, exports, parts, of, things }) => JSON.stringify([imports, exports, parts, of, [...things.values()]], (key, value) => (key === 'unit' ? undefined : value instanceof Map ? [...value] : value))

/** Flutter has very much to look through, and no extension that an app would ask for. */
const OWN = /^(dart:|package:(flutter|material_ui|cupertino_ui)\/)/

const isLet = ({ only, but }, name) => (!only || only.includes(name)) && !but.includes(name)

/** All the libraries that a project can see. */
export class Libraries {
  /**
   * @param {object} host
   * @param {(uri: string) => string | null} host.resolve where a library with an address like `package:flutter/material.dart` or `dart:ui` is
   * @param {(file: string) => string | null} host.read what is written in a file now
   * @param {(file: string) => boolean} [host.isFixed] a file of a package, which nobody changes
   * @param {(file: string) => string | null} [host.libOf] the folder `lib` of the package that a file is in
   */
  constructor({ resolve, read: readFile, isFixed = () => false, libOf = () => null }) {
    this.host = { resolve, read: readFile, isFixed, libOf }
    this.units = new Map()
    this.given = new Map()
    this.sorts = new Map()
    this.added = new Map()
    this.contexts = new WeakMap()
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

  /** The file that a part belongs to, and all of its parts. */
  libraryOf(unit) {
    const main = unit.of ? (this.unit(this.where(unit.of, unit.path)) ?? unit) : unit
    return main.parts.length ? [main, ...main.parts.flatMap((uri) => this.unit(this.where(uri, main.path)) ?? [])] : [main]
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
    const own = unit ? this.libraryOf(unit) : []
    if (!prefix) {
      const thing = scope.things?.get(name) ?? own.map(({ things }) => things.get(name)).find(Boolean)
      if (thing) return thing
    }
    return this.gives(own[0] && own[0] !== unit ? own[0] : scope, name, prefix)?.thing ?? (prefix ? null : this.named(this.host.resolve('dart:core'), name))
  }
  /** The line of imports that a name comes from. */
  gives({ path: from, imports }, name, prefix = null) {
    for (const line of imports) {
      if ((line.as ?? null) !== prefix || !isLet(line, name)) continue
      const thing = this.named(this.fileOf(line, from), name)
      if (thing) return { line, thing }
    }
    return null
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
  extensionsIn({ path: from, imports }) {
    return imports.filter(({ uri }) => !OWN.test(uri)).flatMap((line) => this.extensionsOf(this.fileOf(line, from)).flatMap((thing) => (isLet(line, thing.name) ? { line, thing } : [])))
  }
  /**
   * What the extensions of a file say of the context, by names: `context.colors` may be the colours of the theme.
   * @returns {Map<string, Said & { thing: Thing }>}
   */
  ofContext(scope) {
    const known = this.contexts.get(scope)
    if (known?.version === this.version) return known.said
    const unit = this.unit(scope.path)
    const own = unit ? this.libraryOf(unit) : []
    const far = this.extensionsIn(own[0] && own[0] !== unit ? own[0] : scope).map(({ thing }) => thing)
    const said = new Map()
    for (const thing of [scope, ...own].flatMap(({ things }) => [...(things?.values() ?? [])]).concat(far)) {
      if (thing.sort !== 'extension' || thing.on?.name !== 'BuildContext') continue
      for (const [name, one] of thing.says) if (!said.has(name)) said.set(name, { ...one, thing })
    }
    this.contexts.set(scope, { version: this.version, said })
    return said
  }

  /** The class that a class is made of. */
  parentOf(thing) {
    return thing.parent ? this.find(thing.unit, thing.parent.name, thing.parent.prefix) : null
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
  toldBy(thing, name = '') {
    const way = thing.ways?.get(name)
    return (way?.told ?? []).map((told) => {
      if (told.kind || !told.above) return told
      for (let at = this.parentOf(thing), n = 0; at && n < 40; at = this.parentOf(at), n++) {
        const same = [...(at.ways?.values() ?? [])].flatMap((w) => w.told).find((t) => t.name === told.name && t.kind)
        if (same) return { ...told, kind: same.kind }
      }
      return told
    })
  }
  /** The enum behind the type of a value: what there is to choose from. */
  choicesOf(thing, kind) {
    const found = kind && !kind.makes ? this.find(thing.unit, kind.name, kind.prefix) : null
    return found?.sort === 'enum' ? found : null
  }
}
