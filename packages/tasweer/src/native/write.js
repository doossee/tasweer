// Another look of a block in an app on React Native: into a style that the code has, or into a new one for this block alone.
import { attrNode, setAttr } from '../attrs.js'
import { EditError } from '../errors.js'
import { addImports, quoteOf } from '../imports.js'
import { changed, ofLines } from '../inline.js'
import { brackets, step } from '../layout.js'
import { renamed } from '../names.js'
import { bare, children } from '../nodes.js'
import { addLines } from './lines.js'
import { numbered, numberIn, numbersIn, placesIn } from './places.js'
import { aboutOf, FAMILIES, isShare, sayAll, valueFor } from './styles.js'
import { isLaidOver } from './tags.js'

const worked = () => new EditError('Это значение считает код, здесь его не изменить. Попросите Claude.')
const strange = (value) => new EditError(`На телефоне нет такого значения: ${value}.`)
const NUMBER = /^-?(\d+\.?\d*|\.\d+)$/

/** Whether a value is only written down here, and no choice is made with it. Names that the file has for its own numbers may be added up. */
function isPlain(node, isFixed) {
  const e = bare(node)
  if (/^(String|Numeric|Null|Boolean)Literal$/.test(e.type) || (e.type === 'TemplateLiteral' && !e.expressions.length)) return true
  if (e.type === 'ObjectExpression') return e.properties.every((p) => p.type === 'ObjectProperty' && !p.computed && isPlain(p.value, isFixed))
  if (e.type === 'ArrayExpression') return e.elements.every((one) => one && one.type !== 'SpreadElement' && isPlain(one, isFixed))
  if (e.type === 'UnaryExpression') return isPlain(e.argument, isFixed)
  let root = e
  while (root.type === 'MemberExpression' && (!root.computed || /Literal$/.test(root.property.type))) root = bare(root.object)
  if (root.type === 'Identifier') return true
  const isSum = (one) => /^(Numeric|String)Literal$/.test(one.type) || isFixed(one) || (one.type === 'BinaryExpression' && [one.left, one.right].map(bare).every(isSum))
  return e.type === 'BinaryExpression' && isSum(e)
}

/** Tells of a value whether the file has a name for it once and for all. */
function fixedIn({ imports, ast }) {
  const fixed = new Set([...imports.map(({ local }) => local), ...ast.program.body.flatMap((line) => (line.declaration ?? line).declarations?.map(({ id }) => id.name) ?? [])])
  return (node) => { let root = bare(node); while (root.type === 'MemberExpression') root = bare(root.object); return root.type === 'Identifier' && fixed.has(root.name) }
}
/** Words of CSS for how a block shares the room with others. */
const SHARES = { none: '0 0 auto', auto: '1 1 auto', initial: '0 1 auto' }
/** Whether the code only writes a value down, and does not work it out. */
export const isSaid = (mod, value) => isPlain(value, fixedIn(mod))

/** What a style says, name by name. `text` is null where the code works the value out. */
function saidIn(mod, object) {
  const { code } = mod
  const isFixed = fixedIn(mod)
  const [number = ''] = numberIn(code, object)
  return ofLines(code, { ...object, start: object.start + number.length }, (key, said) => ({ name: key, key, text: isPlain(said, isFixed) ? code.slice(said.start, said.end) : null, isNumber: said.type === 'NumericLiteral' }))
}

/** The names in a style, each with 0 where the code works its value out. */
export const saysOf = (mod, object) => Object.fromEntries(saidIn(mod, object).lines.flatMap(({ key, text }) => (key ? [[key, text === null ? 0 : 1]] : [])))

/** How the code writes words: between the quotes that the file has, and weights of letters as it has those. */
function writerOf(mod) {
  const quote = quoteOf(mod)
  const isHeavy = /\bfontWeight:\s*\d/.test(mod.code)
  /** @param {[string, number | string][]} [names] what the project calls its sizes, where the code has one of them here, and its colours */
  return (key, css, names = []) => {
    if (isShare(key, css)) return css.replace(/ ?\/ ?/, ' / ')
    const value = valueFor(key, css)
    if (value === undefined) throw strange(css)
    const name = names.find(([, one]) => one === value || one === css)?.[0]
    if (name !== undefined || typeof value === 'number') return name ?? String(value)
    if (key === 'fontWeight' && isHeavy && NUMBER.test(value)) return value
    return quote + value.replace(/\\/g, '\\\\').replaceAll(quote, `\\${quote}`) + quote
  }
}

/**
 * What the names of a style are to say, for lines of CSS that are to be others.
 * @param {{ key: string, text: string | null }[]} said
 * @param {Record<string, { value: string | null, names?: [string, number][], isExact?: boolean }>} wanted
 * @returns {Map<string, string | null>} null for a name that goes
 */
export function putsFor(said, wanted, write) {
  const puts = new Map()
  const put = (all) => { for (const [key, text] of all) puts.set(key, text) }
  const left = new Set(Object.keys(wanted).filter((line) => !wanted[line].isHidden))
  for (const family of FAMILIES) {
    if (!family.lines.some((line) => left.has(line))) continue
    const names = [...family.all, ...family.pairs.flatMap((pair) => pair.names), ...family.each.flat()]
    const wishes = family.lines.map((line, i) => { const wish = wanted[line]; return wish && (wish.value ? write(family.each[i][0] ?? family.all[0], wish.value, wish.names) : wish.value) })
    const found = sayAll(family, said.filter(({ key }) => names.includes(key)), wishes, family.lines.map((line) => Boolean(wanted[line]?.isExact)), family.lines.map((line) => Boolean(wanted[line]?.isHidden)))
    if (!found) throw worked()
    put(found)
    for (const line of family.lines) left.delete(line)
  }
  /** Some names that say one thing together get others in their place. */
  const instead = (there, next) => {
    if (there.some(({ text }) => text === null)) throw worked()
    put(there.filter(({ key }) => !(key in next)).map(({ key }) => [key, null]))
    put(Object.entries(next).filter(([key, text]) => said.find((one) => one.key === key)?.text !== text))
  }
  for (const line of left) {
    const { value, names } = wanted[line]
    const there = said.filter(({ key }) => aboutOf(key).lines.includes(line))
    if (line === 'flex') {
      const all = said.filter(({ key }) => /^flex(Grow|Shrink|Basis)?$/.test(key))
      const [grow, shrink, basis] = (SHARES[value] ?? value)?.split(' ') ?? []
      const isShared = basis === '0%' && shrink === '1'
      instead(all, value === null ? {} : isShared ? { flex: grow } : { flexGrow: grow, flexShrink: shrink, ...(basis !== 'auto' && { flexBasis: write('flexBasis', basis, names) }) })
    } else if (line === 'box-shadow') {
      const all = [...there, ...said.filter(({ key }) => key === 'elevation')]
      instead(all, value === null || (value === 'none' && all.length) ? {} : { boxShadow: write('boxShadow', value) })
    } else {
      const key = there.at(-1)?.key ?? line.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
      // `flex: 1` says more than how it grows.
      if (value === null && there.some((one) => aboutOf(one.key).lines.length > 1)) throw worked()
      instead(there.filter((one) => aboutOf(one.key).lines.length < 2), value === null ? {} : { [aboutOf(key).lines.length > 1 ? 'flexGrow flexShrink flexBasis'.split(' ').find((one) => aboutOf(one).lines[0] === line) : key]: write(key, value, names) })
    }
  }
  return puts
}

/** What all changes of an edit come to, line by line. */
const wantedIn = (changes) => Object.fromEntries([...Object.values(changes).flatMap(({ hidden = [] }) => hidden.map((line) => [line, { isHidden: true }])), ...Object.values(changes).flatMap(({ css, names, exact }) => Object.entries(css).map(([line, value]) => [line, { value, ...(names && { names }), ...(exact?.includes(line) && { isExact: true }) }]))])

/** A style of the code with other lines in it. Null when nothing is left of it. What it has `taken` from another one, `...base`, is said to be nothing. */
function restyled(mod, object, wanted, taken = []) {
  const style = { ...saidIn(mod, object), isReady: true, quote: quoteOf(mod) }
  const puts = putsFor(style.lines.filter(({ key }) => key), wanted, writerOf(mod))
  const lineOf = (key) => style.lines.findLast((line) => line.key === key)
  /** What is about the same sides or corners stands together. */
  const nearOf = (key) => { const family = FAMILIES.find((one) => one.lines.includes(aboutOf(key).lines[0])); return family && style.lines.findLast((line) => line.key && family.lines.includes(aboutOf(line.key).lines[0])) }
  const [own, more] = [new Map(), []]
  const gone = new Set()
  for (const [key, text] of puts) {
    const line = lineOf(key)
    if (text === null) for (const one of style.lines) one.key === key && gone.add(one)
    else if (line) own.set(line, text)
    else more.push([key, text, nearOf(key)])
  }
  // `...base` goes before all that is said in front of it.
  const last = style.lines.findLastIndex(({ key }) => !key)
  for (const one of more) if (one[2] && style.lines.indexOf(one[2]) < last) one[2] = style.lines[last]
  for (const key of taken) if (last >= 0 && !own.has(lineOf(key)) && !puts.get(key)) more.push([key, 'undefined', style.lines.at(-1)])
  return { start: style.start, end: style.end, text: changed(style, { puts: own, gone, more }) }
}

/** A new style, on one line or, where it is one of a table, like the others there. */
const freshOf = (mod, wanted) => [...putsFor([], wanted, writerOf(mod))].filter(([, text]) => text !== null).map(([key, text]) => `${key}: ${text}`)

/** Puts one more style into a table, behind all others and written the way that they are. */
function addTo(s, { code }, { node }, entry, lines) {
  const last = node.properties.at(-1)
  if (!last) return s.overwrite(node.start, node.end, `{\n${step(code)}${entry}: {\n${lines.map((line) => `${step(code).repeat(2)}${line},\n`).join('')}${step(code)}},\n}`)
  const lead = code.slice(0, last.start).match(/\s*$/)[0]
  const indent = lead.match(/[^\n]*$/)[0]
  const inner = last.value?.type === 'ObjectExpression' && last.value.properties.length ? code.slice(0, last.value.properties[0].start).match(/\s*$/)[0] : `\n${indent}${step(code)}`
  const isApart = lead.includes('\n') && inner.includes('\n')
  const body = isApart ? `{${lines.map((line) => `${inner}${line},`).join('')}\n${indent}}` : `{ ${lines.join(', ')} }`
  const after = code.slice(last.end, node.end - 1)
  const [comma = ''] = after.match(/^\s*,/) ?? []
  const [remark] = after.slice(comma.length).match(/^([ \t]*(\/\/[^\r\n]*|\/\*[^\r\n]*?\*\/))?/)
  // A remark on the same line is about the last one, and stays with it.
  if (!comma) s.appendLeft(last.end, ',')
  s.appendLeft(last.end + comma.length + remark.length, `${lead}${entry}: ${body}${comma && ','}`)
}

/** Several styles made into one: `StyleSheet.flatten([styles.card, styles.wide])`. */
const isFlat = ({ type, callee, arguments: given }) => type === 'CallExpression' && callee.property?.name === 'flatten' && given.length === 1

/** Two styles put together: `StyleSheet.compose(styles.card, style)`. It takes no third one. */
const isPair = ({ type, callee, arguments: given }) => type === 'CallExpression' && callee.property?.name === 'compose' && given.length === 2

/** The styles in a tag keep their numbers when one of them goes, or another one comes. */
function keepNumbers(s, mod, { id, prop, nth }) {
  for (const [n, { node }] of numbersIn(mod, id, prop)) if (n !== nth && !numberIn(mod.code, node).length) s.appendRight(node.start + 1, numbered(n))
}

/** Gives a tag one more style, behind its own and before what the code puts on for a while and what comes from outside. With `isLast` only that stays behind it, and with `isObject` all of them become one. */
function wear(s, mod, element, prop, text, { isLast, isObject }) {
  const attr = attrNode(element, prop)
  if (!attr) return setAttr(s, mod, element, prop, { code: text })
  if (attr.value?.type !== 'JSXExpressionContainer') throw worked()
  const around = () => (isObject || isLaidOver(mod, element) ? [`${addImports(s, mod, [{ component: 'StyleSheet', importPath: 'react-native' }]).get('StyleSheet')}.flatten([`, '])'] : ['[', ']'])
  const { given } = placesIn(mod).dresses.find((one) => one.attr === attr) ?? { given: new Set() }
  const isLater = (node) => given.has(bare(node)) || (!isLast && /^(Conditional|Logical)Expression$/.test(bare(node).type))
  const put = (node, list) => {
    const e = bare(node)
    if (/Function/.test(e.type)) {
      const back = e.body.type === 'BlockStatement' ? e.body.body.filter((line) => line.type === 'ReturnStatement') : [{ argument: e.body }]
      if (back.length !== 1 || !back[0].argument) throw worked()
      return put(back[0].argument)
    }
    if (isFlat(e)) return put(e.arguments[0], ['[', ']'])
    if (isPair(e)) return put(e.arguments[isLater(e.arguments[1]) ? 0 : 1], ['[', ']'])
    if (e.type !== 'ArrayExpression') {
      const [open, close] = list ?? around()
      return isLater(e) ? s.appendLeft(node.start, `${open}${text}, `).appendRight(node.end, close) : s.appendLeft(node.start, open).appendRight(node.end, `, ${text}${close}`)
    }
    const all = e.elements
    if (!all.length) return s.overwrite(e.start, e.end, `[${text}]`)
    let at = all.length
    while (at && all[at - 1] && isLater(all[at - 1])) at--
    const [edges, ends] = [0, 1].map((side) => all.map((one) => one && brackets(mod.code, one)[side]))
    // Each of them may stand on a line of its own.
    const said = all.length > 1 && all.at(-2) && all.at(-1) ? mod.code.slice(ends.at(-2), edges.at(-1)) : ''
    const gap = /^\s*,\s*$/.test(said) ? said : ', '
    if (at) s.appendLeft(ends[at - 1], `${gap}${text}`)
    else s.appendLeft(edges[0], `${text}${gap}`)
  }
  put(attr.value.expression)
}

/** A picture from elsewhere may have its size beside the address: `{ uri, width: 20, height: 20 }`. With another one in the place of all that the tag says it itself, if it does not do so already. */
export function keepRoom(s, mod, element, object) {
  const { dresses, places } = placesIn(mod)
  const parts = dresses.find(({ id, prop }) => id === element.id && prop === 'style')?.parts
  if (object?.type !== 'ObjectExpression' || (attrNode(element, 'style') && !parts?.every(({ key }) => places.get(key)?.node))) return
  const said = new Set((parts ?? []).flatMap(({ key }) => Object.keys(saysOf(mod, places.get(key).node))))
  const more = object.properties.filter((p) => p.type === 'ObjectProperty' && /^(width|height)$/.test(p.key.name) && !said.has(p.key.name)).map((p) => [p.key.name, mod.code.slice(p.value.start, p.value.end)])
  if (!more.length) return
  const own = parts?.length === 1 ? places.get(parts[0].key) : null
  if (!own?.id) return wear(s, mod, element, 'style', `{ ${more.map((one) => one.join(': ')).join(', ')} }`, {})
  const style = { ...saidIn(mod, own.node), isReady: true, quote: quoteOf(mod) }
  s.overwrite(style.start, style.end, changed(style, { puts: new Map(), gone: new Set(), more }))
}

/** Which of the styles of a tag one is. Null where the code chooses whether it is put on. */
function seatOf({ attr }, node) {
  const whole = bare(attr.value.expression)
  const all = isFlat(whole) ? bare(whole.arguments[0]) : whole
  const elements = all.type === 'ArrayExpression' ? all.elements : [all]
  const at = elements.findIndex((one) => one && bare(one) === node)
  return at < 0 ? null : { attr, whole, elements, at }
}
/** Takes a style out of its tag. */
function shed(s, { code }, { attr, whole, elements, at }) {
  const [from, to] = [0, 1].map((side) => elements.map((one) => one && brackets(code, one)[side]))
  if (elements.length === 1) s.remove(attr.start - code.slice(0, attr.start).match(/\s*$/)[0].length, attr.end)
  // One that stays needs no list around it.
  else if (elements.length === 2 && elements[1 - at] && elements[1 - at].type !== 'SpreadElement') s.remove(whole.start, from[1 - at]).remove(to[1 - at], whole.end)
  else if (at) s.remove(to[at - 1], to[at])
  else s.remove(from[0], from[1])
}
/** The tags of this file that have a style of a table. Null where anything else is done with it, or may be done in another file. */
function seatsOf(mod, { table, entry }) {
  const { tables, dresses } = placesIn(mod)
  const { name, isInside } = tables.get(table)
  if (isInside || [...mod.exports.values()].includes(name)) return null
  const uses = []
  let isMore = false
  const visit = (node, holder) => {
    if (node.type === 'Identifier' && node.name === name) {
      const isAsked = /^(Optional)?MemberExpression$/.test(holder.type)
      const isWord = holder.id === node || (!holder.computed && !holder.shorthand && (holder.key === node || (isAsked && holder.property === node)))
      const asked = isAsked && holder.object === node ? (holder.computed ? holder.property.value : holder.property.name) : undefined
      if (asked === entry) uses.push(holder)
      else if (asked === undefined && !isWord) isMore = true
    }
    for (const child of children(node)) visit(child, node)
  }
  visit(mod.ast.program, null)
  const seats = uses.map((node) => dresses.map((dress) => seatOf(dress, node)).find(Boolean))
  return !isMore && seats.length && seats.every((seat, i) => seat && seats.findIndex((one) => one?.attr === seat.attr) === i) ? seats : null
}
/** Takes a style out of its table, with the words about it. */
function cut(s, { code }, { node: { start, end, properties } }, entry) {
  if (properties.length === 1) return s.overwrite(start, end, '{}')
  const at = properties.findIndex((p) => String(p.key?.name ?? p.key?.value) === entry)
  const after = (from) => from + code.slice(from, end - 1).match(/^(\s*,)?([ \t]*(\/\/[^\r\n]*|\/\*[^\r\n]*?\*\/)(?=\s*\n))?/)[0].length
  const isLast = at === properties.length - 1
  const ends = after(properties[at].end)
  // What stays last has a comma behind it only if this one had.
  const isBare = isLast && at > 0 && !/^\s*,/.test(code.slice(properties[at].end, end))
  s.remove(isBare ? properties[at - 1].end : at ? after(properties[at - 1].end) : start + 1, ends)
}

/**
 * @typedef {{ css: Record<string, string | null>, names?: [string, number | string][], exact?: string[], hidden?: string[], taken?: string[], needs?: object[], hooks?: { name: string, line: string, into: string }[] }} Change lines of CSS: `names` are what the project calls its sizes
 *   and colours, `exact` the lines that have to be said by a name of their own, and `hidden` those beside them that must not be, as another style goes before this one there. The names in `taken` come from another style, `...base`, and are to say nothing. `needs` and `hooks` bring what the names of colours are made of
 * @typedef {{ of?: string, id?: string, prop?: string, nth?: number, born?: { table?: string, entry?: string, isLast?: true, isObject?: true }, told?: Record<string, string>, changes: Record<string, Change> }} LookEdit
 *   `of` is a style of the file by its name, `styles.card`, and `nth` one of those in a tag. One that is `born` comes into the tag `id`, as an entry of a table or right there. An icon is `told` its look by these settings of its tag
 */
/** Brings the names that the colours of an app go by: from other files, and into the component. Another thing may have such a name here already. */
function bring(s, mod, changes) {
  const [needs, hooks] = ['needs', 'hooks'].map((what) => Object.values(changes).flatMap((change) => change[what] ?? []))
  const locals = needs.length ? addImports(s, mod, needs) : new Map()
  const lines = [...new Map(hooks.map(({ name, line, into }) => [`${into} ${name}`, { name, into, line: renamed(line, locals) }])).values()]
  for (const into of new Set(lines.map((one) => one.into))) addLines(s, mod, into, lines.filter((one) => one.into === into))
  const told = ([name, value]) => [typeof value === 'string' ? renamed(name, locals) : name, value]
  return Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, change.names ? { ...change, names: change.names.map(told) } : change]))
}

/** An icon is told its look by settings: both sides of it by one, as a rule. */
function tell(s, mod, element, told, wanted) {
  for (const setting of new Set(Object.values(told))) {
    const key = Object.keys(told).find((key) => told[key] === setting && wanted[aboutOf(key).lines[0]])
    if (!key) continue
    const { value: css, names = [] } = wanted[aboutOf(key).lines[0]]
    const value = css === null ? null : valueFor(key, css)
    if (value === undefined) throw strange(css)
    const name = names.find(([, one]) => one === value || one === css)?.[0]
    setAttr(s, mod, element, setting, name === undefined ? value : { code: name })
  }
}

/** @param {import('../render.js').Draft} s */
export function putLook(s, mod, { of, id, prop = 'style', nth, born, told, changes }) {
  const { places, tables, dresses } = placesIn(mod)
  const wanted = wantedIn(bring(s, mod, changes))
  const element = id === undefined ? null : mod.elements.get(id)
  if (told) {
    if (!element) throw new EditError('Этого блока в коде больше нет.')
    return tell(s, mod, element, told, wanted)
  }
  if (born) {
    if (!element) throw new EditError('Этого блока в коде больше нет.')
    const lines = freshOf(mod, wanted)
    if (!lines.length) return
    if (!born.entry) {
      keepNumbers(s, mod, { id, prop, nth })
      return wear(s, mod, element, prop, `{${numbered(nth)} ${lines.join(', ')} }`, born)
    }
    const table = tables.get(`${mod.file}#${born.table}`)
    if (!table || places.has(`${table.key}.${born.entry}`)) throw new EditError('Таблицы стилей, куда это записать, больше нет.')
    addTo(s, mod, table, born.entry, lines)
    return wear(s, mod, element, prop, `${table.name}.${born.entry}`, born)
  }
  const place = places.get(of === undefined ? `${id}/${prop}/${nth}` : `${mod.file}#${of}`)
  if (!place?.node) throw new EditError('Этого стиля в коде больше нет.')
  const { start, end, text } = restyled(mod, place.node, wanted, Object.values(changes).flatMap((change) => change.taken ?? []))
  if (text !== null) return start < end ? s.overwrite(start, end, text) : s.appendLeft(start, text)
  // Nothing is left of it, and nobody needs it any more.
  const seats = place.entry !== null ? seatsOf(mod, place) : [dresses.map((dress) => (dress.id === place.id ? seatOf(dress, place.node) : null)).find(Boolean)].filter(Boolean)
  if (!seats?.length) return s.overwrite(place.node.start, place.node.end, place.entry === null && place.id ? `{${numbered(nth)}}` : '{}')
  if (place.id) keepNumbers(s, mod, { ...place, nth })
  for (const seat of seats) shed(s, mod, seat)
  if (place.entry !== null) cut(s, mod, tables.get(place.table), place.entry)
}
