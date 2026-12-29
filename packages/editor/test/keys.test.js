import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { lettersFor } = await import('../src/lib/keys.ts')

/** A press on something that goes by these names, such as `input` or `[role=menu]`. */
function on(names, more = {}) {
  const at = { closest: (list) => (list.split(', ').some((one) => names.includes(one)) ? at : null), ...more }
  return lettersFor({ composedPath: () => [at] })
}

test('letters belong to the text that is being typed on the site', () => {
  assert.equal(on(['input'], { type: 'text' }), 'text')
  assert.equal(on(['textarea'], { type: 'textarea' }), 'text')
  assert.equal(on(['[role=textbox]']), 'text')
  assert.equal(on([], { isContentEditable: true }), 'text')
  assert.equal(on(['input', '[role=combobox]'], { type: 'search' }), 'text', 'a list with a field to search it')
})

test('a tick, a switch and a field that only shows take no letters', () => {
  assert.equal(on(['input'], { type: 'checkbox' }), null)
  assert.equal(on(['input'], { type: 'radio' }), null)
  assert.equal(on(['input'], { type: 'text', readOnly: true }), null)
  assert.equal(on(['button']), null)
})

test('menus and lists look for their rows by a letter', () => {
  assert.equal(on(['div', '[role=menu]']), 'rows')
  assert.equal(on(['select']), 'rows')
  assert.equal(on(['button', '[role=combobox]']), 'rows')
  assert.equal(on(['input', '[role=combobox]'], { type: 'search', readOnly: true }), 'rows')
})
