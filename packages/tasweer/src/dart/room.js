// How much room there is for a widget. In Flutter a row is as wide as its widgets like, and a page that scrolls as high. A field, a list or `double.infinity` takes all
// the room that there is, and where that has no end the app stops. So the code is looked through for both sides of it: what becomes of a widget without an end, and
// whether there is one in a place. Along `x` it is the width, and along `y` the height.
import { children } from '../nodes.js'
import { functionOf, OF_FLUTTER } from './libraries.js'
import { AROUND } from './look.js'
import { librariesNow } from './module.js'
import { madeBy } from './names.js'
import { codeOf, keyOf, scanOf, treeOf } from './uses.js'
import { argOf, bare, chosenIn, madeIn, numberOf, placesOf, valueOf } from './values.js'
import { ways } from './ways.js'

/**
 * @typedef {'x' | 'y'} Axis
 * The code around a value. `told` is what the class or the function there is told, by the names that its code has for that, `home` the class of which the value is a constant, and `abroad` finds what the file does not know yet.
 * @typedef {{ unit: import('./libraries.js').Unit, scan: import('./uses.js').Scan | null, told: Map<string, Value>, home?: import('./libraries.js').Thing | null, abroad?: (name: string) => import('./libraries.js').Thing | null }} Site
 * @typedef {{ node: object | null, site: Site }} Value something in the code, and where that is
 * @typedef {{ thing: import('./libraries.js').Thing, how: string, name: string }} Widget what a call makes, by a name that is known here if there is one
 */

/** What becomes of a widget that has no end along an axis, from the best to the worst. */
export const FINE = 0
/** It works and looks worse: a long text goes on in one line, and what was kept apart stands together. */
export const WORSE = 1
/** Nobody can tell. */
export const UNKNOWN = 2
/** It shows all that is in it, and so there is nothing to scroll. */
export const WANTS = 3
/** Nobody would see it: a line is as long as there is room for it. */
export const GONE = 4
/** The app stops. */
export const STOPS = 5
/** It is the whole app, which stands in nothing. */
export const WHOLE = 6

const worst = (list) => Math.max(FINE, ...list)
const other = { x: 'y', y: 'x' }
const NONE = new Map()

/** So many names may lead from one to another. */
const DEEP = 24
/** So much is looked at for one answer. No page of an app has more, but code that leads to itself has. */
const MANY = 20_000
let [deep, many, steps] = [0, 0, 0]
/** Follows a name, for as long as that leads somewhere. */
function follow(go, instead) {
  if (!deep) steps = 0
  if (deep > DEEP || ++steps > MANY) return instead
  deep++
  try {
    return go()
  } finally {
    deep--
  }
}

// --- What stands behind a name ----------------------------------------------------------------------------------------------------

/** @returns {Site} the code that has a node of a file in it, with `way` from the file down to that */
export function siteOf(way, { unit, abroad }) {
  // Most of what is asked needs no names, and a long class has many of them.
  return {
    unit,
    get scan() {
      return way[1] ? scanOf(way[1]) : null
    },
    told: NONE,
    abroad,
  }
}
const placed = new WeakMap()
/** By which name the code there knows something. */
function nameIn({ scan }, node) {
  if (!scan) return node.type === 'Name' ? node.name : null
  if (!placed.has(scan)) placed.set(scan, new Map([...scan.asked.values()].flat().map((way) => [way.node, way])))
  const way = placed.get(scan).get(node)
  return way ? keyOf(node, way) : null
}
/** The name of something that a function makes for itself, or of what a class has. */
const keyBy = (name, home) => (!home || home.type === 'Class' || home.type === 'File' ? name : `${name}@${home.start}`)

/** What a function is told by a call. */
function toldBy({ params, start }, { args }, site, inner) {
  const told = new Map()
  const places = args.list.filter((arg) => !arg.name)
  for (const param of params?.list ?? []) {
    const arg = param.named ? args.list.find((one) => one.name === param.name) : places.shift()
    if (arg || param.optional) told.set(`${param.name}@${start}`, arg ? { node: arg.value, site } : { node: param.value ?? null, site: inner })
  }
  return told
}
/** What a widget is told by a call, with what it usually has where the call says nothing. */
function toldTo({ thing, how }, call, site) {
  const told = new Map()
  const places = placesOf(call)
  for (const { name, inside = name, named, required, value } of librariesNow().libraries.toldBy(thing, how)) {
    const arg = named ? argOf(call, name) : places.shift()
    if (arg) told.set(inside, { node: arg.value, site })
    else if (!required) told.set(inside, { node: value ? valueOf(value).node : null, site: { unit: thing.unit, scan: null, told: NONE } })
  }
  return told
}

/**
 * What a name of the code stands for, or a function of it that is called there.
 * @returns {Value[] | null} null when nobody can tell
 */
function behind(e, site) {
  // `widget.builder?.call(context)` is the same as `widget.builder(context)`.
  const of = e.type !== 'Call' ? e : e.callee.type === 'Member' && e.callee.name === 'call' ? bare(e.callee.value) : e.callee
  if (of.type !== 'Name' && of.type !== 'Member') return null
  const key = nameIn(site, of)
  const name = key?.replace(/^widget\./, '')
  if (site.told.has(name)) return [site.told.get(name)]
  const made = (name && site.scan?.made.get(name)) ?? []
  // A class may leave it to those that are made of it, `Widget buildWithChild(BuildContext context, Widget? child);`.
  if (made.some(({ node }) => node.body?.type === 'NoBody')) return null
  if (made.length) {
    return made.flatMap(({ node }) => {
      if (node.type === 'Made' || node.type === 'Assign') return [{ node: node.value ?? node.right, site }]
      const told = e.type === 'Call' ? toldBy(node, e, site, site) : NONE
      return given(node.body, told.size ? { ...site, told: new Map([...site.told, ...told]) } : site)
    })
  }
  const isFar = of.type === 'Member' && of.value.type === 'Name' && /^_?[A-Z]/.test(of.value.name)
  // `widget.options.width` is what these options were told.
  if (e.type === 'Member' && !isFar && name?.includes('.')) return follow(() => behind(bare(e.value), site)?.flatMap((value) => partOf(value, e.name) ?? []), null)
  // A constant may stand on another one of its class: `static const wide = SizedBox(width: size);`.
  const isNear = of.type === 'Name' && Boolean(site.home?.fixed?.has(of.name))
  const thing = isNear ? site.home : of.type === 'Name' || isFar ? librariesNow().libraries.find(site.unit, isFar ? of.value.name : of.name) : null
  if (e.type !== 'Call') {
    const value = isFar || isNear ? thing?.fixed?.get(of.name)?.value : thing?.sort === 'value' ? thing.value : null
    return value ? [{ node: valueOf(value).node, site: { unit: thing.unit, scan: null, told: NONE, home: isFar || isNear ? thing : null } }] : null
  }
  // `Gaps.of(48)` is a function that a class of the app keeps.
  const home = isFar && thing && !OF_FLUTTER.test(thing.unit.path) ? codeOf(thing)?.own : null
  const own = home ? (home.made.get(of.name)?.[0].node ?? null) : thing?.sort === 'function' ? functionOf(thing) : null
  if (!own?.params) return null
  const inner = { unit: thing.unit, scan: home ?? scanOf(own), told: NONE }
  return given(own.body, { ...inner, told: toldBy(own, e, site, inner) })
}

/** What a thing was told by a name, where the code makes it. @returns {Value[] | null} */
function partOf({ node, site }, name) {
  const e = bare(node)
  if (e?.type === 'Name' || e?.type === 'Member') return follow(() => behind(e, site)?.flatMap((value) => partOf(value, name) ?? []), null)
  const made = madeIn(e)
  const thing = made?.name ? librariesNow().libraries.find(site.unit, made.name, made.prefix) : null
  if (!thing?.ways?.has(made.way)) return null
  const told = toldTo({ thing, how: made.way }, made.call, site).get(name)
  return told ? [told] : null
}

/** Something that is written out: null, or a choice by its name. All else that is known not to be null is a thing of its own. */
export function plain({ node, site }) {
  const e = bare(node)
  if (!e || e.type === 'Null') return null
  const chosen = e.type === 'Name' ? null : chosenIn(e)
  if (chosen) return chosen
  if (e.type !== 'Name' && e.type !== 'Member') return ['String', 'Number', 'Bool', 'List', 'Table', 'Function'].includes(e.type) || madeIn(e)?.name ? e : undefined
  const values = follow(() => behind(e, site), null)
  return values?.length === 1 ? follow(() => plain(values[0])) : undefined
}
/** Whether a condition holds. Undefined when only the app knows. */
function truth({ node, site }) {
  const e = bare(node)
  const of = (one) => truth({ node: one, site })
  switch (e?.type) {
    case 'Bool': return e.value
    case 'Unary': return e.sign === '!' && of(e.value) !== undefined ? !of(e.value) : undefined
    case 'Name': case 'Member': {
      const values = follow(() => behind(e, site), null)
      return values?.length === 1 ? follow(() => truth(values[0])) : undefined
    }
    case 'Binary': {
      if (e.sign === '&&' || e.sign === '||') {
        const [a, b] = [of(e.left), of(e.right)]
        const ends = e.sign === '||'
        return a === ends || b === ends ? ends : a === undefined || b === undefined ? undefined : !ends
      }
      if (e.sign !== '==' && e.sign !== '!=') return undefined
      const [a, b] = [e.left, e.right].map((one) => plain({ node: one, site }))
      if (a === undefined || b === undefined || (typeof a === 'object' && typeof b === 'object' && a && b)) return undefined
      return (a === b) === (e.sign === '==')
    }
  }
  return undefined
}
/** What a value may turn out to be there. */
const waysOf = (e, site) => {
  const is = (e.type === 'Choice' || e.type === 'IfElement') && !e.shape ? truth({ node: e.test, site }) : undefined
  return is === undefined ? ways(e) : [is ? e.yes : e.no].filter(Boolean)
}

/** What a function gives back, but for the ways that it does not take there. @returns {Value[]} */
function given(body, site) {
  const found = []
  /** Tells whether the function ends with it. */
  const visit = (node) => {
    switch (node?.type) {
      case undefined: case 'Function': case 'NamedFunction': return false
      case 'Gives': case 'Return':
        if (node.value) found.push({ node: node.value, site })
        return true
      case 'Block': return node.list.some(visit)
      case 'If': {
        const is = node.shape ? undefined : truth({ node: node.test, site })
        return is === undefined ? [node.yes, node.no].map(visit).every(Boolean) : visit(is ? node.yes : node.no)
      }
    }
    for (const child of children(node)) visit(child)
    return false
  }
  visit(body)
  return found
}

/** The name that is chosen there from a list: `stretch` of `CrossAxisAlignment.stretch`. */
function chosenBy({ node, site }) {
  const e = bare(node)
  const all = waysOf(e ?? {}, site)
  if (all.length === 1) return chosenBy({ node: all[0], site })
  const said = plain({ node: e, site })
  return typeof said === 'string' ? said : null
}

/** What makes another list out of one, with the same kind of things in it. */
const SAME = /^(to(List|Set)|reversed|divide|separate|intersperse|followedBy|where|take|skip|around|addTo(Start|End))$/
/** The widgets of a list, whatever the code makes it with. What nobody can tell is null. @returns {(Value | null)[]} */
function thingsIn({ node, site }) {
  const e = bare(node)
  const list = (one) => thingsIn({ node: one, site })
  const one = (unit) => {
    switch (unit?.type) {
      case 'IfElement': return waysOf(unit, site).flatMap(one)
      case 'ForElement': return one(unit.body)
      case 'Spread': return list(unit.value)
      case 'Maybe': return one(unit.value)
    }
    return unit ? [{ node: unit, site }] : []
  }
  switch (e?.type) {
    case undefined: case 'Null': return []
    case 'List': return e.list.flatMap(one)
    case 'Choice': return waysOf(e, site).flatMap(list)
    case 'Binary': return /^(\+|\?\?)$/.test(e.sign) ? [e.left, e.right].flatMap(list) : [null]
    case 'Member': if (SAME.test(e.name)) return list(e.value)
  }
  if (e.type === 'Call' && e.callee.type === 'Member') {
    const { name, value } = e.callee
    if (SAME.test(name)) return list(value)
    const make = /^(map\w*|expand\w*|generate)$/.test(name) ? bare(placesOf(e).at(-1)?.value) : null
    if (make) {
      const made = make.type === 'Function' ? given(make.body, site) : follow(() => behind(make, site), null)
      return !made ? [null] : name.startsWith('expand') ? made.flatMap(thingsIn) : made.flatMap((unit) => one(unit.node))
    }
  }
  return follow(() => behind(e, site), null)?.flatMap((value) => follow(() => thingsIn(value), [null])) ?? [null]
}

/** What gives one of several widgets, by what there is: `products.when(loading: () => …, data: (list) => …)`. */
const CASES = /^(when|maybeWhen|whenOrNull|map|maybeMap|mapOrNull|fold|match)$/

// --- Sizes ------------------------------------------------------------------------------------------------------------------------

/** What a size may come to: a number, Infinity for one without an end, NaN for one that only the app knows, and null where there is none. @param {Value} value */
export function sizesOf({ node, site }) {
  const e = bare(node)
  const of = (one) => sizesOf({ node: one, site })
  switch (e?.type) {
    case undefined: case 'Null': return [null]
    case 'Number': return [Number(e.value.replace(/_/g, ''))]
    case 'Choice': case 'Switch': return waysOf(e, site).flatMap(of)
    case 'Binary': {
      if (e.sign !== '??') break
      const first = of(e.left)
      return first.includes(null) ? [...first.filter((n) => n !== null), ...of(e.right)] : first
    }
    case 'Name': case 'Member': {
      if (e.type === 'Member' && /^(infinity|maxFinite)$/.test(e.name)) return [Infinity]
      const values = follow(() => behind(e, site), null)
      if (values) return follow(() => values.flatMap(sizesOf), [NaN])
      return [numberOf(e, { code: site.unit.code, scope: site.unit, libraries: librariesNow().libraries, way: [], home: site.home }) ?? NaN]
    }
  }
  return [NaN]
}
/** One side of a `Size`, also of one that is wrapped for the states of a button. */
function sideOf({ node, site }, axis) {
  const e = bare(node)
  if (e?.type === 'Name') return follow(() => behind(e, site)?.flatMap((value) => sideOf(value, axis)), null) ?? [NaN]
  if (e?.type === 'Member') return e.name === 'infinite' ? [Infinity] : [NaN]
  const made = madeIn(e)
  const places = made ? placesOf(made.call) : []
  const of = (nth) => (places[nth] ? sizesOf({ node: places[nth].value, site }) : [NaN])
  if (/^(Widget|Material)StateProperty(All)?$/.test(made?.name)) return places[0] ? sideOf({ node: places[0].value, site }, axis) : [NaN]
  if (made?.name !== 'Size' && made?.name !== null) return [NaN]
  switch (made?.way) {
    case '': return of(axis === 'x' ? 0 : 1)
    case 'square': return of(0)
    case 'fromHeight': return axis === 'x' ? [Infinity] : of(0)
    case 'fromWidth': return axis === 'x' ? of(0) : [Infinity]
  }
  return [NaN]
}
/** What `BoxConstraints` say of an axis: the least that a widget is, and the most. */
function boundsOf({ node, site }, axis) {
  const e = bare(node)
  const nothing = { least: [null], most: [null] }
  if (e?.type === 'Name') return follow(() => behind(e, site)?.map((value) => boundsOf(value, axis)).at(0), null) ?? nothing
  const made = madeIn(e)
  if (!made || (made.name !== 'BoxConstraints' && made.name !== null)) return nothing
  const told = (name) => (argOf(made.call, name) ? sizesOf({ node: argOf(made.call, name).value, site }) : [null])
  const [name, side] = axis === 'x' ? ['Width', 'width'] : ['Height', 'height']
  switch (made.way) {
    case '': return { least: told(`min${name}`), most: told(`max${name}`) }
    case 'expand': return { least: told(side).map((n) => n ?? Infinity), most: told(side) }
    case 'tightFor': return { least: told(side), most: told(side) }
    case 'tightForFinite': return { least: [null], most: told(side) }
    case 'tight': case 'loose': {
      const [size] = placesOf(made.call)
      const own = size ? sideOf({ node: size.value, site }, axis) : [NaN]
      return { least: made.way === 'tight' ? own : [null], most: own }
    }
  }
  return nothing
}

// --- What becomes of a widget -----------------------------------------------------------------------------------------------------

/** @returns {Widget | null} */
export function widgetOf(call, { unit, abroad }) {
  const { libraries } = librariesNow()
  const made = madeIn(call)
  if (!made?.name) return null
  let thing = libraries.find(unit, made.name, made.prefix) ?? abroad?.(made.name) ?? null
  if (thing?.sort === 'type') thing = thing.kind && libraries.find(thing.unit, thing.kind.name, thing.kind.prefix)
  if (!thing || libraries.sortOf(thing) !== 'widget') return null
  // One of a package may be a known one with something more to it: a list that lays its things out in its own way.
  let known = thing
  for (let n = 0; known && !OF_FLUTTER.test(known.unit.path) && n < 5; n++) known = /^(Stateless|Stateful)Widget$/.test(known.parent?.name) ? null : libraries.parentOf(known)
  return { thing, how: made.way, name: known?.name ?? (isOurs(thing) ? '' : thing.name) }
}
const isOurs = ({ unit }) => unit.path.startsWith(`${librariesNow().root}/`)

/** What the rules below ask of a widget. */
function asking(call, { how, name: tag }, site) {
  const value = (name) => (argOf(call, name) ? { node: argOf(call, name).value, site } : null)
  return {
    tag, how, call, site, value,
    chosen: (name) => (value(name) ? chosenBy(value(name)) : null),
    isOn: (name) => Boolean(value(name)) && truth(value(name)) === true,
    sizes: (name) => (value(name) ? sizesOf(value(name)) : [null]),
    bounds: (axis) => (value('constraints') ? boundsOf(value('constraints'), axis) : { least: [null], most: [null] }),
    things: (name = 'children') => (value(name) ? thingsIn(value(name)) : []),
  }
}
export const sideBy = (axis) => (axis === 'x' ? 'width' : 'height')
/** Along which axis something goes that is told it by a name. */
const alongIn = (d, name, usual) => ({ horizontal: 'x', vertical: 'y' })[d.chosen(name)] ?? usual

const rules = (...list) => new Map(list.flatMap(([names, make]) => names.split(/\s+/).map((name) => [name, make])))
const always = (x, y) => (d, axis) => (axis === 'x' ? x : y)
/** What a widget holds is told by one of these names. */
const inside = (d, axis, names = ['child', 'builder']) => {
  const name = names.find((one) => d.value(one))
  return name ? without(d.value(name), axis) : FINE
}
const insideOf = (name) => (d, axis) => inside(d, axis, [name])

/** @returns {'tight' | 'loose' | null} how a widget stands in its row: it takes a share of the room, or may have one */
function shareOf({ node, site }, seen = new Map()) {
  const e = bare(node)
  // `current = Handler(child: current)` leads to itself, and says nothing new the second time.
  if (seen.get(e)?.has(site.told)) return null
  seen.set(e, (seen.get(e) ?? new Set()).add(site.told))
  const all = (values) => {
    const said = values.map((value) => shareOf(value, seen))
    return said.includes('tight') ? 'tight' : said.includes('loose') ? 'loose' : null
  }
  if (e?.type === 'Choice' || e?.type === 'Switch') return all(waysOf(e, site).map((one) => ({ node: one, site })))
  if (e?.type === 'Name' || e?.type === 'Member') return all(follow(() => behind(e, site), null) ?? [])
  const found = e?.type === 'Call' ? widgetOf(e, site) : null
  if (!found) return null
  if (found.name === 'Flexible') return chosenBy({ node: argOf(e, 'fit')?.value ?? null, site }) === 'tight' ? 'tight' : 'loose'
  if (found.name === 'Expanded' || found.name === 'Spacer') return 'tight'
  // `class NavItem … => Expanded(child: …)` is one as well.
  return OF_FLUTTER.test(found.thing.unit.path) ? null : follow(() => all(shownBy(found, e, site) ?? []), null)
}
/** Whether the widget may not take all the room that there is. What does so with an end is no better there than what needs one. */
let shy = false
const isMin = (d) => d.chosen('mainAxisSize') === 'min'
/** Rows and columns. `main` is the axis that they go along. */
const lined = (main) => (d, axis) => {
  const things = d.things()
  if (axis !== main(d)) return d.chosen('crossAxisAlignment') === 'stretch' ? STOPS : worst(things.map((one) => (one ? without(one, axis) : UNKNOWN)))
  const shares = things.map((one) => one && shareOf(one))
  if (shares.includes('tight') || (!isMin(d) && (shy || shares.includes('loose')))) return STOPS
  const isApart = !isMin(d) && ![null, 'start'].includes(d.chosen('mainAxisAlignment'))
  return worst([...(isApart || shares.includes('loose') ? [WORSE] : []), ...(things.includes(null) ? [UNKNOWN] : [])])
}
const flexed = lined((d) => alongIn(d, 'direction', 'x'))

/** A box is as large as it is told, and else as large as what it holds. */
const boxed = (d, axis) => {
  if (d.how === 'expand') return STOPS
  if (d.how) return FINE
  const held = () => {
    const { least, most } = d.bounds(axis)
    if (least.includes(Infinity)) return STOPS
    if (most.every((n) => n !== null && n !== Infinity)) return FINE
    if (shy && d.value('alignment')) return STOPS
    return d.value('child') ? inside(d, axis) : ['color', 'decoration', 'foregroundDecoration'].some(d.value) ? GONE : FINE
  }
  return worst(d.sizes(sideBy(axis)).map((n) => (n === null ? held() : n === Infinity ? STOPS : FINE)))
}
/** What is as large as the picture in it is made smaller where there is an end. */
const pictured = (d, axis) => worst(d.sizes(sideBy(axis)).map((n) => (n === Infinity ? STOPS : n === null && d.sizes(sideBy(other[axis])).some((m) => m === null || m === Infinity) ? WORSE : FINE)))
/** A drawing makes its other side after the one that it is told, the height before the width, so one side without an end makes two of them. */
const drawn = (d, axis) => (d.sizes('height').flatMap((n) => (n === null ? d.sizes('width') : [n])).includes(Infinity) ? STOPS : pictured(d, axis))
/** A text of so many letters goes into one line of a phone with something beside it. */
const SHORT = 24
const spoken = ({ call, site }, axis) => {
  const [first] = placesOf(call)
  const said = first && plain({ node: first.value, site })
  const isShort = said?.type === 'String' && said.end - said.start < SHORT && said.pieces.every((piece) => piece.parts.every((part) => part.type === 'Text'))
  return axis === 'y' || isShort ? FINE : WORSE
}
const scrolled = (d, axis) => (axis === alongIn(d, 'scrollDirection', 'y') && d.isOn('shrinkWrap') ? FINE : STOPS)
/** Whether something is written into, or chosen in the same kind of box. */
const written = (d, axis) => (axis === 'x' || d.isOn('expands') ? STOPS : FINE)

/** Whether the style of a button takes all the room there is. */
function isWide({ node, site }, axis) {
  const e = bare(node)
  if (e?.type === 'Name' || e?.type === 'Member') return follow(() => behind(e, site)?.some((value) => isWide(value, axis)), false) ?? false
  const made = madeIn(e)
  return Boolean(made) && ['minimumSize', 'fixedSize'].some((name) => argOf(made.call, name) && sideOf({ node: argOf(made.call, name).value, site }, axis).includes(Infinity))
}
/** The kinds of buttons that the theme of an app makes as wide as they can be. @param {{ ast: object, unit: import('./libraries.js').Unit }[]} mods */
export function wideIn(mods) {
  const found = new Set()
  for (const { ast, unit } of mods) {
    const visit = (node, site) => {
      const [, kind] = (node.type === 'Call' && /^(\w+Button)ThemeData$/.exec(madeIn(node)?.name)) || []
      const style = kind && argOf(node, 'style')
      if (style && isWide({ node: style.value, site }, 'x')) found.add(kind)
      for (const child of children(node)) visit(child, site)
    }
    for (const line of ast.list) visit(line, siteOf([ast, line], { unit }))
  }
  return found
}
/** A button may be told to be as wide as it can, right there or for all of its kind. */
const pressed = (d, axis) => {
  if (d.value('style') ? isWide(d.value('style'), axis) : axis === 'x' && librariesNow().wide?.().has(d.tag)) return STOPS
  return d.how === 'icon' ? (d.value('label') ? without(d.value('label'), axis) : FINE) : inside(d, axis)
}

/** What becomes of the widgets of Flutter, as they were seen in a row and in a column. */
const RULES = rules(
  ['MaterialApp CupertinoApp WidgetsApp', always(WHOLE, WHOLE)],
  ['Scaffold CupertinoPageScaffold CupertinoTabScaffold CupertinoTabView NestedScrollView PageView TabBarView CarouselView ListWheelScrollView DraggableScrollableSheet YearPicker CupertinoDatePicker CupertinoTimerPicker', always(STOPS, STOPS)],
  // They are for a finger: with nothing in them they are as large as they can be.
  ['GestureDetector RawGestureDetector InkWell InkResponse MouseRegion Listener', (d, axis) => (d.value('child') ? inside(d, axis) : STOPS)],
  ['OverflowBox Overlay Flow CustomSingleChildLayout CustomMultiChildLayout AndroidView UiKitView AppKitView PlatformViewLink HtmlElementView', always(STOPS, STOPS)],
  ['ListTile CheckboxListTile SwitchListTile RadioListTile AboutListTile ExpansionTile ExpansionPanelList GridTileBar CupertinoListTile CupertinoListSection CupertinoFormRow', always(STOPS, FINE)],
  ['NavigationDestination', always(STOPS, STOPS)],
  ['NavigationBar BottomNavigationBar CupertinoNavigationBar CupertinoTabBar MaterialBanner UserAccountsDrawerHeader LinearProgressIndicator CalendarDatePicker CupertinoPicker SubmenuButton', always(STOPS, FINE)],
  ['Drawer NavigationDrawer NavigationRail', always(FINE, STOPS)],
  ['Divider', always(GONE, FINE)], ['VerticalDivider', always(FINE, GONE)],
  ['SearchBar Slider RangeSlider CupertinoSlider CupertinoActionSheet Placeholder', (d, axis) => (axis === 'y' ? FINE : shy ? STOPS : WORSE)],
  ['Dialog AlertDialog SimpleDialog CupertinoAlertDialog', always(FINE, FINE)],
  ['TextField TextFormField DropdownButtonFormField CupertinoTextField CupertinoSearchTextField CupertinoTextFormFieldRow EditableText InputDecorator Autocomplete RawAutocomplete InputDatePickerFormField', written],
  ['DropdownButton', (d, axis) => (axis === 'x' && d.isOn('isExpanded') ? STOPS : FINE)],
  ['TabBar', (d, axis) => (axis === 'x' && !d.isOn('isScrollable') ? STOPS : FINE)],
  ['AppBar', (d, axis) => (axis === 'x' || d.value('bottom') ? STOPS : FINE)],
  ['Stepper', (d, axis) => (axis === 'x' || d.chosen('type') === 'horizontal' ? STOPS : FINE)],
  ['Table', (d, axis) => (axis === 'x' && !d.value('defaultColumnWidth') && !d.value('columnWidths') ? GONE : FINE)],
  ['OverflowBar', (d, axis) => (axis === 'x' && d.value('alignment') ? STOPS : FINE)],
  ['ListBody', (d, axis) => (axis === alongIn(d, 'mainAxis', 'y') ? FINE : STOPS)],
  ['Row', lined(() => 'x')], ['Column', lined(() => 'y')], ['Flex', flexed],
  ['Wrap', (d, axis) => (axis === alongIn(d, 'direction', 'x') ? worst([WORSE, ...d.things().map((one) => (one ? without(one, axis) : UNKNOWN))]) : FINE)],
  ['Stack IndexedStack', (d, axis) => {
    const things = d.things()
    const flat = things.filter((one) => !one || !isLifted(one))
    if (d.chosen('fit') === 'expand' || (things.length && !flat.length)) return STOPS
    return worst(flat.map((one) => (one ? without(one, axis) : UNKNOWN)))
  }],
  ['ListView GridView CustomScrollView ReorderableListView AnimatedList AnimatedGrid ScrollView BoxScrollView AnimatedScrollView', scrolled],
  ['SingleChildScrollView', (d, axis) => (axis === alongIn(d, 'scrollDirection', 'y') ? WANTS : inside(d, axis))],
  ['SizedBox Container AnimatedContainer ConstrainedBox DecoratedBox ColoredBox', boxed],
  ['CustomPaint', (d, axis) => (d.value('child') ? inside(d, axis) : !d.value('size') ? GONE : sideOf(d.value('size'), axis).includes(Infinity) ? STOPS : FINE)],
  ['Ink', (d, axis) => (d.value('child') || d.value('width') || d.value('height') ? boxed(d, axis) : STOPS)],
  ['LimitedBox', (d, axis) => worst(d.sizes(axis === 'x' ? 'maxWidth' : 'maxHeight').map((n) => (n === null || n === Infinity ? inside(d, axis) : FINE)))],
  ['UnconstrainedBox SizedOverflowBox', always(FINE, FINE)],
  ['FittedBox', always(WORSE, WORSE)], ['Align Center', (d, axis) => (shy && !d.value(`${sideBy(axis)}Factor`) ? STOPS : inside(d, axis))],
  ['AspectRatio', always(STOPS, WORSE)],
  ['FractionallySizedBox AnimatedFractionallySizedBox', (d, axis) => (d.value(`${sideBy(axis)}Factor`) ? STOPS : inside(d, axis))],
  ['IntrinsicWidth', (d, axis) => (axis === 'x' ? FINE : inside(d, axis))], ['IntrinsicHeight', (d, axis) => (axis === 'y' ? FINE : inside(d, axis))],
  ['AnimatedCrossFade', (d, axis) => worst(['firstChild', 'secondChild'].map((name) => (d.value(name) ? without(d.value(name), axis) : FINE)))],
  ['RotatedBox', (d, axis) => inside(d, isEven(d) ? axis : other[axis])],
  ['LayoutBuilder', (d, axis) => worst([WORSE, inside(d, axis)])],
  ['Text SelectableText AutoSizeText RichText', spoken],
  ['Image FadeInImage RawImage CachedNetworkImage ExtendedImage', pictured], ['SvgPicture VectorGraphic', drawn],
  ['FilledButton ElevatedButton OutlinedButton TextButton', pressed],
  ['Chip ActionChip ChoiceChip FilterChip InputChip', insideOf('label')], ['IconButton', insideOf('icon')],
  // They know themselves how large they are, whatever is in them.
  ['CircleAvatar', (d, axis) => (d.value('minRadius') && !d.value('radius') && !d.value('maxRadius') ? inside(d, axis) : FINE)],
  ['FloatingActionButton', (d, axis) => (d.how === 'extended' ? inside(d, axis, ['label']) : FINE)],
)
/** Whether something is kept over the others in a stack. */
const isLifted = ({ node, site }) => {
  const e = bare(node)
  const all = (values) => values.length > 0 && values.every(isLifted)
  if (e?.type !== 'Call') return all(ways(e ?? {}).map((one) => ({ node: one, site })))
  if (/^(Animated)?Positioned(Directional|Transition)?$/.test(madeIn(e)?.name)) return true
  // `class Badge … => Positioned(right: 0, child: …)` is one as well.
  const found = widgetOf(e, site)
  return Boolean(found) && !OF_FLUTTER.test(found.thing.unit.path) && follow(() => all(shownBy(found, e, site) ?? []), false)
}
/**
 * What a widget can only stand in, as it says itself how it stands there: an `Expanded` is a share of its row, and a `Positioned` has its place in a stack. A component that gives such a one is one as well.
 * Nothing may come between it and that row or stack, or it means nothing any more.
 * @param {Value} value
 * @returns {'row' | 'stack' | null}
 */
export const standsIn = (value) => (shareOf(value) ? 'row' : isLifted(value) ? 'stack' : null)

/** What a widget with code of its own shows, or null when nobody can read that. @returns {Value[] | null} */
function shownBy(widget, call, site) {
  const { libraries } = librariesNow()
  const told = toldTo(widget, call, site)
  for (let { thing } = widget, n = 0; thing && !OF_FLUTTER.test(thing.unit.path) && n < 5; thing = libraries.parentOf(thing), n++) {
    const { own, state } = codeOf(thing) ?? {}
    for (const scan of [state, own]) {
      const build = scan?.node.list.find((m) => m.type === 'Method' && m.name === 'build')
      if (build) return given(build.body, { unit: thing.unit, scan, told })
    }
  }
  return null
}

/** What stands for something in the code: behind a name, in a function of the app that is called there, or in a widget with code of its own. @param {Value} value @returns {Value[] | null} */
export function behindIt({ node, site }) {
  const e = bare(node)
  const widget = widgetOf(e, site)
  return follow(() => (!widget ? behind(e, site) : OF_FLUTTER.test(widget.thing.unit.path) ? null : shownBy(widget, e, site)), null)
}

/** Widgets that are looked through just now: one may stand in itself. */
const open = new Set()
/**
 * What becomes of a widget where the room has no end along an axis.
 * @param {Value} value
 * @param {Axis} axis
 * @returns {number} one of the names above: FINE, WORSE, UNKNOWN, GONE, STOPS, WHOLE
 */
function without({ node, site }, axis) {
  if (++many > MANY) return UNKNOWN
  const e = bare(node)
  const all = (values) => worst(values.map((value) => without(value, axis)))
  const here = (nodes) => all(nodes.map((one) => ({ node: one, site })))
  const known = () => {
    const values = follow(() => behind(e, site), null)
    return values ? follow(() => all(values), UNKNOWN) : UNKNOWN
  }
  switch (e?.type) {
    case undefined: case 'Null': return FINE
    case 'Choice': case 'IfElement': case 'Switch': case 'Maybe': case 'As': return here(waysOf(e, site))
    case 'Binary': return e.sign === '??' ? here(ways(e)) : UNKNOWN
    case 'ForElement': return here([e.body])
    case 'Spread': case 'List': return worst(thingsIn({ node: e.type === 'List' ? e : e.value, site }).map((one) => (one ? without(one, axis) : UNKNOWN)))
    case 'Function': return all(given(e.body, site))
    case 'Name': case 'Member': return known()
    case 'Call': break
    default: return UNKNOWN
  }
  const widget = widgetOf(e, site)
  if (!widget || AROUND.has(widget.name)) {
    const cases = !widget && CASES.test(e.callee.name) ? e.args.list.map((arg) => bare(arg.value)).filter((one) => one?.type === 'Function') : []
    if (cases.length) return here(cases)
    return ways(e).length ? here(waysOf(e, site)) : widget ? FINE : known()
  }
  const { thing, name } = widget
  const d = asking(e, widget, site)
  if (name === 'SearchAnchor' && widget.how === 'bar') return axis === 'x' ? WORSE : FINE
  if (RULES.has(name)) return RULES.get(name)(d, axis)
  if (OF_FLUTTER.test(thing.unit.path)) return inside(d, axis)
  const key = `${thing.unit.path}#${thing.name}`
  if (open.has(key)) return FINE
  open.add(key)
  try {
    const shown = shownBy(widget, e, site)
    const fate = shown ? follow(() => all(shown), UNKNOWN) : UNKNOWN
    // One of a package that hands on what it holds is most often no box at all.
    return fate !== UNKNOWN || !d.value('child') ? fate : isOurs(thing) ? worst([fate, inside(d, axis)]) : inside(d, axis)
  } finally {
    open.delete(key)
  }
}

/** The same from outside. @param {Value} value @param {Axis} axis @param {boolean} [isShy] whether there is an end, which the widget may not reach */
export function fateOf(value, axis, isShy = false) {
  ;[many, shy] = [0, isShy]
  return without(value, axis)
}

const SCROLLS = /^(ListView|GridView|CustomScrollView|ReorderableListView|AnimatedList|AnimatedGrid|SingleChildScrollView|(Box|Animated)?ScrollView)$/
/** Along which axis a row or a page that scrolls goes, and null for all that is neither. @param {Value} value @returns {Axis | null} */
export function mainOf({ node, site }) {
  const widget = node.type === 'Call' ? widgetOf(node, site) : null
  if (widget?.name === 'Row' || widget?.name === 'Column') return widget.name === 'Row' ? 'x' : 'y'
  if (widget?.name === 'Flex') return alongIn(asking(node, widget, site), 'direction', 'x')
  return SCROLLS.test(widget?.name) ? alongIn(asking(node, widget, site), 'scrollDirection', 'y') : null
}
/** Whether a row makes all that is in it as high as it is itself. @param {Value} value */
export const isStretched = ({ node, site }) => chosenBy({ node: argOf(node, 'crossAxisAlignment')?.value ?? null, site }) === 'stretch'

/** They are only laid out where there is an end, and cannot tell before how large they would like to be. */
const BLIND = /^(LayoutBuilder|OrientationBuilder|ListView|GridView|CustomScrollView|ReorderableListView|AnimatedList|AnimatedGrid|(Box|Animated)?ScrollView|NestedScrollView|PageView|TabBarView|CarouselView|ListWheelScrollView|Cupertino(Date|Timer)?Picker|Flow|Viewport|\w*ViewLink|\w*(Android|Kit)View)$/
/** Whether a widget can tell how large it would like to be. `IntrinsicHeight` asks all that is in it for that. @param {Value} value */
export function isMeasured({ node, site }, deep = 0) {
  const e = bare(node)
  if (!e || deep > 60) return true
  if (e.type === 'Name' || e.type === 'Member') return follow(() => behind(e, site)?.every((value) => isMeasured(value, deep + 1)), true) ?? true
  const widget = e.type === 'Call' ? widgetOf(e, site) : null
  if (widget && BLIND.test(widget.name)) return false
  if (widget && !OF_FLUTTER.test(widget.thing.unit.path) && !open.has(e)) {
    open.add(e)
    try {
      if (shownBy(widget, e, site)?.some((value) => !isMeasured(value, deep + 1))) return false
    } finally {
      open.delete(e)
    }
  }
  return [...children(e)].every((child) => child.type === 'Function' && !HELD.test(e.name) ? true : isMeasured({ node: child, site }, deep + 1))
}

// --- Whether a place has an end ---------------------------------------------------------------------------------------------------

const isEnd = (n) => n !== null && n !== Infinity
/** What is kept over the others in a stack has an end by its size, or where both of its sides are told. */
function endsBetween(call, axis) {
  const sides = axis === 'x' ? [['left', 'right'], ['start', 'end']] : [['top', 'bottom']]
  return Boolean(madeIn(call).way || argOf(call, sideBy(axis))) || sides.some((both) => both.every((side) => argOf(call, side)))
}
/** What takes a share of its row has the end of that. */
const inRow = (main) => (d, axis, _slot, share) => (axis === main(d) && !share ? false : axis)
const inList = (d, axis) => axis !== alongIn(d, 'scrollDirection', 'y') || ['itemExtent', 'itemExtentBuilder', 'prototypeItem'].some((name) => d.value(name))
const across = (_d, axis) => axis === 'x'
const has = () => true
/** Things that stand above each other in something that is as wide as what is around it. */
const above = (_d, axis) => axis === 'x' && axis
/** What these names tell stands in a line there, beside something that takes the room that is left. */
const beside = (names, other = (_d, axis) => axis) => (d, axis, slot) => (axis === 'x' && names.test(slot) ? false : other(d, axis, slot))
const isEven = (d) => d.sizes('quarterTurns').every((n) => n % 2 === 0)

/**
 * What the widgets of Flutter give to those in them, by the name that they are told them by: an end or none, or what they have themselves along an axis. With null there is
 * an end that nothing may reach.
 * @type {Map<string, (d: ReturnType<typeof asking>, axis: Axis, slot: string, share: object | null) => boolean | undefined | null | Axis>}
 */
const HOLDS = rules(
  ['MaterialApp CupertinoApp WidgetsApp Scaffold CupertinoPageScaffold CupertinoTabScaffold CupertinoTabView PageView TabBarView CarouselView ListWheelScrollView GridView AspectRatio', has],
  ['Drawer Dialog BottomSheet DrawerHeader FlexibleSpaceBar NavigationBar CircleAvatar SliverGrid SliverFillRemaining SliverFillViewport SliverPersistentHeader SliverFixedExtentList SliverPrototypeExtentList', has],
  ['AppBar SliverAppBar', (_d, axis, slot) => (axis === 'y' ? slot !== 'title' && slot !== 'bottom' : slot !== 'actions')],
  ['CupertinoNavigationBar CupertinoSliverNavigationBar', (_d, axis, slot) => (/^(leading|middle|trailing)$/.test(slot) ? axis === 'y' || axis : undefined)],
  ['BottomAppBar UserAccountsDrawerHeader', (_d, axis) => axis === 'y' || axis], ['NavigationToolbar', (_d, axis) => axis],
  ['NavigationRail', above], ['NavigationDrawer', across], ['NavigationDrawerDestination', (_d, axis) => axis === 'y'],
  ['FloatingActionButton', (d) => d.how !== 'extended'],
  ['TabBar', (d, axis) => (axis === 'x' ? !d.isOn('isScrollable') : axis)], ['Tab', (_d, axis) => axis === 'y' || axis],
  ['AlertDialog', (_d, axis, slot) => axis === 'x' || slot === 'content'],
  ['SimpleDialog AboutDialog Table Stepper CupertinoListSection CupertinoFormSection ExpansionPanelList PopupMenuItem', across],
  ['Chip ActionChip ChoiceChip FilterChip InputChip DropdownMenu CupertinoSegmentedControl CupertinoSlidingSegmentedControl Placeholder', has],
  ['Badge', (_d, axis, slot) => slot === 'label' || axis],
  ['ToggleButtons', (d, axis) => axis !== alongIn(d, 'direction', 'x')],
  ['DropdownMenuItem', () => false],
  ['DropdownButton DropdownButtonFormField', (d, axis, slot) => (slot === 'decoration' ? axis : axis === 'y' ? slot !== 'icon' || axis : d.isOn('isExpanded') && slot !== 'icon' && axis)],
  // Fields hand on how high they may be, and the width goes to what is written in them.
  ['TextField TextFormField InputDecorator', (_d, axis, slot) => (slot === 'decoration' ? axis : undefined)], ['SearchBar', beside(/^(leading|trailing)$/)],
  ['CupertinoTextField CupertinoSearchTextField', beside(/^(prefix|suffix)(Icon)?$/)], ['CupertinoTextFormFieldRow CupertinoFormRow', beside(/^prefix$/, above)],
  // What stands at the ends of a tile may not take all of its width.
  ['ListTile CheckboxListTile SwitchListTile RadioListTile', (_d, axis, slot) => (/^(leading|trailing|secondary)$/.test(slot) ? axis === 'y' || null : axis === 'x' || axis)],
  ['CupertinoListTile', (_d, axis, slot) => (/^(trailing|additionalInfo)$/.test(slot) ? axis === 'y' && axis : axis === 'x' || slot === 'leading')],
  ['ExpansionTile', (_d, axis, slot) => (/^(leading|trailing)$/.test(slot) ? axis === 'y' || null : axis === 'x')], ['CupertinoExpansionTile', above],
  ['GridTile', (_d, axis, slot) => (/^(header|footer)$/.test(slot) ? above(_d, axis) : axis)],
  ['GridTileBar', beside(/^(leading|trailing)$/, (d, axis, slot) => (axis === 'x' ? axis : /^(leading|trailing)$/.test(slot) || !d.value('subtitle')))],
  ['SnackBar', (_d, axis) => axis === 'x' || undefined], ['MaterialBanner', beside(/^(leading|actions)$/, across)],
  // The items of a menu stand in a page that scrolls, which is as wide as the widest of them.
  ['PopupMenuButton', (_d, axis, slot) => (slot === 'itemBuilder' ? axis === 'x' : axis)],
  ['MenuAnchor SubmenuButton', (_d, axis, slot) => (slot === 'menuChildren' ? axis === 'x' : axis)], ['MenuBar', has],
  ['MenuItemButton CheckboxMenuButton RadioMenuButton', beside(/^(child|leadingIcon|trailingIcon)$/)],
  ['SearchAnchor', (_d, axis, slot) => (slot === 'suggestionsBuilder' ? axis === 'x' : slot === 'viewBuilder' || axis)],
  ['CupertinoContextMenu', (_d, axis, slot) => (slot === 'actions' ? axis === 'x' : axis)], ['CupertinoActionSheet CupertinoAlertDialog CupertinoDialogAction', across],
  ['FilledButton ElevatedButton OutlinedButton TextButton', (d, axis, slot) => (axis === 'x' && d.how === 'icon' && slot === 'icon' ? false : axis)],
  ['Row', inRow(() => 'x')], ['Column', inRow(() => 'y')], ['Flex', inRow((d) => alongIn(d, 'direction', 'x'))],
  ['Wrap', (d, axis) => (axis === alongIn(d, 'direction', 'x') ? axis : false)],
  ['ListBody', (d, axis) => (axis === alongIn(d, 'mainAxis', 'y') ? false : axis)],
  ['Stack IndexedStack', (_d, axis, _slot, share) => (share ? endsBetween(share, axis) : axis)],
  ['ListView CustomScrollView ReorderableListView AnimatedList BoxScrollView ScrollView', inList],
  ['NestedScrollView', (_d, axis, slot) => slot === 'body' || axis === 'x'],
  ['SingleChildScrollView', (d, axis) => (axis === alongIn(d, 'scrollDirection', 'y') ? false : axis)],
  ['SizedBox Container AnimatedContainer ConstrainedBox Ink', (d, axis) => (/^(square|fromSize)$/.test(d.how) || d.sizes(sideBy(axis)).every(isEnd) || d.bounds(axis).most.every(isEnd) ? true : axis)],
  ['LimitedBox OverflowBox', (d, axis) => (d.sizes(axis === 'x' ? 'maxWidth' : 'maxHeight').every(isEnd) ? true : axis)],
  ['FittedBox', () => false], ['UnconstrainedBox', (d, axis) => (alongIn(d, 'constrainedAxis', null) === axis ? axis : false)],
  ['FractionallySizedBox AnimatedFractionallySizedBox', (d, axis) => (d.value(`${sideBy(axis)}Factor`) ? true : axis)],
  ['IntrinsicWidth', (_d, axis) => axis === 'x' || axis], ['IntrinsicHeight', (_d, axis) => axis === 'y' || axis],
  ['InteractiveViewer', (d, axis) => (d.value('constrained') && !d.isOn('constrained') ? false : axis)],
  ['RotatedBox', (d, axis) => (isEven(d) ? axis : other[axis])],
)
/** By these names a widget is told what it only stands around. */
const HELD = /^(child|children|\w*[iI]con|\w*[bB]uilder|firstChild|secondChild|replacement)$/

/** What only hands a widget on in the code. */
const PASSES = new Set([
  'Name', 'Member', 'Args', 'List', 'Table', 'Entry', 'Brackets', 'Sure', 'Const', 'Maybe', 'As', 'Await', 'Cascade', 'Choice', 'Binary', 'Switch', 'Case', 'IfElement', 'ForElement', 'Spread', 'Index', 'Making',
  'Function', 'Gives', 'Return', 'Block', 'If', 'For', 'While', 'SwitchLine', 'CaseLines', 'Try', 'Catch', 'Labeled',
])
/** Whether something else than the widget goes on from there: a comparison with it, or its number in a list. */
function isElse(node, from, up) {
  if (node.type === 'Binary') return node.sign !== '??' && node.sign !== '+'
  if (node.type === 'Index') return from !== node.value
  if (node.type === 'Member') return from === node.value && (up?.type === 'Call' ? /^(is[A-Z]|contains|indexOf|to(String|Json))/.test(node.name) : node.name !== 'reversed')
  return from === (node.test ?? (/^Switch/.test(node.type) ? node.value : null))
}
/** Things that are no widgets, and hold some of a widget around them. */
const PARTS = /^(TableRow|Step|ExpansionPanel|SliverChild(List|Builder)Delegate|NavigationRailDestination)$/
/** Of these the widget around them says how large it is by itself. @type {Record<string, (axis: Axis, slot: string) => boolean | Axis>} */
const PIECES = {
  InputDecoration: (axis) => axis === 'x' || axis, DataCell: () => true, DataColumn: (axis) => axis === 'y', ButtonSegment: (axis, slot) => axis === 'y' || slot !== 'icon',
}
/** What opens a page or a window has the whole screen for it. */
const OPENS = /^(\w*(Route|Router|Page)|OverlayEntry|runApp|runWidget|show\w*(Sheet|Dialog|Popup))$/
/**
 * What comes out of a function or a widget of the app: the axis to go on with around it, and how it stands there among others. `Row(children: apart(cards))` may put
 * each of them into an `Expanded`.
 * @typedef {Axis | { axis: Axis, share: object }} Out
 * @returns {Out}
 */
const outWith = (axis, share) => (share ? { axis, share } : axis)
/** What becomes of a list there is another list with the same things. */
const LISTS = /^(map\w*|expand\w*|generate|from|of|unmodifiable)$/

/** @returns {object[][]} the ways to all places where the code asks for something by a name, from the file down */
function asksFor(unit, scan, key) {
  const isMade = ({ node, up }) => (up?.node.type === 'Assign' && up.node.left === node) || (up?.node.type === 'Param' && up.node.value !== node)
  const found = (scan?.asked.get(key) ?? []).filter((way) => !isMade(way)).map((way) => {
    const line = []
    for (let at = way; at; at = at.up) line.unshift(at.node)
    return [treeOf(unit), ...line]
  })
  return found.filter((line) => !line.some((node) => node.type === 'Method' && node.name === 'debugFillProperties'))
}

/**
 * Whether the room has an end, for all places that something at the end of a way comes to.
 * @param {object[]} way all that stands around it, from the file down
 * @param {Axis} axis
 * @param {object} at
 * @param {import('./libraries.js').Unit} at.unit the file
 * @param {object | null} [at.share] what says there how the widget stands among others: `Expanded`, or `Positioned(left: 0)`
 * @param {object | boolean | null} [at.until] the function whose own place nobody asks for here, or true for that of the widget
 * @param {Map<string, Value> | null} [at.told] what the class or the function there is told, where that is known
 * @param {{ way: object[], unit: import('./libraries.js').Unit } | null} [at.copy] the copy of the widget that the way is looked at for
 * @returns {(boolean | undefined | null | Out)[]} undefined where nobody can tell, what to go on with where it has come out of that function, and nothing where it has come back to itself
 */
function endsIn(way, axis, { unit, share = null, until = null, told = null, copy = null }) {
  if (++many > MANY) return [undefined]
  const top = way[1]
  if (!told && !until) return ofCopies(top, unit).flatMap((one) => endsIn(way, axis, { unit, share, ...one }))
  const site = { unit, scan: top ? scanOf(top) : null, told: told ?? NONE }
  const usesOf = (key, scan = site.scan) => asksFor(unit, scan, key).flatMap((use) => endsIn(use, axis, { unit, share, until, told, copy }))
  const usesOnce = (node, key) => once(node, () => usesOf(key))
  let arg = null
  for (let i = way.length - 1; i > 0; i--) {
    const node = way[i]
    if (node === until) return [outWith(axis, share)]
    switch (node.type) {
      case 'Arg':
        arg = node
        continue
      case 'Call': {
        const slot = arg
        arg = null
        // It is called on the widget itself, `Card().animate()`, or it is a function that gives one.
        if (!slot) continue
        const stands = AROUND.has(madeIn(node)?.name) ? node : null
        const next = (on, share) => endsIn(way.slice(0, i), on, { unit, share, until, told, copy })
        return [through(node, slot, axis, share, site)].flat().flatMap((one) => (typeof one === 'string' ? next(one, stands) : one?.axis ? next(one.axis, one.share) : one))
      }
      case 'Made': {
        const home = way.slice(0, i).findLast((one) => madeBy(one).has(node.name))
        return usesOnce(node, keyBy(node.name, home))
      }
      case 'Assign': return ['Name', 'Member'].includes(node.left.type) ? usesOnce(node, nameIn(site, node.left)) : [undefined]
      case 'NamedFunction': {
        const home = way.slice(0, i).findLast((one) => madeBy(one).has(node.name))
        // One at the top of the file is used by several classes, and each of them is told something else.
        return i > 1 ? usesOnce(node, keyBy(node.name, home)) : once(node, () => way[0].list.flatMap((line) => asksFor(unit, scanOf(line), node.name)).flatMap((use) => endsIn(use, axis, { unit, share, until })))
      }
      case 'Getter': case 'Method':
        if (node.name !== 'build') return usesOnce(node, node.name)
        return until ? [outWith(axis, share)] : copy ? around(copy, axis, share) : [undefined]
      case 'Choice': case 'IfElement': case 'If': {
        // Nobody sees it in this copy.
        const is = node.shape || way[i + 1] === node.test ? undefined : truth({ node: node.test, site })
        if (is !== undefined && way[i + 1] === (is ? node.no : node.yes)) return []
      }
    }
    if (!PASSES.has(node.type)) return [undefined]
    // `if (footer case final footer?) footer` goes on with another name.
    if (isElse(node, way[i + 1], way[i - 1])) return node.shape ? [...madeBy(node)].flatMap((name) => usesOf(`${name}@${node.start}`)) : []
  }
  return [undefined]
}

/**
 * The widget whose code a class is, and all its copies in the project.
 * @param {object} unit the file of the class
 * @param {object} [now] one of the files as it is with an edit
 */
export function copiesIn(top, unit, now = unit) {
  const { libraries, copiesOf } = librariesNow()
  const own = top?.type === 'Class' ? unit.things.get(top.name) : null
  const thing = own && libraries.sortOf(own) === 'state' ? unit.things.get(top.parent?.args?.list[0]?.name) : own
  return { thing, copies: (thing && libraries.sortOf(thing) === 'widget' && copiesOf?.(thing, now)) || [] }
}
/** The copies of the widget whose code a class is, each with what it tells it. Without any there is one way to look at that code all the same. */
function ofCopies(top, unit) {
  const { thing, copies } = copiesIn(top, unit)
  if (!copies.length) return [{ told: NONE }]
  return copies.map((copy) => {
    const [call, site] = [copy.way.at(-1), siteOf(copy.way, copy)]
    return { told: toldTo(widgetOf(call, site) ?? { thing, how: '' }, call, site), copy }
  })
}
/** The same around a copy of a widget. */
const around = (copy, axis, share) => once(copy.way.at(-1), () => endsIn(copy.way.slice(0, -1), axis, { unit: copy.unit, share }))
/** Goes on from a place, but not when the way has come back to it: `body = Padding(child: body)`, or a function that calls itself. */
function once(node, go) {
  if (open.has(node)) return []
  open.add(node)
  try {
    return go()
  } finally {
    open.delete(node)
  }
}

/** What a call has for something that it is told: an end or none, or an axis to go on with around it. With code of its own there may be several of them. */
function through(call, arg, axis, share, site) {
  const { libraries } = librariesNow()
  const nth = placesOf(call).indexOf(arg)
  const inner = (scan, unit, key, until, told) => asksFor(unit, scan, key).flatMap((use) => endsIn(use, axis, { unit, until, told }))
  const widget = widgetOf(call, site)
  if (!widget) {
    const { callee } = call
    const name = madeIn(call)?.name ?? callee.name
    if (PARTS.test(name) || (callee.type === 'Member' && [LISTS, CASES, SAME].some((one) => one.test(callee.name))) || ways(call).some((one) => one.start >= arg.start && one.end <= arg.end)) return axis
    if (OPENS.test(name)) return true
    if (Object.hasOwn(PIECES, name)) return PIECES[name](axis, arg.name ?? '')
    // A function of the app that puts something around it.
    const near = callee.type === 'Name' || callee.value?.type === 'This' ? site.scan?.made.get(nameIn(site, callee))?.[0]?.node : null
    const thing = near || callee.type !== 'Name' ? null : libraries.find(site.unit, callee.name)
    const own = near?.params ? near : thing?.sort === 'function' ? functionOf(thing) : null
    const param = own?.params.list.filter((one) => (arg.name ? one.name === arg.name : !one.named))[arg.name ? 0 : nth]
    if (!param) return undefined
    const [scan, unit] = near ? [site.scan, site.unit] : [scanOf(own), thing.unit]
    return inner(scan, unit, `${param.name}@${own.start}`, own, new Map([...(near ? site.told : NONE), ...toldBy(own, call, site, { unit, scan, told: NONE })]))
  }
  const { thing, how, name } = widget
  if (AROUND.has(name)) return axis
  const slot = arg.name ?? libraries.toldBy(thing, how).filter((one) => !one.named)[nth]?.name ?? ''
  // `ListenableBuilder(builder: (context, child) => Row(children: [child!]), child: …)` has a place for it there.
  const build = slot === 'child' ? bare(argOf(call, 'builder')?.value) : null
  const last = build?.type === 'Function' && build.params.list.length > 1 ? build.params.list.at(-1) : null
  if (last) return inner(site.scan, site.unit, `${last.name}@${build.start}`, build, site.told)
  if (HOLDS.has(name)) return HOLDS.get(name)(asking(call, widget, site), axis, slot, share)
  // The parts of a page that scrolls go the way of that.
  if (/^Sliver/.test(name)) return axis === 'x'
  if (OF_FLUTTER.test(thing.unit.path)) return HELD.test(slot) ? axis : undefined
  const { own, state } = codeOf(thing) ?? {}
  const told = toldTo(widget, call, site)
  const field = libraries.toldBy(thing, how).find((one) => one.name === slot)?.inside ?? slot
  const ends = [...(own ? inner(own, thing.unit, field, true, told) : []), ...(state ? inner(state, thing.unit, `widget.${field}`, true, told) : [])]
  return ends.length ? ends : slot === 'child' ? axis : undefined
}

/**
 * Whether the room has an end in a place: true, false, null where nothing may take all of it, or undefined when nobody can tell.
 * @param {object[]} way all that stands around the place, from the file down
 * @param {Axis} axis
 * @param {{ unit: import('./libraries.js').Unit, isShare?: boolean }} at `isShare` asks for what a widget has that takes a share of its row
 */
export function isEnded(way, axis, { unit, isShare = false }) {
  many = 0
  const ends = endsIn(way, axis, { unit, share: isShare ? { type: 'Share' } : null })
  return ends.includes(false) ? false : ends.includes(null) ? null : ends.length > 0 && ends.every((one) => one === true) ? true : undefined
}
