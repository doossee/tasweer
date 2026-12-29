import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { isCut, openingAt, partOf, seenPart } = await import('../src/lib/cuts.ts')

const body = { parentElement: null }
const doc = { body, defaultView: { getComputedStyle: (dom) => ({ position: 'static', transform: 'none', overflowX: 'visible', overflowY: 'visible', ...dom.look }) } }
body.ownerDocument = doc
const box = (left, top, right, bottom) => ({ left, top, right, bottom })
/** An element in its place, from the outermost box to it. */
const inside = (...all) => all.reduce((parentElement, [rect, look]) => ({ parentElement, look, ownerDocument: doc, getBoundingClientRect: () => rect }), body)
const scrolls = { overflowX: 'auto', overflowY: 'auto' }

test('a row that a list has scrolled away is seen as far as the list lets it', () => {
  const list = [box(0, 100, 400, 500), scrolls]
  const part = (row) => seenPart(row, openingAt(inside(list, [box(0, 0, 400, 2000)], [row])))
  assert.deepEqual(part(box(0, 200, 400, 240)), box(0, 200, 400, 240))
  assert.deepEqual(part(box(0, 80, 400, 120)), box(0, 100, 400, 120))
  assert.deepEqual(isCut(box(0, 80, 400, 120), part(box(0, 80, 400, 120))), { left: false, top: true, right: false, bottom: false })
  assert.equal(part(box(0, 20, 400, 60)), null)
  // Nothing around it hides anything, and what has no height was not to be seen before either.
  assert.equal(openingAt(inside([box(0, 0, 10, 10)], [box(0, 0, 90, 90)])), null)
  assert.deepEqual(seenPart(box(0, 5, 90, 5), null), box(0, 5, 90, 5))
})

test('of boxes in boxes each hides something, and one that hides to the sides hides nothing below', () => {
  const page = [box(0, 0, 300, 900), { overflowX: 'hidden' }]
  assert.deepEqual(openingAt(inside(page, [box(50, 100, 500, 400), scrolls], [box(0, 0, 1, 1)])), box(50, 100, 300, 400))
  assert.deepEqual(openingAt(inside(page, [box(0, 0, 1, 1)])), box(0, -Infinity, 300, Infinity))
})

test('what is placed by hand goes past the boxes that it is not placed in', () => {
  const list = [box(0, 100, 400, 500), scrolls]
  const menu = [box(0, 480, 200, 700), { position: 'absolute' }]
  assert.equal(openingAt(inside(list, menu)), null)
  assert.deepEqual(openingAt(inside([list[0], { ...scrolls, position: 'relative' }], menu)), list[0])
  assert.equal(openingAt(inside([list[0], { ...scrolls, position: 'relative' }], [menu[0], { position: 'fixed' }])), null)
  // What stands in such a menu goes with it.
  assert.equal(openingAt(inside(list, menu, [box(0, 600, 200, 640)])), null)
})

test('a component that shows nothing has no place, and does not take one from its copies', () => {
  const row = { ...box(0, 80, 400, 120), width: 400, height: 40 }
  const node = { doms: [inside([box(0, 100, 400, 500), scrolls], [row])] }
  assert.equal(partOf([{ doms: [] }]), null)
  assert.equal(partOf([]), null)
  assert.deepEqual(partOf([{ doms: [] }, node]), box(0, 100, 400, 120))
})
