import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shop } from '../../tasweer/test/flutter.js'
import './alias.js'

globalThis.window = {}
const { codeName, isOfDart, stylesOf } = await import('../src/lib/glyphs.ts')
const { findIcons, iconsAbout } = await import('../src/lib/icon-words.ts')
const { calledIn, looksOf, rowOf, swapsFor, titlesOf, told, usualLook } = await import('../src/lib/icons.ts')
const { nameOf } = await import('../src/lib/words.ts')

const MATERIAL = 'package:flutter/material.dart#Icons'
const PHOSPHOR = 'package:phosphor_flutter/phosphor_flutter.dart#PhosphorIcons'
const [HOME, BUTTON] = ['lib/pages/home_page.dart', 'lib/widgets/app_button.dart']

/** A set with so many icons that its styles can be told from what somebody has called an icon. */
const things = Array.from({ length: 30 }, (_, i) => `thing${String.fromCharCode(97 + (i % 26))}${i}`)
const setOf = (ends, ...more) => [...things.flatMap((name) => ends.map((end) => [name + end])), ...more.map((names) => [names].flat())]
const names = (all) => all.map(([name]) => name)

test('a set is shown in one style at a time, and an icon that is not drawn in it stands there as it is', () => {
  const all = setOf(['', '_outlined', '_rounded'], 'home', 'home_outlined', 'home_rounded', 'home_filled', 'person', 'person_outline', 'person_rounded', 'chart_line', 'chart', 'phone_android_outlined')
  const styles = stylesOf(all)
  assert.deepEqual(styles.all, [{ style: 'plain', title: 'Заливка' }, { style: 'outlined', title: 'Контур' }, { style: 'rounded', title: 'Скруглённые' }])
  const others = (style) => names(styles.drawnIn(style)).filter((name) => !name.startsWith('thing'))
  assert.deepEqual(others('plain'), ['home', 'home_filled', 'person', 'chart_line', 'chart', 'phone_android_outlined'])
  assert.deepEqual(others('outlined'), ['home_outlined', 'person_outline', 'chart_line', 'chart', 'phone_android_outlined'])
  assert.equal(styles.drawnIn('rounded').length, things.length + 5)
  assert.equal(stylesOf(all), styles, 'it is found out once')
  assert.equal(styles.usualOf(['home_outlined', 'person_outline', 'chart']), 'outlined')
  assert.equal(styles.usualOf([]), 'plain')
})

test('an icon is known in the other styles of its set', () => {
  const styles = stylesOf(setOf(['', '_outlined', '_sharp'], ['home', 'house'], 'home_outlined', 'home_sharp', 'home_filled', 'person', 'person_outline', 'chart_line'))
  const kin = (name) => styles.kin(name).map(({ title, name }) => `${title}: ${name}`)
  assert.deepEqual(kin('home_outlined'), ['Заливка: home', 'Контур: home_outlined', 'Острые: home_sharp'])
  assert.deepEqual(kin('house'), ['Заливка: house', 'Контур: home_outlined', 'Острые: home_sharp'], 'by the name that the code has')
  assert.deepEqual(kin('person_outline'), ['Заливка: person', 'Контур: person_outline'])
  assert.deepEqual(kin('home_filled'), ['Заливка: home_filled', 'Контур: home_outlined', 'Острые: home_sharp'])
  assert.deepEqual(kin('chart_line'), ['Заливка: chart_line'])
})

test('what sets call their styles, and that most have only one', () => {
  const titles = (...ends) => stylesOf(setOf(ends))?.all.map(({ title }) => title)
  assert.deepEqual(titles('', '_fill'), ['Линии', 'Заливка'])
  assert.deepEqual(titles('Fill', 'Line'), ['Линии', 'Заливка'])
  assert.deepEqual(titles('_24_filled', '_16_regular', '_24_regular'), ['Линии, 16', 'Линии, 24', 'Заливка, 24'])
  assert.deepEqual(titles('', '_rounded', '_sharp'), ['Обычные', 'Скруглённые', 'Острые'])
  assert.equal(titles(''), undefined)
  assert.equal(stylesOf([['home'], ['home_outlined'], ['star'], ['star_outlined']]), null, 'of so few each is seen at once')
  // One drawn for another size stands in for one that is not there.
  const styles = stylesOf(setOf(['_16_regular', '_24_regular', '_24_filled'], 'moon_24_regular', 'moon_24_filled', 'sun_12_regular'))
  assert.deepEqual(names(styles.drawnIn('16_regular')).filter((name) => !name.startsWith('thing')), ['moon_24_regular', 'sun_12_regular'])
  assert.deepEqual(styles.kin('sun_12_regular'), [{ style: '12_regular', title: 'Линии, 12', name: 'sun_12_regular' }])
})

test('sets and icons of an app are called in words', () => {
  const [bold, app] = ['package:phosphor_flutter/phosphor_flutter.dart#PhosphorIconsBold', 'package:shop/theme/icons.dart#AppIcons']
  assert.deepEqual([MATERIAL, 'lucide-react', PHOSPHOR, '@phosphor-icons/react', null].map(isOfDart), [true, false, true, false, false])
  assert.deepEqual([...titlesOf([MATERIAL, PHOSPHOR, bold, app]).values()], ['Material', 'Phosphor', 'Phosphor Bold', 'App Icons'])
  assert.deepEqual([...titlesOf(['package:font_awesome_flutter/font_awesome_flutter.dart#FontAwesomeIcons', 'package:ionicons/ionicons.dart#Ionicons', 'package:flutter/cupertino.dart#CupertinoIcons']).values()], ['Font Awesome', 'Ionicons', 'Cupertino'])
  assert.deepEqual(['shopping_cart_2', 'shoppingCart2'].map((name) => calledIn({ all: [[name]] }, name)), ['Shopping Cart 2', 'Shopping Cart 2'])
  assert.equal(codeName({ source: MATERIAL, name: 'home_outlined' }), 'Icons.home_outlined')
  // Its styles are other names or other sets, and nothing that an icon is told.
  assert.deepEqual([looksOf(PHOSPHOR), looksOf('@phosphor-icons/react')?.setting], [null, 'weight'])
})

test('names with lines between their parts are found by the same words', () => {
  const all = ['shopping_cart_outlined', 'add_shopping_cart_outlined', 'home_outlined', 'work_outline', 'credit_card_outlined'].map((name) => [name])
  assert.deepEqual(names(findIcons(all, 'корзина')), ['shopping_cart_outlined', 'add_shopping_cart_outlined'])
  assert.deepEqual(names(findIcons(all, 'cart')), ['shopping_cart_outlined', 'add_shopping_cart_outlined'])
  assert.deepEqual(names(iconsAbout(all, '', 'home_outlined', 5)), ['home_outlined'], 'the style says nothing of what it is about')
  assert.deepEqual(names(findIcons([['inbox'], ['login']], 'вход')), ['login', 'inbox'])
})

test('an icon of an app is another name in its place, and its size is a class like any other', async () => {
  const { project, at } = await shop()
  const model = { ...(await project.model()), platform: 'flutter' }
  const icon = model.elements[at(BUTTON, 'Icon')]
  const places = [{ id: icon.id, way: '', file: BUTTON, line: 1, was: 'home', words: [] }, { way: 'ITEMS/0', file: HOME, line: 2, was: 'home', words: [] }]
  const from = { source: MATERIAL, places }
  assert.deepEqual(await swapsFor(model, from, { source: MATERIAL, name: 'search' }), [
    { type: 'icon', id: icon.id, way: '', was: 'home', name: 'search', source: MATERIAL },
    { type: 'icon', file: HOME, way: 'ITEMS/0', was: 'home', name: 'search', source: MATERIAL },
  ])
  assert.deepEqual(await swapsFor(model, from, { source: PHOSPHOR, name: 'star' }, places.slice(0, 1)), [{ type: 'icon', id: icon.id, way: '', was: 'home', name: 'star', source: PHOSPHOR, from: MATERIAL }])
  const edit = { type: 'class', target: icon.id, picked: undefined, changes: { '/size': 'size-20' } }
  assert.deepEqual(told(model, edit), [edit])
  assert.deepEqual(usualLook(model, MATERIAL), {})
  assert.deepEqual([icon, { ...icon, tag: 'FaIcon' }, { ...icon, tag: 'FutureBuilder' }].map((el) => nameOf(model, el)), ['Иконка', 'Иконка', 'FutureBuilder'])
})

test('an icon goes before the words of a button, whichever of the two is selected', () => {
  const [button, words, ready, alone] = [{ id: 'button', tag: 'FilledButton', texts: [] }, { id: 'words', tag: 'Text', parent: 'button', texts: [{ index: 0, value: 'Купить' }] }, { id: 'ready', tag: 'FilledButton.icon', texts: [] }, { id: 'alone', tag: 'Text', parent: 'ready', texts: [{ index: 0, value: 'Купить' }] }]
  const model = { platform: 'flutter', elements: { button, words, ready, alone } }
  assert.deepEqual(['button', 'words', 'ready', 'alone', 'gone'].map((id) => rowOf(model, { id })), ['button', 'button', null, null, null])
  assert.equal(rowOf(model, undefined), null)
})
