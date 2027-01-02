import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changeClasses } from 'tasweer/classes'
import './alias.js'

// The window of the editor: the blocks below have no window of their own.
globalThis.window = { getComputedStyle: (dom) => dom.look }
const { edgesOf, gripsOf, sizeAt, stepAt } = await import('../src/lib/grips.ts')

const spacing = Object.fromEntries([0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96].map((n) => [n, n * 4]))
const old = { any: false, max: true, pair: true, spacing: { ...spacing, px: 1 }, radius: { none: 0, md: 6, lg: 8, xl: 12, full: 9999 }, maxW: { sm: 384, md: 448 }, screens: { sm: 640 } }
const fresh = { ...old, any: true }

test('a hand picks a step of the design system, and any size only with a key', () => {
  const util = (...asked) => stepAt(...asked).util
  assert.equal(util('pt', 17, old), 'pt-4')
  assert.equal(util('pt', 1.2, old), 'pt-0.5')
  assert.equal(util('pt', -9, old), 'pt-0')
  assert.equal(util('gap', 1000, old), 'gap-96')
  assert.equal(util('radius', 7.2, old), 'rounded-lg')
  assert.equal(util('pt', 17, old, true), 'pt-[17px]')
  assert.equal(util('mt', 24, old, true), 'mt-6')
})

test('a size goes on in even rows where the steps of the design system end', () => {
  const util = (...asked) => sizeAt(...asked).util
  assert.equal(util('w', 300, old), 'w-80')
  assert.equal(util('w', 507, old), 'w-[504px]')
  assert.equal(util('w', 507, old, true), 'w-[507px]')
  // Every number is a step in Tailwind 4, and a large size is meant in larger ones.
  assert.equal(util('minH', 117, fresh), 'min-h-29')
  assert.equal(util('w', 507, fresh), 'w-126')
  assert.equal(util('maxW', 430, fresh), 'max-w-md')
})

/** A block with as much of a look as is asked for. `size` says how large it is for the styles that it has. `ids` are those of an empty box that keeps others apart. */
function block(look, size, { left = 100, top = 100, tag = 'div', kids = [], ids } = {}) {
  const ownerDocument = { defaultView: null, documentElement: { clientWidth: 1000, clientHeight: 800 } }
  const style = {}
  const dom = {
    localName: tag, children: kids, childNodes: kids, style, ownerDocument, parentElement: null, tasweer: ids,
    hasChildNodes: () => kids.length > 0,
    hasAttribute: (name) => name === 'data-tasweer-gap' && Boolean(ids),
    getAttribute: () => null,
    setAttribute() {},
    removeAttribute() { for (const name of Object.keys(style)) delete style[name] },
    getBoundingClientRect() {
      const { width, height, x = left, y = top } = size(style)
      return { left: x, top: y, right: x + width, bottom: y + height, width, height }
    },
  }
  const zero = Object.fromEntries(['Top', 'Right', 'Bottom', 'Left'].flatMap((side) => [`padding${side}`, `margin${side}`, `border${side}Width`].map((name) => [name, '0px'])))
  dom.look = new Proxy({}, { get: (_, name) => style[name] ?? look[name] ?? zero[name] ?? { display: 'block', overflow: 'visible', aspectRatio: 'auto', position: 'static', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', borderTopLeftRadius: '0px', boxShadow: 'none', maxWidth: 'none', getPropertyValue: () => '' }[name] ?? '' })
  return dom
}
const pixels = (value) => (value === undefined ? undefined : Number.parseFloat(value))
const subject = (dom, classes, more) => ({ dom, classes, theme: old, width: 1280, shown: 1, can: () => true, ...more })
/** The classes after a grip was pulled so far. */
const pull = (of, key, by, wish = {}) => {
  const grip = gripsOf(of, edgesOf(of)).find((g) => g.key === key)
  return grip && changeClasses(of.classes, grip.take()({ x: 0, y: 0, ...by }, { both: false, all: false, exact: false, ...wish }).changes(of.classes)).split(' ').sort().join(' ')
}

test('a padding is pulled by its side, with a key together with the others', () => {
  const card = subject(block({ paddingTop: '16px', paddingRight: '24px', paddingBottom: '16px', paddingLeft: '24px', backgroundColor: 'rgb(255, 255, 255)' }, () => ({ width: 300, height: 200 })), 'bg-card px-6 py-4')
  assert.equal(pull(card, 'pt', { y: 9 }), 'bg-card pb-4 pt-6 px-6')
  assert.equal(pull(card, 'pl', { x: 8 }, { both: true }), 'bg-card px-8 py-4')
  assert.equal(pull(card, 'pb', { y: -5 }, { all: true }), 'bg-card p-5')
  // From the right side the hand goes into the block to the left.
  assert.equal(pull(card, 'pr', { x: -8 }), 'bg-card pl-6 pr-8 py-4')
})

test('the dots of a button lie over the bars of its padding, and both can be taken', () => {
  const button = subject(block({ paddingRight: '24px', paddingLeft: '24px', backgroundColor: 'rgb(240, 180, 0)', borderTopLeftRadius: '12px' }, () => ({ width: 358, height: 48 })), 'bg-primary px-6 rounded-xl')
  const keys = gripsOf(button, edgesOf(button)).map((grip) => grip.key)
  assert.ok(keys.indexOf('tl') > keys.indexOf('pl') && keys.indexOf('bl') > keys.indexOf('pl'))
})

test('a side that belongs to something in the block has nothing to pull', () => {
  const field = block({ paddingTop: '12px', paddingRight: '16px', paddingBottom: '12px', paddingLeft: '16px', backgroundColor: 'rgb(255, 255, 255)' }, () => ({ width: 300, height: 48 }))
  const keys = (more) => gripsOf(subject(field, 'bg-card', more), edgesOf(subject(field, 'bg-card'))).map((grip) => grip.key).filter((key) => /^p/.test(key)).sort()
  assert.deepEqual([keys(), keys({ taken: ['pl'] })], [['pb', 'pl', 'pr', 'pt'], ['pb', 'pr', 'pt']])
})

test('a side that the code decides is not pulled, by itself or with another', () => {
  const box = block({ paddingTop: '40px', paddingRight: '16px', paddingBottom: '16px', paddingLeft: '16px', backgroundColor: 'rgb(255, 255, 255)' }, () => ({ width: 300, height: 200 }))
  const of = subject(box, 'px-4 pb-4 bg-card', { can: (property) => property !== 'pt' })
  assert.deepEqual(gripsOf(of, edgesOf(of)).map(({ key }) => key).filter((key) => /^p/.test(key)).sort(), ['pb', 'pl', 'pr'])
  // With the key for the side across, or for all of them, the room that the phone keeps for itself stays.
  const pulled = (wish) => pull(of, 'pb', { y: -16 }, wish)
  assert.deepEqual([pulled({}), pulled({ both: true }), pulled({ all: true })], ['bg-card pb-8 px-4', 'bg-card pb-8 px-4', 'bg-card pb-8 px-8'])
})

test('a hand goes by what the app counts its sizes in', () => {
  const steps = Object.fromEntries([0, 8, 12, 16, 20, 24, 32].map((n) => [n, n]))
  const theme = { ...old, any: true, plain: true, spacing: { ...steps, 1: 1 }, radius: steps, maxW: {}, screens: {} }
  // One of the sizes across is two and a half pixels of the page.
  const many = { '--tasweer-unit-w': '2.5', '--tasweer-unit-r': '2' }
  const look = { paddingTop: '8px', paddingRight: '40px', paddingBottom: '8px', paddingLeft: '40px', borderTopLeftRadius: '16px', backgroundColor: 'rgb(255, 255, 255)', getPropertyValue: (name) => many[name] ?? '' }
  const units = { across: 'w', along: 'h', radius: 'r' }
  const card = subject(block(look, () => ({ width: 300, height: 200 })), 'px-16.w py-8 rounded-8.r', { theme, units })
  const nameAt = (key) => gripsOf(card, edgesOf(card)).find((grip) => grip.key === key).name
  assert.deepEqual([nameAt('pl'), nameAt('pt'), nameAt('tl')], ['16', '8', '8'])
  assert.equal(pull(card, 'pl', { x: 10 }), 'pl-20.w pr-16.w py-8 rounded-8.r')
  assert.equal(pull(card, 'pl', { x: 20 }, { both: true, exact: true }), 'px-24.w py-8 rounded-8.r')
  assert.equal(pull(card, 'pt', { y: 4 }), 'pb-8 pt-12 px-16.w rounded-8.r')
  assert.equal(pull(card, 'tl', { x: 8, y: 8 }), 'px-16.w py-8 rounded-12.r')
})

test('a share of the screen is pulled from one share to the next', () => {
  const theme = { ...old, any: true, plain: true, spacing: { 0: 0, 1: 1, 8: 8, 16: 16 }, radius: {}, maxW: {}, screens: {} }
  // One per cent of the screen is four pixels.
  const share = { '--tasweer-unit-vw': '4', '--tasweer-unit-vh': '8' }
  const look = { paddingTop: '16px', paddingRight: '20px', paddingBottom: '16px', paddingLeft: '20px', backgroundColor: 'rgb(255, 255, 255)', getPropertyValue: (name) => share[name] ?? '' }
  const card = subject(block(look, (style) => ({ width: pixels(style.width) ?? 200, height: 160 })), 'w-50.vw px-5.vw py-16', { theme, units: {} })
  const nameAt = (key) => gripsOf(card, edgesOf(card)).find((grip) => grip.key === key).name
  assert.deepEqual([nameAt('edge-r'), nameAt('pl'), nameAt('pt')], ['50%', '5%', '16'])
  assert.equal(pull(card, 'edge-r', { x: 44 }), 'px-5.vw py-16 w-60.vw')
  assert.equal(pull(card, 'edge-r', { x: 44 }, { exact: true }), 'px-5.vw py-16 w-61.vw')
  assert.equal(pull(card, 'pl', { x: 9 }, { both: true }), 'px-8.vw py-16 w-50.vw')
})

test('the side of a block follows the hand, also where the block grows both ways', () => {
  const inside = [block({}, () => ({ width: 0, height: 0 }))]
  const wide = (style) => ({ width: pixels(style.width) ?? 300, height: pixels(style.minHeight) ?? 200 })
  const left = subject(block({}, wide, { kids: inside }), 'mt-4')
  assert.deepEqual(Object.keys(edgesOf(left)).sort(), ['b', 'r'])
  assert.equal(pull(left, 'edge-r', { x: 21 }), 'mt-4 w-80')
  assert.equal(pull(left, 'edge-rb', { x: 21, y: 60 }), 'min-h-64 mt-4 w-80')
  const middle = subject(block({}, (style) => ({ ...wide(style), x: 350 - wide(style).width / 2 }), { kids: inside }), 'mx-auto')
  assert.deepEqual(Object.keys(edgesOf(middle)).sort(), ['b', 'l', 'r'])
  assert.equal(pull(middle, 'edge-l', { x: -42 }), 'mx-auto w-96')
  // Its place decides how wide this one is.
  assert.deepEqual(edgesOf(subject(block({}, () => ({ width: 300, height: 200 })), 'w-full')), {})
})

test('close to its least size a block still follows the hand', () => {
  const button = (most) => subject(block({}, (style) => ({ width: Math.min(most, Math.max(64, pixels(style.width) ?? 66)), height: Math.max(40, pixels(style.height) ?? 48) }), { kids: [] }), '', { can: (property) => property !== 'minH' })
  assert.deepEqual([pull(button(900), 'edge-b', { y: 15 }, { exact: true }), pull(button(900), 'edge-r', { x: 31 }, { exact: true })], ['h-[63px]', 'w-[97px]'])
  // It can hardly go either way.
  assert.deepEqual(edgesOf(button(70)).r, { property: 'w', by: 2.5 })
})

test('a block whose size does not count the room in it follows the hand just as well', () => {
  const look = { boxSizing: 'content-box', paddingLeft: '20px', paddingRight: '20px', borderLeftWidth: '1px', borderRightWidth: '1px', paddingTop: '8px', paddingBottom: '8px' }
  const inside = [block({}, () => ({ width: 0, height: 0 }))]
  const of = subject(block(look, (style) => ({ width: (pixels(style.width) ?? 258) + 42, height: (pixels(style.minHeight) ?? 84) + 16 }), { kids: inside }), '')
  const edges = edgesOf(of)
  assert.deepEqual([edges.r, edges.b], [{ property: 'w', by: 1 }, { property: 'minH', by: 1 }])
  assert.deepEqual([pull(of, 'edge-r', { x: 21 }, { exact: true }), pull(of, 'edge-r', { x: -15 }, { exact: true }), pull(of, 'edge-b', { y: 12 })], ['w-[279px]', 'w-[243px]', 'min-h-24'])
  assert.deepEqual(gripsOf(of, edges).filter(({ key }) => key === 'edge-r' || key === 'edge-rb').map(({ name }) => name), ['258', '258 × 84'])
})

test('an icon stays as high as it is wide', () => {
  const icon = (classes, theme = old) => subject(block({ width: '16px', height: '16px' }, (style) => ({ width: pixels(style.width) ?? 16, height: pixels(style.height) ?? 16 }), { tag: 'svg' }), classes, { theme })
  assert.equal(pull(icon(''), 'edge-r', { x: 8 }), 'size-6')
  assert.equal(pull(icon('size-4'), 'edge-b', { y: 4 }), 'size-5')
  assert.equal(pull(icon('h-4 w-4'), 'edge-r', { x: 8 }), 'h-6 w-6')
  assert.equal(pull(icon('', { ...old, pair: false }), 'edge-r', { x: 8 }), 'h-6 w-6')
})

test('a picture that is given only its height gets its width from that', () => {
  const photo = subject(block({}, (style) => ({ width: (pixels(style.height) ?? 160) * 0.75, height: pixels(style.height) ?? 160 }), { tag: 'img' }), 'h-40 w-auto')
  assert.equal(pull(photo, 'edge-r', { x: 24 }), 'h-48 w-auto')
})

test('where only the gaps of each way can be told, the hand pulls the one of its way', () => {
  const kids = [100, 160].map((left) => block({}, () => ({ width: 50, height: 40 }), { left }))
  const row = (...known) => subject(block({ display: 'flex', columnGap: '10px', rowGap: '4px' }, () => ({ width: 300, height: 40 }), { kids }), 'flex', { can: (property) => known.includes(property) })
  assert.equal(pull(row('gapX', 'gapY'), 'gapX0', { x: 6 }), 'flex gap-x-4')
  assert.equal(pull(row('gap'), 'gapX0', { x: 6 }), 'flex gap-4')
  assert.equal(pull(row('w'), 'gapX0', { x: 6 }), undefined)
})

/** A row of an app: numbers are the empty boxes in it, with the names that they have in the code, and all else are blocks of twenty. A box may be tried on in another size before the app has made room for it. */
function rowOf(way, things, look = {}) {
  let at = 100
  const kids = things.map((thing, i) => {
    const [size, ids] = typeof thing === 'number' ? [thing, [`box${i}`]] : Array.isArray(thing) ? thing : [20]
    const from = at
    at += size
    const side = way === 'x' ? 'width' : 'height'
    return block({}, (style) => ({ width: 200, height: 40, [side]: pixels(style[side]) ?? size }), { ids, ...(way === 'x' ? { left: from } : { top: from }) })
  })
  return block({ display: 'flex', flexDirection: way === 'x' ? 'row' : 'column', ...look }, () => ({ width: 400, height: 400 }), { kids })
}
const app = { any: true, plain: true, spacing: { 0: 0, 1: 1, 4: 4, 8: 8, 'Gaps.md': 12, 16: 16, 24: 24 }, radius: {}, maxW: {}, screens: {} }

test('a block of an app gets no lower than what is in it, and as low as that by steps', () => {
  /** The app tells how high the block is in all, whatever is tried on below that. */
  const high = (kids, look) => subject(block({ display: 'flex', flexDirection: 'column', ...look }, (style) => ({ width: 200, height: Math.max(200, pixels(style.minHeight) ?? 200) }), { kids }), 'min-h-200', { theme: app })
  const words = () => block({}, () => ({ width: 100, height: 40 }))
  const gap = block({}, () => ({ width: 200, height: 12 }), { ids: ['gap'] })
  const spaced = { rowGap: '12px', paddingTop: '8px', paddingBottom: '8px' }
  for (const of of [high([words(), words()], spaced), high([words(), gap, words()], spaced)]) {
    assert.deepEqual([pull(of, 'edge-b', { y: -30 }), pull(of, 'edge-b', { y: -91 }), pull(of, 'edge-b', { y: -92 })], ['min-h-170', 'min-h-109', ''])
  }
  // What stands side by side is as high as the highest of them.
  assert.deepEqual([pull(high([words(), words()], { flexDirection: 'row' }), 'edge-b', { y: -159 }), pull(high([words(), words()], { flexDirection: 'row' }), 'edge-b', { y: -160 })], ['min-h-41', ''])
})
const gapsOf = (of) => gripsOf(of, {}).filter(({ kind }) => kind === 'gap')

test('empty boxes of an app that are all alike are the gap of their row', () => {
  const row = subject(rowOf('y', ['a', 16, 'b', 16, 'c'], { rowGap: '16px' }), 'gap-16', { theme: app })
  assert.deepEqual(gapsOf(row).map(({ key, name, area, kin }) => [key, name, area.top, area.bottom, kin.length]), [['gapY0', '16', 120, 136, 2], ['gapY1', '16', 156, 172, 2]])
  assert.equal(pull(row, 'gapY1', { y: 7 }), 'gap-24')
  assert.deepEqual(gapsOf(row)[0].take()({ x: 0, y: 7 }, {}).look, { rowGap: '24px', columnGap: '24px' })
  const pulled = rowOf('y', ['a', 16, 'b', 16, 'c'], { rowGap: '24px', getPropertyValue: (name) => (name === '--tasweer-row-gap' ? '16px' : '') })
  assert.equal(gapsOf(subject(pulled, 'gap-16', { theme: app })).length, 2, 'its blocks have not moved yet')
})

test('one of several gaps of an app is pulled by itself', () => {
  const row = subject(rowOf('y', ['a', 8, 'b', 16, 'c', 'd', 24, 'e']), 'flex-col gap-[8,16,0,24]', { theme: app })
  assert.deepEqual(gapsOf(row).map(({ key, name, area, kin }) => [key, name, area.top, area.bottom, kin]), [['gapY0', '8', 120, 128, ['gapY0']], ['gapY1', '16', 148, 164, ['gapY1']], ['gapY3', '24', 204, 228, ['gapY3']]])
  assert.equal(pull(row, 'gapY0', { y: 5 }), 'flex-col gap-[Gaps.md,16,0,24]')
  assert.equal(pull(row, 'gapY1', { y: -9 }), 'flex-col gap-[8,8,0,24]')
  assert.equal(pull(row, 'gapY3', { y: 7 }, { exact: true }), 'flex-col gap-[8,16,0,31]')
  assert.equal(pull(subject(rowOf('x', ['a', 8, 'b', 16, 'c']), 'gap-[8,16]', { theme: app }), 'gapX1', { x: -8 }), 'gap-8', 'all alike again')
})

test('the gap in the hand stays there while the app has not made room for it yet, and its copies go with it', () => {
  const row = subject(rowOf('y', ['a', 8, 'b', 16, 'c']), 'gap-[8,16]', { theme: app })
  const [first] = gapsOf(row)
  const { look } = first.take()({ x: 0, y: 17 }, {})
  const [box] = first.within(row.dom)
  assert.deepEqual([look, box === row.dom.children[1]], [{ height: '24px' }, true])
  Object.assign(box.style, look)
  assert.deepEqual(gapsOf(row).map(({ key, name }) => [key, name]), [['gapY0', '24'], ['gapY1', '16']])
  assert.equal(first.within(rowOf('y', ['a', 8, 'b', 16, 'c']))[0].tasweer[0], 'box1')
  assert.deepEqual(first.within(rowOf('y', ['a'])), [])
})

test('a list that shows fewer blocks than its code has knows its gaps by their names', () => {
  // The code has three gaps, and the middle one belongs to a block that is not there now.
  const shown = (boxes) => gapsOf(subject(rowOf('y', ['a', [8, ['one']], 'b', [24, ['three', 'inner']], 'c']), 'gap-[8,16,24]', { theme: app, boxes }))
  const said = (boxes) => shown(boxes).map((grip) => grip.take()({ x: 0, y: -5 }, {}).changes('gap-[8,16,24]')['/gap'])
  assert.deepEqual(said(['one', 'two', 'three']), ['gap-[4,16,24]', 'gap-[8,16,16]'])
  assert.deepEqual(said([null, 'two', 'three']), ['gap-[8,16,16]'], 'one that has no box of its own in the code')
  assert.deepEqual([said(['one', 'one', 'three']), said()], [['gap-[8,16,16]'], []], 'nobody knows which of them it is')
})
