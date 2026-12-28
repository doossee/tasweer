import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { keysOf } = await import('../src/lib/kinds.ts')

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
