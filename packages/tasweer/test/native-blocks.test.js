// Новые блоки, картинки и настройки в приложении на React Native.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { isOnPhones, plainly } from '../src/native/files.js'
import { sizeStyle, unscaled } from '../src/native/pictures.js'
import { looksFor } from '../src/native/looks.js'
import { dressesOf, isPhoto, isSafe } from '../src/native/tags.js'
import { appWith } from './phone.js'

const TEXT = `import { Text, type TextProps } from 'react-native'

type Props = TextProps & { type?: 'default' | 'title' | 'subtitle' | 'link' }
export function ThemedText({ style, type = 'default', ...rest }: Props) {
  return <Text style={[{ color: 'black' }, style]} {...rest} />
}
`
const PAGE = `import { StyleSheet, Text, View } from 'react-native'

export default function Page() {
  return (
    <View style={styles.page}>
      <Text style={styles.words}>Кофе</Text>
      <View style={styles.row} />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { padding: 16 },
  words: { color: '#ffffff', fontSize: 14 },
  row: { flexDirection: 'row' },
})
`
const WORDS = 'App.tsx:6:7'
const insert = (place, more) => ({ type: 'insert', place, ...more })
/** Строки, которые правка приносит. */
const brought = (app, file = 'App.tsx') => app.diff(file).split('\n').filter((line) => line.startsWith('+ ')).map((line) => line.slice(2)).join('\n')

test('слова нового блока стоят в тексте, как требует телефон, и одного цвета с соседними', async () => {
  const add = async (block, place = { after: WORDS }) => { const app = appWith({ 'App.tsx': PAGE }); await app.edit(insert(place, { block })); return brought(app) }
  assert.equal(await add('text'), "<Text style={{ color: '#ffffff' }}>Текст</Text>")
  assert.equal(await add('heading'), "<Text style={{ fontSize: 24, fontWeight: '600', color: '#ffffff' }}>Заголовок</Text>")
  assert.equal(await add('row'), "<View style={{ flexDirection: 'row', gap: 16 }}>\n<Text style={{ color: '#ffffff' }}>Текст</Text>\n</View>")
  assert.equal(await add('column', { into: 'App.tsx:7:7' }), "<View style={styles.row}>\n<View style={{ gap: 16 }}>\n<Text style={{ color: '#ffffff' }}>Текст</Text>\n</View>\n</View>")
})

test('приложение пишет слова своим компонентом, и у нового блока он тот же', async () => {
  const files = { 'text.tsx': TEXT, 'App.tsx': PAGE, 'other.tsx': "import { View } from 'react-native'\nimport { ThemedText } from './text'\n\nexport const Other = () => <View><ThemedText>1</ThemedText><ThemedText>2</ThemedText></View>\n" }
  const app = appWith(files)
  await app.edit(insert({ into: 'other.tsx:4:28' }, { block: 'heading' }))
  assert.match(app.project.current('other.tsx'), /<ThemedText type="subtitle">Заголовок<\/ThemedText>/)
  // В файле, где слова показывает обычный текст, остаётся он.
  await app.edit(insert({ after: WORDS }, { block: 'text' }))
  assert.equal(brought(app), "<Text style={{ color: '#ffffff' }}>Текст</Text>")
  app.clear()
  // Там, где слов ещё нет, берётся тот, которого в приложении больше.
  app.put('empty.tsx', "import { View } from 'react-native'\n\nexport const Empty = () => <View />\n")
  await app.edit(insert({ into: 'empty.tsx:3:28' }, { block: 'text' }))
  assert.equal(brought(app, 'empty.tsx'), "import { ThemedText } from './text'\nexport const Empty = () => <View>\n<ThemedText>Текст</ThemedText>\n</View>")
})

test('в приложении с Tailwind новые блоки получают классы', async () => {
  const app = appWith({ 'App.tsx': "import { Text, View } from 'react-native'\n\nexport default function App() {\n  return <View className=\"p-4\"><Text>Кофе</Text></View>\n}\n", 'global.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n', 'tailwind.config.js': "module.exports = { content: ['./App.tsx'] }\n" }, { dependencies: { nativewind: '4.2.7', tailwindcss: '3.4.19' } })
  await app.edit(insert({ after: 'App.tsx:4:32' }, { block: 'row' }))
  assert.match(app.project.current('App.tsx'), /<View className="flex-row gap-4">\s*<Text>Текст<\/Text>\s*<\/View>/)
  await app.edit(insert({ before: 'App.tsx:4:32' }, { block: 'heading' }))
  assert.match(app.project.current('App.tsx'), /<Text className="text-2xl font-semibold">Заголовок<\/Text>/)
})

test('коробка вокруг блоков тоже пишется через View', async () => {
  const app = appWith({ 'App.tsx': PAGE.replace('StyleSheet, Text, View', 'StyleSheet, Text').replace("'react-native'\n", "'react-native'\nimport { View as Box } from 'react-native'\n").replaceAll('<View', '<Box').replaceAll('</View', '</Box') })
  await app.edit({ type: 'wrap', id: 'App.tsx:7:7', direction: 'row' })
  assert.match(app.project.current('App.tsx'), /<Box style=\{\{ flexDirection: 'row', gap: 16 \}\}>\s*<Text style=\{styles\.words\}>Кофе<\/Text>\s*<\/Box>/)
})

test('слова компонента, которые встали бы прямо в коробку, получают вокруг себя текст', async () => {
  const app = appWith({
    'App.tsx': PAGE,
    'card.tsx': "import { View } from 'react-native'\n\nexport function Card({ children }: { children: React.ReactNode }) {\n  return <View style={{ padding: 8 }}>{children}</View>\n}\n",
    'tag.tsx': "import { Text } from 'react-native'\n\nexport function Tag({ children }: { children: React.ReactNode }) {\n  return <Text style={{ padding: 8 }}>{children}</Text>\n}\n",
  })
  await app.edit(insert({ after: WORDS }, { componentKey: 'card.tsx#Card' }))
  assert.match(brought(app), /<Card>\s*<Text style=\{\{ color: '#ffffff' \}\}>[^<]+<\/Text>\s*<\/Card>/)
  app.clear()
  await app.edit(insert({ after: WORDS }, { componentKey: 'tag.tsx#Tag' }))
  assert.match(brought(app), /<Tag>[^<]+<\/Tag>/)
})

test('картинке нужен размер: широкая встаёт во всю ширину места, остальные как есть', () => {
  assert.equal(sizeStyle([1200, 900], {}, "'"), "{ width: '100%', aspectRatio: 4 / 3 }")
  assert.equal(sizeStyle([600, 600], {}, '"'), '{ width: "100%", maxWidth: 600, aspectRatio: 1 }')
  assert.equal(sizeStyle([64, 48], {}, "'"), '{ width: 64, height: 48 }')
  // В ряду она не выше соседей и не шире, чем там есть места.
  assert.equal(sizeStyle([1200, 900], { room: 200, side: 300 }, "'"), '{ width: 200, height: 150 }')
  assert.equal(sizeStyle([1200, 900], { room: 800, side: 30 }, "'"), '{ width: 40, height: 30 }')
  assert.equal(sizeStyle([0, 0], {}, "'"), '{ width: 200, height: 200 }')
  assert.deepEqual(['logo@2x.png', 'logo@1.5x.png', 'a@home.png', 'logo.png'].map(unscaled), ['logo.png', 'logo.png', 'a@home.png', 'logo.png'])
})

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64')
const MILK = Buffer.concat([PNG, Buffer.from('milk')])
test('картинка меняется и встаёт так, как её просит код приложения', async () => {
  const code = `import { Image, StyleSheet, View } from 'react-native'

export default function Page() {
  return (
    <View>
      <Image source={require('./assets/tea.png')} style={styles.photo} />
    </View>
  )
}

const styles = StyleSheet.create({ photo: { width: 40, height: 20 } })
`
  const app = appWith({ 'App.tsx': code, 'assets/tea.png': PNG, 'assets/milk.png': MILK, 'assets/plan.svg': SVG })
  const id = 'App.tsx:6:7'
  const { elements } = await app.project.model()
  assert.equal(elements[id].picture, true)
  const replace = (name, bytes, src = '/assets/assets/tea.png') => app.edit({ type: 'picture', ids: [id], src, name, kept: app.project.assets.put(bytes, path.extname(name).slice(1)), width: 2, height: 1 })
  await replace('milk.png', MILK)
  assert.equal(app.diff('App.tsx'), "- <Image source={require('./assets/tea.png')} style={styles.photo} />\n+ <Image source={require('./assets/milk.png')} style={styles.photo} />")
  app.clear()
  // Обычная картинка на телефоне SVG не покажет.
  await assert.rejects(replace('plan.svg', Buffer.from(SVG)), /SVG/i)
  // Новой картинке дают место рядом с остальными, и страница берёт её оттуда ещё до записи.
  await replace('sok.png', Buffer.concat([PNG, Buffer.from([0])]))
  assert.match(app.diff('App.tsx'), /require\('\.\/assets\/sok\.png'\)/)
  assert.deepEqual(app.project.edits.map(({ type, file }) => `${type} ${file}`).toSorted(), ['asset assets/sok.png', 'picture App.tsx'])
})

test('какие теги берут стиль, видно по библиотеке, из которой они взяты', () => {
  const app = appWith({ 'App.tsx': `import { Button, Image, Modal, ScrollView, FlatList, View, SafeAreaView } from 'react-native'
import Animated from 'react-native-reanimated'
import { Image as Photo } from 'expo-image'
import { Link, Stack } from 'expo-router'
import { Chart } from 'some-charts'
import { Box } from './box'

export default () => <View />
` })
  const mod = app.project.read('App.tsx')
  const dresses = Object.fromEntries(['View', 'ScrollView', 'FlatList', 'Animated.View', 'Animated.ScrollView', 'Photo', 'Link', 'Button', 'Modal', 'Stack', 'Chart', 'Box'].map((tag) => [tag, dressesOf(mod, tag).join(' ')]))
  const both = 'style contentContainerStyle'
  assert.deepEqual(dresses, { View: 'style', ScrollView: both, FlatList: both, 'Animated.View': 'style', 'Animated.ScrollView': both, Photo: 'style', Link: 'style', Button: '', Modal: '', Stack: '', Chart: '', Box: '' })
  assert.deepEqual(['Image', 'Photo', 'View', 'Box'].map((tag) => isPhoto(mod, tag)), [true, true, false, false])
  assert.deepEqual(['SafeAreaView', 'View'].map((tag) => isSafe(mod, tag)), [true, false])
})

test('у готовых частей React Native в панели есть то, что про них хочет знать человек', async () => {
  const app = appWith({ 'App.tsx': `import { Image, Text, TextInput, Switch, View } from 'react-native'

export default function Page() {
  return (
    <View>
      <Text numberOfLines={2}>Кофе</Text>
      <TextInput placeholder="Имя" keyboardType="url" />
      <Switch />
      <Image source={{ uri: 'https://example.com/a.png' }} />
    </View>
  )
}
` })
  const { elements } = await app.project.model()
  const named = (id) => (elements[id].settings ?? []).map(({ name, kind }) => `${name} ${kind}`).join(', ')
  assert.equal(named('App.tsx:6:7'), 'numberOfLines number')
  assert.equal(named('App.tsx:7:7'), 'placeholder text, keyboardType choice, secureTextEntry flag, multiline flag, maxLength number')
  assert.equal(named('App.tsx:8:7'), 'disabled flag')
  assert.equal(named('App.tsx:9:7'), 'alt text, resizeMode choice')
  assert.equal(named('App.tsx:5:5'), '')
  await app.edit({ type: 'prop', id: 'App.tsx:6:7', name: 'numberOfLines', value: 1 })
  await app.edit({ type: 'prop', id: 'App.tsx:8:7', name: 'disabled', value: true })
  assert.equal(brought(app), '<Text numberOfLines={1}>Кофе</Text>\n<Switch disabled />')
})

test('файл для браузера заменяет общий, а что есть только в нём, на телефоне не появится', async () => {
  assert.deepEqual(['card.web.tsx', 'card.ios.js', 'card.tsx', 'web.tsx'].map(plainly), ['card.tsx', 'card.js', 'card.tsx', 'web.tsx'])
  const mods = new Map([['card.web.tsx', { exports: new Map([['Card', 'Card'], ['Hover', 'Hover']]) }], ['card.tsx', { exports: new Map([['Card', 'Card']]) }], ['only.web.tsx', { exports: new Map([['Only', 'Only']]) }]])
  assert.deepEqual(['card.web.tsx#Card', 'card.web.tsx#Hover', 'only.web.tsx#Only', 'card.tsx#Card'].map((key) => isOnPhones(key, mods)), [true, false, false, true])
  const app = appWith({ 'App.tsx': "import { Card } from './card'\n\nexport default () => <Card />\n", 'card.tsx': 'export const Card = () => null\n', 'card.web.tsx': "import { View } from 'react-native'\n\nexport const Card = () => <View />\n" })
  const { elements } = await app.project.model()
  assert.equal(elements['App.tsx:3:22'].component, 'card.web.tsx#Card')
})

test('вместе со вставленным блоком из файла уходит и import, который нужен был ему одному', async () => {
  const app = appWith({ 'App.tsx': PAGE, 'tag.tsx': "import { Text } from 'react-native'\n\nexport const Tag = () => <Text>1</Text>\n" })
  const { select } = await app.edit(insert({ after: WORDS }, { componentKey: 'tag.tsx#Tag' }))
  assert.match(app.project.current('App.tsx'), /import \{ Tag \} from '\.\/tag'/)
  await app.edit({ type: 'remove', id: select })
  assert.equal(app.diff('App.tsx'), '')
  // Стили приложения от этого не пострадали.
  assert.equal(Object.keys((await looksFor(app.project)).places).length, 3)
  assert.ok(fs.existsSync(path.join(app.root, 'tag.tsx')))
})
