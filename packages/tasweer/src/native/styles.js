// What the styles of React Native say in the words of CSS, and back. The editor reads this too, so nothing here needs more than the language.

const kebab = (key) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
const camel = (line) => line.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
const SIDES = ['top', 'right', 'bottom', 'left']

/**
 * Lines that are often said together. `all` are names for the whole, `pairs` those for two of the lines, and `each` the names for every line by itself: first
 * the usual one, and then those that go by where a text begins.
 * @typedef {{ lines: string[], all: string[], pairs: { of: number[], names: string[] }[], each: string[][] }} Family
 */
/** @returns {Family} */
const box = (name, what = '') => ({
  lines: SIDES.map((side) => `${kebab(name)}-${side}${what && `-${what}`}`),
  all: [name + camel(`-${what}`).replace(/^-$/, '')],
  pairs: what ? [] : [{ of: [0, 2], names: [`${name}Vertical`, `${name}Block`] }, { of: [1, 3], names: [`${name}Horizontal`, `${name}Inline`] }],
  each: ['Top', 'Right', 'Bottom', 'Left'].map((side, i) => {
    const last = camel(`-${what}`).replace(/^-$/, '')
    const [flow, line] = [['BlockStart', 'End', 'BlockEnd', 'Start'], ['BlockStart', 'InlineEnd', 'BlockEnd', 'InlineStart']].map((all) => name + all[i] + last)
    return [...new Set([name + side + last, flow, line])]
  }),
})
const corners = [['TopLeft', 'TopStart', 'StartStart'], ['TopRight', 'TopEnd', 'StartEnd'], ['BottomRight', 'BottomEnd', 'EndEnd'], ['BottomLeft', 'BottomStart', 'EndStart']]
/** @type {Family[]} */
export const FAMILIES = [
  box('padding'),
  box('margin'),
  box('border', 'width'),
  { ...box('border', 'color'), pairs: [{ of: [0, 2], names: ['borderBlockColor'] }] },
  // An edge has one kind of line all around.
  { lines: SIDES.map((side) => `border-${side}-style`), all: ['borderStyle'], pairs: [], each: [[], [], [], []] },
  { lines: corners.map(([name]) => `border-${kebab(name).slice(1)}-radius`), all: ['borderRadius'], pairs: [], each: corners.map((names) => names.map((name) => `border${name}Radius`)) },
  {
    lines: SIDES, all: ['inset'], pairs: [{ of: [0, 2], names: ['insetBlock'] }, { of: [1, 3], names: ['insetInline'] }],
    each: [['top', 'insetBlockStart'], ['right', 'end', 'insetInlineEnd'], ['bottom', 'insetBlockEnd'], ['left', 'start', 'insetInlineStart']],
  },
  { lines: ['row-gap', 'column-gap'], all: ['gap'], pairs: [], each: [['rowGap'], ['columnGap']] },
]

/** Of two names that are about one line, the one with the higher level wins, wherever it stands: what is said of a side alone goes before what is said of all of them. */
const [WHOLE, PAIR, FLOW, ONE] = [1, 2, 3, 4]
const SHADOW = ['shadowColor', 'shadowOffset', 'shadowOpacity', 'shadowRadius', 'boxShadow']
const KEYS = new Map([
  ...FAMILIES.flatMap(({ lines, all, pairs, each }) => [
    ...all.map((name) => [name, { lines, level: WHOLE }]),
    ...pairs.flatMap(({ of, names }) => names.map((name) => [name, { lines: of.map((i) => lines[i]), level: PAIR }])),
    ...each.flatMap((names, i) => names.map((name, nth) => [name, { lines: [lines[i]], level: nth ? FLOW : ONE }])),
  ]),
  ['flex', { lines: ['flex', 'flex-grow', 'flex-shrink', 'flex-basis'], level: WHOLE }],
  ...SHADOW.map((name) => [name, { lines: ['box-shadow'], level: ONE }]),
  ...['textShadowColor', 'textShadowOffset', 'textShadowRadius'].map((name) => [name, { lines: ['text-shadow'], level: ONE }]),
  ...['resizeMode', 'objectFit'].map((name) => [name, { lines: ['object-fit'], level: ONE }]),
  ...['textAlignVertical', 'verticalAlign'].map((name) => [name, { lines: ['vertical-align'], level: ONE }]),
  ['writingDirection', { lines: ['direction'], level: ONE }],
  ['experimental_backgroundImage', { lines: ['background-image'], level: ONE }],
  // Only phones know these.
  ...['elevation', 'tintColor', 'overlayColor', 'borderCurve', 'includeFontPadding'].map((name) => [name, { lines: [], level: ONE }]),
])
/** All other names that a style may have. */
const OTHERS = new Set(
  `alignContent alignItems alignSelf aspectRatio boxSizing display flexBasis flexDirection flexGrow flexShrink flexWrap height justifyContent maxHeight maxWidth minHeight minWidth overflow position width zIndex direction
  transform transformOrigin backfaceVisibility backgroundColor outlineColor outlineOffset outlineStyle outlineWidth opacity pointerEvents isolation cursor filter mixBlendMode
  color fontFamily fontSize fontStyle fontWeight fontVariant letterSpacing lineHeight textAlign textDecorationLine textDecorationStyle textDecorationColor textTransform userSelect
  backgroundImage backdropFilter overflowX overflowY whiteSpace wordBreak transitionProperty transitionDuration transitionTimingFunction transitionDelay`.split(/\s+/)
)
/** Whether a style may have such a name. */
export const isKey = (key) => KEYS.has(key) || OTHERS.has(key)
/** The lines of CSS that a name is about, and how narrowly. */
export const aboutOf = (key) => KEYS.get(key) ?? { lines: [kebab(key)], level: ONE }

/** Numbers that are no sizes. */
const BARE = /^(opacity|zIndex|flex|flexGrow|flexShrink|fontWeight|aspectRatio|order)$/
const WEIGHTS = { normal: '400', bold: '700' }

/** Names that say a shadow only together. */
const PARTS = /^((text)?[sS]hadow(Color|Offset|Opacity|Radius)|elevation)$/
/** What a value of a style comes to in a line of CSS. Null for one that is made while the app runs, such as what moves, and for one that says only a part of the line. */
export function cssOf(key, value, line = aboutOf(key).lines[0]) {
  if ((typeof value !== 'number' && typeof value !== 'string') || PARTS.test(key)) return null
  if (key === 'flex') {
    const n = Number(value)
    const [grow, shrink, basis] = n < 0 ? ['0', '1', 'auto'] : [String(n), '1', '0%']
    return { flex: `${grow} ${shrink} ${basis}`, 'flex-grow': grow, 'flex-shrink': shrink, 'flex-basis': basis }[line]
  }
  if (key === 'fontWeight') return WEIGHTS[value] ?? String(value)
  return typeof value === 'number' && !BARE.test(key) ? `${value}px` : String(value)
}

/** The name in a style that decides a line of CSS, or null when nothing in it is about that. What is there without a value says nothing. */
export function keyFor(style, line) {
  let best = null
  for (const key of Object.keys(style)) {
    if (style[key] === undefined || style[key] === null) continue
    const { lines, level } = aboutOf(key)
    if (lines.includes(line) && (!best || level >= best.level)) best = { key, level }
  }
  return best
}

/** What CSS says for where things stand in a row, in the words that phones know. */
const ENDS = { start: 'flex-start', end: 'flex-end' }
/** Signs that a phone does not know: lengths that go by the window or by the letters, and sums. */
const UNKNOWN = /\d(r?em|[sdl]?v[whib]|vmin|vmax|ch|ex|cap|ic|lh|cq\w+|pt|cm|mm|in)\b|\b(calc|min|max|clamp|var|env|fit-content|color-mix|oklch|oklab|lch|lab|color|url)\b|(min|max)-content|^(inherit|initial|unset|revert|currentcolor)/i
/** All the words that a name can have there, where CSS has more of them. */
const WORDS = [
  [/^display$/, /^(flex|none|contents)$/], [/^position$/, /^(static|relative|absolute)$/], [/^overflow$/, /^(visible|hidden|scroll)$/], [/^borderStyle$/, /^(solid|dashed|dotted)$/],
  [/^textAlign$/, /^(auto|left|right|center|justify)$/], [/^textDecorationLine$/, /^(none|underline|line-through|underline line-through)$/], [/^fontStyle$/, /^(normal|italic)$/],
  [/^alignItems$/, /^(flex-start|flex-end|center|stretch|baseline)$/], [/^alignSelf$/, /^(auto|flex-start|flex-end|center|stretch|baseline)$/], [/^justifyContent$/, /^(flex-start|flex-end|center|space-between|space-around|space-evenly)$/],
  [/^((min|max)?(Width|Height)|width|height|flexBasis|margin.*|inset.*|top|right|bottom|left|start|end)$/i, /^(auto|-?[\d.]+%)$/], [/^(padding.*|.*Radius|.*[gG]ap)$/, /^-?[\d.]+%$/], [/^(fontSize|lineHeight|letterSpacing|border\w*Width|outlineWidth|outlineOffset)$/, /^$/],
]
/** A shadow the way that people write it, `0px 2px 4px 0px rgba(0, 0, 0, 0.2)`, where a browser has the colour first. */
const shadowFor = (css) =>
  css.replace(/\brgba?\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+%?)\s*)?\)/g, (_, r, g, b, a = '1') => `rgba(${r}, ${g}, ${b}, ${/%$/.test(a) ? Number.parseFloat(a) / 100 : a})`)
    .split(/,\s*(?![^()]*\))/)
    .map((one) => one.trim().replace(/^(\w+\([^()]*\)|#[\da-f]+|(?!inset)[a-z]+)\s+(.+)$/i, '$2 $1'))
    .join(', ')
/** The value that a line of CSS has in a style: a number, or words. Undefined for what phones have no words for. */
export function valueFor(key, css) {
  const [, digits, unit] = css.match(/^(-?\d*\.?\d+)(px)?$/) ?? []
  if (digits !== undefined && key !== 'fontWeight') return unit || BARE.test(key) || Number(digits) === 0 ? Number(digits) : undefined
  if (key === 'boxShadow') return css === 'none' ? css : shadowFor(css)
  if (UNKNOWN.test(css)) return undefined
  const word = /^(align|justify)/.test(key) ? (ENDS[css] ?? css) : css
  return WORDS.every(([keys, all]) => !keys.test(key) || all.test(word)) ? word : undefined
}
/** Whether a line of CSS can be said of a block on a phone. */
export const isOnPhones = (line, css) => { const key = camel(line); return isKey(key) && (isShare(key, css) || (key === 'flex' ? /^([\d.]+ [\d.]+ (auto|0%|0px|[\d.]+px)|none|auto|[\d.]+)$/.test(css) : valueFor(key, css) !== undefined)) }
/** A share of two numbers is written as one: `16 / 9`. */
export const isShare = (key, css) => key === 'aspectRatio' && /^[\d.]+ ?\/ ?[\d.]+$/.test(css)

/**
 * One name of a style with what the code says there. `text` is null where nothing else may be written: the code works that out.
 * @typedef {{ key: string, text: string | null }} Said
 */
/**
 * How a family of lines is said from now on, in as few words as fit to what is there.
 * @param {Family} family
 * @param {Said[]} said the names of the family that the style has now
 * @param {(string | null | undefined)[]} wanted line by line: what it is to be, null for nothing, and undefined where it stays
 * @param {boolean[]} exact lines that only count when they are said by a name of their own, as another style has one for them
 * @param {boolean[]} hidden lines that another style says by a narrower name: a narrow one here would bring them to the fore
 * @returns {Map<string, string | null> | null} what the names are to say, and null for those that go. Null when some of them cannot be changed
 */
export function sayAll({ lines, all, pairs, each }, said, wanted, exact = [], hidden = []) {
  const every = lines.map((_, i) => i)
  const spots = [{ of: every, names: all }, ...pairs, ...every.map((i) => ({ of: [i], names: each[i] }))].filter(({ names }) => names.length)
  const there = spots.map(({ names }) => said.filter(({ key }) => names.includes(key)))
  // One that goes by where a text begins stands beside one that does not: no more than one of them can be right afterwards.
  const own = there.map((list, i) => list.toSorted((a, b) => spots[i].names.indexOf(a.key) - spots[i].names.indexOf(b.key))[0] ?? null)
  const nameOf = (i) => own[i]?.key ?? spots[i].names[0]
  /** The narrowest of some places that is about a line. */
  const over = (some, line) => some.findLast((i) => spots[i].of.includes(line))
  const present = own.flatMap((one, i) => (one ? [i] : []))
  const signOf = (one, i) => one.text ?? `${i}?`
  const now = every.map((line) => { const at = over(present, line); return at === undefined ? null : signOf(own[at], at) })
  const next = every.map((line) => (wanted[line] === undefined ? now[line] : wanted[line]))
  const isHidden = every.map((line) => Boolean(hidden[line]) && wanted[line] === undefined && now[line] !== null)
  const extras = there.flatMap((list, i) => list.filter((one) => one !== own[i]))
  let best = null
  for (let bits = 0; bits < 1 << spots.length; bits++) {
    const some = spots.flatMap((_, i) => (bits & (1 << i) ? [i] : []))
    const values = new Map()
    const fits = every.every((line) => {
      const at = over(some, line)
      if (isHidden[line] && (at === undefined || spots[at].of.length < spots[over(present, line)].of.length)) return at === undefined
      if (at === undefined || next[line] === null) return at === undefined && next[line] === null
      if (exact[line] && wanted[line] !== undefined && spots[at].of.length > 1 && each[line].length) return false
      if (values.has(at) && values.get(at) !== next[line]) return false
      values.set(at, next[line])
      return true
    })
    // What the code works out can only stay where it is.
    if (!fits || values.size < some.length || some.some((i) => /\?$/.test(values.get(i)) && !(own[i] && signOf(own[i], i) === values.get(i)))) continue
    const gone = present.filter((i) => !some.includes(i))
    const changed = some.filter((i) => !own[i] || signOf(own[i], i) !== values.get(i))
    if ([...gone, ...changed].some((i) => own[i]?.text === null)) continue
    const edits = gone.length + changed.length
    const overlap = some.reduce((sum, i) => sum + spots[i].of.length, 0) - next.filter((one) => one !== null).length
    // What is said of several of them is what most of them have, and the others are the exceptions.
    const strays = some.reduce((sum, i) => sum + (spots[i].of.length > 1 ? next.filter((one) => one !== values.get(i)).length : 0), 0)
    const lost = every.filter((line) => isHidden[line] && over(some, line) === undefined).length
    const cost = [lost, edits + some.length, edits, overlap, strays]
    if (!best || cost.some((n, i) => n < best.cost[i] && cost.slice(0, i).every((m, j) => m === best.cost[j]))) best = { cost, gone, changed, values }
  }
  if (!best || extras.some(({ text }) => text === null)) return null
  return new Map([...[...best.gone.map((i) => own[i].key), ...extras.map(({ key }) => key)].map((key) => [key, null]), ...best.changed.map((i) => [nameOf(i), best.values.get(i)])])
}
