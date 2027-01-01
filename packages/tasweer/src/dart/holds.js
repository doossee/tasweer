// What a name of a function holds at a place of it, when it gets its value on the way: `var scheme = light; if (isDark) scheme = dark;`.
import { children } from '../nodes.js'
import { madeBy } from './names.js'
import { bare } from './values.js'

/** @typedef {{ node: object, way: object[] }} Found a value, or the function of that name, and all that stands around it */

const FUNCTIONS = new Set(['Function', 'Method', 'NamedFunction', 'Getter'])

/**
 * @param {object} home the block that makes the name, or a case of a choice
 * @param {object[]} way what stands around that, with it
 * @param {string} name
 * @param {object[]} asked what stands around the place that asks, with the piece of code there
 * @param {{ isSo: (test: object, way: object[]) => boolean | null, cases: (line: object, way: object[]) => { list: object[], isSure: boolean } }} says what is known of a test, and where a choice goes
 * @returns {Found[]} what it had first goes first, where nobody can say which of them it is
 */
export function holdsAt(home, way, name, asked, { isSo, cases }) {
  const around = new Set(asked)
  const isInFunction = asked.slice(asked.lastIndexOf(home) + 1).some(({ type }) => FUNCTIONS.has(type))
  /** What it holds at the place that asks, once that is come to. @type {Found[] | null} */
  let answer = null
  const here = (held) => ((answer = held), null)
  const isGiven = (node) => node.type === 'Assign' && node.left.type === 'Name' && node.left.name === name
  /** Every place that gives it a value, but for those in a function: nobody knows when that is called. */
  function* givenIn(node, way) {
    if (isGiven(node)) yield { node: node.right, way: [...way, node] }
    else if (!FUNCTIONS.has(node.type)) for (const child of children(node)) yield* givenIn(child, [...way, node])
  }
  const isQuiet = (line) => givenIn(line, []).next().done
  /** Whether nothing after a line is come to, `if (isDark) return dark; else return light;`. */
  const isEnd = (line) => {
    if (line.type === 'Return' || (line.type === 'Do' && bare(line.value).type === 'Throw')) return true
    if (line.type === 'Block') return line.list.some(isEnd)
    return line.type === 'If' && Boolean(line.no) && isEnd(line.yes) && isEnd(line.no)
  }
  /** Whatever of several ways it goes. One that leaves the function is none. */
  const oneOf = (...ends) => {
    const open = ends.filter(Boolean)
    return open.length ? [...new Set(open.flat())] : null
  }
  /** @returns {Found[] | null} what it holds after these lines, or null when nothing after them is come to */
  const through = (lines, way, held) => {
    for (const line of lines) {
      if (line.type === 'Leave') return held
      held = after(line, way, held)
      if (!held) return null
    }
    return held
  }
  const after = (line, way, held) => {
    const inner = [...way, line]
    const isHere = around.has(line)
    if (line.type === 'Making') {
      for (const made of line.list) {
        if (around.has(made)) return here(held)
        if (made.name === name) held = made.value ? [{ node: made.value, way: [...inner, made] }] : []
      }
      return held
    }
    if (line.type === 'NamedFunction') return isHere ? here(held) : line.name === name ? [{ node: line, way }] : held
    if (line.type === 'Labeled') return after(line.body, inner, held)
    if (!isHere && isEnd(line)) return null
    if (!isHere && isQuiet(line)) return held
    switch (line.type) {
      case 'Block': return !isHere && madeBy(line).has(name) ? held : through(line.list, inner, held)
      case 'If': {
        const branch = [line.yes, line.no].find((one) => one && around.has(one))
        if (isHere) return branch ? after(branch, inner, held) : here(held)
        const is = isSo(line.test, inner)
        const yes = is === false ? null : after(line.yes, inner, held)
        const no = is === true ? null : line.no ? after(line.no, inner, held) : held
        return line.no ? oneOf(yes, no) : oneOf(no, yes)
      }
      case 'For': case 'While':
        if (isHere) return around.has(line.body) ? after(line.body, inner, held) : here(held)
        return oneOf(held, after(line.body, inner, held))
      case 'Try': {
        const parts = [line.body, ...line.catches.map(({ body }) => body), line.last].filter(Boolean)
        const part = parts.find((one) => around.has(one))
        if (part) return after(part, inner, held)
        const open = oneOf(after(line.body, inner, held), ...line.catches.map((one) => after(one.body, [...inner, one], held)))
        return open && line.last ? after(line.last, inner, open) : open
      }
      case 'SwitchLine': {
        const one = line.cases.find((c) => around.has(c))
        if (isHere) return one ? through(one.list, [...inner, one], held) : here(held)
        const { list, isSure } = cases(line, way)
        const ends = list.map((c) => through(c.list, [...inner, c], held))
        return list.length ? oneOf(...(isSure ? [] : [held]), ...ends) : held
      }
    }
    if (isHere) return here(held)
    const found = [...givenIn(line, way)]
    const first = found[0].way.at(-1)
    return first === bare(line.value ?? line) && first.sign === '=' ? [found[0]] : [...held, ...found.filter(({ way }) => ['=', '??='].includes(way.at(-1).sign))]
  }
  const last = through(home.list, way, [])
  if (!answer) return last ?? []
  // A function may be called later, when the name has got another value.
  const later = isInFunction ? home.list.flatMap((line) => [...givenIn(line, way)]) : []
  return [...answer, ...later.filter((one) => !around.has(one.way.at(-1)) && !answer.some(({ node }) => node === one.node))]
}
