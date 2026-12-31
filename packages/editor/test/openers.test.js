import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { heldBack, press, startsOf } = await import('../src/lib/openers.ts')

/** A page and two windows: Page > Host > Dialog > Field, and a Row that a function of the file of Table makes. */
const el = (id, owner, component, more) => [id, { id, owner, component, file: `src/${id.split(':')[0]}.tsx`, parent: null, dynamic: [], ...more }]
const comp = (key, file, ...usages) => [key, { key, name: key, file: `src/${file}.tsx`, usages }]
const model = {
  elements: Object.fromEntries([
    el('page:1', 'Page', null), el('page:2', 'Page', 'Host', { parent: 'page:1' }), el('page:3', 'Page', 'Table', { parent: 'page:1' }),
    el('host:1', 'Host', 'Dialog'), el('dialog:1', 'Dialog', null), el('dialog:2', 'Dialog', 'Field', { parent: 'dialog:1' }), el('field:1', 'Field', null),
    el('table:1', 'Table', null), el('table:2', null, null),
  ]),
  components: Object.fromEntries([comp('Page', 'page'), comp('Host', 'host', 'page:2'), comp('Table', 'table', 'page:3'), comp('Dialog', 'dialog', 'host:1'), comp('Field', 'field', 'dialog:2')]),
}
const treeOf = (nodes) => ({ all: nodes, byId: new Map(nodes.map((n) => [n.id, [n]])) })
const seen = (...ids) => treeOf(ids.map((id) => ({ id, doms: [] })))

test('what holds a block back is as near to it as the page goes', () => {
  assert.deepEqual(heldBack(model, seen('page:1'), ['field:1']), ['page:2'], 'nothing of the window is there')
  assert.deepEqual(heldBack(model, seen('page:1', 'page:2'), ['field:1']), ['host:1'], 'its host is, and shows nothing')
  assert.deepEqual(heldBack(model, seen('page:1', 'page:2', 'host:1', 'dialog:1'), ['field:1']), ['dialog:2'])
  assert.deepEqual(heldBack(model, seen('page:1'), ['table:2']), ['page:3'], 'made by a function for some component of its file')
  assert.deepEqual(heldBack(model, seen('other:1'), ['field:1']), [], 'another page')
  assert.deepEqual(startsOf(model, 'Dialog'), ['dialog:1', 'host:1'])
})

/** An element of the page with what React knows of it. */
const dom = (props, { tag = 'button', inside = [], isSeen = true, outer = null } = {}) => ({
  tag, getClientRects: () => (isSeen ? [{}] : []),
  matches: (selector) => selector.split(', ').includes(tag),
  querySelectorAll: () => inside,
  __reactFiber$1: { tag: 5, memoizedProps: props, return: outer && { tag: 0, memoizedProps: outer, return: null } },
})
const page = (id, ...doms) => treeOf([{ id, doms }])

test('a press is made the way the code has it', () => {
  const done = []
  const onClick = (event) => { event.preventDefault(); done.push(event.currentTarget.tag) }
  assert.equal(press(page('a', dom({ 'data-tsv': 'a', onClick })), { id: 'a', name: 'onClick' }), true)
  assert.equal(press(page('a', dom({}, { outer: { 'data-tsv': 'a', onOpen: () => done.push('outer') } })), { id: 'a', name: 'onOpen' }), true, 'a component has it, and not its element')
  assert.equal(press(page('a', dom({ 'data-tsv': 'a', onChange: (tab) => done.push(tab) })), { id: 'a', name: 'onChange', args: ['roles'] }), true)
  assert.equal(press(page('a', dom({ 'data-tsv': 'a', onChange: ({ target }) => done.push(target.value) })), { id: 'a', name: 'onChange', args: [{ target: { value: 'map' } }] }), true)
  assert.deepEqual(done, ['button', 'outer', 'roles', 'map'])
  assert.equal(press(page('a', dom({ 'data-tsv': 'a', onClick, disabled: true })), { id: 'a', name: 'onClick' }), false, 'nobody could press it now')
  assert.equal(press(page('a', dom({ 'data-tsv': 'a', onClick }, { isSeen: false })), { id: 'a', name: 'onClick' }), false)
  assert.equal(press(page('b', dom({ 'data-tsv': 'b', onClick })), { id: 'a', name: 'onClick' }), false)
})

test('one that needs to be told what has been pressed gets a row', () => {
  const done = []
  const row = dom({ onClick: () => done.push('row') }, { tag: 'li' })
  const table = (...inside) => page('t', dom({ 'data-tsv': 't', onPick: () => done.push('nothing') }, { tag: 'ul', inside }))
  assert.equal(press(table(dom({}, { tag: 'li' }), row), { id: 't', name: 'onPick', given: true }), true)
  assert.equal(press(table(), { id: 't', name: 'onPick', given: true }), false, 'the table is empty')
  assert.deepEqual(done, ['row'])
})
