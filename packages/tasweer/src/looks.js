// The classes of an element as its code has them. Some are always there, and of others the page shows one lot or another:
// `tab ${on ? "bold" : "faint"}`. A change goes to the words that are on the page now, or to all of them that say the same.
import { changeClasses, classKey, kinOf, tokens } from './classes.js'
import { EditError } from './errors.js'
import { madeBy } from './names.js'
import { bare, children } from './nodes.js'

/**
 * A string of the code that holds classes, and where it stands. `put` writes others in its place.
 * @typedef {{ start: number, raw: string, classes: string, put(s: import('magic-string').default, classes: string): void }} Words
 * @typedef {{ ways: (Words | null)[] }} Choice the code picks one of them, and null is one that comes from elsewhere
 * @typedef {{ target: string, classes: string, parts: (Words | Choice)[], spare?: Words }} Look `target` is the address that
 *   edits use, `classes` those that are always there, and `spare` a place for some when the code has none
 * @typedef {{ code: string, way: import('@babel/types').Node[], quote?: string }} Place the code, and all that makes names around a piece of it. `quote` is there in a file that is one component: its `class` takes a list or an object too, and new words get such quotes, as others may stand around the code itself
 */

/** Functions that make one string of all their classes. */
const JOINS = new Set(['cn', 'clsx', 'cx', 'classNames', 'classnames', 'twMerge', 'twJoin'])

const words = (start, raw, put) => ({ start, raw, classes: raw.trim(), put })
/** Words that are new stand in quotes like those beside them. */
const quoteIn = ({ start, end }, { code, quote }) => code.slice(start, end).match(/["']/)?.[0] ?? quote ?? '"'
const isString = ({ type, expressions }) => type === 'StringLiteral' || (type === 'TemplateLiteral' && !expressions.length)
const isNothing = ({ type, name, value }) => type === 'NullLiteral' || name === 'undefined' || (type === 'BooleanLiteral' && !value)

/** What the code of this file calls by a name, once and for all. One that other files know too is not only its own. */
function called(name, at) {
  const inner = at.way.findLastIndex((node) => node.type !== 'Program' && madeBy(node).has(name))
  const home = at.way[Math.max(0, inner)]
  // A block of Svelte may have lines of its own among its markup: `{@const tone = …}`.
  const lines = /^(BlockStatement|Program)$/.test(home?.type) ? home.body : home?.children
  if (!lines) return null
  for (const line of lines) {
    const node = line.type === 'FunctionDeclaration' && line.id.name === name ? line : line.kind === 'const' && line.declarations.find((d) => d.id.name === name)?.init
    if (node) return { ...at, node: bare(node), way: at.way.slice(0, at.way.indexOf(home) + 1) }
  }
  return null
}

/** All that a function may give back. */
function returnsOf(made, at) {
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
const nameOf = ({ computed, key }) => (computed ? null : (key?.name ?? key?.value))

/** So many names may lead from one to another. More of them is one that leads to itself. */
const DEEP = 12
/** What stands behind a name, `TONES[tone]` or `toneOf(state)`: everything it may be, and null for what this file does not have. */
function behind(e, from) {
  const at = { ...from, deep: (from.deep ?? 0) + 1 }
  if (at.deep > DEEP) return [null]
  if (/Function/.test(e.type)) return returnsOf(e, at)
  if (e.type === 'Identifier') return [called(e.name, at)]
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

/** All that an expression may turn out to be. */
function waysOf(node, at, quote = quoteIn(node, at)) {
  const e = bare(node)
  const { code } = at
  if (isString(e)) return [words(e.start, code.slice(e.start + 1, e.end - 1), (s, classes) => s.overwrite(e.start, e.end, code[e.start] + classes + code[e.start]))]
  if (isNothing(e)) return [words(e.start, '', (s, classes) => s.overwrite(e.start, e.end, quote + classes + quote))]
  if (e.type === 'ConditionalExpression') return [e.consequent, e.alternate].flatMap((way) => waysOf(way, at, quote))
  if (e.type !== 'LogicalExpression') return behind(e, at).flatMap((found) => (found ? waysOf(found.node, found) : null))
  if (e.operator !== '&&') return [e.left, e.right].flatMap((way) => (bare(way).type === 'LogicalExpression' ? null : waysOf(way, at, quote)))
  // `on && "bold"` has no words for the other case. It gets them as `on ? "bold" : "faint"`.
  const sign = code.indexOf('&&', e.left.end)
  return [...waysOf(e.right, at, quote), words(e.end, '', (s, classes) => s.overwrite(sign, sign + 2, '?').appendLeft(e.end, ` : ${quote}${classes}${quote}`))]
}

/** The items of `[…].filter(Boolean).join(" ")`. */
function itemsOf({ callee, arguments: [by] }) {
  const list = callee.property?.name === 'join' && by?.value === ' ' ? callee.object : null
  const all = list?.type === 'CallExpression' && list.callee.property?.name === 'filter' && list.arguments[0]?.name === 'Boolean' ? list.callee.object : list
  return all?.type === 'ArrayExpression' ? all.elements.filter(Boolean) : null
}

/** A template: a word that goes on in an expression, `text-${size}`, is not a class yet. */
function inTemplate({ start, quasis, expressions }, at) {
  const texts = quasis.map((q) => at.code.slice(q.start, q.end))
  const broken = texts.map(() => ({ first: false, last: false }))
  const between = expressions.map((expression, i) => {
    const [before, after] = [texts[i], texts[i + 1]]
    const left = before ? /\S$/.test(before) : i > 0
    const right = after ? /^\S/.test(after) : i < expressions.length - 1
    const { parts } = read(expression, at)
    if (!left && !right) return parts
    // It stands close to its neighbours, `tab${on ? " bold" : ""}`, and brings the gap along.
    const fits = (way) => way && (way.raw ? (!left || /^\s/.test(way.raw)) && (!right || /\s$/.test(way.raw)) : !(left && right))
    if (parts.length === 1 && (parts[0].ways ?? parts).every(fits)) {
      const spaced = (way) => ({ ...way, put: (s, classes) => way.put(s, classes && `${left ? ' ' : ''}${classes}${right ? ' ' : ''}`) })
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
    const put = (s, classes) => (classes ? s.overwrite(from, to, classes) : after ? s.remove(from, to + after) : s.remove(from - gap.length, to))
    return [words(from, own, put), ...(between[i] ?? [])]
  })
  return { parts, spare: words(start, '', (s, classes) => s.appendLeft(start + 1, /^\s/.test(texts[0]) ? classes : `${classes} `)) }
}

/** `{ 'font-bold': isOn }` in a list of classes: the words are there or not. */
function switched({ type, computed, key, value, shorthand }, at) {
  const own = computed ? null : (key?.value ?? key?.name)
  if (type !== 'ObjectProperty' || typeof own !== 'string') return [null]
  const quote = quoteIn(key, at)
  const put = (s, classes) => s.overwrite(key.start, key.end, `${quote}${classes}${quote}${shorthand ? `: ${at.code.slice(value.start, value.end)}` : ''}`)
  const without = () => { throw lost() }
  return [words(key.start, own, put), words(key.end, '', without)]
}

/** `class:font-bold={isOn}` of Svelte: a word that is there or not, in a place of its own beside `class`. */
function toggled({ start, end, expression, toggles: { name } }, { code }) {
  const on = code.slice(expression.start, expression.end)
  const put = (s, classes) => (classes ? s.overwrite(start, end, tokens(classes).map((cls) => `class:${cls}={${on}}`).join(' ')) : s.remove(start - code.slice(0, start).match(/\s*$/)[0].length, end))
  const without = () => { throw lost() }
  return { ways: [words(start, name, put), words(end, '', without)] }
}

/** @returns {Pick<Look, 'parts' | 'spare'>} */
function read(node, at) {
  const e = bare(node.type === 'JSXExpressionContainer' ? node.expression : node)
  if (isString(e)) return { parts: waysOf(e, at) }
  if (e.type === 'TemplateLiteral') return inTemplate(e, at)
  if (at.quote && e.type === 'ObjectExpression') return { parts: e.properties.map((p) => ({ ways: switched(p, at) })) }
  const items = at.quote && e.type === 'ArrayExpression' ? e.elements.filter(Boolean) : e.type === 'CallExpression' && (JOINS.has(e.callee.name) ? e.arguments : itemsOf(e))
  if (!items?.length) {
    const [found, ...others] = behind(e, at)
    return found && !others.length && !isNothing(e) ? read(found.node, found) : { parts: [{ ways: waysOf(e, at) }] }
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
  return { parts, spare: words(items[0].start, '', (s, classes) => s.appendLeft(items[0].start, `${quote}${classes}${quote}, `)) }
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
    if (!value) s.appendLeft(start, `class="${classes}" `)
    else if (isQuoted) s.appendLeft(start + 1, `${classes} `)
    else s.appendLeft(start, `"${classes} `).appendRight(value.end, '"')
  })
  return { target, classes: all.filter((part) => !part.ways).map((part) => part.classes).join(' '), parts: all, spare: spare ?? (value && value.type !== 'JSXExpressionContainer' ? undefined : made) }
}

/**
 * The same for `class` and `:class` of one tag of Vue. There is always a place for words of its own: a `class` beside the code.
 * @param {object[]} attrs
 */
export function lookOfBoth(attrs, at, target) {
  const isPlain = ({ value }) => value?.type === 'StringLiteral'
  const all = attrs.filter(({ value }) => value).sort((a, b) => isPlain(b) - isPlain(a))
  const parts = all.flatMap(({ value }) => read(value, at).parts)
  const { start } = attrs[0]
  const spare = all.some(isPlain) ? undefined : words(start, '', (s, classes) => s.appendLeft(start, `class="${classes}" `))
  // An address is known by its start, and code may begin right there.
  if (spare) spare.start = start - 0.5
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
    if (!value) return s.overwrite(start, end, `class="${classes}"`)
    const quote = quoteIn(value, at)
    s.overwrite(name.start, name.end, 'class:list').appendRight(value.expression.start, `[${quote}${classes}${quote}, `).appendLeft(value.expression.end, ']')
  })
  const spare = found.map((one) => one.spare).find(Boolean) ?? (value?.type === 'StringLiteral' ? undefined : made)
  return { target, classes: parts.filter((part) => !part.ways).map((part) => part.classes).join(' '), parts, spare }
}

/** The classes that come with other things, `<Icon {...ICON} />`: where they are written, null when that is not known, and undefined when there are none. */
export function classIn(spread, at) {
  const all = tablesOf(spread, at)
  const found = all.flatMap((table) => table?.node.properties.filter((p) => nameOf(p) === (at.quote ? 'class' : 'className')).map((p) => ({ ...table, node: p.value, short: p.shorthand })) ?? [])
  return found.length && all.length === 1 ? found.at(-1) : found.length ? null : undefined
}

/** Every class that an element may wear here. */
export const everyClass = (look) => (look?.parts ?? []).flatMap((part) => part.ways ?? [part]).flatMap((way) => tokens(way?.classes ?? ''))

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
