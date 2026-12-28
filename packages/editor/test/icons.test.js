import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.window = {}
const { hasWordsInRow, nameLike, settledIn, spaced, squareOf, swapsFor, told, usualLook } = await import('../src/lib/icons.ts')

const SET = 'iconsax-react'
const theme = { any: true, pair: true, spacing: { 4: 16, 5: 20, 6: 24 } }
const icon = (id, props = {}, classes = '') => ({ id, tag: 'svg', icon: SET, props, dynamic: [], texts: [], className: classes ? { classes } : null })
const modelOf = (...elements) => ({ theme, elements: Object.fromEntries(elements.map((el) => [el.id, el])) })
const change = (target, changes) => ({ type: 'class', target, changes })

test('an icon that is told its size by a setting gets the new one there', () => {
  const model = modelOf(icon('a', { size: 18, color: 'currentColor' }), icon('b', {}, 'size-4'), { ...icon('c', { size: 15 }), icon: undefined })
  assert.deepEqual(told(model, change('a', { '/size': 'size-5' })), [{ type: 'prop', id: 'a', name: 'size', value: 20 }])
  assert.deepEqual(told(model, change('a', { '/size': null, '/w': 'w-6', '/h': 'h-6', '/ml': 'ml-2' })), [{ type: 'prop', id: 'a', name: 'size', value: 24 }, change('a', { '/ml': 'ml-2' })])
  // One that has it in its classes keeps it there, and so do phones that have a size of their own.
  for (const edit of [change('b', { '/size': 'size-5' }), change('a', { 'max-md/size': 'max-md:size-5' }), { type: 'text', id: 'a', index: 0, value: '' }]) assert.deepEqual(told(model, edit), [edit])
  // Only the page knows that a variable of the code is an icon.
  const edit = change('c', { '/size': 'size-5' })
  assert.deepEqual(told(model, edit), [edit])
  assert.deepEqual(told(model, edit, { by: 'c', source: SET }), [{ type: 'prop', id: 'c', name: 'size', value: 20 }])
})

test('a colour in classes works only when the setting lets it through', () => {
  const model = modelOf(icon('a', { color: '#f00' }), icon('b', { color: 'currentColor' }))
  assert.deepEqual(told(model, change('a', { '/color': 'text-primary' })), [{ type: 'prop', id: 'a', name: 'color', value: 'currentColor' }, change('a', { '/color': 'text-primary' })])
  assert.deepEqual(told(model, change('b', { '/color': 'text-primary' })), [change('b', { '/color': 'text-primary' })])
})

test('an icon is as wide as it is high, however its size is written', () => {
  assert.deepEqual(squareOf('size-4 shrink-0', '', 'size-5', true), { '/size': 'size-5', '/w': null, '/h': null })
  assert.deepEqual(squareOf('h-4 w-4', '', 'size-5', true), { '/size': null, '/w': 'w-5', '/h': 'h-5' })
  assert.deepEqual(squareOf('', 'md', 'size-[18px]', false), { 'md/size': null, 'md/w': 'md:w-[18px]', 'md/h': 'md:h-[18px]' })
  assert.deepEqual(squareOf('h-4 w-4', '', null, true), { '/size': null, '/w': null, '/h': null })
})

test('a new icon looks like the others of its set', () => {
  const look = { size: 16, variant: 'Linear' }
  const model = modelOf(icon('a', look), icon('b', { ...look, title: 'x' }), icon('c', { size: 24 }), { ...icon('d', { size: 40 }), icon: 'lucide-react' })
  assert.deepEqual(usualLook(model, SET), look)
  assert.deepEqual(usualLook(model, 'other'), {})
})

test('another icon goes to each of the places, and a drawing of the code gives way as a whole', () => {
  const svg = { getBoundingClientRect: () => ({ width: 18 }) }
  const drawn = { id: 'x', props: {}, className: { classes: 'shrink-0' } }
  const model = modelOf(icon('a', { size: 16, variant: 'Linear' }), drawn, { ...drawn, id: 'y', className: { classes: 'md:size-4' } })
  const places = [{ id: 'a', file: 'a.tsx', was: 'Card' }, { way: 'ICONS/card', file: 'b.tsx', was: 'Card' }]
  const choice = { source: SET, name: 'Wallet' }
  assert.deepEqual(swapsFor(model, { svg, source: SET, places }, choice), [
    { type: 'icon', id: 'a', was: 'Card', name: 'Wallet', source: SET },
    { type: 'icon', file: 'b.tsx', way: 'ICONS/card', was: 'Card', name: 'Wallet', source: SET },
  ])
  assert.equal(swapsFor(model, { svg, source: 'lucide-react', places }, choice, [places[0]])[0].from, 'lucide-react')
  const own = (id) => swapsFor(model, { svg, source: null, places: [{ id, file: 'a.tsx', was: null }] }, choice)[0].props
  assert.deepEqual(own('x'), { size: 18, variant: 'Linear' })
  assert.deepEqual(own('y'), { variant: 'Linear' }, 'a size that a class says stays there')
})

test('settings that the panel shows in another place are not shown twice', () => {
  const el = icon('a', { size: 16, variant: 'Linear', color: 'currentColor' })
  assert.deepEqual(settledIn({ by: 'a', source: SET }, el, true), ['variant', 'size', 'color'])
  assert.deepEqual(settledIn({ by: 'a', source: SET }, { ...el, props: { color: '#f00' } }, true), ['variant', 'size'])
  assert.deepEqual(settledIn({ by: 'a', source: 'lucide-react' }, el, false), [])
  assert.deepEqual(settledIn({ by: 'b', source: SET }, el, true), [])
  assert.deepEqual(settledIn(null, el, true), [])
})

test('names of icons', () => {
  assert.equal(nameLike(['Home', 'HomeIcon'], 'BellIcon'), 'HomeIcon')
  assert.equal(nameLike(['HomeIcon', 'Home'], 'Bell'), 'Home')
  assert.equal(nameLike(['Home'], undefined), 'Home')
  assert.equal(spaced('ArrowCircleLeft2'), 'Arrow Circle Left 2')
})

test('an icon has a place before words only where they stand in a row', () => {
  const dom = (display, flexDirection = 'row', textContent = 'Save') => ({ textContent, ownerDocument: { defaultView: { getComputedStyle: () => ({ display, flexDirection }) } } })
  const button = { texts: [], dynamicText: true }
  assert.equal(hasWordsInRow(button, dom('inline-flex')), true)
  assert.equal(hasWordsInRow({ texts: [{ index: 0, value: 'Save' }] }, dom('flex')), true)
  for (const [el, at] of [[button, dom('block')], [button, dom('flex', 'column')], [button, dom('flex', 'row', '')], [{ texts: [] }, dom('flex')], [button, undefined]]) assert.equal(hasWordsInRow(el, at), false)
})
