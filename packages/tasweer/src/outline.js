// Reads a source file as a tree of the things that people change one by one: blocks, their attributes and
// classes, words, properties, lines of code. Two versions of a file are compared and joined by it.
import { createHash } from 'node:crypto'
import { parseExpression } from '@babel/parser'
import { classKey } from './classes.js'
import { isSet } from './icons.js'
import { isComment, parseSource, renderedText, tagName } from './parse.js'
import { recent } from './recent.js'

/**
 * A thing that is changed on its own. `own` is what it says itself, without what stands in its rows, and `sum` is all of
 * it: two units with the same sum differ in nothing but blanks. `key` tells a unit from its neighbours, where something does.
 * `lead` is what stands before it, blanks and notes, and `after` is a note at the end of its line. `isIcon` is there for a tag that comes from a set of icons.
 * @typedef {{ kind: string, key: string | null, own: string, sum: string, size: number, start: number, end: number, node: object, tag?: string, isIcon?: boolean,
 *   lead: string, after: string, notes: string, gap: boolean, rows: Row[], row: Row | null }} Unit
 * @typedef {{ kind: string, start: number, end: number, units: Unit[], tail: string, comma: boolean, sum: string, holder: Unit }} Row
 */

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
/** Rows with a comma between their units. */
export const hasCommas = ({ kind }) => ['properties', 'items', 'names'].includes(kind)
/** Rows where every unit has a name of its own, and the order says nothing. */
export const isNamed = ({ kind }) => ['properties', 'names', 'attributes', 'members'].includes(kind)

const digest = (text) => createHash('sha1').update(text).digest('base64url').slice(0, 16)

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

/** `{" "}`: a space that a line break would have taken away. */
const SPACE = /\{\s*(["'`])\s+\1\s*\}/
/** The notes of what stands between two units. */
export const notesOf = (blank) => blank.replace(new RegExp(SPACE, 'g'), '').replace(/\s+/g, ' ').trim()
const isGap = (node) => (node.type === 'JSXText' && !node.value.trim()) || isComment(node) || (node.type === 'JSXExpressionContainer' && node.expression.type === 'StringLiteral' && !node.expression.value.trim())
/** A note at the end of the line it is about. */
const NOTE = /^[^\S\n]*(?:\/\/[^\n]*|\/\*(?:(?!\*\/)[^\n])*\*\/)(?=[^\S\n]*\r?\n)/
/** The first comma that is not a part of a note. */
const commaIn = (text) => [...text.matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|,/g)].find((m) => m[0] === ',')?.index ?? -1

const isElement = (node) => node.type === 'JSXElement' || node.type === 'JSXFragment'
/** Names that tell one object of a list from another. */
const NAMES = ['id', 'key', 'accessorKey', 'field', 'value', 'name', 'path', 'href', 'to', 'slug', 'url']

class Reader {
  constructor(code, { body = [] } = {}) {
    this.code = code
    /** What the file calls the icons that it uses. */
    this.icons = new Set(body.flatMap((line) => (line.type === 'ImportDeclaration' && isSet(line.source.value) ? line.specifiers.map(({ local }) => local.name) : [])))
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
  unit(node, kind, key = null, classy = false) {
    const unit = { kind, key, node, own: '', sum: '', size: 1, start: node.start, end: node.end, lead: '', after: '', notes: '', gap: false, rows: [], row: null }
    if (node.type === 'JSXText') {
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
    const { code } = this
    const row = { kind, start, end, units: [], tail: '', comma: false, sum: '', holder }
    let at = start
    /** What is between two units: a note about the former and the rest, which goes to the latter. */
    const between = (to) => {
      let blank = code.slice(at, to)
      const last = row.units.at(-1)
      const comma = last && hasCommas(row) ? commaIn(blank) : -1
      if (comma >= 0) blank = blank.slice(0, comma) + blank.slice(comma + 1)
      const [note] = (last && !['children', 'attributes', 'slot'].includes(kind) && blank.match(NOTE)) || ['']
      if (note) last.after = note
      return { blank: blank.slice(note.length), comma: comma >= 0 }
    }
    if (kind === 'classes') {
      for (const { 0: cls, index } of code.slice(start, end).matchAll(/\S+/g)) row.units.push({ kind: 'class', key: classKey(cls) ?? cls, own: cls, sum: cls, size: 1, start: start + index, end: start + index + cls.length, lead: '', after: '', notes: '', gap: false, rows: [], row })
    }
    for (const node of nodes) {
      if (kind === 'children' && isGap(node)) continue
      const word = isElement(node) ? 'element' : node.type === 'JSXText' ? 'text' : kind === 'children' ? 'value' : node.type === 'ImportDeclaration' ? 'import' : KINDS[kind]
      const unit = this.unit(node, word, this.keyOf(kind, node), classy)
      unit.lead = between(unit.start).blank
      unit.notes = notesOf(unit.lead)
      unit.gap = kind === 'children' && (SPACE.test(unit.lead) || /^[^\S\n]+$/.test(unit.lead))
      unit.row = row
      row.units.push(unit)
      at = unit.end
    }
    if (kind !== 'classes') Object.assign(row, (({ blank, comma }) => ({ tail: blank, comma }))(between(end)))
    // A name that is there twice tells nothing.
    const keys = row.units.map((u) => u.key)
    if (kind !== 'classes') for (const unit of row.units) if (unit.key !== null && keys.indexOf(unit.key) !== keys.lastIndexOf(unit.key)) unit.key = null
    holder.rows.push(row)
    return `▢${kind}`
  }
}

/** Notes inside of a unit that no blank between two others holds. */
function noted(root, comments) {
  for (const { start, end, value } of comments) {
    let unit = root
    for (;;) {
      const row = unit.rows.find((r) => r.start <= start && end <= r.end)
      if (!row) {
        unit.own += `/*${value.replace(/\s+/g, ' ').trim()}*/`
        break
      }
      const inner = row.units.find((u) => u.start <= start && end <= u.end)
      if (!inner) break
      unit = inner
    }
  }
}

function summed(unit) {
  unit.size = 1
  for (const row of unit.rows) {
    if (row.kind !== 'classes') row.units.forEach(summed)
    row.sum = digest(`${row.units.map((u) => `${u.notes}${u.gap ? '␣' : ''}|${u.sum}|${notesOf(u.after)}`).join('\n')}|${notesOf(row.tail)}`)
    unit.size += row.units.reduce((n, u) => n + u.size, 0)
  }
  unit.sum = digest(`${unit.kind}\n${unit.own}\n${unit.rows.map((r) => r.kind + r.sum).join('\n')}`)
}

/**
 * The outline of a file, or null when it is not code that can be read.
 * @type {(file: string, code: string) => Unit | null}
 */
export const outline = recent((file, code) => {
  try {
    let root
    if (/\.json$/i.test(file)) root = new Reader(code).unit(parseExpression(code), 'value')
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
}, { sortOf: (file) => file.match(/\.\w+$/)?.[0].toLowerCase() ?? '' })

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
