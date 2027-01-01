// Neutral vocabulary for utility classes. Shared by the server and the editor UI.
// This is the only file that knows how Tailwind names things.

/** Split "md:hover:bg-primary" into { mod: "md:hover", util: "bg-primary" }. A `strong` one wins over all that are not: "!mb-0", or "mb-0!" since Tailwind 4. */
export function splitClass(cls) {
  let depth = 0
  let cut = -1
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] === '[' || cls[i] === '(') depth++
    else if (cls[i] === ']' || cls[i] === ')') depth--
    else if (cls[i] === ':' && depth === 0) cut = i
  }
  const util = cls.slice(cut + 1)
  const strong = /^!.|.!$/.test(util)
  return { mod: cls.slice(0, Math.max(cut, 0)), util: strong ? util.replace(/^!|!$/, '') : util, strong }
}
/** The same class as one that wins. @param {boolean} [isLast] the sign stands behind it */
export function strongly(cls, isLast = false) {
  const { mod, util, strong } = splitClass(cls)
  return strong ? cls : `${mod && `${mod}:`}${isLast ? `${util}!` : `!${util}`}`
}

const SIDES = ['t', 'r', 'b', 'l']
/** A name that the code of an app has for a colour or a size, `AppSizes.title`. One that is in no class has its file before the dot: `lib_ui_sizes.kTitle`. */
const OWN = '(?:[A-Z]|lib_)\\w*\\.\\w+'
/** Whether a value of a look begins with such a name. */
export const isOwn = (value) => IS_OWN.test(value)
const IS_OWN = new RegExp(`^${OWN}`)
/** @type {[string, RegExp][]} The first rule that fits says what a class is about. */
const RULES = [
  ['bgAt', /^bg-((left|right|top|bottom)(-(left|right|top|bottom))?|center|position-.+|\[(position:|center|left|right|top|bottom|-?[\d.]+%).+\])$/],
  ['bg', /^bg-(?!(gradient|linear|radial|conic|cover|contain|center|top|bottom|left|right|repeat|no-repeat|fixed|local|scroll|clip|origin|none|blend|opacity)\b)(?!\[url)/],
  ['typo', /^textstyle-/],
  ['fontSize', /^text-(xs|sm|base|lg|\d*xl|\d[\d.]*(\.[a-z]\w*)?|\[[\d.]+(px|rem|em)\])(\/.+)?$/],
  ['align', /^text-(left|center|right|justify|start|end)$/],
  ['long', /^(truncate|line-clamp-(\d+|none)|whitespace-(normal|nowrap)|text-(wrap|nowrap|balance|pretty))$/],
  ['color', /^text-(?!(ellipsis|clip|shadow|opacity)\b)/],
  ['weight', /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[\d+\])$/],
  ['font', /^font-[a-z][\w-]*$/],
  ['leading', /^leading-/],
  ['tracking', /^-?tracking-/],
  ['italic', /^(not-)?italic$/],
  ['line', /^(underline|line-through|no-underline)$/],
  ['letters', /^(uppercase|lowercase|capitalize|normal-case)$/],
  ['radius', new RegExp(`^rounded(-(none|xs|sm|md|lg|\\d?xl|full|\\d[\\d.]*(\\.[a-z]\\w*)?|${OWN}|\\[.+\\]))?$`)],
  ['shadow', /^shadow(-(2xs|xs|sm|md|lg|xl|2xl|none|\d+|\[(inset_)?-?[\d.]+(px|rem|em)?_.+\]))?$/],
  ['opacity', /^opacity-/],
  ['borderWidth', /^border(-(\d[\d.]*(\.[a-z]\w*)?|\[[\d.]+(px|rem|em)\]))?$/],
  ['borderStyle', /^border-(solid|dashed|dotted|none)$/],
  ...SIDES.map((side) => [`border${side.toUpperCase()}`, new RegExp(`^border-${side}(-(\\d[\\d.]*(\\.[a-z]\\w*)?|\\[[\\d.]+(px|rem|em)\\]|${OWN}))?$`)]),
  ['borderColor', /^border-(?!([trblxyse]|solid|dashed|dotted|double|none|collapse|separate|spacing|opacity)(-|$))(?!\[[\d.]+(px|rem|em)\])/],
  ...['p', 'm'].flatMap((box) => ['x', 'y', ...SIDES].map((side) => [box + side, new RegExp(`^${box === 'm' ? '-?' : ''}${box}${side}-`)])),
  ['p', /^p-/],
  ['m', /^-?m-/],
  ['gapX', /^gap-x-/],
  ['gapY', /^gap-y-/],
  ['gap', /^gap-/],
  ['spaceX', /^space-x-(?!reverse)/],
  ['spaceY', /^space-y-(?!reverse)/],
  ['size', /^size-/],
  ['minH', /^min-h-/],
  ['maxH', /^max-h-/],
  ['h', /^h-/],
  ['minW', /^min-w-/],
  ['maxW', /^max-w-/],
  ['w', /^w-/],
  ['aspect', /^aspect-/],
  ['fit', /^object-(cover|contain|fill|none|scale-down)$/],
  ['fitAt', /^object-/],
  ...[['innerAt', 'place'], ['selfAt', 'place-self']].map(([property, name]) => [property, new RegExp(`^${name}-(center|(left|right|top|bottom)(-(left|right|top|bottom))?|\\[-?[\\d.]+%_-?[\\d.]+%\\])$`)]),
  ['overflow', /^overflow-(hidden|clip|visible|auto|scroll)$/],
  ['display', /^(block|inline-block|inline|flex|inline-flex|grid|inline-grid|hidden)$/],
  ['direction', /^flex-(row|col)(-reverse)?$/],
  ['wrap', /^flex-(wrap|nowrap|wrap-reverse)$/],
  ['stretch', /^flex-(\d+|auto|none|initial|\[[\d.]+(_.+)?\])$/],
  ['grow', /^grow(-0)?$/],
  ['shrink', /^shrink(-0)?$/],
  ['cols', /^grid-cols-/],
  ['span', /^col-span-/],
  ['items', /^items-/],
  ['justify', /^justify-(?!(items|self)-)/],
  ['self', /^self-/],
  ['position', /^(static|relative|absolute|fixed|sticky)$/],
  ...['top', 'right', 'bottom', 'left'].map((side) => [side, new RegExp(`^-?${side}-`)]),
  ['z', /^-?z-/],
]

/** What the steps of a project are said with. */
const STEPS = { text: ['text', 'fontSize'], weight: ['font', 'weight'], radius: ['rounded', 'radius'], shadow: ['shadow', 'shadow'] }
/** Steps that the project has named itself: "text-row" would pass for a colour, "font-heavy" for a font, and "rounded-card" for nothing at all. @type {Map<string, string>} */
let named = new Map()
/** @param {{ [kind in keyof typeof STEPS]?: object }} theme */
export const knowSteps = (theme) => void (named = new Map(Object.entries(STEPS).flatMap(([kind, [word, property]]) => Object.keys(theme[kind] ?? {}).map((name) => [`${word}-${name}`, property]))))
/** Sizes that are constants of the code, `AppSizes.title`. The colours of an app are written in the same way. */
const constants = new Set()
/** @param {string} name */
export const knowSize = (name) => void constants.add(name)
const SIZED = new RegExp(`^(text|border)-(${OWN})$`)

/** A size in numbers, `p-16`. An app may count in something that grows with the screen, and says so behind the number: `p-16.w`. */
const COUNTED = /^-?[a-z]+(?:-[a-z]+)*-(\d[\d.]*?)(?:\.([a-z]\w*))?$/
/**
 * How many of what a size is. The unit of pixels has no name.
 * @param {string | null | undefined} util
 * @returns {{ n: number, unit: string } | null} null for a size that is said in another way
 */
export function countOf(util) {
  const [, n, unit = ''] = util?.match(COUNTED) ?? []
  return n === undefined ? null : { n: Number(n), unit }
}
/** A share of the screen in per cent, as CSS calls it: `w-50.vw` is half of its width. @param {string} unit */
export const isShare = (unit) => unit === 'vw' || unit === 'vh'
/** Several sizes one after another, `gap-[8,16,8]`, for something that has one for each of its parts. */
const LISTED = /^(-?[a-z]+(?:-[a-z]+)*-)\[([^\],]+(?:,[^\],]+)+)\]$/
const PREFIX = /^-?[a-z]+(?:-[a-z]+)*-/
/**
 * Each of the sizes that a class says, in words of its own.
 * @param {string | null | undefined} util
 * @returns {string[] | null} null for a class that says only one
 */
export function sizesOf(util) {
  const [, prefix, list] = util?.match(LISTED) ?? []
  return list ? list.split(',').map((size) => prefix + size.replace(/^-?[\d.]+px$/, '[$&]')) : null
}
/**
 * One class for all of these sizes, `gap-[8,16,8]`, or the one that says it where they are the same. Beside a share of the screen one in pixels says that it is no share.
 * @param {string[]} utils
 * @returns {string}
 */
export function listed(utils) {
  const [first] = utils
  const [prefix] = first.match(PREFIX)
  const bare = utils.some((util) => isShare(countOf(util)?.unit)) ? '$1px' : '$1'
  return utils.every((util) => util === first) ? first : `${prefix}[${utils.map((util) => util.slice(prefix.length).replace(/^\[(.+?)(?:px)?\]$/, bare)).join(',')}]`
}
/** The same size counted in something else, where nothing says yet what it is counted in. Nothing is nothing in any of them. */
export function inUnit(util, unit) {
  const each = sizesOf(util)
  if (each) return listed(each.map((one) => inUnit(one, unit)))
  const count = countOf(util)
  return unit && count?.n && !count.unit ? `${util}.${unit}` : util
}
const ACROSS = /^(w|minW|maxW|px|pl|pr|mx|ml|mr|gapX|left|right)$/
const ALONG = /^(h|minH|maxH|py|pt|pb|my|mt|mb|gapY|top|bottom)$/
const KINDS = { p: 'all', m: 'all', fontSize: 'text', radius: 'radius', size: 'icon' }
/**
 * Sizes of one kind are counted in one way as a rule: those that go across the screen, along it, or both ways, letters, corners and icons.
 * @typedef {'across' | 'along' | 'all' | 'text' | 'radius' | 'icon'} SizeKind
 * @param {string} property
 * @param {string} [classes] all of the look: the gap of a row goes across
 * @returns {SizeKind | null}
 */
export function sizeKind(property, classes = '') {
  if (property === 'gap') return /\bflex-row\b/.test(classes) ? 'across' : 'along'
  return ACROSS.test(property) ? 'across' : ALONG.test(property) ? 'along' : (KINDS[property] ?? null)
}
/**
 * What a new size is counted in: the same as the one that it takes the place of, or as such sizes are around it.
 * @param {string} property
 * @param {string | null | undefined} now the class that says the size now
 * @param {Partial<Record<SizeKind, string>> | null | undefined} units
 * @param {string} [classes] all of the look
 * @returns {string}
 */
export function unitFor(property, now, units, classes = '') {
  const counts = (sizesOf(now) ?? [now]).map(countOf).filter((one) => one?.n)
  // One size for all of them is no share of the screen where some are none.
  const count = counts.find(({ unit }) => !isShare(unit)) ?? counts[0]
  return count ? count.unit : (units?.[sizeKind(property, classes)] ?? '')
}

/** Which visual property a class controls, or null when the editor does not handle it. */
export function propertyOf(util) {
  const step = named.get(util.replace(/\/.+$/, ''))
  if (step) return step
  const [, kind, name] = util.match(SIZED) ?? []
  if (constants.has(name)) return kind === 'text' ? 'fontSize' : 'borderWidth'
  for (const [prop, re] of RULES) if (re.test(util)) return prop
  return null
}

/** Key such as "hover/bg" or "/radius": one slot that holds at most one class. */
export function classKey(cls) {
  const { mod, util } = splitClass(cls)
  const prop = propertyOf(util)
  return prop ? `${mod}/${prop}` : null
}

/** Properties that are a part of another one. */
const PART_OF = Object.fromEntries([
  ...['x', 'y', ...SIDES].flatMap((side) => [[`p${side}`, 'p'], [`m${side}`, 'm']]),
  ...SIDES.map((side) => [`border${side.toUpperCase()}`, 'borderWidth']),
  ['gapX', 'gap'], ['gapY', 'gap'], ['w', 'size'], ['h', 'size'],
])
/** What a key is about as a whole: "md/px" and "md/pt" are both about "md/p". */
export const kinOf = (key) => key?.replace(/\w+$/, (property) => PART_OF[property] ?? property)
/** The sides that `px`, `my` or `p` are about. */
const SIDES_OF = { x: 'lr', y: 'tb', '': 'trbl' }
/** Whether two properties set something in common: `px` and `pl` do, `px` and `pt` do not. */
function isShared(one, other) {
  if (kinOf(one) !== kinOf(other)) return false
  const [a, b] = [one, other].map((property) => property.match(/^[pm]([xytrbl]?)$/)?.[1]).map((side) => SIDES_OF[side] ?? side)
  return a && b ? [...a].some((side) => b.includes(side)) : one === other || PART_OF[one] === other || PART_OF[other] === one
}

const ROOM = ['', 'x', 'y', ...SIDES]
/** What a block of an app can have where none of its widgets says it so far, by what it is about: one that does is put there when a person asks for it. */
export const MADE = {
  paint: ['bg', 'borderWidth', 'borderColor', 'shadow'], radius: ['radius'], p: ROOM.map((side) => `p${side}`), m: ROOM.map((side) => `m${side}`),
  size: ['w', 'h', 'minW', 'maxW', 'minH', 'maxH'], opacity: ['opacity'], at: ['innerAt'],
}

/** "primary/90" and "primary/[0.04]" are the token "primary" with some transparency. */
export const colorName = (value) => value.replace(/\/(\d+(\.\d+)?|\[[\d.]+%?\])$/, '')

/** True for a colour of the design system, false for palette steps and raw values. */
export const isToken = (value, colors) => ['transparent', 'current', 'inherit', ...colors].includes(colorName(value))

export const tokens = (classes) => classes.split(/\s+/).filter(Boolean)

/** Apply { "hover/bg": "hover:bg-accent", "/radius": null } to a class string, keeping the rest. */
export function changeClasses(classes, changes) {
  const list = tokens(classes)
  let free = -1
  // Of several classes of a kind it is a strong one that wins, and then, after tailwind-merge, the last.
  const find = (key, isStrong = true) => {
    const at = list.findLastIndex((cls) => classKey(cls) === key && (!isStrong || splitClass(cls).strong))
    return at < 0 && isStrong ? find(key, false) : at
  }
  /** Those that nothing can take the place of without being as strong. */
  const strong = list.filter((cls) => splitClass(cls).strong && classKey(cls))
  const asStrong = (key, next) => {
    const [mod, property] = [key.slice(0, key.lastIndexOf('/')), key.slice(key.lastIndexOf('/') + 1)]
    const rival = strong.find((cls) => isShared(classKey(cls).replace(/^.*\//, ''), property) && splitClass(cls).mod.split(':').every((one) => !one || mod.split(':').includes(one)))
    return rival ? strongly(next, rival.endsWith('!')) : next
  }
  for (const [key, next] of Object.entries(changes)) {
    const at = next ? -1 : find(key)
    if (at < 0) continue
    list.splice(at, 1)
    if (at < free || free < 0) free = at
  }
  for (const [key, change] of Object.entries(changes)) {
    if (!change) continue
    const next = asStrong(key, change)
    const at = find(key)
    if (at >= 0) list[at] = next
    // What takes the place of something else stands there too.
    else free < 0 ? list.push(next) : list.splice(free++, 0, next)
  }
  return list.join(' ')
}

const LAYOUT =
  /^-?(m[trblxyse]?-|w-|min-w-|max-w-|self-|justify-self-|place-self-|col-|row-|order-|grow|shrink|flex-(\d+|auto|none|initial)|basis-|absolute|relative|sticky|fixed|inset|top-|right-|bottom-|left-|z-|hidden$|block$)/

/** Classes that place an instance on the page. They survive a swap to a system component. */
export const layoutClasses = (classes) =>
  tokens(classes).filter((cls) => LAYOUT.test(splitClass(cls).util)).join(' ')
