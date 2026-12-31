import assert from 'node:assert/strict'
import test from 'node:test'
import { attend, close, CLOSED, hide, inSight, moreOf, show, toggle } from '../src/lib/dock.ts'

test('a tab is opened beside the two and closed back to what was there', () => {
  const layers = show(CLOSED, 'layers')
  const changes = show(layers, 'changes')
  assert.deepEqual([changes.active, changes.more], ['changes', ['changes']])
  const back = close(changes, 'changes')
  assert.deepEqual([back.open, back.active, back.more], [true, 'layers', []])
})

test('several tabs stay side by side, and a press on the site keeps them', () => {
  const two = show(show(show(CLOSED, 'props'), 'changes'), 'keys')
  assert.deepEqual(two.more, ['changes', 'keys'])
  assert.deepEqual([attend(two).active, attend(two).more], ['props', ['changes', 'keys']])
  assert.equal(close(two, 'keys').active, 'changes')
  assert.deepEqual(close(two, 'changes').more, ['keys'])
  assert.equal(close(close(two, 'changes'), 'keys').open, false)
})

test('a shortcut opens a closed panel and closes it again, with no tab left behind', () => {
  const once = toggle(CLOSED, 'changes')
  const twice = toggle(once, 'changes')
  assert.deepEqual([inSight(once, 'changes'), twice.open, twice.more], [true, false, []])
})

test('a hidden panel keeps its tabs, and one from an older version has the tab it stood on', () => {
  assert.deepEqual(hide(show(CLOSED, 'keys')).more, ['keys'])
  assert.deepEqual(moreOf({ ...CLOSED, more: undefined, active: 'skin' }), ['skin'])
})
