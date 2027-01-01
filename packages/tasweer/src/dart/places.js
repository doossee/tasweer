// Where something stands in a file of Dart: in which widget, by which names, and what the code says beside it. Icons and pictures are found this way.
import { children } from '../nodes.js'
import { piecesOf } from './module.js'
import { argOf, bare, madeIn, placesOf } from './values.js'

/** The text of a key, or of a text on the page: `'Мёд'` and `Text('Мёд')`. */
export function saysIn(node, code) {
  const e = bare(node)
  if (e?.type === 'String') return piecesOf(code, e).every(({ slot }) => !slot) ? [piecesOf(code, e).map(({ words }) => words).join('')] : []
  if (e?.type === 'Pattern') return e.parts.flatMap((part) => saysIn(part, code))
  if (e?.type !== 'Call' || !/^((Selectable|AutoSize|Rich)?Text|TextSpan)$/.test(madeIn(e)?.name)) return []
  return [argOf(e, 'text') ?? placesOf(e)[0]].filter(Boolean).flatMap((arg) => saysIn(arg.value, code))
}
/** So far from a thing the words are about something else. */
const LEVELS = 3
function wordsAround(path, code) {
  const words = new Set()
  for (let i = path.length - 2, levels = 0; i >= 0 && levels < LEVELS; i--) {
    const [node, next] = [path[i], path[i + 1]]
    const beside =
      node.type === 'Args' || node.type === 'Record' ? node.list.filter((arg) => arg !== next).map((arg) => arg.value)
      : node.type === 'Entry' ? [node.key]
      : node.type === 'Case' ? [node.shape]
      : node.type === 'CaseLines' ? node.shapes
      : null
    if (!beside) continue
    levels++
    for (const one of beside) for (const text of saysIn(one, code)) if (text.trim()) words.add(text.trim())
  }
  return [...words]
}
/** The names around a place outlive changes of the code beside it. */
const namesAround = (path, code) => path.flatMap((node, i) => {
  if (node.type === 'List') return Math.max(0, node.list.indexOf(path[i + 1]))
  if (node.type === 'Entry') return saysIn(node.key, code)
  return ['Class', 'Made', 'Method', 'Getter', 'NamedFunction', 'Constant', 'Arg'].includes(node.type) ? (node.name ?? []) : []
})

/**
 * @typedef {object} Place a piece of code that is looked for
 * @property {number} start
 * @property {number} end
 * @property {string | null} name what it is called there
 * @property {object[]} path all that it stands in, from the file down to itself
 * @property {object | null} holder the widget of the page that is told it, or null when it is said in the data
 * @property {string} way the names around it: `Shell/tabs/0/icon`, or those in the widget, where it is one of its own
 * @property {string[]} words what the code says beside it, the nearest first
 * @property {{ at: number, size: number }[]} lists the lists that it stands in, the outer ones first
 * @property {number} line
 */

/**
 * Goes through a file in the order of the code.
 * @template T
 * @param {ReturnType<typeof import('./module.js').parseDart>} mod
 * @param {(node: object, path: object[], isWidget: (node: object) => boolean) => (T & { name: string | null, goesOn?: boolean }) | null} of what a piece of code is, or null for one that is not looked for.
 *   Others may stand in it only when it `goesOn`
 * @returns {(T & Place)[]}
 */
export function standing(mod, of) {
  const places = []
  const widgets = new Map([...mod.elements.values()].map((element) => [element.node, element]))
  const isWidget = (node) => widgets.has(node)
  const path = []
  const visit = (node, isCalled = false) => {
    if (node.type === 'Import' || node.type === 'Type') return
    path.push(node)
    // What is called gives something else than it is: `GoogleFonts.inter()`.
    const found = isCalled ? null : of(node, path, isWidget)
    if (found) places.push({ start: node.start, end: node.end, ...found, path: [...path] })
    if (!found || found.goesOn) for (const child of children(node)) visit(child, child === node.callee)
    path.pop()
  }
  visit(mod.ast)
  let [line, from] = [1, 0]
  const taken = new Map()
  for (const place of places) {
    for (; from < place.start; from++) if (mod.code[from] === '\n') line++
    // What happens when something is pressed is no part of its look.
    const top = place.path.findLastIndex((node) => widgets.has(node) || /^on[A-Z]/.test(node.type === 'Arg' ? node.name : ''))
    const holder = widgets.get(place.path[top]) ?? null
    const names = namesAround(holder ? place.path.slice(top) : place.path, mod.code).join('/')
    const key = `${holder?.id ?? ''} ${names} ${place.name}`
    const n = taken.get(key) ?? 0
    taken.set(key, n + 1)
    const lists = place.path.flatMap((node, i) => (node.type === 'List' && i > top ? [{ at: Math.max(0, node.list.indexOf(place.path[i + 1])), size: node.list.length }] : []))
    Object.assign(place, { holder, way: n ? `${names}#${n}` : names, words: wordsAround(place.path, mod.code), lists, line })
  }
  return places
}

/**
 * The place that an edit is about, wherever it stands by now.
 * @template {Place} P
 * @param {P[]} all
 * @param {{ id?: string, way: string }} edit
 * @param {(place: P) => boolean} isIt whether there is still the same there
 */
export function placeOf(all, { id, way }, isIt) {
  const there = all.filter((place) => (id ? place.holder?.id === id : !place.holder) && isIt(place))
  const same = there.filter((place) => place.way === way)
  const [place, ...others] = same.length ? same : there
  return others.length ? null : (place ?? null)
}
