import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { madeUp, madeUpAll } = await import('../src/lib/madeup.ts')

const NOW = Date.parse('2026-05-10T12:00:00Z')
const means = { win: globalThis, now: NOW, icon: 'иконка', Icon: () => 'иконка', say: (key) => `слова ${key}` }
const [text, number, flag] = ['text', 'number', 'flag'].map((is) => ({ is }))
const thing = (of) => ({ is: 'thing', of })
const list = (of) => ({ is: 'list', of })

test('words of a sample say what they are about, and what the code reads something from can be read', () => {
  const told = madeUpAll({ title: text, user_name: text, whatever: text, createdAt: text, expires_at: text, tz: text, error: text, amount_due_minor: number, year: number, pages: number, totalItems: number, disabled: flag, canEdit: flag }, means)
  assert.deepEqual(told, {
    title: 'Заголовок', user_name: told.user_name, whatever: 'Текст', createdAt: '2026-05-09T12:00:00.000Z', expires_at: '2026-05-13T12:00:00.000Z', tz: 'UTC', error: '',
    amount_due_minor: 120000, year: 2026, pages: 3, totalItems: 3, disabled: false, canEdit: true,
  })
  assert.doesNotThrow(() => new Intl.DateTimeFormat('ru', { timeZone: told.tz }).format(new Date(told.createdAt)))
})

test('a list has several things that are told from each other, and those in them have fewer', () => {
  const rows = madeUpAll({ rows: list(thing({ id: text, label: text, tags: list(text), more: { ...text, optional: true } })) }, means).rows
  assert.deepEqual(rows.map(({ label, tags }) => [label, tags.length]), [['Подпись 1', 1], ['Подпись 2', 1], ['Подпись 3', 1]])
  assert.equal(new Set(rows.map(({ id }) => id)).size, 3)
  assert.equal('more' in rows[0], false, 'it can do without')
  assert.equal(madeUpAll({ rows: list(thing({ more: { ...text, optional: true } })) }, { ...means, isFull: true }).rows[0].more, 'Текст 1')
  assert.deepEqual(madeUpAll({ rows: list(null) }, means), { rows: [] })
})

test('functions do nothing, give back what they promise, or say the words of the page', () => {
  const call = (of) => ({ is: 'call', of })
  const told = madeUpAll({ onSave: call(text), format: call(text), isOpen: call(flag), t: call(text), say: { is: 'words' }, children: { is: 'block' }, className: text }, means)
  assert.deepEqual([told.onSave(), told.format('сом'), told.format(7), told.isOpen(1), told.t('a.b'), told.say('c')], [undefined, 'сом', '7', false, 'слова a.b', 'слова c'])
  assert.deepEqual(['children', 'className'].filter((name) => name in told), [], 'they are told in another way')
})

test('things that are more than their fields are of the page itself', () => {
  const told = madeUpAll({ from: { is: 'date' }, picked: { is: 'set', of: text }, byDay: { is: 'map' }, pair: { is: 'row', of: [text, { is: 'block' }] }, icon: { is: 'block' }, Mark: { is: 'drawing' }, tone: { is: 'one', value: 'warn' }, ref: { is: 'one', value: null } }, means)
  assert.deepEqual([told.from instanceof Date, told.picked.size, told.byDay.size, told.pair.length, told.icon, told.Mark(), told.tone, 'ref' in told], [true, 1, 0, 2, 'иконка', 'иконка', 'warn', false])
  assert.equal(madeUp(null, { name: 'x', nth: null }, means), undefined)
})
