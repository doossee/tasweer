import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { acting, describeChange, given, goOn, nearestTo, spotAt, stepBy, stepFor, stepsOf, stepsWith, stronger, themeFor, toCome, isTyped, shownNow } = await import('../src/lib/properties.ts')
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
  const steps = stepsOf('gap', app)
  const up = (from) => steps.find(({ px }) => px > from)
  const down = (from) => steps.findLast(({ px }) => px < from)
  const go = (util, way) => goOn(stepBy('gap', util, app), 8, way)?.util
  assert.deepEqual([go('gap-8', up), go('gap-8', down), go('', up), go('gap-24', up)], ['gap-Gaps.md', 'gap-4', 'gap-Gaps.md', undefined])
  assert.deepEqual([go('gap-[8,16]', up), go('gap-[16,24]', up)], ['gap-[Gaps.md,24]', 'gap-24'], 'the largest waits for the others')
  assert.deepEqual([go('gap-[1,8,0]', down), go('gap-[1,0]', down)], ['gap-[1,4,0]', 'gap-[1,0]'], 'none comes to nothing, and nothing stays that')
})
