import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { enough } = await import('../src/lib/lighter.ts')

test('a lighter picture is as wide as the sharpest screen needs it', () => {
  // By the width on this screen: an avatar, a card, a half of the page, all of it.
  assert.deepEqual([48, 300, 640, 1100, 1900].map(enough), [800, 1200, 1600, 2200, 2560])
})
