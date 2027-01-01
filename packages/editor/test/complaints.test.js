import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { complaintIn, faultIn, isPosed, isStale } = await import('../src/lib/complaints.ts')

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
  assert.deepEqual(told('vite-error-overlay', { '.message-body': 'NG5002: Unexpected closing tag', '.file': '/site/src/app/home.html:4:88' }), ['NG5002: Unexpected closing tag /site/src/app/home.html:4:88', true])
  assert.deepEqual(told('vite-error-overlay', { '.message-body': '/site/src/App.tsx: Unexpected token (5:3)', '.file': '/site/src/App.tsx:5:3' }), ['/site/src/App.tsx: Unexpected token (5:3)', true], 'файл назван и так')
  assert.deepEqual(told('nextjs-portal', {}), ['', false], 'окно Next.js стоит на странице заранее')
  assert.deepEqual(told('nextjs-portal', { [OPEN]: '', [LABEL]: 'Runtime TypeError', [WORDS]: 'tea is undefined', [PLACE]: '> 6 | tea' }), ['tea is undefined', false])
  assert.deepEqual(told('nextjs-portal', { [OPEN]: '', [LABEL]: 'Build Error', [WORDS]: 'Expected a semicolon', [PLACE]: '> 6 | tea' }), ['Expected a semicolon > 6 | tea', true])
  assert.deepEqual(told('nextjs-portal', { [OPEN]: '', [LABEL]: 'Build Error', [WORDS]: 'Failed to compile', [ALL]: './src/page.tsx' }), ['Failed to compile ./src/page.tsx', true])
})

test('Astro говорит о поломке своим окном, и там же место в коде', () => {
  const at = '/site/src/pages/teas.astro:10:4'
  const el = (said) => ({ querySelector: () => ({ localName: 'vite-error-overlay', shadowRoot: { querySelector: (selector) => (selector === '#code header h2' ? { title: at } : selector in said ? { textContent: said[selector] } : null) } }) })
  const both = (said) => (({ message, built }) => [message, built])(complaintIn(el(said)))
  assert.deepEqual(both({ '#name': 'TypeError', '#title': 'An error occurred.', '#message-content': ' tea is undefined ' }), [`tea is undefined ${at}`, false])
  assert.deepEqual(both({ '#name': 'CompilerError', '#message-content': 'Unterminated regular expression' }), [`Unterminated regular expression ${at}`, true])
  assert.deepEqual(both({ '#name': 'LocalImageUsedWrongly', '#title': 'Local image used wrongly.' }), [`Local image used wrongly. ${at}`, true])
})

test('страница, которой велели показать ошибку, не сломана', () => {
  const at = (defaultView) => ({ defaultView })
  assert.deepEqual([at({ tasweerState: { state: 'error' } }), at({}), at(null)].map(isPosed), [true, false, false])
  assert.deepEqual([at({ tasweerFault: 'нет чая' }), at({}), at(null)].map(faultIn), ['нет чая', undefined, undefined])
})

test('приложение, которое осталось на прежнем коде, не считается сломанным', () => {
  const at = (defaultView, over = null) => ({ defaultView, getElementById: (id) => (id === 'error-overlay' ? over : null) })
  const old = { tasweerStale: true, tasweerFault: 'SyntaxError' }
  // Поверх приложения об этом говорит сам Expo, если умеет.
  assert.deepEqual([at(old), at(old, {}), at({ tasweerFault: 'нет чая' }), at({}), at(null)].map(isStale), [true, false, false, false, false])
})
