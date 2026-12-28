import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { distances } = await import('../src/lib/distances.ts')

const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height })
const told = (one, other) => distances(one, other).map(({ way, size, line, guide }) => [way, size, way === 'x' ? line.top : line.left, guide && [guide.left, guide.top, guide.right, guide.bottom]])

test('a block inside of another is measured to its four sides', () => {
  assert.deepEqual(told(box(20, 10, 60, 40), box(0, 0, 100, 100)), [['x', 20, 30, null], ['x', 20, 30, null], ['y', 10, 50, null], ['y', 50, 50, null]])
  // The other way round it is the same room, and a side that they share has none.
  assert.deepEqual(told(box(0, 0, 100, 100), box(0, 0, 100, 40)), [['y', 60, 50, null]])
})

test('blocks side by side have one line between them, where both of them are', () => {
  assert.deepEqual(told(box(0, 0, 100, 40), box(116, 20, 50, 100)), [['x', 16, 30, null]])
  assert.deepEqual(told(box(116, 20, 50, 100), box(0, 0, 100, 40)), [['x', 16, 30, null]])
  assert.deepEqual(told(box(0, 100, 80, 20), box(20, 0, 20, 76)), [['y', 24, 30, null]])
})

test('a block that is further along is led to', () => {
  // Down and to the right: both lines start from the first one, and the guides go on to the second.
  assert.deepEqual(told(box(0, 0, 100, 40), box(150, 60, 50, 50)), [['x', 50, 20, [150, 20, 150, 60]], ['y', 20, 50, [50, 60, 150, 60]]])
  // Up and to the left.
  assert.deepEqual(told(box(150, 60, 50, 50), box(0, 0, 100, 40)), [['x', 50, 85, [100, 40, 100, 85]], ['y', 20, 175, [100, 40, 175, 40]]])
})

test('blocks that lie over each other have no room between them', () => {
  assert.deepEqual(told(box(0, 0, 100, 40), box(50, 20, 100, 40)), [])
  assert.deepEqual(told(box(0, 0, 100, 40), box(0, 0, 100, 40)), [])
})
