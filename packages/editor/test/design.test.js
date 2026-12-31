import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { isForeign, isMade, mayBeMade, ownAt } = await import('../src/lib/design.ts')
const { slotFor, slotsFor, variantsOn, wearers } = await import('../src/lib/dress.ts')
const { hasClasses } = await import('../src/lib/kinds.ts')
const { homeOfPiece, linesOf } = await import('../src/lib/words.ts')

const theme = { platform: 'web', spacing: '0.25rem', colors: {}, radius: {}, text: {}, shadow: {}, screens: {} }
const element = (id, given) => ({ id, tag: 'div', owner: null, component: null, icon: null, phrases: [], className: null, hasClassName: false, props: {}, dynamic: [], ...given })
const modelOf = (elements, components = {}) => ({ platform: 'web', theme, components, elements: Object.fromEntries(elements.map((el) => [el.id, el])) })
const dom = (classes = '') => ({ localName: 'div', classList: Object.assign(classes.split(' '), { contains: (name) => classes.split(' ').includes(name) }) })
/** Blocks one in the other, from the outside in. */
const chain = (...all) => all.reduce((parent, [id, ...doms]) => ({ id, doms, parent }), null)
const treeOf = (...nodes) => ({ all: nodes, byDom: new Map(nodes.flatMap((node) => node.doms.map((one) => [one, node]))) })

test('what a library has made is told from the blocks of the project', () => {
  assert.deepEqual([{ tag: 'Table' }, { tag: 'motion.div' }, { tag: 'Card.Header' }, { tag: 'my-tag' }, { tag: 'div' }, { tag: 'Table', component: 'ui/Table' }].map((el) => isForeign({ component: null, icon: null, ...el })), [true, false, true, true, false, false])
  const [table, button, link] = [dom('ant-table'), dom('ant-btn'), dom('nav-link')]
  const model = modelOf(
    [element('table', { tag: 'Table' }), element('button', { tag: 'Button', component: 'ui/Button' }), element('plain'), element('link', { tag: 'NavLink', className: { target: 'link', classes: 'nav-link' } }), element('own', { tag: 'Chip', component: 'ui/Chip' })],
    { 'ui/Button': { key: 'ui/Button', slot: null, cva: null }, 'ui/Chip': { key: 'ui/Chip', slot: { target: 'chip', classes: 'rounded-md' }, cva: null } }
  )
  const written = { nameOf: (one) => [...one.classList][0], theirName: (one) => [...one.classList].find((name) => name.startsWith('ant-')) ?? null }
  const is = (id, one, tree = treeOf({ id, doms: [one] })) => isMade(model, tree, tree.byDom.get(one), written)
  assert.deepEqual([is('table', table), is('button', button), is('plain', table)], [true, true, false])
  // A link of a router has no look but its classes, and a component with classes of its own is changed by those, until a library has dressed it.
  assert.deepEqual([is('link', link), is('own', link), is('own', button)], [false, false, true])
  // The page may know a block of its own for what the copy shows.
  const node = { id: 'button', doms: [button] }
  assert.equal(isMade(model, { byDom: new Map([[button, { id: 'inner', doms: [button] }]]) }, node, written), false)
})

test('a plain tag of Angular may be dressed by a directive, and then it has parts of a library too', () => {
  const [cell, plain, classed] = [dom('mat-mdc-cell'), dom('note'), dom('mat-mdc-cell wide')]
  const model = { ...modelOf([element('cell', { tag: 'td' }), element('plain', { tag: 'td' }), element('classed', { tag: 'td', className: { target: 'classed', classes: 'wide' } }), element('bound', { tag: 'td', hasClassName: true })]), platform: 'angular' }
  const written = { nameOf: (one) => [...one.classList][0], theirName: (one) => [...one.classList].find((name) => name.startsWith('mat-')) ?? null }
  const is = (id, one, from = model) => isMade(from, treeOf({ id, doms: [one] }), { id, doms: [one] }, written)
  assert.deepEqual([is('cell', cell), is('plain', plain), is('classed', classed), is('bound', cell)], [true, false, false, false])
  // Anywhere else nobody but the code gives a plain tag its classes.
  assert.equal(is('cell', cell, { ...model, platform: 'vite' }), false)
  assert.deepEqual([mayBeMade(model, model.elements.cell), mayBeMade(model, model.elements.classed), mayBeMade(model, undefined)], [true, false, false])
})

test('a press goes to a block of the component that is open, and to nothing beside it', () => {
  const model = modelOf([element('page'), element('copy', { component: 'Tabs', owner: 'Page' }), element('row', { owner: 'Tabs' }), element('words', { owner: 'Tabs' }), element('beside', { owner: 'Page' })], { Tabs: { key: 'Tabs' } })
  const at = (hit, open) => ownAt(model, hit, { key: null, block: null, stage: false, ...open })?.id ?? null
  const words = chain(['page'], ['copy'], ['row'], ['words'])
  assert.deepEqual([at(words, { key: 'Tabs' }), at(words.parent.parent, { key: 'Tabs' }), at(chain(['page'], ['beside']), { key: 'Tabs' }), at(null, { key: 'Tabs' })], ['words', 'copy', null, null])
  assert.deepEqual([at(words, { block: 'words' }), at(words.parent, { block: 'words' })], ['words', null])
})

const slot = (target, classes) => ({ target, classes })
const button = {
  key: 'ui/button', name: 'Button', slot: null,
  cva: {
    id: 'cva', typed: false, base: slot('base', 'inline-flex rounded-md font-medium'), defaults: { variant: 'solid', size: 'md' },
    groups: { variant: { solid: slot('solid', 'bg-primary text-white'), ghost: slot('ghost', 'bg-transparent') }, size: { md: slot('md', 'h-9 px-4'), lg: slot('lg', 'h-11 px-6 rounded-lg') } },
  },
}

test('each thing of a copy is changed where the code says it for that copy', () => {
  const usual = variantsOn(button, element('a'), undefined)
  assert.deepEqual(usual, { variant: 'solid', size: 'md' })
  const [large, small] = [slotsFor(button, { variant: 'ghost', size: 'lg' }), slotsFor(button, usual)]
  const target = (slots, property) => slotFor(slots, property, 1200, theme).target
  assert.deepEqual(['radius', 'bg', 'px', 'pl', 'weight', 'shadow'].map((property) => target(large, property)), ['lg', 'ghost', 'lg', 'lg', 'base', 'base'])
  assert.deepEqual(['radius', 'color'].map((property) => target(small, property)), ['base', 'solid'])
  // A tag with code in the place of a name: the page tells which one it is.
  const coded = element('b', { dynamic: ['size'], props: { variant: 'ghost' } })
  assert.deepEqual(variantsOn(button, coded, dom('inline-flex bg-transparent h-11 px-6 rounded-lg')), { variant: 'ghost', size: 'lg' })
  assert.deepEqual([hasClasses(button), hasClasses({ slot: null, cva: { base: null, groups: { type: { primary: null } } } })], [true, false])
})

test('only those copies change with it that have it from the same place', () => {
  const [one, large, own] = [dom(), dom(), dom()]
  const model = modelOf([element('a', { component: button.key }), element('b', { component: button.key, props: { size: 'lg' } }), element('c', { component: button.key, className: { target: 'c', classes: 'rounded-full' } })], { [button.key]: button })
  const tree = treeOf({ id: 'a', doms: [one] }, { id: 'b', doms: [large] }, { id: 'c', doms: [own] })
  const on = (target, property) => wearers(model, tree, button, target, property, 1200)
  assert.deepEqual([on(button.cva.base, 'radius'), on(button.cva.groups.size.lg, 'radius'), on(button.cva.base, 'weight').length], [[one], [large], 3])
})

test('a sample has the look that it was made to show, whatever its copy on the page says', () => {
  /** An element of the sample of a look. */
  const sampleOf = (look, classes) => ({ ...dom(classes), closest: (selector) => (selector.includes('data-look') ? { dataset: { look: JSON.stringify(look) } } : null) })
  const copy = element('a', { component: button.key, props: { size: 'lg' }, className: { target: 'a', classes: 'rounded-full' }, dynamic: ['variant'] })
  const [ghost, usual] = [sampleOf({ variant: 'ghost', size: 'md' }), sampleOf({}, 'bg-transparent')]
  assert.deepEqual([variantsOn(button, copy, ghost), variantsOn(button, copy, usual)], [{ variant: 'ghost', size: 'md' }, { variant: 'solid', size: 'md' }])
  const model = modelOf([copy], { [button.key]: button })
  const on = (one, target, property) => wearers(model, treeOf({ id: 'a', doms: [one] }), button, target, property, 1200).length
  // What only the copy on the page says about itself is not on its samples.
  assert.deepEqual([on(ghost, button.cva.base, 'radius'), on(dom(), button.cva.base, 'radius'), on(ghost, button.cva.groups.variant.ghost, 'bg'), on(usual, button.cva.groups.variant.ghost, 'bg')], [1, 0, 1, 0])
})

test('an edit of a part is told in words, and leads back to its component', () => {
  const model = modelOf([element('a', { component: 'ui/tabs' }), element('b', { owner: 'ui/tabs' }), element('c')], { 'ui/tabs': { key: 'ui/tabs', name: 'Tabs' }, 'ui/card': { key: 'ui/card', name: 'Card' } })
  const home = (id, name) => homeOfPiece(model, { type: 'rule', id, name })
  assert.deepEqual([home('a', 'Tabs'), home('b', 'Tabs'), home('c', 'Table'), home(undefined, 'Card'), home('gone', 'Tabs')], ['ui/tabs', 'ui/tabs', null, 'ui/card', 'ui/tabs'])
  const said = (edit) => linesOf(model, edit).map(({ text }) => text)
  assert.deepEqual(said({ type: 'library', name: 'Button', piece: 'Кнопка', key: '/radius', util: 'rounded-full' }), ['Скругление: полное'])
  assert.deepEqual(said({ type: 'rule', name: 'Tabs', piece: 'Вкладка', changes: { '/bg': { util: 'bg-transparent' }, 'hover/radius': { util: null } } }).length, 1)
})
