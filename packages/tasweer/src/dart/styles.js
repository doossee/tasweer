// The text styles of a whole app: those that its theme has for every part of a page, `titleLarge`, and those that its code has names for, each with what it says and the place where that is written.
import { lookOf } from './look.js'
import { styled } from './parts.js'
import { aroundOf, nodeAt, wayTo } from './paths.js'
import { argOf, bare, madeIn, placesOf } from './values.js'

/** What a style may say that is the same wherever it stands. */
export const ABOUT = ['fontSize', 'weight', 'leading', 'tracking', 'italic']
const NONE = { tag: '', needs: new Set(), around: [], inFlex: false, sizes: new Map(), colors: new Map(), isFixed: false, hasScheme: () => false }
/**
 * A style that a call is told by a name, or in some place, as something that has a look.
 * @param {string | number} name
 * @param {import('./values.js').Place} at
 * @returns {import('./parts.js').Dressed}
 */
export const asTold = (call, name, at) => ({ ...NONE, parts: [styled([name])], told: new Set([name]), call, at })
/** One that stands alone is read as if a text were told it. */
export function asText(node, at) {
  const { start, end } = node
  const args = { type: 'Args', start, end, list: [{ type: 'Arg', name: 'style', value: node, start, end }] }
  return { ...asTold({ type: 'Call', start, end, callee: { type: 'Name', name: '', start, end: start }, args }, 'style', at), isAlone: true }
}

/** What a style says of itself. What it has in common with the style that it begins with is no part of that. */
function saidAt(node, at) {
  const { classes, can, busy } = lookOf(asText(node, at))
  const own = (list) => list.filter((property) => ABOUT.includes(property))
  return { classes, can: own(can), busy: own(busy) }
}
/** The look of a style at the end of a way, as it is now. @param {string[]} way */
export function styleAt(mod, way, libraries) {
  const node = nodeAt(mod.ast, way)
  return node ? saidAt(node, { code: mod.code, scope: mod.unit, libraries, way: aroundOf(mod.ast, node).slice(0, -1) }).classes : ''
}

/** What can be said twice: a name, or what goes by names from one. */
export const isShort = (node) => {
  const e = bare(node)
  if (e?.type === 'Call') return e.callee.type === 'Member' && isShort(e.callee.value) && e.args.list.every((arg) => !arg.name && bare(arg.value).type === 'Name')
  return e?.type === 'Name' || (e?.type === 'Member' && isShort(e.value))
}
/** A library of fonts has its own way to make one style, where the whole theme has its letters from it: `GoogleFonts.inter(` beside `GoogleFonts.interTextTheme()`. */
function fontOf({ node, mod }, libraries) {
  const { name, way, prefix } = madeIn(node)
  const thing = libraries.find(mod.unit, name, prefix)
  const [first] = placesOf(node)
  const isNamed = way === 'getTextTheme'
  const one = isNamed ? 'getFont' : way.replace(/TextTheme$/, '')
  if (!libraries.styleBy(thing, one) || (isNamed && bare(first?.value)?.type !== 'String')) return null
  return `${prefix ? `${prefix}.` : ''}${name}.${one}(${isNamed ? `${mod.code.slice(first.value.start, first.value.end)}, ` : ''}`
}

/** Whether a call gives something that it has changed: `style.copyWith(…)`. */
export const isChange = ({ callee }) => callee?.type === 'Member' && /^(copyWith|merge|apply)$/.test(callee.name)
/** Whether a style has the letters of the theme that it is laid over. A copy of a theme is told the whole of a style, and not only what is another in it, and a style may say itself what letters it has. */
function keepsLetters({ how }, { node }, roles) {
  let e = bare(node)
  for (; isChange(e); e = bare(e.callee.value)) if (argOf(e, 'fontFamily')) return false
  return (e.type === 'Member' && roles.includes(e.name)) || (how !== 'copy' && !(e.type === 'Call' && argOf(e, 'fontFamily')))
}

/** Whether a call makes a theme that others are made of. */
export const isTheme = (node) => ['', 'light', 'dark', 'fallback'].includes(madeIn(node)?.way) && [null, 'ThemeData'].includes(madeIn(node).name)

/**
 * @typedef {{ classes: string, can: string[], busy: string[], of?: string, isMade?: boolean, font?: string, at: { file: string, way: string[] }[] }} Value `of` is the name of the constant that has it, one that `isMade` nobody has said anything of, and `font` is how a style of other letters begins there
 */

/**
 * @param {import('./eye.js').Eye} eye
 * @param {ReturnType<import('./eye.js').Eye['ground']>} ground
 * @param {{ roles: string[], styles: string[] }} names `roles` are those that Flutter has for the styles of a theme, and `styles` those that the project has for its own
 * @returns {{ name: string, isConst?: boolean, values: Partial<Record<import('./eye.js').Mode, Value>> }[]}
 */
export function stylesIn(eye, { tables, bareApps }, { roles, styles }) {
  const { libraries } = eye
  const placeOf = ({ mod, node }, ...more) => ({ file: mod.file, way: [...wayTo(mod.ast, node), ...more] })
  const valueAt = (spot, mode) => {
    const found = eye.style(spot, mode)
    return found && { ...saidAt(found.spot.node, eye.placeOf(found.spot)), ...(found.of && { of: found.of }), at: [placeOf(found.spot)] }
  }
  const made = (place) => place && { classes: '', can: ABOUT, busy: [], isMade: true, at: [place] }
  const own = new Map(styles.map((name) => [name, { name, values: {} }]))

  const ofTheme = Object.fromEntries(['light', 'dark'].map((mode) => {
    const themes = tables[mode].filter(({ kind }) => kind === 'theme')
    const [told] = themes.flatMap(({ lines }) => lines.filter(([name]) => name === 'textTheme'))
    return [mode, { themes, words: told ? eye.words(told[1], mode) : [] }]
  }))
  /** Where the theme would be told of a style that it says nothing of. */
  const freeIn = (mode, name) => {
    const { themes, words } = ofTheme[mode]
    const [first] = words
    const nth = words.findIndex(({ how }) => how === 'whole')
    const before = words.slice(0, Math.max(nth, 0))
    const whole = nth < 0 || before.some(({ how }) => how === 'sized') ? null : words[nth]
    // `TextTheme(…).copyWith(…)` says the last word itself.
    if (whole) return before.length && before.every(({ how }) => how === 'copy') ? { place: placeOf(first.spot, name), nth: 0 } : { place: placeOf(whole.spot, name), nth }
    if (first) return { place: first.how === 'copy' && isShort(first.spot.node.callee.value) ? placeOf(first.spot, name) : placeOf(first.spot, 'merge', name), nth: 0 }
    const spots = themes.map(({ spot }) => spot)
    const theme = spots.findLast(({ node }) => isTheme(node)) ?? spots.findLast(({ node, mod }) => takes(node, mod, 'textTheme', libraries))
    if (theme) return { place: placeOf(theme, 'textTheme', name), nth: 0 }
    const copy = spots.findLast(({ node }) => node.callee.name === 'copyWith' && isShort(node.callee.value))
    if (copy) return { place: placeOf(copy, 'textTheme', 'merge', name), nth: 0 }
    const app = tables[mode].length ? null : bareApps[mode]
    return app?.kind === 'theme' ? { place: placeOf(app.spot, 'theme', 'textTheme', name), nth: 0 } : null
  }
  const ofRoles = roles.map((name) => {
    const values = {}
    for (const mode of ['light', 'dark']) {
      const { words } = ofTheme[mode]
      const said = eye.saidOf(words, name)
      const free = said ? null : freeIn(mode, name)
      const value = said ? valueAt(said.spot, mode) : made(free?.place)
      if (!value) continue
      // Letters that the whole theme gets from a library come in files of their own for each weight.
      const fonts = words.slice(said?.nth ?? free.nth).find(({ how }) => how === 'font')
      const font = fonts && !value.of && (!said || keepsLetters(words[said.nth], said.spot, roles)) ? fontOf(fonts.spot, libraries) : null
      values[mode] = { ...value, ...(font && { font }) }
    }
    return { name, values }
  })

  for (const mode of ['light', 'dark']) {
    for (const { kind, home, spot, lines } of tables[mode]) {
      if (kind !== 'added') continue
      for (const { name, values } of own.values()) {
        if (values[mode] || !name.startsWith(`${home}.`)) continue
        const key = name.slice(home.length + 1)
        const [said] = [...lines.filter(([line]) => line === key).map(([, one]) => one), ...(lines.length && spot.node.callee.name === 'copyWith' ? [] : eye.has(spot, key, mode))]
        const value = said && valueAt(said, mode)
        if (value) values[mode] = value
      }
    }
  }
  for (const one of own.values()) {
    const constant = Object.keys(one.values).length ? null : eye.constants.get(one.name)
    const value = constant && valueAt(constant.spot, 'light')
    if (value) Object.assign(one, { isConst: true, values: { light: value, dark: value } })
  }
  return [...ofRoles, ...own.values()].filter(({ values }) => Object.values(values).some(({ can }) => can.length))
}

/** Whether what makes a theme can be told something, and is not yet. */
export function takes(node, mod, name, libraries) {
  const made = madeIn(node)
  const thing = made?.name && libraries.find(mod.unit, made.name, made.prefix)
  return Boolean(thing?.ways?.has(made.way)) && !argOf(node, name) && libraries.toldBy(thing, made.way).some((one) => one.name === name)
}
