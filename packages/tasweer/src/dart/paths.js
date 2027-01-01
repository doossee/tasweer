// Where a piece of Dart code is, by the names that lead to it: `AppTheme`, `light`, `colorScheme`, `primary`. Such a way holds while other lines of the file change.
import { children } from '../nodes.js'
import { comesTo } from './names.js'
import { bare } from './values.js'

/** What says nothing of the place of what is in it. */
const CLEAR = new Set(['Args', 'Block', 'Brackets', 'Const', 'Field', 'Gives', 'Making', 'Params', 'Spread', 'Sure'])
/** Parts that have names themselves. */
const NAMED = new Set(['Class', 'Getter', 'Made', 'Method', 'NamedFunction', 'Param'])
/** Parts of a line that hold no values. */
const SKIPPED = new Set(['at', 'keeps', 'makes', 'mixed', 'notes', 'of', 'on', 'parent', 'returns', 'types', 'words'])

/** A theme has several names for the colour that all the others are made of, and one goes for the other. */
export const SEED = /^(seedColor|colorSchemeSeed|primarySwatch)$/

/** What goes one way or another. */
const FORKS = new Set(['Choice', 'If', 'IfElement'])

function nameOf(node, key, child, nth) {
  if (FORKS.has(node.type)) return nth(key)
  // `scheme = darkScheme` says what it is about by the name.
  if (node.type === 'Assign') return key === 'right' ? null : nth(key)
  if (child.type === 'Assign' && child.left.type === 'Name') return nth(child.left.name)
  if (key === 'callee' || (key === 'value' && node.type !== 'Member') || CLEAR.has(child.type)) return null
  if (NAMED.has(child.type)) return child.name ?? nth(child.type)
  if (child.type === 'Entry') return keyOf(child.key) ?? nth(key)
  if (child.type === 'Constructor') return ['new', child.name].filter(Boolean).join('.')
  if (child.type === 'Arg') return child.name ? (SEED.test(child.name) ? 'seed' : child.name) : nth('told')
  if (child.type === 'Return' || child.type === 'If') return nth(child.type.toLowerCase())
  return nth(node.type === 'Member' ? 'of' : key)
}
/** What a line of a table goes by: `AppTheme.dark`, or `500`. */
const keyOf = ({ type, name, value }) => (/^(Member|Name|Short)$/.test(type) ? name : type === 'Number' ? value : null)
/** The parts of a node, each with what it goes by. One that says nothing of the place has null. */
function* partsOf(node) {
  const times = new Map()
  const nth = (name) => {
    times.set(name, (times.get(name) ?? 0) + 1)
    return times.get(name) > 1 ? `${name} ${times.get(name)}` : name
  }
  for (const key of Object.keys(node)) {
    if (SKIPPED.has(key)) continue
    // What is laid over something else goes by that: `base.merge(const TextTheme(…))`.
    if (key === 'args' && node.callee?.name === 'merge') {
      for (const arg of node.args.list) yield [arg.name ?? nth('merge'), arg]
      continue
    }
    for (const child of Array.isArray(node[key]) ? node[key] : [node[key]]) if (typeof child?.type === 'string') yield [nameOf(node, key, child, nth), child]
  }
}

const holds = (outer, inner) => outer.start <= inner.start && outer.end >= inner.end
/** The names that lead from the file to a node. */
export function wayTo(file, goal) {
  const way = []
  for (let at = file; at !== goal; ) {
    const [name, next] = [...partsOf(at)].find(([, child]) => holds(child, goal)) ?? []
    if (!next) break
    if (name !== null) way.push(name)
    at = next
  }
  return way
}
/** All that stands around a node, from the file down to itself. */
export function aroundOf(file, goal) {
  const found = [file]
  while (found.at(-1) !== goal) {
    const next = [...children(found.at(-1))].find((child) => holds(child, goal))
    if (!next) break
    found.push(next)
  }
  return found
}

/** What a part of the code says: an argument its value, and a function what it gives. */
const saidIn = (node) => bare(['Arg', 'Entry', 'Made', 'Param', 'Return'].includes(node.type) ? node.value : node.type === 'Assign' ? node.right : ['Getter', 'Method', 'NamedFunction'].includes(node.type) ? comesTo(node.body) : node)
/**
 * What stands at the end of such a way, or null.
 * @param {string[]} way
 */
export function nodeAt(file, way) {
  const seek = (node, left) => {
    if (!left.length) return saidIn(node)
    for (const [name, child] of partsOf(node)) {
      const found = name === null ? seek(child, left) : name === left[0] ? seek(child, left.slice(1)) : null
      if (found) return found
    }
    return null
  }
  return seek(file, way)
}
