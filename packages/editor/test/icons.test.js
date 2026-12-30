import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.window = {}
const { calledIn, faceOf, hasWordsInRow, makersOf, nameIn, rowOf, setOn, settledIn, squareOf, swapsFor, titlesOf, told, usualLook } = await import('../src/lib/icons.ts')

const SET = 'iconsax-react'
const theme = { any: true, pair: true, spacing: { 4: 16, 5: 20, 6: 24 } }
const icon = (id, props = {}, classes = '') => ({ id, tag: 'svg', icon: SET, props, dynamic: [], texts: [], component: null, className: classes ? { target: id, classes } : null })
const modelOf = (...elements) => ({ theme, elements: Object.fromEntries(elements.map((el) => [el.id, el])) })
const change = (target, changes) => ({ type: 'class', target, picked: undefined, changes })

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

/** A page with sets of icons: the first of them know `size`. */
const [PHOSPHOR, TABLER, HEROICONS] = ['@phosphor-icons/react', '@tabler/icons-react', '@heroicons/react/24/outline']
const setOf = (face) => ({ all: [['Wallet']], draw: async (names, look) => names.map(() => face(look)) })
const doc = {
  createElement: () => ({}),
  head: { append: (script) => script.onload() },
  defaultView: {
    getComputedStyle: () => ({ fontSize: '16px' }),
    tasweerIcons: {
      [SET]: setOf(({ size = 24 }) => `<svg width="${size}">`), [TABLER]: setOf(({ size = 24 }) => `<svg width="${size}">`),
      [PHOSPHOR]: setOf(({ size = '1em' }) => `<svg width="${size}">`), [HEROICONS]: setOf(() => '<svg>'),
    },
  },
}
/** A drawing of the page: as wide as its attribute says, or as wide as its place makes it. */
const drawing = (width, seen = width) => ({ ownerDocument: doc, getAttribute: () => width && String(width), getBoundingClientRect: () => ({ width: seen }) })

test('another icon goes to each of the places, and a drawing of the code gives way as a whole', async () => {
  const drawn = { id: 'x', props: {}, dynamic: [], component: null, className: { classes: 'shrink-0' } }
  const model = modelOf(icon('a', { size: 16, variant: 'Linear' }), drawn, { ...drawn, id: 'y', className: { classes: 'md:size-4' } })
  const places = [{ id: 'a', file: 'a.tsx', was: 'Card' }, { way: 'ICONS/card', file: 'b.tsx', was: 'Card' }]
  const choice = { source: SET, name: 'Wallet' }
  assert.deepEqual(await swapsFor(model, { svg: drawing(18), source: SET, places }, choice), [
    { type: 'icon', id: 'a', was: 'Card', name: 'Wallet', source: SET },
    { type: 'icon', file: 'b.tsx', way: 'ICONS/card', was: 'Card', name: 'Wallet', source: SET },
  ])
  const own = async (id, svg = drawing(18)) => (await swapsFor(model, { svg, source: null, places: [{ id, file: 'a.tsx', was: null }] }, choice))[0].props
  assert.deepEqual(await own('x'), { size: 18, variant: 'Linear' })
  assert.deepEqual(await own('y'), { variant: 'Linear' }, 'a size that a class says stays there')
  assert.deepEqual(await own('x', drawing(24, 16)), { variant: 'Linear' }, 'and so does one that the place gives')
})

test('an icon of another set is as large as the old one and is told how to look in the words of its set', async () => {
  const swap = async (source, el, svg = drawing(20)) => {
    const model = modelOf(el, { ...icon('b', { stroke: 1.5, size: 24 }), icon: TABLER }, { ...icon('c', { weight: 'bold' }), icon: PHOSPHOR })
    const [first, ...rest] = await swapsFor(model, { svg, source: 'lucide-react', places: [{ id: 'a', file: 'a.tsx', was: 'Card' }] }, { source, name: 'Wallet' })
    assert.deepEqual(first, { type: 'icon', id: 'a', was: 'Card', name: 'Wallet', source, from: 'lucide-react' })
    return rest
  }
  const prop = (name, value) => ({ type: 'prop', id: 'a', name, value })
  // A size stays where the new set knows it, and is a class where it does not.
  assert.deepEqual(await swap(TABLER, icon('a', { size: 20 })), [prop('stroke', 1.5)])
  assert.deepEqual(await swap(HEROICONS, icon('a', { size: 20 })), [prop('size', null), change('a', { '/size': 'size-5', '/w': null, '/h': null })])
  assert.deepEqual(await swap(HEROICONS, icon('a', {}, 'size-5 text-primary')), [])
  assert.deepEqual(await swap(HEROICONS, icon('a'), drawing(24, 16)), [], 'the place says how large it is')
  // By itself the new one would be of another size.
  assert.deepEqual(await swap(PHOSPHOR, icon('a'), drawing(24)), [prop('size', 24), prop('weight', 'bold')])
  assert.deepEqual(await swap(TABLER, icon('a'), drawing(24)), [prop('stroke', 1.5)])
  // What only the old set knew goes.
  assert.deepEqual(await swap(PHOSPHOR, icon('a', { size: 20, stroke: 2, weight: 'fill' })), [prop('stroke', null)])
  assert.deepEqual(await swap(HEROICONS, { ...icon('a', { weight: 'fill' }, 'size-5'), dynamic: ['size'] }), [prop('size', null), prop('weight', null)])
})

test('settings that the panel shows in another place are not shown twice', () => {
  const el = icon('a', { size: 16, variant: 'Linear', color: 'currentColor' })
  assert.deepEqual(settledIn({ by: 'a', source: SET }, el, true), ['variant', 'size', 'color'])
  assert.deepEqual(settledIn({ by: 'a', source: SET }, { ...el, props: { color: '#f00' } }, true), ['variant', 'size'])
  assert.deepEqual(settledIn({ by: 'a', source: 'lucide-react' }, el, false), [])
  assert.deepEqual(settledIn({ by: 'b', source: SET }, el, true), [])
  assert.deepEqual(settledIn(null, el, true), [])
})

test('a new icon goes by a name like those that the code has', () => {
  const names = ['Home', 'HomeIcon']
  assert.equal(nameIn(modelOf(), SET, names, { source: SET, names: ['BellIcon', 'Bell'] }), 'HomeIcon')
  assert.equal(nameIn(modelOf(), SET, names, { source: SET, names: ['Bell', 'BellIcon'] }), 'Home')
  // One of another set says nothing of this one, and the rest of the page does.
  assert.equal(nameIn(modelOf({ ...icon('a'), tag: 'StarIcon' }), SET, names, { source: 'lucide-react', names: ['Bell'] }), 'HomeIcon')
  assert.equal(nameIn(modelOf(), SET, names, null), 'Home')
  assert.equal(nameIn(modelOf({ ...icon('a'), tag: 'House' }), SET, ['Home', 'House'], { source: SET, names: ['Bell'] }), 'House', 'the one that the code has')
  assert.equal(nameIn(modelOf(), SET, ['HomeIcon'], null), 'HomeIcon')
})

test('icons are called without what the whole set has in common', () => {
  const setOf = (...names) => ({ all: names.map((name) => [name]) })
  assert.equal(calledIn(setOf('ArrowCircleLeft2', 'Bell', 'Home', 'HomeAdd', 'HomeHashtag'), 'ArrowCircleLeft2'), 'Arrow Circle Left 2')
  assert.equal(calledIn(setOf('FaBell', 'FaHeart', 'FaMoneyBill1'), 'FaMoneyBill1'), 'Money Bill 1')
  assert.equal(calledIn(setOf('IconAdjustments', 'IconHeart', 'IconMap2'), 'IconMap2'), 'Map 2')
  assert.equal(calledIn(setOf('BellAlertIcon', 'BellIcon', 'HeartIcon'), 'BellAlertIcon'), 'Bell Alert')
})

test('sets are called by the shortest names that tell them apart', () => {
  const named = (...sources) => [...titlesOf(sources).values()]
  assert.deepEqual(named('lucide-react', '@phosphor-icons/react', '@tabler/icons-react', 'iconsax-react', '@heroicons/react/24/outline'), ['Lucide', 'Phosphor', 'Tabler', 'Iconsax', 'Heroicons'])
  assert.deepEqual(named('@heroicons/react/24/outline', '@heroicons/react/24/solid', 'react-icons/fa6', 'react-icons/md'), ['Heroicons 24 outline', 'Heroicons 24 solid', 'Font Awesome 6', 'Material'])
  // Those that are nothing but files.
  assert.deepEqual(named('@tabler/icons/outline/*.svg', 'lucide-static/icons/*.svg', 'bootstrap-icons/icons/*.svg'), ['Tabler', 'Lucide', 'Bootstrap'])
  assert.deepEqual(named('@tabler/icons/outline/*.svg', '@tabler/icons/filled/*.svg'), ['Tabler outline', 'Tabler filled'])
})

test('an icon has a place before words only where they stand in a row', () => {
  const dom = (display, flexDirection = 'row', textContent = 'Save') => ({ textContent, ownerDocument: { defaultView: { getComputedStyle: () => ({ display, flexDirection }) } } })
  const button = { texts: [], dynamicText: true }
  assert.equal(hasWordsInRow(button, dom('inline-flex')), true)
  assert.equal(hasWordsInRow({ texts: [{ index: 0, value: 'Save' }] }, dom('flex')), true)
  for (const [el, at] of [[button, dom('block')], [button, dom('flex', 'column')], [button, dom('flex', 'row', '')], [{ texts: [] }, dom('flex')], [button, undefined]]) assert.equal(hasWordsInRow(el, at), false)
  // A link that is drawn as a button has the words, and the button around it only its look.
  const link = { id: 'link', props: {}, texts: [{ index: 0, value: 'Save' }] }
  const elements = { link, button: { id: 'button', props: { asChild: true }, texts: [] }, row: { id: 'row', props: {}, texts: [] } }
  const doms = [dom('inline-flex')]
  const nodeOf = (id) => ({ id, doms, children: [{ id: 'link', doms, children: [] }] })
  assert.deepEqual(['link', 'button', 'row', 'gone'].map((id) => rowOf({ elements }, nodeOf(id))), ['link', 'link', null, null])
})

test('иконка, которую собрал сервер, узнаётся по тому, что от неё осталось', () => {
  // A general one draws those of the set, and it stands behind React's own wrappings.
  const link = { tag: 5, type: 'a', return: null }
  const star = { tag: 11, type: { displayName: 'Star', render: { name: 'render' } }, memoizedProps: { size: 16, className: 'mr-2', 'aria-hidden': true }, return: link }
  const general = { tag: 14, type: { type: { render: { name: 'Icon' } } }, memoizedProps: { iconNode: [], strokeWidth: 1.5 }, return: star, _debugInfo: [{ name: 'Promo', props: { title: 'Чай' } }, { time: 5 }, { name: 'Menu', props: { size: 20, onClick() {} } }] }
  const svg = { __reactFiber$1: { tag: 5, type: 'svg', memoizedProps: { width: 24 }, return: general, _debugInfo: [{ name: 'Leaf', props: null }] } }
  assert.deepEqual(makersOf({ elements: {} }, svg), [
    { called: ['Leaf'], look: {} },
    { called: ['Icon'], look: { strokeWidth: 1.5 } },
    { called: ['Menu'], look: { size: 20 } },
    { called: ['Promo'], look: {} },
    { called: ['Star', 'render'], look: { size: 16 } },
  ])
  assert.deepEqual(makersOf({ elements: {} }, { __reactFiber$1: { tag: 5, type: 'svg', return: link } }), [])
  // Svelte has left nothing but the place of the tag, and the rest is in the code.
  const marked = { tag: 0, type: { name: 'CartIcon' }, memoizedProps: { 'data-tsv': 'src/a.svelte:3:1' }, return: link }
  assert.deepEqual(makersOf({ elements: { 'src/a.svelte:3:1': { props: { size: 16, className: 'x', title: 'Cart' } } } }, { __reactFiber$1: { tag: 5, type: 'svg', return: marked } }), [{ called: ['CartIcon'], look: { size: 16 }, id: 'src/a.svelte:3:1' }])
})

test('где страница набора не знает, его рисует сервер, и один раз на все страницы', async (t) => {
  const asked = []
  const server = { 'icon-set': ({ source }) => ({ all: source === SET ? [['Bell'], ['Home', 'HomeIcon']] : null }), 'icon-draw': ({ names, look }) => ({ drawn: names.map((name) => (name === 'None' ? null : `<svg width="${look.size}" class="${name}">`)) }) }
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    const name = String(url).split('/').at(-1)
    asked.push(name)
    return Response.json(server[name](JSON.parse(body)))
  })
  const model = { ...modelOf(icon('a', { size: 18 })), icons: [SET, TABLER], drawsIcons: true }
  const [one, two] = await Promise.all([setOn(model, {}, SET), setOn(model, {}, SET)])
  assert.equal(one, two)
  assert.deepEqual([one.all, one.sized, one.namesOf()], [[['Bell'], ['Home', 'HomeIcon']], true, null])
  assert.equal(await faceOf(model, {}, { source: SET, name: 'Bell' }), '<svg width="18" class="Bell">')
  assert.equal(await setOn(model, {}, TABLER), null, 'этого набора у проекта нет')
  assert.deepEqual(asked, ['icon-set', 'icon-draw', 'icon-draw', 'icon-set'])
})
