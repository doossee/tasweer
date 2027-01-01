import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { fixedLook, keysOf, onlyIn, onlyInAll, quickOf, slotOf, usualOf } = await import('../src/lib/kinds.ts')
const { giveLooks, takeLook } = await import('../src/lib/look.ts')

const element = (id, given) => ({ id, owner: null, component: null, phrases: [], className: null, hasClassName: false, props: {}, ...given })

test('a component that is told no words has those of its own code', () => {
  const all = [
    element('page', { component: 'Window' }),
    element('told', { component: 'Window', phrases: ['save'] }),
    element('title', { owner: 'Window', phrases: ['title', 'close'] }),
    element('foot', { owner: 'Window', phrases: ['close'] }),
    element('other', { owner: 'Card', phrases: ['about'] }),
    element('plain', { phrases: [] }),
  ]
  const model = { elements: Object.fromEntries(all.map((el) => [el.id, el])), components: {} }
  const keys = (id) => keysOf(model, model.elements[id])
  assert.deepEqual(keys('page'), ['title', 'close'])
  assert.deepEqual(keys('told'), ['save'], 'the words of its tag are its words')
  assert.deepEqual(keys('plain'), [])
})

test('where classes do nothing the look is changed on the page itself, and the panel of a component says so', () => {
  const title = element('title', { tag: 'h1', texts: [{ index: 0, value: 'Hi' }], className: { target: 'title', classes: 'big' }, hasClassName: true, dynamic: [] })
  const Card = { key: 'Card', name: 'Card', system: true, slot: { target: 'card', classes: 'card' }, cva: null, takesClass: true, usages: [] }
  const model = (mute) => ({ elements: { title }, components: { Card }, custom: [], theme: { on: !mute, mute } })
  assert.equal(slotOf(model(false), title, undefined).classes, 'big')
  assert.equal(slotOf(model(true), title, undefined), null)
  assert.equal(fixedLook(model(false), Card), null)
  assert.match(fixedLook(model(true), Card).why, /нигде не стоит/)
  assert.match(fixedLook(model(true), { ...Card, usages: ['one'] }).why, /прямо на странице/)
  const taken = { name: 'h1', component: null, classes: '', props: {} }
  const given = (mute) => giveLooks(model(mute), taken, [{ id: 'title', dom: undefined }], { tree: undefined, written: null })
  assert.deepEqual(given(true), { edits: [], refused: 'Вид «Заголовок 1» собирается в коде, здесь его не изменить' })
})

test('a component that is used once is changed in the block that it starts with', () => {
  const classes = (target) => ({ target, classes: 'p-5' })
  const all = [
    element('card', { component: 'Card' }),
    element('wait', { owner: 'Card', tag: 'p', className: classes('wait') }), element('section', { owner: 'Card', tag: 'section', className: classes('section') }), element('title', { owner: 'Card', parent: 'section' }),
    element('outer', { component: 'Outer' }), element('inner', { owner: 'Outer', component: 'Card' }),
    element('told', { component: 'Told' }), element('own', { owner: 'Told', className: classes('own') }),
    element('many', { component: 'Many' }), element('one', { owner: 'Many', className: classes('one') }),
  ]
  const component = (key, given) => ({ key, kind: 'single', takesClass: false, ...given })
  const model = { platform: 'web', theme: { on: true }, elements: Object.fromEntries(all.map((el) => [el.id, { parent: null, ...el }])), components: { Card: component('Card'), Outer: component('Outer'), Told: component('Told', { takesClass: true }), Many: component('Many', { kind: 'reused' }) } }
  const shown = (tsv) => ({ dataset: { tsv }, classList: [] })
  const target = (id, tsv) => slotOf(model, model.elements[id], tsv && shown(tsv))?.target ?? null
  // It has two beginnings, and the page tells which one of them stands there.
  assert.deepEqual([target('card', 'section'), target('card', 'wait'), target('outer', 'section'), target('card')], ['section', 'wait', 'section', null])
  // One that takes classes is changed right where it stands, and one that stands in several places is opened first.
  assert.deepEqual([target('told', 'own'), target('many', 'one')], ['told', null])
})

test('a field is offered the look of what is typed there', () => {
  const field = (tag, type) => quickOf({ tag, component: null, icon: null, texts: [], phrases: [], props: {}, className: { classes: 'h-9 rounded-md border px-3' } }, { localName: tag, type, childNodes: [], parentElement: null })
  const LOOK = ['bg', 'color', 'fontSize', 'radius']
  assert.deepEqual([field('input', 'text'), field('input', 'email'), field('textarea'), field('select', 'select-one')], Array(4).fill(LOOK))
  assert.deepEqual([field('input', 'checkbox'), field('input', 'range')], Array(2).fill(['bg', 'px', 'py', 'radius']))
})

test('what is offered for words is their size and colour, wherever they come from', () => {
  const TEXT = ['fontSize', 'weight', 'color', 'align']
  /** An element of the page: words of its own, or blocks with some. */
  const shown = (own, inside = '') => ({ localName: 'p', childNodes: own ? [{ nodeType: 3, nodeValue: own }] : [{ nodeType: 1 }], textContent: own + inside, parentElement: null })
  const given = (classes, more) => ({ ...element('a'), tag: 'p', icon: null, texts: [], dynamicText: false, className: { target: 'a', classes }, ...more })
  // `{children}` in the code may be words or blocks.
  assert.deepEqual(quickOf(given('mt-2'), shown('Sum')), TEXT)
  assert.deepEqual(quickOf(given('mt-2'), shown('', 'Sum')), ['bg', 'p', 'radius'])
  assert.deepEqual(quickOf(given('flex items-center gap-2 text-sm'), shown('Today at 9')), TEXT)
  // A line that only says how words look is about words, though another component has put them there.
  assert.deepEqual(quickOf(given('mt-2 text-sm font-medium text-muted'), shown('', 'Sum')), TEXT)
  assert.deepEqual(usualOf(given('text-sm'), shown('', 'Sum'), false), [...TEXT, 'bg', 'radius'])
  assert.deepEqual(quickOf(given('text-sm'), shown('')), ['bg', 'p', 'radius'], 'there are no words at all')
  assert.deepEqual(quickOf(given('rounded-lg p-4 text-sm'), shown('', 'Sum')), ['bg', 'p', 'radius'], 'a box that also has a size for its words')
  assert.deepEqual(quickOf(given('flex gap-2 text-sm'), shown('', 'Sum')), ['direction', 'gap', 'items', 'radius'])
})

test('in an app that goes by classes nothing is offered that a phone does not take from them', () => {
  const el = (id, tag, classes, more) => element(id, { tag, owner: 'Page', className: { target: id, classes }, hasClassName: true, dynamic: [], texts: [], icon: null, ...more })
  const all = [
    el('list', 'ScrollView', 'p-4 gap-2', { scrolls: true, takes: true }), el('box', 'View', 'p-2', { lays: true, takes: true, tells: ['padding-top', 'opacity'], dynamic: ['style'] }),
    el('plain', 'View', 'flex-row gap-2 p-1', { lays: true, takes: true }), el('words', 'Text', 'text-lg', { texts: [{ index: 0, value: 'Hi' }] }),
  ]
  const model = { elements: Object.fromEntries(all.map((one) => [one.id, one])), components: {}, custom: [], theme: { on: true, native: true } }
  const slots = Object.fromEntries(all.map((one) => [one.id, slotOf(model, one, undefined)]))
  const open = (id, isInstance = false) => onlyIn(slots[id], isInstance)
  // What scrolls says nothing of what is in it, and the style of a tag goes before all classes.
  assert.deepEqual(['items', 'justify', 'direction', 'gap', 'p'].map((property) => open('list').includes(property)), [false, false, false, false, true])
  assert.deepEqual(['opacity', 'pt', 'p', 'py', 'pb', 'items'].map((property) => open('box').includes(property)), [false, false, false, false, true, true])
  assert.deepEqual([open('plain'), open('words')], [undefined, undefined])
  assert.ok(!onlyInAll([slots.list, slots.plain], false, false).includes('items'))
  // A box lays out what is in it without a class for that.
  assert.deepEqual([usualOf(all[2], undefined, false), usualOf(all[0], undefined, false)].map((usual) => ['direction', 'items', 'gap'].every((property) => usual.includes(property))), [true, false])
  const given = (from, to) => giveLooks(model, takeLook(model, model.elements[from], undefined, { written: null }), [{ id: to, dom: undefined }], { tree: undefined, written: null }).edits[0].changes
  assert.deepEqual(given('plain', 'box'), { '/p': 'p-1', '/direction': 'flex-row', '/gap': 'gap-2' })
  assert.deepEqual(given('plain', 'list'), { '/p': 'p-1' })
})
