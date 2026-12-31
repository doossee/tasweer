// Things of a list as they stand on the page: which of them is meant, where one may go, and what is told to the code.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import './alias.js'
Object.assign(globalThis, { window: { getComputedStyle: () => ({ position: 'static' }) }, NodeFilter: { SHOW_TEXT: 4 } })
const { blockNaming, gapAmong, gapAt, isAt, isAtOthers, listEdit, placeAt, relation, rowsBeside, settingsOf, stepsOf } = await import('../src/lib/things.ts')

const body = { localName: 'body', children: [], parentElement: null }
const textsIn = (one) => one.childNodes.flatMap((child) => (child.localName ? textsIn(child) : [child]))
const ownerDocument = {
  body,
  createTreeWalker(root) {
    const texts = textsIn(root)
    return { nextNode: () => texts.shift() ?? null }
  },
}
/** `el('li', ['words', el('svg')], [left, top, right, bottom])` */
function el(localName, inside = [], [left, top, right, bottom] = [0, 0, 1, 1]) {
  const one = {
    localName, ownerDocument, parentElement: null,
    matches: (names) => names.split(', ').includes(localName),
    closest: () => null,
    contains: (other) => { for (let up = other; up; up = up.parentElement) if (up === one) return true; return false },
    querySelectorAll: (names) => one.children.flatMap((child) => [...(child.matches(names) ? [child] : []), ...child.querySelectorAll(names)]),
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ left, top, right, bottom }),
  }
  one.childNodes = inside.map((child) => (typeof child === 'string' ? { nodeValue: child, parentElement: one } : Object.assign(child, { parentElement: one })))
  one.children = one.childNodes.filter((child) => child.localName)
  return one
}
/** Things under one another, each 100 wide and 20 high, 10 apart. */
const column = (count, top = 0, left = 0) => Array.from({ length: count }, (_, i) => el('li', ['one'], [left, top + i * 30, left + 100, top + i * 30 + 20]))
const row = (count) => Array.from({ length: count }, (_, i) => el('li', ['one'], [i * 110, 0, i * 110 + 100, 20]))
const listOf = (items, more) => ({ file: 'src/nav.ts', path: 'nav', items, things: items.map((_, i) => ({ name: `№ ${i}`, was: `{ id: ${i} }`, codes: [] })), ...more })

test('the lines of the other sections of a menu are made the same way', () => {
  const section = (title, ...lines) => el('section', [el('h3', [title]), el('ul', lines.map((words) => el('li', [words])))])
  const nav = el('nav', [section('Park', 'Cars', 'Gates'), section('Money', 'Bills'), el('section', [el('p', ['Nothing here'])]), section('More', 'Help', 'About')])
  body.children = [Object.assign(nav, { parentElement: body })]
  const said = (items) => rowsBeside(items).map((line) => line.map((item) => item.childNodes[0].nodeValue))
  const [park, money] = nav.children.map((one) => one.children[1]?.children)
  assert.deepEqual(said(park), [['Bills'], ['Help', 'About']])
  assert.deepEqual(said(money), [['Cars', 'Gates'], ['Help', 'About']])
  // Two lists in one section stand closer than those of another.
  const both = el('section', [el('ul', [el('li', ['One'])]), el('ul', [el('li', ['Two'])])])
  body.children = [Object.assign(el('nav', [both, section('More', 'Help')]), { parentElement: body })]
  assert.deepEqual(said(both.children[0].children), [['Two'], ['Help']])
})

test('where a thing goes in the code, when the page does not show them all', () => {
  const to = (items, index, gap) => placeAt({ items }, index, gap)
  assert.deepEqual([to([0, 1, 2], 0, 2), to([0, 1, 2], 0, 3), to([0, 1, 2], 2, 0), to([0, 1, 2], 1, 1)], [1, 2, 0, 1])
  // The second one is not on the page: what goes between the first and the third stands right after the first.
  assert.deepEqual([to([0, 2, 3], 3, 1), to([0, 2, 3], 0, 2)], [1, 2])
  // One of another list has no place here yet, and a title between them is none of them.
  assert.deepEqual([to([0, 1], null, 0), to([0, 1], null, 1), to([0, 1], null, 2), to([-1, 4, 5], null, 0), to([-1], null, 1)], [0, 1, 2, 4, 0])
})

test('a thing is let go between two others, also those of another list', () => {
  const [near, far] = [column(3), column(2, 200)]
  assert.deepEqual(gapAt(near, { x: 50, y: 34 }), { gap: 1, line: { left: 0, right: 100, top: 24, bottom: 26 }, far: 0 })
  assert.deepEqual(gapAt(near, { x: 50, y: 48 }).gap, 2)
  assert.equal(gapAt(near, { x: 50, y: 140 }), null)
  assert.deepEqual([gapAt(row(3), { x: 160, y: 10 }).gap, gapAt(row(3), { x: 180, y: 10 }).line], [1, { left: 214, right: 216, top: 0, bottom: 20 }])
  const all = [near, far].map((items) => ({ items, list: listOf(items.map((_, i) => i)) }))
  assert.deepEqual([{ x: 50, y: 60 }, { x: 50, y: 205 }, { x: 50, y: 500 }].map((at) => { const found = gapAmong(all, at); return found && [all.indexOf(found.to), found.gap] }), [[0, 2], [1, 0], null])
  // A single one says nothing of how they stand: it is as in the list that the thing comes from.
  const [only] = column(1, 200)
  assert.equal(gapAmong([all[0], { items: [only], list: listOf([0]) }], { x: 10, y: 218 }).gap, 1)
})

test('columns of two lists in one table: one goes between those of its own list, or into the other one', () => {
  const heads = row(4)
  const [own, other] = [listOf([-1, -1, 0, 1]), listOf([0, 1, -1, -1])].map((list) => ({ items: heads, list }))
  const at = (all, x) => { const found = gapAmong(all, { x, y: 10 }); return found && [found.to === own, found.gap, placeAt(found.to.list, found.to === own ? 0 : null, found.gap)] }
  assert.deepEqual([[own], [own, other]].map((all) => at(all, 20)), [null, [false, 0, 0]])
  assert.deepEqual([[own], [own, other]].map((all) => at(all, 420)), [[true, 4, 1], [true, 4, 1]])
})

test('a point is at a line of things also where it is between them', () => {
  const lines = column(3)
  assert.deepEqual([{ x: 50, y: 25 }, { x: 50, y: 70 }, { x: 50, y: 90 }, { x: 140, y: 25 }].map((at) => isAt(lines, at)), [true, true, false, false])
  assert.deepEqual([{ x: 50, y: 10 }, { x: 50, y: 25 }, { x: 50, y: 70 }].map((at) => isAtOthers(lines, at)), [false, true, true])
  assert.equal(isAtOthers([lines[0]], { x: 50, y: 70 }), false)
})

test('a line of a menu is taken by its words, and a card by none of its blocks', () => {
  const [words, icon] = [el('span', ['Bills']), el('svg')]
  const link = el('a', [icon, words])
  const line = el('li', [link])
  const of = (item, dom, ...more) => relation(item, { doms: [dom], parent: { doms: more.length ? more : [link] } })
  assert.deepEqual(of(line, words), { own: true, inner: false, outer: true })
  assert.deepEqual(of(line, link, line), { own: true, inner: false, outer: false })
  assert.deepEqual(of(line, icon), { own: false, inner: false, outer: false })
  // A number at its end is no word.
  const badge = el('b', ['12'])
  link.children.push(Object.assign(badge, { parentElement: link }))
  link.childNodes.push(badge)
  assert.deepEqual([of(line, words).own, of(line, badge).own], [true, false])
  // All that there is of the thing, a thing that is a part of the block, and one that says two things.
  const menu = el('ul', [line])
  assert.deepEqual(relation(line, { doms: [link], parent: { doms: [menu] } }), { own: true, inner: false, outer: false })
  assert.deepEqual(relation(line, { doms: [menu], parent: null }), { own: true, inner: true, outer: false })
  const title = el('h3', ['Basic'])
  const card = el('div', [title, el('p', ['For one car'])])
  assert.equal(of(card, title, card).own, false)
})

test('whoever pulls a line by its icon means the block that the line is called by', () => {
  const [words, icon] = [el('span', ['Bills']), el('svg')]
  const line = el('li', [el('a', [icon, words])])
  const [title, text] = [el('h3', ['Basic']), el('p', ['For one car'])]
  const card = el('div', [title, text])
  const page = el('main', [el('ul', [line]), card])
  const byDom = new Map()
  const read = (dom, parent = null) => {
    const node = { id: dom.localName, doms: [dom], parent }
    byDom.set(dom, node)
    dom.children.forEach((child) => read(child, node))
  }
  read(page)
  assert.deepEqual([[line, words], [card, card]].map(([thing, block]) => blockNaming({ byDom }, thing).doms[0] === block), [true, true])
  // Nothing in it has a name.
  assert.equal(blockNaming({ byDom }, el('li', [el('svg')])), null)
})

test('what is told to the code says which thing it is, and what a person calls it', () => {
  const list = listOf([0, 1], { settings: [{ name: 'width', kind: 'number' }, { name: 'align', kind: 'enum' }] })
  list.things[1] = { name: 'Total {{sum}}', was: "{ key: 'sum' }", props: { align: 'right' }, codes: ['width'] }
  const things = { items: row(2), list, kind: { one: 'Колонка', all: 'Колонки' }, closed: false }
  assert.deepEqual(listEdit(things, 'table', 'move', 1, { to: 0, into: 'nav/2/items' }), { type: 'list', file: 'src/nav.ts', path: 'nav', index: 1, was: "{ key: 'sum' }", act: 'move', to: 0, into: 'nav/2/items', said: 'Total {{sum}}', name: 'Колонка «Total …»', id: 'table' })
  // Other code decides how wide the second one is, and of the first nothing can be told.
  assert.deepEqual([0, 1].map((index) => settingsOf(things, index).map((p) => p.name)), [[], ['align']])
})

test('the next things are those that the page shows', () => {
  const list = listOf([0, 1, 2, 3, 4])
  const shown = { items: column(3), list: { ...list, items: [0, -1, 3] } }
  assert.deepEqual(stepsOf({ ...shown, at: 2, index: 3 }), { across: false, back: 0, on: null })
  assert.deepEqual(stepsOf({ ...shown, items: row(3), at: 0, index: 0 }), { across: true, back: null, on: 3 })
  // One that is not on the page itself goes by the code.
  assert.deepEqual(stepsOf({ ...shown, at: null, index: 1 }), { across: false, back: 0, on: 2 })
})
