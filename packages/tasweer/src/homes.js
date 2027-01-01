// Where a name of the code comes from: the function, the block or the list around it, and whether another place has it from the same one.
import { unmarked } from './ids.js'
import { freeNames, madeBy, namesOf, references } from './names.js'
import { children } from './nodes.js'

/** What a node stands in, from another one down to itself. */
export function wayFrom(top, node) {
  const way = [top]
  while (way.at(-1) !== node) {
    const next = [...children(way.at(-1))].find((child) => child.start <= node.start && child.end >= node.end)
    if (!next) break
    way.push(next)
  }
  return way
}

/** The function, block or loop that a name belongs to at the end of the way. Null when the whole file knows it, or the whole browser. */
export const homeOf = (way, name) => way.findLast((n) => madeBy(n).has(name)) ?? null

const isThis = (node) => node.type === 'ThisExpression' || (node.type === 'JSXIdentifier' && node.name === 'this') || (node.object ? isThis(node.object) : false)
/** What the code asks for by `this`, in its own words: `this.props.rows`. */
export function askedOfThis(mod, node, found = []) {
  if (isThis(node)) found.push(mod.code.slice(node.start, node.end).replace(/\s+/g, ''))
  else if (!/^(Function(Declaration|Expression)|ObjectMethod)$|^Class/.test(node.type)) for (const child of children(node)) askedOfThis(mod, child, found)
  return found
}
/** Where `this` comes from: a class for all of its methods, else a function that has one of its own. */
const homeOfThis = (way) => {
  const at = way.findLastIndex((n) => /^(Function(Declaration|Expression)|ObjectMethod|Class(Private)?(Method|Property))$/.test(n.type))
  return (/^Class/.test(way[at]?.type) ? way.slice(0, at).findLast((n) => /^Class(Declaration|Expression)$/.test(n.type)) : way[at]) ?? null
}
const homeAt = (way, name) => (name === 'this' ? homeOfThis(way) : homeOf(way, name))

const versionOf = (mod) => (mod.disk ?? mod).rev
/**
 * Whether a function or a block of one draft of a file is that of a later draft: elements keep their ids, and most of those that stand in it by then
 * and were there before have stood in it.
 */
function isKept(from, home, to, theirs, name) {
  if (from === to || !home || !theirs || versionOf(from) !== versionOf(to)) return false
  const own = [...to.elements.values()].filter(({ id, node }) => node.start >= theirs.start && node.end <= theirs.end && from.elements.has(id) && homeAt(wayFrom(to.ast.program, node), name) === theirs)
  return own.filter(({ id }) => homeAt(wayFrom(from.ast.program, from.elements.get(id).node), name) === home).length * 2 > own.length
}

/** @typedef {{ words: string, asks: string[], isLine?: boolean }} Maker `isLine` is set for a line that stands among others, and may name them */

/** A piece of the code in its own words, and the names it takes from around it. With a hole, only what is around that. */
function said(mod, node, hole) {
  const { start, end } = node
  const code = hole ? `${mod.code.slice(start, hole.start)}…${mod.code.slice(hole.end, end)}` : mod.code.slice(start, end)
  const asks = references(node).filter((one) => !hole || one.start < hole.start || one.start >= hole.end).map((one) => one.name)
  return { words: unmarked(code).replace(/\s+/g, ' '), asks: askedOfThis(mod, node).length ? [...asks, 'this'] : asks }
}
const both = (...found) => ({ words: found.map(({ words }) => words).join(' | '), asks: [...new Set(found.flatMap(({ asks }) => asks))] })

/** Whether a name is given another value anywhere: `row = next`. */
const isSet = (node, name) => (node.type === 'AssignmentExpression' && namesOf(node.left).has(name)) || (node.type === 'UpdateExpression' && node.argument.name === name) || [...children(node)].some((child) => isSet(child, name))
const linesOf = (home) => {
  if (home.type === 'BlockStatement') return home.body
  if (home.type === 'SwitchStatement') return home.cases.flatMap((one) => one.consequent)
  // Blocks of Svelte have lines among what they show: `{@const sum = a + b}`, `{#snippet cell(row)}`.
  return (home.children ?? []).flatMap((child) => (child.expression?.type === 'SnippetExpression' ? { ...child, id: { type: 'Identifier', name: child.expression.name } } : (child.declarations ?? [])))
}
/** What a line says that makes a name. Null for one whose value is set later. */
function madeByLine(mod, home, name, line) {
  const own = (line.declarations ?? [line]).find((one) => namesOf(one.id).has(name))
  if (own.type === 'VariableDeclarator' && (!own.init || (line.kind !== 'const' && isSet(home, name)))) return null
  return { words: said(mod, own).words, asks: said(mod, own.init ?? own).asks.filter((ask) => ask !== name), isLine: true }
}

/** The id of an element that is on the page by itself. */
const idOf = (mod, node) => (mod.tags ??= new Map([...mod.elements.values()].filter((el) => el.marked).map((el) => [el.node, el.id]))).get(node)
/**
 * The tag around a piece of the code. What a tag gives to the code in it is there in that one alone, whatever others look like. Where the ids of two versions of a file
 * tell nothing, it is known by its words and by those of all around it.
 */
function tagAround(mod, way, byId) {
  const tags = way.filter((n) => n.type === 'JSXElement' && !/^ng-(container|template)$/.test(n.said))
  const known = byId ? tags.findLastIndex((n) => idOf(mod, n)) : -1
  return both({ words: idOf(mod, tags[known]) ?? '', asks: [] }, ...tags.slice(known + 1).map((n) => said(mod, n.openingElement)))
}

/** A call that gives each thing of a list to a function: `rows.map((row) => …)`. */
const isEach = (node, fn) => /CallExpression$/.test(node.type) && node.arguments.slice(0, 2).includes(fn) && /^(map|flatMap|filter|forEach|find|some|every|reduce|sort|from)$/.test(node.callee.property?.name)
const HOLDER = /^(AwaitedExpression|JSX(Opening)?Element|VariableDeclarator)$|(?<!^Block)Statement$|Declaration$/
/** Who calls a function, and so decides what it is given: a list, the tag that it is handed to, or whoever knows it by its name. */
function callerOf(mod, above, fn, params, byId) {
  if (fn.type === 'FunctionDeclaration' && fn.id) return { words: `${fn.id.name}(${params})`, asks: [fn.id.name] }
  const at = above.findLastIndex((n, i) => isEach(n, above[i + 1] ?? fn) || HOLDER.test(n.type))
  const outer = above[at]
  if (!outer) return null
  if (/^JSX/.test(outer.type)) return both(said(mod, above[at + 1], fn.body), tagAround(mod, above.slice(0, at + 1), byId))
  // With `v-for="row in rows"` the code stands in the very thing that it makes.
  const list = outer.type === 'AwaitedExpression' ? outer.argument : (outer.callee?.object ?? outer.callee)
  return both({ words: params, asks: [] }, said(mod, outer, fn.body), ...(list ? [said(mod, list)] : []))
}

/**
 * What makes a name, in the words of the code, and all that this names itself. With `rows.map((row) => …)` around both of two places `row` is the same thing in them.
 * @param {boolean} byId whether an element of the other place is the same one when it has the same id
 * @returns {Maker | null} null when nobody can tell
 */
function makerOf(mod, way, home, name, byId) {
  const [component] = [...mod.components].find(([, { fn }]) => fn === home || fn.body === home) ?? []
  if (component) return { words: component, asks: [] }
  const own = home.called?.find((one) => one.name === name)
  if (own) return { words: own.said, asks: own.asks ? freeNames(own.asks) : [], isLine: true }
  const line = linesOf(home).find((one) => (one.declarations ?? [one]).some((l) => l.id && namesOf(l.id).has(name)))
  if (line) return madeByLine(mod, home, name, line)

  const above = way.slice(0, way.indexOf(home))
  const params = (home.params ?? []).map((param) => said(mod, param).words).join(', ')
  if (/Function|Method/.test(home.type)) return callerOf(mod, above, home, params, byId)
  if (home.given) {
    const { words, asks } = home.given
    // A table gives each of its rows to the cells: `*matCellDef="let row"`.
    return asks.length ? { words, asks: asks.flatMap(freeNames) } : both({ words, asks }, tagAround(mod, above, byId))
  }
  // `<Table v-slot="{ row }">` gives it itself, and `<template #cell="{ row }">` hands on what the tag around it gives.
  if (home.type === 'JSXElement') return byId && idOf(mod, home) ? { words: idOf(mod, home), asks: [] } : both(said(mod, home.openingElement), tagAround(mod, above, byId))
  if (home.type === 'SnippetExpression') return both({ words: `${home.name}(${params})`, asks: [] }, tagAround(mod, above, byId))
  return home.type === 'CatchClause' ? null : said(mod, home, home.body)
}

/** Whether a name stands for the same in two places of a file. They may be in two versions of it, as when a block was copied, something was put beside it, and then comes the block. */
export function isSame(from, here, to, there, name, known = new Set()) {
  const [home, theirs] = [homeAt(here, name), homeAt(there, name)]
  if (home === theirs || known.has(name) || isKept(from, home, to, theirs, name)) return true
  if (!home || !theirs) return false
  if (name === 'this') return from !== to && /^Class/.test(home.type) && home.type === theirs.type && home.id?.name === theirs.id?.name
  const byId = versionOf(from) === versionOf(to)
  const [one, other] = [makerOf(from, here, home, name, byId), makerOf(to, there, theirs, name, byId)]
  if (!one || one.words !== other?.words) return false
  const [out, beyond] = [[here, home], [there, theirs]].map(([way, at]) => way.slice(0, way.indexOf(at) + (one.isLine ? 1 : 0)))
  return one.asks.every((ask) => isSame(from, out, to, beyond, ask, new Set([...known, name])))
}
