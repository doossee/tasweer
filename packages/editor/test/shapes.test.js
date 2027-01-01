import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.document = { createElement: () => ({ getContext: () => null }) }
const { editsOn, numbersOf, ownAmong, roundOf, shapeOf, shapesOn, spotsOf, usualOf } = await import('../src/lib/shapes.ts')
const { linesOf } = await import('../src/lib/words.ts')
const { shapesAmong, shapeWords } = await import('../src/lib/names.ts')
const { stepsOf } = await import('../src/lib/properties.ts')

const FILE = 'lib/theme.dart'
const at = (...ways) => ways.map((way) => ({ file: FILE, way: way.split('.') }))
const value = (classes, ways, more) => ({ classes, can: ['radius'], busy: [], at: at(...[ways].flat()), ...more })
/** One that the code says nothing of. */
const made = (usual, ways) => value('', ways, { isMade: true, usual })
const shape = (name, values, tags) => ({ name, values, ...(tags ? { tags } : { isConst: true }) })
const modelOf = (blocks) => ({ elements: Object.fromEntries(Object.entries(blocks).map(([id, [tag, classes, busy = []]]) => [id, { tag, ...(classes !== undefined && { className: { classes, busy } }) }])) })
const theme = { any: true, plain: true, radius: { 0: 0, 8: 8, 'AppRadius.card': 16, 20: 20 }, units: {} }

/** Where a change goes to, and whether only this theme gets it. */
const ways = (one, id) => {
  const { spots, isAlone } = spotsOf(one, id)
  return [...spots.map(({ way }) => way.join('.')), ...(isAlone ? ['alone'] : [])]
}

test('corners that are the same in both themes stay the same', () => {
  const both = shape('cardTheme', { light: value('rounded-16', 'light.card'), dark: value('rounded-16', 'dark.card') }, ['Card'])
  assert.deepEqual(ways(both, 'light'), ['light.card', 'dark.card'])
  assert.deepEqual(ways(both, 'dark'), ['dark.card', 'light.card'])
  // Two that Flutter makes, and one of each kind: a person sees the same.
  assert.deepEqual(ways(shape('cardTheme', { light: made('12', 'light.card'), dark: made('12', 'dark.card') }, ['Card']), 'light'), ['light.card', 'dark.card'])
  assert.deepEqual(ways(shape('cardTheme', { light: value('rounded-12', 'light.card'), dark: made('12', 'dark.card') }, ['Card']), 'light'), ['light.card', 'dark.card'])
  // One place for both is one change.
  assert.deepEqual(ways(shape('cardTheme', { light: value('rounded-16', 'AppRadius.card'), dark: value('rounded-16', 'AppRadius.card') }, ['Card']), 'dark'), ['AppRadius.card'])
})

test('what differs between the themes is changed in the one that is looked at', () => {
  const one = shape('cardTheme', { light: value('rounded-16', 'light.card'), dark: made('12', 'dark.card') }, ['Card'])
  assert.deepEqual(ways(one, 'light'), ['light.card', 'alone'])
  assert.deepEqual(ways(one, 'dark'), ['dark.card', 'alone'])
  const busy = shape('cardTheme', { light: value('rounded-16', 'light.card'), dark: { ...value('', 'dark.card'), can: [], busy: ['radius'] } }, ['Card'])
  assert.deepEqual(ways(busy, 'light'), ['light.card', 'alone'])
  // A name that both go by is another one in both, so this is not about one theme.
  const named = shape('buttons', { light: value('', ['AppRadius.button', 'light.text'], { isMixed: true }), dark: value('rounded-8', 'AppRadius.button') }, ['FilledButton', 'TextButton'])
  assert.deepEqual(ways(named, 'light'), ['AppRadius.button', 'light.text'])
  assert.deepEqual(ways(shape('cardTheme', { '': value('rounded-16', 'theme.card') }, ['Card']), ''), ['theme.card'])
})

test('buttons of several kinds are changed together, and each of them as if it was alone', () => {
  const kind = (name, light, dark) => shape(`${name}ButtonTheme`, { light: light(`light.${name}`), dark: dark(`dark.${name}`) }, [`${name[0].toUpperCase()}${name.slice(1)}Button`])
  const [twelve, full] = [(way) => value('rounded-12', way), (way) => made('full', way)]
  const buttons = (...parts) => {
    const of = (id) => value('', parts.flatMap(({ values }) => values[id].at.map(({ way }) => way.join('.'))), { isMixed: true })
    return { ...shape('buttons', { light: of('light'), dark: of('dark') }, parts.flatMap(({ tags }) => tags)), parts }
  }
  // Those with a filling are another thing in the dark theme, and stay so. Those with a frame are the same in both.
  assert.deepEqual(ways(buttons(kind('filled', twelve, full), kind('outlined', full, full)), 'light'), ['light.filled', 'light.outlined', 'dark.outlined'])
  assert.deepEqual(ways(buttons(kind('filled', twelve, full), kind('outlined', twelve, full)), 'dark'), ['dark.filled', 'dark.outlined', 'alone'])
  const all = buttons(kind('filled', twelve, full), kind('outlined', full, full))
  assert.equal(shapeOf([all], { tag: 'OutlinedButton' }, ''), 'buttons')
  assert.deepEqual(['filledButtonTheme', 'outlinedButtonTheme'].map(shapeWords), ['Кнопки с заливкой', 'Кнопки с рамкой'])
})

test('a kind that was changed together with others is not taken back alone', () => {
  const [filled, outlined] = ['filled', 'outlined'].map((name) => shape(name, { light: value('rounded-8', `light.${name}`), dark: value('rounded-8', `dark.${name}`) }, []))
  const both = shape('buttons', { light: value('rounded-8', ['light.filled', 'light.outlined']), dark: value('rounded-8', ['dark.filled', 'dark.outlined']) }, [])
  const edits = (...all) => ({ edits: all.map(([way, pair], uid) => ({ uid: String(uid), type: 'style', file: FILE, way: way.split('.'), pair })) })
  const on = (model) => [both, filled, outlined].map((one) => editsOn(model, one, 'light').map(({ uid }) => uid).join())
  // The same kind in both themes goes back with its own button, and with that of all.
  assert.deepEqual(on(edits(['light.filled', 'a'], ['dark.filled', 'a'])), ['0', '0', ''])
  assert.deepEqual(on(edits(['light.filled', 'a'], ['light.outlined', 'a'])), ['0,1', '', ''])
  assert.deepEqual(on(edits(['light.filled'], ['light.outlined'])), ['0,1', '0', '1'])
  // Of the theme that nobody looks at there is nothing to take back here.
  assert.deepEqual(on(edits(['dark.filled'])), ['', '', ''])
})

test('the field says how round they are, also where the code says nothing or several things', () => {
  assert.equal(roundOf(value('rounded-16', 'light.card')), 'rounded-16')
  const shown = (one) => usualOf(one, theme)
  assert.deepEqual([made('12', 'x'), made('full', 'x'), made('0', 'x'), value('', ['x', 'y'], { isMixed: true }), value('rounded-16', 'x')].map(shown), ['12', 'полное', '0', 'разное', ''])
  // A name gets a number, and never another name: that one might lead back to it.
  assert.deepEqual(stepsOf('radius', numbersOf(theme)).map(({ util }) => util), ['rounded-0', 'rounded-8', 'rounded-16', 'rounded-20', 'rounded-full'])
})

const shapes = [
  shape('cardTheme', { '': value('rounded-16', 'AppRadius.card', { of: 'AppRadius.card' }) }, ['Card']),
  shape('buttons', { '': made('full', 'theme.button') }, ['FilledButton', 'FilledButton.icon']),
  shape('AppRadius.card', { '': value('rounded-16', 'AppRadius.card') }),
  shape('AppRadius.field', { '': value('rounded-10', 'AppRadius.field') }),
]

test('those come first that something on the page has', () => {
  const model = modelOf({ card: ['Card', ''], box: ['Container', 'p-8 rounded-AppRadius.field'], button: ['FilledButton.icon', ''], text: ['Text'] })
  const on = (...ids) => [...shapesOn({ byId: new Map(ids.map((id) => [id, {}])) }, model, shapes, '')]
  assert.deepEqual(on('card', 'text'), ['cardTheme'])
  assert.deepEqual(on('box', 'button'), ['buttons', 'AppRadius.field'])
  // A block that is as round as the cards are goes by the same name.
  assert.deepEqual([...shapesOn({ byId: new Map([['box', {}]]) }, modelOf({ box: ['Container', 'rounded-AppRadius.card'] }), shapes, '')], ['cardTheme', 'AppRadius.card'])
})

test('a block knows which corners of the whole app it has, unless it has some of its own', () => {
  assert.equal(shapeOf(shapes, { tag: 'Card' }, 'm-4'), 'cardTheme')
  assert.equal(shapeOf(shapes, { tag: 'Card' }, 'rounded-8'), null)
  assert.equal(shapeOf(shapes, { tag: 'Container' }, 'rounded-AppRadius.field'), 'AppRadius.field')
  assert.equal(shapeOf(shapes, { tag: 'Container' }, 'rounded-Dimens.twelve'), null)
  assert.equal(shapeOf(shapes, { tag: 'Container' }, ''), null)
  assert.equal(shapeOf(undefined, { tag: 'Card' }, ''), null)
  const model = modelOf({ a: ['Card', 'm-4'], b: ['Card', 'rounded-8'], c: ['Card', '', ['radius']], d: ['Card'], e: ['Container', 'rounded-8'] })
  assert.deepEqual(ownAmong(model, shapes[0]), { all: 4, own: 2 })
  assert.deepEqual(ownAmong(model, shapes[3]), { all: 0, own: 0 })
})

test('sizes are called by what they are for', () => {
  const names = ['cardTheme', 'buttons', 'AppRadius.card', 'AppRadius.kField', 'AppConstants.borderRadiusXLarge', 'lib__constants.defaultBorderRadious', 'lib__ui__dimens.kRadius', 'AppConstants.mapBorderRadius']
  assert.deepEqual(names.map(shapeWords), ['Карточки', 'Кнопки', 'Карточки', 'Поля', 'Очень большие', 'Обычные', 'Обычные', 'mapBorderRadius'])
  assert.deepEqual(names.map(shapesAmong(names)), ['Карточки', 'Кнопки', 'Карточки (AppRadius)', 'Поля', 'Очень большие', 'Обычные (constants)', 'Обычные (dimens)', 'mapBorderRadius'])
  // Two of one class that come to the same words go by their own names.
  const twins = ['AppRadius.base', 'AppRadius.radiusDefault', 'AppRadius.small']
  assert.deepEqual(twins.map(shapesAmong(twins)), ['base', 'radiusDefault', 'Маленькие'])
})

test('an edit says what it has made rounder', () => {
  const model = { theme, platform: 'flutter', elements: {}, components: {}, skin: { themes: [], colors: [], raw: [], corners: [] } }
  const said = (edit) => linesOf(model, { uid: 'a', type: 'style', file: FILE, way: ['light'], changes: { '/radius': 'rounded-20' }, name: 'cardTheme', ...edit })[0].text
  assert.equal(said({}), 'Скругление «Карточки»: 20')
  assert.equal(said({ name: 'buttons', theme: 'Тёмная', changes: { '/radius': 'rounded-full' } }), 'Скругление «Кнопки», тема «Тёмная»: полное')
  assert.equal(said({ name: 'AppRadius.field', changes: { '/radius': 'rounded-7.r' } }), 'Скругление «Поля»: 7')
})
