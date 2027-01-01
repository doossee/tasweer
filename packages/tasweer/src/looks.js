// The classes of an element as its code has them. Some are always there, and of others the page shows one lot or another:
// `tab ${on ? "bold" : "faint"}`. A change goes to the words that are on the page now, or to all of them that say the same.
import { changeClasses, classKey, kinOf, tokens } from './classes.js'
import { EditError } from './errors.js'
import { madeBy, namesOf } from './names.js'
import { bare, children } from './nodes.js'

/**
 * A string of the code that holds classes, and where it stands. `put` writes others in its place.
 * @typedef {{ start: number, raw: string, classes: string, put(s: import('magic-string').default, classes: string): void }} Words
 * @typedef {{ ways: (Words | null)[], table?: Table }} Choice the code picks one of them, and null is one that comes from elsewhere
 * @typedef {{ by: string, lines: [string, Place][] }} Table a table that they stand in, `TONES[tone]`: what picks one of them, and what there is for each value of it
 * @typedef {{ target: string, classes: string, parts: (Words | Choice)[], spare?: Words }} Look `target` is the address that
 *   edits use, `classes` those that are always there, and `spare` a place for some when the code has none
 * @typedef {{ code: string, way: import('@babel/types').Node[], quote?: string, quoted?: { start: number, end: number, quote: string }[], strings?: { start: number, end: number, quote: string }[], lists?: boolean }} Place the code, and all that makes names around a piece of it. `quote` is there in a file that is one component: its `class` takes a list or an object too, and new words get such quotes, as others may stand around the code itself: `quoted` are the pieces of it that they do stand around, and `strings` templates of Angular that are strings of the code. `lists` is set where `class={…}` of Svelte takes a list
 */

/** Functions that make one string of all their classes. */
export const JOINS = new Set(['cn', 'clsx', 'cx', 'classNames', 'classnames', 'twMerge', 'twJoin'])

const words = (start, raw, put) => ({ start, raw, classes: raw.trim(), put })
/** Words that are new stand in quotes like those beside them. */
const quoteIn = ({ start, end }, { code, quote }) => code.slice(start, end).match(/["']/)?.[0] ?? quote ?? '"'
/** The quotes of a piece of the code that a place is in. */
const quotesAt = (all = [], at) => all.find((one) => at >= one.start && at <= one.end)?.quote ?? null
const isAttribute = (code, start) => /=\s*$/.test(code.slice(Math.max(0, start - 9), start))
/** Classes between quotes. Others go around those that have such a sign themselves, `content-['x']`, where the place leaves any: an attribute may have two kinds, and code in one cannot have those of the attribute. */
export function inQuotes(classes, quote, start, { code, quoted, strings }, signs = isAttribute(code, start) ? ['"', "'"] : ['"', "'", '`']) {
  const [outer, whole] = [quotesAt(quoted, start), quotesAt(strings, start)]
  const sign = outer && classes.includes(outer) ? null : [quote, ...signs].find((one) => one !== outer && !(one === '`' && whole === '`') && !classes.includes(one))
  if (!sign) throw refused()
  return sign + classes + sign
}
const refused = () => new EditError('Такие кавычки в классах здесь не записать. Попросите Claude.')
/** How long the quotes of a string are. In a template that is a string itself they may have a sign before them: `class=\"p-4\"`. */
const leadOf = ({ start }, code) => (code[start] === '\\' ? 2 : 1)
/** The words of a string without the signs that keep its own quotes from ending it: `'content-[\'x\']'`. An attribute knows no such signs, and there they are a part of the class. */
function wordsIn({ start, end }, { code, strings }) {
  const lead = leadOf({ start }, code)
  const [text, own] = [code.slice(start + lead, end - lead), code[start + lead - 1]]
  const quote = quotesAt(strings, start) ?? (isAttribute(code, start) ? null : own)
  return { own, raw: quote && text.includes(`\\${quote}`) ? text.replace(new RegExp(`(?<!\\\\)((?:\\\\\\\\)*)\\\\${quote}`, 'g'), `$1${quote}`) : text }
}
const inAttribute = (classes) => `class=${inQuotes(classes, '"', 1, { code: '=' })}`
const isString = ({ type, expressions }) => type === 'StringLiteral' || (type === 'TemplateLiteral' && !expressions.length)
const isNothing = ({ type, name, value }) => type === 'NullLiteral' || name === 'undefined' || (type === 'BooleanLiteral' && !value)

/** `class=p-4` without quotes, which is right in HTML. */
const isUnquoted = (node) => node?.type === 'OpaqueExpression' && typeof node.value === 'string' && !node.value.includes('{')
/** Whether an attribute holds nothing but words. */
const isPlain = ({ value }) => value?.type === 'StringLiteral' || isUnquoted(value?.expression)

/** What a framework works out anew when something changes: `computed(() => …)` and `useMemo(() => …, [])` give what their function does, and `$derived(…)` is the value itself. */
export function workedOut(node) {
  if (node?.type !== 'CallExpression') return null
  const { callee, arguments: [made] } = node
  const name = callee.type === 'MemberExpression' ? `${callee.object.name}.${callee.property.name}` : callee.name
  if (name === '$derived') return made ?? null
  return /^(computed|(React\.)?useMemo|\$derived\.by)$/.test(name) && /Function/.test(made?.type) ? made : null
}

const changing = new WeakMap()
/** Names that the code of a file gives something else later on. */
function changedIn(program) {
  if (changing.has(program)) return changing.get(program)
  const names = new Set()
  changing.set(program, names)
  const visit = (node) => {
    if (node.type === 'AssignmentExpression') namesOf(node.left, names)
    for (const child of children(node)) visit(child)
  }
  visit(program)
  return names
}
/** The lines of the function or of the file that a name is made in, and the way to them. */
function linesWith(name, { way }) {
  const inner = way.findLastIndex((node) => node.type !== 'Program' && madeBy(node).has(name))
  const home = way[Math.max(0, inner)]
  // A block of Svelte may have lines of its own among its markup: `{@const tone = …}`.
  const lines = /^(BlockStatement|Program)$/.test(home?.type) ? home.body : home?.children
  return lines ? { lines, way: way.slice(0, way.indexOf(home) + 1) } : null
}
const shared = (line) => (line.type === 'ExportNamedDeclaration' && line.declaration) || line
/**
 * What the code of this file calls by a name, once and for all. One that other files know too is not only its own: whoever asks for `all` has to count those himself.
 * There a `let` counts as well, when nobody gives it anything else.
 */
export function called(name, at, all = false) {
  const { lines, way } = linesWith(name, at) ?? {}
  for (const one of lines ?? []) {
    const line = all ? shared(one) : one
    const made = line.declarations?.find((d) => d.id.name === name)?.init
    const isKept = line.kind === 'const' || workedOut(made) || (all && !changedIn(at.way[0]).has(name))
    const node = line.type === 'FunctionDeclaration' && line.id?.name === name ? line : isKept && made
    if (node) return { ...at, node: bare(node), way }
  }
  return null
}
/** The object that a name is taken out of, and what it is called in there: `const { card } = styles`. */
export function takenFrom(name, at) {
  const { lines, way } = linesWith(name, at) ?? {}
  for (const line of (lines ?? []).map(shared)) {
    const made = line.declarations?.find(({ id, init }) => init && id.type === 'ObjectPattern' && id.properties.some((p) => p.type === 'ObjectProperty' && p.value.name === name))
    const key = made && nameOf(made.id.properties.find((p) => p.value?.name === name))
    if (key && !changedIn(at.way[0]).has(name)) return { ...at, node: bare(made.init), way, key }
  }
  return null
}

/** All that a function may give back. */
export function returnsOf(made, at) {
  if (made.body.type !== 'BlockStatement') return [{ ...at, node: made.body, way: [...at.way, made] }]
  const found = []
  const visit = (node, way) => {
    if (node.type === 'ReturnStatement') found.push(node.argument && { ...at, node: node.argument, way })
    else if (!/Function|Class/.test(node.type)) for (const child of children(node)) visit(child, [...way, node])
  }
  visit(made.body, [...at.way, made])
  return found.length ? found : [null]
}

/** The objects that an expression may be, and null for one that this file does not have. */
function tablesOf(node, at) {
  const e = bare(node)
  if (e.type === 'ObjectExpression') return [{ ...at, node: e }]
  const either = e.type === 'ConditionalExpression' ? [e.consequent, e.alternate] : e.type === 'LogicalExpression' && e.operator !== '&&' ? [e.left, e.right] : null
  if (either) return either.flatMap((way) => tablesOf(way, at))
  return behind(e, at).flatMap((found) => (found ? tablesOf(found.node, found) : null))
}
export const nameOf = ({ computed, key }) => (computed ? null : (key?.name ?? key?.value))

/** So many names may lead from one to another. More of them is one that leads to itself. */
const DEEP = 12
/** What stands behind a name, `TONES[tone]` or `toneOf(state)`: everything it may be, and null for what this file does not have. */
function behind(e, from) {
  const at = { ...from, deep: (from.deep ?? 0) + 1 }
  if (at.deep > DEEP) return [null]
  if (/Function/.test(e.type)) return returnsOf(e, at)
  if (e.type === 'Identifier') return [called(e.name, at)]
  const own = workedOut(e)
  if (own) return /Function/.test(own.type) ? returnsOf(own, at) : [{ ...at, node: own }]
  if (e.type === 'CallExpression' && e.callee.type === 'Identifier') {
    const made = called(e.callee.name, at)
    return made && /Function/.test(made.node.type) ? returnsOf(made.node, made) : [null]
  }
  if (e.type !== 'MemberExpression') return [null]
  const name = e.computed ? e.property.value : e.property.name
  return tablesOf(e.object, at).flatMap((table) => {
    const lines = table?.node.properties.filter((p) => p.type !== 'ObjectProperty' || name === undefined || nameOf(p) === name)
    return lines?.length ? lines.map((line) => (line.type === 'ObjectProperty' ? { ...table, node: line.value } : null)) : null
  })
}

/** The setting that an expression asks for: `tone`, `props.tone`, and in Angular `tone()`. Null for what is more than that. */
function settingIn(node) {
  const e = bare(node)
  if (e.type === 'CallExpression') return e.arguments.length ? null : settingIn(e.callee)
  if (e.type === 'Identifier') return e.name
  return e.type === 'MemberExpression' && !e.computed && e.object.type === 'Identifier' ? `${e.object.name}.${e.property.name}` : null
}

/** The table that a setting picks a look from. */
function tableIn(node, at) {
  const e = bare(node)
  // `SIZES[size] ?? SIZES.md` has an answer for what the table does not know.
  if (e.type === 'LogicalExpression' && e.operator !== '&&') return tableIn(e.left, at)
  const by = e.type === 'MemberExpression' && e.computed ? settingIn(e.property) : null
  const [table, ...others] = by ? tablesOf(e.object, at) : []
  if (!table || others.length) return null
  return { by, lines: table.node.properties.filter((p) => p.type === 'ObjectProperty' && nameOf(p) != null).map((p) => [String(nameOf(p)), { ...table, node: p.value }]) }
}

/** All that an expression may turn out to be. */
function waysOf(node, at, quote = quoteIn(node, at)) {
  const e = bare(node)
  const { code } = at
  if (isString(e)) {
    const { own, raw } = wordsIn(e, at)
    return [words(e.start, raw, (s, classes) => s.overwrite(e.start, e.end, inQuotes(classes, own, e.start, at)))]
  }
  if (isNothing(e)) return [words(e.start, '', (s, classes) => s.overwrite(e.start, e.end, inQuotes(classes, quote, e.start, at)))]
  if (e.type === 'ConditionalExpression') return [e.consequent, e.alternate].flatMap((way) => waysOf(way, at, quote))
  if (e.type !== 'LogicalExpression') return behind(e, at).flatMap((found) => (found ? waysOf(found.node, found) : null))
  if (e.operator !== '&&') return [e.left, e.right].flatMap((way) => (bare(way).type === 'LogicalExpression' ? null : waysOf(way, at, quote)))
  // `on && "bold"` has no words for the other case. It gets them as `on ? "bold" : "faint"`.
  const sign = code.indexOf('&&', e.left.end)
  return [...waysOf(e.right, at, quote), words(e.end, '', (s, classes) => s.overwrite(sign, sign + 2, '?').appendLeft(e.end, ` : ${inQuotes(classes, quote, e.end, at)}`))]
}

/** The items of `[…].filter(Boolean).join(" ")`. */
export function itemsOf({ callee, arguments: [by] }) {
  const list = callee.property?.name === 'join' && by?.value === ' ' ? callee.object : null
  const all = list?.type === 'CallExpression' && list.callee.property?.name === 'filter' && list.arguments[0]?.name === 'Boolean' ? list.callee.object : list
  return all?.type === 'ArrayExpression' ? all.elements.filter(Boolean) : null
}

/** `"tab " + (on ? "bold" : "faint")` read as a template. Strings may also follow each other, and between two pieces of code there are words that nobody has written. */
function asTemplate(sum, code) {
  const itemsOf = (node) => (bare(node).type === 'BinaryExpression' && bare(node).operator === '+' ? [bare(node).left, bare(node).right].flatMap(itemsOf) : [bare(node)])
  const items = itemsOf(sum)
  const [quasis, expressions] = [[], []]
  for (const item of items) {
    const isNext = quasis.length === expressions.length
    if (isNext) quasis.push(isString(item) ? { start: item.start + leadOf(item, code), end: item.end - leadOf(item, code), of: item } : { start: item.start, end: item.start })
    if (!isNext || !isString(item)) expressions.push(item)
  }
  if (quasis.length === expressions.length) quasis.push({ start: sum.end, end: sum.end })
  const isOpen = !isString(items[0])
  return { start: (isOpen ? sum : items[0]).start, quasis, expressions, isOpen }
}

/** Puts classes into a part of a template that begins there, or of a string in a sum. That string gets other quotes when its own are in the classes. */
function putInto({ of }, start, from, to, at) {
  const { code, quoted } = at
  return (s, classes) => {
    const sign = code[of ? of.end - 1 : start]
    const isEnd = new RegExp(`(?<!\\\\)${sign}`).test(classes)
    const outer = quotesAt(quoted, from)
    if ((outer && classes.includes(outer)) || (isEnd && !of)) throw refused()
    if (!isEnd) return from === to ? s.appendLeft(from, classes) : s.overwrite(from, to, classes)
    const lead = leadOf(of, code)
    const text = `${code.slice(of.start + lead, from)}${classes}${code.slice(to, of.end - lead)}`.replaceAll(`\\${sign}`, sign)
    s.overwrite(of.start, of.end, inQuotes(text, sign, of.start, at))
  }
}

/** A template: a word that goes on in an expression, `text-${size}`, is not a class yet. */
function inTemplate({ start, quasis, expressions, isOpen }, at) {
  const texts = quasis.map((q) => at.code.slice(q.start, q.end))
  const broken = texts.map(() => ({ first: false, last: false }))
  /** What a neighbour says that is a string itself: `"tab " + "px-2 " + tone`. */
  const saidBy = (node) => (node && isString(bare(node)) ? at.code.slice(bare(node).start + 1, bare(node).end - 1) : '')
  const between = expressions.map((expression, i) => {
    const [before, after] = [texts[i] || saidBy(expressions[i - 1]), texts[i + 1] || saidBy(expressions[i + 1])]
    const left = before ? /\S$/.test(before) : i > 0
    const right = after ? /^\S/.test(after) : i < expressions.length - 1
    const { parts } = read(expression, at)
    if (!left && !right) return parts
    // It stands close to its neighbours, `tab${on ? " bold" : ""}`, and brings the gap along.
    const fits = (way) => way && (way.raw ? (!left || /^\s/.test(way.raw)) && (!right || /\s$/.test(way.raw)) : !(left && right))
    if (parts.length === 1 && (parts[0].ways ?? parts).every(fits)) {
      const spaced = (way) => ({ ...way, put: (s, classes) => way.put(s, classes ? `${left ? ' ' : ''}${classes}${right ? ' ' : ''}` : left && right ? ' ' : '') })
      return parts[0].ways ? [{ ways: parts[0].ways.map(spaced) }] : [spaced(parts[0])]
    }
    if (left) broken[i].last = true
    if (right) broken[i + 1].first = true
    return [{ ways: [null] }]
  })
  const parts = texts.flatMap((text, i) => {
    const [, lead, gap, kept] = text.match(broken[i].first ? /^(\S*)(\s*)(.*)$/s : /^()(\s*)(.*)$/s)
    const own = kept.replace(broken[i].last ? /\s*\S*$/ : /\s*$/, '')
    if (!own) return between[i] ?? []
    const from = quasis[i].start + lead.length + gap.length
    const to = from + own.length
    const after = kept.slice(own.length).match(/^\s*/)[0].length
    // Nothing is left of it but one gap between its neighbours.
    const put = (s, classes) => (classes ? putInto(quasis[i], start, from, to, at)(s, classes) : after ? s.remove(from, to + after) : s.remove(from - gap.length, to))
    return [words(from, own, put), ...(between[i] ?? [])]
  })
  // A sum that begins with code has no quotes yet.
  if (isOpen) return { parts, spare: words(start - 0.5, '', (s, classes) => s.appendLeft(start, `${inQuotes(`${classes} `, at.quote ?? '"', start, at)} + `)) }
  return { parts, spare: words(start, '', (s, classes) => putInto(quasis[0], start, quasis[0].start, quasis[0].start, at)(s, /^\s/.test(texts[0]) ? classes : `${classes} `)) }
}

/** `{ 'font-bold': isOn }` in a list of classes: the words are there or not. */
function switched({ type, computed, key, value, shorthand }, at) {
  const own = computed ? null : (key?.value ?? key?.name)
  if (type !== 'ObjectProperty' || typeof own !== 'string') return [null]
  const quote = quoteIn(key, at)
  const put = (s, classes) => s.overwrite(key.start, key.end, `${inQuotes(classes, quote, key.start, at, ['"', "'"])}${shorthand ? `: ${at.code.slice(value.start, value.end)}` : ''}`)
  const without = () => { throw lost() }
  return [words(key.start, own, put), words(key.end, '', without)]
}

/** `class:font-bold={isOn}` of Svelte and `[class.font-bold]="isOn"` of Angular: a word that is there or not, in a place of its own beside `class`. */
function toggled({ start, end, expression, toggles: { name, write = (cls, on) => `class:${cls}={${on}}` } }, { code }) {
  const on = code.slice(expression.start, expression.end)
  const put = (s, classes) => {
    // One in the settings of a class is no attribute.
    if (!write) throw lost()
    if (classes) s.overwrite(start, end, tokens(classes).map((cls) => write(cls, on)).join(' '))
    else s.remove(start - code.slice(0, start).match(/\s*$/)[0].length, end)
  }
  const without = () => { throw lost() }
  return { ways: [words(start, name, put), words(end, '', without)] }
}

/** @returns {Pick<Look, 'parts' | 'spare'>} */
function read(node, at) {
  const e = bare(node.type === 'JSXExpressionContainer' ? node.expression : node)
  if (isString(e)) return { parts: waysOf(e, at) }
  if (isUnquoted(e)) return { parts: [words(e.start, e.value, (s, classes) => s.overwrite(e.start, e.end, inQuotes(classes, '"', e.start, at)))] }
  if (e.type === 'TemplateLiteral') return inTemplate(e, at)
  if (e.type === 'BinaryExpression' && e.operator === '+') return inTemplate(asTemplate(e, at.code), at)
  if (at.quote && e.type === 'ObjectExpression') return { parts: e.properties.map((p) => ({ ways: switched(p, at) })) }
  const items = at.quote && e.type === 'ArrayExpression' ? e.elements.filter(Boolean) : e.type === 'CallExpression' && (JOINS.has(e.callee.name) ? e.arguments : itemsOf(e))
  if (!items?.length) {
    const [found, ...others] = behind(e, at)
    if (found && !others.length && !isNothing(e)) return read(found.node, found)
    const table = tableIn(e, at)
    return { parts: [{ ways: waysOf(e, at), ...(table && { table }) }] }
  }
  const quote = quoteIn(e, at)
  const parts = items.flatMap((item, i) => {
    const all = read(item, at).parts
    const [first] = all
    if (all.length !== 1 || first.ways || items.length < 2 || !isString(bare(item))) return all
    // One that is left without words goes, together with its comma.
    const [from, to] = i ? [items[i - 1].end, item.end] : [item.start, items[1].start]
    return [{ ...first, put: (s, classes) => (classes ? first.put(s, classes) : s.remove(from, to)) }]
  })
  return { parts, spare: words(items[0].start, '', (s, classes) => s.appendLeft(items[0].start, `${inQuotes(classes, quote, items[0].start, at)}, `)) }
}

/** Whether a component has words of its own for what it is not told: `({ className = "" }) =>`. */
const isFilled = (name, { way }) => {
  const home = way.findLast((node) => madeBy(node).has(name))
  return Boolean(home?.params?.some(({ type, properties }) => type === 'ObjectPattern' && properties.some(({ value }) => value?.type === 'AssignmentPattern' && value.left.name === name && isString(value.right))))
}

/**
 * A place for words of its own in a block that only wears what its component is given: `className={className}` becomes `className={`mt-4 ${className}`}`,
 * and in a file that knows a function for that `className={cn("mt-4", className)}`.
 */
function besideGiven(node, at) {
  const e = bare(node.expression ?? node)
  const given = e.type === 'LogicalExpression' && e.operator !== '&&' && (isNothing(e.right) || e.right.value === '') ? bare(e.left) : e
  const name = given.type === 'Identifier' ? given.name : /^(Optional)?MemberExpression$/.test(given.type) && !given.computed ? given.property.name : ''
  if (!/class(name)?$/i.test(name)) return undefined
  const join = at.way[0]?.body.flatMap((line) => line.specifiers ?? []).find(({ local }) => JOINS.has(local?.name))?.local.name
  const quote = at.code.match(/\bfrom\s+(["'])/)?.[1] ?? '"'
  // `{ className }` is a name and its value in one.
  const key = at.short ? `${name}: ` : ''
  return words(e.start, '', (s, classes) => {
    if (join) return s.appendLeft(e.start, `${key}${join}(${quote}${classes}${quote}, `).appendRight(e.end, ')')
    const code = at.code.slice(given.start, given.end)
    s.overwrite(e.start, e.end, `${key}\`${classes} \${${code}${isFilled(name, at) ? '' : ` ?? ${quote}${quote}`}}\``)
  })
}

/**
 * What the value of `className` says, or null when all of it comes from elsewhere and there is no place for words beside it.
 * @param {Place} at
 * @returns {Look | null}
 */
export function lookOf(node, at, target) {
  const { parts, spare } = read(node, at)
  const always = parts.filter((part) => !part.ways)
  const isSaid = always.length > 0 || parts.some(({ ways }) => ways.some((way) => way?.classes))
  const place = isSaid ? spare : at.quote ? undefined : besideGiven(node, at)
  return isSaid || place ? { target, classes: always.map((part) => part.classes).join(' '), parts, spare: place } : null
}

/** Whether some code for `class` may give a list or an object, and not one string: `{ 'font-bold': isOn }`, or something that comes from elsewhere. */
function mayBeList(node, at) {
  const e = bare(node)
  if (/^(Array|Object)Expression$/.test(e.type)) return true
  if (e.type === 'ConditionalExpression') return [e.consequent, e.alternate].some((one) => mayBeList(one, at))
  if (e.type === 'LogicalExpression') return mayBeList(e.right, at) || (e.operator !== '&&' && mayBeList(e.left, at))
  return (e.type === 'Identifier' || Boolean(workedOut(e))) && behind(e, at).some((found) => !found || mayBeList(found.node, found))
}

/**
 * The same for `class` and all the `class:bold={isOn}` of one tag of Svelte. There is always a place for words of its own: in `class`, before the code that it has.
 * @param {object[]} attrs
 */
export function lookOfTag(attrs, at, target) {
  const { value } = attrs.find((attr) => attr.type === 'JSXAttribute') ?? {}
  const { parts = [], spare } = value ? read(value, at) : {}
  const all = [...parts, ...attrs.flatMap((attr) => (attr.toggles ? toggled(attr, at) : []))]
  const { start } = value ?? attrs[0]
  const isQuoted = value && /["']/.test(at.code[start])
  const made = words(start - 0.5, '', (s, classes) => {
    if (!value) s.appendLeft(start, `${inAttribute(classes)} `)
    else if (isQuoted) s.appendLeft(start + 1, `${classes} `)
    else if (at.lists && mayBeList(value.expression, at)) s.appendRight(value.expression.start, `[${inQuotes(classes, quoteIn(value, at), value.expression.start, at)}, `).appendLeft(value.expression.end, ']')
    else s.appendLeft(start, `"${classes} `).appendRight(value.end, '"')
  })
  const beside = value && isPlain({ value }) ? undefined : made
  return { target, classes: all.filter((part) => !part.ways).map((part) => part.classes).join(' '), parts: all, spare: spare ?? beside, beside }
}

/**
 * The same for `class` and `:class` of one tag of Vue. There is always a place for words of its own: a `class` beside the code.
 * @param {object[]} attrs
 */
export function lookOfBoth(attrs, at, target) {
  const all = attrs.filter(({ value }) => value).sort((a, b) => isPlain(b) - isPlain(a))
  const parts = all.flatMap(({ value }) => read(value, at).parts)
  const { start } = attrs[0]
  const spare = all.some(isPlain) ? undefined : words(start, '', (s, classes) => s.appendLeft(start, `${inAttribute(classes)} `))
  // An address is known by its start, and code may begin right there.
  if (spare) spare.start = start - 0.5
  return { target, classes: parts.filter((part) => !part.ways).map((part) => part.classes).join(' '), parts, spare }
}

/**
 * The same for one tag of Angular, with its `class`, `[class]` and all the `[class.bold]`, or for `host` of a component, which says the same of the tag that it
 * stands in. There is always a place for words of its own: a `class` beside the code.
 * @param {object[]} attrs
 */
export function lookOfAll(attrs, at, target) {
  const all = attrs.filter(({ value, toggles }) => value || toggles).sort((a, b) => isPlain(b) - isPlain(a))
  const found = all.map((attr) => (attr.toggles ? { parts: [toggled(attr, at)] } : read(attr.value, at)))
  const parts = found.flatMap((one) => one.parts)
  const { start, isSetting } = attrs[0]
  // An address is known by its start, and code may begin right there.
  const made = words(start - 0.5, '', (s, classes) => s.appendLeft(start, isSetting ? `class: ${inQuotes(classes, "'", start, at)}, ` : `${inAttribute(classes)} `))
  const own = attrs[0].isSetting === undefined ? null : found.map(({ spare }) => spare).find(Boolean)
  const spare = all.some(isPlain) ? undefined : (own ?? (isSetting === false ? undefined : made))
  // `classes(() => badge({ tone: this.tone() }))` has all of it from elsewhere.
  if (!spare && parts.every(({ ways }) => ways && !ways.some((way) => way?.classes))) return null
  return { target, classes: parts.filter((part) => !part.ways).map((part) => part.classes).join(' '), parts, spare }
}

/**
 * The same for `class` and `class:list` of one tag of Astro. Where all of it is code, that and words of its own make a list: `class:list={["mt-4", tone]}`.
 * @param {object[]} attrs
 */
export function lookOfList(attrs, at, target) {
  const all = attrs.filter(({ value }) => value)
  const found = all.map(({ value }) => read(value, at))
  const parts = found.flatMap((one) => one.parts)
  const { name, value, start, end } = all.at(-1) ?? attrs[0]
  // An address is known by its start, and code may begin right there.
  const made = words(start - 0.5, '', (s, classes) => {
    if (!value) return s.overwrite(start, end, inAttribute(classes))
    const list = `[${inQuotes(classes, quoteIn(value, at), value.expression.start, at)}, `
    s.overwrite(name.start, name.end, 'class:list').appendRight(value.expression.start, list).appendLeft(value.expression.end, ']')
  })
  const beside = isPlain({ value }) ? undefined : made
  return { target, classes: parts.filter((part) => !part.ways).map((part) => part.classes).join(' '), parts, spare: found.map((one) => one.spare).find(Boolean) ?? beside, beside }
}

/** The classes that come with other things, `<Icon {...ICON} />`: where they are written, null when that is not known, and undefined when there are none. */
export function classIn(spread, at) {
  const all = tablesOf(spread, at)
  const found = all.flatMap((table) => table?.node.properties.filter((p) => nameOf(p) === (at.quote ? 'class' : 'className')).map((p) => ({ ...table, node: p.value, short: p.shorthand })) ?? [])
  return found.length && all.length === 1 ? found.at(-1) : found.length ? null : undefined
}

/** Every class that an element may wear here. */
export const everyClass = (look) => (look?.parts ?? []).flatMap((part) => part.ways ?? [part]).flatMap((way) => tokens(way?.classes ?? ''))

/** What of a look stands in the tag itself: words behind a name, `const box = 'box'`, may be those of other blocks too. */
export function ownOf({ parts, spare, beside }, { start, end }) {
  const isIn = (one) => Boolean(one) && one.start >= start && one.start < end
  return { parts: parts.filter(({ ways, ...words }) => (ways ? ways.every((way) => !way || isIn(way)) : isIn(words))), spare: [spare, beside].find(isIn) }
}

/** The words that are on the page now. `picked` says which of the ways it shows, choice by choice. */
function shownIn(parts, picked) {
  let nth = 0
  return parts.map((part) => (part.ways ? (part.ways[picked[nth++]] ?? null) : part))
}

/** The classes that the page shows now. */
export const classesNow = ({ parts }, picked = []) => shownIn(parts, picked).flatMap((way) => way?.classes || []).join(' ')

const lost = () => new EditError('У этого блока несколько видов, и по странице не видно, какой из них сейчас. Попросите Claude.')

/**
 * Writes another look: the changes are those of the classes that are on the page now. With `alone` they are for this state
 * and no other: these are the classes from before, and the other states get what they had of them.
 */
export function redress(s, { parts, spare }, { changes, picked = [], alone }) {
  const now = shownIn(parts, picked)
  const own = alone === undefined ? null : parts.findIndex((part, i) => part.ways?.every(Boolean) && now[i])
  if (own === -1) throw lost()
  const given = new Map()
  /** Words behind a name may be here twice. */
  const give = (home, key, next) => given.set(home.start, { home, changes: { ...given.get(home.start)?.changes, [key]: next } })
  const alike = (part, way) => part.ways.filter((one) => one?.classes === way.classes)
  for (const [key, next] of Object.entries(changes)) {
    const kin = kinOf(key)
    const said = (way) => tokens(way?.classes ?? '').findLast((cls) => classKey(cls) === key)
    /** What it says about the same thing: a padding on one side is about the padding too. */
    const says = (way) => tokens(way?.classes ?? '').filter((cls) => kinOf(classKey(cls)) === kin).sort().join(' ')
    let at = now.findLastIndex(said)
    if (own !== null && !parts[at]?.ways) {
      const was = said({ classes: alone })
      if (at >= 0) give(parts[at], key, null)
      for (const way of parts[own].ways) give(way, key, alike(parts[own], now[own]).includes(way) ? next : (said(way) ?? was ?? null))
      continue
    }
    if (at < 0 && !next) continue
    // What another way says would be at odds with words that are always there.
    if (at < 0) at = parts.findIndex((part) => part.ways?.some(says))
    if (at < 0) at = now.findLastIndex(says)
    if (at < 0) at = parts.findIndex((part) => !part.ways)
    if (at < 0 && !spare) at = parts.findIndex((part) => part.ways.some(Boolean))
    if (at < 0) give(spare, key, next)
    else if (!parts[at].ways) give(parts[at], key, next)
    else {
      const { ways } = parts[at]
      const same = ways.every((way) => way && says(way) === says(ways[0]))
      if (!same && !now[at]) throw lost()
      for (const way of same ? ways : alike(parts[at], now[at])) give(way, key, next)
    }
  }
  for (const { home, changes: its } of given.values()) {
    const next = changeClasses(home.classes, its)
    if (next !== tokens(home.classes).join(' ')) home.put(s, next)
  }
}
