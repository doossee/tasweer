import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { isElsewhere, isForAll, variesIn, wornBy } = await import('../src/lib/ways.ts')

const dom = (classes) => ({ classes, getAttribute() { return this.classes } })
const TAB = { target: 'tab', classes: 'px-3 text-sm', parts: ['px-3 text-sm', ['bg-primary font-bold', 'text-muted']] }
const worn = (slot, on, alien = false) => {
  const { classes, picked, coded } = wornBy(slot, on, alien)
  return coded ? [classes, picked, coded] : [classes, picked]
}

test('a plain element wears what its code says', () => {
  const slot = { target: 'p', classes: 'text-sm' }
  assert.equal(wornBy(slot, dom('anything'), false), slot)
})

test('the page tells which of the looks is on', () => {
  assert.deepEqual(worn(TAB, dom('px-3 text-sm bg-primary font-bold')), ['px-3 text-sm bg-primary font-bold', [0]])
  assert.deepEqual(worn(TAB, dom('px-3 text-sm text-muted')), ['px-3 text-sm text-muted', [1]])
  assert.deepEqual(worn(TAB, undefined), ['px-3 text-sm', [null]], 'one that is not on the page')
  assert.deepEqual(worn(TAB, dom('font-bold bg-card px-3 text-sm')), ['px-3 text-sm bg-primary font-bold', [0], 'bg-card'], 'another class has won over one of it')
})

test('of two looks that are both there the longer one is on', () => {
  const slot = { target: 'a', classes: '', parts: [['text-sm', 'text-sm font-bold']] }
  assert.deepEqual(worn(slot, dom('text-sm font-bold'))[1], [1])
  assert.deepEqual(worn(slot, dom('text-sm'))[1], [0])
})

test('a look without words is on when no other is, and nothing else can be', () => {
  const slot = (...parts) => ({ target: 'a', classes: parts.filter((p) => typeof p === 'string').join(' '), parts })
  assert.deepEqual(worn(slot('p-2', ['bg-primary', '']), dom('p-2'))[1], [1])
  assert.deepEqual(worn(slot('p-2', ['bg-primary', '', null]), dom('p-2 bg-card')), ['p-2', [null], 'bg-card'])
  assert.deepEqual(worn(slot('p-2', ['bg-primary', '']), dom('ant-btn'), true)[1], [null], 'a component has put the classes somewhere else')
  assert.deepEqual(worn(slot(['bg-primary', '']), dom('ant-btn'), true)[1], [null])
  assert.deepEqual(worn(slot(['bg-primary', '']), dom(''))[1], [1])
})

test('classes of the page that come from elsewhere are told apart, but not those of a component', () => {
  const slot = { target: 'a', classes: 'p-2', parts: ['p-2', [null]] }
  assert.deepEqual(worn(slot, dom('p-2 text-danger')), ['p-2', [null], 'text-danger'])
  assert.deepEqual(worn(slot, dom('p-2 ant-btn'), true), ['p-2', [null]])
})

test('a change is in the code a moment before it is on the page', () => {
  const on = dom('px-3 text-sm bg-primary font-bold')
  wornBy(TAB, on, false)
  const changed = { ...TAB, parts: ['px-3 text-sm', ['bg-card font-bold', 'text-muted']] }
  assert.deepEqual(worn(changed, on), ['px-3 text-sm bg-card font-bold', [0]])
  on.classes = 'px-3 text-sm bg-card font-bold'
  assert.deepEqual(worn(changed, on), ['px-3 text-sm bg-card font-bold', [0]])
  on.classes = 'px-3 text-sm text-muted'
  assert.deepEqual(worn(changed, on), ['px-3 text-sm text-muted', [1]], 'another tab was pressed')
})

test('the only class of a look may change too', () => {
  const slot = (one) => ({ target: 'a', classes: 'p-2', parts: ['p-2', [one, '']] })
  const on = dom('p-2 text-danger')
  assert.deepEqual(worn(slot('text-danger'), on), ['p-2 text-danger', [0]])
  assert.deepEqual(worn(slot('text-primary'), on), ['p-2 text-primary', [0]])
  on.classes = 'p-2 text-primary'
  assert.deepEqual(worn(slot('text-primary'), on), ['p-2 text-primary', [0]])
  // Undone, and this time the page is first.
  on.classes = 'p-2 text-danger'
  worn(slot('text-primary'), on)
  assert.deepEqual(worn(slot('text-danger'), on), ['p-2 text-danger', [0]])
})

test('what differs between the looks is known, and what they share is not told', () => {
  assert.deepEqual(variesIn(TAB).sort(), ['bg', 'color', 'weight'])
  assert.deepEqual(variesIn({ target: 'a', classes: '', parts: [['rounded-xl border-primary px-4', 'rounded-xl border-divider px-4']] }), ['borderColor'])
  assert.deepEqual(variesIn({ target: 'a', classes: 'p-2' }), [])
})

test('what the page has from elsewhere is known by its property', () => {
  const slot = { target: 'a', classes: 'p-2 text-main', coded: 'bg-card text-danger hover:rounded' }
  assert.deepEqual(['bg', 'color', 'radius', 'p'].map((property) => isElsewhere(slot, property)), [true, false, false, false])
  assert.equal(isElsewhere({ target: 'a', classes: 'p-2' }, 'bg'), false)
})

test('a change for all the states could be for one of them, when it is known which', () => {
  const on = wornBy(TAB, dom('px-3 text-sm text-muted'), false)
  assert.equal(isForAll(on, { '/radius': 'rounded' }), true)
  assert.equal(isForAll(on, { '/color': 'text-main' }), false, 'each has its own already')
  assert.equal(isForAll(wornBy(TAB, undefined, false), { '/radius': 'rounded' }), false)
  assert.equal(isForAll({ target: 'a', classes: 'p-2' }, { '/radius': 'rounded' }), false)
  assert.equal(isForAll({ target: 'a', classes: 'p-2', parts: ['p-2', ['bg-card', null]], picked: [0] }, { '/radius': 'rounded' }), false)
})
