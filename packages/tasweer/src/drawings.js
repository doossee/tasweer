// Drawings that are written in the code itself: a logo or an illustration as `<svg>`. A file of the person takes the place of
// one as code too, the way a person would write it there: without what the program that made the file has left in it.
import { createHash } from 'node:crypto'
import { EditError } from './errors.js'
import { iconOf, STAYS } from './icons.js'
import { addImports, quoteOf } from './imports.js'
import { indentAt, indented, step } from './layout.js'
import { freeNames, parts, renamed } from './names.js'
import { attrIn } from './dialect.js'
import { bare, isComment, MARK, parseSource, tagName } from './parse.js'
import { homesAt } from './reach.js'

/**
 * One shape of a drawing, or a group of them. Names are written as React has them.
 * @typedef {{ tag: string, attrs: Record<string, string | { code: string }>, style: Record<string, string>, children: Shape[] }} Shape
 */

const words = (text) => new Set(text.split(' '))
/** What is seen of a drawing. */
const SHAPES = words('path circle ellipse rect line polyline polygon use')
/** What holds shapes, or is there for them to be painted with. */
const HOLDERS = words('g defs symbol clipPath mask pattern marker linearGradient radialGradient stop filter')
const isEffect = (tag) => /^fe(?!Image$)[A-Z]/.test(tag)
/** Of these only the inside is used, by their names. */
const PARTS = { linearGradient: 'gradient', radialGradient: 'gradient', clipPath: 'clip', mask: 'mask', pattern: 'pattern', marker: 'marker', filter: 'filter', symbol: 'shape' }

/** How a shape is painted. The same in a style goes before it. */
const LOOKS = words('fill fillOpacity fillRule stroke strokeDasharray strokeDashoffset strokeLinecap strokeLinejoin strokeMiterlimit strokeOpacity strokeWidth opacity color clipPath clipRule mask filter stopColor stopOpacity floodColor floodOpacity lightingColor colorInterpolation colorInterpolationFilters markerStart markerMid markerEnd paintOrder shapeRendering vectorEffect visibility display overflow')
/** What React knows only as a style. */
const STYLES = words('maskType mixBlendMode isolation transformOrigin transformBox')
/** Words in a style that say nothing about shapes. */
const IDLE = /^(-|font|text|line-height|letter-|word-|writing-|white-space|enable-background|solid-|color-(rendering|profile)|image-rendering|cursor|direction|unicode-bidi|(baseline|dominant|alignment)-|glyph|kerning|shape-(inside|padding|margin|subtract)|inline-size|tab-size|pointer-events|marker$)/
/** Everything else that a shape may have. What is not here does nothing: names of layers, notes of a program. */
const FORMS = words('x y x1 y1 x2 y2 cx cy r rx ry fx fy fr width height d points pathLength transform viewBox preserveAspectRatio href gradientUnits gradientTransform spreadMethod offset clipPathUnits maskUnits maskContentUnits patternUnits patternContentUnits patternTransform markerWidth markerHeight markerUnits refX refY orient filterUnits primitiveUnits in in2 result stdDeviation type values mode operator k1 k2 k3 k4 dx dy azimuth elevation surfaceScale specularConstant specularExponent diffuseConstant limitingConeAngle pointsAtX pointsAtY pointsAtZ z kernelMatrix order divisor bias targetX targetY edgeMode preserveAlpha radius scale xChannelSelector yChannelSelector baseFrequency numOctaves seed stitchTiles tableValues slope intercept amplitude exponent')
/** A shape has these anyway, as long as nothing around it says otherwise. */
const USUAL = { fillOpacity: '1', fillRule: 'nonzero', strokeDasharray: 'none', strokeDashoffset: '0', strokeLinecap: 'butt', strokeLinejoin: 'miter', strokeMiterlimit: '4', strokeOpacity: '1', opacity: '1', clipPath: 'none', clipRule: 'nonzero', mask: 'none', filter: 'none', markerStart: 'none', markerMid: 'none', markerEnd: 'none', paintOrder: 'normal', visibility: 'visible', display: 'inline', overflow: 'visible', mixBlendMode: 'normal', isolation: 'auto' }
/** Nothing of these comes to a shape from around it. */
const ALONE = words('opacity clipPath mask filter display overflow mixBlendMode isolation')

/** More than this is no code to read, and stays a file. */
const MOST = 16_000

const camel = (name) => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
const neat = (text) => text.replace(/\s+/g, ' ').trim()
const REFERENCE = /url\(\s*["']?#([^"')\s]+)["']?\s*\)/g

/** `fill:#fff; stroke:none` */
const looksIn = (text) =>
  text.split(';').flatMap((one) => {
    const at = one.indexOf(':')
    return at < 0 ? [] : [[one.slice(0, at).trim().toLowerCase(), neat(one.slice(at + 1).replace(/!\s*important/i, ''))]]
  })

class More extends Error {}

/** Puts on a shape what a style says. */
function dress({ attrs, style }, looks) {
  for (const [name, value] of looks) {
    const own = camel(name)
    if (LOOKS.has(own)) attrs[own] = value
    else if (STYLES.has(own)) style[own] = value
    else if (!IDLE.test(name)) throw new More(name)
  }
}

/** The rules of a `<style>`, those that win last: `.cls-1,.cls-2{fill:#fff}`. */
function rulesIn(css) {
  const rules = []
  const rest = css.replace(/\/\*[\s\S]*?\*\/|<!\[CDATA\[|\]\]>/g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (_, names, looks) => {
    for (const name of names.split(',')) rules.push({ name: name.trim(), looks: looksIn(looks) })
    return ''
  })
  if (rest.trim() || rules.some(({ name }) => !/^[.#]?[\w-]+$/.test(name))) throw new More('style')
  const weight = ({ name }) => ['.', '#'].indexOf(name[0])
  return rules.sort((a, b) => weight(a) - weight(b))
}

/** A shape of a file with all that is in it. */
function shapeIn(node, rules, isWhole = false) {
  const tag = tagName(node.openingElement.name)
  // Notes of the program that made the file: `<sodipodi:namedview>`.
  if (tag.includes(':')) return []
  if (isWhole ? tag !== 'svg' : !SHAPES.has(tag) && !HOLDERS.has(tag) && !isEffect(tag)) throw new More(tag)
  const shape = { tag, attrs: {}, style: {}, children: [] }
  let [classes, inline] = [[], '']
  for (const attr of node.openingElement.attributes) {
    const value = neat(attr.value?.value ?? '')
    const name = camel(tagName(attr.name).replace(/^xlink:/, ''))
    if (name === 'class') classes = value.split(' ')
    else if (name === 'style') inline = value
    else if (STYLES.has(name)) shape.style[name] = value
    else if (name === 'id' || LOOKS.has(name) || FORMS.has(name)) shape.attrs[name] = value
  }
  const isMeant = ({ name }) => (name[0] === '.' ? classes.includes(name.slice(1)) : name[0] === '#' ? name.slice(1) === shape.attrs.id : name === tag)
  dress(shape, [...rules.filter(isMeant).flatMap((rule) => rule.looks), ...looksIn(inline)])
  shape.children = node.children.flatMap((child) => {
    if (child.type === 'JSXText') return []
    if (child.type !== 'JSXElement') throw new More(child.type)
    return shapeIn(child, rules)
  })
  // Only what is in the file itself goes with it.
  for (const [name, value] of Object.entries(shape.attrs)) if (/\bvar\(|url\((?!\s*["']?#)/.test(value) || (name === 'href' && value[0] !== '#')) throw new More(value)
  return [shape]
}

/** Every shape with those that hold it, from the outer one. */
function* all(shape, around = []) {
  yield [shape, around]
  for (const child of shape.children) yield* all(child, [...around, shape])
}
const namesIn = (value) => [...value.matchAll(REFERENCE)].map((m) => m[1])
const usedBy = ({ attrs }) => Object.entries(attrs).flatMap(([name, value]) => (name === 'href' ? [value.slice(1)] : name === 'id' ? [] : namesIn(value)))

/** Leaves of a drawing only what is seen of it. */
function pruned(root, [left, top, width, height]) {
  // A design program cuts a drawing at the edges of its frame, and so does the page.
  const isFrame = ({ tag, children: [one, ...rest] }) => {
    const { x = '0', y = '0', width: w, height: h, ...more } = one?.attrs ?? {}
    return tag === 'clipPath' && one?.tag === 'rect' && !rest.length && Number(x) === left && Number(y) === top && Number(w) === width && Number(h) === height && !more.transform && !more.rx
  }
  const frames = [...all(root)].filter(([shape]) => isFrame(shape)).map(([shape]) => shape.attrs.id)
  for (const { attrs } of root.children) if (!attrs.transform && frames.includes(namesIn(attrs.clipPath ?? '')[0])) delete attrs.clipPath
  // Nobody sees a line without a colour, however wide it is.
  const isLined = [...all(root)].some(([{ attrs }]) => attrs.stroke && attrs.stroke !== 'none')
  for (const [shape, around] of all(root)) {
    for (const [from, name] of [...Object.keys(shape.attrs).map((name) => [shape.attrs, name]), ...Object.keys(shape.style).map((name) => [shape.style, name])]) {
      const isSaid = !ALONE.has(name) && around.some(({ attrs }) => name in attrs)
      const isIdle = (!isLined && /^stroke/.test(name)) || (name === 'clipRule' && !around.some(({ tag }) => tag === 'clipPath'))
      if (isIdle || (from[name] === USUAL[name] && !isSaid)) delete from[name]
    }
  }
  for (let count = Infinity; ; ) {
    const shapes = [...all(root)]
    if (shapes.length === count) break
    count = shapes.length
    const used = new Set(shapes.flatMap(([shape]) => usedBy(shape)))
    const isNeeded = (shape) => used.has(shape.attrs.id) || shape.children.some(isNeeded)
    const clean = (shape) => {
      if (!used.has(shape.attrs.id)) delete shape.attrs.id
      shape.children = shape.children.flatMap((child) => {
        if ((child.tag in PARTS || shape.tag === 'defs') && !isNeeded(child)) return []
        clean(child)
        if ((child.tag === 'g' || child.tag === 'defs') && !child.children.length) return []
        // A group that only holds its shapes together says nothing.
        return child.tag === 'g' && !Object.keys({ ...child.attrs, ...child.style }).length ? child.children : [child]
      })
    }
    clean(root)
  }
}

/**
 * An SVG file as it is drawn. Null when there is more in it than shapes: a photo, words that need their font, something that moves.
 * @returns {{ root: Shape, box: number[] } | null} `box` is its place and its size
 */
export function readSvg(text) {
  const styles = []
  const bare = text
    .replace(/^\uFEFF/, '')
    .replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?[^>]*>/i, '')
    .replace(/<(title|desc|metadata)\b[^>]*?(\/>|>[\s\S]*?<\/\1>)/gi, '')
    .replace(/<style\b[^>]*?(?:\/>|>([\s\S]*?)<\/style>)/gi, (_, css = '') => (styles.push(css), ''))
    .trim()
  if (bare.length > MOST * 4) return null
  try {
    const [root] = shapeIn(parseSource(`(${bare})`).program.body[0].expression, rulesIn(styles.join('\n')), true)
    const { viewBox, width, height, x: _x, y: _y, id: _id, preserveAspectRatio, ...looks } = root.attrs
    const box = (viewBox ?? `0 0 ${parseFloat(width)} ${parseFloat(height)}`).split(/[\s,]+/).map(Number)
    if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) return null
    // Some looks of the whole drawing would not get along with those that it has on the page.
    if (Object.keys(root.style).length || ['transform', 'clipPath', 'mask', 'filter', 'display'].some((name) => looks[name])) return null
    root.attrs = { viewBox: box.join(' '), ...(preserveAspectRatio && !/^xMidYMid( meet)?$/.test(preserveAspectRatio) && { preserveAspectRatio }), ...looks }
    pruned(root, box)
    const shapes = [...all(root)].map(([shape]) => shape)
    const isWhole = shapes.flatMap(usedBy).every((id) => shapes.some(({ attrs }) => attrs.id === id))
    return isWhole && shapes.some(({ tag }) => SHAPES.has(tag)) ? { root, box } : null
  } catch (error) {
    if (error instanceof More || error instanceof SyntaxError) return null
    throw error
  }
}

/** Gives the parts of a drawing names of their own on the page, where others may have such parts too: `logo-gradient`. */
function nameParts(root, name, isTaken) {
  const names = new Map()
  for (const [{ tag, attrs }] of all(root)) {
    if (!attrs.id) continue
    const plain = `${name}-${PARTS[tag] ?? 'shape'}`
    let own = plain
    for (let n = 2; isTaken(own) || [...names.values()].includes(own); n++) own = `${plain}-${n}`
    names.set(attrs.id, own)
  }
  for (const [{ attrs }] of all(root)) {
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'id') attrs.id = names.get(value)
      else if (key === 'href') attrs.href = `#${names.get(value.slice(1)) ?? value.slice(1)}`
      else attrs[key] = value.replace(REFERENCE, (_, id) => `url(#${names.get(id) ?? id})`)
    }
  }
}

const isCode = (value) => typeof value === 'object'
/** A colour by its shares of red, green and blue. Null for one that lets something through, or goes by a name that is no grey. */
function sharesOf(color) {
  const known = { black: '#000', white: '#fff' }[color.toLowerCase()] ?? color
  const [, short, long] = known.match(/^#(?:([\da-f]{3})|([\da-f]{6}))$/i) ?? []
  if (short || long) return (long ?? short.replace(/./g, '$&$&')).match(/../g).map((part) => parseInt(part, 16))
  return known.match(/^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/i)?.slice(1).map(Number) ?? null
}
const AROUND = 'currentColor'
const isAround = (color) => !isCode(color) && color.toLowerCase() === AROUND.toLowerCase()
/** What tells a colour from another, however they are written. */
const keyOf = (color) => (isCode(color) ? `{${color.code}}` : isAround(color) ? AROUND : (sharesOf(color)?.join() ?? color))
/** Black, white and what is between them, with a hint of a colour at most. A drawing in one of these can take the colour of the words around it. */
const isPlain = (color) => {
  const shares = isCode(color) ? null : sharesOf(color)
  return isAround(color) || (Boolean(shares) && Math.max(...shares) - Math.min(...shares) <= 40)
}
const BLACK = 'black'
const isSeen = (tag) => SHAPES.has(tag) || tag === 'text'
/** Nothing in these is seen in its own colours. */
const isMeans = ({ tag }) => /^(mask|clipPath|filter)$/.test(tag)

/**
 * The colours that a drawing is seen in, each with the places that say it. `on` is what the styles of the page say of the whole drawing: they go before its tag.
 * @returns {Map<string, { value: string | { code: string }, name: string, shape: Shape | null }[]>} `shape` is null for black that nobody asked for, and for what a style says
 */
function colorsIn(root, on = {}) {
  const colors = new Map()
  const see = (one) => {
    const key = keyOf(one.value)
    if (!/^(none|transparent)$/.test(key)) colors.set(key, [...(colors.get(key) ?? []), one])
  }
  const visit = (shape, from) => {
    const { tag, attrs } = shape
    if (isMeans(shape)) return
    const next = { ...from }
    for (const name of ['fill', 'stroke']) if (name in attrs && !(shape === root && on[name])) next[name] = { value: attrs[name], name, shape }
    if (tag === 'stop' || tag === 'image') colors.set(tag, [])
    if (isSeen(tag)) for (const name of tag === 'line' ? ['stroke'] : ['fill', 'stroke']) see(next[name])
    for (const child of shape.children) visit(child, next)
  }
  visit(root, { fill: { value: on.fill ?? BLACK, name: 'fill', shape: null }, stroke: { value: on.stroke ?? 'none', name: 'stroke', shape: null } })
  return colors
}

/**
 * Paints a new drawing the way the old one was, as far as that is not up to the file: where the old one had the colour of the words
 * around it, or one that comes with a setting, a plain black or white one gets it too. One with colours of its own keeps them.
 * @param {Shape} root
 * @param {Shape | null} old null for an icon of a set: these always take the colour around them
 * @param {{ fill?: string, stroke?: string }} on what the styles of the page say of the old one
 */
function paint(root, old, on) {
  const [was, now] = [old ? colorsIn(old, on) : new Map([[AROUND, [{ value: AROUND }]]]), colorsIn(root)]
  const only = (colors) => (colors.size === 1 ? [...colors.values()][0] : [])
  const places = only(now).every(({ value }) => isPlain(value)) ? only(now) : []
  const [from] = only(was)
  /** A class paints the old one: `fill-primary`. It does the same to whatever says no colour itself. */
  const byStyle = from && from.shape === null && on[from.name] && !isAround(from.value)
  if (from && !byStyle && (isCode(from.value) || isAround(from.value))) for (const { name, shape } of places) (shape ?? root).attrs[name] = from.value
  const isBare = byStyle && from.name === 'fill' && places.length > 0 && places.every(({ name }) => name === 'fill') && ![...all(root)].some(([shape]) => shape !== root && shape.children.length && !isMeans(shape) && 'fill' in shape.attrs)
  if (isBare) for (const { shape } of places) if (shape) delete shape.attrs.fill
  // What the file says for all of its shapes has to stand closer to them than the styles of the page.
  const own = { fill: root.attrs.fill ?? BLACK, stroke: root.attrs.stroke ?? 'none' }
  const leaves = [...all(root)].filter(([shape, around]) => isSeen(shape.tag) && !around.some(isMeans))
  const told = ['fill', 'stroke'].filter((name) => on[name] && !(name === 'fill' && isBare) && on[name] !== own[name] && leaves.some(([shape, around]) => ![shape, ...around.slice(1)].some(({ attrs }) => name in attrs)))
  if (told.length) root.children = [{ tag: 'g', attrs: Object.fromEntries(told.map((name) => [name, own[name]])), style: {}, children: root.children }]
  for (const name of ['fill', 'stroke']) if (told.includes(name) || (name === 'fill' && isBare)) delete root.attrs[name]
}

/** What each of the shapes says for itself the whole drawing says once, the way a person would write it. What the styles of the page say goes before that, so there it stays with the shapes. */
function gather(root, on) {
  const drawn = [...all(root)].filter(([{ tag }, around]) => isSeen(tag) && !around.some(({ tag }) => tag === 'clipPath'))
  const [[first]] = drawn
  const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  for (const [name, value] of drawn.length > 1 ? Object.entries(first.attrs) : []) {
    const isAll = drawn.every(([{ attrs }, [, ...groups]]) => isSame(attrs[name], value) && !groups.some(({ attrs }) => name in attrs))
    if (!/^(fill|stroke)/.test(name) || on[name] || !isAll) continue
    for (const [{ attrs }] of drawn) delete attrs[name]
    root.attrs[name] = value
  }
}

/**
 * An SVG file that takes the colour of the words around it where the one before did. It is changed in nothing else.
 * @param {string} text
 * @param {string} old the file that it takes the place of
 * @param {{ fill?: string, stroke?: string }} [on] what the styles of the page say of the old one
 * @returns {string | null} null when it has colours of its own, or when the old one had
 */
export function inColorAround(text, old, on) {
  const only = (file, on) => {
    const svg = readSvg(file)
    const colors = svg ? [...colorsIn(svg.root, on)] : []
    return colors.length === 1 ? { key: colors[0][0], places: colors[0][1] } : null
  }
  const [was, now] = [only(old, on), only(text)]
  // In a mask black and white have another meaning.
  if (was?.key !== AROUND || !now?.places.every(({ value }) => isPlain(value) && !isAround(value)) || /<mask\b/i.test(text)) return null
  const said = text.replace(/(?<![\w-])((?:fill|stroke)\s*[:=]\s*["']?\s*)([^"';}]+)/g, (whole, name, value) => (keyOf(neat(value)) === now.key ? name + AROUND : whole))
  const painted = now.places.some(({ shape }) => !shape) ? said.replace(/<svg\b/i, `$& fill="${AROUND}"`) : said
  return only(painted)?.key === AROUND ? painted : null
}

const attrText = (name, value) => (isCode(value) ? `${name}={${value.code}}` : /["&\\]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`)
/** Lines are no longer than most projects have them. */
const WIDTH = 80
/** A tag with its attributes, each on a line of its own where one is not enough for them. */
function tagText(tag, attrs, end, { unit, margin }) {
  const line = [tag, ...attrs].join(' ') + (end === '/>' ? ' />' : end)
  return attrs.length < 2 || margin + line.length + 1 <= WIDTH ? `<${line}` : `<${tag}\n${attrs.map((attr) => `${unit}${attr}\n`).join('')}${end}`
}
const deeper = (text, unit) => text.split('\n').map((line) => unit + line).join('\n')
/** The code of a shape with its first line at the margin. */
function codeOf({ tag, attrs, style, children }, look) {
  const styles = Object.entries(style).map(([name, value]) => `${name}: ${look.quote}${value.replace(/["'\\]/g, '')}${look.quote}`)
  const said = [...Object.entries(attrs).map(([name, value]) => attrText(name, value)), ...(styles.length ? [`style={{ ${styles.join(', ')} }}`] : [])]
  if (!children.length) return tagText(tag, said, '/>', look)
  const inner = { ...look, margin: look.margin + 2 }
  return `${tagText(tag, said, '>', look)}\n${children.map((child) => `${deeper(codeOf(child, inner), look.unit)}\n`).join('')}</${tag}>`
}

/**
 * The code of a drawing from a file that takes the place of another one. Null when it is too long for a person to read.
 * @param {{ root: Shape }} svg
 * @param {{ mod: object, element: object, old: Shape | null, on?: { fill?: string, stroke?: string, strokeWidth?: string }, name: string, isTaken: (id: string) => boolean, attrs?: Record<string, string | number | boolean> }} about
 *   `old` and `on` tell how the old one is painted, `name` is what the parts of the new one are called after, and `attrs` are what its tag says besides the file
 * @returns {string | null}
 */
export function drawnFrom({ root }, { mod, element, old, on = {}, name, isTaken, attrs = {} }) {
  nameParts(root, name, isTaken)
  paint(root, old, on)
  gather(root, on)
  root.attrs = { ...Object.fromEntries(Object.entries(attrs).map(([name, value]) => [name, String(value)])), ...root.attrs }
  const code = codeOf(root, { unit: step(mod.code), margin: indentAt(mod.code, element.node.start).replace(/\t/g, '  ').length, quote: quoteOf(mod.code) })
  return code.length > MOST ? null : code
}

/** Whether a piece of code always says the same: words, numbers, and what the file imports. */
function isFixed(mod, given) {
  const node = bare(given)
  const each = (nodes) => nodes.every((one) => isFixed(mod, one))
  switch (node?.type) {
    case undefined: case 'StringLiteral': case 'NumericLiteral': case 'BooleanLiteral':
      return true
    case 'Identifier':
      return mod.imports.some((i) => i.local === node.name)
    case 'JSXExpressionContainer':
      return isFixed(mod, node.expression)
    case 'UnaryExpression':
      return isFixed(mod, node.argument)
    case 'MemberExpression':
      return node.object.type === 'MetaProperty' || isFixed(mod, node.object)
    case 'TemplateLiteral':
      return each(node.expressions)
    case 'ObjectExpression':
      return node.properties.every((p) => p.type === 'ObjectProperty' && !p.computed && isFixed(mod, p.value))
  }
  return false
}

/** What an attribute says, when that is nothing but words. */
function plainOf(value) {
  const node = bare(value?.type === 'JSXExpressionContainer' ? value.expression : value)
  return node?.type === 'StringLiteral' ? node.value : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : ''
}
const attributesOf = (node) => node.openingElement.attributes.filter((a) => a.type === 'JSXAttribute' && a.name.name !== MARK)
const isTitle = (node) => node.type === 'JSXElement' && /^(title|desc)$/.test(tagName(node.openingElement.name))

/**
 * A drawing as the code writes it, the way the file of one is read. Null when the code works something of it out: a chart, a line for each
 * thing of a list, a colour that comes with a state. Its tag may say anything, since it is about the place too.
 * @returns {Shape | null}
 */
export function readCode(mod, whole) {
  const take = (node) => {
    const shape = { tag: tagName(node.openingElement.name), attrs: {}, style: {}, children: [] }
    if (!/^[a-z]\w*$/.test(shape.tag)) return null
    if (node !== whole && node.openingElement.attributes.some((a) => a.type !== 'JSXAttribute' || /^(on[A-Z]\w*|ref|key)$/.test(tagName(a.name)) || !isFixed(mod, a.value))) return null
    for (const { name: { name }, value } of attributesOf(node)) {
      const inner = bare(value?.type === 'JSXExpressionContainer' ? value.expression : value)
      if (LOOKS.has(name)) shape.attrs[name] = /^(String|Numeric)Literal$/.test(inner?.type) ? neat(String(inner.value)) : { code: mod.code.slice(inner.start, inner.end) }
      if (name === 'style' && inner.type === 'ObjectExpression') for (const { key, value } of inner.properties) if (LOOKS.has(key?.name) && value?.type === 'StringLiteral') shape.attrs[key.name] = value.value
      // Of the tag itself the page tells what its classes do.
      if (name === 'className' && node !== whole) for (const [, side, color] of plainOf(value).matchAll(/(?<!\S)(fill|stroke)-([a-z]\S*)/g)) shape.attrs[side] = color === 'current' ? AROUND : color
    }
    for (const child of node.children) {
      if (child.type === 'JSXText' || isComment(child) || isTitle(child)) continue
      const inner = child.type === 'JSXElement' ? take(child) : child.type === 'JSXExpressionContainer' && isFixed(mod, child) ? 'text' : null
      if (!inner) return null
      if (inner !== 'text') shape.children.push(inner)
    }
    return shape
  }
  const shape = take(whole)
  return shape && [...all(shape)].some(([{ tag }]) => isSeen(tag) || tag === 'image') ? shape : null
}

/** The import that makes a component of an SVG file: `import Logo from './logo.svg?react'`. */
export const fileOfTag = (mod, tag) => mod.imports.find((i) => i.local === tag && !i.typeOnly && /\.svg(\?.*)?$/i.test(i.source) && /^(default|ReactComponent)$/.test(i.imported)) ?? null

/** What puts a drawing on the page there: the `code` itself, the component of a `file`, or the `icon` of a set. Null for any other tag. */
export function kindOf(mod, { tag, node }) {
  if (tag === 'svg') return readCode(mod, node) ? 'code' : null
  return fileOfTag(mod, tag) ? 'file' : iconOf(mod, tag) ? 'icon' : null
}

const MARKS = new RegExp(` ${MARK}="[^"]*"`, 'g')
/** What gives way to another drawing. What its tag says about the place stays, and may change meanwhile. */
export function goneFrom(mod, { tag, node }) {
  if (tag !== 'svg') return tag
  const shapes = mod.code.slice(node.openingElement.end, node.closingElement?.start ?? node.openingElement.end)
  return `svg ${createHash('sha1').update(shapes.replace(MARKS, '').replace(/\s+/g, '')).digest('hex').slice(0, 12)}`
}

/** Everything that the lines of a drawing say, as the page has them too. It tells two drawings of one component from each other. */
export const linesOf = (node) => {
  const found = []
  const visit = (one) => {
    for (const { name: { name }, value } of attributesOf(one)) if (name === 'd' || name === 'points') found.push(plainOf(value))
    for (const child of one.children) if (child.type === 'JSXElement') visit(child)
  }
  visit(node)
  return found.join('|').replace(/\s+/g, '').slice(0, 1000)
}

const SIDES = /^(width|height)$/
/** Attributes of the old tag that stay as they are written. */
const isKept = (attr) => attr.type !== 'JSXAttribute' || STAYS.test(tagName(attr.name)) || tagName(attr.name) === 'xmlns'

/** The settings that nothing listens to once the old drawing is gone: `color` of `<svg stroke={color}>`. Code with such names in it may not even build. */
export function deafTo(mod, { id, node }, code) {
  const heard = freeNames(parseSource(`(${code})`).program)
  const gone = attributesOf(node).filter((a) => !isKept(a) && !SIDES.test(tagName(a.name)) && a.value?.type === 'JSXExpressionContainer')
  const homeOf = homesAt(mod, { after: id })
  const count = (name, node) => (gone.includes(node) ? 0 : Number(node.type === 'Identifier' && node.name === name) + [...parts(node)].reduce((sum, child) => sum + count(name, child), 0))
  const isGiven = (name) => mod.imports.some((i) => i.local === name) || [...mod.exports.values()].includes(name)
  // Where it is made it is named once.
  return [...new Set(gone.flatMap((a) => freeNames(a.value)))].filter((name) => !heard.includes(name) && !isGiven(name) && count(name, homeOf(name) ?? mod.ast.program) === 1)
}

/** Something small keeps its height, as a logo in a row does. Something big stays inside of its room. */
const ROW = 64
export function fitted([w, h], [width, height]) {
  const scale = height <= ROW ? height / h : Math.min(width / w, height / h)
  return [w, h].map((side) => Math.max(1, Math.round(side * scale)))
}
/** A drawing that is wider or higher than this is no icon in a row of words. */
export const LARGE = 96
/** Most icons are as large as that, and few shapes make one. */
const ICON = { side: 24, shapes: 3 }
/** SVG Repo asks for so many pixels for each of its icons, whatever sheet it is drawn on. */
const ANY = 800
/**
 * How large a drawing stands among words. Null for one that is too large for that: a picture, or a wide logo.
 * @param {{ root: Shape, box: number[] }} svg
 * @param {{ width: number, height: number, own: boolean } | null} size what the file asks for
 * @returns {[number, number] | null}
 */
export function sizeAsIcon({ root, box: [, , w, h] }, size) {
  const asked = size?.own && !(size.width === ANY && size.height === ANY) ? [size.width, size.height] : null
  const own = asked ?? [w, h]
  if (Math.max(...own) <= LARGE) return own
  // Font Awesome and others draw on a sheet of 512, and do not say how large the icon is.
  const colors = [...colorsIn(root)]
  const isPlainOne = colors.length === 1 && colors[0][1].every(({ value }) => isPlain(value))
  const shapes = [...all(root)].filter(([{ tag }]) => isSeen(tag))
  return !asked && isPlainOne && shapes.length <= ICON.shapes && Math.max(w / h, h / w) <= 2 ? fitted([w, h], [ICON.side, ICON.side]) : null
}
/** The number of pixels in `132`, `"132"` or `"132px"`. */
const pixelsIn = (attr) => Number(bare(attr?.value?.expression ?? attr?.value)?.value?.toString().match(/^([\d.]+)(px)?$/)?.[1]) || null
const wordsOf = (mod, node) => mod.code.slice(node.start, node.end)
const named = (attrs, name) => attrs.find((a) => a.type === 'JSXAttribute' && a.name.name === name)

/** The tag of a new drawing, with what the old one said about its place. */
function tagInstead(mod, { node, mark }, { name, given }, indent) {
  const isImage = name === 'img'
  const said = node.openingElement.attributes.filter((a) => a !== mark && isKept(a))
  const label = isImage && named(said, 'aria-label')
  if (label) given.set('alt', mod.sfc && label.value.type !== 'StringLiteral' ? `:alt=${wordsOf(mod, label.value)}` : `alt=${wordsOf(mod, label.value)}`)
  const kept = said.filter((a) => !(isImage && a.type === 'JSXAttribute' && /^(role|xmlns|aria-(label|hidden))$/.test(tagName(a.name))))
  for (const a of kept) if (a.type === 'JSXAttribute') given.delete(tagName(a.name))
  const id = mark ? ` ${wordsOf(mod, mark)}` : ''
  const look = { unit: step(mod.code), margin: indent.replace(/\t/g, '  ').length - id.length }
  return indented(tagText(name + id, [...given.values(), ...kept.map((a) => wordsOf(mod, a))], isImage ? '/>' : '>', look), indent)
}

/** Another drawing in the same tag. */
function redraw(s, mod, { node, mark }, { given, inside }, indent) {
  const { openingElement: open, children, end } = node
  const said = open.attributes.filter((a) => a !== mark)
  const gapBefore = (attr) => mod.code.slice(0, attr.start).match(/\s*$/)[0]
  const gap = said.length ? gapBefore(named(said, 'viewBox') ?? said[0]) : ' '
  const sides = ['width', 'height'].map((side) => named(said, side))
  const room = sides.map(pixelsIn)
  if (room.every(Boolean)) {
    const box = given.get('viewBox').match(/"(.*)"/)[1].split(' ').slice(2).map(Number)
    for (const [i, side] of fitted(box, room).entries()) if (side !== room[i]) s.overwrite(sides[i].value.start, sides[i].value.end, wordsOf(mod, sides[i].value).replace(/[\d.]+/, side))
  }
  let last = null
  for (const attr of said) {
    const name = isKept(attr) || sides.includes(attr) ? null : tagName(attr.name)
    if (!name) continue
    if (!given.has(name)) s.remove(attr.start - gapBefore(attr).length, attr.end)
    else {
      s.overwrite(attr.start, attr.end, given.get(name))
      given.delete(name)
      last = attr
    }
  }
  if (given.size) s.appendLeft((last ?? mark ?? open.name).end, [...given.values()].map((attr) => gap + attr).join(''))
  // Its name for those who cannot see it is about the place as well.
  const titles = children.filter(isTitle).map((one) => `\n${indent}${step(mod.code)}${wordsOf(mod, one)}`)
  s.overwrite(open.end, end, titles.join('') + inside)
}

/** The only tag of a piece of a template. */
const drawnIn = (code) => parseSource(`<template>${code}</template>`, 'a.vue').program.body.at(-1).body.body.at(-1).argument

/** Puts another drawing where one stands. What the old tag says about its place stays the way it is written. */
export function changeDrawing(s, mod, edit) {
  const element = mod.elements.get(edit.id)
  if (!element) throw new EditError('Элемент не найден: файл изменился. Обновите страницу редактора.')
  if (goneFrom(mod, element) !== edit.was) throw new EditError('Рисунок в коде уже другой.')
  const { openingElement: open, closingElement: close, start, end } = element.node
  const indent = indentAt(mod.code, start)
  const code = indented(renamed(edit.code, addImports(s, mod, edit.needs, { after: edit.id }), mod.sfc ? 'vue' : 'jsx'), indent)
  const lead = mod.sfc ? '<template>'.length : 1
  const { openingElement: tag, ...whole } = mod.sfc ? drawnIn(code) : parseSource(`(${code})`).program.body[0].expression
  const next = {
    name: tagName(tag.name),
    given: new Map(tag.attributes.map((a) => [tagName(a.name), code.slice(a.start - lead, a.end - lead)])),
    inside: code.slice(tag.end - lead, whole.end - lead),
  }
  // The component of another file gets all that the old one was given.
  if (/^[A-Z]/.test(next.name)) for (const one of [open, close]) one && s.overwrite(one.name.start, one.name.end, next.name)
  else if (next.name === 'svg' && element.tag === 'svg') redraw(s, mod, element, next, indent)
  else s.overwrite(start, end, tagInstead(mod, element, next, indent) + next.inside)
}
