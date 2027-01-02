// Reads one Dart file and describes what the editor can address in it: its widgets, the way it does with JSX.
import { children } from '../nodes.js'
import { settle } from './built.js'
import { Libraries, OF_FLUTTER, unitOf } from './libraries.js'
import { later } from './later.js'
import { fillIn, listIn } from './lists.js'
import { AROUND, isDressed, lookOf } from './look.js'
import { said } from './lex.js'
import { topNames } from './names.js'
import { askedIn, speakersIn } from './phrases.js'
import { isSpan, outerSpan } from './spans.js'
import { isBar } from './spots.js'
import { read } from './syntax.js'
import { hasUsual, untold } from './told.js'
import { kindOf, wornBy } from './uses.js'
import { argOf, bare, chosenIn, fixedBy, knowsTheme, linesOf, madeIn, madeOnce, shareIn, valueOf } from './values.js'
import { coverOf, leadsTo, meet, topOf, ways } from './ways.js'

export const isDart = (file) => /\.dart$/.test(file)

/**
 * What is known of the project that the files are from.
 * @typedef {object} Known
 * @property {Libraries} libraries
 * @property {string} root where the project is
 * @property {string} name what its package is called
 * @property {'whole' | 'near' | 'top' | null} [way] how its files name each other, see `wayOf` in imports.js
 * @property {(name: string) => string | null} [homes] the address of a library that has something by this name
 * @property {(file: string) => string} [uriOf] the address of a file of the project, which is given by its whole path
 * @property {(thing: import('./libraries.js').Thing) => string | null} [addressOf] how the code gets a set of icons
 * @property {(thing: import('./libraries.js').Thing) => boolean} [isSliver] whether a widget of the project is a part of a page that scrolls
 * @property {() => import('./units.js').Counts} [counts] what the sizes of the project are counted in
 * @property {() => import('./fields.js').Fields} [fields] what the theme says of all fields to write in
 * @property {(thing: import('./libraries.js').Thing, unit: import('./libraries.js').Unit) => { way: object[], unit: import('./libraries.js').Unit }[]} [copiesOf] all places where a widget of the project is used, with those of a file as they are in `unit`
 * @property {() => Set<string>} [wide] the kinds of buttons that the theme makes as wide as they can be
 * @property {(unit: import('./libraries.js').Unit) => { ast: object, code: string } | null} [nowIn] a file of the project as the drafts make it, and null for one that some tool has written
 * @property {(name: string) => boolean} [isTested] whether a test of the project asks for something by this name
 */
/** @type {Known} */
let known = { libraries: new Libraries({ resolve: () => null, read: () => null }), root: '', name: '' }
/** @param {Known} project */
export const knowProject = (project) => void (known = project)
export const librariesNow = () => known
/** Asks something of a file when other files may have been read since then, maybe those of another project. */
function knowing(project, ask) {
  const before = known
  known = project
  try {
    return ask()
  } finally {
    known = before
  }
}

/** What happens when something is pressed. */
const ACTS = /^(on[A-Z]|recognizer$)/
/** What a widget holds, in names that it is told it by. All else that shows widgets is a part of its own: a title, an icon before the text. */
export const CONTENT = /^(child|children|sliver|slivers|body|home)$/
/** They are pressed or read as one thing, whatever they are made of, so nothing else is put into them. */
const WHOLE = /(Button|Chip|Tile|Tab|Badge|Tooltip|Avatar|Icon|Image|Field|App)$/
/** What is called for each thing of a list. */
const LOOPS = /^(map\w*|expand\w*|generate|builder|separated)$/
const REPEATS = /^(item|separator|row|cell|tile|group|section|tab|page)\w*Builder$/
/** What is written into. All of them may be told their look in one place, by the theme. */
const FIELD = /^(TextField|TextFormField|DropdownButtonFormField)\b/

/** Context of a widget that has no neighbours to change places with. */
const ALONE = { parent: null, list: null, slot: null, unit: -1, unitNode: null, around: [], page: null, isSite: false }

/** What an app is told of its pages. */
const OF_PAGES = /^(home|routes|routerConfig|routerDelegate|onGenerateRoute|getPages)$/
/** Whether the pages of an app open in it, one in the place of another: `MaterialApp(home: …)`, `Navigator(…)`. */
const showsPages = ({ name }, told) => /^(Navigator|Router|RouterOutlet|AutoRouter|AutoTabsRouter)$/.test(name) || (/App$/.test(name) && told.some((t) => OF_PAGES.test(t.name)))
/** A way to a page, `MaterialPageRoute(builder: …)`, `GetPage(page: …)`, and what of it the page is. */
const ROUTE = /(Route(Builder)?|Page)$/
const OPENED = /^(builder|pageBuilder|page|child)$/

/** The words of a text, in pieces: what is written out, and what comes from the code between that. */
export function piecesOf(code, node) {
  const e = bare(node)
  if (e?.type !== 'String') return null
  const pieces = []
  e.pieces.forEach((piece) => {
    piece.parts.forEach((part) => {
      if (part.type !== 'Text') return pieces.push({ slot: part })
      const last = pieces.at(-1)
      const words = said(code, { s: part.start, e: part.end }, piece)
      // Two strings side by side are one text.
      if (last?.at) Object.assign(last, { words: last.words + words, at: [...last.at, { part, piece }] })
      else pieces.push({ words, at: [{ part, piece }] })
    })
  })
  return pieces
}

/** A value that is written out: words, a number, yes or no. Nothing when the code makes it. */
export function plainOf(code, node) {
  const e = bare(node)
  if (e?.type === 'Bool') return e.value
  if (e?.type === 'Number') return Number(e.value.replace(/_/g, ''))
  if (e?.type === 'Unary' && e.sign === '-' && e.value.type === 'Number') return -Number(e.value.value)
  if (e?.type !== 'String') return undefined
  const pieces = piecesOf(code, e)
  return !pieces.length ? '' : pieces.length === 1 && pieces[0].at ? pieces[0].words : undefined
}

/** @param {boolean} [draft] every known widget carries a mark, so one without it is new */
export function parseDart(file, code, draft = false) {
  const { libraries, root } = known
  const placeAt = linesOf(code)
  /** A place that cannot be read, told the way it is for other languages. */
  const refuse = (error) => {
    if (error.at === undefined) return error
    const { line, column } = placeAt(error.at)
    return Object.assign(new SyntaxError(`${error.message} (${line}:${column})`), { loc: { line, column } })
  }
  let found
  try {
    found = read(code)
  } catch (error) {
    throw refuse(error)
  }
  const { file: tree, comments, errors } = found
  if (errors.length) throw refuse(errors[0])
  const path = `${root}/${file}`
  const elements = new Map()
  /** What the looks have found on their way. */
  const rests = { sizes: new Map(), colors: new Map(), readFrom: new Map(), fields: null }
  const unit = Object.assign(unitOf(path, code, tree), { tree, elements })
  const mod = {
    file, code, ast: tree, sfc: null, dart: true, unit, notes: comments,
    elements, imports: [], importNodes: tree.list.filter((n) => n.type === 'Import'),
    exports: new Map([...topNames(tree)].filter((name) => !name.startsWith('_')).map((name) => [name, name])), passed: new Map(), stars: [],
    names: topNames(tree), components: new Map(), cvas: new Map(),
    /** What the constants come to that the looks of this file name. */
    get colors() {
      return dressed(mod) && rests.colors
    },
    /** What the code puts between all the widgets of a row: it is no element, but the gap of that row. */
    fills: [],
    /** What widgets are told in one and is no widget itself. */
    objects: [],
    /** The files that the looks of own widgets were read from, with the code that they had then. */
    get readFrom() {
      return dressed(mod) && rests.readFrom
    },
    /** What the theme says of all fields, where the file has one. Looks of fields hold only as long as that stays the same. */
    get fields() {
      return dressed(mod) && rests.fields
    },
  }
  const abroad = (name) => {
    const uri = known.homes?.(name)
    return uri ? libraries.named(libraries.host.resolve(uri), name) : null
  }
  /** What is known where a widget stands. */
  const placeAs = (way) => ({ code, scope: unit, libraries, way, abroad })
  const things = new Map()
  const thingOf = (name, prefix) => {
    const key = `${prefix ?? ''}.${name}`
    if (!things.has(key)) things.set(key, libraries.find(unit, name, prefix))
    return things.get(key)
  }

  /** What a call makes, when that is one of those that are looked for, or null. `at` is the name of the constructor: that is where Flutter says that a widget is. */
  const madeBy = (call, isOne) => {
    const path = []
    let node = call.callee
    let isTyped = false
    for (; (node.type === 'Member' && node.sign === '.') || node.type === 'Typed'; node = node.value) node.type === 'Typed' ? (isTyped = true) : path.unshift(node)
    if (node.type !== 'Name') return null
    const prefix = path.length && libraries.isPrefix(unit, node.name) ? node.name : null
    const [name, way, ...more] = prefix ? [path[0], path[1], ...path.slice(2)] : [node, path[0], ...path.slice(1)]
    if (more.length || !/^[_$]*[A-Z]/.test(name.name)) return null
    let thing = thingOf(name.name, prefix)
    if (thing?.sort === 'type') thing = thing.kind && libraries.find(thing.unit, thing.kind.name, thing.kind.prefix)
    if (!thing || !isOne(thing) || !thing.ways.has(way?.name ?? '')) return null
    const nameAt = name.at ?? name
    // Flutter tells where the last name stands. Behind `const` and `new`, and with types between the names, that is the first one.
    return { thing, way: way?.name ?? '', tag: way ? `${name.name}.${way.name}` : name.name, nameAt, at: call.word || isTyped ? node : way?.at ?? nameAt }
  }
  /** The widget that a call makes, or null. */
  const widgetOf = (call) => madeBy(call, (thing) => libraries.sortOf(thing) === 'widget')
  /** The piece of a text that it makes. */
  const spanOf = (call) => madeBy(call, isSpan)

  /** Whether a call only puts together what it is told, so that each part can be found in it: a class does, and so does a function that gives a style. */
  const isMade = (call) => {
    const { callee } = call
    const made = madeIn(call)
    if (!made) return Boolean(callee.type === 'Name' ? libraries.find(unit, callee.name)?.told : libraries.ofStyle(unit).get(callee.name)?.told)
    const thing = made.name ? thingOf(made.name, made.prefix) : null
    return !made.way || made.way === 'styleFrom' || !thing || Boolean(thing.ways?.has(made.way) || libraries.styleBy(thing, made.way))
  }

  /** A key of a phrase that has a name: `LocaleKeys.title`. */
  const constant = (home, name) => {
    const { code, node } = valueOf(thingOf(home, null)?.fixed?.get(name)?.value ?? 'null')
    const pieces = piecesOf(code, node)
    return pieces?.length === 1 ? (pieces[0].words ?? null) : null
  }
  mod.asking = { names: speakersIn(tree), constant }
  /** What a value takes from the translation files, without the widgets in it. A name stands for what the code has put into it. */
  const askedBy = (value, way) => {
    const skip = (node) => node.type === 'Call' && Boolean(widgetOf(node) ?? spanOf(node))
    const own = askedIn(code, value, { ...mod.asking, skip })
    const made = bare(value).type === 'Name' ? madeOnce(bare(value).name, { way }) : null
    return made ? askedIn(code, made.node, { ...mod.asking, skip }).map(({ value }) => ({ value })) : own
  }

  /** Values that are written out go to the props, and those of a list by their names. */
  const propOf = (value, told, thing) => {
    const plain = plainOf(code, value)
    if (plain !== undefined) return plain
    const name = told?.kind && chosenIn(bare(value))
    return name && libraries.choicesOf(thing, told.kind)?.values.includes(name) ? name : undefined
  }

  /** The one widget that a value is, whatever calls it goes through. */
  const heldIn = (value) => {
    const e = bare(value)
    if (e?.type !== 'Call' || widgetOf(e)) return e?.type === 'Call' ? e : null
    meet(e, { tree, unit, libraries })
    return ways(e).length === 1 ? heldIn(ways(e)[0]) : null
  }
  /** Where something stands that the code says there: among others in a list, or in a place of its own. */
  const placeOf = (node, way, ctx) => {
    const { unitNode, loop, around } = ctx
    const whole = unitNode && leadsTo(unitNode, around[0] ?? node) ? unitNode : null
    const slot = whole && ctx.slot
    const row = ctx.list ?? slot?.attr
    return {
      parent: ctx.parent?.id ?? null, list: row ? `${file}:${row.start}` : null, unit: ctx.unit, direct: unitNode === node, moves: Boolean(row && whole), loop,
      listNode: ctx.list, unitNode, whole, slot, around, cover: coverOf(way), way, holds: ctx.holds ?? null, alone: Boolean(slot) && !ctx.list,
    }
  }
  /**
   * What a widget looks like, and what of that can be changed.
   * @param {{ list: string | null }} at where it stands
   * @param {object | null} parent the widget that holds it there
   */
  const dress = (element, at, parent) => {
    const { id, tag, thing, how, told, node, way, around, cover, owner } = element
    const project = known
    const names = new Map()
    /** The widget as it is with what a copy of it says, or with all but one of that. */
    const seen = (but = null) => {
      // Its look is the one that a copy has when nobody tells it another.
      const about = { widget: mod.components.get(owner)?.fn ?? null, holds: CONTENT, isWidget: (call) => Boolean(widgetOf(call)), isMade, isShare: (value, around) => Boolean(shareIn(value, { ...placeAs(way), way: around })) }
      const known = (one) => {
        const found = untold(one, way, { ...about, but })
        found.names.forEach((told, name) => names.set(name, told))
        return found.call
      }
      return { call: known(node), around: around.map(known), known }
    }
    const look = () => {
      const byPlace = told.filter((t) => !t.named)
      // Any widget stands somehow among others, also one that draws itself in its own way.
      const inFlex = Boolean(around.length || (at.list && /^(Row|Column|Flex)$/.test(parent?.tag)))
      const kind = thing.unit.path.startsWith(`${root}/`) ? '' : kindOf(thing, tag, libraries)
      const worn = isDressed(kind) ? null : wornBy(thing, how, project)
      if (worn) for (const [from, code] of worn.sources) rests.readFrom.set(from, code)
      const fields = FIELD.test(kind) ? project.fields?.() : undefined
      if (fields) rests.fields = fields
      if (worn && !worn.parts.length && !inFlex) return null
      const place = placeAs(way)
      return {
        ...seen(), tag: kind, parts: worn?.parts, told: new Set(told.map((t) => t.name)), needs: new Set([...told.filter((t) => t.required).map((t) => t.name), ...byPlace.flatMap((t, i) => (t.required ? i : [])), ...(worn?.needs ?? [])]), cover,
        inFlex, isAcross: parent?.tag === 'Row' || [parent?.props.direction, parent?.props.scrollDirection].includes('horizontal'), isFixed: Boolean(fixedBy(way)), hasScheme: () => Boolean(thingOf('Theme', null)) && knowsTheme({ ...place, way }),
        at: place, sizes: rests.sizes, colors: rests.colors, fields,
        // What keeps its blocks apart may have its code in other files.
        reads: (units) => units.forEach((other) => other === unit || rests.readFrom.set(other, other.code)),
      }
    }
    const className = () => {
      const { look } = element
      if (!look) return null
      const { classes, can, busy } = lookOf(look)
      // Which of it a copy may say itself, and has to where that is `busy`.
      const asks = {}
      for (const [name, told] of [...names]) {
        const other = lookOf({ ...look, ...seen(name) }).busy
        const [some, rest] = hasUsual(told) ? [other, busy] : [busy, other]
        for (const property of some) if (!rest.includes(property)) (asks[property] ??= []).push(name)
      }
      return { target: id, classes, parts: [{ classes }], can, busy, ...(Object.keys(asks).length && { asks }) }
    }
    later(element, { look: () => knowing(project, look), className: () => knowing(project, className) })
  }
  /** What is known of the place of each call that makes no widget itself. */
  const calls = new Map()
  const visitWidget = (node, found, ctx) => {
    const { thing, way: how, tag, at } = found
    const args = node.args.list
    // One that only says where another stands is a part of that one.
    const inner = AROUND.has(tag.split('.')[0]) ? args.find((a) => a.name === 'child') : null
    const held = inner && heldIn(inner.value)
    if (held) {
      const next = { ...ctx, way: { node, up: ctx.way }, around: [...ctx.around, node] }
      for (let at = node.args; at !== held; ) {
        const [on] = [...children(at)].filter((one) => one.start <= held.start && one.end >= held.end)
        for (const other of children(at)) if (other !== on) visit(other, { ...next, ...ALONE, way: { node: at, up: next.way } })
        next.way = { node: at, up: next.way }
        at = on
      }
      return visitWidget(held, widgetOf(held), next)
    }
    const { line, column } = placeAt(at.start)
    const place = `${file}:${line}:${column}`
    const own = node.types?.mark ?? node.args.mark
    const mark = own ? { id: own.id, start: own.s, end: own.e } : null
    const id = mark?.id ?? (draft ? `new ${place}` : place)
    node.loc ??= { start: { line, column: column - 1 } }
    const told = libraries.toldBy(thing, how)
    const byPlace = told.filter((t) => !t.named)
    const isPiece = isSpan(thing)
    const outer = outerSpan({ thing, told, node }, spanOf)
    const props = {}
    const dynamic = []
    const asked = []
    const chain = []
    for (let up = ctx.way; up; up = up.up) chain.unshift(up.node)
    const way = [...chain, node]
    let words = null
    let nth = 0
    for (const arg of args) {
      const about = arg.name ? told.find((t) => t.name === arg.name) : byPlace[nth++]
      const name = arg.name ?? about?.name
      if (!name || name === 'key' || arg === outer?.arg || CONTENT.test(name)) continue
      // What happens when something is pressed is said later and somewhere else.
      if (!ACTS.test(name)) asked.push(...askedBy(arg.value, way))
      // The words of a text are its content, and not something that it is told.
      if (isPiece ? name === 'text' : !arg.name && nth === 1 && name === 'data' && about.kind?.name === 'String') {
        words = arg.value
        continue
      }
      const value = propOf(arg.value, about, thing)
      if (value === undefined) dynamic.push(name)
      else props[name] = value
    }
    // What the outermost piece of a text says, the text says.
    const said = outer?.call.args.list ?? []
    for (const arg of said) if (!ACTS.test(arg.name) && !CONTENT.test(arg.name)) asked.push(...askedBy(arg.value, way))
    words ??= argOf(outer?.call, 'text')?.value ?? null
    const pieces = words ? piecesOf(code, words) : []
    const element = {
      id, tag, file, line,
      owner: ctx.owner,
      props, dynamic, phrases: [...new Set(asked.map((one) => one.value))], asked, hasClassName: true,
      units: 0,
      texts: (pieces ?? []).flatMap(({ words: text }, i) => (text?.trim() ? [{ index: i, value: text.trim() }] : [])),
      hasElements: false, dynamicText: Boolean(words) && (!pieces || pieces.some((p) => p.slot)),
      marked: true, node, mark,
      thing, how, told, words, pieces, nameAt: found.nameAt, at: at.start,
      takes: isBar(thing) || (!isPiece && told.some((t) => CONTENT.test(t.name)) && !WHOLE.test(tag.split('.')[0])),
      ...placeOf(node, way, ctx), top: topOf(way),
    }
    dress(element, element, ctx.parent)
    mod.elements.set(id, element)
    // Between a page and what opens it there may be things that nobody sees, `home: BlocProvider(child: HomePage())`, and without any of them the page is not there either.
    const page = ctx.page && { base: ctx.page.base ?? element }
    const isEnd = isGround(element)
    if (page && (page.base === element || isEnd)) for (let at = element; ; at = at.holds) {
      Object.assign(at, { page: true, moves: false })
      if (at === page.base) break
    }
    const isSite = ctx.isSite && (!ctx.list || /App$/.test(tag))
    if (showsPages(thing, told) || (isSite && isEnd)) for (let at = element; at; at = at.holds) at.pages = true
    const inside = { ...ctx, way: { node: node.args, up: { node, up: ctx.way } } }
    const visitArg = (arg, name, up) => {
      const isContent = CONTENT.test(name)
      const before = mod.elements.size
      visit(arg.value, {
        ...inside, ...ALONE, way: { node: arg, up }, parent: isContent ? element : null, holds: element,
        slot: { attr: arg, holder: element }, unit: 0, unitNode: arg.value, loop: ctx.loop || REPEATS.test(name),
        page: OF_PAGES.test(name) && showsPages(thing, told) ? { base: null } : isEnd || name !== 'child' ? null : page, isSite: isSite && !isEnd,
      })
      // Something is in there, be it that only the code knows what: `SizedBox(height: 40, child: body)`.
      if (mod.elements.size > before || (isContent && !/^(Null|List)$/.test(arg.value.type))) element.hasElements = true
      if (isContent) element.units += listIn(arg.value)?.list.length ?? 1
    }
    for (const arg of args) {
      if (arg !== outer?.arg) {
        visitArg(arg, arg.name ?? byPlace[args.filter((a) => !a.name).indexOf(arg)]?.name, inside.way)
        continue
      }
      let up = { node: arg, up: inside.way }
      for (let at = arg.value; at !== outer.call; at = at.value) up = { node: at, up }
      up = { node: outer.call, up }
      objectOf(up)
      for (const one of said) visitArg(one, one.name, { node: outer.call.args, up })
    }
  }

  /** What of a page a person sees first: a widget of the project, or what a whole page stands on. */
  const isGround = ({ thing, tag }) => thing.unit.path.startsWith(`${root}/`) || GROUND.test(tag)

  const objects = new Map()
  /**
   * What a widget of Flutter is told in one, `InputDecoration(prefixIcon: Icon(…))`: it is no widget, and has places for some by name all the same.
   * @param {{ node: object, up: object }} way down to the call that makes it
   */
  const objectOf = (way) => {
    const { node } = way
    if (node.type !== 'Call') return null
    if (!objects.has(node)) {
      const { name, prefix, way: how = '' } = madeIn(node) ?? {}
      const thing = name ? thingOf(name, prefix) : null
      const isOne = thing?.sort === 'class' && OF_FLUTTER.test(thing.unit.path) && thing.ways.has(how) && !libraries.sortOf(thing)
      const chain = []
      if (isOne) for (let up = way; up; up = up.up) chain.unshift(up.node)
      objects.set(node, isOne ? { tag: name, node, thing, how, told: libraries.toldBy(thing, how), way: chain } : null)
    }
    return objects.get(node)
  }

  const visitRow = (list, ctx) => list.list.forEach((unit, i) => visit(unit, { ...ctx, list, slot: null, unit: i, unitNode: unit, around: [], page: null }))

  const visit = (node, ctx) => {
    const next = { ...ctx, way: { node, up: ctx.way } }
    if (node.type === 'Call') {
      const found = widgetOf(node) ?? spanOf(node)
      if (found) return visitWidget(node, found, ctx)
      calls.set(node, ctx)
      const fill = ctx.parent?.look ? fillIn({ call: ctx.parent.look.call, tag: ctx.parent.look.tag }) : null
      const made = fill?.call === node ? widgetOf(fill.fill) : null
      if (made) {
        const { line, column } = placeAt(made.at.start)
        mod.fills.push({ id: `${file}:${line}:${column}`, row: ctx.parent.id, tag: made.tag, node: fill.fill, at: made.at.start, way: ctx.parent.way })
        return visit(node.callee, next)
      }
      meet(node, { tree, unit, libraries })
      const { name } = madeIn(node) ?? {}
      if (LOOPS.test(node.callee.name) || /Builder(Delegate)?$/.test(name)) next.loop = true
      if (/^run(App|Widget)$/.test(node.callee.name)) next.isSite = true
      if (ROUTE.test(name)) return node.args.list.forEach((arg) => visit(arg, { ...next, way: { node: node.args, up: next.way }, page: OPENED.test(arg.name) ? { base: null } : null }))
    }
    // What a page is made with, `MaterialPage(child: …)`, holds the page itself.
    if (node.type === 'Arg' && !ctx.page) {
      const holder = objectOf(ctx.way.up)
      const about = holder && (node.name ? holder.told.find((t) => t.name === node.name) : holder.told.filter((t) => !t.named)[holder.node.args.list.filter((a) => !a.name).indexOf(node)])
      if (about?.kind?.name === 'Widget') return visit(node.value, { ...next, ...ALONE, slot: { attr: node, holder }, unit: 0, unitNode: node.value })
    }
    // One that is only asked how large it is, `AppBar().preferredSize`, is never seen.
    if (node.type === 'Member' && node.name === 'preferredSize' && node.value.type === 'Call' && widgetOf(node.value)) return
    if (node.type === 'List') return visitRow(node, next)
    if (node.type === 'For' || node.type === 'ForElement') next.loop = true
    if (node.type === 'Class') return enter(node, next)
    for (const child of children(node)) visit(child, next)
  }

  const owners = new Map()
  for (const node of tree.list) {
    if (node.type !== 'Class' || !node.name) continue
    const thing = unit.things.get(node.name)
    const sort = thing && libraries.sortOf(thing)
    if (sort === 'widget') {
      const { line } = placeAt(node.at.start)
      mod.components.set(node.name, { name: node.name, fn: node, thing, states: [], root: null, line, start: node.start, end: node.end })
      owners.set(node, node.name)
    }
    if (sort === 'state' && node.parent?.args?.list[0]?.name) owners.set(node, node.parent.args.list[0].name)
  }
  const enter = (node, ctx) => {
    const name = owners.get(node)
    const owner = mod.components.has(name) ? name : null
    if (owner && mod.components.get(owner).fn !== node) mod.components.get(owner).states.push(node)
    for (const child of children(node)) visit(child, { ...ctx, ...ALONE, owner, loop: false })
  }
  visit(tree, { owner: null, ...ALONE, loop: false, way: null })
  settle(mod, calls, { at: { scope: unit, libraries }, placeOf, dress, isGround })
  mod.objects = [...objects.values()].filter(Boolean)
  for (const component of mod.components.values()) Object.assign(component, about(component, mod))
  return mod
}

/** The same file, with the looks of all of its widgets found out. Where one of them cannot be read, that is known here and not when a page asks for it. */
export function dressed(mod) {
  for (const element of mod.elements.values()) void element.className
  return mod
}

const counted = new WeakMap()
/** Every key of a phrase that a file asks for, and how many times. */
export function keysIn(mod) {
  if (!counted.has(mod)) {
    const keys = new Map()
    for (const { value } of askedIn(mod.code, mod.ast, mod.asking)) keys.set(value, (keys.get(value) ?? 0) + 1)
    counted.set(mod, keys)
  }
  return counted.get(mod)
}

/** What `build` of a class gives back. */
function shownBy(node) {
  const build = node.list.find((m) => m.type === 'Method' && m.name === 'build')
  if (!build?.body) return []
  if (build.body.type === 'Gives') return [build.body.value]
  const found = []
  const visit = (line) => {
    if (line.type === 'Return') found.push(line.value)
    else if (!/Function/.test(line.type)) for (const child of children(line)) visit(child)
  }
  if (build.body.type === 'Block') build.body.list.forEach(visit)
  return found.filter(Boolean)
}
const firstOf = (e) => (ways(e).length ? ways(e).map(firstOf).find(Boolean) : e.type === 'Call' ? e : null)

/** What only the code can be told, and nothing that a person chooses. */
const INNER = /^(key|controller|focusNode|restorationId|semantic\w*|debug\w*|tag|heroTag)$/i
const KINDS = { bool: 'flag', String: 'text', int: 'number', double: 'number', num: 'number' }
/** A value that is there when nobody gives one, if it is written right there. */
function fallbackOf(text) {
  if (!text) return null
  const e = bare(valueOf(text).node)
  if (e?.type === 'Bool') return e.value
  if (e?.type === 'Number') return Number(e.value)
  if (e?.type === 'String') return piecesOf(valueOf(text).code, e)?.map((p) => p.words ?? '').join('') ?? null
  return e ? chosenIn(e) : null
}

/** What a whole page stands on. */
const GROUND = /^(Scaffold|Cupertino(Page|Tab)Scaffold)$/
/** Whether a widget is told by its constructor what to show in it. */
function isFilled(thing) {
  const { libraries } = known
  const shows = (kind) => Boolean(kind) && (libraries.sortOf(libraries.find(thing.unit, kind.name, kind.prefix)) === 'widget' || kind.args.some(shows))
  return [...thing.ways.keys()].some((way) => libraries.toldBy(thing, way).some((t) => shows(t.kind)))
}

/** What a person can tell a widget by one of its names: a choice, a switch, words or a number. Null for all that only the code can say. */
export function settingBy(thing, t) {
  const choice = known.libraries.choicesOf(thing, t.kind)
  const kind = choice ? 'choice' : !t.kind?.makes && !t.kind?.args.length ? KINDS[t.kind?.name] : null
  return kind && !INNER.test(t.name) ? { name: t.name, kind, ...(choice && { values: choice.values }), optional: !t.required, fallback: fallbackOf(t.value), ...(t.note && { note: t.note }) } : null
}

/** What a button or a switch of Flutter is told to do. Without that it looks as if nobody could press it. */
const DOES = /^(onPressed|onChanged|onSelected)$/
/** By which name a widget is told to do nothing: what a button in it does it has been told itself. @param {object[]} own the widgets in it */
function offIn(own, told) {
  const mayBe = new Map(told.filter(({ kind }) => kind?.maybe).map((t) => [t.name, t]))
  const handed = (node) => {
    const e = bare(node)
    if (e?.type === 'Choice') return handed(e.yes) ?? handed(e.no)
    return e?.type === 'Name' ? e.name : e?.type === 'Member' && e.value.type === 'Name' && e.value.name === 'widget' ? e.name : null
  }
  for (const { node, thing } of own) {
    if (!known.libraries.host.isFixed(thing.unit.path)) continue
    for (const { name, value } of node.args?.list ?? []) if (DOES.test(name) && mayBe.has(handed(value))) return handed(value)
  }
  return null
}

/** What can be done with a widget of the project: its choices, what it is told, and what it holds. */
export function about(component, mod) {
  const { libraries } = known
  const { thing } = component
  const told = libraries.toldBy(thing, '').filter((t) => t.name !== 'key')
  const choices = told.flatMap((t) => {
    const found = libraries.choicesOf(thing, t.kind)
    return found ? [{ ...t, values: found.values, type: found.name }] : []
  })
  // What is a look of the widget stands with that of all others, and not among its settings.
  const places = told.filter((t) => !t.named)
  const looks = new Set(wornBy(thing, '', known).parts.flatMap(({ ends }) => ends?.[0]?.way ?? []).map((way) => places[way]?.name ?? way))
  const props = told.flatMap((t) => {
    const setting = settingBy(thing, t)
    return setting ? [{ ...setting, ...(looks.has(t.name) && { isLook: true }) }] : []
  })
  const holds = told.find((t) => /^(child|children)$/.test(t.name))
  const roots = [component.fn, ...component.states].flatMap(shownBy)
  const root = roots.map(firstOf).findLast(Boolean)
  const own = [...mod.elements.values()].filter((el) => el.owner === component.name)
  /** What many pages stand in is told what to show there, `AppPage(title: …, body: …)`, and has the ground for them. */
  const stands = ({ tag, thing: on, node }) => GROUND.test(tag.split('.')[0]) || (node === root && on.unit.path.startsWith(`${known.root}/`) && isFilled(on) && /\bScaffold\s*\(/.test(on.unit.code))
  return {
    root: own.find((el) => el.node === root)?.id ?? null,
    page: own.some(stands) && !isFilled(thing),
    options: choices.length ? {
      id: null, base: null, typed: true, groups: Object.fromEntries(choices.map(({ name, values }) => [name, Object.fromEntries(values.map((v) => [v, null]))])),
      defaults: Object.fromEntries(choices.map(({ name, value, values }) => [name, fallbackOf(value) ?? values[0]])), required: choices.filter((c) => c.required).map((c) => c.name),
    } : null,
    props, cva: null, asChild: false, takesClass: false,
    plain: !told.length && thing.ways.has(''), children: Boolean(holds), takesChildren: Boolean(holds),
    off: offIn(own, told), ways: thing.isAbstract ? [] : [...thing.ways.keys()].filter((way) => !/^_|^from[A-Z]/.test(way)),
    needs: told.filter((t) => t.required && !props.some((p) => p.name === t.name) && t !== holds).map((t) => t.name),
  }
}
