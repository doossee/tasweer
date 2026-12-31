import assert from 'node:assert/strict'
import { test } from 'node:test'

import './alias.js'
const { chartName, isInChart, settingsOfPart, toldFor, wholeChart } = await import('../src/lib/charts.ts')
const { canWrap } = await import('../src/lib/blocks.ts')
const { linesOf } = await import('../src/lib/words.ts')

const elements = Object.fromEntries([
  ['card', { tag: 'div', parent: null }],
  ['room', { tag: 'ResponsiveContainer', parent: 'card', chart: 'whole' }],
  ['chart', { tag: 'BarChart', parent: 'room', chart: 'whole' }],
  ['axis', { tag: 'XAxis', parent: 'chart', chart: 'part' }],
  ['bars', { tag: 'Charts.Bar', parent: 'chart', chart: 'part' }],
  ['bar', { tag: 'Cell', parent: 'bars', chart: 'part' }],
  ['line', { tag: 'Line', parent: null, chart: 'part', props: { type: 'natural' } }],
].map(([id, el]) => [id, { id, component: null, props: {}, list: 'one', texts: [], dynamic: [], ...el }]))
const model = { elements, components: {}, edits: [], tasks: [], theme: {} }
const { card, room, chart, axis, bars, bar, line } = elements

test('a part of a chart is called by what it is in it', () => {
  assert.deepEqual([chart, axis, bars, bar, line].map((el) => chartName(model, el)), ['График', 'Ось снизу', 'Столбцы', 'Столбец', 'Линия'])
})

test('blocks stand beside a whole chart, and not among its parts', () => {
  assert.deepEqual([bar, axis, chart, room, card].map((el) => wholeChart(model, el).id), ['room', 'room', 'room', 'room', 'card'])
  assert.deepEqual([bar, chart, room, card, line].map((el) => isInChart(model, el)), [true, true, false, false, true])
  assert.deepEqual([[axis, bars], [room], [card]].map((blocks) => canWrap(model, blocks)), [false, true, true])
})

test('one of the bars is told how wide it is together with the others', () => {
  assert.deepEqual([bar, bars, axis].map((el) => toldFor(model, el).id), ['bars', 'bars', 'axis'])
  assert.deepEqual(settingsOfPart(toldFor(model, bar)).map((p) => p.name), ['barSize', 'radius'])
  assert.deepEqual(settingsOfPart(card), [])
  // A bend that is none of the usual ones can still be seen, and left as it is.
  assert.deepEqual(settingsOfPart(line).find((p) => p.name === 'type').values, ['linear', 'monotone', 'step', 'natural'])
})

test('an edit of a chart is said in its words', () => {
  const said = (edit) => linesOf(model, { uid: '1', file: 'a.tsx', ...edit }).map((one) => one.text)
  assert.deepEqual(said({ type: 'prop', id: 'line', name: 'type', value: 'monotone' }), ['Форма линии: плавная'])
  assert.deepEqual(said({ type: 'prop', id: 'bars', name: 'barSize', value: 12 }), ['Ширина столбца: 12'])
  assert.deepEqual(said({ type: 'paint', by: 'bar', name: 'fill', way: ['HUE'], was: 'hues.blue', code: 'hues.lightBlue', said: 'lightBlue' }), ['Заливка: голубой'])
  assert.deepEqual(said({ type: 'paint', by: 'line', name: 'stroke', way: ['stroke'], was: '"red"', text: '#112233' }), ['Цвет линии: #112233'])
})
