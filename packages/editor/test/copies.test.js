import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { copyAround, isKept, likeOthers, missedBy, ownOf, saidIn } = await import('../src/lib/copies.ts')
const { quickOwn, slotOf } = await import('../src/lib/kinds.ts')
const { comesFrom } = await import('../src/lib/tree.ts')

const spacing = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24 }
const theme = { on: true, spacing, colors: { ink: '#111', faint: '#999' }, radius: { md: 6 }, text: { sm: 14 }, weight: {}, tracking: {}, leading: {}, font: {}, shadow: {}, screens: { md: 768 } }
const WIDE = 1280
const [ROW, BOX] = ['ui/row.tsx#Row', 'ui/box.tsx#Box']

/** An element of the page with its classes, and all that it has come from, the farthest first: ids, or nothing for a thing of a library. */
function made(classes, ...ids) {
  const fiber = ids.reduce((outer, id, i) => ({ tag: i < ids.length - 1 ? 0 : 5, memoizedProps: id && { 'data-tsv': id }, return: outer }), null)
  const list = classes.split(' ')
  return { __reactFiber$a: fiber, getAttribute: () => classes, classList: Object.assign(list, { contains: (name) => list.includes(name) }), closest: () => null, ownerDocument: { defaultView: { innerWidth: WIDE } } }
}

test('a class of a copy is its own look as far as the element wears it', () => {
  const own = (classes, there, width = WIDE) => saidIn(classes, there, width, theme)
  assert.deepEqual(own('gap-3 px-3 text-ink', 'flex items-center gap-3 px-3 text-ink'), { gap: ['/gap'], pl: ['/px'], pr: ['/px'], color: ['/color'] })
  // The component drops it, or gives it to another element.
  assert.deepEqual(own('px-3 text-ink', 'flex text-ink'), { color: ['/color'] })
  // Both are there: which of them wins is not known, unless one of them says that it does.
  assert.deepEqual([own('px-3', 'px-3 px-5'), own('!px-3', '!px-3 px-5'), own('px-3', 'px-3 !px-5')], [{}, { pl: ['/px'], pr: ['/px'] }, {}])
  // A side by itself wins over the room as a whole.
  assert.deepEqual([own('px-3', 'p-2 px-3'), own('p-3', 'p-3 pl-5')], [{ pl: ['/px'], pr: ['/px'] }, { pt: ['/p'], pr: ['/p'], pb: ['/p'] }])
  // Only what this screen has, and nothing that is for the mouse.
  assert.deepEqual([own('md:px-3 hover:text-ink', 'px-2 md:px-3 hover:text-ink'), own('md:px-3', 'px-2 md:px-3', 390)], [{ pl: ['md/px'], pr: ['md/px'] }, {}])
  assert.deepEqual(own('special', 'special'), {})
})

test('of what is changed in a component a copy does not show what it says itself', () => {
  const missed = (own, was, changes) => missedBy(own, was, changes, WIDE, theme)
  const px = { pl: ['/px'], pr: ['/px'] }
  assert.deepEqual([missed(px, 'px-2', { '/px': 'px-4' }), missed(px, 'text-faint', { '/color': 'text-ink' }), missed({ ...px, color: ['/color'] }, 'text-faint', { '/color': 'text-ink' })], [['pl', 'pr'], [], ['color']])
  // To change the top alone the others are written anew, and stay what they were.
  assert.deepEqual(missed(px, 'p-2', { '/p': null, '/px': 'px-2', '/pt': 'pt-4', '/pb': 'pb-2' }), [])
  assert.deepEqual([missed({ gap: ['/gap'] }, 'gap-x-2', { '/gapX': 'gap-x-4' }), missed({ gapX: ['/gapX'] }, 'gap-2', { '/gap': 'gap-4' }), missed({ gapY: ['/gapY'] }, 'gap-x-2', { '/gapX': 'gap-x-4' })], [['gap'], ['gapX'], []])
  assert.deepEqual(missed({ color: ['/color'] }, 'text-faint', { 'hover/color': 'hover:text-ink' }), [], 'nobody sees that now')
  assert.deepEqual(['px', 'pl', 'p', 'pt', 'gap'].map((property) => isKept(px, property)), [true, true, false, false, false])
  assert.deepEqual([isKept({ gap: ['/gap'] }, 'gapX'), isKept({ gapX: [], gapY: [] }, 'gap'), isKept(undefined, 'gap'), isKept({ radius: ['radius'] }, 'radius')], [true, true, false, true])
})

const element = (id, given) => ({ id, tag: 'div', owner: null, component: null, props: {}, dynamic: [], className: null, hasClassName: false, ...given })
const asked = (target, classes) => ({ target, classes, parts: [classes, [null]] })
const elements = Object.fromEntries([
  element('root', { owner: ROW, className: asked('root', 'flex px-2 text-faint'), hasClassName: true }),
  element('inner', { owner: ROW, className: { target: 'inner', classes: 'px-3' }, hasClassName: true }),
  element('own', { component: ROW, className: { target: 'own', classes: 'px-3', parts: ['px-3', ['text-ink', '']] } }),
  element('plain', { component: ROW }),
  element('box', { component: BOX, className: { target: 'box', classes: 'px-3' } }),
  element('nested', { component: ROW, owner: ROW }),
].map((one) => [one.id, one]))
const model = { platform: 'web', theme, elements, components: { [ROW]: { key: ROW, kind: 'system', takesClass: true }, [BOX]: { key: BOX, kind: 'system', takesClass: false } } }

test('the copy that something stands in is known by the way to it', () => {
  const dom = made('', 'page', null, 'own', null, 'root')
  assert.deepEqual([...comesFrom(dom)], ['root', 'own', 'page'])
  const around = (id, one) => copyAround(model, elements[id], one)?.id ?? null
  assert.deepEqual([around('root', dom), around('root', made('', 'page', 'root')), around('box', dom), around('root', undefined)], ['own', null, null, null])
  // A component in itself: the copy that is meant is the one around, and not this one.
  assert.equal(around('nested', made('', 'plain', 'nested')), 'plain')
  // What has worked on the server has left its name only.
  const kept = made('', 'page', 'root')
  kept.__reactFiber$a._debugInfo = [{ name: 'Row', props: { 'data-tsv': 'own' } }]
  assert.equal(around('root', kept), 'own')
})

test('what a copy says itself is known for the element that takes its classes', () => {
  const own = (id, one) => ownOf(model, elements[id], one)
  const worn = made('flex px-3 text-ink', 'own', 'root')
  assert.deepEqual(own('root', worn), { pl: ['/px'], pr: ['/px'], color: ['/color'] })
  // Another state of the copy has less of its own.
  assert.deepEqual(own('root', made('flex px-3 text-faint', 'own', 'root')), { pl: ['/px'], pr: ['/px'] })
  assert.deepEqual([own('root', made('flex px-2 text-faint', 'plain', 'root')), own('inner', made('px-3', 'own', 'root', 'inner')), own('root', undefined)], [{}, {}, {}])
  assert.deepEqual([slotOf(model, elements.root, worn).own, slotOf(model, elements.inner, made('px-3', 'own', 'inner')).own], [own('root', worn), undefined])
  // A sample is made of the component alone.
  assert.deepEqual(own('root', { ...worn, closest: () => ({}) }), {})
})

test('a copy looks like the others again without what it says itself', () => {
  const worn = made('flex px-3 text-ink', 'own', 'root')
  const own = ownOf(model, elements.root, worn)
  const edits = (properties) => likeOthers(model, elements.own, own, properties, worn)
  assert.deepEqual(edits(['pl', 'pr']), [{ type: 'class', target: 'own', picked: [0], changes: { '/px': null } }])
  assert.deepEqual(edits(Object.keys(own))[0].changes, { '/px': null, '/color': null })
  const app = likeOthers({ platform: 'flutter' }, elements.own, { radius: ['radius'], bg: ['tone', 'radius'] }, ['radius', 'bg'], undefined)
  assert.deepEqual(app, [{ type: 'prop', id: 'own', name: 'radius', value: null }, { type: 'prop', id: 'own', name: 'tone', value: null }])
})

test('the bar at a copy has what the copy says itself, and no more than fits', () => {
  const few = (classes, width = WIDE) => quickOwn(classes, width, theme)
  assert.deepEqual([few('mt-2 w-full'), few('gap-3 px-3 text-ink'), few('rounded-md')], [[], ['gap', 'color', 'px'], ['radius']])
  assert.deepEqual(few('p-2 rounded-md text-sm text-ink gap-1 opacity-50'), ['fontSize', 'gap', 'color', 'p'])
  assert.deepEqual([few('md:p-2'), few('md:p-2', 390)], [['p'], []])
})
