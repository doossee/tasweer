import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { reads, toldApp, toldOf } = await import('../src/lib/asis.ts')

const element = (type, props = {}) => ({ $$typeof: Symbol.for('react.element'), type, props })
const FRAGMENT = Symbol.for('react.fragment')

test('what a block is told is read as data: plain values, things, dates, blocks and what is to be done', () => {
  const told = toldOf({
    title: 'Чай', count: 0, wide: true, none: null, gone: undefined, tags: ['a', undefined], look: { width: 2, note: undefined }, at: new Date('2026-05-10T12:00:00Z'),
    onOpen: () => {}, by: reads('name'), never: NaN, lost: new Date('?'), kinds: new Set(['a']), made: new (class Model {})(),
  })
  assert.deepEqual(told, {
    title: 'Чай', count: 0, wide: true, none: null, tags: ['a', null], look: { is: 'thing', of: { width: 2 } }, at: { is: 'date', of: '2026-05-10T12:00:00.000Z' },
    onOpen: { is: 'act' }, by: { is: 'read', of: 'name' }, never: { is: 'other' }, lost: { is: 'other' }, kinds: { is: 'other' }, made: { is: 'other' },
  })
})

test('blocks among the values are known by their ids, and only a fragment does without', () => {
  const badge = element('i', { 'data-tsv': 'a.tsx:1:1', tone: 'red', children: ['Новый ', 2] })
  const { value, icon } = toldOf({ value: element(FRAGMENT, { children: [5, badge, null] }), icon: element('svg', { width: 16 }) })
  assert.deepEqual(value, { is: 'block', id: null, told: {}, kids: [5, { is: 'block', id: 'a.tsx:1:1', told: { tone: 'red' }, kids: ['Новый ', 2] }, null] })
  assert.deepEqual(icon, { is: 'other' })
})

test('too much is not read: a list of data is nothing to be written into the code', () => {
  const row = { id: 1, name: 'Ада', tags: ['a', 'b'] }
  const { few, many } = toldOf({ few: Array.from({ length: 20 }, () => row), many: Array.from({ length: 400 }, () => row) })
  assert.ok(!JSON.stringify(few).includes('other'))
  assert.ok(JSON.stringify(many).includes('{"is":"other"}'))
  const loop = {}
  loop.self = loop
  assert.ok(JSON.stringify(toldOf({ loop })).length < 300)
})

test('in an app on React Native words get a text around them where any block may stand', () => {
  const [block, text] = [{ is: 'block' }, { is: 'string' }]
  const shapes = { header: block, title: text, rows: { is: 'list', of: { is: 'thing', of: { icon: block, name: text } } }, pair: { is: 'row', of: [block, text] }, show: { is: 'call', of: block }, say: { is: 'call', of: text } }
  const badge = element('i', { 'data-tsv': 'a.tsx:1:1' })
  const words = (of) => ({ is: 'words', of })
  const told = toldApp({ header: 'Чай', title: 'Чай', rows: [{ icon: 'a', name: 'a' }, { icon: badge, name: 'b' }], pair: ['a', 'b'], show: reads('name'), say: reads('name'), other: 'Чай' }, shapes)
  assert.deepEqual(told, {
    header: words('Чай'), title: 'Чай',
    rows: [{ is: 'thing', of: { icon: words('a'), name: 'a' } }, { is: 'thing', of: { icon: { is: 'block', id: 'a.tsx:1:1', told: {} }, name: 'b' } }],
    pair: [words('a'), 'b'], show: { is: 'read', of: 'name', isWords: true }, say: { is: 'read', of: 'name' }, other: 'Чай',
  })
  // Nothing at all needs no text, and a number is shown by what asks for one.
  assert.deepEqual(toldApp({ header: '' }, shapes), { header: '' })
})
