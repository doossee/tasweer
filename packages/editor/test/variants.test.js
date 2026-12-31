import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { choicesOf, everyLook, given, variantEdit, written } = await import('../src/lib/variants.ts')

const group = (...names) => Object.fromEntries(names.map((name) => [name, null]))
const cva = { id: 'a#a', base: null, groups: { variant: group('plain', 'bold'), level: group('1', '2'), wide: group('true', 'false') }, defaults: { variant: 'plain', level: '2', wide: 'false' }, numbers: ['level'] }

test('вариант пишется в код тем, что он там значит', () => {
  assert.deepEqual(given(cva, { variant: 'bold', level: '1', wide: 'true', other: 'true' }), { variant: 'bold', level: 1, wide: true, other: 'true' })
  assert.deepEqual(written(cva, { variant: 'plain', level: '2', wide: 'true' }), { variant: null, level: null, wide: true })
  assert.deepEqual(written({ ...cva, required: ['variant'] }, { variant: 'plain' }), { variant: 'plain' }, 'обычный вариант, о котором код не говорит, называется всегда')
  assert.deepEqual(variantEdit({ ...cva, typed: true, numbers: undefined }, 'x', 'wide', 'true').value, 'true', 'по типу свойства это слово')
  assert.deepEqual([variantEdit(cva, 'x', 'level', '1'), given(null, { size: 'sm' })], [{ type: 'prop', id: 'x', name: 'level', value: 1 }, { size: 'sm' }])
})

test('над блоком стоят группы вариантов его компонента и то, что в них выбрано', () => {
  const told = (props) => choicesOf({ id: 'x', props }, { cva }).map(({ name, now, values }) => [name, now, values.length])
  assert.deepEqual(told({ level: 1 }), [['variant', 'plain', 2], ['level', '1', 2], ['wide', 'false', 2]])
  assert.deepEqual(choicesOf({ id: 'x', props: {} }, { cva })[1].edit('1'), { type: 'prop', id: 'x', name: 'level', value: 1 })
  assert.deepEqual([choicesOf({ id: 'x', props: {} }, { cva: null }), choicesOf({ id: 'x', props: {} }, null)], [[], []])
})

test('сравнивают с обозримым числом видов, и первыми идут цвет и размер', () => {
  const few = everyLook({ cva: { ...cva, groups: { wide: group('true', 'false'), size: group('sm', 'md', 'icon-sm') } } })
  assert.deepEqual(few, [{ size: 'sm', wide: 'true' }, { size: 'sm', wide: 'false' }, { size: 'md', wide: 'true' }, { size: 'md', wide: 'false' }])
  const nine = group(...'abcdefghi')
  const many = everyLook({ cva: { ...cva, groups: { tone: nine, look: nine, variant: nine, size: group('sm', 'md') }, defaults: { tone: 'a', look: 'a' } } })
  assert.equal(many.length, 18 + 8 + 8)
  assert.deepEqual([many[0], many.at(-1)], [{ variant: 'a', size: 'sm' }, { look: 'i' }])
  assert.deepEqual(everyLook({ cva: null }), [{}])
})
