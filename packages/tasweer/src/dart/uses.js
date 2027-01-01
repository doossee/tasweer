// What a widget does with what it is told. `AppButton(color: …)` may paint its box with that, or its words, and only its own code says which. So that code is
// read here: where a value goes in it, through names, conditions and what is made of it, until a widget takes it whose look is known. What is told to the
// outermost box of a widget, or to its only words, is its own look then, and can be changed in the copy that a page has.
import { classKey } from '../classes.js'
import { EditError } from '../errors.js'
import { children } from '../nodes.js'
import { namesOf, PARTS as LETTERS } from './letters.js'
import { OF_FLUTTER } from './libraries.js'
import { endsOf, isDressed, squared, usual } from './look.js'
import { madeBy } from './names.js'
import { wayOf } from './pen.js'
import { read } from './syntax.js'
import { argOf, bare, linesOf, madeIn, placesOf, UNITS } from './values.js'
import { ways } from './ways.js'

/**
 * @typedef {{ node: object, up: Way | null }} Way a place in the code, with all that stands around it
 * @typedef {{ node: object, asked: Map<string, Way[]>, made: Map<string, Way[]> }} Scan a class, where it asks for something by its name, and what is kept there under a name
 * @typedef {{ thing: import('./libraries.js').Thing, how: string, call: object, way: string }} Goal a widget that takes a value, and the names on the way to it there, `decoration.color`
 * @typedef {{ libraries: import('./libraries.js').Libraries, root: string }} Known the project
 */

/** So long the code of a file may be. What is longer is no widget of an app, but charts and tables of a package. */
const LONG = 400_000
/** So many widgets may stand in one another before one is reached that is known. */
const DEEP = 6

const kinds = new WeakMap()
/** What a widget looks like, by a name that is known here. `FaIcon` of a package is an `Icon` with something more to it, and is told its size and colour like any other. */
export function kindOf(thing, tag, libraries) {
  if (isDressed(tag)) return tag
  if (!kinds.has(thing)) {
    const isKnown = (one) => isDressed(one.name) && OF_FLUTTER.test(one.unit.path)
    let at = libraries.parentOf(thing)
    for (let n = 0; at && !isKnown(at); n++) at = n < 5 ? libraries.parentOf(at) : null
    kinds.set(thing, at?.name ?? null)
  }
  return kinds.get(thing) ?? tag
}

// --- The code of a widget ---------------------------------------------------------------------------------------------------------

/** The function, the block or the class that a name belongs to. */
function homeOf(way, name) {
  for (let at = way, from = null; at; from = at.node, at = at.up) {
    // `if (footer case final footer?)` asks for the outer one first.
    if (at.node.type !== 'File' && from !== at.node.test && madeBy(at.node).has(name)) return at.node
  }
  return null
}
/** What the code asks for there: `widget.options.color`. A name that is only known in a block goes by the place of that too. */
export function keyOf(node, way) {
  const e = bare(node)
  if (e.type === 'This') return 'this'
  if (e.type === 'Name') {
    const home = homeOf(way, e.name)
    return !home || home.type === 'Class' ? e.name : `${e.name}@${home.start}`
  }
  if (e.type !== 'Member' || (e.sign !== '.' && e.sign !== '?.')) return null
  const of = keyOf(e.value, way)
  return of && (of === 'this' ? e.name : `${of}.${e.name}`)
}
/** @returns {Scan} */
function scan(node) {
  const [asked, made] = [new Map(), new Map()]
  const keep = (map, key, way) => (map.has(key) ? map.get(key).push(way) : map.set(key, [way]))
  const visit = (node, up) => {
    const way = { node, up }
    if (node.type === 'Name' || node.type === 'Member') {
      const key = keyOf(node, way)
      if (key) keep(asked, key, way)
    }
    if (node.type === 'Made' && node.value) keep(made, keyOf({ type: 'Name', name: node.name }, way), way)
    if (node.type === 'Assign' && node.sign === '=') keep(made, keyOf(node.left, way), way)
    if (/^(Method|Getter)$/.test(node.type)) keep(made, node.name, way)
    if (node.type === 'NamedFunction' && up) keep(made, keyOf({ type: 'Name', name: node.name }, up), way)
    for (const child of children(node)) visit(child, way)
  }
  visit(node, null)
  return { node, asked, made }
}
const scans = new WeakMap()
/** The same for code that is looked through again and again. @returns {Scan} */
export function scanOf(node) {
  if (!scans.has(node)) scans.set(node, scan(node))
  return scans.get(node)
}

/** The files that have been read last. Many a file has several widgets. */
const files = new Map()
const MANY = 50
/** The code of a file as it is now, with the widgets in it that have been looked through. */
function fileOf(unit) {
  const { code } = unit
  if (files.get(unit)?.code !== code) {
    let { tree = null } = unit
    try {
      if (!tree && code.length < LONG) tree = read(code).file
    } catch {
      // Somebody is in the middle of changing it.
    }
    files.set(unit, { code, tree, found: new Map() })
    if (files.size > MANY) files.delete(files.keys().next().value)
  }
  return files.get(unit)
}
export const treeOf = (unit) => fileOf(unit).tree
/** @returns {{ own: Scan, state: Scan | null } | null} a widget as it is in the code now, and the state that builds it */
export function codeOf({ name, unit }) {
  const { tree, found } = fileOf(unit)
  if (!tree) return null
  if (!found.has(name)) {
    const all = tree.list.filter((node) => node.type === 'Class')
    const [own, state] = [all.find((node) => node.name === name), all.find((node) => node.parent?.args?.list[0]?.name === name)]
    found.set(name, own ? { own: scanOf(own), state: state ? scanOf(state) : null } : null)
  }
  return found.get(name)
}

/** What a function gives back, on all of its ways. */
function givenBy(body) {
  if (body?.type === 'Gives') return [body.value]
  const found = []
  const visit = (node) => {
    if (node.type === 'Return') return void (node.value && found.push(node.value))
    if (!/Function|Class/.test(node.type)) for (const child of children(node)) visit(child)
  }
  if (body?.type === 'Block') visit(body)
  return found
}

/** What only holds something else, and hands on what it is told to that. */
const BUILDS = /^(\w*[bB]uilder)$/

/**
 * The calls that make the whole of a widget, one in the other: the box, the button in it, the words in that. Where several stand side by side it ends.
 * @param {(call: object) => object | null} widgetOf
 */
function wholeOf({ own, state }, widgetOf) {
  const found = new Set()
  const seen = new Set()
  const [scan] = [state, own].filter((one) => one?.node.list.some((m) => m.type === 'Method' && m.name === 'build'))
  if (!scan) return found
  /** What a name stands for, wherever it is made. */
  const behind = (key) => (scan.made.get(key) ?? []).flatMap(({ node }) => (node.type === 'Assign' ? [node.right] : node.type === 'Made' ? [node.value] : givenBy(node.body)))
  const wayTo = new Map([...scan.asked.values()].flat().map((way) => [way.node, way]))
  const visit = (value) => {
    const e = bare(value)
    if (!e || seen.has(e)) return
    seen.add(e)
    if (e.type === 'Name' || e.type === 'Member') return void behind(wayTo.has(e) ? keyOf(e, wayTo.get(e)) : e.name).forEach(visit)
    if (e.type === 'Function') return void givenBy(e.body).forEach(visit)
    if (e.type !== 'Call') return void ways(e).forEach(visit)
    if (!widgetOf(e)) {
      const { callee } = e
      if (callee.type === 'Name' || callee.value?.type === 'This') behind(callee.name).forEach(visit)
      else ways(e).forEach(visit)
      return
    }
    found.add(e)
    const inner = argOf(e, 'child') ?? e.args.list.find((arg) => BUILDS.test(arg.name) || (!arg.name && bare(arg.value).type === 'Function'))
    if (inner) visit(inner.value)
  }
  givenBy(scan.node.list.find((m) => m.type === 'Method' && m.name === 'build').body).forEach(visit)
  return found
}

// --- Where a value goes -----------------------------------------------------------------------------------------------------------

/** What a value becomes a part of when a class is told it, by the names of a look. An empty list hands it on as it is, and null is the end of the way. */
function namesIn({ name, way }, arg) {
  if (!name) return way === 'circular' ? ['circular'] : typeof arg === 'string' ? [arg] : way === 'all' ? ['all'] : null
  if (/^(Widget|Material)StateProperty(All)?$|^AlwaysStoppedAnimation$|^ColorFilter$/.test(name)) return arg ? null : []
  if (/^EdgeInsets/.test(name)) return way === 'all' ? ['all'] : typeof arg === 'string' ? [arg] : [(way === 'fromSTEB' ? ['start', 'top', 'end', 'bottom'] : ['left', 'top', 'right', 'bottom'])[arg]]
  if (/^BorderRadius/.test(name)) return way === 'circular' ? ['circular'] : []
  if (name === 'Radius') return way === 'circular' ? ['circular'] : null
  if (/^(Border|BorderDirectional)$/.test(name)) return way === 'all' ? [arg] : []
  if (name === 'GoogleFonts' && arg === 'textStyle') return []
  if (name === 'Size') return way === 'fromHeight' ? ['height'] : way === 'fromWidth' ? ['width'] : typeof arg === 'number' ? [['width', 'height'][arg]] : null
  return typeof arg === 'string' ? [arg] : null
}
/** A number that comes out of others is told what they are told. */
const COUNTS = /^(min|max|lerpDouble)$/
/** Something else comes out of these. */
const OTHER = /^to(String|Json|ARGB32|RadixString)|^compute/

/**
 * All that takes a value in the end.
 * @param {Way} way where it is asked for
 * @param {Scan} scan of the class around that
 * @param {{ widgetOf(call: object): { thing: object, how: string } | null, more(scan: Scan, key: string): [Way, Scan][], styleOf(call: object, place: string | number): string | null, parent: object | null }} at
 * @param {string[]} names what it is a part of so far
 * @returns {Generator<Goal>}
 */
function* goals(way, scan, at, names = [], seen = new Set()) {
  if (seen.has(way.node)) return
  seen.add(way.node)
  let arg = null
  for (let one = way; one.up; one = one.up) {
    const { node, up } = one
    const outer = up.node
    switch (outer.type) {
      case 'Brackets': case 'Sure': case 'As': case 'Const': case 'Maybe': case 'Args': case 'Function': case 'Gives': case 'Return': case 'Block': case 'Labeled': case 'Try': case 'Catch': continue
      case 'Arg':
        arg = outer
        continue
      case 'Binary':
        if (outer.sign !== '??' && !/^[-+*/]$/.test(outer.sign)) return
        // The more there are of them the less it is: `width / count`.
        if (/^[-/]$/.test(outer.sign) && outer.right === node) return
        continue
      case 'Choice': case 'IfElement': case 'If':
        if (outer.test === node) return
        continue
      case 'Case': case 'For': case 'While':
        if (outer.body !== node) return
        continue
      case 'CaseLines':
        if (!outer.list.includes(node)) return
        continue
      case 'Switch': case 'SwitchLine':
        if (outer.value === node) return
        continue
      case 'Member':
        // `color.withOpacity(0.5)` is still that colour, and `16.w` that size, but `style.color` is another thing than the style.
        if (up.up?.node.type === 'Call' && up.up.node.callee === outer ? OTHER.test(outer.name) : !UNITS.has(outer.name)) return
        continue
      case 'Made': case 'Assign': case 'Getter': case 'Method': {
        if ((outer.value ?? outer.right ?? outer.body) !== node || outer.name === 'build') return
        const key = outer.type === 'Assign' ? keyOf(outer.left, up) : outer.type === 'Made' ? keyOf({ type: 'Name', name: outer.name }, up) : outer.name
        for (const [next, home] of key ? at.more(scan, key) : []) yield* goals(next, home, at, names, seen)
        return
      }
      case 'Call': {
        if (outer.callee === node) continue
        const place = arg.name ?? placesOf(outer).indexOf(arg)
        const widget = at.widgetOf(outer)
        if (widget) return void (yield { ...widget, call: outer, way: [place, ...names].join('.') })
        // `super(style: …)` in a widget that is another one with some of its settings made.
        if (outer.callee.type === 'Super' || outer.callee.value?.type === 'Super') return void (at.parent && (yield { thing: at.parent, how: outer.callee.name ?? '', call: outer, way: [place, ...names].join('.') }))
        const made = madeIn(outer)
        const { callee } = outer
        // A function of the app may give a style, `heading(size: 20)`.
        const letter = at.styleOf(outer, place)
        const next = letter ? [letter] : made ? namesIn(made, place) : COUNTS.test(callee.name) || callee.name === 'merge' ? [] : callee.type === 'Member' && typeof place === 'string' ? [place] : null
        if (!next) return
        names = [...next, ...names]
        continue
      }
      default: return
    }
  }
}

// --- What a widget wears ----------------------------------------------------------------------------------------------------------

/** What a value of a look may be. */
const KIND = /^(Color|double|num|int|EdgeInsets\w*|BorderRadius\w*|BorderSide|Border|BoxBorder|BoxShadow|TextStyle|FontWeight|FontStyle|TextDecoration|TextAlign|BoxFit|MainAxisAlignment|CrossAxisAlignment|(Shape|Outlined)Border)$/
const isLook = (kind) => Boolean(kind) && !kind.makes && (KIND.test(kind.name) || (kind.name === 'List' && kind.args[0]?.name === 'BoxShadow'))
/** What it looks like while something happens to it. */
const FOR_NOW = /^(disabled|hover(ed)?|press(ed)?|focus(ed)?|splash|highlight|selected|unselected|active|inactive|loading|error|overlay|shadow|ripple)([A-Z_]|$)/
/** What is about the words of a widget, and not about its box. */
const WORDS = new Set(['typo', 'fontSize', 'weight', 'leading', 'tracking', 'italic', 'line', 'align'])
/** Where a value goes to several things, these count more. */
const FIRST = ['bg', 'color', 'borderColor']
const placeOf = (property) => (FIRST.includes(property) ? FIRST.indexOf(property) : FIRST.length)

/**
 * What a widget can be told of its look, by the ways to that: `color`, or `options`, `FFButtonOptions`, `color` where it is told all of that in one.
 * @returns {{ path: (string | number)[], kind: string, isNeeded: boolean, isBound?: boolean }[]} `isBound` where that cannot be made of a look alone, and has to be there already
 */
function toldTo(thing, how, libraries) {
  const list = (of, way, before) => {
    const all = libraries.toldBy(of, way)
    const places = all.filter((t) => !t.named)
    return all.filter((t) => t.name && t.name !== 'key' && !FOR_NOW.test(t.name)).map((t) => ({ ...t, path: [...before, t.named ? t.name : places.indexOf(t)] }))
  }
  return list(thing, how, []).flatMap(({ name, kind, path, required }) => {
    if (isLook(kind)) return [{ name, path, kind: kind.name, isNeeded: required }]
    if (!kind || kind.makes || !/^[A-Z]/.test(kind.name) || typeof path[0] !== 'string') return []
    const inner = libraries.find(thing.unit, kind.name, kind.prefix)
    if (inner?.sort !== 'class' || inner.isAbstract || OF_FLUTTER.test(inner.unit.path) || !inner.ways.has('') || libraries.sortOf(inner)) return []
    const isBound = libraries.toldBy(inner, '').some((t) => t.required && !isLook(t.kind))
    return list(inner, '', [name, kind.name]).flatMap((t) => (isLook(t.kind) ? [{ name: t.name, path: t.path, kind: t.kind.name, isNeeded: t.required, isBound }] : []))
  }).toSorted((a, b) => Boolean(a.isBound) - Boolean(b.isBound))
}

/** What the words of a widget are, in its code. */
const saidIn = (call, code) => {
  const { value } = placesOf(call)[0] ?? argOf(call, 'text') ?? argOf(call, 'data') ?? argOf(call, 'label') ?? {}
  return value ? code.slice(value.start, value.end) : null
}

/**
 * @typedef {Map<import('./libraries.js').Unit, string>} Sources the files that a look was read from, with the code that they had then
 * @typedef {import('./parts.js').Part & { takes?: string[] }} Worn `takes` are the places in the file of the widget where that comes to in the end, `40:16`
 */

const worn = new WeakMap()
/** Those that are looked at just now, and what has been read for each: one may stand in itself. */
const open = new Map()
/** Another code of a widget may do something else with what it is told, and so may one that it is made of. */
export const isSame = (sources) => [...sources].every(([unit, code]) => unit.code === code)
/**
 * The look of a widget that nobody knows here, from its own code and from the names that it has for it.
 * @param {import('./libraries.js').Thing} thing
 * @param {string} how
 * @param {Known} at
 * @returns {{ parts: Worn[], needs: string[], sources: Sources }} `needs` are the ways to what it cannot do without
 */
export function wornBy(thing, how, at) {
  const { version } = at.libraries
  const outer = [...open.values()].at(-1)
  const known = worn.get(thing)?.get(how)
  let found = known?.version === version && isSame(known.found.sources) ? known.found : null
  if (!found) {
    if (open.has(thing) || open.size > DEEP) return { parts: [], needs: [], sources: new Map() }
    const sources = new Map([[thing.unit, thing.unit.code]])
    open.set(thing, sources)
    try {
      found = { ...look(thing, how, at), sources }
    } finally {
      open.delete(thing)
    }
    if (!worn.has(thing)) worn.set(thing, new Map())
    worn.get(thing).set(how, { version, found })
  }
  if (outer) for (const [unit, code] of found.sources) outer.set(unit, code)
  return found
}

function look(thing, how, at) {
  const told = toldTo(thing, how, at.libraries)
  const code = told.length && !OF_FLUTTER.test(thing.unit.path) ? codeOf(thing) : null
  const uses = code ? usesIn(thing, how, code, at) : null
  const parts = []
  const taken = new Set()
  for (const { name, path, kind, isBound } of told) {
    const said = uses?.(path) ?? []
    const found = said.length ? chosen(said, path, kind) : usual(kind, name, path)
    const whole = found && kind === 'int' ? inWholes(found) : found
    const part = whole && isBound ? { ...whole, read: (d) => (argOf(d.call, path[0]) ? whole.read(d) : { classes: [], can: [] }) } : whole
    if (!part || part.props.every((property) => taken.has(property))) continue
    parts.push(part.props.some((property) => taken.has(property)) ? without(part, taken) : part)
    for (const property of part.props) taken.add(property)
  }
  return { parts, needs: told.filter((t) => t.isNeeded).map((t) => wayOf(t.path)) }
}
/** The same part for something that is told in whole numbers, `final int size`. */
const inWholes = (part) => ({
  ...part,
  write(pen, d, look) {
    if (part.props.some((property) => look.get(property) && !/-\[?\d+(px)?\]?$/.test(look.get(property)))) throw new EditError('Здесь может стоять только целое число.')
    part.write(pen, d, look)
  },
})
/** The same part, but for what another one is about already. */
function without(part, taken) {
  const props = part.props.filter((property) => !taken.has(property))
  const only = (list) => list?.filter((property) => props.includes(property))
  return {
    ...part, props,
    read(d) {
      const { classes, can, busy } = part.read(d)
      return { classes: classes.filter((cls) => props.some((property) => property === propertyIn(cls))), can: only(can), busy: only(busy) }
    },
  }
}
const propertyIn = (cls) => classKey(cls)?.slice(1)

/**
 * The part for a value, by what becomes of it.
 * @returns {Worn | null}
 */
function chosen(said, path, kind) {
  const all = said.filter(({ isOwn }) => isOwn).map(({ end, place }) => ({ place, part: end.make(path, kind) })).sort((a, b) => placeOf(a.part.props[0]) - placeOf(b.part.props[0]))
  if (!all.length) return null
  const only = (property) => all.filter(({ part: { props } }) => props.length === 1 && props[0] === property)
  const [across, down] = [only('w'), only('h')]
  const [part, by] = across.length && down.length ? [squared(path), [...across, ...down]] : [all[0].part, all.filter(({ part }) => part.props[0] === all[0].part.props[0])]
  return { ...part, takes: [...new Set(by.flatMap(({ place }) => place ?? []))] }
}

/**
 * What a widget does with what it is told.
 * @returns {(path: (string | number)[]) => { end: import('./parts.js').End, isOwn: boolean, place: string | null }[]} `isOwn` is set where that is a look of the widget itself, and not of something that stands in it
 */
function usesIn(thing, how, code, { libraries, root }) {
  const { unit } = thing
  const placeAt = linesOf(unit.code)
  const found = new Map()
  const widgetOf = (call) => {
    if (!found.has(call)) {
      const made = madeIn(call)
      const of = made?.name ? libraries.find(unit, made.name, made.prefix) : null
      const isWidget = of && libraries.sortOf(of) === 'widget' && of.ways.has(made.way)
      found.set(call, isWidget ? { thing: of, how: made.way } : null)
    }
    return found.get(call)
  }
  const { own, state } = code
  /** A field of the widget is known in its state too. */
  const more = (scan, key) => [...(scan.asked.get(key) ?? []).map((way) => [way, scan]), ...(scan === own && state && !key.includes('@') ? (state.asked.get(`widget.${key}`) ?? []).map((way) => [way, state]) : [])]
  const styleOf = ({ callee, ...call }, place) => {
    const made = madeIn({ ...call, callee })
    const told = made?.way ? libraries.styleBy(libraries.find(unit, made.name ?? '', made.prefix), made.way) : callee.type === 'Name' ? libraries.find(unit, callee.name)?.told : null
    const [property] = told ? (Object.entries(namesOf(told)).find(([, one]) => (one.name ?? one.place) === place) ?? []) : []
    return property ? LETTERS[property][1] : null
  }
  const at = { widgetOf, more, styleOf, parent: libraries.parentOf(thing) }
  const whole = wholeOf(code, widgetOf)
  const isOurs = (of) => of.unit.path.startsWith(`${root}/`)
  const endsIn = (of, how) => {
    const known = isOurs(of) ? null : endsOf(kindOf(of, how ? `${of.name}.${how}` : of.name, libraries))
    return known?.size ? known : endsOf(wornBy(of, how, { libraries, root }).parts)
  }
  const speaks = ({ thing: of, how }) => (isOurs(of) ? wornBy(of, how, { libraries, root }).parts.some((part) => part.props.includes('fontSize')) : TEXTS.test(kindOf(of, of.name, libraries)))
  let speakers = null
  /** All that has words of its own in the widget. */
  const words = () => (speakers ??= callsIn(code).filter((call) => widgetOf(call) && speaks(widgetOf(call))))
  const start = own.node.list.find((m) => m.type === 'Constructor' && !m.primary && (m.name ?? '') === how)

  return (path) => {
    const key = pathKey(path, thing, how, libraries)
    if (!key) return []
    const all = [...more(own, key), ...(start ? more(own, `${key}@${start.start}`) : [])].flatMap(([way, scan]) => [...goals(way, scan, at)])
    const takes = new Set(all.map(({ call }) => call))
    return all.flatMap(({ thing: of, how, call, way }) => {
      const end = endsIn(of, how).get(way)
      if (!end) return []
      const [property] = end.make([0]).props
      const isAlone = () => {
        const said = saidIn(call, unit.code)
        return words().every((other) => other === call || takes.has(other) || saidIn(other, unit.code) === said)
      }
      const isInk = property === 'color' && !words().length
      const isUp = call.callee.type === 'Super' || call.callee.value?.type === 'Super'
      const { line, column } = placeAt(nameOf(call).start)
      return [{ end, place: isUp ? null : `${line}:${column}`, isOwn: whole.has(call) || isUp || isInk || ((WORDS.has(property) || property === 'color') && words().includes(call) && isAlone()) }]
    })
  }
}
/** By which name the code of a widget asks for something that it is told: the field has it, whatever the constructor calls that. */
function pathKey(path, thing, how, libraries) {
  const told = libraries.toldBy(thing, how)
  if (typeof path[0] === 'string') return wayOf([told.find((t) => t.name === path[0])?.inside ?? path[0], ...path.slice(1)])
  return told.filter((t) => !t.named)[path[0]]?.name ?? null
}
/** Flutter says that a widget is where the name of its constructor is. */
function nameOf({ callee }) {
  const e = callee.type === 'Typed' ? callee.value : callee
  return e.at ?? e
}
const TEXTS = /^(Text|SelectableText|AutoSizeText|RichText)$/
const callsIn = ({ own, state }) => {
  const found = []
  const visit = (node) => {
    if (node.type === 'Call') found.push(node)
    for (const child of children(node)) visit(child)
  }
  for (const scan of [own, state]) if (scan) visit(scan.node)
  return found
}
