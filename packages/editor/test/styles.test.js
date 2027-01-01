import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.document = { createElement: () => ({ getContext: () => null }) }
const { isShared, placesOf, shownBy, stylesOn, toldOn, utilOf } = await import('../src/lib/styles.ts')
const { linesOf } = await import('../src/lib/words.ts')
const { typesAmong } = await import('../src/lib/names.ts')

const FILE = 'lib/theme.dart'
const ROBOTO = '"CupertinoSystemText", Roboto, sans-serif'
/** What the page of an app says of its styles, and the blocks that are on it. */
const pageWith = (told, blocks = {}) => {
  const style = { getPropertyValue: (name) => told[name] ?? '' }
  const ids = Object.keys(blocks)
  return { page: { doc: { documentElement: { style } }, tree: { byId: new Map(ids.map((id) => [id, {}])) } }, model: { elements: Object.fromEntries(ids.map((id) => [id, { tag: blocks[id].tag ?? 'Text', className: { classes: blocks[id].classes ?? '' } }])) } }
}
const value = (classes, way, more) => ({ classes, can: ['fontSize', 'weight', 'leading', 'tracking', 'italic'], busy: [], at: [{ file: FILE, way }], ...more })
const style = (name, light, dark) => ({ name, values: { light, dark } })

/** Where a change goes to, and whether only this theme gets it. */
const ways = (one, theme, property) => {
  const { spots, isAlone } = placesOf(one, theme, property)
  return [...spots.map(({ way }) => way.join('.')), ...(isAlone ? ['alone'] : [])]
}

test('the page tells all that a style has, also what its code says nothing of', () => {
  const { page } = pageWith({ '--type-titleLarge': `italic 700 20px/1.27 ${ROBOTO}`, '--tracking-titleLarge': '0.15px', '--type-AppTypography-body': `400 15px/normal ${ROBOTO}` })
  const theme = { any: true, plain: true, text: {}, weight: {}, leading: {}, tracking: {} }
  const told = toldOn(page.doc, 'titleLarge')
  assert.deepEqual(told, { fontFamily: ROBOTO, fontSize: '20px', fontWeight: '700', lineHeight: '1.27', letterSpacing: '0.15px', fontStyle: 'italic' })
  assert.deepEqual(['fontSize', 'leading', 'tracking', 'italic'].map((property) => shownBy(property, told, theme)), ['20', '127%', '0.15px', 'Курсив'])
  const own = toldOn(page.doc, 'AppTypography.body')
  assert.deepEqual(['fontSize', 'leading', 'tracking'].map((property) => shownBy(property, own, theme)), ['15', 'Обычная', ''])
  // It knows nothing of a constant that only the code has a name for, and there is nothing to ask while no page is open.
  assert.equal(toldOn(page.doc, 'AppText.title'), null)
  assert.equal(toldOn(undefined, 'titleLarge'), null)
  assert.equal(shownBy('fontSize', null, theme), '')
})

test('styles are on the page when a look names them, or when words there have them', () => {
  const all = ['headlineMedium', 'titleLarge', 'titleSmall', 'bodyMedium', 'labelLarge'].map((name) => style(name, value('', ['light', name], name === 'titleLarge' ? { of: 'AppText.title' } : {})))
  const styles = [...all, { ...style('AppText.title', value('text-20', ['AppText', 'title'])), isConst: true }, { ...style('AppText.note', value('text-12', ['AppText', 'note'])), isConst: true }]
  const told = { '--type-headlineMedium': `700 30px/1.29 ${ROBOTO}`, '--type-titleLarge': `700 20px/1.2 ${ROBOTO}`, '--type-titleSmall': `500 14px/1.43 ${ROBOTO}`, '--type-bodyMedium': `400 15px/1.4 ${ROBOTO}`, '--type-labelLarge': `500 14px/1.43 ${ROBOTO}` }
  const shown = (blocks, fonts) => {
    const { page, model } = pageWith(told, blocks)
    return [...stylesOn(page, model, styles, 'light', fonts)]
  }
  assert.deepEqual(shown({ a: { classes: 'textstyle-headlineMedium text-primary' }, b: { classes: 'p-4' } }, []), ['headlineMedium'])
  // A constant that the theme goes by is one thing with the style that has it.
  assert.deepEqual(shown({ a: { classes: 'textstyle-AppText.title' } }, []), ['titleLarge', 'AppText.title'])
  assert.deepEqual(shown({}, [`400 15px/1.4 ${ROBOTO}`, `900 99px/1 ${ROBOTO}`]), ['bodyMedium'])
  // Two look the same: it is the one that is named there. Otherwise it is that of a button, unless there are tabs.
  assert.deepEqual(shown({ a: { classes: 'textstyle-titleSmall' } }, [`500 14px/1.43 ${ROBOTO}`]), ['titleSmall'])
  assert.deepEqual(shown({ a: {} }, [`500 14px/1.43 ${ROBOTO}`]), ['labelLarge'])
  assert.deepEqual(shown({ a: { tag: 'TabBar' } }, [`500 14px/1.43 ${ROBOTO}`]), ['titleSmall', 'labelLarge'])
})

test('what is the same in both themes stays the same', () => {
  const [light, dark] = [['light', 'textTheme', 'titleLarge'], ['dark', 'textTheme', 'titleLarge']]
  const both = style('titleLarge', value('text-20 font-bold', light), value('text-20 font-normal', dark))
  assert.deepEqual(ways(both, 'light', 'fontSize'), ['light.textTheme.titleLarge', 'dark.textTheme.titleLarge'])
  assert.deepEqual(ways(both, 'dark', 'fontSize'), ['dark.textTheme.titleLarge', 'light.textTheme.titleLarge'])
  assert.deepEqual(ways(both, 'dark', 'weight'), ['dark.textTheme.titleLarge', 'alone'])
  // Neither says anything of it, so neither differs.
  assert.equal(ways(both, 'light', 'italic').length, 2)
  assert.equal(isShared(both), false)
  // What the code of the other one works out stays as it is.
  assert.deepEqual(ways(style('titleLarge', value('text-20', light), { ...value('text-20', dark), can: ['weight'] }), 'light', 'fontSize'), ['light.textTheme.titleLarge', 'alone'])
  // One place for both, and a project with one theme.
  const shared = style('titleLarge', value('text-20', ['AppText', 'title']), value('text-20', ['AppText', 'title']))
  assert.deepEqual(ways(shared, 'dark', 'fontSize'), ['AppText.title'])
  assert.equal(isShared(shared), true)
  assert.deepEqual(ways({ name: 'titleLarge', values: { '': value('text-20', light) } }, '', 'fontSize'), ['light.textTheme.titleLarge'])
})

test('a style of the dark theme that is made of the light one has from there what it does not say itself', () => {
  const light = value('text-20 font-bold', ['AppText', 'title'], { of: 'AppText.title' })
  const dark = value('textstyle-AppText.title text-white font-normal', ['dark', 'textTheme', 'titleLarge'])
  const one = style('titleLarge', light, dark)
  assert.equal(utilOf(dark, 'weight'), 'font-normal')
  assert.deepEqual(ways(one, 'dark', 'fontSize'), ['AppText.title'])
  assert.deepEqual(ways(one, 'light', 'fontSize'), ['AppText.title'])
  assert.deepEqual(ways(one, 'dark', 'weight'), ['dark.textTheme.titleLarge', 'alone'])
  assert.deepEqual(ways(one, 'light', 'weight'), ['AppText.title', 'alone'])
})

test('an edit of a style is told in words', () => {
  const edit = { type: 'style', uid: 'a', file: FILE, way: ['light', 'textTheme', 'titleLarge'], changes: { '/fontSize': 'text-22', '/weight': 'font-bold', '/leading': null }, was: 'text-20', name: 'titleLarge' }
  const model = { skin: { themes: [], colors: [] }, elements: {}, components: {}, theme: { any: true, plain: true, text: {}, weight: { bold: 700 }, leading: {} } }
  assert.equal(linesOf(model, edit)[0].text, 'Стиль «Заголовок блока, крупный», размер: 22, жирность: Жирный, высота строки: убрано')
  assert.equal(linesOf(model, { ...edit, theme: 'Тёмная', name: 'AppText.title', changes: { '/italic': 'italic' } })[0].text, 'Стиль «title», тема «Тёмная», наклон: Курсив')
})

test('two styles with the same words are told apart by where they are', () => {
  const words = typesAmong(['titleLarge', 'AppText.title', 'Heads.title', 'AppText.note'])
  assert.deepEqual(['titleLarge', 'AppText.title', 'Heads.title', 'AppText.note'].map(words), ['Заголовок блока, крупный', 'title (AppText)', 'title (Heads)', 'note'])
})
