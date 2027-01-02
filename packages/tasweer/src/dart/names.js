// Which names a piece of Dart code makes, and which it takes from around it.
import { children } from '../nodes.js'

/** Names that every state of a widget has from the class it is made of. */
const OF_STATE = ['widget', 'context', 'mounted', 'setState']

/** Names that a pattern makes: `final (a, :b)`. */
function brought(shape, into) {
  if (!shape) return
  if (shape.type === 'NewName') into.add(shape.name)
  else for (const child of children(shape)) brought(child, into)
}
function madeIn(making, into) {
  if (making?.type !== 'Making') return
  brought(making.shape, into)
  for (const { name } of making.list) if (name) into.add(name)
}

/** Names that one line of a file, of a class or of a block makes for those around it. */
export function madeByLine(line) {
  switch (line.type) {
    case 'Making': {
      const names = new Set()
      madeIn(line, names)
      return [...names]
    }
    case 'Field': return line.list.map(({ name }) => name)
    case 'Import': return line.as ? [line.as] : []
    case 'Class': case 'Alias': case 'NamedFunction': case 'Method': case 'Getter': case 'Setter': return line.name ? [line.name] : []
  }
  return []
}

/** What a member of a class is called. A constructor has the name of its class. */
export const membersOf = ({ list, constants = [], params }) => [
  ...constants.map(({ name }) => name),
  ...(params?.list.filter((p) => p.field).map(({ name }) => name) ?? []),
  ...list.flatMap((m) => (m.type === 'Field' ? m.list.map(({ name }) => name) : m.type === 'Constructor' ? [] : m.name)),
]

/** What a call says for a setting. One that fills a private field, `this._title`, goes by the name without the line there. */
export const askedAs = ({ name, named, from, field }) => (named && (from === 'this' || field) ? name.replace(/^_/, '') : name)

/** What a getter or a function comes to, where that is all that it says. */
export const comesTo = (body) => (body?.type === 'Gives' ? body.value : body?.type === 'Block' && body.list.length === 1 && body.list[0].type === 'Return' ? body.list[0].value : null)

const own = new WeakMap()
const NAMELESS = new Set()
/** What may make names. Code is full of other things, and all of them are on the way out from a name. */
const MAKERS = new Set(['File', 'Class', 'Function', 'NamedFunction', 'Method', 'Setter', 'Constructor', 'Block', 'CaseLines', 'For', 'ForElement', 'If', 'IfElement', 'Case', 'Catch', 'Alias', 'Shape'])
/** Names that a function, a block, a loop or a class makes for what is inside it. */
export function madeBy(node) {
  if (!MAKERS.has(node.type)) return NAMELESS
  const known = own.get(node)
  if (known) return known
  const names = new Set()
  const add = (list) => list?.list.forEach(({ name }) => names.add(name))
  switch (node.type) {
    case 'File':
      for (const name of topNames(node)) names.add(name)
      break
    case 'Class':
      add(node.makes)
      for (const name of membersOf(node)) names.add(name)
      for (const name of ['this', 'super']) names.add(name)
      if ([node.parent, ...node.on].some((type) => /State$/.test(type?.name) && type.args)) for (const name of OF_STATE) names.add(name)
      break
    case 'Function': case 'NamedFunction': case 'Method': case 'Setter': case 'Constructor':
      add(node.makes)
      add(node.params)
      break
    case 'Block': case 'CaseLines':
      for (const line of node.list) {
        const inner = line.type === 'Labeled' ? line.body : line
        madeIn(inner, names)
        if (inner.type === 'NamedFunction') names.add(inner.name)
      }
      node.shapes?.forEach((shape) => brought(shape, names))
      break
    case 'For': case 'ForElement':
      madeIn(node.made, names)
      break
    case 'If': case 'IfElement': case 'Case':
      brought(node.shape, names)
      break
    case 'Catch':
      for (const { name } of node.names) names.add(name)
      break
    case 'Alias': case 'Shape':
      add(node.makes)
  }
  own.set(node, names)
  return names
}

/** Names that a file has at its top, without those that come from others. */
export function topNames(file) {
  const names = new Set()
  for (const line of file.list) {
    if (line.type === 'Field') for (const { name } of line.list) names.add(name)
    else if (!['Import', 'Export', 'Part', 'PartOf', 'Library', 'Unknown'].includes(line.type) && line.name) names.add(line.name)
    if (line.type === 'Import' && line.as) names.add(line.as)
  }
  return names
}

/** The type that the code around gives to a name: a field, or what a function is told. Null where it does not say. */
export function typeAround(name, at) {
  const home = at.way.findLast((node) => node.type !== 'File' && madeBy(node).has(name))
  const param = home?.params?.list.find((p) => p.name === name)
  if (param) return param.of ?? null
  const line = home?.type === 'Class' ? home.list.find((m) => (m.type === 'Getter' && m.name === name) || (m.type === 'Field' && m.list.some((f) => f.name === name))) : home?.type === 'Block' ? home.list.find((l) => l.type === 'Making' && l.list.some((one) => one.name === name)) : null
  return line?.returns ?? line?.of ?? null
}

/** What is inside a node, without the names that it makes. */
function* parts(node) {
  for (const child of children(node)) {
    if ((child === node.at && node.type !== 'Index') || (node.type === 'Catch' && node.names.includes(child))) continue
    yield child
  }
}

/** Types that need nothing from anywhere. */
const CORE = new Set(['void', 'dynamic', 'Function', 'Never'])
/**
 * Every place in `node` where something made outside of it is used.
 * @returns {{ name: string, start: number, end: number, type: boolean, short: boolean }[]} `type` is set where only a type is meant, and `short` for a name in a string, `$name`
 */
export function references(node) {
  const found = []
  const visit = (n, bound, isShort = false) => {
    // `_` in a pattern stands for anything.
    const add = (name, start, more) => bound.has(name) || name === '_' || found.push({ name, start, end: start + name.length, type: false, short: isShort, ...more })
    if (n.type === 'Name') return add(n.name, n.start)
    if (n.type === 'This' || n.type === 'Super') return add('this', n.start)
    if (n.type === 'Note') add(n.name.split('.')[0], n.start + 1)
    if (n.type === 'Type') {
      const name = n.prefix ?? n.name
      if (!CORE.has(name)) add(name, n.start, { type: true })
    }
    const names = madeBy(n)
    const inner = names.size ? new Set([...bound, ...names]) : bound
    const short = n.type === 'Slot' && n.end - n.start === n.value.end - n.value.start + 1
    for (const child of parts(n)) visit(child, inner, short)
  }
  visit(node, new Set())
  return found
}

/** The ways to all places that a name is used in, which something at the end of the way makes: a block, a class or a file. */
export function* usedIn(name, way, isHome = true) {
  const node = way.at(-1)
  if (node.type === 'Name' && node.name === name) yield way
  // Something nearer has the name for itself.
  if (!isHome && madeBy(node).has(name)) return
  for (const child of children(node)) yield* usedIn(name, [...way, child], false)
}

/** The ways to all places in the code that have such a name, whatever it stands for there: `_top()`, `this._top()` and `builder: _top`. */
export function* namedIn(name, way) {
  const node = way.at(-1)
  if (['Name', 'Member'].includes(node.type) && node.name === name) yield way
  for (const child of children(node)) yield* namedIn(name, [...way, child])
}

/** The same for a file each time that somebody asks: nobody changes what has been read. */
function ofFile(find) {
  const known = new WeakMap()
  return (node) => {
    if (node.type !== 'File') return find(node)
    if (!known.has(node)) known.set(node, find(node))
    return known.get(node)
  }
}

/** Names used in `node` and not made in it. @type {(node: object) => string[]} */
export const freeNames = ofFile((node) => [...new Set(references(node).map((r) => r.name))])

/**
 * What a piece of code asks of its values, `context.l10n` or `16.w`.
 * @type {(node: object) => Map<string, object[]>} the names, and the values that they are asked of
 */
export const askedOf = ofFile((node) => {
  const found = new Map()
  const visit = (n) => {
    if (n.type === 'Member') {
      if (!found.has(n.name)) found.set(n.name, [])
      found.get(n.name).push(n.value)
    }
    for (const child of children(n)) visit(child)
  }
  visit(node)
  return found
})

/**
 * Other names for what a piece of code takes from around it.
 * @param {Map<string, string>} names
 * @returns {{ name: string, start: number, end: number, text: string }[]} the places in the code, and what stands there then
 */
export function renames(node, names) {
  return references(node).flatMap(({ name, start, end, short }) => {
    const next = names.get(name) ?? name
    if (next === name) return []
    return [{ name, start, end, text: short && !/^\w+$/.test(next) ? `{${next}}` : next }]
  })
}

/** What a node stands in, from the whole file down to itself. */
export function wayTo(file, node) {
  const way = [file]
  while (way.at(-1) !== node) {
    const next = [...children(way.at(-1))].find((child) => child.start <= node.start && child.end >= node.end)
    if (!next) break
    way.push(next)
  }
  return way
}

/** Whether the code at the end of a way knows the thing itself that its class makes: what is `static` does not, and what a field begins with neither. */
export function knowsItself(way) {
  const at = way.findLastIndex((n) => n.type === 'Class')
  const member = way[at + 1]
  if (at < 0 || !member) return at >= 0
  if (member.words?.has('static') || member.words?.has('factory')) return false
  if (member.type === 'Field') return member.words.has('late')
  return member.type !== 'Constructor' || way[at + 2] === member.body
}
/** The class that a line for the code at the end of a way can go into. It is null for the file itself: what knows nothing of the thing that it is in cannot ask for what such a thing has. */
export const classFor = (way) => (knowsItself(way) ? way.findLast(({ type }) => type === 'Class') : null)
/** What a class has once for all, and not in each of its things. */
export const isStatic = ({ list }, name) => list.some((m) => m.words?.has('static') && (m.name === name || (m.type === 'Field' && m.list.some((one) => one.name === name))))
/** The function, block, loop or class that a name belongs to at the end of the way. The whole file is one too, and null is somewhere else. */
export const homeOf = (way, name) => way.findLast((n) => madeBy(n).has(name) && (n.type !== 'Class' || n.kind === 'enum' || knowsItself(way) || isStatic(n, name))) ?? null
