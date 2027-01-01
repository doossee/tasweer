// Lists that are written in the code: columns of a table, tabs, lines of a menu, cards. What a page makes of them has no
// markup of its own there, so the things of a list change places right in it.
import MagicString from 'magic-string'
import { EditError } from './errors.js'
import { unmarked } from './ids.js'
import { dropImports } from './imports.js'
import { cut, indentAt, lineStart } from './layout.js'
import { LABELS, TECHNICAL } from './literals.js'
import { bare, children, parseSource, renderedText } from './parse.js'

/** Properties that say how a thing is called. A function under one of them draws its name: `header: () => t('name')`. */
export const NAMES = /^(label|title|header|heading|name|text|caption|children|content|question)|(Label|Title|Header|Name|Text)$/
/** Properties that the code tells things by: no two in a list have the same. */
const IDS = new Set(['key', 'id', 'value', 'name', 'type', 'path', 'to', 'href', 'slug', 'code', 'status'])

const nameOf = (node) => node?.name?.name ?? node?.name ?? node?.value ?? null
const isFunction = (node) => /Function/.test(node.type)
const stringOf = (node) => (node?.type === 'StringLiteral' ? node.value : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null)

/**
 * What a thing of a list may be called on the page: `said` are its words, or the keys of them, with their place in the file, and `ids` what the code tells it by.
 * `depth` is how many lists stand between the thing and the words: those of the lines of a menu are not the name of its section.
 * @param {Map<string, object>} values what the names of the file stand for
 */
function meantBy(thing, values) {
  const node = whole(thing, values)
  const told = saidBy(node, values)
  const made = !told.said.length && madeBy(node, values)
  if (!made) return told
  const each = made.node?.type === 'ArrayExpression' ? made.node.elements : [made.node]
  const all = each.map((e) => saidBy(whole(e, made.values), made.values))
  // Several things come in the place of one: they are what it is called by.
  return { ...(all.length === 1 ? all[0] : { ...told, parts: all }), made: true }
}

/** The object that says what a thing is, if there is one, and only this thing is made of it. */
function bodyOf(thing, values, uses) {
  const node = whole(thing, values)
  if (node?.type === 'ObjectExpression') return node
  const made = madeBy(node, values)?.node
  const only = made?.type === 'ArrayExpression' && made.elements.length === 1 ? bare(made.elements[0]) : made
  return only?.type === 'ObjectExpression' && uses.get(node.callee.name) === 2 ? only : null
}

/** What a function of the same file gives back for what it gets: `nameColumn(t)` is the column that it returns. */
function madeBy(node, values) {
  const made = node?.type === 'CallExpression' && node.callee.type === 'Identifier' && values.get(node.callee.name)
  if (!made || !isFunction(made)) return null
  const own = new Map(values)
  const put = ({ name }, value) => name && (value ? value.name !== name && own.set(name, value) : own.delete(name))
  made.params.forEach((param, i) => put(param, node.arguments[i]))
  if (made.body.type !== 'BlockStatement') return { node: bare(made.body), values: own }
  for (const line of made.body.body) for (const { id, init } of line.declarations ?? []) put(id, init)
  return { node: bare(made.body.body.findLast((line) => line.type === 'ReturnStatement')?.argument), values: own }
}

/** The same of a thing that stands there as it is. */
function saidBy(of, values) {
  const said = []
  const open = new Set() // Names that stand for something with the same name in it.
  const visit = (node, depth, isName) => {
    if (!node || /^TS(?!As|Satisfies|NonNull)/.test(node.type)) return
    if (node.type === 'Identifier') {
      const value = isName && !open.has(node.name) && values.get(node.name)
      if (!value || isFunction(value)) return
      open.add(node.name)
      visit(bare(value), depth, isName)
      return void open.delete(node.name)
    }
    // Neither the function that is called nor the object that is asked says anything itself.
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier') return node.arguments.forEach((e) => visit(e, depth, isName))
    if (node.type === 'MemberExpression') return visit(node.object, depth), node.computed && visit(node.property, depth)
    const text = stringOf(node) ?? (node.type === 'JSXText' ? renderedText(node.value).trim() : null)
    if (text !== null) return void (text && said.push({ text, depth, start: node.start }))
    if (node.type === 'TemplateLiteral') return
    if (isFunction(node)) return isName ? visit(node.body, depth) : undefined
    if (node.type === 'ArrayExpression') return node.elements.forEach((e) => visit(e, depth + 1))
    if (node.type === 'ConditionalExpression') return [node.consequent, node.alternate].forEach((e) => visit(e, depth, isName))
    if (node.type === 'LogicalExpression' && node.operator === '&&') return visit(node.right, depth, isName)
    if (node.type === 'ObjectExpression') {
      const named = node.properties.some((p) => LABELS.has(nameOf(p.key)))
      for (const p of node.properties) {
        const name = nameOf(p.key)
        if (p.type === 'SpreadElement' || p.computed || TECHNICAL.has(name) || (named && name === 'value')) continue
        if (p.type === 'ObjectMethod') NAMES.test(name) && visit(p.body, depth)
        else visit(p.value, depth, NAMES.test(name))
      }
      return
    }
    if (node.type === 'JSXAttribute') return TECHNICAL.has(nameOf(node.name)) ? undefined : visit(node.value, depth, true)
    for (const child of children(node)) visit(child, depth, isName)
  }
  if (!of) return { said, ids: [] }
  // A thing that is a list itself, like `['Name', 'name']`, is called by what stands right in it.
  if (of.type === 'ArrayExpression') of.elements.forEach((e) => visit(e, 0))
  else visit(of, 0)
  const ids = of.type === 'ObjectExpression' ? of.properties.flatMap((p) => (IDS.has(nameOf(p.key)) ? (stringOf(bare(p.value)) ?? []) : [])) : [stringOf(of)].filter(Boolean)
  return { said, ids }
}

/** What a thing says, in the strings of the code: words, or the keys of them. Those that are its own come first. */
export function wordsIn(node) {
  const { said, ids } = meantBy(node, new Map())
  return { said: said.toSorted((a, b) => a.depth - b.depth).map(({ text }) => text), ids }
}

/** The thing itself: without what it depends on, `isAdmin && {…}`, and what holds it, `...(isAdmin ? [{…}] : [])`. */
function whole(thing, values, deep = 0) {
  const node = bare(thing)
  if (!node || deep > 5) return node
  if (node.type === 'LogicalExpression' && node.operator === '&&') return whole(node.right, values, deep + 1)
  if (node.type === 'Identifier' && values.get(node.name)) return whole(values.get(node.name), values, deep + 1)
  if (node.type === 'SpreadElement') {
    const held = whole(node.argument, values, deep + 1)
    return held?.type === 'ArrayExpression' && held.elements.length === 1 ? whole(held.elements[0], values, deep + 1) : held?.type === 'ArrayExpression' ? null : held
  }
  if (node.type === 'ConditionalExpression') {
    const [yes, no] = [node.consequent, node.alternate].map(bare)
    const isNothing = (e) => e.type === 'NullLiteral' || (e.type === 'ArrayExpression' && !e.elements.length) || (e.type === 'Identifier' && e.name === 'undefined')
    if (isNothing(no)) return whole(yes, values, deep + 1)
    if (isNothing(yes)) return whole(no, values, deep + 1)
  }
  return node
}

/** Whether these are what a person chooses from: `{ value: 'week', label: 'Неделя' }`. */
export const isChoice = ({ path, things }) => /option|choice/i.test(path) || things.every(({ node }) => whole(node, new Map())?.properties?.some((p) => nameOf(p.key) === 'value'))

/** Other lists whose things are of the same kind, like the lines of another section of a menu: they stand at the same place of another thing. */
export function kinOf(lists, path) {
  const own = lists.find((l) => l.path === path)
  const wayTo = ({ path, as = path }) => as.replace(/(^|\/)\d+(?=\/|$)/g, '$1*')
  /** What a thing takes from the function around its list is not there in a list of another one. */
  const scopeOf = ({ path, as }) => as && path.replace(/[^/]*$/, '')
  return own ? lists.filter((l) => l !== own && wayTo(l) === wayTo(own) && scopeOf(l) === scopeOf(own)) : []
}

/** `['park', ['/orders']]` is one thing with its parts, and no list. Things of a list are all alike. */
const areAlike = (things) => {
  const kinds = new Set(things.map((t) => (stringOf(t) !== null || t?.type === 'TemplateLiteral' ? 'string' : t?.type === 'ArrayExpression' ? 'list' : /Literal$/.test(t?.type) ? 'value' : 'other')))
  return kinds.size === 1 && !kinds.has('value')
}

const read = new Map() // Files by path and content.

/**
 * Every list of a file, also one that has a single thing by now. `path` is the way to it by the names around it, so it outlives changes of the code
 * beside it, and `as` the way to where a thing of another list takes it from, `[{ title: 'Парк', items: PARK }]`.
 * `named` holds what stands under a name in the constants of the file, `{ '/orders': { label: 'Заказы' } }`: a list may have only those names.
 * `keys` are the keys that the code puts a name into, `status.*` for t(`status.${name}`), and `sources` the files that it takes things from.
 * @returns {{ ast: object, lists: { path: string, as?: string, node: object, things: { node: object, body: object | null, said: { text: string, depth: number, start: number }[], ids: string[], made?: true, parts?: object[] }[] }[], named: Map<string, { text: string, depth: number, start: number }[]>, keys: string[], sources: string[] }}
 */
export function listsIn(file, code, ast) {
  const known = read.get(file)
  if (known?.code === code && !ast) return known.found
  const lists = []
  const values = new Map()
  const named = new Map()
  const keys = new Set()
  const taken = new Map()
  const used = new Map()
  const { program } = ast ?? parseSource(code, file)
  const uses = new Map()
  const gather = (node) => {
    if (node.type === 'Identifier') uses.set(node.name, (uses.get(node.name) ?? 0) + 1)
    // Nobody knows here what other files make of it.
    if (/^Export/.test(node.type) && node.declaration) for (const d of node.declaration.declarations ?? [node.declaration]) if (d.id?.name) uses.set(d.id.name, Infinity)
    const is = node.type === 'VariableDeclarator' ? node.init : node.type === 'FunctionDeclaration' && node
    // What stands for two things in one file tells of neither.
    if (is && node.id?.name) values.set(node.id.name, values.has(node.id.name) ? null : is)
    if (node.type === 'TemplateLiteral' && node.expressions.length === 1 && /\w[.:]$/.test(node.quasis[0].value.cooked)) keys.add(node.quasis.map((q) => q.value.cooked).join('*'))
    for (const child of children(node)) gather(child)
  }
  gather(program)
  for (const line of program.body)
    for (const { init } of (line.declaration ?? line).declarations ?? []) {
      const object = bare(init)
      if (object?.type !== 'ObjectExpression') continue
      for (const p of object.properties) if (p.type === 'ObjectProperty' && !p.computed) named.set(String(nameOf(p.key)), meantBy(p.value, values).said)
    }
  const visit = (node, names) => {
    const name = /^(VariableDeclarator|FunctionDeclaration|ClassMethod|ClassProperty|ObjectMethod|ObjectProperty|JSXAttribute)$/.test(node.type) ? nameOf(node.id ?? node.key ?? node.name) : node.type === 'JSXOpeningElement' ? nameOf(node.name) : null
    const way = typeof name === 'string' ? [...names, name] : names
    if (node.type === 'Identifier' && names.some((n) => typeof n === 'number')) used.set(bare(values.get(node.name)), names.join('/'))
    if (node.type === 'ObjectProperty' && !node.computed) return visit(node.value, way)
    if (node.type !== 'ArrayExpression') {
      for (const child of children(node)) visit(child, way)
      return
    }
    const path = way.join('/')
    const n = taken.get(path) ?? 0
    taken.set(path, n + 1)
    if (node.elements.length && node.elements.every(Boolean) && areAlike(node.elements.map((e) => whole(e, values)))) lists.push({ path: n ? `${path}#${n}` : path, node, things: node.elements.map((e) => ({ node: e, body: bodyOf(e, values, uses), ...meantBy(e, values) })) })
    node.elements.forEach((e, i) => e && visit(e, [...way, i]))
  }
  visit(program, [])
  for (const list of lists) if (used.has(list.node)) list.as = used.get(list.node)
  const found = { ast: ast ?? { program }, lists, named, keys: [...keys], sources: [...new Set(program.body.flatMap((line) => line.source?.value ?? []))] }
  if (!ast) read.set(file, { code, found })
  return found
}

/**
 * Which thing of a list each of the things side by side on the page is, or -1. Some may be missing on either side.
 * @param {(thing: number, item: number) => boolean} isSame
 * @returns {{ of: number[], ordered: boolean }} `ordered` is false when the page has put them in an order of its own
 */
export function pairUp(things, items, isSame) {
  const same = Array.from({ length: things }, (_, t) => Array.from({ length: items }, (_, i) => isSame(t, i)))
  const most = Array.from({ length: things + 1 }, () => new Array(items + 1).fill(0))
  for (let t = things - 1; t >= 0; t--) for (let i = items - 1; i >= 0; i--) most[t][i] = Math.max(most[t + 1][i], most[t][i + 1], same[t][i] ? most[t + 1][i + 1] + 1 : 0)
  const inOrder = new Array(items).fill(-1)
  for (let t = 0, i = 0; t < things && i < items; )
    if (same[t][i] && most[t][i] === most[t + 1][i + 1] + 1) inOrder[i++] = t++
    else if (most[t + 1][i] >= most[t][i + 1]) t++
    else i++
  const free = new Set(same.keys())
  const anyhow = inOrder.map((_, i) => {
    const t = [...free].find((t) => same[t][i]) ?? -1
    free.delete(t)
    return t
  })
  const count = (of) => of.filter((t) => t >= 0).length
  const ordered = count(inOrder) >= count(anyhow) * 0.7
  return { of: ordered ? inOrder : anyhow, ordered }
}

/** Between two things that are known those without a name are what stands there, when there are as many of them. */
export function fillGaps(of, things, isNameless) {
  const all = [...of]
  for (let i = 0, last = -1; i < of.length; i++) {
    const [from, first] = [i, last + 1]
    while (i < of.length && of[i] < 0) i++
    last = of[i] ?? things
    const gap = Array.from({ length: last - first }, (_, n) => first + n)
    if (gap.length === i - from && gap.every(isNameless)) all.splice(from, gap.length, ...gap)
  }
  return all
}

const spanOf = (code, { start, end, extra }) => (extra?.parenthesized ? { start: extra.parenStart, end: code.indexOf(')', end) + 1 } : { start, end })

/** Where each thing of a list stands, with the comments above it and the one after it on its line. */
function placesOf(code, { node, things }) {
  const spans = things.map((t) => spanOf(code, t.node))
  return spans.map(({ start, end }, i) => {
    const before = code.slice(i ? spans[i - 1].end : node.start + 1, start)
    const above = before.match(/\n((?:[^\S\n]*(?:\/\/[^\n]*|\/\*(?:(?!\*\/)[^])*\*\/)[^\S\n]*\n)+)[^\S\n]*$/)?.[1]
    const from = above ? start - (before.length - before.lastIndexOf(above)) + above.match(/^[^\S\n]*/)[0].length : start
    const after = code.slice(end, i < spans.length - 1 ? spans[i + 1].start : node.end - 1)
    const comma = after.match(/^\s*,/)?.[0].length ?? 0
    const note = after.slice(comma).match(/^[^\S\n]*(?:\/\/[^\n]*|\/\*[^\n]*?\*\/)(?=\r?\n|$)/)?.[0].length ?? 0
    return { from, start, end, comma: end + comma, hasComma: comma > 0, note: end + comma + note, alone: !code.slice(lineStart(code, from), from).trim() }
  })
}

/** What the code says of a thing, wherever it stands. */
export const thingOf = (code, node) => unmarked(code.slice(node.start, node.end)).replace(/\s+/g, ' ')
/** The same, whatever its words are. */
const shapeOf = (text) => text.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""')

/** The thing that an edit is about: by its code, or else by its place, when only its words are others by now. */
function find(code, lists, { path, index, was }) {
  const own = lists.filter((l) => l.path === path)
  const says = (list, i) => list.things[i] && thingOf(code, list.things[i].node)
  if (own.length && says(own[0], index) === was) return { list: own[0], index }
  for (const some of [own, lists]) {
    const same = some.flatMap((list) => list.things.flatMap((_, i) => (says(list, i) === was ? [{ list, index: i }] : [])))
    if (same.length === 1) return same[0]
  }
  if (own.length && shapeOf(says(own[0], index) ?? '') === shapeOf(was)) return { list: own[0], index }
  throw new EditError('Этот список в коде уже другой.')
}

/** The same in the code of a file. */
export function thingAt(file, code, edit) {
  const { list, index } = find(code, listsIn(file, code).lists, edit)
  return list.things[index]
}

/** The code of a copy. What the code tells things by is another in it, and so are the keys of its phrases. */
function copyOf(code, things, { node }, keys) {
  const s = new MagicString(code.slice(node.start, node.end))
  const said = (thing) => (whole(thing, new Map())?.properties ?? []).filter((p) => p.type === 'ObjectProperty' && !p.computed)
  const own = (thing) => said(thing).filter((p) => ['key', 'id', 'value', 'name'].includes(nameOf(p.key)) && p.value.type === 'StringLiteral')
  for (const { key, value } of said(node).filter((p) => ['key', 'id'].includes(nameOf(p.key)) && p.value.type === 'NumericLiteral')) {
    const all = things.flatMap((t) => said(t.node).flatMap((p) => (nameOf(p.key) === nameOf(key) ? p.value.value : [])))
    // Numbers that repeat tell nothing apart.
    if (all.every(Number.isInteger) && new Set(all).size === all.length) s.overwrite(value.start - node.start, value.end - node.start, String(Math.max(...all) + 1))
  }
  for (const { key, value } of own(node)) {
    // Words are what a person reads, and they stay.
    if (!/^[\w./:-]+$/.test(value.value) || /^\p{Lu}/u.test(value.value) || Object.hasOwn(keys, value.value)) continue
    const taken = new Set(things.flatMap((t) => own(t.node).flatMap((p) => (nameOf(p.key) === nameOf(key) ? p.value.value : []))))
    let n = 2
    while (taken.has(value.value + n)) n++
    s.appendLeft(value.end - 1 - node.start, String(n))
  }
  const rename = (inner) => {
    const text = stringOf(inner)
    if (text !== null && Object.hasOwn(keys, text)) s.overwrite(inner.start + 1 - node.start, inner.end - 1 - node.start, keys[text])
    else for (const child of children(inner)) rename(child)
  }
  rename(node)
  return unmarked(s.toString())
}

/** One thing of a list goes to the place of another, also `into` another list, gets a copy there or right after it, is told something else, or goes away. */
export function changeList(s, file, code, ast, edit) {
  const { lists } = listsIn(file, code, ast)
  const { list, index } = find(code, lists, edit)
  const at = placesOf(code, list)
  const own = at[index]
  const into = edit.into && find(code, lists, edit.into).list
  if (edit.act === 'copy') {
    const text = copyOf(code, list.things, list.things[index], edit.keys ?? {})
    if (edit.to === undefined) return void s.appendRight(own.end, `,${own.alone ? `\n${indentAt(code, own.start)}` : ' '}${text}`)
    const others = into ? placesOf(code, into) : at
    return put(s, code, others[Math.max(0, Math.min(others.length, edit.to) - 1)], edit.to <= 0, text)
  }
  if (edit.act === 'remove') return takeOut(s, code, list, at, index)
  if (edit.act === 'set') return tell(s, code, list.things[index].body, edit)
  if (into && into !== list) {
    takeOut(s, code, list, at, index)
    return putIn(s, code, list.things[index].node, own, placesOf(code, into), edit.to)
  }
  const order = at.map((_, i) => i)
  order.splice(Math.max(0, Math.min(at.length - 1, edit.to)), 0, ...order.splice(index, 1))
  for (const [i, from] of order.entries()) {
    if (from === i) continue
    const [place, thing] = [at[i], at[from]]
    s.overwrite(place.from, place.end, code.slice(thing.from, thing.end))
    const note = code.slice(thing.comma, thing.note)
    if (place.note === place.comma) s.appendLeft(place.comma, note)
    else if (note) s.overwrite(place.comma, place.note, note)
    else s.remove(place.comma, place.note)
  }
}

function takeOut(s, code, { node }, at, index) {
  const own = at[index]
  if (at.length === 1) return void s.remove(node.start + 1, node.end - 1)
  const last = index === at.length - 1
  const until = code.slice(own.note).match(/^[^\S\n]*\n/)?.[0].length
  // Where the last one has no comma, the one before it is the last now.
  if (last && !own.hasComma) s.remove(at[index - 1].comma - 1, at[index - 1].comma)
  if (own.alone && until) s.remove(lineStart(code, own.from), own.note + until)
  else if (last) s.remove(own.hasComma ? at[index - 1].comma : at[index - 1].note, own.hasComma ? own.comma : own.note)
  else s.remove(own.from, at[index + 1].from)
}

/** A thing of another list comes to the place `to`, and stands there the way its new neighbours do. */
function putIn(s, code, node, own, at, to) {
  const beside = at[Math.max(0, Math.min(at.length, to) - 1)]
  const textFrom = (start) => cut({ code }, { ...node, end: own.end }, start, indentAt(code, beside.start))
  const note = code.slice(own.comma, own.note)
  if (beside.alone) return put(s, code, beside, to <= 0, textFrom(own.from), note)
  // A comment that ends with its line would take the rest of the list along.
  const told = (comments) => comments.trim().replace(/\/\/[^\S\n]*(.*?)[^\S\n]*$/gm, '/* $1 */').replace(/\s*\n\s*/g, ' ')
  put(s, code, beside, to <= 0, [told(code.slice(own.from, own.start)), textFrom(own.start), told(note)].filter(Boolean).join(' '))
}
/** Something new stands right after one that is there, or before it. */
function put(s, code, beside, isFirst, text, note = '') {
  const line = `\n${indentAt(code, beside.start)}`
  if (isFirst) return void s.appendLeft(beside.from, beside.alone ? `${text},${note}${line}` : `${text}, `)
  if (!beside.alone) return void s.appendLeft(beside.end, `, ${text}`)
  if (!beside.hasComma) s.appendLeft(beside.end, ',')
  s.appendLeft(beside.note, `${line}${text}${beside.hasComma ? ',' : ''}${note}`)
}

/** A thing is told something else, or nothing of this any more: `{ key: 'sum', align: 'right' }`. */
function tell(s, code, body, { key, value }) {
  if (!body) throw new EditError('Эту настройку задаёт другое место кода.')
  const all = body.properties
  const index = all.findIndex((p) => p.type === 'ObjectProperty' && !p.computed && nameOf(p.key) === key)
  const quote = (code.slice(body.start, body.end).match(/["']/) ?? code.match(/["']/))?.[0] ?? "'"
  const text = typeof value === 'string' ? `${quote}${value.replace(/\\/g, '\\\\').replaceAll(quote, `\\${quote}`).replace(/\n/g, '\\n')}${quote}` : String(value)
  if (index >= 0 && value !== null) return void s.overwrite(all[index].value.start, all[index].value.end, text)
  const at = placesOf(code, { node: body, things: all.map((node) => ({ node })) })
  if (index >= 0) return takeOut(s, code, { node: body }, at, index)
  if (value === null) return
  const told = `${/^[\w$]+$/.test(key) ? key : `${quote}${key}${quote}`}: ${text}`
  if (!all.length) return void s.appendLeft(body.start + 1, ` ${told} `)
  // It is read before what draws the thing.
  const drawn = all.findIndex((p) => p.type === 'ObjectMethod' || (p.value && (isFunction(bare(p.value)) || /^JSX/.test(p.value.type))))
  put(s, code, at[Math.max(0, (drawn < 0 ? all.length : drawn) - 1)], drawn === 0, told)
}

/** What another list is known by when a thing is put into it: the one that stands there. */
export function placeIn(file, code, path, to) {
  const list = listsIn(file, code).lists.find((l) => l.path === path)
  if (!list) throw new EditError('Этот список в коде уже другой.')
  const index = Math.min(to, list.things.length - 1)
  return { path, index, was: thingOf(code, list.things[index].node) }
}

/** The same for a file without markup, or another `change` of it. What it takes from other files only for what is gone goes too. */
export function changeText(file, before, edit, change = changeList) {
  const parsed = (code) => {
    const ast = parseSource(code, file)
    const importNodes = ast.program.body.filter((n) => n.type === 'ImportDeclaration')
    return { code, ast, importNodes, imports: importNodes.flatMap((n) => n.specifiers.map((x) => ({ local: x.local.name }))) }
  }
  const was = parsed(before)
  const s = new MagicString(before)
  change(s, file, before, was.ast, edit)
  const now = parsed(s.toString())
  const rest = new MagicString(now.code)
  dropImports(rest, now, was)
  return rest.toString()
}
