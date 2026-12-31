import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { copyOn, seenOf, toldLike } = await import('../src/lib/samples.ts')
const { hasLooks, loneCell, openingOf, sectionsOf } = await import('../src/lib/stage.ts')
const { fillOf } = await import('../src/lib/variants.ts')

const group = (...names) => Object.fromEntries(names.map((name) => [name, null]))
const flag = (name) => ({ name, kind: 'flag', optional: true })
const component = (given) => ({ key: 'ui/button', name: 'Button', slot: null, cva: null, props: [], empty: false, ...given })
const shown = (c, look = {}) => sectionsOf(c, look).map(({ title, cells }) => [title, ...cells.map(({ label }) => label)])

test('a component is shown in its states, variants and sizes, and not in what only orders its rows', () => {
  const cva = { id: 'a', base: { target: 'a', classes: 'p-2 hover:bg-card disabled:opacity-50' }, groups: { variant: group('primary', 'ghost'), sortOrder: group('asc', 'desc') }, defaults: { variant: 'primary' } }
  const button = component({ cva, props: [flag('loading'), flag('wide')] })
  assert.deepEqual(shown(button, cva.defaults), [['Состояния', 'Обычное', 'Под мышкой', 'Недоступно', 'Загрузка'], ['Вариант', 'Главный', 'Прозрачный']])
  const [states, variants] = sectionsOf(button, { variant: 'ghost' })
  assert.deepEqual(states.cells.map(({ props }) => props), [{ variant: 'ghost' }, { variant: 'ghost', className: 'bg-card' }, { variant: 'ghost', disabled: true }, { variant: 'ghost', loading: true }])
  assert.deepEqual(variants.cells.map(({ look }) => look), [{ variant: 'primary' }, { variant: 'ghost' }])
})

test('one look alone is not compared with anything', () => {
  const cva = { id: 'a', base: null, groups: { variant: group('line', 'switch') }, defaults: { variant: 'line' } }
  const [tabs, card, field] = [component({ cva }), component(), component({ props: [flag('disabled')] })]
  assert.deepEqual([tabs, card, field].map((c) => shown(c).map(([title]) => title)), [['Вариант'], ['Состояния'], ['Состояния']])
  assert.deepEqual([tabs, card, field].map(hasLooks), [true, false, true])
})

test('a sample gets words and numbers in the place of those of a page', () => {
  const props = [{ name: 'label', kind: 'text' }, { name: 'hint', kind: 'text', optional: true }, { name: 'title', kind: 'text', optional: true }, { name: 'total', kind: 'number' }, { name: 'step', kind: 'number', optional: true }, flag('wide')]
  assert.deepEqual(fillOf({ props, stubs: { options: [], value: {} } }), { options: [], value: {}, label: 'Подпись', title: 'Заголовок', total: 3 })
  assert.deepEqual(fillOf({ props: [] }), {})
})

test('a sample is told the same as its copy, but does nothing on the page', () => {
  const told = toldLike({ id: 'a', ref: {}, className: 'mt-4', style: {}, autoFocus: true, 'data-tsv': 'x', active: 'users', render: Number, onChange: () => assert.fail() })
  assert.deepEqual(Object.keys(told), ['active', 'render', 'onChange'])
  assert.deepEqual([told.active, told.render, told.onChange()], ['users', Number, undefined])
})

/** What React has made, from the outside in: `[kind, given, ...inside]`. A string is a tag, `null` something that lies over the page. */
const made = (outer, [kind, given = {}, ...inside]) => {
  const isTag = typeof kind === 'string'
  const box = given.hidden || given.flat ? { width: 0, height: 0 } : { width: 300, height: 200 }
  const ownerDocument = { defaultView: { getComputedStyle: () => ({ position: given.position ?? 'static' }) } }
  const dom = isTag ? { name: kind, isConnected: true, ownerDocument, getBoundingClientRect: () => box, getClientRects: () => (given.hidden ? [] : [{}]), contains: (other) => { for (let at = other; at; at = at.outer) if (at === dom) return true; return false } } : null
  const fiber = { tag: isTag ? 5 : kind === null ? 4 : kind.isProvider ? 10 : 0, type: kind, elementType: kind, memoizedProps: given, stateNode: dom, return: outer, child: null, sibling: null }
  if (dom) for (let at = outer; at && !dom.outer; at = at.return) dom.outer = at.stateNode
  const all = inside.map((one) => made(fiber, one))
  all.forEach((one, i) => (one.sibling = all[i + 1] ?? null))
  fiber.child = all[0] ?? null
  return fiber
}
const fiberOf = (...all) => made(null, ['main', {}, ...all]).child
const pageOf = (page) => {
  const root = { __reactContainer$1: { stateNode: { current: { child: made(null, page) } } } }
  return { querySelectorAll: () => [root] }
}
/** The element of a name, wherever it stands. */
const find = (doc, name) => { const look = (fiber) => fiber && (fiber.stateNode?.name === name ? fiber.stateNode : (look(fiber.child) ?? look(fiber.sibling))); return look(doc.querySelectorAll()[0].__reactContainer$1.stateNode.current.child) ?? null }

test('samples are made after the copy that is worked with, with all that is given around it', () => {
  const [Tabs, Theme] = [() => {}, { isProvider: true }]
  const at = (id) => ({ 'data-tsv': id })
  const doc = pageOf(['main', {},
    [Tabs, { ...at('hidden'), active: 'none' }, ['i', { hidden: true }]],
    [Tabs, { ...at('first'), active: 'a' }, ['ul', {}, ['li']]],
    [Theme, { value: 'dark' }, [Tabs, { ...at('second'), active: 'b' }, ['ol', at('second'), [Tabs, { ...at('second'), active: 'part' }, ['b']]]]],
    [Tabs, { ...at('window'), active: 'c' }, [null, {}, ['dialog']]],
  ])
  const copy = (near, before) => { const found = copyOn(doc, () => true, near && find(doc, near), before); return found && [found.id, found.props.active, found.dom.name, found.around.map(({ value }) => value)] }
  assert.deepEqual(copy(null), ['first', 'a', 'ul', []], 'the first one that is seen')
  assert.deepEqual(copy('b'), ['second', 'b', 'ol', ['dark']], 'the one that the element is a part of, and not its own part')
  assert.deepEqual(copy(null, 'second'), ['second', 'b', 'ol', ['dark']], 'the one from before')
  assert.deepEqual(copy('dialog'), ['first', 'a', 'ul', []], 'one that lies over the page has no place of its own')
  assert.equal(copyOn(doc, (id) => id === 'window', null), null)
})

test('a window is seen over the page, and what stands in its place is seen there', () => {
  const [Card, Modal] = [() => {}, () => {}]
  const seen = (...made) => { const { here, over } = seenOf(fiberOf(...made)); return [here.map(({ name }) => name), over.map(({ name }) => name)] }
  assert.deepEqual(seen([Card, {}, ['section', {}, ['h2']]]), [['section'], []])
  // What a library puts a window into has no size, and neither has what is left in the place of it.
  assert.deepEqual(seen([Modal, {}, ['span', { flat: true }], [null, {}, ['div', { flat: true }, ['i', { position: 'fixed' }], ['b', { position: 'fixed' }]]]]), [[], ['div']])
  assert.deepEqual(seen([Modal, {}, ['div', { flat: true }, ['article', { position: 'fixed' }, ['h2']]]]), [[], ['article']], 'one that is made without any library')
  assert.deepEqual(seen([Modal, {}, ['button'], [null, {}, ['ul', { hidden: true }, ['li', { hidden: true }]]]]), [['button'], []], 'a list that is closed')
})

test('a window is told to be open by the settings that it has for that', () => {
  const flags = (...names) => component({ props: names.map(flag) })
  assert.deepEqual([flags('open', 'loading'), flags('isVisible'), flags('showIcon', 'reopened'), component()].map(openingOf), [{ open: true }, { isVisible: true }, { open: true }, { open: true }])
  const cva = { id: 'a', base: null, groups: { size: group('sm', 'lg') }, defaults: { size: 'sm' } }
  const { label, look, props } = loneCell(component({ cva }), { size: 'lg' })
  assert.deepEqual([label, look, props], ['', { size: 'lg' }, { size: 'lg' }], 'it stands alone, without a caption')
})
