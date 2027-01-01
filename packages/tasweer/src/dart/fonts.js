// The fonts of an app: where its code names a family of letters, in a string, `fontFamily: 'Poppins'`, or as a library of fonts calls it, `GoogleFonts.poppins()`,
// and where it names none, so that the words there have the letters of the phone.
import { children } from '../nodes.js'
import { OF_FLUTTER } from './libraries.js'
import { piecesOf } from './module.js'
import { wayTo } from './paths.js'
import { isTheme, takes } from './styles.js'
import { argOf, bare, madeIn, placesOf } from './values.js'

/** What is called a font: `fontFamily`, `kDisplayFont`, `AppFonts`. */
const FONT = /font|typeface|family$/i
/** What is said of letters beside that. */
const BESIDE = /size|weight|style|height|fallback|package|asset|path|url|file|scale|feature|variation|color|key$/i
const isFont = (name) => FONT.test(name ?? '') && !BESIDE.test(name)
/** So a value goes on to what it is the value of. */
const THROUGH = new Set(['Block', 'Brackets', 'Case', 'CaseLines', 'Const', 'Entry', 'Field', 'Gives', 'If', 'Making', 'Return', 'Sure', 'Switch', 'SwitchLine', 'Table'])
/** Letters that a phone or a computer has of its own. */
const OF_PHONE = /^(\.|CupertinoSystem)/
const KEEPS = new Set(['Made', 'Param', 'Getter', 'Method', 'NamedFunction'])
/** A file that has to do with fonts has one of these words in it. */
const ABOUT = /font|typeface|family|TextStyle|TextSpan|[^a-zA-Z]Theme\(/i
/** Ways of a library of fonts that are told the family in a string. */
const ASKS = /^(getFont|getTextTheme)$/
/** What FlutterFlow calls the choice between a library of fonts and the files of the app, in its functions that get the name of one. */
const BY_LIBRARY = 'useGoogleFonts'
export const OF_THEME = /TextTheme$/
/** So many names may lead from one to another. */
const DEEP = 12

/** A string with nothing but words in it, or null. */
function wordsOf(node, code) {
  if (node?.type !== 'String') return null
  const pieces = piecesOf(code, node)
  return pieces.every(({ slot }) => !slot) ? pieces.map(({ words }) => words).join('') : null
}

const libraries = new WeakMap()
/**
 * The families that a library of fonts has, by what it calls them: `plusJakartaSans` is `Plus Jakarta Sans`. Null for a class that is none.
 * @param {import('./libraries.js').Thing | null} thing
 * @returns {Map<string, string> | null}
 */
export function familiesOf(thing) {
  if (!thing?.styles?.size) return null
  const { unit } = thing
  if (!libraries.has(unit)) libraries.set(unit, new Map([...unit.code.matchAll(/^\s*'([^'\n]+)':\s*\w+\.(\w+),\s*$/gm)].flatMap(([, family, name]) => (OF_THEME.test(name) ? [] : [[name, family]]))))
  const families = libraries.get(unit)
  return families.size ? families : null
}
/** What a library calls one of its families, or null when it does not have that. */
export const methodOf = (thing, family) => [...(familiesOf(thing) ?? [])].find(([, name]) => name === family)?.[0] ?? null
/** The library that a call or a part of it is from: `GoogleFonts`, or `fonts.GoogleFonts`. */
export function libraryAt(node, mod, libraries) {
  const e = bare(node)
  const [prefix, name] = e?.type === 'Member' ? [bare(e.value).name ?? null, e.name] : [null, e?.type === 'Name' ? e.name : null]
  return name && /^[A-Z]/.test(name) ? libraries.find(mod.unit, name, prefix) : null
}

/**
 * Whether a string names a font, by what it is the value of.
 * @returns {'told' | 'named' | 'asked' | null} `told` to something that wants a font, kept under a name that says so, or `asked` of a library
 */
function saysFont(node, way, mod, libraries) {
  let inner = node
  for (let i = way.length - 1; i >= 0; i--) {
    const at = way[i]
    const home = () => way.slice(0, i).findLast(({ type }) => type === 'Class')?.name ?? ''
    if (at.type === 'Arg') {
      const call = way[i - 2]
      if (call?.type === 'Constant') return isFont(home()) ? 'named' : null
      const made = call?.type === 'Call' ? madeIn(call) : null
      // Icons are letters too, and those of a package have its name beside them.
      if (made?.name === 'IconData' || (call?.args?.list && argOf(call, 'package'))) return null
      if (at.name || !made) return isFont(at.name) ? 'told' : null
      const nth = placesOf(call).indexOf(at)
      if (ASKS.test(made.way) && !nth && libraries.styleBy(libraries.find(mod.unit, made.name, made.prefix), 'getFont')) return 'asked'
      const thing = made.name ? libraries.find(mod.unit, made.name, made.prefix) : null
      const told = thing?.ways?.has(made.way) ? libraries.toldBy(thing, made.way).filter((one) => !one.named)[nth] : null
      return isFont(told?.name) ? 'told' : null
    }
    if (KEEPS.has(at.type)) return isFont(at.name) || /(font|typeface)s?$/i.test(home()) ? 'named' : null
    if (at.type === 'Assign') return at.right === inner && isFont(at.left.name) ? 'named' : null
    const isPast =
      at.type === 'Choice' ? at.test === inner
      : at.type === 'Binary' ? at.sign !== '??'
      : at.type === 'Entry' ? at.key === inner
      : at.type === 'Switch' || at.type === 'SwitchLine' ? at.value === inner
      : at.type === 'Case' ? at.body !== inner
      : !THROUGH.has(at.type)
    if (isPast) return null
    inner = at
  }
  return null
}

/** What writes words that know nothing of the theme. */
const BARE = /^(RichText|TextPainter)$/
/**
 * Styles of text that Flutter takes instead of the usual one, and does not lay over it, by what a part of a page or of a theme is told them as. They have the font of the theme only when they say it.
 * It is the same with Flutter 3.38 and 3.50, and with Material 2.
 */
const ALONE = {
  titleTextStyle: /./, subtitleTextStyle: /./, toolbarTextStyle: /./, contentTextStyle: /./, leadingAndTrailingTextStyle: /./, selectedLabelTextStyle: /./, unselectedLabelTextStyle: /./, extendedTextStyle: /./,
  textStyle: /^(Material|ButtonStyle)$|^(Tooltip|Badge|ToggleButtons|PopupMenu)|Button$/,
  labelTextStyle: /^(NavigationDrawer|PopupMenu)/,
  labelStyle: /^ChipTheme/,
  style: /^(Animated)?DefaultTextStyle$|^DropdownButton/,
  text: BARE,
}

const found = new WeakMap()
/**
 * All that a file has to do with fonts.
 * @typedef {{ family: string, node: object, kind: 'told' | 'named' | 'asked' | 'made', library?: import('./libraries.js').Thing }} Named `made` is the name that a library has for it, `GoogleFonts.poppins`
 * @typedef {{ node: object, way: object[], arg: object }} Told something that a call is told, with all that stands around the call
 * @returns {{ version: number, named: Named[], told: Told[], alone: Told[], themes: Told[], asking: import('./libraries.js').Thing[], usual: [string, boolean][] }} `told` a font, `alone` a style that stands for itself, and `themes` are those of a part of a page. `asking` are the libraries that it asks for a font by a name that stands elsewhere, and `usual` is what functions do that can ask one, when nobody says it
 */
function lookInto(mod, libraries) {
  const last = found.get(mod)
  if (last?.version === libraries.version) return last
  const all = { version: libraries.version, named: [], told: [], alone: [], themes: [], asking: [], usual: [] }
  const way = []
  const call = (node) => {
    const made = madeIn(node)
    const [first] = node.args.list
    if (first && !first.name && ASKS.test(made?.way) && bare(first.value)?.type !== 'String') {
      const library = libraries.find(mod.unit, made.name, made.prefix)
      if (libraries.styleBy(library, 'getFont')) all.asking.push(library)
    }
    for (const arg of node.args.list) {
      const { name } = arg
      if (name === 'fontFamily' && !argOf(node, 'package')) all.told.push({ node, way: [...way], arg })
      else if (name === 'data' && made?.name === 'Theme') all.themes.push({ node, way: [...way], arg })
      else if (made?.name && name && Object.hasOwn(ALONE, name)) {
        const thing = libraries.find(mod.unit, made.name, made.prefix)
        if (thing && ALONE[name].test(thing.name) && OF_FLUTTER.test(thing.unit.path)) all.alone.push({ node, way: [...way], arg })
      }
    }
  }
  const visit = (node) => {
    if (node.type === 'Import' || node.type === 'Type') return
    if (node.type === 'Call') call(node)
    else if (node.type === 'String') {
      const family = wordsOf(node, mod.code)
      const kind = family && saysFont(node, way, mod, libraries)
      const made = kind === 'asked' ? madeIn(way.findLast(({ type }) => type === 'Call')) : null
      if (kind) all.named.push({ family, node, kind, ...(made && { library: libraries.find(mod.unit, made.name, made.prefix) }) })
    } else if (node.type === 'Member') {
      const library = libraryAt(node.value, mod, libraries)
      const family = familiesOf(library)?.get(node.name.replace(OF_THEME, ''))
      if (family) all.named.push({ family, node, kind: 'made', library })
    } else if (node.type === 'Param' && node.name === BY_LIBRARY && node.value?.type === 'Bool') all.usual.push([way.findLast(({ type }) => KEEPS.has(type))?.name, node.value.value])
    way.push(node)
    for (const child of children(node)) visit(child)
    way.pop()
  }
  if (ABOUT.test(mod.code)) visit(mod.ast)
  found.set(mod, all)
  return all
}
/**
 * Whether the name of a font goes from a call right to Flutter, which looks for it among the files of the app. A function of the app itself may ask a library for it instead.
 * @param {Map<string, boolean>} usual whether such functions ask a library when nobody tells them
 */
function isStraight({ node }, mod, libraries, usual) {
  const said = argOf(node, BY_LIBRARY)?.value
  if (said) return said.type === 'Bool' && !said.value
  const made = madeIn(node)
  if (!made?.name) return /^(copyWith|apply)$/.test(node.callee.name) || usual.get(node.callee.name) === false
  const thing = libraries.find(mod.unit, made.name, made.prefix)
  return !thing || OF_FLUTTER.test(thing.unit.path)
}
/** Where a file names a font. */
export const fontsIn = (mod, libraries) => lookInto(mod, libraries).named

/** The strings that a piece of code comes to, whatever names and choices are on the way. @param {import('./eye.js').Spot} spot @returns {Generator<import('./eye.js').Spot>} */
function* wordsBehind(eye, spot, deep = 0) {
  const e = bare(spot.node)
  if (!e || deep > DEEP) return
  const at = { ...spot, node: e }
  if (e.type === 'String') return void (yield at)
  if (e.type === 'Table' || e.type === 'List') for (const one of e.list) yield* wordsBehind(eye, eye.part(at, one.type === 'Entry' ? one.value : one), deep + 1)
  else for (const one of e.type === 'Index' ? eye.behind(eye.part(at, e.value)) : (eye.leads(at, null) ?? [])) if (one.node !== e) yield* wordsBehind(eye, one, deep + 1)
}

const NOTHING = new Map()
/** What a call is told, as a place that the code goes on from. */
const valueOf = (eye, mod, { node, way, arg }) => eye.part({ mod, node, way, told: NOTHING, own: NOTHING }, arg.value)

/** Calls that make a style there, and say nothing of its font: also in what goes by the state of a button, and behind a name. @returns {Generator<import('./eye.js').Spot>} */
function* stylesAt(eye, spot, deep = 0) {
  const e = bare(spot.node)
  if (!e || deep > DEEP) return
  const at = { ...spot, node: e }
  if (e.type === 'Call' && madeIn(e)?.name === 'TextStyle' && !madeIn(e).way) {
    if (!argOf(e, 'fontFamily')) yield at
    return
  }
  // One that is made of another has its letters.
  if (e.type === 'Call' && e.callee.type === 'Member' && /^(copyWith|merge|apply)$/.test(e.callee.name)) {
    if (!argOf(e, 'fontFamily')) yield* stylesAt(eye, eye.part(at, e.callee.value), deep + 1)
    return
  }
  const next = eye.leads(at, null)
  if (next) for (const one of next) yield* stylesAt(eye, one, deep + 1)
  // `WidgetStateProperty.resolveWith((states) => …)`, `WidgetStatePropertyAll(…)`
  else if (e.type === 'Call' && /^(Widget|Material)StateProperty/.test(madeIn(e)?.name ?? '')) for (const { value } of placesOf(e)) yield* stylesAt(eye, eye.part(at, value), deep + 1)
  else if (e.type === 'Function') for (const one of eye.given(at, null)) yield* stylesAt(eye, one, deep + 1)
}

/**
 * Where the code names no font, though it could, as the way to where that would stand. The words there have the letters of the phone.
 * @param {import('./eye.js').Eye} eye
 * @param {ReturnType<import('./eye.js').Eye['ground']>} ground
 * @returns {{ file: string, way: string[], isTheme: boolean }[]}
 */
function unsaidIn(eye, { tables, bareApps }) {
  const { libraries } = eye
  const places = new Map()
  const add = ({ mod, node }, isTheme, ...more) => {
    const way = [...wayTo(mod.ast, node), ...more, 'fontFamily']
    places.set(`${mod.file} ${way.join('\n')}`, { file: mod.file, way, isTheme })
  }
  /** Whether what makes a theme says something of its font, and where it would. */
  const ofTheme = (all, mode) => {
    const themes = all.filter(({ kind }) => kind === 'theme')
    const isSaid = themes.some(({ lines }) => lines.some(([name, one]) => (name === 'fontFamily' && bare(one.node).type !== 'Null') || (name === 'textTheme' && eye.words(one, mode).some(({ how, spot }) => how === 'font' || (spot.node.type === 'Call' && argOf(spot.node, 'fontFamily'))))))
    const spots = themes.map(({ spot }) => spot)
    const home = isSaid ? null : (spots.findLast(({ node }) => isTheme(node)) ?? spots.findLast(({ node, mod }) => takes(node, mod, 'fontFamily', libraries)))
    if (home) add(home, true)
  }
  for (const mode of ['light', 'dark']) {
    if (tables[mode].some(({ kind }) => kind === 'theme')) ofTheme(tables[mode], mode)
    else if (bareApps[mode]?.kind === 'theme') add(bareApps[mode].spot, true, 'theme')
  }
  for (const mod of eye.mods) {
    const { alone, themes } = lookInto(mod, libraries)
    // A part of a page may have a theme of its own.
    for (const one of themes) ofTheme(eye.tables(valueOf(eye, mod, one), 'light', 'theme'), 'light')
    for (const one of alone) {
      const value = valueOf(eye, mod, one)
      const span = one.arg.name === 'text' ? { ...value, node: bare(value.node) } : null
      const style = span?.node.type === 'Call' ? argOf(span.node, 'style') : null
      if (!span || style) for (const at of stylesAt(eye, span ? eye.part(span, style.value) : value)) add(at, false)
      else if (madeIn(span.node)?.name === 'TextSpan') add(span, false, 'style')
    }
  }
  return [...places.values()]
}

/**
 * @typedef {object} Font
 * @property {string | null} name null for that of the phone
 * @property {boolean} isMain whether a theme of the app has it
 * @property {import('./libraries.js').Thing} [library] the library of fonts that it is from
 * @property {import('./libraries.js').Thing} [asked] a library that the code asks for fonts by their names, and that has this one
 * @property {{ file: string, way: string[], kind?: string, isStraight?: boolean, isTheme?: boolean }[]} places where the code names it, or could: then `isTheme` tells a theme from a style.
 *   From one that is `isStraight` Flutter gets the name as it is
 */
/**
 * The fonts that the words of an app have, those of its theme first.
 * @param {import('./eye.js').Eye} eye
 * @param {ReturnType<import('./eye.js').Eye['ground']>} ground
 * @param {{ has(family: string): boolean }} names whether something by a name is a font, for a string that only what keeps it says so of
 * @returns {Font[]}
 */
export function fontsOf(eye, ground, names) {
  const { libraries } = eye
  const all = new Map()
  const from = new Map()
  const add = (family, { mod, node }, kind, { library = null, isStraight = false } = {}) => {
    if (library) from.set(family, library)
    const way = wayTo(mod.ast, node)
    const key = `${mod.file} ${way.join('\n')}`
    if (!all.has(family)) all.set(family, new Map())
    const places = all.get(family)
    places.set(key, { file: mod.file, way, kind, isStraight: isStraight || Boolean(places.get(key)?.isStraight) })
  }
  const icons = new Set()
  const named = []
  const known = eye.mods.map((mod) => lookInto(mod, libraries))
  const asking = [...new Set(known.flatMap((one) => one.asking))]
  const usual = new Map(known.flatMap((one) => one.usual))
  for (const mod of eye.mods) {
    for (const { family, node, kind, library } of fontsIn(mod, libraries)) kind === 'named' ? named.push({ family, mod, node }) : add(family, { mod, node }, kind, { library })
    for (const told of lookInto(mod, libraries).told) {
      const isIcon = madeIn(told.node)?.name === 'IconData'
      for (const one of wordsBehind(eye, valueOf(eye, mod, told))) {
        const family = wordsOf(one.node, one.mod.code)
        if (isIcon) icons.add(family)
        else if (family) add(family, one, 'led', { isStraight: isStraight(told, mod, libraries, usual) })
      }
    }
  }
  for (const { family, mod, node } of named) if (all.has(family) || names.has(family)) add(family, { mod, node }, 'named')
  /** What makes the words of a theme, and what those are made of. */
  const main = new Set()
  for (const mode of ['light', 'dark']) {
    for (const { kind, lines } of ground.tables[mode]) {
      for (const [name, one] of kind === 'theme' ? lines : []) {
        if (name === 'fontFamily') for (const { mod, node } of wordsBehind(eye, one)) main.add(wordsOf(node, mod.code))
        if (name !== 'fontFamily' && name !== 'textTheme') continue
        const { start, end } = one.node
        for (const { family, node } of fontsIn(one.mod, libraries)) if (node.start >= start && node.end <= end) main.add(family)
      }
    }
  }
  const unsaid = unsaidIn(eye, ground)
  const fonts = [...all].filter(([name]) => !icons.has(name) && !OF_PHONE.test(name)).map(([name, places]) => ({ name, isMain: main.has(name), library: from.get(name), asked: asking.find((library) => methodOf(library, name)), places: [...places.values()] }))
  if (unsaid.length) fonts.push({ name: null, isMain: unsaid.some((one) => one.isTheme), places: unsaid })
  return fonts.sort((a, b) => b.isMain - a.isMain || (a.name === null) - (b.name === null) || b.places.length - a.places.length)
}
