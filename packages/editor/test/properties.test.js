import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { nearestTo, stepBy } = await import('../src/lib/properties.ts')

test('a size of its own is told the closest step, and only when it is close', () => {
  const theme = { any: false, max: true, spacing: { 1: 4, 2: 8, 38: 152, 40: 160 }, maxW: { xs: 320, sm: 384 } }
  const near = (property, util) => nearestTo(property, stepBy(property, util, theme), theme)?.util ?? null
  assert.equal(near('minW', 'min-w-[150px]'), 'min-w-38')
  assert.equal(near('minW', 'min-w-[160px]'), null, 'a step that is only written as a number')
  assert.equal(near('maxW', 'max-w-[300px]'), 'max-w-xs')
  assert.equal(near('maxW', 'max-w-[120px]'), null, 'every step is far from it')
  assert.equal(near('mt', '-mt-[7px]'), '-mt-2')
  assert.equal(near('mt', 'mt-2'), null)
})
