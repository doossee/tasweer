import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { acting, alignIn, describeChange, given, goOn, isTyped, laidAgain, letterStep, nearestTo, nextTo, paintNow, sharesOf, shownNow, spotAt, stepBy, stepFor, stepsOf, stepsWith, stronger, themeFor, toCome, variesNow } = await import('../src/lib/properties.ts')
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

test('where a block of an app stands, and what is in it, has nine names, and shares for the rest', () => {
  const told = (property, x, y) => {
    const { util, name } = spotAt(property, x, y)
    assert.deepEqual([propertyOf(util), sharesOf(stepBy(property, util, {}).css)], [property, [x, y]])
    return [util, name]
  }
  assert.deepEqual(told('innerAt', 50, 50), ['place-center', 'Середина'])
  assert.deepEqual(told('innerAt', 100, 100), ['place-right-bottom', 'Справа снизу'])
  assert.deepEqual(told('selfAt', 0, 50), ['stand-left', 'Левый край'])
  // In Flutter a place may be anywhere between them, and beyond the edge too.
  assert.deepEqual(told('selfAt', 20, 30), ['stand-[20%_30%]', '20% слева, 30% сверху'])
  assert.deepEqual(told('innerAt', -10, 50)[0], 'place-[-10%_50%]')
  assert.deepEqual([sharesOf('auto'), sharesOf('')], [null, null])
  // A site says that in other words, and has classes of its own that begin like these.
  assert.equal(propertyOf('place-self-center') === 'selfAt' || propertyOf('place-items-center') === 'innerAt', false)
})

test('an edit is told in small letters, and a name of the code the way it is written there', () => {
  const told = (key, util) => describeChange(key, util, {})
  assert.deepEqual([told('/bg', 'bg-primary/50'), told('/bg', 'bg-[#FF5500]'), told('/color', 'text-Colors.red'), told('/bg', null)], ['Фон: главный 50%', 'Фон: #ff5500', 'Цвет: красный', 'Фон: убрано'])
  assert.deepEqual([told('/bg', 'bg-lib__constants.kSaleColor'), told('/color', 'text-AppColors.deepSea/50')], ['Фон: kSaleColor', 'Цвет: deepSea 50%'])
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

/** What an app has for its sizes: some have a name, and all others are numbers. */
const app = { any: true, plain: true, spacing: { 1: 1, 0: 0, 4: 4, 8: 8, 'Gaps.md': 12, 16: 16, 24: 24 } }
test('each gap of a row in an app may have a size of its own', () => {
  const said = (typed, theme = app, property = 'gap') => stepFor(property, typed, theme)?.util ?? null
  assert.deepEqual(['8, 16, 8', '8 16 8', '8,16,8', '8px 16px, 8 пикс', '8; 16; 8'].map((typed) => said(typed)), Array(5).fill('gap-[8,16,8]'))
  assert.deepEqual(['12, 13', 'gaps.md 0', '8, 8', '8,', '8,16'].map((typed) => said(typed)), ['gap-[Gaps.md,13]', 'gap-[Gaps.md,0]', 'gap-8', 'gap-8', 'gap-[8,16]'])
  assert.deepEqual([said('8,5'), said('8.5, 16'), said('8, много')], ['gap-8.5', 'gap-[8.5,16]', null], 'a comma with one digit behind it is a part of a number')
  const loose = { ...app, spacing: { ...app.spacing, 'lib__ui__constants.kGap': 20 } }
  assert.deepEqual([said('kGap', loose), said('8, kgap', loose)], ['gap-lib__ui__constants.kGap', 'gap-[8,lib__ui__constants.kGap]'], 'a name of the code is a size too')
  assert.deepEqual([said('8, 16', app, 'pl'), said('8, 16', { ...app, plain: false })], [null, null], 'nothing else has several')

  const step = stepBy('gap', 'gap-[8,Gaps.md,0]', app)
  assert.deepEqual([step.name, step.px, step.css, step.each.map(({ px }) => px)], ['8, 12, 0', undefined, undefined, [8, 12, 0]])
  assert.equal(stepBy('gap', 'gap-[8,8]', app).util, 'gap-8')
  assert.equal(stepsWith(stepsOf('gap', app), step)[0], step, 'what is chosen now is in the list')
  assert.equal(nearestTo('gap', step, app), null)
  assert.equal(describeChange('/gap', 'gap-[8,Gaps.md,0]', app), 'Промежуток: 8, 12, 0')
  const tall = themeFor(app, 'gap', 'gap-[8.h,16.h]', { units: { along: 'h' }, classes: 'flex flex-col' })
  assert.deepEqual([stepBy('gap', 'gap-[8.h,16.h]', tall).name, said('8, 24', tall)], ['8, 16', 'gap-[8.h,24.h]'], 'a new size is counted in the same way')
  const mixed = stepBy('gap', 'gap-[8,16.h,24.r]', tall)
  assert.deepEqual([stepFor('gap', '8, 4, 24', tall, mixed).util, stepFor('gap', '8, 4', tall, mixed).util], ['gap-[8,4.h,24.r]', 'gap-[8.h,4.h]'], 'and what is said as it was stays what it is')
})

test('how high the lines of an app are and how far its letters stand apart is typed the way a design tells it', () => {
  const lettered = { ...app, leading: { 1: 1, 1.2: 1.2, 1.5: 1.5 }, tracking: { '[0px]': '0px', '[0.5px]': '0.5px' } }
  const said = (property, typed, letters) => stepFor(property, typed, lettered, null, letters)?.util ?? null
  // A share, per cent or pixels: a bare number is what it can only mean.
  assert.deepEqual(['150%', '1,5', '150', '24', '24 px', '120%'].map((typed) => said('leading', typed, 16)), ['leading-1.5', 'leading-1.5', 'leading-1.5', 'leading-1.5', 'leading-1.5', 'leading-1.2'])
  assert.deepEqual([said('leading', '22', 16), said('leading', '64', 57), said('leading', '90%', 57)], ['leading-1.375', 'leading-1.123', 'leading-0.9'])
  assert.deepEqual([said('leading', '22'), said('leading', '22 px'), said('leading', '0', 16), said('leading', 'много', 16)], [null, null, null, null], 'pixels say nothing where nobody knows how large the letters are')
  assert.deepEqual(['0.5', '-2%', '0,32px', '0'].map((typed) => said('tracking', typed, 16)), ['tracking-[0.5px]', 'tracking-[-0.32px]', 'tracking-[0.32px]', 'tracking-[0px]'])
  assert.equal(said('tracking', '-2%'), null)
  assert.deepEqual(['leading-1.375', 'leading-1.5'].map((util) => stepBy('leading', util, lettered).name), ['137.5%', '150%'])
  const off = stepBy('tracking', 'tracking-[0.4px]', lettered)
  assert.deepEqual([off.name, off.css, stepsWith(stepsOf('tracking', lettered), off).map(({ name }) => name).join()], ['0.4px', '0.4px', '0px,0.4px,0.5px'])
  assert.equal(nearestTo('tracking', off, lettered), null, 'no design system of an app has steps for it')
  // What the page has while the code says nothing. It tells the height in pixels.
  const style = { fontSize: '20px', lineHeight: '25.4px', letterSpacing: 'normal' }
  assert.deepEqual([shownNow('leading', style, lettered), shownNow('tracking', style, lettered), shownNow('leading', { ...style, lineHeight: 'normal' }, lettered)], ['127%', '0px', 'Обычная'])
  const site = { ...lettered, plain: false }
  assert.deepEqual([isTyped('leading', lettered), isTyped('leading', site), isTyped('fontSize', site), isTyped('italic', lettered)], [true, false, true, false])
  assert.equal(shownNow('tracking', style, site), '')
})

test('what was chosen last is waited for, while the code comes past what was chosen before', () => {
  const said = (util) => util && stepBy('gap', util, app)
  const left = (chosen, now) => toCome(chosen.map(said), said(now)).map((step) => step?.util ?? null)
  assert.deepEqual([left(['gap-8', 'gap-4'], 'gap-8'), left(['gap-8', 'gap-4'], 'gap-4'), left(['gap-4'], 'gap-24')], [['gap-4'], [], []])
  assert.deepEqual(left(['gap-8', 'gap-4', 'gap-8'], 'gap-8'), ['gap-4', 'gap-8'], 'there and back again: the first of them is not the last yet')
  assert.deepEqual([left(['gap-8', null], 'gap-8'), left(['gap-8', null], null)], [[null], []], 'nothing is a choice too')
  assert.deepEqual(left(['gap-[12px]', 'gap-4'], 'gap-Gaps.md'), ['gap-4'], 'the code has its own word for a size')
})

test('sizes go on one by one, and several of them all at once', () => {
  const go = (util, by) => goOn(stepBy('gap', util, app), (one) => nextTo(stepsOf('gap', app), one, '8', by))?.util
  assert.deepEqual([go('gap-8', 1), go('gap-8', -1), go('', 1), go('gap-24', 1)], ['gap-Gaps.md', 'gap-4', 'gap-Gaps.md', undefined])
  assert.deepEqual([go('gap-8', 2), go('gap-8', 9), go('gap-16', -2), go('gap-13', -1), go('', 0)], ['gap-16', 'gap-24', 'gap-8', 'gap-Gaps.md', 'gap-8'], 'and several at once, when the hand pulls')
  assert.deepEqual([go('gap-[8,16]', 1), go('gap-[16,24]', 1)], ['gap-[Gaps.md,24]', 'gap-24'], 'the largest waits for the others')
  assert.deepEqual([go('gap-[1,8,0]', -1), go('gap-[1,0]', -1)], ['gap-[1,4,0]', 'gap-[1,0]'], 'none comes to nothing, and nothing stays that')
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
