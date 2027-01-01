// Reads a source file as a tree of the things that people change one by one: blocks, their attributes and
// classes, words, properties, lines of code. Two versions of a file are compared and joined by it.
import { parseExpression } from '@babel/parser'
import { classKey } from './classes.js'
import { isDart, librariesNow } from './dart/module.js'
import { outlineDart } from './dart/outline.js'
import { hasIcons } from './icons.js'
import { isComment, parseSource, renderedText, tagName } from './parse.js'
import { recent } from './recent.js'
import { noted, seated, summed, unitAt } from './tree.js'

/** @typedef {import('./tree.js').Unit} Unit */

/** What says nothing about the code itself. */
const SKIP = new Set(['type', 'loc', 'start', 'end', 'range', 'extra', 'errors', 'tokens', 'comments', 'leadingComments', 'trailingComments', 'innerComments'])
/** Where a node keeps things that come one after another. */
const ROWS = {
  Program: ['lines', 'body'], BlockStatement: ['lines', 'body'], StaticBlock: ['lines', 'body'], TSModuleBlock: ['lines', 'body'], SwitchCase: ['lines', 'consequent'],
  ClassBody: ['members', 'body'], TSInterfaceBody: ['members', 'body'], TSTypeLiteral: ['members', 'members'],
  ObjectExpression: ['properties', 'properties'], ObjectPattern: ['properties', 'properties'], ArrayExpression: ['items', 'elements'],
  SwitchStatement: ['cases', 'cases'], TSEnumDeclaration: ['names', 'members'], ExportNamedDeclaration: ['names', 'specifiers'],
}
const KINDS = { lines: 'line', members: 'member', properties: 'property', items: 'item', cases: 'case', names: 'name', attributes: 'attribute' }

const CLASS_CALL = /^(cn|clsx|cx|cva|tv|twMerge|twJoin|classNames|classnames)$/
const CLASS_NAME = /class(es|names?)?$/i
/** Whether a string at this place of a node holds classes, when the node itself stands where classes do. */
function isDressed(node, field, classy) {
  switch (node.type) {
    case 'JSXAttribute':
      return field === 'value' && CLASS_NAME.test(tagName(node.name))
    case 'CallExpression':
      return field === 'arguments' && CLASS_CALL.test(node.callee.name)
    case 'ObjectProperty': {
      const name = String(node.key.name ?? node.key.value ?? '')
      return field === 'value' && (CLASS_NAME.test(name) || (classy && !/^(default|compound)Variants$/.test(name)))
    }
    case 'ConditionalExpression':
      return classy && field !== 'test'
    case 'LogicalExpression':
      return classy && (field === 'right' || node.operator !== '&&')
    case 'ArrowFunctionExpression':
      return classy && field === 'body'
    case 'JSXExpressionContainer': case 'ArrayExpression': case 'ObjectExpression': case 'TemplateLiteral': case 'TSAsExpression': case 'TSSatisfiesExpression':
      return classy
  }
  return false
}

const isGap = (node) => (node.type === 'JSXText' && !node.value.trim()) || isComment(node) || (node.type === 'JSXExpressionContainer' && node.expression.type === 'StringLiteral' && !node.expression.value.trim())

const isElement = (node) => node.type === 'JSXElement' || node.type === 'JSXFragment'
/** What stands in it is neither markup nor code that is read here, and is told line by line: styles, words in `<i18n>`. */
const isRaw = (node) => node.type === 'JSXElement' && (Boolean(node.isRaw) || /^(style|script)$/.test(tagName(node.openingElement.name)))
/** Names that tell one object of a list from another. */
const NAMES = ['id', 'key', 'accessorKey', 'field', 'value', 'name', 'path', 'href', 'to', 'slug', 'url']

class Reader {
  constructor(code, { body = [] } = {}) {
    this.code = code
    /** What the file calls the icons that it uses. */
    this.icons = new Set(body.flatMap((line) => (line.type === 'ImportDeclaration' && hasIcons(line.source.value) ? line.specifiers.map(({ local }) => local.name) : [])))
  }

  nameOf(node, key = node.key) {
    if (!key) return `...${this.code.slice(node.start, node.end)}`
    return node.computed ? `[${this.code.slice(key.start, key.end)}]` : String(key.name ?? key.value ?? key.id?.name)
  }

  keyOf(kind, node) {
    if (kind === 'attributes') return node.type === 'JSXAttribute' ? tagName(node.name) : `...${this.code.slice(node.start, node.end)}`
    if (kind === 'properties' || kind === 'members') return node.key || node.argument ? this.nameOf(node) : null
    if (kind === 'names') return String(node.exported?.name ?? node.exported?.value ?? node.id?.name ?? node.id?.value)
    if (kind === 'cases') return node.test ? this.code.slice(node.test.start, node.test.end) : 'default'
    if (kind === 'items' && node.type === 'ObjectExpression') {
      const named = NAMES.map((name) => node.properties.find((p) => p.key?.name === name && ['StringLiteral', 'NumericLiteral'].includes(p.value?.type))).find(Boolean)
      return named ? `${named.key.name}=${named.value.value}` : null
    }
    if (kind !== 'lines') return null
    if (isRaw(node)) return `<${tagName(node.openingElement.name)}>`
    const made = node.declaration ?? node
    if (node.type === 'ImportDeclaration') return `import ${node.source.value}`
    if (/^Export(All|Named)Declaration$/.test(node.type) && !node.declaration) return `export ${node.source?.value ?? ''}`
    if (/^TS(TypeAlias|Interface)Declaration$/.test(made.type)) return `type ${made.id.name}`
    if (made.id?.name) return made.id.name
    const names = made.declarations?.map((d) => d.id.name)
    if (names?.every(Boolean)) return names.join()
    return node.type === 'ReturnStatement' ? 'return' : node.type === 'ExportDefaultDeclaration' ? 'default' : null
  }

  /** @returns {Unit} */
  unit(node, kind, key = null, classy = false, holder = null) {
    const unit = unitAt(node, kind, key)
    if (node.type === 'JSXText' && holder?.isRaw) {
      // Whole lines, each with its margin: there are languages where that says what a line belongs to.
      const [lead, tail] = [/^(?:[^\S\n]*\n)*/, /(?<=\n)\s*$|(?<=\S)[^\S\n]*$/].map((blank) => this.code.slice(node.start, node.end).match(blank)?.[0].length ?? 0)
      Object.assign(unit, { isRaw: true, start: node.start + lead, end: node.end - tail })
      unit.own = this.code.slice(unit.start, unit.end).replaceAll('\r\n', '\n')
    } else if (node.type === 'JSXText') {
      const text = this.code.slice(node.start, node.end)
      unit.start += text.length - text.trimStart().length
      unit.end -= text.length - text.trimEnd().length
      unit.own = renderedText(node.value).trim()
    } else if (isElement(node)) this.element(unit, node)
    else unit.own = this.say(node, classy, unit)
    unit.rows.sort((a, b) => a.start - b.start)
    return unit
  }

  element(unit, node) {
    const open = node.openingElement ?? node.openingFragment
    const close = node.closingElement ?? node.closingFragment
    const types = open.typeParameters ?? open.typeArguments
    unit.tag = open.name ? tagName(open.name) : ''
    unit.isIcon = this.icons.has(unit.tag.split('.')[0])
    unit.isRaw = isRaw(node)
    unit.own = `<${unit.tag}${types ? this.say(types) : ''}`
    // A template among the settings of a class of Angular begins with nothing but a quote.
    const isQuoted = open.end - open.start === 1
    this.row(unit, 'attributes', open.attributes ?? [], (types ?? open.name)?.end ?? open.start + 1, open.end - (open.selfClosing ? 2 : isQuoted ? 0 : 1))
    // `<Icon />` has no place for blocks yet, but may get one.
    if (close) this.row(unit, 'children', node.children, open.end, close.start)
    else this.row(unit, 'children', [], node.end, node.end)
  }

  /** What a node says, whatever blanks, quotes and brackets it is written with. What stands in rows is kept apart when there is a unit to take it. */
  say(node, classy = false, unit = null) {
    const { type } = node
    if (unit && isElement(node)) return this.row(unit, 'slot', [node], node.start, node.end)
    if (unit && classy && type === 'StringLiteral') return this.row(unit, 'classes', [], node.start + 1, node.end - 1)
    if (unit && classy && type === 'TemplateLiteral') return node.quasis.map((q, i) => this.row(unit, 'classes', [], q.start, q.end) + (node.expressions[i] ? this.say(node.expressions[i], isDressed(node, 'expressions', classy), unit) : '')).join('')
    if (type === 'JSXText') return renderedText(node.value)
    // `title={"Orders"}` is `title="Orders"`.
    if (type === 'JSXExpressionContainer' && node.expression.type === 'StringLiteral') return this.say(node.expression, classy, unit)
    const [kind, field] = (unit && !(type === 'ExportNamedDeclaration' && node.declaration) && !node[ROWS[type]?.[1]]?.includes(null) && ROWS[type]) || []
    const parts = Object.keys(node).flatMap((key) => {
      const value = node[key]
      if (SKIP.has(key) || value === null || value === undefined || value === false || (key === 'directives' && kind)) return []
      const inside = isDressed(node, key, classy)
      if (key === field) return this.row(unit, kind, [...(node.directives ?? []), ...value], ...this.boundsOf(node), inside)
      const said = (v) => (v === null ? '-' : typeof v === 'object' ? (v.type ? this.say(v, inside, unit) : JSON.stringify(v.raw ?? v)) : String(v))
      return `${key}:${Array.isArray(value) ? `[${value.map(said).join()}]` : said(value)}`
    })
    return `${type}(${parts.join()})`
  }

  /** The place between the brackets. */
  boundsOf(node) {
    const { code } = this
    const { type, start, end } = node
    if (type === 'Program') return [0, code.length]
    if (type === 'SwitchCase') return [code.indexOf(':', node.test?.end ?? start) + 1, end]
    if (type === 'SwitchStatement' || type === 'TSEnumDeclaration') return [code.indexOf('{', (node.discriminant ?? node.id).end) + 1, end - 1]
    if (type === 'ExportNamedDeclaration') {
      const open = code.indexOf('{', start) + 1
      return [open, code.indexOf('}', node.specifiers.at(-1)?.end ?? open)]
    }
    return [start + 1, node.typeAnnotation && type === 'ObjectPattern' ? code.lastIndexOf('}', node.typeAnnotation.start) : end - 1]
  }

  /** Reads what stands between two places one after another. The mark says that there is a row here. */
  row(holder, kind, nodes, start, end, classy = false) {
    if (kind === 'classes') {
      const row = { kind, start, end, units: [], tail: '', comma: false, sum: '', holder }
      for (const { 0: cls, index } of this.code.slice(start, end).matchAll(/\S+/g)) row.units.push({ kind: 'class', key: classKey(cls) ?? cls, own: cls, sum: cls, size: 1, start: start + index, end: start + index + cls.length, lead: '', after: '', notes: '', gap: false, rows: [], row })
      holder.rows.push(row)
      return `▢${kind}`
    }
    const wordOf = (node) => (isElement(node) ? 'element' : node.type === 'JSXText' ? 'text' : kind === 'children' ? 'value' : node.type === 'ImportDeclaration' ? 'import' : KINDS[kind])
    const units = nodes.filter((node) => kind !== 'children' || !isGap(node)).map((node) => this.unit(node, wordOf(node), this.keyOf(kind, node), classy, holder))
    return seated(this.code, holder, kind, units, start, end)
  }
}

/** Files that hold only data. Those with the phrases of a Flutter app end in `.arb`. */
export const isData = (file) => /\.(json|arb)$/i.test(file)
/** The language of a file. What the names in a file of Dart are also depends on where it stands, and on all the other files of its project. */
const sortOf = (file) => {
  if (!isDart(file)) return file.match(/\.\w+$/)?.[0].toLowerCase() ?? ''
  const { root, libraries } = librariesNow()
  return `${root} ${libraries.version} ${file}`
}

/**
 * The outline of a file, or null when it is not code that can be read.
 * @type {(file: string, code: string) => Unit | null}
 */
export const outline = recent((file, code) => {
  try {
    let root
    if (isDart(file)) return outlineDart(file, code)
    if (isData(file)) root = new Reader(code).unit(parseExpression(code), 'value')
    else if (/\.([cm]?[jt]sx?|vue|svelte|astro|html)$/i.test(file)) {
      const ast = parseSource(code, file, true)
      root = new Reader(code, ast.program).unit(ast.program, 'file')
      noted(root, ast.comments ?? [])
    } else return null
    summed(root)
    return root
  } catch {
    return null // Somebody is in the middle of changing it, or it is in another language.
  }
}, { sortOf })

/** Every unit of an outline, those that hold others first. */
export function* unitsOf(unit) {
  yield unit
  for (const row of unit.rows) if (row.kind !== 'classes') for (const u of row.units) yield* unitsOf(u)
}

/** What a unit stands in, the nearest first. */
export function* holdersOf(unit) {
  for (let u = unit.row?.holder; u; u = u.row?.holder) yield u
}

/** Whether two versions of a file say the same, whatever blanks they are written with. */
export function isAlike(file, a, b) {
  if (a === b) return true
  const [x, y] = [a, b].map((code) => outline(file, code))
  return x !== null && x.sum === y?.sum
}
