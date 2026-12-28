import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { OUT, stepFrom } = await import('../src/lib/grid.ts')

test('the arrows go through the rows and end where these end', () => {
  // Eight in rows of three: the last row has two.
  const go = (from, ...keys) => keys.reduce((at, key) => stepFrom(at, `Arrow${key}`, 8, 3), from)
  assert.deepEqual([go(OUT, 'Down'), go(OUT, 'Right'), go(OUT, 'Up'), go(OUT, 'Left')], [0, 0, OUT, OUT])
  assert.deepEqual([go(2, 'Right'), go(3, 'Left'), go(0, 'Left'), go(7, 'Right')], [3, 2, 0, 7], 'one row goes on in the next')
  assert.deepEqual([go(1, 'Down', 'Down'), go(1, 'Down', 'Down', 'Down')], [7, 7])
  assert.equal(go(5, 'Down'), 7, 'under it there is nothing any more, but the row is not over yet')
  assert.deepEqual([go(4, 'Up'), go(1, 'Up')], [1, OUT], 'from the first row up and out')
  assert.deepEqual([stepFrom(0, 'Enter', 8, 3), stepFrom(OUT, 'ArrowDown', 0, 3)], [null, null])
})
