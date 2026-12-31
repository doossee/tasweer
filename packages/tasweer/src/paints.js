// Colours that the code gives to a tag by themselves and not in classes, like those of a chart: `fill={chartColors.green}`.
// Such a colour may stand in the tag, under a name of the same file, or in a list that the parts of a chart take theirs from one after another.
import { dialectOf } from './dialect.js'
import { EditError } from './errors.js'
import { holdsPaint, isPaint } from './hues.js'
import { madeAround, references, valuesOf } from './names.js'
import { bare, children } from './nodes.js'
import { finder, homeOf } from './settings.js'
import { carriers, pointsAt } from './skin.js'

/**
 * @typedef {{ file: string, id?: string, way: string[], was: string }} Place where a colour is written. `way` leads to it through all that it stands in: from an attribute of the tag `id`, or from a name of the file
 * @typedef {{ name: string, value: string | null, code?: string, text?: string, own?: true }} Named a colour that goes by a name: `code` or `text` is what to write for it, and one of its `own` is said right there, so it can be another one for everybody. Without a value it is a colour of the site
 * @typedef {{ name: string, file: string, way: string[], colors: Named[] }} NamedColors
 * @typedef {{ places: Place[], value: string | null, called?: string, set?: number, at?: string, uses?: number, shared?: true }} Color `at` is what a part of the page has it by: its number, or what its data says
 * @typedef {{ name: string, colors: Color[], part?: number }} Paint the colours that an attribute may have. A gradient has several at once, and `part` tells them apart
 */

const DEEP = 8

const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.value ?? null
export const isFunction = (node) => /Function/.test(node?.type)
export const isMember = (node) => /^(Optional)?MemberExpression$/.test(node?.type)
export const stringOf = (node) => (node?.type === 'StringLiteral' ? node.value : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null)
/** `colors.green`, `colors['green']` and `colors[0]` name a part, and `colors[i]` does not. */
export const keyOf = ({ computed, property }) => (!computed ? property.name : /^(String|Numeric)Literal$/.test(property.type) ? String(property.value) : null)

/** What a function gives back, in the order of the code. */
export function givenBy(fn) {
  if (fn.body.type !== 'BlockStatement') return [fn.body]
  const all = []
  const visit = (node) => {
    if (node.type === 'ReturnStatement') node.argument && all.push(node.argument)
    else if (!isFunction(node)) for (const child of children(node)) visit(child)
  }
  visit(fn.body)
  return all
}

/** `useMemo(() => looks, [])` is what the function in it makes. */
const isKept = (node) => node?.type === 'CallExpression' && nameOf(node.callee.property ?? node.callee) === 'useMemo' && isFunction(node.arguments[0])

/** What a piece of code holds, or may turn out to be, each under a name of its own. */
export function partsOf(node) {
  if (isMember(node)) return [['of', node.object]]
  if (isKept(node)) return [['made', node.arguments[0]]]
  if (node?.type === 'ConditionalExpression') return [['yes', node.consequent], ['no', node.alternate]]
  if (node?.type === 'LogicalExpression') return [...(node.operator === '&&' ? [] : [['first', node.left]]), ['then', node.right]]
  if (node?.type === 'ObjectExpression') return node.properties.flatMap((p) => (p.type === 'ObjectProperty' && !p.computed ? [[String(nameOf(p.key)), p.value]] : []))
  if (node?.type === 'ArrayExpression') return node.elements.flatMap((e, i) => (e && e.type !== 'SpreadElement' ? [[String(i), e]] : []))
  return isFunction(node) ? givenBy(node).map((e, i) => [String(i), e]) : []
}

const constants = new WeakMap()
/** Every constant and every function of a file by its way: one that a component makes for itself comes after the name of that. */
export function constantsIn(ast) {
  if (constants.has(ast)) return constants.get(ast)
  const all = []
  const visit = (node, within) => {
    const made = node.type === 'VariableDeclaration' && node.kind === 'const' ? node.declarations.filter((d) => d.init) : []
    for (const d of made) for (const [name, value] of valuesOf(d)) all.push({ way: [...within, name], node: value, type: d.id.typeAnnotation?.typeAnnotation })
    if (node.type === 'FunctionDeclaration' && node.id) all.push({ way: [...within, node.id.name], node })
    for (const child of children(node)) {
      const name = child.type === 'FunctionDeclaration' || child.type === 'VariableDeclarator' ? nameOf(child.id) : null
      visit(child, name ? [...within, `${name}()`] : within)
    }
  }
  visit(ast.program, [])
  // A function is made around itself, and what it makes stands after its own name.
  for (const one of all) one.way = one.way.filter((step, i, way) => !(i === way.length - 2 && step === `${way.at(-1)}()`))
  constants.set(ast, all)
  return all
}

const attributesOf = (element) => element?.node.openingElement.attributes.filter((a) => a.type === 'JSXAttribute') ?? []
export const attributeOf = (element, name) => attributesOf(element).find((a) => a.name.name === name)
/** What an attribute says: `"…"` or the code in its braces. */
export const saidBy = (attribute) => (attribute?.value?.type === 'JSXExpressionContainer' ? attribute.value.expression : attribute?.value) ?? null

/** The constant that a way starts from. */
const startOf = (ast, way) => constantsIn(ast).filter((one) => one.way.every((step, i) => step === way[i])).at(-1)

/** The piece of code that a way leads to. */
function pieceAt(ast, elements, { id, way }) {
  const from = id ? null : startOf(ast, way)
  const [start, rest] = id ? [saidBy(attributeOf(elements?.get(id), way[0])), way.slice(1)] : [from?.node, way.slice(from?.way.length)]
  return bare(rest.reduce((node, step) => partsOf(bare(node)).find(([name]) => name === step)?.[1], start)) ?? null
}

/** A colour in a template that itself stands between such quotes: `'<p [style]="{ color: \'#fff\' }">'`. Null for any other. */
const inWords = (said) => said.match(/^(["'])([^"'\\]*)\\\1$/)?.[2] ?? null

/** The part of a type that says what stands under a name: in `Record<Status, Look>`, or in `{ tone: 'info' }`. */
function typeOf(type, name) {
  if (type?.type === 'TSTypeLiteral') return type.members.find((m) => nameOf(m.key) === name)?.typeAnnotation?.typeAnnotation
  return type?.type === 'TSTypeReference' && nameOf(type.typeName) === 'Record' ? (type.typeParameters ?? type.typeArguments)?.params[1] : null
}
/** The values that a constant itself allows in a place of it: `const LOOKS: Record<Status, { tone: 'info' | 'danger' }>`. Null when its type has a name, or says nothing. */
function allowedAt(ast, { id, way }) {
  const from = id ? null : startOf(ast, way)
  let [node, type] = [bare(from?.node), from?.type]
  for (const step of way.slice(from?.way.length ?? way.length)) {
    if (isFunction(node)) type = node.returnType?.typeAnnotation
    else if (node?.type === 'ObjectExpression') type = typeOf(type, step)
    node = bare(partsOf(node).find(([name]) => name === step)?.[1])
  }
  return type?.type === 'TSUnionType' && type.types.every((one) => one.literal) ? type : null
}

export const CHANGED = 'Это место в коде уже другое.'
/** Another colour in the place of one: a name of the code, or a `text` of its own. */
export function changePaint(s, file, code, ast, edit, mod) {
  const node = pieceAt(ast, mod?.elements, edit)
  if (!node || code.slice(node.start, node.end) !== edit.was) throw new EditError(CHANGED)
  if (edit.id && edit.way.length === 1) {
    const element = mod.elements.get(edit.id)
    const { start, end } = attributeOf(element, edit.way[0])
    const [dialect, kind] = [dialectOf(mod), element.node.isComponent]
    return void s.overwrite(start, end, edit.code === undefined ? dialect.attr(edit.way[0], edit.text, kind) : dialect.bound(edit.way[0], edit.code, kind))
  }
  const quote = edit.was[0] === '"' || edit.was[0] === "'" ? edit.was[0] : (code.match(/["']/)?.[0] ?? "'")
  const text = edit.code ?? quote + edit.text.replaceAll(quote, `\\${quote}`) + quote
  // The first of the quotes has its slash before the place, and whatever comes there gets its own.
  s.overwrite(node.start - Number(inWords(edit.was) !== null), node.end, edit.id ? dialectOf(mod).code(text) : text)
  const allowed = edit.text === undefined ? null : allowedAt(ast, edit)
  if (allowed && !allowed.types.some(({ literal }) => literal.value === edit.text)) s.appendLeft(allowed.end, ` | ${text}`)
}
/** What stands in a place now. Null when there is no such place any more. */
export function paintAt(file, code, ast, edit, elements) {
  const node = pieceAt(ast, elements, edit)
  return node && code.slice(node.start, node.end)
}

/** Who else takes what stands in a place: it has so many `uses` in the file of the block, or is `shared` with other files. */
export function reachOf({ file, ast }, { id, file: at, way }) {
  if (id) return {}
  if (at !== file) return { shared: true }
  // One of them is the line that makes the name.
  const uses = references(ast.program).filter(({ name, type }) => name === way.find((step) => !step.endsWith('()')) && !type).length - 1
  return uses > 1 ? { uses } : {}
}

/** What a gradient is called by: `url(#fill)` and `id="fill"`, or `url(#${id})` and `id={id}`. */
function linkOf(node, code) {
  const text = stringOf(node) ?? (node?.type === 'TemplateLiteral' ? code.slice(node.start + 1, node.end - 1) : '')
  return text.match(/^url\(["']?#([^"')]+)["']?\)$/)?.[1] ?? null
}
const calledBy = (node, code) => stringOf(node) ?? (node?.type === 'TemplateLiteral' ? code.slice(node.start + 1, node.end - 1) : node ? `\${${code.slice(node.start, node.end)}}` : null)

/**
 * The colours that the code gives to a tag, and what else may stand in their place.
 * @param {{ file: string, code: string, ast: object, elements: Map<string, object> }} mod
 * @param {string} id
 * @param {(source: string, file: string) => Promise<{ file: string, ast: object, code: string } | { library: string } | null>} read what a file takes something from
 * @param {Record<string, string>} site the colours of the site
 * @returns {Promise<{ paints: Paint[], sets: NamedColors[] }>}
 */
export async function paintsOf({ file, code, ast, elements }, id, read, site = {}) {
  const codes = new Map([[file, code]])
  const find = finder(async (source, from) => {
    const found = await read(source, from)
    if (found?.file && !codes.has(found.file)) codes.set(found.file, found.code)
    return found
  })
  const here = homeOf({ file, ast })
  const element = elements.get(id)
  const carried = carriers(site)
  const sets = new Map()
  const textOf = ({ file }, node) => codes.get(file).slice(node.start, node.end)
  const wayTo = ({ ast }, node) => constantsIn(ast).find((one) => one.node === node)?.way

  /** What a name, or a part of what it stands for, is in the code, together with the way to it. Null when only the page that runs knows. */
  async function follow(expression, home, deep = 0) {
    const node = bare(expression)
    if (deep > DEEP) return null
    if (node.type === 'Identifier') {
      const around = madeAround(home.ast, node)
      const found = around.has(node.name) ? { node: around.get(node.name), home } : await find('values', node.name, home)
      const way = found?.node && wayTo(found.home, found.node)
      return way ? { node: found.node, home: found.home, way } : null
    }
    const key = isMember(node) ? keyOf(node) : null
    const holder = key === null ? null : await holderOf(node, home, deep + 1)
    const [, part] = (holder && partsOf(holder.node).find(([name]) => name === key)) || []
    return part ? { node: part, home: holder.home, way: [...holder.way, key] } : null
  }
  /** What the part is taken of, also when that is only another name for it: `const colors = theme.charts`. */
  async function holderOf({ object }, home, deep = 0) {
    let found = await follow(object, home, deep)
    for (let i = deep; found && i < DEEP; i++) {
      const node = bare(found.node)
      if (node.type !== 'Identifier' && !isMember(node)) return /^(Object|Array)Expression$/.test(node.type) ? { ...found, node } : null
      found = await follow(node, found.home, i)
    }
    return null
  }
  async function valueOf(expression, home, deep = 0) {
    const node = bare(expression)
    const found = stringOf(node) === null && deep < DEEP ? await follow(node, home) : null
    return found ? valueOf(found.node, found.home, deep + 1) : stringOf(node)
  }

  /** The names that colours of the code have there, each with what to write for it. */
  async function setOf({ node, home, way }, called) {
    const key = [home.file, ...way, called].join('\n')
    if (!sets.has(key)) {
      const isList = node.type === 'ArrayExpression'
      const colors = await Promise.all(partsOf(node).map(async ([name, part]) => {
        const value = await valueOf(part, home)
        const said = isList ? `[${name}]` : /^[a-z_$][\w$]*$/i.test(name) ? `.${name}` : `[${JSON.stringify(name)}]`
        const own = !isList && stringOf(bare(part)) !== null
        return value === null ? [] : [{ name: (isList && nameIn(part)) || (isList ? value : name), value, code: called + said, ...(own && { own }) }]
      }))
      const all = colors.flat()
      sets.set(key, { name: called, file: home.file, way, colors: all.filter(({ name }, i) => all.findIndex((one) => one.name === name) === i) })
    }
    return [...sets.keys()].indexOf(key)
  }
  /** One of a list has no name but that of what it is there: `[colors.blue, colors.green]`. */
  const nameIn = (part) => (isMember(bare(part)) ? (keyOf(bare(part)) ?? '') : '')
  /** The colours of the site, said the way that one of them is: `hsl(var(--chart-1))`. */
  function siteSet(text, prop, others) {
    const key = text.replace(prop, '')
    if (!sets.has(key)) sets.set(key, { name: '', file: '', way: [], colors: others.map(([name, prop2]) => ({ name, value: null, text: text.replace(prop, prop2) })) })
    return [...sets.keys()].indexOf(key)
  }

  /** A colour that is said in letters: `#10b981`, `var(--chart-1)`. */
  async function worded(text, home, place, deep) {
    const { prop } = pointsAt(text) ?? {}
    const known = carried.get(prop)
    if (known) return [{ places: [place], value: text, called: known.name, set: siteSet(text, prop, [...carried].filter(([, one]) => one.within === known.within).map(([prop, { name }]) => [name, prop])) }]
    const name = prop?.replace(/^--color-/, '')
    if (prop !== name && name in site) return [{ places: [place], value: text, called: name, set: siteSet(text, prop, Object.keys(site).map((name) => [name, `--color-${name}`])) }]
    // A chart of shadcn/ui has its colours in its settings: `desktop: { label: 'Desktop', color: '#2563eb' }` is `var(--color-desktop)` in it.
    for (const { way, node } of prop && prop !== name ? constantsIn(home.ast) : []) {
      const [, own] = partsOf(bare(node)).find(([key]) => key === name) ?? []
      const [, color] = partsOf(bare(own)).find(([key]) => key === 'color') ?? []
      if (color) return colorsIn(color, home, { file: home.file, way: [...way, name, 'color'] }, false, deep + 1)
    }
    return [{ places: [place], value: text }]
  }

  /**
   * Every colour that a piece of code may give, each with the place where another one can be written.
   * @param {boolean} isTag it stands in the tag, and not in what the tag takes it from
   * @returns {Promise<Color[]>}
   */
  async function colorsIn(expression, home, at, isTag, deep = 0) {
    const node = bare(expression)
    if (!node || deep > DEEP || node.type === 'NullLiteral' || (node.type === 'Identifier' && node.name === 'undefined')) return []
    const place = { ...at, was: textOf(home, node) }
    const each = async (parts, home, way, isTag, named) =>
      (await Promise.all(parts.map(async ([step, part]) => (await colorsIn(part, home, { ...way, way: [...way.way, step] }, isTag, deep + 1)).map((color) => (named ? { ...color, at: step } : color))))).flat()
    if (/^(Conditional|Logical)Expression$/.test(node.type)) return each(partsOf(node), home, at, isTag)
    if (linkOf(node, codes.get(home.file))) return []
    const words = stringOf(node) ?? inWords(place.was)
    if (words !== null) return worded(words, home, place, deep)

    const found = await follow(node, home)
    if (found) {
      // What this file has a name for is another one where the file says it, so that all who go by the name have it.
      if (found.home === home && (isTag || node.type === 'Identifier')) return colorsIn(found.node, home, { file: home.file, way: found.way }, false, deep + 1)
      const holder = isMember(node) ? await holderOf(node, home) : null
      const called = !holder ? node.name : holder.node.type === 'ArrayExpression' ? nameIn(found.node) : keyOf(node)
      return [{ places: [place], value: await valueOf(found.node, found.home), called, ...(holder && { set: await setOf(holder, textOf(home, node.object)) }) }]
    }
    // `colors[i % colors.length]`: some part of the page has each of them.
    const holder = isMember(node) && keyOf(node) === null ? await holderOf(node, home) : null
    if (holder) return each(partsOf(holder.node), holder.home, { file: holder.home.file, way: holder.way }, false, true)
    const made = node.type === 'CallExpression' ? await follow(node.callee, home).catch(() => null) : null
    if (isFunction(bare(made?.node))) return each(partsOf(bare(made.node)), made.home, { file: made.home.file, way: made.way }, false)
    return [{ places: [place], value: null }]
  }

  /** The tags of a gradient, those of one colour together. */
  async function blended(link) {
    const gradient = [...elements.values()].find((el) => /(gradient|pattern)$/i.test(el.tag) && calledBy(bare(saidBy(attributeOf(el, 'id'))), code) === link)
    const stops = gradient ? [...elements.values()].filter((el) => el.tag === 'stop' && el.node.start > gradient.node.start && el.node.end < gradient.node.end) : []
    const groups = new Map()
    for (const stop of stops) {
      const attribute = attributesOf(stop).find((a) => /^stop-?color$/i.test(a.name.name))
      const colors = attribute ? await colorsIn(saidBy(attribute), here, { file, id: stop.id, way: [attribute.name.name] }, true) : []
      const key = JSON.stringify(colors.map(({ value, called }) => [value, called]))
      const known = groups.get(key)
      if (known) known.forEach((color, i) => (color.places = [...color.places, ...colors[i].places.filter((one) => !color.places.some((other) => isSamePlace(one, other)))]))
      else if (colors.length) groups.set(key, colors)
    }
    return [...groups.values()]
  }

  const paints = []
  for (const attribute of attributesOf(element)) {
    const name = attribute.name.name
    const said = bare(saidBy(attribute))
    if (typeof name !== 'string' || !said) continue
    const spots = isPaint(name) ? [[[name], said]] : holdsPaint(name) && said.type === 'ObjectExpression' ? partsOf(said).flatMap(([key, part]) => (isPaint(key) ? [[[name, key], bare(part)]] : [])) : []
    for (const [way, node] of spots) {
      const link = linkOf(node, code)
      const parts = link ? await blended(link) : [await colorsIn(node, here, { file, id, way }, true)]
      parts.forEach((colors, i) => colors.length && paints.push({ name: way.join('.'), colors: colors.map((color) => ({ ...color, ...reachOf({ file, ast }, color.places[0]) })), ...(i && { part: i }) }))
    }
  }
  return { paints, sets: [...sets.values()] }
}
const isSamePlace = (a, b) => a.file === b.file && a.id === b.id && String(a.way) === String(b.way)
