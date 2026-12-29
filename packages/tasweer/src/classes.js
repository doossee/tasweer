// Neutral vocabulary for utility classes. Shared by the server and the editor UI.
// This is the only file that knows how Tailwind names things.

/** Split "md:hover:bg-primary" into { mod: "md:hover", util: "bg-primary" }. */
export function splitClass(cls) {
  let depth = 0
  let cut = -1
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] === '[' || cls[i] === '(') depth++
    else if (cls[i] === ']' || cls[i] === ')') depth--
    else if (cls[i] === ':' && depth === 0) cut = i
  }
  return cut < 0 ? { mod: '', util: cls } : { mod: cls.slice(0, cut), util: cls.slice(cut + 1) }
}

const SIDES = ['t', 'r', 'b', 'l']
/** @type {[string, RegExp][]} The first rule that fits says what a class is about. */
const RULES = [
  ['bgAt', /^bg-((left|right|top|bottom)(-(left|right|top|bottom))?|center|position-.+|\[(position:|center|left|right|top|bottom|-?[\d.]+%).+\])$/],
  ['bg', /^bg-(?!(gradient|linear|radial|conic|cover|contain|center|top|bottom|left|right|repeat|no-repeat|fixed|local|scroll|clip|origin|none|blend|opacity)\b)(?!\[url)/],
  ['typo', /^textstyle-/],
  ['fontSize', /^text-(xs|sm|base|lg|\d*xl|\d[\d.]*|\[[\d.]+(px|rem|em)\])(\/.+)?$/],
  ['align', /^text-(left|center|right|justify|start|end)$/],
  ['long', /^(truncate|line-clamp-(\d+|none)|whitespace-(normal|nowrap)|text-(wrap|nowrap|balance|pretty))$/],
  ['color', /^text-(?!(ellipsis|clip|shadow|opacity)\b)/],
  ['weight', /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/],
  ['font', /^font-[a-z][\w-]*$/],
  ['leading', /^leading-/],
  ['tracking', /^-?tracking-/],
  ['italic', /^(not-)?italic$/],
  ['line', /^(underline|line-through|no-underline)$/],
  ['letters', /^(uppercase|lowercase|capitalize|normal-case)$/],
  ['radius', /^rounded(-(none|xs|sm|md|lg|\d?xl|full|\d[\d.]*|[A-Z]\w*\.\w+|\[.+\]))?$/],
  ['shadow', /^shadow(-(2xs|xs|sm|md|lg|xl|2xl|none|\d+))?$/],
  ['opacity', /^opacity-/],
  ['borderWidth', /^border(-\d[\d.]*)?$/],
  ['borderStyle', /^border-(solid|dashed|dotted|none)$/],
  ...SIDES.map((side) => [`border${side.toUpperCase()}`, new RegExp(`^border-${side}(-(\\d[\\d.]*|[A-Z]\\w*\\.\\w+))?$`)]),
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
  ['overflow', /^overflow-(hidden|clip|visible|auto|scroll)$/],
  ['display', /^(block|inline-block|inline|flex|inline-flex|grid|inline-grid|hidden)$/],
  ['direction', /^flex-(row|col)(-reverse)?$/],
  ['wrap', /^flex-(wrap|nowrap|wrap-reverse)$/],
  ['stretch', /^flex-(\d+|auto|none|initial)$/],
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

/** Sizes of text that the project has named itself: "text-row" would pass for a colour. */
let sizes = new Set()
/** @param {Iterable<string>} names */
export const knowSizes = (names) => void (sizes = new Set(names))
/** Sizes that are constants of the code, `AppSizes.title`. The colours of an app are written in the same way. */
const constants = new Set()
/** @param {string} name */
export const knowSize = (name) => void constants.add(name)

/** Which visual property a class controls, or null when the editor does not handle it. */
export function propertyOf(util) {
  if (util.startsWith('text-') && sizes.has(util.slice(5).replace(/\/.+$/, ''))) return 'fontSize'
  const [, kind, name] = util.match(/^(text|border)-([A-Z]\w*\.\w+)$/) ?? []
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

/** "primary/90" and "primary/[0.04]" are the token "primary" with some transparency. */
export const colorName = (value) => value.replace(/\/(\d+(\.\d+)?|\[[\d.]+%?\])$/, '')

/** True for a colour of the design system, false for palette steps and raw values. */
export const isToken = (value, colors) => ['transparent', 'current', 'inherit', ...colors].includes(colorName(value))

export const tokens = (classes) => classes.split(/\s+/).filter(Boolean)

/** Apply { "hover/bg": "hover:bg-accent", "/radius": null } to a class string, keeping the rest. */
export function changeClasses(classes, changes) {
  const list = tokens(classes)
  let free = -1
  // The last class of a kind is the one that wins after tailwind-merge.
  const find = (key) => list.findLastIndex((cls) => classKey(cls) === key)
  for (const [key, next] of Object.entries(changes)) {
    const at = next ? -1 : find(key)
    if (at < 0) continue
    list.splice(at, 1)
    if (at < free || free < 0) free = at
  }
  for (const [key, next] of Object.entries(changes)) {
    if (!next) continue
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
