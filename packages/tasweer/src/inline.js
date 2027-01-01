// The look that the code gives to a block in its own tag: `style={{ gap: 8 }}` or `style="gap: 8px"`. What it says there is read line by line, and another look is written into the same place.
import { setAttr } from './attrs.js'
import { langOf } from './dialect.js'
import { EditError } from './errors.js'
import { quoteOf } from './imports.js'
import { bare } from './nodes.js'
import { rulesIn, speaks, tell } from './sheets.js'

/** The same thing as CSS calls it, and as code does. A name of the project's own, `--gap`, has only one way to be written. */
const asCss = (name) => (name.startsWith('--') ? name : name.replace(/^ms(?=[A-Z])/, '-ms').replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`))
const asKey = (name) => (name.startsWith('--') ? name : name.replace(/^-(?=ms-)/, '').replace(/-(\w)/g, (_, letter) => letter.toUpperCase()))
/** Numbers that React does not take for pixels. */
const BARE = /^(--.*|opacity|z-index|flex|flex-(grow|shrink|positive|negative|order)|order|line-height|font-weight|zoom|scale|aspect-ratio|columns|column-count|grid-(area|row|column)|grid-(row|column)-(start|end|span)|(-webkit-)?line-clamp|tab-size|orphans|widows|animation-iteration-count|(fill|flood|stop|stroke)-opacity|stroke-(dasharray|dashoffset|miterlimit|width)|border-image-(outset|slice|width))$/

/** What a value is in CSS. Null for one that only the running page knows. */
function valueOf(name, value, isReact) {
  if (value.type === 'StringLiteral') return value.value
  if (value.type === 'TemplateLiteral' && !value.expressions.length) return value.quasis[0].value.cooked
  const isMinus = value.type === 'UnaryExpression' && value.operator === '-'
  const number = isMinus ? value.argument : value
  if (number.type !== 'NumericLiteral') return null
  const text = `${isMinus ? '-' : ''}${number.value}`
  return isReact && number.value && !BARE.test(name) ? `${text}px` : text
}

/**
 * One line of the look: `own` is how the code writes it, with the value in the places of `at`, `lead` what stands before it, and `remark` what is said of it behind the comma.
 * @typedef {{ name: string, value: string | null, own: string, at: [number, number], lead: string, remark: string, isNumber?: boolean, isDashed?: boolean, isShort?: boolean }} Line `value` is null where only the running page knows it, and with `isShort` one word is the name as well as the value
 * @typedef {{ lines: Line[], isEnded: boolean, rest: string, start: number, end: number, sign: ',' | ';', isReact?: boolean, isInTag: boolean, quote: string, isDashed?: boolean, attr: object }} Style
 *   `isEnded` when the last line has its comma too, `rest` is what stands after that, `isInTag` when all of it stands between the quotes of an attribute, and `quote` stands around words in it
 */

/** What may stand between two lines: the sign that ends the first, what is said of that one behind it, and all the rest, which is about the next. */
const BETWEEN = {
  ',': /^((?:\s|\/\*[^]*?\*\/|\/\/[^\n]*\n)*),([ \t]*(?:\/\/[^\n]*|\/\*[^\n]*?\*\/)(?=[ \t]*\n))?([^]*)$/,
  ';': /^(\s*);([ \t]*\/\*[^\n]*?\*\/(?=[ \t]*\n))?([^]*)$/,
}
/** Nothing ends the last one, and it may have a remark all the same. */
const AFTER = /^((?:[ \t]*\/\*[^\n]*?\*\/(?![ \t]*\n))*)([ \t]*(?:\/\/[^\n]*|\/\*[^\n]*?\*\/)(?=[ \t]*\n))?([^]*)$/

/** Puts what stands between the lines to what it is about. The lines come with their places in the text. */
function linesIn(text, sign, places) {
  const lines = []
  let [isEnded, from] = [false, 0]
  /** What stands between two lines, or after the last one. */
  const next = (between) => {
    const last = lines.at(-1)
    if (!last) return between
    const ended = between.match(BETWEEN[sign])
    const [, own, remark = '', rest] = ended ?? between.match(AFTER)
    Object.assign(last, { own: last.own + own, remark })
    isEnded = Boolean(ended)
    return rest
  }
  for (const { start, end, ...line } of places) {
    const lead = next(text.slice(from, start))
    lines.push({ ...line, own: text.slice(start, end), lead, remark: '' })
    from = end
  }
  isEnded = false
  return { lines, rest: next(text.slice(from)), isEnded }
}

/** The lines of an object of the code. `about` tells what else there is to know of one, by its name and its value. */
export function ofLines(code, object, about) {
  const from = object.start + 1
  const places = object.properties.map((one) => {
    const at = { start: one.start - from, end: one.end - from }
    const key = one.type === 'ObjectProperty' && !one.computed ? String(one.key.name ?? one.key.value) : null
    // Nobody knows what `...more` says.
    if (key === null) return { ...at, name: '', value: null }
    const said = bare(one.value)
    return { ...at, at: [said.start - one.start, said.end - one.start], ...(one.shorthand && { isShort: true }), ...about(key, said) }
  })
  return { ...linesIn(code.slice(from, object.end - 1), ',', places), start: from, end: object.end - 1, sign: ',' }
}

/** `{ gap: 8, ...more }` in the code. @returns {Style} */
function ofObject(mod, attr, object) {
  const { code } = mod
  const isReact = langOf(mod) === 'jsx'
  const around = code[attr.value.start]
  const style = ofLines(code, object, (key, said) => {
    const name = asCss(key)
    return { name, value: valueOf(name, said, isReact), isNumber: said.type !== 'StringLiteral', isDashed: key.includes('-') && !key.startsWith('--') }
  })
  const text = code.slice(style.start, style.end)
  const quote = { '"': "'", "'": '"' }[around] ?? text.match(/["']/)?.[0] ?? quoteOf(mod)
  return { ...style, isReact, isInTag: /["']/.test(around), quote, isDashed: style.lines.length ? style.lines.some((one) => one.isDashed) : langOf(mod) === 'angular', attr }
}

/** `gap: 8px; color: red` between the quotes of a tag. @returns {Style | null} */
function ofText({ code }, attr) {
  const [start, end] = [attr.value.start + 1, attr.value.end - 1]
  const quote = code[start - 1]
  const text = code.slice(start, end)
  // A letter that is written as `&quot;` has another place there than in the page.
  if (!/["']/.test(quote) || text.includes('&')) return null
  const says = rulesIn('style.css', `a{${text}}`)[0]?.says ?? []
  const places = says.map(({ name, value, start, end, from, to }) => ({ name, value, at: [start - from, end - from], start: from - 2, end: from - 2 + text.slice(from - 2, to - 2).replace(/\s*;$/, '').length }))
  return { ...linesIn(text, ';', places), start, end, sign: ';', isInTag: true, quote: quote === '"' ? "'" : '"', attr }
}

/** All that a tag says of its look itself. Vue may have two of them in one tag, and the one with code wins there. @returns {Style[] | null} null when some of it cannot be read */
function stylesOf(mod, { node }) {
  if (node.isHost) return null
  const attrs = node.openingElement.attributes.filter((one) => one.type === 'JSXAttribute' && one.name.name === 'style')
  const all = attrs.map((attr) => {
    if (attr.value?.type === 'StringLiteral') return ofText(mod, attr)
    const said = attr.value?.type === 'JSXExpressionContainer' ? bare(attr.value.expression) : null
    return said?.type === 'ObjectExpression' ? ofObject(mod, attr, said) : null
  })
  return all.includes(null) ? null : all.toSorted((a, b) => (a.sign === ';' ? 0 : 1) - (b.sign === ';' ? 0 : 1))
}

/** What the tag of a block says of its look, by the names of CSS: null for a value that only the running page knows. Null when nobody but the code can tell, and nothing for a tag without any. */
export function saidInTag(mod, element) {
  if (!element.node.openingElement?.attributes.some((one) => one.type === 'JSXAttribute' && one.name.name === 'style')) return undefined
  const styles = stylesOf(mod, element)
  return styles && Object.fromEntries(styles.flatMap(({ lines }) => lines.flatMap(({ name, value }) => (name ? [[name, value]] : []))))
}

/** One size, and not several of them, which cannot be said by a number anyway. */
const isSize = ({ value }) => /^-?[\d.]+(px|r?em|%|v[wh]|ch)$/.test(value ?? '')

/** A value the way the code around it is written: React has numbers for pixels. */
function put({ isReact, isInTag, quote, sign, lines }, name, value, was) {
  // The sign that ends the attribute cannot stand in it.
  const words = isInTag ? value.replaceAll(quote === "'" ? '"' : "'", quote) : value
  if (sign === ';') return words
  const [, digits, unit] = value.match(/^(-?\d*\.?\d+)(px)?$/) ?? []
  const isNumber = digits && isReact && (BARE.test(name) ? !unit : unit || Number(digits) === 0)
  const sizes = lines.filter(isSize)
  if (isNumber && (was ? was.isNumber : !unit || !sizes.length || sizes.some((one) => one.isNumber))) return String(Number(digits))
  return `${quote}${words.replace(/\\/g, '\\\\').replaceAll(quote, `\\${quote}`)}${quote}`
}

/** The same style with other lines, or nothing when it says nothing any more. Any of `more` may come with a line to stand behind. One that `isReady` has names and values as they go into the code. */
export function changed(style, { puts, gone, more }) {
  const { lines, isEnded, rest, sign, quote, isDashed, isReady } = style
  const [first] = lines
  const last = lines.at(-1)
  const blank = (lead) => lead.match(/\s*$/)[0]
  const gap = (lines.length > 1 ? blank(last.lead) : first && /\n/.test(first.lead) ? blank(first.lead) : '') || ' '
  const keyOf = (name) => (sign === ';' || isReady ? name : isDashed || name.startsWith('--') ? `${quote}${name}${quote}` : asKey(name))
  const textOf = (name, value, was) => (isReady ? value : put(style, name, value, was))
  const made = ([name, value]) => ({ lead: gap, own: `${keyOf(name)}: ${textOf(name, value)}`, remark: '' })
  // What takes the place of something else stands there too.
  const place = lines.findLast((one) => gone.has(one))
  const fresh = more.filter(([, , after]) => !after || gone.has(after)).map(made)
  const kept = lines.flatMap((one) => {
    if (one === place && fresh.length) return [{ ...fresh[0], lead: one.lead }, ...fresh.slice(1)]
    if (gone.has(one)) return []
    return [puts.has(one) ? { ...one, own: one.own.slice(0, one.at[one.isShort ? 1 : 0]) + (one.isShort ? ': ' : '') + textOf(one.name, puts.get(one), one) + one.own.slice(one.at[1]) } : one, ...more.filter(([, , after]) => after === one).map(made)]
  })
  if (!place) kept.push(...fresh)
  if (!kept.length) return null
  const [before, after] = first ? [first.lead, rest] : sign === ';' ? ['', rest] : rest.trim() ? noted(rest) : [' ', ' ']
  kept[0] = { ...kept[0], lead: before }
  return kept.map(({ lead, own, remark }, i) => lead + own + (isEnded || i < kept.length - 1 ? sign : '') + remark).join('') + after
}
/** Where the first line goes that comes to a remark and nothing else: behind it, and on the next line if it takes all of its own. */
function noted(rest) {
  const [lead] = rest.match(/^\s*/)
  return [rest.trimEnd() + (/\/\/[^\n]*$/.test(rest.trimEnd()) && !lead.includes('\n') ? '\n' : lead || ' '), rest.match(/\s*$/)[0]]
}

/**
 * Another look in the tag of a block.
 * @param {import('./render.js').Draft} s
 * @param {Record<string, string | null>} css null for what it does not say any more
 * @param {Parameters<typeof tell>[2]} [marks] what is to be known of them
 */
export function putInTag(s, mod, element, css, marks) {
  const styles = stylesOf(mod, element)
  // What the code puts on a tag all at once may bring a style of its own.
  const isHere = element.node.openingElement?.attributes.every((one) => one.type === 'JSXAttribute')
  if (!styles || (!styles.length && !isHere)) throw new EditError('Вид этого элемента собирается в коде, здесь его не изменить.')
  if (!styles.length) {
    const isReact = langOf(mod) === 'jsx'
    const lines = Object.entries(css).filter(([, value]) => value !== null)
    const text = lines.length ? changed({ lines: [], rest: '', isReact, isInTag: !isReact, sign: isReact ? ',' : ';', quote: isReact ? quoteOf(mod) : "'" }, { puts: new Map(), gone: new Set(), more: lines }) : null
    return text === null ? undefined : setAttr(s, mod, element, 'style', isReact ? { code: `{${text}}` } : text)
  }
  const about = (style, name) => style.lines.filter((one) => one.name && speaks(one.name, name))
  const wanted = new Map()
  for (const [name, value] of Object.entries(css)) {
    const style = styles.findLast((one) => about(one, name).length) ?? styles[0]
    if (about(style, name).some((one) => one.value === null)) throw new EditError('Это значение вычисляется в коде, здесь его не изменить.')
    wanted.set(style, new Map([...(wanted.get(style) ?? []), [name, value]]))
  }
  for (const [style, lines] of wanted) {
    const text = changed(style, tell({ says: style.lines.filter((one) => one.value !== null) }, lines, marks))
    const { attr, start, end } = style
    if (text === null) s.remove(attr.start - mod.code.slice(0, attr.start).match(/\s*$/)[0].length, attr.end)
    else if (start < end) s.overwrite(start, end, text)
    else s.appendLeft(start, text)
  }
}
