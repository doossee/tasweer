import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { canOffer, findOffers } = await import('../src/lib/offers.ts')
const { pullOut } = await import('../src/lib/drag.ts')

const component = (name, given = {}) => ({ key: `src/ui.tsx#${name}`, name, kind: given.system === false ? 'reused' : 'system', system: true, exported: true, usages: ['a', 'b'], ...given })
const of = (...components) => ({ components: Object.fromEntries(components.map((c) => [c.key, c])), insertable: [{ key: 'src/ui.tsx#Button', name: 'Button', system: true, uses: 9 }] })
const text = { is: 'text' }

test('a block can be offered for a page, and what lies over the page or holds others cannot', () => {
  const names = (...components) => components.filter((c) => canOffer(of(...components), c)).map(({ name }) => name)
  assert.deepEqual(names(component('StatCard'), component('Tabs'), component('ConfirmModal'), component('AuthProvider'), component('PageShell'), component('ModalFooter')), ['StatCard', 'Tabs', 'ModalFooter'])
  assert.deepEqual(names(component('Row', { exported: false }), component('Users', { kind: 'single' }), component('Badge', { system: false })), ['Badge'])
  assert.ok(canOffer(of(), component('Button', { exported: false })), 'one that needs nothing is ready')
})

test('data are made up for what only shows them, and the others wait for real ones', async (t) => {
  const asked = []
  const shapes = { StatCard: { label: text }, Chart: { rows: { is: 'other' } }, Seats: { label: text }, Mark: {}, Legacy: null, MenuItem: {} }
  globalThis.fetch = async (url, { body }) => {
    const { keys } = JSON.parse(body)
    asked.push(...keys)
    return Response.json({ shapes: Object.fromEntries(keys.map((key) => [key, shapes[key.split('#')[1]]])), parts: keys.filter((key) => /Item$/.test(key)) })
  }
  t.after(() => void delete globalThis.fetch)
  const model = of(component('Button'), component('StatCard'), component('Chart'), component('Seats', { system: false }), component('Mark', { system: false, still: true }), component('Legacy'), component('MenuItem'), component('InfoDialog'))
  const offers = await findOffers(model)
  assert.deepEqual(offers.map(({ name, shapes }) => [name, shapes]), [['StatCard', { label: text }], ['Chart', null], ['Seats', null], ['Mark', {}], ['Legacy', null], ['MenuItem', null]])
  assert.deepEqual(asked.map((key) => key.split('#')[1]), ['StatCard', 'Chart', 'Seats', 'Mark', 'Legacy', 'MenuItem'], 'nothing is asked about the rest')
  assert.deepEqual((await findOffers(model, 'src/ui.tsx#InfoDialog')).map(({ name }) => name), ['InfoDialog'], 'one can be asked about by itself')
})

test('a line of a list is taken along once the pointer has gone a little way with it, and a press stays a press', () => {
  const window = (globalThis.window = new EventTarget())
  const go = (type, clientX, clientY = 0) => window.dispatchEvent(Object.assign(new Event(type), { clientX, clientY }))
  let taken = 0
  const press = (button = 0) => pullOut({ button, clientX: 10, clientY: 0 }, () => taken++)
  press()
  go('pointermove', 13)
  go('pointerup', 13)
  go('pointermove', 90)
  assert.equal(taken, 0)
  press(2)
  go('pointermove', 90)
  assert.equal(taken, 0, 'the other button opens a menu')
  press()
  go('pointermove', 13, 4)
  go('pointermove', 60)
  assert.equal(taken, 1)
  delete globalThis.window
})
