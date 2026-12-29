import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { titleOf, whenOf } = await import('../src/lib/changes.ts')

test('a change is called without the rules of the project around its title', () => {
  const said = (title) => Object.values(titleOf(title))
  assert.deepEqual(said('feat(orders): add filters (#12)'), ['Add filters', 'orders'])
  assert.deepEqual(said('fix!: цены (!8)'), ['Цены'])
  // Those are words of the person, and a number may be a part of them.
  assert.deepEqual(said('Главная: новый заголовок'), ['Главная: новый заголовок'])
  assert.deepEqual(said('SITE-12: план (2)'), ['SITE-12: план (2)'])
  assert.deepEqual(said('fix:'), ['Fix:'])
})

test('the closer a change is, the more exact is its time', () => {
  const now = new Date(2026, 11, 29, 0, 30)
  const when = (...time) => whenOf(new Date(...time).toISOString(), now)
  assert.equal(when(2026, 11, 29, 0, 5), 'сегодня в 00:05')
  assert.equal(when(2026, 11, 28, 23, 50), 'вчера в 23:50')
  assert.equal(when(2026, 11, 27, 23, 50), '27 декабря')
  assert.match(when(2025, 11, 27), /^27 декабря 2025/)
})
