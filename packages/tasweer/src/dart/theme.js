// What a whole app looks like: the colours, the styles of text and the corners of its theme, light and dark, and those that its code has names for, each with the place where it is written.
// A theme may be made in many ways: at the app itself, in a class, by a function that is told whether it is dark. The code is followed from the app to there.
import { cssOf, Eye, modeIn } from './eye.js'
import { fontsOf } from './fonts.js'
import { aroundOf, nodeAt, SEED, wayTo } from './paths.js'
import { shapesIn } from './shapes.js'
import { isChange, stylesIn } from './styles.js'
import { argOf, bare, BESIDE_SCHEME, madeIn } from './values.js'

/** What a theme is told beside its colours. */
const BESIDE = /^(brightness|useMaterial3|colorScheme|primarySwatch|extensions|cupertinoOverrideTheme|visualDensity|platform|fontFamily|typography|splashFactory|applyElevationOverlayColor|contrastLevel|dynamicSchemeVariant)$/
/** Whether a call makes a theme that others are made of. */
const isTheme = (node) => {
  const made = madeIn(node)
  return Boolean(made) && [null, 'ThemeData'].includes(made.name) && ['', 'light', 'dark', 'fallback'].includes(made.way)
}

/** The colour that stands at the end of a way, or null. @param {string[]} way */
export function colorAt(mod, way, libraries) {
  const node = nodeAt(mod.ast, way)
  return node && cssOf(node, { code: mod.code, scope: mod.unit, libraries, way: aroundOf(mod.ast, node).slice(0, -1) })
}

/** Of the edge of a field Flutter takes only the form here. Its colour comes of `enabledBorder` and the like, and of the scheme where there is none. */
const UNPAINTED = /(^|\.)inputDecorationTheme\.border$/

/**
 * Parts of a theme are told colours of their own: `appBarTheme: AppBarTheme(backgroundColor: Colors.white)`.
 * @returns {Generator<[name: string, paint: import('./eye.js').Paint, free: { file: string, way: string[] } | null]>} `free` is where one that Flutter could make itself is told
 */
function* partsIn(eye, spot, mode, path, deep = 0) {
  const e = bare(spot.node)
  if (deep > 5) return
  if (e?.type === 'Name') for (const one of eye.behind(spot, mode)) if (one.node.type === 'Call') yield* partsIn(eye, one, mode, path, deep + 1)
  if (e?.type !== 'Call') return
  for (const arg of e.args.list) {
    const inner = eye.part({ ...spot, node: e }, arg.value)
    const way = arg.name ? [...path, arg.name] : path
    if (UNPAINTED.test(way.join('.'))) continue
    const paint = eye.paint(inner, mode)
    // Inside of that, a line without a colour would be a black one.
    if (paint) yield [way.join('.'), paint, arg.name && /Theme(Data)?$/.test(madeIn(e)?.name ?? '') ? eye.freeAt({ ...spot, node: e }, 'part', arg.name, inner, mode) : null]
    else yield* partsIn(eye, inner, mode, way, deep + 1)
  }
  // What is changed in a part leaves the rest of it: `textTheme.apply(bodyColor: …).merge(const TextTheme(…))`.
  if (isChange(e)) yield* partsIn(eye, eye.part({ ...spot, node: e }, e.callee.value), mode, path, deep + 1)
}

/** What the page tells a colour by. */
const propOf = (name) => `--color-${name.replaceAll('.', '-')}`

/**
 * The colours, the styles of text and the corners of an app in each of its themes, the way a site has them.
 * @param {{ mods: object[], libraries: import('./libraries.js').Libraries, root: string, main?: string | null, roles: string[], given: string[], rare?: string[], isByRoles?: boolean, text: Parameters<typeof stylesIn>[2] }} app `main` is the file that it starts from, `roles` are the names that its Flutter has for the colours of a theme, `rare` those of the older ones that its pages ask for, and `given` the classes that they ask for colours of the app itself. One that is not `isByRoles` has nothing but these on its pages
 * @returns {import('../skin.js').Skin}
 */
export function skinIn({ mods, libraries, root, main = null, roles, given, rare = [], isByRoles = true, text, rounds = [], families = new Set() }) {
  const eye = new Eye({ mods, libraries, root, main })
  const placeOf = ({ mod, node }, value) => ({ file: mod.file, way: wayTo(mod.ast, node), value })
  const whole = ({ color, spot, of }, free) => ({ color, ...(of && { of }), at: [placeOf(spot, color)], ...(free && { free }) })

  const ground = eye.ground(given)
  const { tables, bareApps, hasDark } = ground
  /** @type {Map<string, { name: string, values: Record<string, object> }>} */
  const tokens = new Map()
  const add = (name, mode, value) => {
    if (!tokens.has(name)) tokens.set(name, { name, values: {} })
    tokens.get(name).values[mode] ??= value
  }
  const parts = []
  for (const mode of ['light', 'dark']) {
    const isKnown = new Set()
    for (const { kind, home, spot, lines } of tables[mode]) {
      for (const [key, one] of lines) {
        const name = kind === 'added' ? `${home}.${key}` : SEED.test(key) ? 'seed' : key
        if (isKnown.has(name) || (kind !== 'added' && BESIDE.test(key))) continue
        const paint = eye.paint(one, mode)
        if (paint) {
          isKnown.add(name)
          add(name, mode, whole(paint, kind === 'added' ? null : eye.freeAt(spot, kind, key, one, mode)))
        } else if (kind !== 'scheme') for (const [way, part, free] of partsIn(eye, one, mode, [name])) if (kind === 'added' || !part.of) parts.push([way, mode, whole(part, free)])
      }
    }
  }
  for (const [name, mode, value] of parts) add(name, mode, value)
  // The theme may be made of what the pages ask for beside it, and that is the name which the project has for the colour.
  const keyOf = ({ at: [{ file, way }] }) => `${file} ${way}`
  const homes = new Map([...tokens.values()].filter(({ name }) => given.includes(name.split('.')[0])).flatMap(({ name, values }) => Object.values(values).map((value) => [keyOf(value), name])))
  for (const { name, values } of tokens.values()) {
    for (const value of Object.values(values)) {
      const home = homes.get(keyOf(value))
      if (home && home !== name) value.of ??= home
    }
  }

  if (isByRoles) derive(eye, { tables, bareApps, roles, rare, add, tokens })

  const list = [...tokens.values()]
  const styles = stylesIn(eye, ground, text)
  const shapes = shapesIn(eye, ground, rounds)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const isOne = !hasDark && [...list, ...styles, ...shapes].every(({ values }) => !values.dark || !values.light || same(values.light, values.dark))
  const ids = isOne ? [''] : ['light', 'dark']
  const WORDS = { '': '', light: 'Светлая', dark: 'Тёмная' }
  const byTheme = ({ light, dark }) => (isOne ? { '': light ?? dark } : { ...(light && { light }), ...(dark && { dark }) })
  const colors = list.map(({ name, values }) => ({ name, prop: propOf(name), within: null, values: byTheme(values) }))

  for (const { name, kind, spot } of eye.constants.values()) {
    const paint = kind && kind !== 'Color' ? null : eye.paint(spot, 'light')
    if (!paint) continue
    const only = /^[A-Z]/.test(name) ? modeIn(name.split('.')[0]) : null
    const value = whole(paint)
    colors.push({ name, prop: propOf(name), within: null, isConst: true, values: Object.fromEntries(ids.filter((id) => !id || !only || id === only).map((id) => [id, value])) })
  }
  const order = (name) => (name === 'seed' ? -2 : roles.includes(name) ? -1 : 0)
  return {
    themes: ids.map((id) => ({ id, name: WORDS[id] })),
    colors: colors.filter(({ values }) => Object.keys(values).length).sort((a, b) => order(a.name) - order(b.name) || (order(a.name) === -1 ? roles.indexOf(a.name) - roles.indexOf(b.name) : 0)),
    styles: styles.map((one) => ({ ...one, values: byTheme(one.values) })),
    shapes: shapes.map((one) => ({ ...one, values: byTheme(one.values), ...(one.parts && { parts: one.parts.map((part) => ({ ...part, values: byTheme(part.values) })) }) })),
    fonts: fontsOf(eye, ground, families),
    raw: [],
    corners: [],
  }
}

/** Colours that Flutter makes itself of the first one, and the page tells what they are. Each can be told on its own in the scheme that they are from. */
function derive(eye, { tables, bareApps, roles, rare, add, tokens }) {
  const made = (name, mode, { mod, node }, way) => add(name, mode, { color: `var(--color-${name === 'seed' ? 'primary' : name})`, isMade: true, at: [{ file: mod.file, way: [...wayTo(mod.ast, node), ...way], value: '' }] })
  const both = (wanted) => {
    const [light, dark] = ['light', 'dark'].map((mode) => tables[mode].filter(wanted).map(({ spot }) => spot))
    return { light, dark }
  }
  const schemes = both(({ kind }) => kind === 'scheme')
  /** Where a scheme is told more of a colour than that it takes from another one. One of this theme alone goes first. */
  const schemeOf = (mode, other) => {
    const own = schemes[mode].filter(({ node }) => !schemes[other].some((one) => one.node === node))
    return [...own, ...schemes[mode]].find(({ node }) => madeIn(node)?.name !== undefined && node.callee.name !== 'copyWith') ?? own[0] ?? schemes[mode][0]
  }
  const scheme = { light: schemeOf('light', 'dark'), dark: schemeOf('dark', 'light') }
  const all = both(({ kind }) => kind === 'theme')
  const outer = { light: all.light[0], dark: all.dark[0] }
  /** The theme itself, and not what is told of another one: `ThemeData.dark().copyWith(…)`. */
  const theme = { light: all.light.findLast(({ node }) => isTheme(node)), dark: all.dark.findLast(({ node }) => isTheme(node)) }
  /** What serves both themes says of a colour of its own which of them it is for. */
  const sideOf = (mode, pair) => {
    const told = pair.light && pair.light.node === pair.dark?.node && argOf(pair.light.node, 'brightness')
    const isBoth = told && ['light', 'dark'].every((one) => eye.brightOf(eye.part(pair[one], told.value), one) === one)
    return isBoth ? [mode === 'dark' ? 'yes' : 'no'] : []
  }
  /** The way from a call to where a colour would be said for a theme, or null when something is said there that only the app knows. */
  const wayIn = (mode, pair, name) => {
    const said = bare(argOf(pair[mode].node, name)?.value)
    if (!said) return [name, ...sideOf(mode, pair)]
    const is = said.type === 'Choice' ? eye.isSo(eye.part(pair[mode], said.test), mode) : null
    const side = is === null ? null : is ? 'yes' : 'no'
    return side && bare(said[side]).type === 'Null' ? [name, side] : null
  }
  const inScheme = [...roles, ...rare.filter((name) => !BESIDE_SCHEME.has(name))]
  const beside = new Set(['scaffoldBackgroundColor', ...rare.filter((name) => BESIDE_SCHEME.has(name))])
  for (const mode of ['light', 'dark']) {
    const tell = (name, pair, before = []) => {
      const way = tokens.get(name)?.values[mode] ? null : wayIn(mode, pair, name)
      if (way) made(name, mode, pair[mode], [...before, ...way])
    }
    const cupertino = tables[mode].find(({ kind }) => kind === 'cupertino')?.spot
    const bareApp = tables[mode].length ? null : bareApps[mode]
    if (scheme[mode]) for (const name of inScheme) tell(name, scheme)
    else if (theme[mode] && argOf(theme[mode].node, 'colorSchemeSeed')) for (const name of inScheme) tell(name, theme, ['colorScheme'])
    else if (theme[mode] && !tokens.get('seed')?.values[mode]) made('seed', mode, theme[mode], ['seed'])
    else if (cupertino) tell('primaryColor', { [mode]: cupertino })
    else if (bareApp) made(bareApp.kind === 'cupertino' ? 'primaryColor' : 'seed', mode, bareApp.spot, ['theme', bareApp.kind === 'cupertino' ? 'primaryColor' : 'seed'])
    // The ground of all pages is not only that: windows and bars have it from the scheme as well.
    for (const name of beside) {
      if (outer[mode]) tell(name, outer)
      else if (bareApp?.kind === 'theme') made(name, mode, bareApp.spot, ['theme', name])
    }
  }
}
