// What the code is sure of. Dart follows what has been said of a name: after `l10n!.title` it knows that there is an `l10n`, so further on `l10n.text` is enough.
// When the block with the first of them goes away, the next one has to say it.
import { unmarked } from '../ids.js'
import { children } from '../nodes.js'
import { madeBy } from './names.js'
import { isSureAt } from './narrow.js'
import { bare } from './values.js'

/** What a condition asks about: of `user != null` it is `user`, and of `items.isNotEmpty` it is `items`, though that tells nothing of a type. */
function askedBy(mod, test, holds, isTyped) {
  const e = bare(test)
  if (!e) return []
  if (e.type === 'Unary' && e.sign === '!') return askedBy(mod, e.value, !holds, isTyped)
  if (e.type === 'Binary' && e.sign === (holds ? '&&' : '||')) return [e.left, e.right].flatMap((part) => askedBy(mod, part, holds, isTyped))
  if (e.type === 'Binary' && e.sign === (holds ? '!=' : '==')) return [[e.left, e.right], [e.right, e.left]].flatMap(([one, other]) => (bare(other).type === 'Null' ? [mod.code.slice(one.start, one.end)] : []))
  if (e.type === 'Is' && holds) return [mod.code.slice(e.value.start, e.value.end)]
  if (isTyped) return []
  return e.type === 'Member' && /^(isNotEmpty|has[A-Z]\w*)$/.test(e.name) === holds && /^(is(Not)?Empty|has[A-Z]\w*)$/.test(e.name) ? [mod.code.slice(e.value.start, e.value.end)] : []
}
const leaves = (line) => /^(Return|Leave)$/.test((line?.type === 'Block' ? line.list.at(-1) : line)?.type)
/**
 * Things that are there for sure at the end of the way: inside of `if (user != null) …`, and after `if (user == null) return …;`.
 * @param {boolean} [isTyped] only those that Dart takes for another type then: one that may be missing is one that may not
 */
export function heldBy(mod, way, isTyped = false) {
  const found = new Set()
  const add = (test, holds) => { for (const one of askedBy(mod, test, holds, isTyped)) found.add(one.replace(/\s+/g, '')) }
  way.forEach((n, i) => {
    const next = way[i + 1]
    if (/^(Choice|If|IfElement)$/.test(n.type) && next && next !== n.test) add(n.test, next === n.yes)
    if (n.type === 'Binary' && /^(&&|\|\|)$/.test(n.sign) && next === n.right) add(n.left, n.sign === '&&')
    if (n.type === 'Block') for (const line of n.list.slice(0, Math.max(n.list.indexOf(next), 0))) if (line.type === 'If' && !line.no && leaves(line.yes)) add(line.test, false)
  })
  return found
}

/** Of what these hold a part may not run at all, or later: what is said there is known only there. */
const BRANCHES = {
  Choice: ['yes', 'no'], If: ['yes', 'no'], IfElement: ['yes', 'no'], ForElement: ['body'], For: ['body'], While: ['body'], Case: ['body'], Function: ['body'], NamedFunction: ['body'], Catch: ['body'],
}
const SHORT = new Set(['&&', '||', '??'])
const isBranch = (node, child) => BRANCHES[node.type]?.some((key) => node[key] === child) || (node.type === 'Binary' && SHORT.has(node.sign) && node.right === child) || node.type === 'CaseLines'

/**
 * @typedef {{ home: object, isDoubted: boolean, loose: object[][] }} Local a name that a function has for itself, and what makes it. `isDoubted` tells whether the code says somewhere that it is there, `name!`, and `loose` are the ways to where it needs that without having said so before: it asks something of it, or hands it to what takes nothing less
 * @typedef {(mod: object, way: object[]) => import('./values.js').Place} PlaceIn
 */
const known = new WeakMap()
/** @param {PlaceIn} placeIn @returns {Map<string, Local[]>} the names that functions have for themselves, by the function and the name */
function localsIn(mod, placeIn) {
  const { ast } = mod
  if (known.has(ast)) return known.get(ast)
  const found = new Map()
  const add = (path, name, home) => {
    const key = `${path}.${name}`
    const type = home.params?.list.find((p) => p.name === name)?.of ?? home.list?.find((line) => line.type === 'Making' && line.list.some((made) => made.name === name))?.of
    const one = { home, isDoubted: Boolean(type?.maybe), loose: [], saidIn: new Set() }
    if (!found.has(key)) found.set(key, [])
    found.get(key).push(one)
    return one
  }
  const visit = (node, names, branches, path, up) => {
    const made = madeBy(node)
    if (made.size) {
      names = new Map(names)
      for (const name of made) names.set(name, node.type === 'File' || node.type === 'Class' ? null : add(path, name, node))
    }
    const owner = /^(Class|Method|NamedFunction|Getter)$/.test(node.type) && node.name ? `${path}.${node.name}` : path
    const way = [...up, node]
    const one = node.value?.type === 'Name' ? names.get(node.value.name) : null
    const isNeeded = () => {
      const to = [...way, node.value]
      return (node.type === 'Member' && node.sign === '.') || (node.type === 'Index' && !node.maybe) || (node.type === 'Arg' && isSureAt(to, placeIn(mod, to)))
    }
    if (one && node.type === 'Sure') {
      one.isDoubted = true
      one.saidIn.add(branches.at(-1))
    } else if (one && !branches.some((branch) => one.saidIn.has(branch)) && isNeeded()) {
      one.loose.push([...way, node.value])
      one.saidIn.add(branches.at(-1))
    }
    for (const child of children(node)) visit(child, names, isBranch(node, child) ? [...branches, child] : branches, owner, way)
  }
  visit(ast, new Map(), [ast], '', [])
  known.set(ast, found)
  return found
}

/** What is written there, however it is laid out. */
const plain = ({ code }, { start, end }) => unmarked(code.slice(start, end)).replace(/\bconst\b|[\s,]/g, '')

/**
 * Where a name has to say that it is there, because what has said it before an edit does not stand before it any more.
 * @param {PlaceIn} placeIn
 * @returns {number[]} places in the code as it is now
 */
export function unsure(before, now, placeIn) {
  if (![before, now].some(({ code }) => /[a-z]\w*!/i.test(code))) return []
  const was = localsIn(before, placeIn)
  return [...localsIn(now, placeIn)].flatMap(([key, ours]) => {
    const theirs = was.get(key) ?? []
    if (!ours.some((one) => one.loose.length) || !theirs.some((one) => one.isDoubted)) return []
    // Several functions of a page may have a name each, `value`, and they go with their blocks to other places. An edit has changed only those that are written in another way now.
    const [old, fresh] = [[before, theirs], [now, ours]].map(([mod, list]) => list.map((one) => ({ ...one, loose: one.loose.filter((way) => !heldBy(mod, way).has(way.at(-1).name)), text: plain(mod, one.home) })))
    const left = old.filter((one) => !fresh.some(({ text }) => text === one.text))
    return fresh.filter((one) => !old.some(({ text }) => text === one.text)).flatMap(({ loose }, i) => {
      return left[i]?.isDoubted && !left[i].loose.length ? loose.map((way) => way.at(-1).end) : []
    })
  })
}

/** Whether a name may be nothing, as far as the function says that makes it. */
export function isDoubted(home, name) {
  const visit = (node) => (node.type === 'Sure' && node.value.type === 'Name' && node.value.name === name) || [...children(node)].some(visit)
  return Boolean(home.list?.find((line) => line.type === 'Making' && line.list.some((made) => made.name === name))?.of?.maybe) || visit(home)
}
