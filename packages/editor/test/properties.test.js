import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { PROPERTIES, acting, alignIn, given, laidAgain, letterStep, nearestTo, nextTo, paintNow, spotAt, stepBy, stepFor, stepsOf, stronger, variesNow } = await import('../src/lib/properties.ts')
const { propertyOf } = await import('tasweer/classes')

test('a size of its own is told the closest step, and only when it is close', () => {
  const theme = { any: false, max: true, spacing: { 1: 4, 2: 8, 38: 152, 40: 160 }, maxW: { xs: 320, sm: 384 } }
  const near = (property, util) => nearestTo(property, stepBy(property, util, theme), theme)?.util ?? null
  assert.equal(near('minW', 'min-w-[150px]'), 'min-w-38')
  assert.equal(near('minW', 'min-w-[160px]'), null, 'a step that is only written as a number')
  assert.equal(near('maxW', 'max-w-[300px]'), 'max-w-xs')
  assert.equal(near('maxW', 'max-w-[120px]'), null, 'every step is far from it')
  assert.equal(near('mt', '-mt-[7px]'), '-mt-2')
  assert.equal(near('mt', 'mt-2'), null)
})

test('what is no step is told in the words that it was said in', () => {
  const theme = { any: true, spacing: { 1: 4 }, tracking: {}, leading: { normal: 1.5 }, text: {}, radius: { md: 6 }, weight: {}, shadow: {} }
  const told = Object.entries({
    'z-[5]': '5', 'z-60': '60', '-z-1': '-1', 'opacity-55': '55%', 'opacity-[0.55]': '55%', 'aspect-4/3': '4:3', 'aspect-[4/3]': '4:3', 'border-3': '3', 'border-l-[3px]': '3', 'font-[550]': '550',
    'flex-2': '2', 'flex-[2_2_0%]': '2 2 0%', 'shadow-[0_1px_2px_#000]': 'Своя', 'grid-cols-[200px_1fr]': '200px 1fr', 'grid-cols-[repeat(auto-fit,minmax(200px,1fr))]': 'сколько влезет', 'w-[42%]': '42%', 'rounded-[50%]': '50%', 'w-[30px]': '30',
  })
  assert.deepEqual(told.map(([util]) => [util, stepBy(propertyOf(util), util, theme).name]), told)
  assert.equal(stepBy('z', 'z-60', theme).css, '60')
  assert.deepEqual(['opacity-[42%]', 'opacity-[var(--o)]', 'opacity-[calc(1-var(--o))]'].map((util) => stepBy('opacity', util, theme).name), ['42%', 'var(--o)', 'calc(1-var(--o))'])
  // A size may have the height of its lines with it, and that one is shown in its own field.
  const sizes = { ...theme, text: { sm: 14 } }
  assert.deepEqual(['text-[17px]/[1.4]', 'text-[17px]/6', 'text-sm/[1.4]', 'text-sm/6'].map((util) => { const step = stepBy('fontSize', util, sizes); return [step.util, step.name, step.px] }), [
    ['text-[17px]/[1.4]', '17', 17], ['text-[17px]/6', '17', 17], ['text-sm/[1.4]', '14', 14], ['text-sm/6', '14', 14],
  ])
  assert.equal(stepBy('opacity', 'opacity-55', theme).css, '0.55')
  // A colour of a shadow and a family of letters are something else.
  assert.deepEqual(['shadow-[#50d71e]', 'shadow-black/50', 'font-[Inter]', 'border-[#fff]', 'border-[3px]'].map(propertyOf), [null, null, null, 'borderColor', 'borderWidth'])
})

test('the arrows go through the steps of a height of a line too, and stay with what it is counted in', () => {
  const theme = { any: true, spacing: { 1: 4, 3: 12, 4: 16, 5: 20 }, leading: { tight: 1.25, normal: 1.5, loose: 2 }, tracking: { tight: '-0.025em', normal: '0em', wide: '0.025em' }, text: {}, radius: {}, weight: {} }
  const go = (property, now, shown, way) => nextTo(stepsOf(property, theme), now && letterStep(property, now, theme), shown, way)?.util
  assert.deepEqual([go('leading', '1.5', '', 1), go('leading', '1.5', '', -1), go('leading', '1.3', '', -1), go('leading', null, '150%', 1), go('leading', '2', '', 1)], ['leading-loose', 'leading-tight', 'leading-tight', 'leading-loose', undefined])
  assert.deepEqual([go('leading', '16px', '', 1), go('leading', '18px', '', -1)], ['leading-5', 'leading-4'])
  assert.deepEqual([go('tracking', '0em', '', 1), go('tracking', '0em', '', -1)], ['tracking-wide', 'tracking-tight'])
  // All that is counted in pixels goes on as it did.
  assert.deepEqual([nextTo(stepsOf('pt', theme), null, '13', 1).util, nextTo(stepsOf('pt', theme), stepBy('pt', 'pt-4', theme), '', -1).util], ['pt-4', 'pt-3'])
})

test('a size may be typed as a share of the room, of the window or of the letters', () => {
  const theme = { any: true, spacing: { 1: 4, 4: 16 }, text: { sm: 14 }, radius: { md: 6 }, leading: {}, weight: {} }
  const typed = (property, text) => { const step = stepFor(property, text, theme); return step && [step.util, step.css ?? null] }
  assert.deepEqual([typed('w', '42%'), typed('w', '50%'), typed('minH', '60 vh'), typed('maxW', '70ch'), typed('mt', '10%')], [['w-[42%]', '42%'], ['w-1/2', 'calc(100% * 1/2)'], ['min-h-[60vh]', '60vh'], null, ['mt-[10%]', '10%']])
  assert.deepEqual([typed('radius', '50%'), typed('radius', '5vw'), typed('fontSize', '120%'), typed('w', '4 apples')], [['rounded-[50%]', '50%'], null, null, null])
  assert.equal(stepFor('w', '42%', { ...theme, plain: true }), null, 'an app of Flutter has no such words')
})

test('a size may be typed the way the code says it', () => {
  const theme = { any: true, spacing: { 1: 4, 4: 16 }, text: { sm: 14 }, radius: { md: 6 }, leading: {}, weight: {} }
  const typed = (property, text, its = theme) => stepFor(property, text, its)?.util ?? null
  assert.deepEqual([typed('px', '1rem'), typed('px', '1,25 rem'), typed('px', '1.5rem', { ...theme, rem: 10 }), typed('mx', '-1rem'), typed('fontSize', '0.875rem')], ['px-4', 'px-5', 'px-3.75', '-mx-4', 'text-sm'])
  assert.deepEqual([typed('w', 'auto'), typed('mx', 'Auto'), typed('mx', 'авто'), typed('px', 'auto')], ['w-auto', 'mx-auto', 'mx-auto', null], 'nothing stands inside a block by itself')
  assert.deepEqual([typed('px', 'rem'), typed('px', 'px'), typed('px', ''), typed('px', '2em')], [null, null, null, null])
  assert.deepEqual([typed('fontSize', '0'), typed('fontSize', '-4'), typed('px', '-4')], [null, null, 'px-0'])
})

test('the height of a line is a share of its letters or so many pixels, and so is the room between them', () => {
  const theme = { any: true, spacing: { 5: 20 }, leading: { tight: 1.25 }, tracking: { wide: '0.025em', normal: '0em' } }
  const typed = (property, ...all) => all.map((text) => { const step = letterStep(property, text, theme); return step && [step.util, step.name] })
  assert.deepEqual(typed('leading', '1.45', '145%', '1,25', '26px', '20px', '26', '0', 'normal'), [
    ['leading-[1.45]', '145%'], ['leading-[1.45]', '145%'], ['leading-tight', '125%'], ['leading-[26px]', '26 px'], ['leading-5', '20 px'], ['leading-[26px]', '26 px'], null, null,
  ])
  assert.deepEqual(typed('tracking', '0.02em', '2%', '-0.24px', '2.5%', '0', '1'), [['tracking-[0.02em]', '2%'], ['tracking-[0.02em]', '2%'], ['tracking-[-0.24px]', '-0.24 px'], ['tracking-wide', '2.5%'], ['tracking-normal', '0%'], ['tracking-[1px]', '1 px']])
  // The class is read back as the same.
  for (const [property, util, name, css] of [['leading', 'leading-[1.45]', '145%', '1.45'], ['tracking', 'tracking-[-0.24px]', '-0.24 px', '-0.24px']]) assert.deepEqual([propertyOf(util), stepBy(property, util, theme)], [property, { util, name, css }])
})

test('which part of a picture is seen has names for its ends, and shares for the rest', () => {
  const told = (property, x, y) => {
    const { util, name } = spotAt(property, x, y)
    // Whatever is written is read back as the same place.
    assert.deepEqual([propertyOf(util), stepBy(property, util, {})?.css], [property, `${x}% ${y}%`])
    return [util, name]
  }
  assert.deepEqual(told('fitAt', 50, 100), ['object-bottom', 'Низ'])
  assert.deepEqual(told('fitAt', 100, 0), ['object-right-top', 'Справа сверху'])
  assert.deepEqual(told('fitAt', 50, 21), ['object-[50%_21%]', '21% сверху'])
  assert.deepEqual(told('fitAt', 0, 50), ['object-left', 'Левый край'])
  assert.deepEqual(told('bgAt', 50, 50), ['bg-center', 'Середина'])
  assert.deepEqual(told('bgAt', 12, 80), ['bg-[position:12%_80%]', '12% слева, 80% сверху'])
  assert.equal(stepBy('fitAt', 'object-top-left', {}).name, 'Слева сверху', 'the newer name of a corner')
  for (const [cls, property] of Object.entries({ 'object-cover': 'fit', 'bg-cover': null, 'bg-red-500': 'bg', 'bg-[#fff]': 'bg', 'bg-[url(/a.jpg)]': null })) assert.equal(propertyOf(cls), property, cls)
})

test('a class with the sign wins over all that have none', () => {
  const theme = { screens: { md: 768 } }
  const mb = (classes, width = 1200) => acting(classes, ['m', 'my', 'mb'], width, theme)?.util
  assert.deepEqual([mb('mb-4 !mb-0'), mb('!mb-0 mb-4'), mb('!mb-0 md:mb-4'), mb('!m-0 mb-4'), mb('!m-0 mb-1!')], ['mb-0', 'mb-0', 'mb-0', 'm-0', 'mb-1'])
  assert.deepEqual([mb('!mb-0 md:!mb-4'), mb('!mb-0 md:!mb-4', 400)], ['mb-4', 'mb-0'])
  assert.deepEqual(given('!mb-0 mb-4', ['m', 'mb'], ''), { condition: '', property: 'mb', util: 'mb-0' })
  assert.equal(given('mb-4 mb-2 m-1', ['m', 'mb'], '').util, 'mb-2')
  const changes = { '/mt': 'mt-2', 'md/mt': 'md:mt-4', '/mb': null, '/ml': '!ml-1' }
  assert.deepEqual(stronger(changes, { signLast: false }), { '/mt': '!mt-2', 'md/mt': 'md:!mt-4', '/mb': null, '/ml': '!ml-1' })
  assert.deepEqual(stronger(changes, { signLast: true }), { '/mt': 'mt-2!', 'md/mt': 'md:mt-4!', '/mb': null, '/ml': '!ml-1' })
})

test('a block that was hidden is laid out as it was once it is seen again', () => {
  const edits = [
    { type: 'class', target: 'here', was: 'inline-block md:flex p-4', changes: { '/display': 'hidden', 'md/display': 'md:hidden' } },
    { type: 'class', target: 'there', was: 'p-4', changes: { '/display': 'hidden' } },
    { type: 'rule', id: 'card', had: 'padding: 12px; display: inline-flex', changes: { '/display': { css: { display: 'none' }, util: 'hidden' } } },
    { type: 'rule', id: 'note', had: null, changes: { '/display': { css: { display: 'none' }, util: 'hidden' } } },
  ]
  const row = { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'normal', columnGap: 'normal', rowGap: 'normal', gridTemplateColumns: 'none' }
  const again = (of, condition = '') => laidAgain(edits, of, condition, row)
  assert.deepEqual([again({ target: 'here' }), again({ target: 'here' }, 'md'), again({ target: 'there' }), again({ id: 'card' }), again({ id: 'note' })], ['inline-block', 'flex', null, 'inline-flex', null])
  // The code has it hidden, and the rest of its look tells of a row, of a grid or of neither.
  const plain = { ...row, alignItems: 'normal' }
  assert.deepEqual([row, { ...plain, gridTemplateColumns: '1fr 1fr' }, { ...plain, columnGap: '8px' }, plain, null].map((style) => laidAgain(edits, { id: 'other' }, '', style)), ['flex', 'grid', 'flex', null, null])
})

test('a text that goes from the right to the left begins on the right', () => {
  const both = (align) => ['ltr', 'rtl'].map((direction) => alignIn(align, direction))
  assert.deepEqual(['start', 'end', 'left', 'center'].map(both), [['left', 'right'], ['right', 'left'], ['left', 'left'], ['center', 'center']])
})

test('several blocks are told apart by what the page shows where nobody sets it', () => {
  const theme = { any: true, spacing: { 1: 4 }, tracking: {}, leading: { normal: 1.5 }, text: { base: 16, '2xl': 24 }, radius: { lg: 8 }, weight: { normal: 400, bold: 700 }, shadow: {} }
  const varies = (property, one, other) => variesNow(property, [one, other].map((style) => ({ getPropertyValue: () => '', ...style })), theme)
  assert.deepEqual([varies('color', { color: 'rgb(0, 0, 0)' }, { color: 'rgb(255, 0, 0)' }), varies('color', { color: 'rgb(0, 0, 0)' }, { color: 'rgb(0, 0, 0)' })], [true, false])
  assert.deepEqual([varies('radius', { borderTopLeftRadius: '8px', borderRadius: '8px' }, { borderTopLeftRadius: '0px', borderRadius: '0px' }), varies('weight', { fontWeight: '400' }, { fontWeight: '400' })], [true, false])
  // Both stand on the left, and the height of their lines is the same part of their size.
  assert.equal(varies('align', { textAlign: 'start', direction: 'ltr' }, { textAlign: 'left', direction: 'ltr' }), false)
  assert.equal(varies('align', { textAlign: 'start', direction: 'ltr' }, { textAlign: 'start', direction: 'rtl' }), true)
  assert.equal(varies('leading', { lineHeight: '24px', fontSize: '16px' }, { lineHeight: '36px', fontSize: '24px' }), false)
  assert.equal(varies('leading', { lineHeight: '24px', fontSize: '16px' }, { lineHeight: '24px', fontSize: '24px' }), true)
  assert.equal(variesNow('color', [], theme), false)
})

test('what a thing is painted with is told by a side that has a line, and by a gradient', () => {
  const plain = { borderTopWidth: '0px', borderRightWidth: '0px', borderBottomWidth: '0px', borderLeftWidth: '0px', borderTopColor: 'rgb(1, 1, 1)', borderLeftColor: 'rgb(255, 215, 0)', borderColor: 'rgb(1, 1, 1) rgb(1, 1, 1) rgb(1, 1, 1) rgb(255, 215, 0)', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', backgroundSize: 'auto', backgroundRepeat: 'repeat', backgroundClip: 'border-box' }
  assert.deepEqual([paintNow('borderColor', { ...plain, borderLeftWidth: '3px' }), paintNow('bg', plain)], ['rgb(255, 215, 0)', 'rgba(0, 0, 0, 0)'])
  assert.equal(paintNow('bg', { ...plain, backgroundImage: 'linear-gradient(rgb(1, 1, 1), rgb(2, 2, 2))' }), 'linear-gradient(rgb(1, 1, 1), rgb(2, 2, 2))')
})

test('an app on a phone is offered what it has words for', () => {
  const [site, app] = [false, true].map((native) => ({ native, max: true, spacing: { 1: 4 } }))
  const utils = (property, theme) => stepsOf(property, theme).map(({ util }) => util)
  assert.deepEqual(utils('long', app), ['line-clamp-1', 'line-clamp-2', 'line-clamp-3'])
  assert.ok(['truncate', 'text-balance'].every((util) => utils('long', site).includes(util)))
  assert.deepEqual(['spaceX', 'spaceY', 'gap'].map((property) => [site, app].map((theme) => PROPERTIES[property].isIn?.(theme) ?? true)), [[true, false], [true, false], [true, true]])
})
