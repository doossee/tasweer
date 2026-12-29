// Icons of an app. Flutter paints them as letters of fonts that have nothing else, so an icon is a number and the name of a font, whatever the code
// calls it: `Icons.home`, `LucideIcons.house`, `AppIcons.cart`. Here is what such names come to, and which places of a file have one.
import { librariesNow, piecesOf } from './module.js'
import { placeOf, standing } from './places.js'
import { read } from './syntax.js'
import { bare, madeIn, madeOnce, placesOf, readValue } from './values.js'

/**
 * @typedef {import('./libraries.js').Thing} Thing
 * @typedef {import('./libraries.js').Libraries} Libraries
 * @typedef {import('../glyphs.js').Letter} Letter
 * @typedef {Letter & { kind: string, under?: Letter }} Glyph `kind` is the class that the code has for it, because not every widget takes each of them. `under` is painted below it, and only faintly
 * @typedef {{ code: string, libraries: Libraries, scope: object, home?: Thing | null, told?: Map<string, unknown> | null, way?: object[] }} At where a piece of code stands: in a file, maybe in a class, and maybe where something has been `told`. The `way` to it has what the code around has made
 */

/** So many names may lead from one to another. More of them is one that leads to itself. */
const DEEP = 16
const isGlyph = (value) => Boolean(value?.family)

const isIconData = ({ name, unit }) => name === 'IconData' && /\/packages\/flutter\/lib\//.test(unit.path)
/** What a name stands for, whatever other name leads to it. */
const behindName = (libraries, thing) => (thing?.sort === 'type' && thing.kind ? libraries.find(thing.unit, thing.kind.name, thing.kind.prefix) : thing)

/** The class that a piece of code names, `Icons` or `m.Icons`. */
function classAt(node, { libraries, scope }) {
  const e = bare(node)
  if (e?.type === 'Name') return /^_?[A-Z]/.test(e.name) ? behindName(libraries, libraries.find(scope, e.name)) : null
  return e?.type === 'Member' && /^[A-Z]/.test(e.name) && bare(e.value).type === 'Name' ? behindName(libraries, libraries.find(scope, e.name, bare(e.value).name)) : null
}

/** A constant by its name: the text that stands for it, and where that is. */
export function constantAt(e, at) {
  const { libraries, scope, home } = at
  const written = (text, unit, home) => (text ? { text, scope: unit, home } : null)
  if (e.type === 'Name') {
    const own = home?.fixed?.get(e.name)
    if (own) return written(own.value, home.unit, home)
    const thing = libraries.find(scope, e.name)
    return thing?.sort === 'value' ? written(thing.value, thing.unit, null) : null
  }
  const thing = classAt(e.value, at)
  if (thing) return written(thing.fixed?.get(e.name)?.value, thing.unit, thing)
  const of = bare(e.value)
  const far = of?.type === 'Name' ? libraries.find(scope, e.name, of.name) : null
  return far?.sort === 'value' ? written(far.value, far.unit, null) : null
}

const tables = new WeakMap()
/** `{ 'home': IconData(…) }` by its keys. */
function entriesOf(table, at) {
  if (!tables.has(table)) tables.set(table, new Map(table.list.flatMap((entry) => (entry.type === 'Entry' ? [[worth(entry.key, at), entry.value]] : []))))
  return tables.get(table)
}
/** What is asked by a key, `iconMap['home']`. A large table is read once. */
function entryAt(e, at) {
  const named = bare(e.value)
  const found = ['Name', 'Member'].includes(named?.type) ? constantAt(named, at) : null
  if (!found) return null
  const { code, node } = readOnce(found.scope, found.text)
  const place = { code, libraries: at.libraries, scope: found.scope, home: found.home }
  const table = bare(node)
  const value = table?.type === 'Table' ? entriesOf(table, place).get(worth(e.at, at)) : null
  return value ? { value, at: place } : null
}
const large = new WeakMap()
function readOnce(unit, text) {
  if (!large.has(unit)) large.set(unit, new Map())
  const known = large.get(unit)
  if (!known.has(text)) known.set(text, readValue(text))
  return known.get(text)
}

/** What a value of the code comes to: words, a number, an icon, or undefined when only the app knows. */
export function worth(node, at, deep = 0) {
  const e = bare(node)
  if (!e || deep > DEEP) return undefined
  switch (e.type) {
    case 'Null': return null
    case 'Number': return Number(e.value.replaceAll('_', ''))
    case 'String': {
      const parts = piecesOf(at.code, e).map(({ words, slot }) => words ?? worth(slot.value, at, deep + 1))
      return parts.every((part) => /^(string|number)$/.test(typeof part)) ? parts.join('') : undefined
    }
    case 'Name': case 'Member': {
      if (e.type === 'Name' && at.told?.has(e.name)) return at.told.get(e.name)
      const made = e.type === 'Name' && at.way ? madeOnce(e.name, at) : null
      if (made) return worth(made.node, { ...at, way: made.way }, deep + 1)
      const found = constantAt(e, at)
      return found ? worthOf(found, at.libraries, deep + 1) : undefined
    }
    case 'Index': {
      const found = entryAt(e, at)
      return found ? worth(found.value, found.at, deep + 1) : undefined
    }
    case 'Call': return made(e, at, deep + 1)
  }
  return undefined
}
export function worthOf({ text, scope, home, told }, libraries, deep = 0) {
  const { code, node } = readValue(text)
  return worth(node, { code, libraries, scope, home, told }, deep)
}

/** What a constructor is told by a call, by names. */
function toldTo(way, args, at, deep) {
  const places = way.told.filter((t) => !t.named)
  let nth = 0
  return new Map(args.map((arg) => [arg.name ?? places[nth++]?.name, worth(arg.value, at, deep)]))
}

/** The icon that a call makes. */
function made(e, at, deep) {
  const { name, prefix, way } = madeIn(e) ?? {}
  const thing = name ? behindName(at.libraries, at.libraries.find(at.scope, name, prefix)) : null
  const how = thing?.ways?.get(way)
  if (how) return iconFrom(thing, how, toldTo(how, e.args.list, at, deep), at.libraries, deep)
  return thing?.gives?.has(way) ? given(thing, way, styleIn(thing, way, e), at.libraries, deep) : undefined
}

/** A class may be an icon of one font, `LucideIconData(0xf100)`, or have one in it, `FaIconData(IconData(…))`. */
function iconFrom(thing, way, told, libraries, deep) {
  if (deep > DEEP) return undefined
  if (isIconData(thing)) {
    const [code, family, from] = ['codePoint', 'fontFamily', 'fontPackage'].map((name) => told.get(name))
    return Number.isInteger(code) && typeof family === 'string' ? { code, family: from ? `packages/${from}/${family}` : family, kind: thing.name } : undefined
  }
  for (const { name, value } of way.told) if (value && !told.has(name)) told.set(name, worthOf({ text: value, scope: thing.unit, home: thing }, libraries, deep + 1))
  const [own, other] = [...told.values()].filter(isGlyph)
  const parent = libraries.parentOf(thing)
  if (parent) {
    const hands = way.hands ? readValue(way.hands) : null
    const how = parent.ways?.get(hands?.node.callee.type === 'Member' ? hands.node.callee.name : '')
    const handed = how && iconFrom(parent, how, handedOn(way, how, told, hands, { libraries, scope: thing.unit, home: thing, told }, deep + 1), libraries, deep + 1)
    if (handed) return { ...handed, ...(own && { under: { code: own.code, family: own.family } }) }
  }
  return own && { ...own, kind: thing.name, ...(other && { under: { code: other.code, family: other.family } }) }
}
/** `const Lucide(super.codePoint) : super(fontFamily: 'Lucide')` hands on what it says itself, and `super.codePoint` as well. */
function handedOn(way, how, told, hands, at, deep) {
  const above = way.told.filter((t) => t.above)
  const places = how.told.filter((t) => !t.named).map((t) => t.name)
  const next = new Map(above.map((t) => [t.named ? t.name : places.shift(), told.get(t.name)]))
  for (const arg of hands?.node.args.list ?? []) next.set(arg.name ?? places.shift(), worth(arg.value, { ...at, code: hands.code }, deep))
  return next
}

// --- Functions that give an icon in one of several styles: `PhosphorIcons.house(PhosphorIconsStyle.bold)` -------------------------------

const lastName = (text) => text?.trim().match(/(\w+)$/)?.[1] ?? null
/** The style that a call asks for, or that it gets without asking. Undefined when only the app knows. */
function styleIn(thing, name, call) {
  const [about] = thing.gives.get(name).told
  if (!about) return null
  const arg = about.named ? call.args.list.find((a) => a.name === about.name) : placesOf(call)[0]
  if (!arg) return lastName(about.value)
  const e = bare(arg.value)
  return e.type === 'Short' || e.type === 'Member' ? e.name : undefined
}

const bodies = new WeakMap()
/** What a function comes to for each of the styles, or for all of them under the name null. */
function endsOf(thing, name) {
  if (!bodies.has(thing)) bodies.set(thing, new Map())
  const known = bodies.get(thing)
  if (known.has(name)) return known.get(name)
  const code = `f() ${thing.gives.get(name).body ?? '{}'}`
  const { body } = read(code).file.list[0] ?? {}
  const ends = new Map()
  const add = (e, styles = [null]) => {
    if (bare(e)?.type === 'Switch') for (const { shape, body } of bare(e).cases) add(body, [lastName(code.slice(shape.start, shape.end))])
    else for (const style of styles) if (e) ends.set(style, code.slice(e.start, e.end))
  }
  const [line] = body?.type === 'Block' ? body.list : []
  if (body?.type === 'Gives') add(body.value)
  else if (line?.type === 'Return') add(line.value)
  else if (line?.type === 'SwitchLine') for (const { shapes, list } of line.cases) add(list.find((l) => l.type === 'Return')?.value, shapes.map((shape) => lastName(code.slice(shape.start, shape.end))))
  known.set(name, ends)
  return ends
}
function given(thing, name, style, libraries, deep = 0) {
  const ends = endsOf(thing, name)
  const text = ends.get(style) ?? ends.get(null)
  return text ? worthOf({ text, scope: thing.unit, home: thing }, libraries, deep + 1) : undefined
}
/**
 * The styles that the functions of a set know.
 * @returns {{ values: string[], usual: string } | null}
 */
export function stylesOf(thing, libraries) {
  const [about] = [...(thing.gives?.values() ?? [])][0]?.told ?? []
  const values = about ? (libraries.choicesOf(thing, about.kind)?.values ?? []) : []
  return values.length ? { values, usual: lastName(about.value) ?? values[0] } : null
}

// --- Sets of icons ------------------------------------------------------------------------------------------------------------------------

const kept = new WeakMap()
/** Most of what classes have says itself that it is something else. */
const mayBeIcon = ({ kind }) => !kind || (!kind.makes && /Icon/.test(kind.name))
/** The one of a set by its name, or undefined when it is none. */
export function iconNamed(thing, name, libraries, style = null) {
  if (!kept.has(thing)) kept.set(thing, { icons: new Map() })
  const { icons, version } = kept.get(thing)
  // What the project itself has may lead to other files of it.
  if (version !== libraries.version && !libraries.host.isFixed(thing.unit.path)) icons.clear()
  kept.get(thing).version = libraries.version
  const key = `${name} ${style ?? ''}`
  if (!icons.has(key)) {
    const own = thing.fixed?.get(name)
    const text = own && mayBeIcon(own) ? own.value : null
    const found = text ? worthOf({ text, scope: thing.unit, home: thing }, libraries) : thing.gives?.has(name) ? given(thing, name, style ?? stylesOf(thing, libraries)?.usual ?? null, libraries) : undefined
    icons.set(key, isGlyph(found) ? found : undefined)
  }
  return icons.get(key)
}
/**
 * The icons of a set by their names.
 * @returns {Map<string, Glyph>}
 */
export function iconsOf(thing, libraries, style = null) {
  const names = [...(thing.fixed?.keys() ?? []), ...(thing.gives?.keys() ?? [])].filter((name) => !name.startsWith('_'))
  return new Map(names.flatMap((name) => {
    const icon = iconNamed(thing, name, libraries, style)
    return icon ? [[name, icon]] : []
  }))
}
/** Whether one of them is known before the app runs. */
export const isFixedIcon = (thing, name) => Boolean(thing.fixed?.get(name)?.isConst)

/** So many names tell whether a class is a set at all. */
const FEW = 4
export function isSetOfIcons(thing, libraries) {
  if (thing.sort !== 'class') return false
  const names = [...(thing.fixed?.keys() ?? []), ...(thing.gives?.keys() ?? [])].filter((name) => !name.startsWith('_'))
  return names.slice(0, FEW).some((name) => iconNamed(thing, name, libraries))
}
/** The class behind the address of a set, `package:flutter/material.dart#Icons`. */
export function setBy(source, libraries) {
  const [uri, name] = String(source).split('#')
  const file = name ? libraries.host.resolve(uri) : null
  return file ? (behindName(libraries, libraries.named(file, name)) ?? null) : null
}
/** The class that all icons of a set are for the code. */
export function kindOfSet(thing, libraries) {
  for (const name of [...(thing.fixed?.keys() ?? []), ...(thing.gives?.keys() ?? [])]) {
    const icon = name.startsWith('_') ? undefined : iconNamed(thing, name, libraries)
    if (icon) return icon.kind
  }
  return null
}

/** Whether a widget does nothing but show an icon: `Icon`, and what others have made of it, as `FaIcon`. */
export function isIconWidget(thing, libraries) {
  for (let at = thing, n = 0; at && n < 5; at = libraries.parentOf(at), n++) if (at.name === 'Icon' && /\/packages\/flutter\/lib\//.test(at.unit.path)) return true
  return false
}
/** The class of icons that a widget takes. */
const taken = (widget, libraries) => libraries.toldBy(widget).find((t) => !t.named)?.kind?.name ?? null
/** The widget that shows icons of some class: `Icon`, or one that comes with the set. */
export function widgetFor(kind, uri, libraries, home) {
  if (kind === 'IconData') return { name: 'Icon', uri: home('Icon') }
  for (const thing of libraries.all(libraries.host.resolve(uri), { isOwn: true })) if (thing.sort === 'class' && isIconWidget(thing, libraries) && taken(thing, libraries) === kind) return { name: thing.name, uri }
  return null
}

// --- Places of a file -----------------------------------------------------------------------------------------------------------------------

/**
 * @typedef {import('./places.js').Place & {
 *   at?: { start: number, end: number }, thing: Thing | null, style?: string | null, glyph: Glyph
 * }} Place a piece of code that says which icon is shown. `at` is the name in the set, which is its `name`, and `thing` that set, or null for an icon that is made on the spot, `IconData(0xe800, fontFamily: 'Shop')`
 */

const found = new WeakMap()
/**
 * Places of a file that have an icon, in order.
 * @param {ReturnType<typeof import('./module.js').parseDart>} mod
 * @returns {Place[]}
 */
export function placesIn(mod, libraries) {
  const known = found.get(mod)
  if (known?.version === libraries.version) return known.places
  const at = { code: mod.code, libraries, scope: mod.unit }
  const places = standing(mod, (node, path, isWidget) => {
    if (node.type === 'Member') {
      const thing = classAt(node.value, at)
      const glyph = thing && iconNamed(thing, node.name, libraries)
      return glyph && !thing.gives?.has(node.name) ? { thing, name: node.name, at: node.at, glyph } : null
    }
    if (node.type !== 'Call') return null
    const { name, prefix, way } = madeIn(node) ?? {}
    if (!name) return null
    const thing = behindName(libraries, libraries.find(mod.unit, name, prefix))
    if (thing?.gives?.has(way) && node.callee.type === 'Member') {
      const style = styleIn(thing, way, node)
      const glyph = iconNamed(thing, way, libraries, style ?? null)
      return glyph ? { thing, name: way, at: node.callee.at, style, glyph } : null
    }
    // Only a class of this kind is worth to be looked into.
    const glyph = /Icon/.test(name) && !isWidget(node) ? made(node, at, 0) : undefined
    return isGlyph(glyph) ? { thing: null, name: null, glyph } : null
  })
  found.set(mod, { version: libraries.version, places })
  return places
}

/**
 * The same as an edit names them: `was` is the name in the set, and `source` the address of that.
 * @returns {(Place & { was: string | null, source: string | null })[]}
 */
export function picturesIn(mod) {
  const { libraries, addressOf } = librariesNow()
  return placesIn(mod, libraries).map((place) => ({ ...place, was: place.name, source: (place.thing && addressOf?.(place.thing)) ?? null }))
}

/** The icon that a widget itself is told, if it does nothing but show one. */
export const shownIn = (mod, element, libraries) => (isIconWidget(element.thing, libraries) ? (placesIn(mod, libraries).find((place) => place.holder === element) ?? null) : null)

/**
 * Whether another set can give an icon to a place. A widget that only shows an icon may be made another one for that.
 * @returns {{ widget: object, thing: Thing } | null} the call of such a widget
 */
export function widgetOf({ path, holder }, libraries) {
  if (!holder || !isIconWidget(holder.thing, libraries)) return null
  const [first] = placesOf(holder.node)
  return first && path.includes(first) ? { call: holder.node, thing: holder.thing } : null
}
export const takesFrom = (place, set, libraries) => Boolean(widgetOf(place, libraries)) || kindOfSet(set, libraries) === place.glyph.kind

/** The place that an edit is about, wherever it stands by now. */
export function placeFor(mod, edit, libraries) {
  const set = setBy(edit.from ?? edit.source, libraries)
  return placeOf(placesIn(mod, libraries), edit, ({ name, thing }) => name === edit.was && (name === null || thing === set))
}
