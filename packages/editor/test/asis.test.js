import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { reads, seenOf, toldOf } = await import('../src/lib/asis.ts')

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

test('a block of an app is told by the app itself, once for as long as it stands', () => {
  const asked = []
  const shown = { is: 'widget', id: 'lib/home.dart:12:7', of: 'Text', has: { data: 'Чай' } }
  const dom = { ownerDocument: { defaultView: { tasweerMirror: { told: (...one) => asked.push(one) && shown } } } }
  const node = { id: 'lib/home.dart:12:7', doms: [dom] }
  assert.equal(seenOf(node), shown)
  assert.equal(seenOf(node), shown)
  assert.deepEqual(asked, [[dom, 'lib/home.dart:12:7']])
  // Nothing is known of one that is not on the page, and of a page in another language.
  assert.equal(seenOf({ id: 'lib/home.dart:12:7', doms: [] }), null)
  assert.equal(seenOf({ id: 'src/Home.vue:12:7', doms: [dom] }), null)
  assert.equal(seenOf(undefined), null)
})
