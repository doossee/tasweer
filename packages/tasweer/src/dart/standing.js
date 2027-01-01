// Where an element stands on the page. Most stand where their code is, but one that a function gives has the place where that function is called: see built.js.
import { copyWith } from './later.js'

const known = new WeakMap()
/**
 * An element as it stands on the page. What it is in itself, what it is told and how it looks, is the same everywhere.
 * @template {{ stand?: object | null }} T
 * @param {T} element
 * @returns {T}
 */
export function standing(element) {
  if (!element?.stand) return element
  if (!known.has(element)) known.set(element, copyWith(element, { ...element.stand, stand: null }))
  return known.get(element)
}
