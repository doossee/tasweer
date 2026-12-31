import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { describeChange, nearestTo, spotAt, stepBy } = await import('../src/lib/properties.ts')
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
