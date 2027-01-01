import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { dresserOf, groundIn, isForeign, isMade, isTaken, lineOf, mayBeMade, ownAt, placesOf, reachFor, standsOut } = await import('../src/lib/design.ts')
const { slotFor, slotsFor, variantsOn, wearers } = await import('../src/lib/dress.ts')
const { hasClasses } = await import('../src/lib/kinds.ts')
const { homeOfPiece, linesOf, midway, nameOf } = await import('../src/lib/words.ts')

const theme = { platform: 'web', on: true, spacing: '0.25rem', colors: {}, radius: {}, text: {}, shadow: {}, screens: {} }
const element = (id, given) => ({ id, tag: 'div', owner: null, component: null, icon: null, phrases: [], className: null, hasClassName: false, props: {}, dynamic: [], ...given })
const modelOf = (elements, components = {}) => ({ platform: 'web', theme, components, elements: Object.fromEntries(elements.map((el) => [el.id, el])) })
const dom = (classes = '') => ({ localName: 'div', closest: () => null, getAttribute: () => classes, classList: Object.assign(classes.split(' '), { contains: (name) => classes.split(' ').includes(name) }) })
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

test('in an open component its own parts are changed one by one, and copies of other components as copies', () => {
  const [form, field, send, bars] = ['ant-form', 'ant-input', 'ant-btn', 'chart'].map(dom)
  const model = modelOf(
    [
      element('form', { tag: 'Form', component: 'EditForm', owner: 'Page' }),
      element('field', { tag: 'Input', owner: 'EditForm' }),
      element('send', { tag: 'Button', component: 'Button', owner: 'EditForm' }),
      element('bars', { tag: 'BarChart', owner: 'EditForm', chart: { data: [] } }),
      element('given', { tag: 'Panel', owner: 'EditForm', className: { target: 'given', classes: '', parts: [[null]] } }),
    ],
    { EditForm: { key: 'EditForm', slot: null, cva: null }, Button: { key: 'Button', slot: { target: 'button', classes: '', parts: [[null]] }, cva: null } }
  )
  const written = { nameOf: (one) => [...one.classList][0], theirName: () => null }
  const tree = treeOf(...Object.entries({ form, field, send, bars, given: dom('panel') }).map(([id, one]) => ({ id, doms: [one] })))
  const taken = (key) => tree.all.filter((node) => isTaken(model, tree, node, { key, block: null }, written)).map(({ id }) => id)
  assert.deepEqual([taken('EditForm'), taken('Button'), taken(null)], [['form', 'field', 'given'], ['send'], []])
  // The look of a chart is what its code says, and classes that only a copy is given are no look of a component.
  assert.deepEqual(['bars', 'send'].map((id) => isMade(model, tree, tree.all.find((node) => node.id === id), written)), [false, true])
})

test('a class is only of what is open when nothing else on the site has it', () => {
  const slot = (classes, ...parts) => ({ target: 'x', classes, parts })
  const model = modelOf(
    [
      element('row', { owner: 'Row', className: slot('row', [null, 'row-on', 'shared']) }),
      element('mark', { owner: 'Row', className: slot('mark') }),
      element('page', { owner: 'Page', className: slot('page price'), props: { popupClassName: 'pop wide', title: 'mark' } }),
      element('table', { tag: 'Table', owner: 'Page', className: slot('row-table') }),
      element('copy', { tag: 'Row', component: 'Row', owner: 'Page' }),
    ],
    { Row: { key: 'Row', file: 'row.tsx', usages: ['a', 'b'] }, Page: { key: 'Page', file: 'page.tsx', usages: [] }, Chip: { key: 'Chip', file: 'chip.tsx', usages: [], cva: { base: slot('chip mark'), groups: { tone: { new: slot('chip-new shared') } } } } }
  )
  const own = (key, block, names) => names.filter((name) => reachFor(model, { key, block }, { id: 'row', doms: [dom()] }).isOwn(name))
  assert.deepEqual(own('Row', null, ['row', 'row-on', 'shared', 'mark', 'page', 'nowhere']), ['row', 'row-on'], 'what a condition gives counts too, and so do the looks of a component')
  assert.deepEqual(own('Page', null, ['page', 'price', 'pop', 'wide', 'row', 'chip']), ['page', 'price', 'pop', 'wide'])
  assert.deepEqual(own(null, 'mark', ['row', 'mark']), [])
  assert.deepEqual(own('Chip', null, ['chip', 'chip-new', 'mark']), ['chip', 'chip-new'])
  // Where styles are only about the tags of one component, others may have the same class.
  assert.equal(reachFor(model, { key: 'Row', block: null }, { id: 'row', doms: [dom()] }).isOwn('mark', true), true)

  // A table puts `price` on its cells, which the code only says among its settings.
  const [row, table, page, cell, away] = [dom('row'), dom('row-table'), dom('page price'), dom('price row'), dom('pop')]
  cell.parentElement = table
  const all = [row, table, page, cell, away]
  for (const one of all) one.ownerDocument = { getElementsByClassName: (name) => all.filter(({ classList }) => classList.contains(name)) }
  const nodes = { page: { id: 'page', doms: [page], parent: null } }
  Object.assign(nodes, { row: { id: 'row', doms: [row], parent: nodes.page }, table: { id: 'table', doms: [table], parent: null } })
  const seen = (key, names) => names.filter((name) => reachFor(model, { key, block: null }, nodes.row, treeOf(...Object.values(nodes))).isOwn(name))
  assert.deepEqual([seen('Row', ['row', 'row-on']), seen('Page', ['page', 'price', 'pop'])], [['row-on'], ['page', 'price', 'pop']])
})

test('how far a change of one block goes is told by the places that it is in', () => {
  const model = modelOf([element('item', { owner: 'List' }), element('one', { owner: 'Page' })], { List: { name: 'List', usages: ['a'] }, Card: { name: 'Card', usages: ['a', 'b', 'c'] }, Page: { name: 'Page', usages: [] } })
  model.elements.item.owner = 'List'
  const tree = { byId: new Map([['item', [1, 2, 3, 4]], ['one', [1]]]) }
  const told = (id) => placesOf(model, tree, id)
  assert.deepEqual([told('item'), told('one')], ['изменится во всех 4 копиях этого блока', 'только в этом месте'])
  // A block of a component is in all of its places.
  model.elements.item.owner = 'Card'
  assert.equal(told('item'), 'изменится в 3 местах, где стоит Card')
})

test('words that a component only puts into a line are changed by that line', () => {
  const plain = { backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none', cursor: 'auto', fontSize: '16px', fontWeight: '400', color: 'black' }
  const seen = (parentElement, { says, ...look }) => {
    const dom = { localName: 'span', parentElement, children: [], childNodes: says ? [{ nodeType: 3, nodeValue: says }] : [], ownerDocument: { defaultView: { getComputedStyle: () => ({ ...plain, ...look }) } } }
    parentElement?.children.push(dom)
    return dom
  }
  const model = modelOf([
    element('line', { tag: 'p', owner: 'Page' }),
    element('sum', { tag: 'Money', component: 'Money', owner: 'Page' }),
    element('given', { tag: 'Money', component: 'Money', owner: 'Card' }),
    element('own', { owner: 'Page' }),
    element('text', { tag: 'span', owner: 'Money' }),
    element('list', { tag: 'Segmented', owner: 'Page', dynamicTag: true, dynamicText: true }),
  ])
  const small = { fontSize: '12px', color: 'grey' }
  /** Which of `line`, the block in it and the words in that a press on the words is about. */
  const meant = ({ id = 'sum', line = small, block = small, words = small, beside = false } = {}) => {
    const box = { id: 'line', parent: null, doms: [seen(seen(null, {}), line)], children: [] }
    const node = { id, parent: box, doms: [seen(box.doms[0], block)], children: [] }
    const hit = { id: 'text', parent: node, doms: [seen(node.doms[0], { says: '12', ...words })], children: [] }
    if (beside) seen(box.doms[0], {})
    return lineOf(model, node, hit).id
  }
  assert.equal(meant(), 'line')
  // The component says itself how they look, or the line says nothing of that.
  assert.deepEqual([meant({ words: { ...small, color: 'red' } }), meant({ line: {}, block: {}, words: {} })], ['sum', 'sum'])
  // It can be pressed, or has an edge.
  assert.deepEqual([meant({ block: { ...small, cursor: 'pointer' } }), meant({ block: { ...small, backgroundColor: 'rgb(1, 2, 3)' } })], ['sum', 'sum'])
  // Something else stands there too, the line has words of its own, or it is the line of another component.
  assert.deepEqual([meant({ beside: true }), meant({ line: { ...small, says: 'Sum:' } }), meant({ id: 'given' })], ['sum', 'sum', 'given'])
  assert.equal(meant({ id: 'own' }), 'own', 'a block of the page itself has classes of its own')
  assert.equal(lineOf(model, null, null), null)
  // What a library makes of a list says nothing of a line that can be changed there, until the component is open and shows its parts.
  const list = { id: 'list', parent: null, doms: [seen(null, {})], children: [] }
  const item = seen(list.doms[0], small)
  const name = { id: 'sum', parent: list, doms: [seen(item, small)], children: [] }
  const said = { id: 'text', parent: name, doms: [seen(name.doms[0], { says: '12', ...small })], children: [] }
  assert.deepEqual([false, true].map((isOpen) => lineOf(model, name, said, isOpen).id), ['sum', 'list'])
})

test('a component that only puts another one into its place has its look from that one', () => {
  const plain = { backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none' }
  const seen = ({ says, ...look }) => ({ localName: 'span', childNodes: says ? [{ nodeType: 3, nodeValue: says }] : [], ownerDocument: { defaultView: { getComputedStyle: () => ({ ...plain, ...look }) } } })
  const tree = ([id, look, ...inside], parent = null) => {
    const node = { id, parent, doms: look ? [seen(look)] : [] }
    return Object.assign(node, { children: inside.map((one) => tree(one, node)) })
  }
  const components = Object.fromEntries(['Status', 'Badge', 'Card', 'State', 'Once', 'Shell', 'Frame'].map((key) => [key, { key, name: key, kind: key === 'Once' ? 'single' : 'reused', ...(key === 'Shell' && { hands: 'start' }) }]))
  const model = modelOf([
    element('status', { tag: 'Status', component: 'Status', owner: 'Page' }),
    element('row', { tag: 'span', owner: 'Status', dynamicText: true }),
    element('badge', { tag: 'Badge', component: 'Badge', owner: 'Status' }),
    element('dressed', { tag: 'Badge', component: 'Badge', owner: 'Status', className: { classes: 'ml-2 bg-primary' } }),
    element('placed', { tag: 'Badge', component: 'Badge', owner: 'Status', className: { classes: 'ml-2 shrink-0' } }),
    element('mode', { tag: 'Badge', component: 'Badge', owner: 'Status' }),
    element('given', { tag: 'Badge', component: 'Badge', owner: 'Page' }),
    element('state', { tag: 'State', component: 'State', owner: 'Status' }),
    element('inner', { tag: 'Badge', component: 'Badge', owner: 'State' }),
    element('once', { tag: 'Once', component: 'Once', owner: 'Status' }),
    element('line', { owner: 'Once' }),
    element('frame', { tag: 'Card', component: 'Card', owner: 'Once' }),
    element('box', { owner: 'Card' }),
    element('last', { tag: 'Badge', component: 'Badge', owner: 'Once' }),
    element('tag', { tag: 'Tag', owner: 'Badge' }),
    element('sign', { tag: 'Clock', owner: 'Status', icon: 'lucide-react' }),
    element('shell', { tag: 'Shell', component: 'Shell', owner: 'Page' }),
    element('start', { tag: 'Frame', component: 'Frame', owner: 'Shell' }),
    element('side', { owner: 'Frame' }),
    element('main', { owner: 'Frame' }),
  ], components)
  const of = (...made) => { const { key, node } = dresserOf(model, tree(made)); return `${key} ${node.id}` }
  const from = (...inside) => of('status', {}, ...inside)
  const tag = ['tag', {}]
  assert.deepEqual([from(['badge', {}, tag]), from(['row', {}, ['badge', {}, tag], ['mode', null]]), from(['row', {}, ['placed', {}, tag]]), from(['state', {}, ['inner', {}, tag]])], ['Badge badge', 'Badge badge', 'Badge placed', 'Badge inner'])
  // Something of its own is seen, in it or around the other one, or it is given a look right there.
  assert.deepEqual([from(['row', { backgroundColor: 'red' }, ['badge', {}, tag]]), from(['row', { says: 'New' }, ['badge', {}, tag]]), from(['row', {}, ['badge', {}, tag], ['mode', {}, tag]]), from(['row', {}, ['dressed', {}, tag]])], Array(4).fill('Status status'))
  // What a page has put into it is no part of it.
  assert.deepEqual([from(['row', {}, ['given', {}, tag]]), from()], ['Status status', 'Status status'])
  // One that stands in a single place is open with it, and a frame around what it holds is none of the two.
  const framed = (...held) => from(['once', {}, ['frame', {}, ['box', {}, ['line', {}, ...held]]]])
  assert.deepEqual([framed(['last', {}, tag]), framed(['last', {}, tag], ['last', {}, tag]), from(['once', {}, ['line', { boxShadow: '0 1px 2px black' }, ['last', {}, tag]]])], ['Badge last', 'Status status', 'Status status'])
  // Several things that it has put into another one side by side are its own.
  assert.deepEqual([from(['badge', {}, ['row', {}], ['state', {}]]), from(['state', {}, ['row', {}], ['inner', {}]])], ['Status status', 'Status status'])
  // A press tells whose things are meant: those of the one around, or those that it holds. An icon goes with what it stands in.
  const window = tree(['status', {}, ['badge', {}, ['tag', {}, ['row', {}, ['state', {}, ['inner', {}]]], ['sign', {}]]]])
  const [badge] = window.children, [inside] = badge.children, [row, sign] = inside.children
  const state = row.children[0]
  assert.deepEqual([null, badge, inside, row, sign, window].map((hit) => dresserOf(model, window, hit).key), ['Badge', 'Badge', 'Badge', 'Status', 'Badge', 'Badge'])
  // It goes on into what those hold, up to a part of the design system: that one is a copy there, with settings of its own.
  const at = (hit, parts = {}) => { const { key, node } = dresserOf({ ...model, components: { ...model.components, ...parts } }, window, hit); return `${key} ${node.id}` }
  assert.deepEqual([at(state), at(state.children[0]), at(state, { State: { ...model.components.State, system: true } })], ['State state', 'State state', 'Status status'])
  // What it has handed all on to stands there as the copy itself first, and is what it has put there all the same.
  const handed = tree(['status', {}, ['row', {}, ['status', {}, ['badge', {}, tag]]]])
  handed.children[0].children[0].of = handed
  assert.deepEqual([null, handed.children[0].children[0].children[0].children[0]].map((hit) => { const { key, node } = dresserOf(model, handed, hit); return `${key} ${node.id}` }), ['Badge badge', 'Badge badge'])
  // One that hands all that it is told on to another is a copy of that one too, wherever the page shows it.
  assert.deepEqual([of('shell', {}, ['start', {}, ['side', {}], ['main', {}]]), of('shell', {}, ['side', {}], ['main', {}]), of('shell', {}, ['given', {}, tag])], ['Frame start', 'Frame shell', 'Frame shell'])
})

test('the block that is all that is seen of a component has its name', () => {
  const model = modelOf([element('window', { tag: 'Primitive.Content', owner: 'Dialog' }), element('shade', { tag: 'Primitive.Overlay', owner: 'Dialog' })], { Dialog: { key: 'Dialog', name: 'Dialog', face: 'window' } })
  assert.deepEqual(['window', 'shade'].map((id) => nameOf(model, model.elements[id])), ['Dialog', 'Primitive.Overlay'])
})

test('a press goes to a block of the component that is open, and to nothing beside it', () => {
  const model = modelOf([element('page'), element('copy', { component: 'Tabs', owner: 'Page' }), element('row', { owner: 'Tabs' }), element('words', { owner: 'Tabs' }), element('beside', { owner: 'Page' })], { Tabs: { key: 'Tabs' } })
  const at = (hit, open) => ownAt(model, hit, { key: null, block: null, stage: false, ...open })?.id ?? null
  const words = chain(['page'], ['copy'], ['row'], ['words'])
  assert.deepEqual([at(words, { key: 'Tabs' }), at(words.parent.parent, { key: 'Tabs' }), at(chain(['page'], ['beside']), { key: 'Tabs' }), at(null, { key: 'Tabs' })], ['words', 'copy', null, null])
  assert.deepEqual([at(words, { block: 'words' }), at(words.parent, { block: 'words' })], ['words', null])
})

test('where only one place is open all that it shows is a part of it, and another copy lies beside it', () => {
  globalThis.CSS ??= { escape: String }
  const model = modelOf(
    [
      element('card', { component: 'Card', owner: 'Page' }), element('title', { owner: 'Card' }), element('send', { tag: 'Button', component: 'Button', owner: 'Card' }), element('face', { tag: 'button', owner: 'Button' }),
      element('rows', { component: 'Rows', owner: 'Card' }), element('line', { owner: 'Rows' }), element('given', { owner: 'Page' }),
    ],
    { Card: { key: 'Card', kind: 'component', usages: ['card'] }, Button: { key: 'Button', kind: 'component', usages: ['send', 'x'] }, Rows: { key: 'Rows', kind: 'single', usages: ['rows'] } }
  )
  /** One copy of the card with all that is in it. The class of its place is on the outermost element. */
  const cardWith = (mark) => {
    const made = (id, parent) => ({ id, parent, children: [], doms: [{ closest: (one) => (mark && one === `.${mark}` ? {} : null), querySelector: () => null }] })
    const card = made('card', null)
    const [title, send, rows, given] = ['title', 'send', 'rows', 'given'].map((id) => made(id, card))
    return { card, title, send, face: made('face', send), rows, line: made('line', rows), given }
  }
  const [front, other] = [cardWith('front-card'), cardWith(null)]
  const tree = treeOf(...Object.values(front), ...Object.values(other))
  const open = { key: 'Card', block: null, stage: false, mark: 'front-card' }
  const taken = (nodes) => Object.values(nodes).filter((node) => isTaken(model, tree, node, open, {})).map(({ id }) => id)
  assert.deepEqual([taken(front), taken(other)], [['card', 'title', 'send', 'rows', 'line'], []])
  const at = (hit, mark) => ownAt(model, hit, { ...open, mark })?.id ?? null
  assert.deepEqual([at(front.face, 'front-card'), at(front.given, 'front-card'), at(other.title, 'front-card'), at(other.title, undefined)], ['send', 'card', null, 'title'])
  // What another component has made of it is found in it, and what the page has put there is not.
  const isIn = (within, node, mark) => groundIn(model, tree, within, { key: 'Card', mark }).isIn(node.doms[0])
  assert.deepEqual([isIn(front.card, front.face, 'front-card'), isIn(front.card, front.line, 'front-card'), isIn(front.card, front.given, 'front-card'), isIn(front.send, front.title, 'front-card'), isIn(front.card, front.face, undefined)], [true, true, false, false, false])
})

test('where all the places are meant, one that has a look of its own lies beside them', () => {
  const model = modelOf(
    [element('front', { component: 'Card', owner: 'Page', mark: 'front-card' }), element('other', { component: 'Card', owner: 'Page' }), element('title', { owner: 'Card' })],
    { Card: { key: 'Card', kind: 'component', usages: ['front', 'other'] } }
  )
  const made = (id, mark, parent = null) => ({ id, parent, children: [], doms: [{ closest: (one) => (mark && one === `.${mark}` ? {} : null), querySelector: () => null }] })
  const [front, other] = [['front', 'front-card'], ['other', null]].map(([id, mark]) => made('title', mark, made(id, mark)))
  const open = { key: 'Card', block: null, stage: false }
  const seen = (mark) => [front, other].map((hit) => [ownAt(model, hit, { ...open, mark })?.id ?? null, standsOut(model, hit, { ...open, mark })])
  assert.deepEqual([seen(undefined), seen('front-card')], [[[null, true], ['title', false]], [['title', false], [null, true]]])
  assert.equal(standsOut(model, front, { key: 'Page' }), false, 'it is a part of the page like any other')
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
  const doms = { one: dom(), large: dom(), own: dom('rounded-full pl-2'), lost: dom() }
  const copy = (id, given) => element(id, { component: button.key, ...given })
  const own = { target: 'c', classes: 'rounded-full pl-2' }
  // The last one is told its classes too, but its component does nothing with them.
  const model = modelOf([copy('one'), copy('large', { props: { size: 'lg' } }), copy('own', { className: own }), copy('lost', { className: own })], { [button.key]: button })
  const tree = treeOf(...Object.entries(doms).map(([id, one]) => ({ id, doms: [one] })))
  const on = (target, property) => wearers(model, tree, button, target, property, 1200).map((one) => Object.keys(doms).find((id) => doms[id] === one)).join(' ')
  const { base, groups: { size, variant } } = button.cva
  assert.deepEqual([on(base, 'radius'), on(size.lg, 'radius'), on(base, 'weight')], ['one lost', 'large', 'one large own lost'])
  // One side of its own leaves the other to the component.
  assert.deepEqual([on(size.md, 'pl'), on(size.md, 'px')], ['one lost', 'one own lost'])
  // What no variant says anything about yet is seen on all that are in it.
  assert.deepEqual([on(size.lg, 'shadow'), on(variant.solid, 'px'), on(variant.solid, 'shadow')], ['large', '', 'one large own lost'])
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

test('in a sentence a word gets a small letter, and a name from the code stays as it is', () => {
  assert.deepEqual(['Стрелка списка', 'Ячейка «Имя»', 'Button «Create»', 'rowButton', ''].map(midway), ['стрелка списка', 'ячейка «Имя»', 'Button «Create»', 'rowButton', ''])
})

test('an edit of a part is told in words, and leads back to its component', () => {
  const model = modelOf([element('a', { component: 'ui/tabs' }), element('b', { owner: 'ui/tabs' }), element('c')], { 'ui/tabs': { key: 'ui/tabs', name: 'Tabs' }, 'ui/card': { key: 'ui/card', name: 'Card' } })
  const home = (id, name) => homeOfPiece(model, { type: 'rule', id, name })
  assert.deepEqual([home('a', 'Tabs'), home('b', 'Tabs'), home('c', 'Table'), home(undefined, 'Card'), home('gone', 'Tabs')], ['ui/tabs', 'ui/tabs', null, 'ui/card', 'ui/tabs'])
  const said = (edit) => linesOf(model, edit).map(({ text }) => text)
  assert.deepEqual(said({ type: 'library', name: 'Button', piece: 'Кнопка', key: '/radius', util: 'rounded-full' }), ['Скругление: полное'])
  const shown = (piece) => ['hidden', 'flex', null].map((util) => said({ type: 'rule', name: 'Select', piece, changes: { '/display': { util } } })[0])
  assert.deepEqual(shown('Стрелка списка'), ['Скрыто', 'Снова видно', 'Снова видно'])
  // A block of the site itself may be laid out in another way.
  assert.deepEqual(shown('').slice(0, 2), ['Скрыто', 'Показ: Ряд или колонка'])
  assert.deepEqual(said({ type: 'rule', name: 'Tabs', piece: 'Вкладка', changes: { '/bg': { util: 'bg-transparent' }, 'hover/radius': { util: null } } }).length, 1)
})
