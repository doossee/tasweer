import assert from 'node:assert/strict'
import { test } from 'node:test'
import { called } from 'tasweer/called'

import './alias.js'

// The page of the editor tells of which kind the project is, before anything of the editor runs.
globalThis.document = { documentElement: { dataset: { platform: 'flutter' } } }
const { CALLED, capital } = await import('../src/lib/called.ts')
const { COMMANDS, FIXED } = await import('../src/lib/keys.ts')
const { PLACES } = await import('../src/lib/chat.ts')
const { stateOf } = await import('../src/lib/talks.ts')

test('an app is called an app wherever the editor speaks of it', () => {
  assert.equal(`${capital(CALLED.it)}, вид ${CALLED.of}, показать ${CALLED.at}`, 'Приложение, вид приложения, показать в приложении')
  const labels = COMMANDS.map((c) => c.label)
  assert.ok(labels.includes('Только приложение') && labels.includes('Перейти к приложению'))
  assert.ok(FIXED.some(([, what]) => what === 'Нажать в приложении'))
  assert.deepEqual(PLACES.map((p) => p.label), ['Строкой под приложением', 'Внизу во всю ширину', 'Слева от приложения'])
  assert.equal(stateOf({ status: 'done', turns: [{ place: 'page' }] }).label, 'В приложении')
})

test('whatever runs on a phone is an app, and the rest are sites', () => {
  assert.deepEqual(['flutter', 'expo', 'next', undefined].map((platform) => `${called(platform).it}, ${called(platform).all}`), ['приложение, во всём приложении', 'приложение, во всём приложении', 'сайт, на всём сайте', 'сайт, на всём сайте'])
})
