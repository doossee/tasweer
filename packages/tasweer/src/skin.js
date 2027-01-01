// The skin of a site: what stands behind the names of its colours, one set for each of its themes, and how round its corners are.
// The code says so in custom properties of a stylesheet, or in objects of a file that makes such properties.
import { propertyOf } from './classes.js'
import { EditError } from './errors.js'
import { nameFor, sameColor } from './hues.js'
import { bare, chainOf, children, isSfc, parseSource, thawed, written } from './nodes.js'
import { sheetsIn, silent } from './sheets.js'

export const STYLES = /\.(css|scss|sass|less)$/
/** Whether the colours of a file are in the words of CSS: it is a stylesheet, or a component with its own styles. */
export const isStyled = (file) => STYLES.test(file) || isSfc(file)
const ROOT = /^(:root|:host|html|body|\*|:where\((:root|html)\)|@(layer|theme|supports)\b.*)$/
/** Rules like these are about everything on the site, and `:host` is about one component. */
const isForAll = (scope) => scope.split(/\s*,\s*/).some((one) => ROOT.test(one) && one !== ':host')

/**
 * A named value and where it stands. `way` leads to it through all that it stands in: `['.dark', '--card']` or `['themes', 'dark', 'card']`. `line` is the whole property of an object, and one that `isName` stands for something else: `palette.gray`.
 * @typedef {{ way: string[], value: string, start: number, end: number, line?: import('@babel/types').ObjectProperty, isName?: true }} Named
 * @typedef {{ all: Named[], from: Map<string, string[]>, others?: Named[] }} Values `from` tells which other objects an object takes the rest of, and `others` are no part of a theme by themselves: names, and constants that are no more than one text
 */

function inStyles(css, isPlain) {
  const all = []
  const blocks = []
  const text = silent(css, isPlain)
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const sign = text[i]
    if (sign === '"' || sign === "'") {
      while (++i < text.length && text[i] !== sign) if (text[i] === '\\') i++
    } else if (sign === '{') {
      blocks.push(text.slice(start, i).trim().replace(/\s+/g, ' '))
      start = i + 1
    } else if (sign === ';' || sign === '}') {
      // An address of a picture may have the same signs in it.
      if (/url\([^)]*$/.test(text.slice(start, i))) continue
      const [, before, name, value] = text.slice(start, i).match(/^(\s*(--[\w-]+)\s*:\s*)([^]*?)\s*$/) ?? []
      if (name && value) all.push({ way: [...blocks, name], value, start: start + before.length, end: start + before.length + value.length })
      start = i + 1
      if (sign === '}') blocks.pop()
    }
  }
  return { all, from: new Map() }
}

/** What the styles in a component say of all of the site, `<style> :root { --accent: red }`. What they say of the component itself is not for others. */
function inSheets(file, code) {
  const isVue = file.endsWith('.vue')
  const all = sheetsIn(file, code).filter(({ isLined, isOpen }) => !isLined && (isOpen || !isVue)).flatMap(({ css, start, isOpen, isPlain }) =>
    inStyles(css, isPlain).all.flatMap((one) => {
      const scopes = one.way.slice(0, -1)
      const isAbout = (scope) => scope.startsWith('@') || /^:global\b/.test(scope) || (isForAll(scope) && (isOpen || /:root/.test(scope) || file.endsWith('.astro'))) || (isOpen && [DARK, LIGHT, /theme/i].some((word) => word.test(scope)))
      return scopes.length && scopes.every(isAbout) ? [{ ...one, way: [...scopes.map((scope) => scope.replace(/^:global\((.*)\)$/, '$1')), one.way.at(-1)], start: one.start + start, end: one.end + start }] : []
    })
  )
  return { all, from: new Map() }
}

const nameOf = ({ computed, key }) => (computed ? null : (key?.name ?? (key?.value === undefined ? null : String(key.value))))
function inCode(file, code) {
  const all = []
  const others = []
  const from = new Map()
  const textOf = (value) => (value?.type === 'StringLiteral' || (value?.type === 'TemplateLiteral' && !value.expressions.length) ? [value.start + 1, value.end - 1] : null)
  const read = (object, way) => {
    for (const line of object.properties) {
      if (line.type === 'SpreadElement' && line.argument.type === 'Identifier') from.set(way.join('\n'), [...(from.get(way.join('\n')) ?? []), line.argument.name])
      const name = line.type === 'ObjectProperty' ? nameOf(line) : null
      if (name === null) continue
      const value = thawed(line.value)
      const at = value.type === 'NumericLiteral' ? [value.start, value.end] : textOf(value)
      const chain = at ? null : chainOf(value)
      if (value.type === 'ObjectExpression') read(value, [...way, name])
      else if (at) all.push({ way: [...way, name], value: code.slice(...at), start: at[0], end: at[1], line })
      else if (chain) others.push({ way: [...way, name], value: chain.join('.'), start: value.start, end: value.end, line, isName: true })
    }
  }
  const visit = (node) => {
    const value = node.type === 'VariableDeclarator' && node.id.type === 'Identifier' ? thawed(node.init) : node.type === 'ExportDefaultDeclaration' ? thawed(node.declaration) : null
    if (value?.type === 'ObjectExpression') return read(value, [node.id?.name ?? 'default'])
    for (const child of children(node)) visit(child)
  }
  const { program } = parseSource(code, file)
  visit(program)
  for (const { id, init } of program.body.flatMap((line) => (line.declaration ?? line).declarations ?? [])) {
    const at = id.type === 'Identifier' ? textOf(bare(init)) : null
    if (at) others.push({ way: [id.name], value: code.slice(...at), start: at[0], end: at[1] })
  }
  return { all, from, others }
}

/** The last versions of each file: the one on the disk, and the ones with drafts. */
const known = new Map()
const KEPT = 4
/** @returns {Values} every named value of a file */
export function valuesIn(file, code) {
  const versions = known.get(file) ?? []
  const found = versions.find((one) => one.code === code)
  if (found) return found.values
  let values = { all: [], from: new Map() }
  try {
    values = STYLES.test(file) ? inStyles(code, file.endsWith('.css')) : isSfc(file) ? inSheets(file, code) : inCode(file, code)
  } catch {} // Somebody may be in the middle of changing it.
  known.set(file, [{ code, values }, ...versions].slice(0, KEPT))
  return values
}

export const isSameWay = (a, b) => a.length === b.length && a.every((name, i) => name === b[i])
/** Of two in one block the last one counts. */
export const valueAt = (file, code, way) => { const { all, others = [] } = valuesIn(file, code); return all.findLast((one) => isSameWay(one.way, way)) ?? others.findLast((one) => isSameWay(one.way, way)) }

/** One more property after another one, written the way that one is. */
function beside(code, { line, start, end }, name, value) {
  const quote = /["'`]/.test(code[line.key.start]) ? code[line.key.start] : /^[a-z_$][\w$]*$/i.test(name) ? '' : code[start - 1]
  const text = `${quote}${name}${quote}${code.slice(line.key.end, start)}${value}${code.slice(end, line.end)}`
  const [gap] = code.slice(0, line.start).match(/\r?\n[ \t]*$/) ?? [' ']
  // A remark at the end of the line stays with what it is about.
  const [rest, comma] = code.slice(line.end).match(/^(,?)[ \t]*(?:\/\/[^\r\n]*)?(?=\r?\n)/) ?? ['', '']
  return { start: line.end, end: line.end + rest.length, text: comma ? `${rest}${gap}${text},` : `,${rest}${gap}${text}` }
}

/** The quotes that most of the texts in a file have. */
const quoteIn = (code) => (code.split('"').length > code.split("'").length ? '"' : "'")
/**
 * What to write where for another value in one of these places. One that is not there yet comes after its neighbour `beside`, and one that `isName` stands there without quotes.
 * @returns {{ start: number, end: number, text: string }}
 */
export function changeOf(file, code, { way, value, beside: near, isName = false }) {
  const at = valueAt(file, code, way)
  // `{ tint }` says both at once.
  const key = at?.line?.shorthand ? `${way.at(-1)}: ` : ''
  if (at && isName) return { start: at.start - (at.isName ? 0 : 1), end: at.end + (at.isName ? 0 : 1), text: key + written(value.split('.'), quoteIn(code)) }
  if (at?.isName) return { start: at.start, end: at.end, text: key + quoteIn(code) + value + quoteIn(code) }
  if (at) return { start: at.start, end: at.end, text: value }
  const neighbour = near && valueAt(file, code, [...way.slice(0, -1), near])
  if (!neighbour?.line) throw new EditError('Этого места в теме сайта больше нет.')
  return beside(code, neighbour, way.at(-1), value)
}
export function setValue(file, code, edit) {
  const { start, end, text } = changeOf(file, code, edit)
  return code.slice(0, start) + text + code.slice(end)
}

const CHANNELS = /^-?[\d.]+(deg|%)?[\s,]+[\d.]+%?[\s,]+[\d.]+%?(\s*[/,]\s*[\d.]+%?)?$/
const PAINT = /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(rgb|hsl|hwb|lab|lch|oklab|oklch|color|color-mix)a?\((?!.*var\().*\))$/i
export const isColor = (value) => PAINT.test(value) || CHANNELS.test(value)
/** `hsl(var(--primary))` takes the numbers of the colour from `--primary`, and is itself what they are numbers of. */
export const pointsAt = (value) => {
  const [, within = null, prop] = value.match(/^(?:(\w+)\(\s*)?var\(\s*(--[\w-]+)/) ?? []
  return prop ? { within, prop } : null
}

/** Which custom property carries each colour, by the name of the property. */
export function carriers(colors) {
  const all = new Map()
  for (const [name, value] of Object.entries(colors)) {
    const { within, prop } = pointsAt(value) ?? { within: null, prop: `--color-${name}` }
    // Of two names for one thing the first one tells more.
    if (!all.has(prop)) all.set(prop, { name, within })
  }
  return all
}

/** An object of the code is a theme when it knows about half of the colours. */
const leastOf = (wanted) => Math.max(2, wanted.size / 2)

/** Tells of a file of the code whether there may be a theme in it. */
export function saysColors(colors) {
  const wanted = carriers(colors)
  return (code) => {
    const met = new Set()
    for (const [, name] of code.matchAll(/([\w$-]+)["'`]?\s*:/g)) if (wanted.has(`--${name}`)) met.add(name)
    return wanted.size > 0 && met.size >= leastOf(wanted)
  }
}

/** Whether a component says in its styles how the site looks: what its colours are, or those of its themes. */
export const saysForAll = (file, code) => /<style\b[^]*--[\w-]+\s*:/.test(code) && valuesIn(file, code).all.length > 0
const WORDS = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor`.split(' '))
/** Whether a word is a colour, `tomato`. */
export const isWord = (text) => WORDS.has(text.toLowerCase())
/** One call and nothing after it: the shadow `rgb(0 0 0 / 5%) 0 1px 2px` begins like a colour too. */
const isPaintCall = (value) => {
  if (!/^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i.test(value)) return false
  let depth = 0
  for (let i = 0; i < value.length; i++) if (value[i] === '(') depth++
  else if (value[i] === ')' && !--depth) return i === value.length - 1
  return false
}
/**
 * The colours that the stylesheets of a site name themselves, `--accent: #aa3bff` for all of it, where no Tailwind has names for them. They go by the same words, and are said in CSS as `var(--accent)`.
 * @param {string[]} files
 * @param {(file: string) => string} text
 * @returns {Record<string, string>}
 */
export function colorsNamed(files, text) {
  const said = new Map()
  /** What stands behind other ones, in whichever theme. */
  const under = new Set()
  for (const file of files) for (const { way, value } of valuesIn(file, text(file)).all) {
    if (way.length > 1 && way.slice(0, -1).every(isForAll) && !said.has(way.at(-1))) said.set(way.at(-1), value)
    for (const [, prop] of value.matchAll(/var\(\s*(--[\w-]+)/g)) under.add(prop)
  }
  const isOne = (value, left = 5) => {
    const [, near] = value.match(/^var\(\s*(--[\w-]+)\s*(?:,[^]*)?\)$/) ?? []
    return near ? left > 0 && said.has(near) && isOne(said.get(near), left - 1) : /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value) || WORDS.has(value.toLowerCase()) || isPaintCall(value)
  }
  const all = [...said].flatMap(([prop, value]) => (isOne(value) ? [prop] : []))
  // Those that lead to others say what a colour is for, and these others only which one it is.
  return Object.fromEntries([...all.filter((prop) => !under.has(prop)), ...all.filter((prop) => under.has(prop))].flatMap((prop) => {
    const plain = prop.replace(/^--color-/, '--')
    const name = (plain !== prop && all.includes(plain) ? prop : plain).slice(2)
    // `text-base` is a size, whatever `--base` is.
    const isColor = /^[a-z][\w-]*$/i.test(name) && propertyOf(`text-${name}`) === 'color' && propertyOf(`bg-${name}`) === 'bg' && propertyOf(`border-${name}`) === 'borderColor'
    return isColor ? [[name, `var(${prop})`]] : []
  }))
}

/** Words that say what a theme is, and not those that only have such a one in them: `.highlight`, `.lightbox`, `.darken`. */
export const DARK = /dark(?!en)/i
export const LIGHT = /(?<!high|spot|flash|sun|moon|day|star|head|back|twi)light(?!box|house|weight|ning|en)/i

/** What a theme is called, by where it stands: `.dark`, `[data-theme="sea"]` or `const payTheme`. Nothing for the usual one. */
function themeName(scopes) {
  const text = scopes.flatMap((scope) => scope.split(/\s*,\s*/).filter((one) => !ROOT.test(one)).slice(0, 1)).join(' ')
  if (DARK.test(text)) return 'dark'
  if (LIGHT.test(text)) return 'light'
  return text.replace(/^html/, '').replace(/(data-)?(themes?|mode|scheme|colou?rs?|palette|tokens|vars|semantic)/gi, '').replace(/[^\p{L}\d]+/gu, ' ').trim().toLowerCase()
}

/** What they stand in besides a theme, called in the same way: `.card` of `.dark .card`. Nothing where that is all of the site. */
const blockIn = (scopes) =>
  themeName(scopes.filter((scope) => !scope.startsWith('@')).flatMap((scope) => scope.split(/\s*,\s*/)[0].split(/[\s>+~]+/)).filter((one) => !/dark|light|theme|mode|scheme|system|auto|root|html|body|data-/i.test(one)))

/**
 * Where a value of the skin is written.
 * @typedef {{ file: string, way: string[], value: string }} Place
 * @typedef {Place & { name: string, was?: string }} Raw a colour that others point at by its name
 * @typedef {{ at: Place[], color: string, of?: string, was?: string, isMade?: boolean, free?: { file: string, way: string[] } }} Value `color` as CSS or as the numbers of it, and `of` is the name of the raw one that it points at.
 *   A colour that Flutter makes itself `isMade`, only the page knows it, and `at` is where another one would be written. Where the code has said one instead, `free` is the place of that
 * @typedef {{ name: string, prop: string, within: string | null, values: Record<string, Value>, isConst?: boolean }} Token `prop` is the custom property that the page has it from, `values` are by theme. One that `isConst` is not of the theme: the code of an app has a name for it, `AppColors.brand`
 * @typedef {{ themes: { id: string, name: string }[], colors: Token[], raw: Raw[], corners: (Place & { name: string, prop: string | null, theme: string, was?: string })[] }} Skin
 *   `was` is what the files on the disk say there, when that is something else
 */

/**
 * @param {Record<string, string>} colors the names that classes use, with the CSS behind each of them
 * @param {{ files: string[], text(file: string): string, stock?: Map<string, string> }} project files that may say something about it, and the custom properties that Tailwind has of its own
 * @returns {Skin}
 */
export function readSkin(colors, { files, text, stock = new Map() }) {
  const wanted = carriers(colors)
  const spots = files.flatMap((file) => {
    const { all, from } = valuesIn(file, text(file))
    return all.map(({ way, value }) => ({ file, way, value, table: `${file}\n${way.slice(0, -1).join('\n')}`, isStyle: isStyled(file), from }))
  })
  const tables = new Map()
  for (const spot of spots) tables.set(spot.table, (tables.get(spot.table) ?? new Map()).set(spot.way.at(-1), spot))
  const propOf = ({ isStyle, way }) => (isStyle ? way.at(-1) : `--${way.at(-1)}`)
  const isWanted = (spot) => wanted.has(propOf(spot))

  // One that takes the rest from a theme is a theme too.
  const mine = [...tables.values()].filter((table) => {
    const [first] = table.values()
    const count = [...table.values()].filter(isWanted).length
    return first.isStyle ? count > 0 : count >= leastOf(wanted)
  })
  const named = new Set(mine.flatMap((table) => [...table.values()].slice(0, 1).filter((s) => !s.isStyle).map((s) => s.way.at(-2))))
  for (const table of tables.values()) {
    const [first] = table.values()
    if (!mine.includes(table) && !first.isStyle && first.from.get(first.way.slice(0, -1).join('\n'))?.some((name) => named.has(name)) && [...table.values()].some(isWanted)) mine.push(table)
  }
  // What the stylesheets say goes before what some code says: that is where the page has it from.
  const inStyle = mine.filter((table) => [...table.values()][0].isStyle)
  const used = inStyle.flatMap((table) => [...table.values()].filter(isWanted)).length >= Math.min(2, wanted.size) ? inStyle : mine.filter((table) => !inStyle.includes(table))

  const scopesOf = (table) => [...table.values()][0].way.slice(0, -1)
  const saidIn = (table) => [...table.values()].filter(isWanted).map(propOf)
  const names = new Set(used.map((table) => themeName(scopesOf(table))))
  // A block that says a colour or two for itself is no theme.
  const least = Math.max(3, new Set(used.flatMap(saidIn)).size / 5)
  /** Nor is it the dark theme of the site when it does so where that is dark: `@media (prefers-color-scheme: dark) { .card { --back: #222 } }`. */
  const idOf = (table) => {
    const id = themeName(scopesOf(table))
    const block = names.has('') && ['dark', 'light'].includes(id) ? blockIn(scopesOf(table)) : ''
    return block && (names.has(block) || saidIn(table).length < least) ? `${block} ${id}` : id
  }
  const byTheme = new Map()
  for (const table of used) {
    const id = idOf(table)
    byTheme.set(id, [...(byTheme.get(id) ?? []), table])
  }
  /** The colour that goes by this name in the code: one of the same file goes first. */
  const rawIn = ({ file }, name) => {
    const all = [...tables.values()].filter((table) => isColor(table.get(name)?.value ?? '') && !table.get(name).isStyle).map((table) => table.get(name))
    return all.find((raw) => raw.file === file) ?? all[0]
  }
  const plain = ({ file, way, value }) => ({ file, way, value })
  const raw = new Map()
  /** The colour behind a value: its own, or the one that it points at. */
  const seen = (spot, theme, left = 5) => {
    if (isColor(spot.value) || (spot.isStyle && /^[a-z]+$/i.test(spot.value))) return { color: spot.value }
    const near = spot.isStyle ? pointsAt(spot.value)?.prop : spot.value
    if (!near || !left) return null
    const own = (id) => (byTheme.get(id) ?? []).findLast((table) => table.has(near))?.get(near)
    const goal = spot.isStyle ? (own(theme) ?? own('') ?? spots.findLast((s) => s.isStyle && s.way.at(-1) === near)) : rawIn(spot, near)
    if (!goal && spot.isStyle && isColor(stock.get(near) ?? '')) return { color: stock.get(near), of: near }
    if (!goal || goal === spot) return null
    const found = seen(goal, theme, left - 1)
    if (!found) return null
    // One that has a name of its own in the site is no raw one.
    if (!found.of && !isWanted(goal)) raw.set(near, goal)
    return { color: found.color, of: found.of ?? near }
  }

  const tokens = new Map([...wanted].map(([prop, { name, within }]) => [prop, { name, prop, within, values: {} }]))
  for (const [id, all] of byTheme) for (const table of all) for (const spot of table.values()) {
    const token = isWanted(spot) && tokens.get(propOf(spot))
    const found = token && seen(spot, id)
    if (!found) continue
    const before = token.values[id]
    // One theme may stand in two places: for those who have chosen it, and for those whose computer has.
    token.values[id] = { ...found, at: [...(before?.at ?? []), plain(spot)] }
  }
  const list = [...tokens.values()].filter(({ values }) => Object.keys(values).length)
  const isTheme = (id) => ['', 'dark', 'light'].includes(id) || list.filter(({ values }) => values[id]).length >= Math.max(3, list.length / 5)
  const ids = [...byTheme.keys()].filter((id) => isTheme(id) && list.some(({ values }) => values[id]))
  for (const { values } of list) for (const id of Object.keys(values)) if (!ids.includes(id)) delete values[id]
  const usual = ids.includes('light') === ids.includes('dark') ? (ids.length > 1 ? 'Обычная' : '') : ids.includes('dark') ? 'Светлая' : 'Тёмная'
  const NAMES = { '': usual, light: 'Светлая', dark: 'Тёмная' }

  // The others that stand beside the raw colours are there to be pointed at too.
  for (const spot of [...raw.values()]) for (const [name, other] of tables.get(spot.table)) if (!isWanted(other) && isColor(other.value)) raw.set(name, other)
  const homes = new Set([...raw.values(), ...used.flatMap((table) => [...table.values()])].map(({ file }) => file))
  const corners = spots.flatMap((spot) => {
    if (!homes.has(spot.file) || !/^-?[\d.]+(px|rem)?$/.test(spot.value)) return []
    const name = spot.way.at(-1)
    if (spot.isStyle ? !/^--radius\b/.test(name) : !/radi|corner|round/i.test(spot.way.at(-2) ?? '')) return []
    const id = themeName(spot.way.slice(0, -1))
    return [{ ...plain(spot), name: spot.isStyle ? name.slice(9) : name, prop: spot.isStyle ? name : null, theme: spot.isStyle ? id : '' }]
  })
  return {
    themes: ids.map((id) => ({ id, name: NAMES[id] ?? id })),
    colors: list.filter(({ values }) => Object.keys(values).length),
    // In the order of the code, whichever of them is in use now.
    raw: spots.filter((spot) => raw.get(spot.way.at(-1)) === spot).map((spot) => ({ ...plain(spot), name: spot.way.at(-1) })),
    corners,
  }
}

/**
 * How a theme says a colour when it goes by the names of a palette: by the name of the same one there, or of a new one that has to come after the old one.
 * @param {Raw[]} raws
 * @param {string} name the one that it has now
 * @returns {{ name: string, file?: string, way?: string[], beside?: string } | null}
 */
export function rawFor(raws, name, color) {
  const now = raws.find((raw) => raw.name === name)
  if (!now) return null
  const palette = raws.filter((raw) => raw.file === now.file && isSameWay(raw.way.slice(0, -1), now.way.slice(0, -1)))
  const same = palette.find((raw) => sameColor(raw.value, color))
  if (same) return { name: same.name }
  const next = nameFor(color, palette.map((raw) => raw.name))
  return { name: next, file: now.file, way: [...now.way.slice(0, -1), next], beside: name }
}

/** The skin with what it was before the drafts beside all that is something else now. */
export function besideOld(skin, old) {
  const near = (list, one) => list.find(({ file, way }) => file === one.file && isSameWay(way, one.way))
  const told = (was, is) => (was !== undefined && was !== is ? { was } : null)
  const since = (list) => (one) => ({ ...one, ...told(near(list, one)?.value, one.value) })
  return {
    ...skin,
    colors: skin.colors.map((token) => {
      const was = old.colors.find(({ prop }) => prop === token.prop)?.values ?? {}
      return { ...token, values: Object.fromEntries(Object.entries(token.values).map(([id, value]) => [id, { ...value, ...told(was[id]?.color, value.color) }])) }
    }),
    raw: skin.raw.map(since(old.raw)),
    corners: skin.corners.map(since(old.corners)),
  }
}
