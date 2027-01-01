// How a text looks. What it is told is a style in layers: one that has a name, `titleLarge` of the theme, or one that the code makes,
// `GoogleFonts.inter(fontSize: 16)`, and what is changed in it on the way to the text, `titleLarge?.copyWith(fontSize: 20)`.
import { isOwn } from '../classes.js'
import { children } from '../nodes.js'
import { homeOf, typeAround } from './names.js'
import { givenIn } from './narrow.js'
import { elsewhere, follow, isPlain, needed } from './pen.js'
import { isPicked, isTold, markOf, placed, real } from './told.js'
import { addedAs, argOf, bare, calledIn, canBeConst, chosenIn, isSure, madeIn, madeOnce, pathOf, placesOf, sharedAs, textOf, themed, valueOf } from './values.js'
import { color, named, number, size, weight } from './measures.js'

/**
 * One step from a style to the one that a text gets. `node` is all of it, `inner` the style that it begins with, and `call` what is told there, `names` by which names.
 * An own one is made by TextStyle itself, `copyWith`, and a maker is a function that has a font of its own. `base` is what that calls the style to begin with, and `font` a style that only its font is taken from.
 * An extension may have a name for a change, `style.bold`, and then `says` is the code behind that.
 * @typedef {{ node: object, inner: object | null, call?: object, names: Record<string, Called>, isOwn?: boolean, isMaker?: boolean, base?: string, font?: string, told?: import('./libraries.js').Told[], says?: Style & { at: import('./values.js').Place } }} Layer
 * @typedef {{ name: string | null, place: number, isNeeded?: boolean }} Called what is told without a name has its place
 * @typedef {{ layers: Layer[], root: object | null, type: string | null }} Style the last word first. `root` is what all of them begin with, and `type` its name
 */

const picked = (type, words) => ({
  read: (node) => Object.keys(words).find((key) => words[key] === chosenIn(node)) ?? null,
  write: (value) => ({ text: `${type}.${words[value]}`, isConst: true }),
})
/** What a style says: how the look begins to say it, what TextStyle calls it, and how its value is said. */
export const PARTS = {
  fontSize: ['text-', 'fontSize', { ...size, read: (node, d) => named(size.read(node, d)) }],
  weight: ['font-', 'fontWeight', weight],
  color: ['text-', 'color', color],
  leading: ['leading-', 'height', number()],
  tracking: ['tracking-', 'letterSpacing', number(1, (n) => `[${n}px]`)],
  italic: ['', 'fontStyle', picked('FontStyle', { italic: 'italic', 'not-italic': 'normal' })],
  line: ['', 'decoration', picked('TextDecoration', { underline: 'underline', 'line-through': 'lineThrough', 'no-underline': 'none' })],
}
/** What TextStyle is told for a class: `text-20` is `fontSize: 20`. @returns {{ name: string, text: string, isConst: boolean }} */
export function toldFor(property, util, d) {
  const [prefix, name, how] = PARTS[property]
  return { name, ...how.write(util.slice(prefix.length), d) }
}
const PROPS = ['typo', ...Object.keys(PARTS)]
const isFont = (property) => property === 'weight' || property === 'italic'

/** The same as other functions call them. What there is but one type for may go by any name. */
const CALLED = {
  fontSize: [/^(double|num|int)$/, /^(font_?|text_?)?size$/i],
  weight: [/^FontWeight$/, /(?:)/],
  color: [/^Color$/, /^(font_?|text_?)?colou?r$/i],
  leading: [/^(double|num)$/, /^(line_?)?height$/i],
  tracking: [/^(double|num)$/, /^(letter_?)?spacing$/i],
  italic: [/^FontStyle$/, /(?:)/],
  line: [/^TextDecoration$/, /(?:)/],
}
const OWN = Object.fromEntries(Object.entries(PARTS).map(([property, [, name]]) => [property, { name, place: -1 }]))
const called = new WeakMap()
/** @returns {Record<string, Called>} */
export function namesOf(told) {
  if (!called.has(told)) {
    const places = told.filter((one) => !one.named)
    called.set(told, Object.fromEntries(Object.entries(CALLED).flatMap(([property, [type, name]]) => {
      const own = told.find((one) => type.test(one.kind?.name ?? '') && name.test(one.name))
      return own ? [[property, { name: own.named ? own.name : null, place: own.named ? -1 : places.indexOf(own), isNeeded: own.required }]] : []
    })))
  }
  return called.get(told)
}
const argAt = ({ call, names }, property) => {
  const own = names[property]
  return !own || !call ? null : own.name ? argOf(call, own.name) : (placesOf(call)[own.place] ?? null)
}

/** What has a style by name: `titleLarge` of the theme, or a constant of the project. */
function typeOf(node, at) {
  const path = pathOf(node, at)
  if (!path) return null
  if (path[0] !== 'Theme') {
    const called = calledIn(path, at)
    return called.length === 2 && isOwn(called.join('.')) ? called.join('.') : null
  }
  if (path[1] === 'textTheme') return path.length === 3 ? path[2] : null
  // The rest of the theme are parts that the app has made, by their classes.
  const name = path.slice(1).join('.')
  return path.length > 2 && addedAs(name, at)?.name === 'TextStyle' ? name : null
}
/** Whether what a function gives may be nothing, `static TextStyle? title(…)`, or what a name stands for: `final title = bodySmall?.copyWith(…);` is nothing where there is no `bodySmall`. */
function isLoose(node, at, deep = 0) {
  const e = bare(node)
  if (e?.type === 'Call' && givenIn(e, at)?.maybe) return true
  if (e?.type === 'Name') {
    const made = deep < 5 && !typeAround(e.name, at) ? madeOnce(e.name, at) : null
    return Boolean(made) && !isSure(made.node, at) && isLoose(made.node, { ...at, way: made.way }, deep + 1)
  }
  // Without a name for it, what comes behind such a step is left out with it.
  for (let one = deep ? e : null; one; one = one.type === 'Call' ? one.callee : one.type === 'Member' ? one.value : null) if (one.type === 'Member' && one.sign === '?.') return true
  return false
}
/** A style of the theme may be missing, and then there is nothing to change in it. So may one that the app sets as it starts, `static TextStyle? title;`. */
function isMaybe(node, at) {
  if (!node || isSure(node, at)) return false
  const path = pathOf(node, at) ?? []
  if (path[0] !== 'Theme') return Boolean(path.length && sharedAs(path, at)?.maybe) || (path.length < 2 && isLoose(node, at))
  if (path.length < 3) return false
  // Only what an app has added itself may be there for sure.
  return /^[a-z]/.test(path[1]) || Boolean(addedAs(path.slice(1).join('.'), at)?.maybe)
}
/** The type of what a class has from another one: from the one that it is made of, or that it adds something to, `extension Loud on Text`. */
function typeFrom(name, { way, libraries, scope }) {
  const home = way.find((one) => one.type === 'Class')
  if (!home || !libraries || homeOf(way, name)) return null
  for (const from of [...home.on, home.parent]) {
    for (let thing = from && libraries.find(scope, from.name, from.prefix), n = 0; thing && n < 20; thing = libraries.parentOf(thing), n++) {
      const kind = libraries.fieldOf(thing, name)
      if (kind) return kind
    }
  }
  return null
}
/** One that a widget may be told or not, `final TextStyle? style;`, and what is changed in it has to be seen without it too. */
function isOpen(node, at) {
  const e = bare(node)
  if (e !== node) return false
  if (e.type === 'Name') return Boolean((typeAround(e.name, at) ?? typeFrom(e.name, at))?.maybe)
  if (e.type !== 'Member' || e.value.type !== 'Name' || e.value.name !== 'widget') return false
  const [widget] = at.way.findLast((one) => one.type === 'Class')?.parent?.args?.list ?? []
  return Boolean(widget && at.libraries?.find(at.scope, widget.name)?.fields?.get(e.name)?.kind.maybe)
}
/** Whether a part of a style stands behind a name that has always had one: `final title = …;` and then `title.fontSize! * 2`. */
function isAssured(node, whole, { root }, at) {
  const here = placed(whole)
  if (here.type !== 'Name' || (node.start >= here.start && node.start < here.end)) return false
  return !(typeAround(here.name, at)?.maybe ?? (root && (isMaybe(root, at) || isOpen(root, at))))
}
function typeIn(value, at) {
  if (!isOwn(value)) return { text: themed(['textTheme', value], at), isConst: false, isMaybe: true }
  const kind = addedAs(value, at)
  return kind ? { text: themed(value.split('.'), at), isConst: false, isMaybe: kind.maybe } : { text: value, isConst: true, isMaybe: false }
}

/** The same for a place where there has to be a style: `DefaultTextStyle(style: titleLarge!, …)`. */
function typeFor(value, at, isNeeded) {
  const next = typeIn(value, at)
  return isNeeded && next.isMaybe ? { ...next, text: `${next.text}!`, isMaybe: false } : next
}

/** @returns {Layer | null} */
function layerOf(node, at) {
  const e = bare(node)
  const { libraries, scope } = at
  if (e?.type === 'Member') {
    const said = libraries?.ofStyle(scope).get(e.name)
    if (!said || said.told) return null
    const { code, node: value } = valueOf(said.value)
    const place = { code, libraries, scope: said.unit, way: [], ofStyle: true }
    return { node: e, inner: e.value, names: {}, says: { ...(value ? styleOf(value, place) : { layers: [], root: null, type: null }), at: place } }
  }
  if (e?.type !== 'Call') return null
  const made = madeIn(e)
  if (made && (made.name ?? 'TextStyle') === 'TextStyle' && !made.way) return { node: e, call: e, inner: null, names: OWN, isOwn: true }
  const { callee } = e
  const inner = callee.type === 'Member' ? callee.value : null
  // Code of an extension does not say what it changes.
  const name = inner || at.ofStyle ? callee.name : null
  if (name === 'copyWith') return { node: e, call: e, inner, names: OWN, isOwn: true }
  // A copy may be told what to change in a style, `const TextStyle(fontSize: 16).merge(style)`, and none of that is said here.
  if (name === 'merge' && inner && e.args.list.length === 1 && e.args.list[0].value.type === 'Told') return { node: e, inner, names: {} }
  const told = made?.name && made.way ? libraries?.styleBy(libraries.find(scope, made.name, made.prefix), made.way) : callee.type === 'Name' ? libraries?.find(scope, callee.name)?.told : null
  if (told) {
    const base = told.find((one) => one.named && one.kind?.name === 'TextStyle')?.name
    return { node: e, call: e, inner: (base && argOf(e, base)?.value) ?? null, names: namesOf(told), isMaker: true, base }
  }
  const more = name ? libraries?.ofStyle(scope).get(name)?.told : null
  return more ? { node: e, call: e, inner, names: namesOf(more), font: more.find((one) => one.named && one.kind?.name === 'TextStyle')?.name, told: more } : null
}
/** @returns {Style} */
function styleOf(node, at) {
  const layers = []
  let root = node
  while (root && !typeOf(root, at)) {
    const layer = layerOf(root, at)
    if (!layer) break
    layers.push(layer)
    root = layer.inner
  }
  return { layers, root, type: root && typeOf(root, at) }
}

/** What only hands on what the style below says already, `fontWeight: titleLarge.fontWeight`. */
function isSame(node, name, root, at) {
  const [path, below] = [pathOf(node, at), root && pathOf(root, at)]
  return Boolean(path && below) && path.length === below.length + 1 && path.at(-1) === name && below.every((part, i) => part === path[i])
}
/** Where a style says something, the last word first. One that is `isFar` is in the code of an extension. */
function tellersOf({ layers, root }, property, at) {
  return layers.flatMap((layer) => {
    if (layer.says) {
      const [first] = tellersOf(layer.says, property, layer.says.at)
      return first ? [{ layer, node: first.node, at: first.at, isFar: true }] : []
    }
    const arg = argAt(layer, property)
    return arg && !isSame(arg.value, PARTS[property][1], root, at) ? [{ layer, arg, node: arg.value, at }] : []
  })
}
/** What layers say, in the way that TextStyle itself is told it. */
function saidBy(style, layers, d) {
  const found = new Map()
  for (const layer of layers) {
    for (const [property, [, name, how]] of layer.says ? Object.entries(PARTS) : []) {
      const [first] = tellersOf(layer.says, property, layer.says.at)
      const value = first ? how.read(first.node, { ...d, at: first.at }) : null
      if (value !== null && !found.has(name)) found.set(name, how.write(value, d))
    }
    const whole = { ...layer, call: real(layer.call) }
    for (const arg of whole.call?.args.list ?? []) {
      const property = Object.keys(layer.names).find((one) => argAt(whole, one) === arg)
      const name = layer.isOwn ? arg.name : property && PARTS[property][1]
      if (name && !found.has(name) && !isSame(arg.value, name, style.root, d.at)) found.set(name, { text: textOf(d.at, arg.value), isConst: canBeConst(arg.value, d.at) })
    }
  }
  return found
}
/** A style that says so much, of another one or by itself. */
function made(next, said) {
  const text = [...said].map(([name, one]) => `${name}: ${one.text}`).join(', ')
  if (!next) return { text: `TextStyle(${text})`, isConst: [...said.values()].every((one) => one.isConst) }
  return !said.size ? next : { text: `${next.text}${next.isMaybe ? '?' : ''}.copyWith(${text})`, isConst: false }
}

const plainly = (text) => text.replace(/\s+/g, '')
/** Tells one layer something. What it has said about that until now goes. */
function tell(pen, layer, property, written) {
  const told = argAt(layer, property)
  told ? pen.swap(told.value, written) : pen.add(layer.call, layer.names[property].name ?? '', written)
}
/** What goes without a name has to stand right behind the others. */
const canTell = (layer, property) => {
  const own = layer.names[property]
  return Boolean(own && layer.call) && (Boolean(own.name) || own.place <= placesOf(layer.call).length)
}

/** Whether a layer says itself which letters there are. A weight that it is told finds the right file then. */
const bringsLetters = ({ isMaker, told, font, call }) => Boolean(isMaker || (told && [font, 'fontFamily'].some((name) => name && argOf(call, name))))

/**
 * A theme may know which letters its styles have, and a way to get them in another weight, for which there is a file of its own: `bodyMedium.override(fontFamily: theme.bodyMediumFamily, fontWeight: …)`.
 * @returns {{ name: string, told: string[], names: Record<string, Called> } | null}
 */
function fetchedBy({ type }, at) {
  const [home, key, ...more] = type?.split('.') ?? []
  const { libraries, scope } = at
  const has = (name) => libraries?.hasField(libraries.heldBy(libraries.find(scope, home)), name)
  if (!key || more.length || !has(`${key}Family`)) return null
  for (const [name, { told }] of libraries.ofStyle(scope)) {
    const isUsual = told?.find((one) => one.name === 'useGoogleFonts')
    if (!isUsual || !told.some((one) => one.name === 'fontFamily')) continue
    const family = themed([home, `${key}Family`], at)
    const isOnline = has(`${key}IsCustom`) ? `!${themed([home, `${key}IsCustom`], at)}` : `GoogleFonts.asMap().containsKey(${family})`
    return { name, told: [`fontFamily: ${family}`, `useGoogleFonts: ${isOnline}`], names: namesOf(told) }
  }
  return null
}

/**
 * Changes one thing that a style in layers says.
 * @param {{ text: string, isConst: boolean } | null} written null takes it away wherever it is said
 * @returns {boolean} false when there is more to do, once the code has been read again
 */
function say(pen, d, whole, style, property, written) {
  const { at } = d
  const { layers, root, type } = style
  const [, name] = PARTS[property]
  const tellers = tellersOf(style, property, at)
  const [first] = tellers
  if (isFont(property)) {
    // Each weight is a file of its own, so whatever brings that has to know it too: `override(font: GoogleFonts.inter(fontWeight: …), fontWeight: …)`.
    const usual = type ? { text: `${plainly(textOf(at, root))}${isMaybe(root, at) ? '?' : ''}.${name}`, isConst: false } : null
    for (const { call, font } of layers) {
      const inner = font && argOf(call, font) ? layerOf(argOf(call, font).value, at) : null
      const told = inner?.isMaker && canTell(inner, property) ? argAt(inner, property) : undefined
      if (told === undefined || (!told && !written)) continue
      const next = written ?? usual
      if (told && next && plainly(textOf(at, told.value)) === plainly(next.text)) continue
      next ? tell(pen, inner, property, next) : pen.drop(inner.call, told)
      return false
    }
    const deep = written && tellers.slice(1).find(({ layer, node }) => layer.isMaker && textOf(at, node) !== written.text)
    if (deep) return pen.swap(deep.node, written), false
  }
  if (!written) {
    if (!first) return true
    const { layer, arg, isFar } = first
    if (isFar) {
      // A name for a change that says nothing else goes with it.
      if (Object.keys(PARTS).some((one) => one !== property && tellersOf(layer.says, one, layer.says.at).length)) throw elsewhere()
      pen.swap(layer.node, { text: textOf(at, layer.inner), isConst: false })
    } else {
      const { place, isNeeded } = layer.names[property]
      if (isNeeded) throw needed()
      if (place >= 0 && place < placesOf(layer.call).length - 1) throw elsewhere()
      if (layer.isOwn && layer.inner && real(layer.call).args.list.length === 1 && !isTold(arg.value)) pen.swap(layer.node, { text: textOf(at, placed(layer.inner)), isConst: false, isWhole: true })
      else pen.drop(layer.call, arg)
    }
    return tellers.length === 1
  }
  if (first && !first.isFar) return pen.swap(first.node, written), true
  // What is said after a style that copies are told would count for all of them, so it goes to what there is without that.
  const isUsual = ({ node }) => Boolean(markOf(node).told ?? markOf(node).beside)
  const open = layers.slice(0, first ? layers.indexOf(first.layer) : undefined).filter((layer) => canTell(layer, property)).sort((a, b) => isUsual(b) - isUsual(a))
  const bringer = isFont(property) ? open.find(bringsLetters) : null
  const fetched = isFont(property) && !first && !bringer ? fetchedBy(style, at) : null
  if (fetched) {
    const more = open.find((layer) => layer.told)
    const own = more && argAt(more, property)
    if (own) pen.swap(own.value, written)
    const text = [...fetched.told, ...(own ? [] : [`${fetched.names[property].name}: ${written.text}`])].join(', ')
    more ? pen.add(more.call, '', { text, isConst: false }) : pen.extend(root, `${isMaybe(root, at) ? '?' : ''}.${fetched.name}(${text})`)
  } else if (bringer ?? open[0]) tell(pen, bringer ?? open[0], property, written)
  else pen.extend(whole, `${!layers.length && isMaybe(root, at) ? '?' : ''}.copyWith(${name}: ${written.text})`)
  return true
}

/**
 * Puts a style with a name where the layers begin. What they say stays, but for what they have taken from the one before.
 * @param {string | undefined} util
 * @param {boolean} isNeeded whether there has to be a style
 */
function retype(pen, d, whole, style, util, isNeeded) {
  const { at } = d
  const { layers, root, type } = style
  if (!util) return void pen.swap(whole, { ...made(null, saidBy(style, layers, d)), isWhole: true })
  /** What stands behind a style that may be missing has to know that. */
  const put = (node, above) => {
    const next = typeFor(util.slice(10), at, isNeeded || isAssured(node, whole, style, at))
    const sign = above?.node.callee?.type === 'Member' ? above.node.callee : above?.node.type === 'Member' ? above.node : null
    const isLinked = Boolean(sign) && bare(sign.value) === bare(node)
    const { end } = placed(node)
    const between = isLinked ? pen.mod.code.slice(end, sign.at.start) : ''
    pen.swap(node, { ...next, isWhole: true })
    if (isLinked && next.isMaybe && !between.includes('?')) pen.s.appendLeft(end + between.lastIndexOf('.'), '?')
    if (isLinked && !next.isMaybe && between.includes('?')) pen.s.remove(end + between.indexOf('?'), end + between.indexOf('?') + 1)
  }
  if (!root) {
    const last = layers.at(-1)
    const next = typeFor(util.slice(10), at, isNeeded || isAssured(last.node, whole, style, at))
    if (last.base) return pen.add(last.call, last.base, next)
    const said = saidBy(style, [last], d)
    return said.size ? pen.swap(last.node, { ...made(next, said), isWhole: true }) : put(last.node, layers.at(-2))
  }
  put(root, layers.at(-1))
  const [[home, key, ...more], [goal, to, ...further]] = [type ?? '', util.slice(10)].map((name) => name.split('.'))
  if (!to || home !== goal || more.length || further.length) return
  const { libraries, scope } = at
  const has = (name) => libraries.hasField(libraries.heldBy(libraries.find(scope, home)), name)
  const gone = []
  for (const layer of layers) {
    const { call, told, font } = layer
    if (!told?.some((one) => one.name === 'fontFamily')) continue
    // The letters of the style before. Those of the new one come with it, but for another weight of them.
    const family = argOf(call, 'fontFamily')
    if (family && pathOf(family.value, at)?.at(-1) === `${key}Family`) continue
    if (told.find((one) => one.name === 'useGoogleFonts')?.value === 'true') {
      if (family && has(`${to}Family`)) pen.swap(family.value, { text: themed([home, `${to}Family`], at), isConst: false })
      continue
    }
    const own = [font, 'fontFamily', 'useGoogleFonts', 'package'].flatMap((name) => (name && argOf(call, name)) || [])
    const isOther = Object.keys(PARTS).some((property) => isFont(property) && argAt(layer, property) && !isSame(argAt(layer, property).value, PARTS[property][1], root, at))
    const fetched = own.length && isOther ? fetchedBy({ type: util.slice(10) }, at) : null
    if (fetched) pen.s.overwrite(own[0].start, own[0].end, fetched.told.join(', '))
    const rest = own.slice(fetched ? 1 : 0)
    if (rest.length) pen.drop(call, ...rest)
    gone.push(...own)
  }
  const visit = (node) => {
    if (node === root || gone.includes(node)) return
    const path = node.type === 'Member' ? pathOf(node, at) : null
    const tail = path?.length === 3 && path[1] === home && path[2].startsWith(key) ? path[2].slice(key.length) : null
    if (tail !== null && /^([A-Z]|$)/.test(tail) && node.name === path[2] && has(to + tail)) return void pen.s.overwrite(node.at.start, node.at.end, to + tail)
    for (const child of children(node)) visit(child)
  }
  visit(whole)
}

/** The look of a text that is told its style at the end of such a path. @returns {import('./parts.js').Part} */
export const letters = (path) => ({
  props: PROPS,
  read(d) {
    const { arg, isStuck, missing } = follow(d.call, path)
    if (missing) return { classes: [], can: missing.length < path.length || d.told.has(path[0]) ? PROPS : [] }
    if (isStuck || isPicked(arg.value)) return { classes: [], can: [], busy: PROPS }
    const style = styleOf(arg.value, d.at)
    const classes = style.type ? [`textstyle-${style.type}`] : []
    // Each copy tells what the style is that this one begins with, and here is only said what is changed in it.
    const isTheirs = bare(style.root)?.type === 'Told'
    const [can, busy] = isTheirs ? [[], ['typo']] : [['typo'], []]
    for (const [property, [prefix, , how]] of Object.entries(PARTS)) {
      const [first] = tellersOf(style, property, d.at)
      const value = first ? how.read(first.node, { ...d, at: first.at }) : null
      if (value !== null) classes.push(prefix + value)
      ;((first ? value !== null || isPlain(first.node, first.at) : !isTheirs) ? can : busy).push(property)
    }
    return { classes, can, busy }
  },
  write(pen, d, look, changed) {
    const { call: holder, arg, isStuck, missing } = follow(d.call, path)
    if (isStuck) throw elsewhere()
    const { at } = d
    const style = arg ? styleOf(arg.value, at) : { layers: [], root: null, type: null }
    const { layers, root } = style
    const isNeeded = !missing?.[1] && !pen.mayMiss(holder, path.at(-1))
    const writtenAs = (property) => {
      const util = look.get(property)
      if (!util) return null
      const { text, isConst } = toldFor(property, util, d)
      return { text, isConst }
    }
    const isTyped = changed.includes('typo')
    const heavier = isTyped ? null : changed.find((property) => isFont(property) && look.get(property))
    const isFetched = Boolean(heavier && fetchedBy(style, at))
    if (isFetched || layers.length > 1 || layers.some((layer) => !layer.isOwn) || (arg && isTold(arg.value))) {
      const next = isTyped ? 'typo' : isFetched ? heavier : changed[0]
      const isDone = next === 'typo' ? (retype(pen, d, arg.value, style, look.get('typo'), isNeeded), true) : say(pen, d, arg.value, style, next, writtenAs(next))
      const left = changed.filter((property) => property !== next || !isDone)
      if (left.length) pen.again(() => {}, left)
      return
    }
    const call = layers[0]?.call
    // One thing of the style changes after the other, and all around it stays the way it was written. What comes goes first, so that it never stands there empty in between.
    const one = !isTyped && call ? (changed.find((property) => look.get(property)) ?? changed[0]) : null
    const now = one ? [one] : changed.filter((property) => property !== 'typo')
    if (now.length < changed.length && one) pen.again(() => {}, changed.filter((property) => property !== one))
    const said = now.map((property) => ({ name: PARTS[property][1], written: writtenAs(property) }))
    if (one) {
      const [{ name, written }] = said
      const own = argOf(call, name)
      if (own && written) return pen.swap(own.value, written)
      if (!own && written) return pen.add(call, name, written)
      if (own && call.args.list.length > 1) return pen.drop(call, own)
      if (!own) return
    }
    const type = look.get('typo')
    const next = isTyped ? (type ? typeFor(type.slice(10), at, isNeeded) : null) : root && (call || !isOpen(root, at) ? { text: textOf(at, root), isConst: false, isMaybe: isMaybe(root, at) } : { text: `(${textOf(at, root)} ?? const TextStyle())`, isConst: false })
    // What is changed in the style, as it is written now and with the news.
    const kept = (call?.args.list ?? []).filter((a) => !said.some((one) => one.name === a.name)).map((a) => [a.name, { text: textOf(at, a.value), isConst: canBeConst(a.value, at) }])
    const all = new Map([...kept, ...said.flatMap(({ name, written }) => (written ? [[name, written]] : []))])
    // One that stands alone is told of nothing that it could be taken from.
    if (!next && !all.size && !d.isAlone) return pen.clear(d.call, path)
    const written = { ...made(next, all), isStyle: true }
    arg ? pen.swap(arg.value, written) : pen.put(d.call, path, written)
  },
})
