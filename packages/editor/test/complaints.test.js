import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { complaintIn, faultIn, isPosed } = await import('../src/lib/complaints.ts')

/** A page with something of the site's tools over it, that says these words at these places. */
const page = (localName, said) => {
  const el = localName && { localName, shadowRoot: { querySelector: (selector) => (selector in said ? { textContent: said[selector] } : null) } }
  return { querySelector: () => el, defaultView: {} }
}
const OPEN = '[data-nextjs-dialog-overlay]:not([data-rendered="false"])'
const [LABEL, WORDS, PLACE, ALL] = ['#nextjs__container_errors_label', '#nextjs__container_errors_desc', '[data-nextjs-codeframe] [data-text]', '[data-nextjs-terminal]']
const told = (...args) => {
  const found = complaintIn(page(...args))
  return found && [found.message, found.built]
}

test('о поломке говорят окна Vite и Next.js, и видно, сломан ли сам код', () => {
  assert.equal(told(null), null)
  assert.deepEqual(told('vite-error-overlay', { '.message-body': ' Unexpected token ' }), ['Unexpected token', true])
  assert.deepEqual(told('nextjs-portal', {}), ['', false], 'окно Next.js стоит на странице заранее')
  assert.deepEqual(told('nextjs-portal', { [OPEN]: '', [LABEL]: 'Runtime TypeError', [WORDS]: 'tea is undefined', [PLACE]: '> 6 | tea' }), ['tea is undefined', false])
  assert.deepEqual(told('nextjs-portal', { [OPEN]: '', [LABEL]: 'Build Error', [WORDS]: 'Expected a semicolon', [PLACE]: '> 6 | tea' }), ['Expected a semicolon > 6 | tea', true])
  assert.deepEqual(told('nextjs-portal', { [OPEN]: '', [LABEL]: 'Build Error', [WORDS]: 'Failed to compile', [ALL]: './src/page.tsx' }), ['Failed to compile ./src/page.tsx', true])
})

test('страница, которой велели показать ошибку, не сломана', () => {
  const at = (defaultView) => ({ defaultView })
  assert.deepEqual([at({ tasweerState: { state: 'error' } }), at({}), at(null)].map(isPosed), [true, false, false])
  assert.deepEqual([at({ tasweerFault: 'нет чая' }), at({}), at(null)].map(faultIn), ['нет чая', undefined, undefined])
})
