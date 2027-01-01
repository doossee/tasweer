// Constructors may say what has to be so with what they are told, `assert(text != null || icon != null)`. An app stops where it is not.
import { argOf, bare, madeIn, placesOf, valueOf } from './values.js'

/**
 * @typedef {import('./libraries.js').Way} Way
 * @typedef {import('./values.js').Place} Place
 * @typedef {(name: string) => unknown} Named what a name stands for, undefined when nobody knows
 */

/** Something that is there, and nobody knows more of it. */
const THERE = Symbol('there')
const COUNTS = /^(length|isEmpty|isNotEmpty)$/
/** Of a list with these in it nobody knows how long it is. */
const LOOSE = /^(IfElement|ForElement|Spread|Maybe)$/

function together({ sign, left, right }, of, compares) {
  const a = of(left)
  if (sign === '&&' || sign === '||') {
    const ends = sign === '||'
    if (a === ends) return ends
    const b = of(right)
    return b === ends ? ends : a === !ends && b === !ends ? !ends : undefined
  }
  if (sign === '??') return a === null ? of(right) : a
  const b = of(right)
  if (/^[!=]=$/.test(sign) && a !== null && b !== null) for (const one of [left, right]) compares?.(bare(one))
  if (a === undefined || b === undefined) return undefined
  if (sign === '==' || sign === '!=') {
    const isPlain = [a, b].every((one) => one === null || ['number', 'boolean'].includes(typeof one))
    return isPlain || a === null || b === null ? (a === b) === (sign === '==') : undefined
  }
  if (typeof a !== 'number' || typeof b !== 'number') return undefined
  switch (sign) {
    case '<': return a < b
    case '>': return a > b
    case '<=': return a <= b
    case '>=': return a >= b
    case '+': return a + b
    case '-': return a - b
    case '*': return a * b
  }
  return undefined
}

/**
 * What an expression comes to, as far as the code says it: a number, yes or no, null for nothing, `{ length }` for a list, or only that something is there. Undefined where nobody knows.
 * @param {object} node
 * @param {Named} named
 * @param {(call: object) => boolean} isMade whether a call makes a thing
 * @param {{ counts?(node: object): void, compares?(node: object): void }} [hears] is told of everything that has to be counted for this, and of what is compared with something else
 */
function worth(node, named, isMade, hears = {}) {
  const e = bare(node)
  const of = (one) => worth(one, named, isMade, hears)
  switch (e?.type) {
    case 'Null': return null
    case 'Bool': return e.value
    case 'Number': return Number(e.value.replace(/_/g, ''))
    case 'String': case 'Function': case 'Table': return THERE
    case 'List': return e.list.some((one) => LOOSE.test(one.type)) ? THERE : { length: e.list.length }
    case 'Call': return isMade(e) ? THERE : undefined
    case 'Name': return named(e.name)
    case 'Member': {
      if (!COUNTS.test(e.name)) return undefined
      const value = of(e.value)
      hears.counts?.(e.value)
      return Number.isInteger(value?.length) ? { length: value.length, isEmpty: !value.length, isNotEmpty: value.length > 0 }[e.name] : undefined
    }
    case 'Unary': {
      const value = of(e.value)
      return e.sign === '!' && typeof value === 'boolean' ? !value : e.sign === '-' && typeof value === 'number' ? -value : undefined
    }
    case 'Choice': {
      const test = of(e.test)
      if (typeof test === 'boolean') return of(test ? e.yes : e.no)
      const [yes, no] = [of(e.yes), of(e.no)]
      return yes === no ? yes : undefined
    }
    case 'Binary': return together(e, of, hears.compares)
  }
  return undefined
}

const nobody = () => undefined
/** What a call tells its constructor, by name. @returns {Named} */
function toldIn(call, { told }, isMade) {
  const places = placesOf(call)
  const byPlace = told.filter((one) => !one.named)
  return (name) => {
    const about = told.find((one) => (one.inside ?? one.name) === name)
    if (!about) return undefined
    const arg = about.named ? argOf(call, about.name) : places[byPlace.indexOf(about)]
    if (arg) return worth(arg.value, nobody, isMade)
    if (about.value !== null) return worth(valueOf(about.value).node, nobody, isMade)
    // The class before may have a value of its own for it.
    return about.above ? undefined : null
  }
}

/** Whether a call makes a thing: `Icon(…)` does, and `MediaQuery.maybeOf(context)` may give nothing. @param {Place} at */
const makesIn = ({ libraries, scope }) => (call) => {
  const made = madeIn(call)
  return Boolean(made?.name && libraries.find(scope, made.name, made.prefix)?.ways?.has(made.way))
}

/**
 * What the constructor of a widget says no to, as far as the code shows it.
 * @param {object} call
 * @param {Way | undefined} way
 * @param {Place} at
 * @returns {string[]}
 */
export function brokenBy(call, way, at) {
  if (!way?.asks) return []
  const isMade = makesIn(at)
  const named = toldIn(call, way, isMade)
  return way.asks.filter((text) => worth(valueOf(text).node, named, isMade) === false)
}

/**
 * Whether a constructor counts what it is told: `assert(children.length > 0)`. Dart does not count before the app runs, so with that nothing can be made once for the whole app.
 * @param {object} call
 * @param {Way} way
 * @param {Place} at
 */
export function isCounting(call, way, at) {
  if (!way.asks) return false
  const isMade = makesIn(at)
  const named = toldIn(call, way, isMade)
  // Letters are the only thing that it does count.
  const isText = (node) => bare(node).type === 'Name' && way.told.find((one) => one.name === bare(node).name)?.kind?.name === 'String'
  let isIt = false
  for (const text of way.asks) worth(valueOf(text).node, named, isMade, { counts: (node) => { isIt ||= !isText(node) } })
  return isIt
}

const PLAIN = /^(int|double|num|bool|String)$/
/**
 * Whether making a thing compares one of a few choices: `assert(crossAxisAlignment != CrossAxisAlignment.baseline)`. Code from before Dart 3 cannot do that before the app runs, so there nothing with a row
 * in it can be made once for the whole app.
 * @param {object} call
 * @param {Place} at
 */
export function isComparing(call, at) {
  const { libraries, scope } = at
  const made = libraries.isOld?.(scope) && madeIn(call)
  if (!made?.name) return false
  const isMade = makesIn(at)
  let isIt = false
  let thing = libraries.find(scope, made.name, made.prefix)
  let handed = new Set()
  for (let way = thing?.ways?.get(made.way), n = 0; way && !isIt && n < 20; n++) {
    const isChoice = ({ type, value, name }) => {
      const home = type === 'Member' && value.type === 'Name' && /^[A-Z]/.test(value.name) ? libraries.find(thing.unit, value.name) : null
      return Boolean(home) && !PLAIN.test(home.fixed?.get(name)?.kind?.name)
    }
    const named = toldIn(call, way, isMade)
    const known = (name) => (handed.has(name) ? undefined : named(name))
    for (const text of way.asks ?? []) worth(valueOf(text).node, known, isMade, { compares: (node) => { isIt ||= isChoice(node) } })
    // `super(direction: Axis.horizontal)`
    const { callee, args } = way.hands ? bare(valueOf(way.hands).node) : {}
    handed = new Set(args?.list.map((arg) => arg.name))
    thing = libraries.parentOf(thing)
    way = thing?.ways?.get(callee?.name ?? '')
  }
  return isIt
}
