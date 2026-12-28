import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recent } from '../src/recent.js'

test('последние версии файла читают один раз, а старые забывают, когда места мало', () => {
  const read = []
  const make = recent((name, code) => (read.push(code), { code }), { sortOf: (name) => name.split('.')[1], room: 45 })
  const first = make('a.tsx', 'a'.repeat(10))
  assert.equal(make('b.tsx', 'a'.repeat(10)), first)
  assert.notEqual(make('a.ts', 'a'.repeat(10)), first)
  // The one that was asked for last stays longer.
  make('a.tsx', 'a'.repeat(10))
  make('a.tsx', 'b'.repeat(10))
  make('a.tsx', 'c'.repeat(10))
  assert.equal(make('a.tsx', 'a'.repeat(10)), first)
  assert.deepEqual(read.map((code) => code[0]), ['a', 'a', 'b', 'c'])
  // One that needs all the place by itself is remembered too.
  const large = make('a.tsx', 'd'.repeat(100))
  assert.equal(make('a.tsx', 'd'.repeat(100)), large)
  assert.notEqual(make('a.tsx', 'a'.repeat(10)), first)
})

test('чего прочитать не удалось, то не запоминают', () => {
  let times = 0
  const make = recent(() => {
    times++
    throw new SyntaxError('нет')
  })
  for (const n of [1, 2]) assert.throws(() => make('a.tsx', '<'), SyntaxError, String(n))
  assert.equal(times, 2)
})
