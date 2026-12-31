import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { fixedLook, keysOf, slotOf } = await import('../src/lib/kinds.ts')
const { giveLook } = await import('../src/lib/look.ts')

const element = (id, given) => ({ id, owner: null, component: null, phrases: [], className: null, hasClassName: false, props: {}, ...given })

test('a component that is told no words has those of its own code', () => {
  const all = [
    element('page', { component: 'Window' }),
    element('told', { component: 'Window', phrases: ['save'] }),
    element('title', { owner: 'Window', phrases: ['title', 'close'] }),
    element('foot', { owner: 'Window', phrases: ['close'] }),
    element('other', { owner: 'Card', phrases: ['about'] }),
    element('plain', { phrases: [] }),
  ]
  const model = { elements: Object.fromEntries(all.map((el) => [el.id, el])), components: {} }
  const keys = (id) => keysOf(model, model.elements[id])
  assert.deepEqual(keys('page'), ['title', 'close'])
  assert.deepEqual(keys('told'), ['save'], 'the words of its tag are its words')
  assert.deepEqual(keys('plain'), [])
})

test('where classes do nothing the look is not offered, and the panel says why', () => {
  const title = element('title', { tag: 'h1', texts: [{ index: 0, value: 'Hi' }], className: { target: 'title', classes: 'big' }, hasClassName: true, dynamic: [] })
  const Card = { key: 'Card', name: 'Card', system: true, slot: { target: 'card', classes: 'card' }, cva: null, takesClass: true, usages: [] }
  const model = (mute) => ({ elements: { title }, components: { Card }, custom: [], theme: { on: !mute, mute } })
  assert.equal(slotOf(model(false), title, undefined).classes, 'big')
  assert.equal(slotOf(model(true), title, undefined), null)
  assert.equal(fixedLook(model(false), Card), null)
  assert.match(fixedLook(model(true), Card).why, /нет Tailwind/)
  // What a library draws is not changed by classes, so that it is still changed on the page.
  assert.match(fixedLook(model(true), { ...Card, slot: null, usages: ['one'] }).why, /прямо на странице/)
  assert.match(giveLook(model(true), { name: 'h1', component: null, classes: '', props: {} }, title, undefined), /нет Tailwind/)
})

test('a component that is used once is changed in the block that it starts with', () => {
  const classes = (target) => ({ target, classes: 'p-5' })
  const all = [
    element('card', { component: 'Card' }),
    element('wait', { owner: 'Card', tag: 'p', className: classes('wait') }), element('section', { owner: 'Card', tag: 'section', className: classes('section') }), element('title', { owner: 'Card', parent: 'section' }),
    element('outer', { component: 'Outer' }), element('inner', { owner: 'Outer', component: 'Card' }),
    element('told', { component: 'Told' }), element('own', { owner: 'Told', className: classes('own') }),
    element('many', { component: 'Many' }), element('one', { owner: 'Many', className: classes('one') }),
  ]
  const component = (key, given) => ({ key, kind: 'single', takesClass: false, ...given })
  const model = { platform: 'web', theme: { on: true }, elements: Object.fromEntries(all.map((el) => [el.id, { parent: null, ...el }])), components: { Card: component('Card'), Outer: component('Outer'), Told: component('Told', { takesClass: true }), Many: component('Many', { kind: 'reused' }) } }
  const shown = (tsv) => ({ dataset: { tsv }, classList: [] })
  const target = (id, tsv) => slotOf(model, model.elements[id], tsv && shown(tsv))?.target ?? null
  // It has two beginnings, and the page tells which one of them stands there.
  assert.deepEqual([target('card', 'section'), target('card', 'wait'), target('outer', 'section'), target('card')], ['section', 'wait', 'section', null])
  // One that takes classes is changed right where it stands, and one that stands in several places is opened first.
  assert.deepEqual([target('told', 'own'), target('many', 'one')], ['told', null])
})
