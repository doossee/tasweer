import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { canDetach, canMark, reachIn, sayReach, sharing, SITEWIDE, wayTo } = await import('../src/lib/twins.ts')

/** Two pages show Money, which shows two cards. A Dialog is all that a Notice and a Question show, and the notice stands on both pages. */
const el = (id, owner, component = null) => [id, { id, owner, component, tag: component ?? 'div' }]
const comp = (key, usages, more) => [key, { key, name: key, file: `src/${key}.tsx`, usages, ...more }]
const model = {
  theme: {},
  elements: Object.fromEntries([
    el('a:1', 'PageA'), el('a:money', 'PageA', 'Money'), el('a:notice', 'PageA', 'Notice'), el('b:money', 'PageB', 'Money'), el('b:notice', 'PageB', 'Notice'), el('b:menu', 'PageB', 'Menu'),
    el('money:1', 'Money'), el('money:card', 'Money', 'Card'), el('money:more', 'Money', 'Card'), el('card:1', 'Card'),
    el('notice:1', 'Notice', 'Dialog'), el('question:1', 'Question', 'Dialog'), el('dialog:1', 'Dialog'), el('menu:card', 'Menu', 'Card'),
  ]),
  components: Object.fromEntries([
    comp('PageA', [], { page: true }), comp('PageB', [], { page: true }), comp('Money', ['a:money', 'b:money']), comp('Menu', ['b:menu']), comp('Card', ['money:card', 'money:more', 'menu:card']),
    comp('Notice', ['a:notice', 'b:notice'], { hands: 'notice:1' }), comp('Question', [], { hands: 'question:1' }), comp('Dialog', ['notice:1', 'question:1']), comp('Styled', ['x', 'y'], { file: 'src/Styled.vue' }),
  ]),
}
/** The innermost of blocks that stand in each other, the outermost first. */
const inside = (...ids) => ids.reduce((parent, id) => ({ id, parent, doms: [] }), null)
const tree = { roots: [], all: [], byId: new Map() }
const way = (ids, key, within) => wayTo(model, tree, inside(...ids), key, within)

test('one place is told apart only where there are others, and where a file can hold a copy', () => {
  assert.deepEqual(['Card', 'Menu', 'PageA', 'Styled', null].map((key) => canDetach(model, key)), [true, false, false, false, false])
  const app = { ...model, platform: 'flutter', components: Object.fromEntries(Object.entries(model.components).map(([key, one]) => [key, { ...one, file: `lib/${key}.dart` }])) }
  assert.deepEqual(['Card', 'Menu', 'Styled'].map((key) => canDetach(app, key)), [true, false, true], 'in an app every widget of the project can have a copy')
  assert.equal(canDetach({ ...model, theme: { mute: true } }, 'Card'), false, 'without Tailwind a copy would go by the same rules')
  assert.deepEqual([['src/a.tsx', 'Form.Item'], ['src/a.tsx', 'div'], ['src/a.vue', 'Select']].map(([file, tag]) => canMark(model, { file, tag })), [true, false, false])
})

test('the way to one place begins at a block that is seen nowhere else', () => {
  assert.deepEqual(way(['b:menu', 'menu:card', 'card:1'], 'Card'), ['menu:card'], 'the menu stands on one page')
  assert.deepEqual(way(['a:money', 'money:1', 'money:card', 'card:1'], 'Card'), ['a:money', 'money:card'], 'the same cards stand on another page')
  assert.deepEqual(way(['a:money', 'money:1', 'money:card', 'card:1'], 'Card', 'Money'), ['money:card'], 'it has been come from the component that holds the cards, and that is the same everywhere')
  assert.deepEqual(way(['a:1', 'a:money', 'money:1'], 'Card'), [], 'no such component is around')
})

test('it is told how many places see what is changed in one', () => {
  assert.deepEqual(['PageA', 'Money', 'Menu', 'Card', null].map((key) => reachIn(model, key)), ['только в этом месте', 'изменится в 2 местах', 'только в этом месте', 'изменится в 5 местах', 'только в этом месте'])
  assert.equal(reachIn(model, 'Card', 3), 'изменится в 3 местах')
  const said = [reachIn(model, 'Menu'), reachIn(model, 'Card'), SITEWIDE]
  assert.deepEqual(said.map((one) => sayReach(one)), ['Изменится только в этом месте', 'Изменится в 5 местах', 'Вид меняется на всём сайте'])
  // Some of the look may come from a rule for all of the site.
  assert.deepEqual(said.map((one) => sayReach(one, 'фон меняется')), ['Изменится только в этом месте, но фон меняется сразу у всех таких частей на сайте', 'Изменится в 5 местах, но фон меняется сразу у всех таких частей на сайте', 'Вид меняется на всём сайте'])
})

test('a component that only hands another one on is on the page as that', () => {
  assert.deepEqual(way(['a:1', 'a:notice', 'dialog:1'], 'Dialog'), ['a:notice', 'notice:1'])
  assert.deepEqual(way(['a:1', 'a:notice', 'dialog:1'], 'Notice'), ['a:notice'])
})

test('a place with a look of its own is none of those that change together', () => {
  const marked = (...ids) => ({ ...model, elements: Object.fromEntries(Object.entries(model.elements).map(([id, one]) => [id, ids.includes(id) ? { ...one, mark: 'own' } : one])) })
  const cards = model.components.Card
  assert.deepEqual(sharing(model, cards), ['money:card', 'money:more', 'menu:card'])
  assert.deepEqual(sharing(marked('money:more'), cards), ['money:card', 'menu:card'])
  assert.deepEqual(sharing(marked(...cards.usages), cards), cards.usages, 'there are no others')
})
