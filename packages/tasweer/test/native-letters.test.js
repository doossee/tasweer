// Иконки приложения на React Native, которые на самом деле буквы шрифта: что в шрифте нарисовано, какие имена у иконок семейства и какая из них стоит на странице.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { familyOf, isLetters } from '../src/iconnames.js'
import { openFont } from '../src/native/font.js'
import { familyIn, NativeIcons } from '../src/native/letters.js'
import { fontWith, square } from './font.js'
import { temp } from './site.js'

const [HOME, CART, BELL, STAR] = ['\ue001', '\ue002', '\ue003', '\uf005']

test('буква шрифта становится рисунком из тех же линий', () => {
  for (const isLong of [false, true]) {
    const font = openFont(fontWith({ [HOME]: { width: 900, lines: [square(100, 0, 700), square(300, 200, 100)] }, [CART]: { lines: [[[0, 0], [500, 1000, false], [1000, 0]]] } }, { isLong }))
    assert.deepEqual(font.drawn(0xe001), { side: 1000, width: 900, middle: 300, path: 'M100 0L100 -700L800 -700L800 0zM300 -200L300 -300L400 -300L400 -200z' })
    assert.equal(font.drawn(0xe002).path, 'M0 0Q500 -1000 1000 0z', 'точка не на линии её сгибает')
    assert.equal(font.drawn(0xe003), null, 'такой буквы в шрифте нет')
  }
  // Some letters have no point on the line at all, and some are made of others.
  const font = openFont(fontWith({ [HOME]: { lines: [[[0, 0, false], [100, 0, false], [100, 100, false], [0, 100, false]]] }, [CART]: { lines: [{ of: 1, x: 200 }, { of: 1, y: 300, scale: 0.5 }] } }))
  const round = font.drawn(0xe001).path
  assert.equal(round, 'M0 -50Q0 0 50 0Q100 0 100 -50Q100 -100 50 -100Q0 -100 0 -50z')
  assert.equal(font.drawn(0xe002).path, 'M200 -50Q200 0 250 0Q300 0 300 -50Q300 -100 250 -100Q200 -100 200 -50zM0 -325Q0 -300 25 -300Q50 -300 50 -325Q50 -350 25 -350Q0 -350 0 -325z')
  const far = openFont(fontWith({ '\u{f0123}': { lines: [square(0, 0, 10)] }, [HOME]: { lines: [square(0, 0, 20)] } }))
  assert.deepEqual([0xf0123, 0xe001, 0xf0124].map((code) => far.drawn(code)?.path ?? null), ['M0 0L0 -10L10 -10L10 0z', 'M0 0L0 -20L20 -20L20 0z', null], 'в больших семействах буквы стоят за пределами обычных')
  assert.equal(openFont(Buffer.concat([Buffer.from('OTTO'), Buffer.alloc(40)])), null, 'шрифт другого вида')
})

test('семейство узнаётся по тому, как его берут в коде', () => {
  assert.deepEqual(['@expo/vector-icons/Ionicons', 'react-native-vector-icons/FontAwesome5', '@react-native-vector-icons/material-design-icons'].map(isLetters), [true, true, true])
  assert.deepEqual(['lucide-react-native', '@expo/vector-icons', '@/icons/Ionicons', 'react-icons/io'].map(isLetters), [false, false, false, false])
  assert.equal(familyOf('@expo/vector-icons/MaterialCommunityIcons').tag, 'MaterialCommunityIcons')
})

/** An app with families of icons, as their package has them. */
function appWithIcons() {
  const root = temp('letters')
  const home = path.join(root, 'node_modules/@expo/vector-icons')
  const from = path.join(home, 'build/vendor/react-native-vector-icons')
  const [solid, regular, brands] = [10, 20, 30].map((side) => (signs) => fontWith(Object.fromEntries(signs.map((sign) => [sign, { lines: [square(0, 0, side)] }]))))
  const files = {
    'glyphmaps/Ionicons.json': JSON.stringify({ home: 0xe001, 'home-outline': 0xe002, cart: 0xe003, basket: 0xe003, lost: 0xe009 }),
    'Fonts/Ionicons.ttf': solid([HOME, CART, BELL]),
    'glyphmaps/FontAwesome.json': JSON.stringify({ star: 0xf005 }),
    'Fonts/FontAwesome.ttf': solid([STAR]),
    'glyphmaps/FontAwesome6Free.json': JSON.stringify({ star: 0xf005, github: 0xe001, bell: 0xe002, alias: 0xe003 }),
    'glyphmaps/FontAwesome6Free_meta.json': JSON.stringify({ regular: ['star', 'bell'], solid: ['star', 'bell'], brand: ['github'] }),
    'Fonts/FontAwesome6_Regular.ttf': regular([STAR, CART]),
    'Fonts/FontAwesome6_Solid.ttf': solid([STAR, CART]),
    'Fonts/FontAwesome6_Brands.ttf': brands([HOME]),
  }
  for (const [name, text] of [['../../../package.json', JSON.stringify({ name: '@expo/vector-icons' })], ...Object.entries(files)]) {
    fs.mkdirSync(path.dirname(path.join(from, name)), { recursive: true })
    fs.writeFileSync(path.join(from, name), text)
  }
  fs.writeFileSync(path.join(home, 'package.json'), JSON.stringify({ name: '@expo/vector-icons', version: '15.1.1' }))
  fs.writeFileSync(path.join(root, 'package.json'), '{}')
  return root
}
const sideIn = (svg) => Number(svg?.match(/L(\d+) 0z/)?.[1])

test('у иконок семейства есть имена и рисунки, а у больших семейств ещё и виды', () => {
  const root = appWithIcons()
  const ionicons = familyIn(root, '@expo/vector-icons/Ionicons')
  assert.deepEqual(ionicons.all, [['cart', 'basket'], ['home'], ['home-outline'], ['lost']], 'два имени одной буквы стоят вместе')
  assert.equal(ionicons.drawn('home', { size: 20, color: 'red' }), '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 -800 1000 1000" fill="red" overflow="visible"><path d="M0 0L0 -10L10 -10L10 0z"></path></svg>')
  assert.match(ionicons.drawn('home'), /width="12" height="12".* fill="currentColor"/, 'без размера буква вдвое меньше обычной иконки')
  assert.deepEqual([ionicons.drawn('lost'), ionicons.drawn('nothing')], [null, null])
  assert.equal(familyIn(root, 'react-native-vector-icons/Ionicons'), ionicons, 'Expo ставит свой пакет на место этого')
  assert.equal(familyIn(root, '@expo/vector-icons/Nothing'), null)

  const awesome = familyIn(root, '@expo/vector-icons/FontAwesome6')
  assert.deepEqual(awesome.all, [['bell'], ['github'], ['star']], 'имя, которого нет ни в одном виде, не предлагается')
  const sides = (name, ...looks) => looks.map((look) => sideIn(awesome.drawn(name, look)))
  assert.deepEqual(sides('star', {}, { solid: true }, { iconStyle: 'solid' }, { solid: false }, { brand: true }), [20, 10, 10, 20, 20])
  assert.deepEqual(sides('github', {}, { solid: true }, { brand: true }), [30, 30, 30], 'у знака компании вид один')
})

test('буква страницы сама говорит, какая это иконка, а её тег, под каким именем', async () => {
  const root = appWithIcons()
  const icons = new NativeIcons({ all: () => null, draw: () => null, find: async ({ sources }) => sources, close() {} }, () => root)
  const sources = ['@expo/vector-icons/Ionicons', '@expo/vector-icons/FontAwesome6', '@expo/vector-icons/FontAwesome', 'lucide-react-native']
  const find = (sign, font, ...looks) => icons.find({ sources, svg: `<div style="font-family: ${font}">${sign}</div>`, makers: looks.map((look) => ({ called: [], look })) })
  assert.deepEqual(await find(BELL, 'ionicons', { name: 'basket', size: 20 }, { icon: 'cart' }), [{ source: sources[0], names: ['cart', 'basket'], look: { name: 'basket', size: 20 } }])
  assert.deepEqual(await find(STAR, 'FontAwesome6Free-Solid', { name: 'star', size: 20 }, { name: 'star', solid: true, size: 20, 'data-tsv': 'a' }), [{ source: sources[1], names: ['star'], look: { solid: true, name: 'star', size: 20 } }], 'вид говорит тег, который стоит дальше')
  assert.deepEqual(await find(HOME, 'ionicons', { name: 'cart' }), [], 'имя не от этой буквы')
  assert.deepEqual(await find(HOME, 'ionicons', { title: 'home' }), [])
  assert.deepEqual((await find(STAR, 'FontAwesome', { name: 'star' })).map(({ source }) => source), ['@expo/vector-icons/FontAwesome'], 'одна буква под одним именем есть в двух семействах, и различает их шрифт')
  assert.deepEqual(await icons.find({ sources, svg: '<svg></svg>', makers: [] }), ['lucide-react-native'], 'рисунки ищет другая книга')
  assert.deepEqual(await icons.all('@expo/vector-icons/Ionicons'), [['cart', 'basket'], ['home'], ['home-outline'], ['lost']])
  assert.deepEqual((await icons.draw('@expo/vector-icons/Ionicons', ['home', 'nothing'], { size: 16 })).map((svg) => Boolean(svg)), [true, false])
})
