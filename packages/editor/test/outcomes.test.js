import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { chosenBy, outcomeEdit, reachOf } = await import('../src/lib/outcomes.ts')

const TONES = ['info', 'good', 'plain']
const at = (value, ...at) => ({ file: 'src/Order.tsx', way: ['looks', at[0] ?? 'else'], was: `"${value}"`, value, at })
const LOOKS = { tone: [at('info', 'open'), at('info', 'busy'), at('good', 'paid'), at('plain', 'closed'), at('plain')] }
const meant = (...around) => chosenBy([['tone', TONES]], LOOKS, around)[0].from.map(({ at }) => at.join())

test('the case that a copy is in is known by its data', () => {
  assert.deepEqual(meant({ tone: 'good' }), ['paid'], 'only one has such a value')
  assert.deepEqual(meant({ tone: 'info' }, { status: 'busy' }), ['busy'])
  assert.deepEqual(meant({ tone: 'info' }, { children: null }, { record: { id: 7, status: 'open' }, columns: ['busy'] }), ['open'], 'a table hands its line on as one thing')
  assert.deepEqual(meant({ tone: 'plain' }, { status: 'closed' }), ['closed'])
  assert.deepEqual(meant({ tone: 'plain' }, { status: 'torn' }), [''], 'what is written for all others')
  assert.deepEqual(meant({ tone: 'info' }, { status: 'torn' }), ['open', 'busy'], 'nothing tells them apart')
  assert.deepEqual(chosenBy([['tone', TONES]], LOOKS, [{ tone: undefined }]), [])
  assert.deepEqual(chosenBy([['tone', TONES]], undefined, [{ tone: 'good' }]), [{ name: 'tone', values: TONES, now: 'good', from: [] }])
})

test('another value goes to the place of the one that the copy has', () => {
  const [one] = chosenBy([['tone', TONES]], LOOKS, [{ tone: 'info' }, { status: 'busy' }])
  assert.deepEqual(outcomeEdit({ ...one, id: 'x' }, 'good'), { type: 'paint', name: 'tone', by: 'x', file: 'src/Order.tsx', way: ['looks', 'busy'], was: '"info"', at: ['busy'], text: 'good' })
  assert.match(reachOf(one), /Сменится для «busy», у остальных останется как есть\.$/)
  const [both] = chosenBy([['tone', TONES]], LOOKS, [{ tone: 'info' }])
  assert.deepEqual(outcomeEdit({ ...both, id: 'x' }, 'good').also, [{ file: 'src/Order.tsx', way: ['looks', 'busy'], was: '"info"' }])
  assert.match(reachOf(both), /«open», «busy»\.$/)
  const shared = { ...one, from: [{ ...one.from[0], at: [], shared: true }] }
  assert.match(reachOf(shared), /что сейчас на экране\. Так станет и в других местах/)
  assert.match(reachOf({ ...shared, within: 'OrderBadge' }), /Так станет везде, где стоит OrderBadge\.$/)
})
