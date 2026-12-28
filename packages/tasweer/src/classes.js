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

/** @type {[string, RegExp][]} */
const RULES = [
  ['bg', /^bg-(?!(gradient|linear|radial|conic|cover|contain|center|top|bottom|left|right|repeat|no-repeat|fixed|local|scroll|clip|origin|none|blend)\b)(?!\[url)/],
  ['fontSize', /^text-(xs|sm|base|lg|\d*xl|\[[\d.]+(px|rem|em)\])(\/.+)?$/],
  ['align', /^text-(left|center|right|justify|start|end)$/],
  ['color', /^text-(?!(wrap|nowrap|balance|pretty|ellipsis|clip|shadow)\b)/],
  ['weight', /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/],
  ['radius', /^rounded(-(none|xs|sm|md|lg|\d?xl|full|\[.+\]))?$/],
  ['shadow', /^shadow(-(2xs|xs|sm|md|lg|xl|2xl|none))?$/],
  ['borderWidth', /^border(-\d+)?$/],
  ['borderColor', /^border-(?!([trblxyse]|solid|dashed|dotted|double|none|collapse|separate|spacing)(-|$))(?!\[[\d.]+(px|rem|em)\])/],
  ['px', /^px-/],
  ['py', /^py-/],
  ['p', /^p-/],
  ['gap', /^gap-(?![xy]-)/],
  ['mt', /^mt-/],
  ['mb', /^mb-/],
  ['h', /^h-/],
  ['w', /^w-/],
  ['overflow', /^overflow-(hidden|clip|visible|auto|scroll)$/],
  ['display', /^(block|flex|grid|inline-flex|hidden)$/],
  ['direction', /^flex-(row|col)$/],
  ['cols', /^grid-cols-/],
  ['maxW', /^max-w-/],
  ['items', /^items-/],
  ['justify', /^justify-(?!(items|self)-)/],
  ['self', /^self-/],
]

/** Which visual property a class controls, or null when the editor does not handle it. */
export function propertyOf(util) {
  for (const [prop, re] of RULES) if (re.test(util)) return prop
  return null
}

/** Key such as "hover/bg" or "/radius": one slot that holds at most one class. */
export function classKey(cls) {
  const { mod, util } = splitClass(cls)
  const prop = propertyOf(util)
  return prop ? `${mod}/${prop}` : null
}

/** "primary/90" and "primary/[0.04]" are the token "primary" with some transparency. */
export const colorName = (value) => value.replace(/\/(\d+(\.\d+)?|\[[\d.]+%?\])$/, '')

/** True for a colour of the design system, false for palette steps and raw values. */
export const isToken = (value, colors) => ['transparent', 'current', 'inherit', ...colors].includes(colorName(value))

export const tokens = (classes) => classes.split(/\s+/).filter(Boolean)

/** Apply { "hover/bg": "hover:bg-accent", "/radius": null } to a class string, keeping the rest. */
export function changeClasses(classes, changes) {
  const list = tokens(classes)
  for (const [key, next] of Object.entries(changes)) {
    // The last class of a kind is the one that wins after tailwind-merge.
    const at = list.findLastIndex((cls) => classKey(cls) === key)
    if (at >= 0) next ? (list[at] = next) : list.splice(at, 1)
    else if (next) list.push(next)
  }
  return list.join(' ')
}

const LAYOUT =
  /^-?(m[trblxyse]?-|w-|min-w-|max-w-|self-|justify-self-|place-self-|col-|row-|order-|grow|shrink|flex-(1|auto|none|initial)|basis-|absolute|relative|sticky|fixed|inset|top-|right-|bottom-|left-|z-|hidden$|block$)/

/** Classes that place an instance on the page. They survive a swap to a system component. */
export const layoutClasses = (classes) =>
  tokens(classes).filter((cls) => LAYOUT.test(splitClass(cls).util)).join(' ')
