import assert from 'node:assert/strict'
import { test } from 'node:test'

const { turns } = await import('../src/lib/turns.ts')

test('so many run at a time, and the others follow in their order', async () => {
  const inTurn = turns(2)
  const [begun, ends] = [[], {}]
  const run = (name) => inTurn(() => (begun.push(name), new Promise((done, failed) => (ends[name] = { done, failed }))))
  const soon = () => new Promise(setImmediate)
  const all = ['one', 'two', 'three', 'four', 'five'].map(run)
  await soon()
  assert.deepEqual(begun, ['one', 'two'])
  ends.two.done('2')
  await soon()
  assert.deepEqual([await all[1], begun], ['2', ['one', 'two', 'three']])
  ends.one.failed(new Error('gone'))
  await assert.rejects(all[0], /gone/)
  await soon()
  assert.deepEqual(begun, ['one', 'two', 'three', 'four'], 'one that has failed makes room as well')
  for (const name of ['three', 'four']) ends[name].done()
  await soon()
  ends.five.done()
  await Promise.all(all.slice(2))
  assert.equal(await inTurn(async () => 'later'), 'later')
})
