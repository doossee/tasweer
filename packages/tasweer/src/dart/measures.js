// Ways to say one value of a look: how it is read in Dart, and how it is written.
import { knowSize } from '../classes.js'
import { alien } from './pen.js'
import { chosenIn, colorIn, colorOf, numberOf, sizeIn, sizeOf } from './values.js'

export const size = {
  read: (node, { at, sizes }) => sizeOf(node, at, sizes),
  write: (value) => ({ text: sizeIn(value), isConst: true }),
}
export const color = {
  read: (node, { at, colors }) => colorOf(node, at, colors),
  write: (value, { at }) => colorIn(value, at),
}
/** The colour of a text and its size are written in the same way, and so are those of a line, so a constant that is a size has to be known for one. */
export const named = (value) => {
  if (value?.includes('.') && /^[A-Z]/.test(value)) knowSize(value)
  return value
}
/** So many times a size, whatever it is counted in. */
const times = (said, n) => said.replace(/^[\d.]*\d/, (amount) => String(Math.round(amount * n * 1000) / 1000))
/** A circle is told how far it goes from its middle, and the look says how large it is. */
export const circle = {
  read(node, d) {
    const said = sizeOf(node, d.at)
    return said && (/^\d/.test(said) ? times(said, 2) : number(2).read(node, d))
  },
  write(value) {
    const text = sizeIn(value)
    if (!/^\d/.test(text)) throw alien()
    return { text: times(text, 1 / 2), isConst: true }
  },
}
/** A plain number. `by` is how many of it make one of the look. */
export const number = (by = 1, form = (n) => String(n)) => ({
  read(node, { at }) {
    const n = numberOf(node, at)
    return n === null ? null : form(Math.round(n * by * 1000) / 1000)
  },
  write(value) {
    const n = Number(value.replace(/^\[|(px)?\]$/g, ''))
    if (Number.isNaN(n)) throw alien()
    return { text: String(Math.round((n / by) * 10000) / 10000), isConst: true }
  },
})
const WEIGHTS = { thin: 'w100', extralight: 'w200', light: 'w300', normal: 'w400', medium: 'w500', semibold: 'w600', bold: 'w700', extrabold: 'w800', black: 'w900' }
export const weight = {
  read(node) {
    const name = chosenIn(node)
    return name === 'normal' || name === 'bold' ? name : (Object.keys(WEIGHTS).find((key) => WEIGHTS[key] === name) ?? null)
  },
  write(value) {
    if (!WEIGHTS[value]) throw alien()
    return { text: `FontWeight.${value === 'normal' || value === 'bold' ? value : WEIGHTS[value]}`, isConst: true }
  },
}
