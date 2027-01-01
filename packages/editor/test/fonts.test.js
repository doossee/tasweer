import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.document = { createElement: () => ({ getContext: () => null }) }
const { fontsLike, fontsOn, lackOf, writtenAs } = await import('../src/lib/fonts.ts')
const { askedBy } = await import('../src/lib/skin.ts')
const { linesOf } = await import('../src/lib/words.ts')

const named = (...names) => names.map((name) => ({ name }))
/** A font as the page of an app tells of it: all families of the words, and then what a browser may write them with. */
const told = (...families) => `500 14px/1.43 ${[...families.map((family) => `"${family}"`), 'Roboto, sans-serif'].join(', ')}`

test('a font is on the page when words there are written with it, and the one of the phone when they have none of the others', () => {
  const on = (fonts, ...page) => [...fontsOn(fonts, page)]
  const fonts = named(null, 'Inter', 'Inter Tight', 'Muge')
  assert.deepEqual(on(fonts, told('Inter')), ['Inter'])
  assert.deepEqual(on(fonts, told('CupertinoSystemText')), [''])
  assert.deepEqual(on(fonts, told()), [''])
  // A library makes a family of each weight, and keeps the name without blanks for the letters that it has not fetched.
  assert.deepEqual(on(fonts, told('InterTight_500', 'InterTight'), told('Inter_regular', 'Inter'), told('Inter_700italic', 'Inter')), ['Inter Tight', 'Inter'])
  // The first one that has a name writes the words, the next ones only what it has no letters for.
  assert.deepEqual(on(fonts, told('Muge', 'Inter')), ['Muge'])
  // Where every place names a font there is no row for the one of the phone.
  assert.deepEqual(on(named('Inter'), told('CupertinoSystemText')), [])
  // Roboto is a font too when an app names it.
  assert.deepEqual(on(named(null, 'Roboto'), '400 14px/1.43 "Roboto", Roboto, sans-serif'), ['Roboto'])
  assert.deepEqual(on(fonts), [])
})

test('a font is found by its name, also as people say it and in the other layout', () => {
  const all = [{ name: 'Inter', kind: 's' }, { name: 'Roboto', kind: 's' }, { name: 'Roboto Slab', kind: 'e' }, { name: 'PT Sans', kind: 's' }, { name: 'Inter Tight', kind: 's' }, { name: 'Noto Sans', kind: 's' }, { name: 'Playfair Display', kind: 'e' }, { name: 'Own One', kind: null }]
  const found = (typed, kind = null) => fontsLike(all, typed, kind).map(({ name }) => name)
  assert.equal(found('').length, all.length)
  assert.deepEqual(found('', 'e'), ['Roboto Slab', 'Playfair Display'])
  assert.deepEqual(found('robo'), ['Roboto', 'Roboto Slab'])
  assert.deepEqual(found('робото'), ['Roboto', 'Roboto Slab'])
  assert.deepEqual(found('штеук'), ['Inter', 'Inter Tight'])
  // The beginning of the name goes before the beginning of a word, and both before the middle of one.
  assert.deepEqual(found('s'), ['Roboto Slab', 'PT Sans', 'Noto Sans'])
  assert.deepEqual(found('ptsans'), ['PT Sans'])
  assert.deepEqual(found('pt sa'), ['PT Sans'])
  assert.deepEqual(found('display'), ['Playfair Display'])
  assert.deepEqual(found('fair'), ['Playfair Display'])
  assert.deepEqual(found('ai'), [])
  assert.deepEqual(found('roboto', 'e'), ['Roboto Slab'])
})

test('what a font has no letters for is said in words', () => {
  assert.equal(lackOf({ lacks: [] }), '')
  assert.equal(lackOf({ lacks: ['Cyrl'] }), 'без кириллицы')
  assert.equal(lackOf({ lacks: ['Hani', 'Cyrl'] }), 'без иероглифов')
  assert.equal(lackOf({ lacks: ['Ethi'] }), 'без некоторых букв')
})

test('words of the page are shown in the panel with the letters that they have there', () => {
  assert.equal(writtenAs(told('Inter')), '"tasweer Inter", "tasweer sample Inter", var(--font-sans)')
  assert.equal(writtenAs(told('InterTight_500')), '"tasweer InterTight", "tasweer sample InterTight", var(--font-sans)')
  // The main one is for those that say nothing of their font.
  assert.equal(writtenAs(told(), 'Playfair Display'), '"tasweer Playfair Display", "tasweer sample PlayfairDisplay", var(--font-sans)')
  assert.equal(writtenAs(told()), 'var(--font-sans)')
})

test('a change of the font says which one came instead of which, and opens its row', () => {
  const model = { platform: 'flutter', theme: {}, elements: {}, components: {}, skin: { raw: [], corners: [] } }
  const edit = { type: 'font', was: 'Poppins', value: 'Inter', name: 'Inter' }
  const line = (more) => linesOf(model, { ...edit, ...more })[0].text
  assert.equal(line(), 'Шрифт: Inter вместо Poppins')
  assert.equal(line({ was: null }), 'Шрифт: Inter вместо системного')
  assert.equal(line({ was: 'Inter' }), 'Файлы шрифта Inter')
  assert.equal(askedBy(edit), 'font Inter')
})
