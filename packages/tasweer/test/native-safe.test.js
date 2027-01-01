// Телефон строже браузера: слова вне текста или лишний блок там, где он может быть один, роняют приложение. Правки такого не пишут.
import assert from 'node:assert/strict'
import test from 'node:test'
import { appWith } from './phone.js'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64')
const page = (tags, rest = '', names = 'StyleSheet, Text, View', more = '') => `import { ${names} } from 'react-native'
${more}
export default function App() {
  return (
    <View>
${tags.replace(/^/gm, '      ')}
    </View>
  )
}
${rest}`
/** Блок, который начинается с этих слов. */
const at = (app, words, file = 'App.tsx') => {
  const lines = app.project.disk(file).split('\n')
  const line = lines.findIndex((one) => one.includes(words))
  return `${file}:${line + 1}:${lines[line].indexOf(words) + 1}`
}
const code = (app, file = 'App.tsx') => app.project.current(file)
/** Что стоит в коде между началом и концом страницы, без отступов. */
const inside = (app) => code(app).match(/<View>\n([\s\S]*)\n {4}<\/View>/)[1].split('\n').map((line) => line.trim()).join('\n')

test('слова, которые показывает сам компонент, встают в тексте', async () => {
  const card = `import type { ReactNode } from 'react'
import { Text, View } from 'react-native'

type Row = { id: string }
export function Card({ header, renderItem, rows = [] }: { header: ReactNode; renderItem?: (row: Row) => ReactNode; rows?: Row[] }) {
  return <View>{header}{rows.map((row) => <View key={row.id}>{renderItem?.(row)}</View>)}</View>
}
`
  const app = appWith({ 'App.tsx': page('<Text style={{ color: \'#ffffff\' }}>One</Text>', '', 'Text, View'), 'Card.tsx': card })
  const put = async (told) => { app.clear(); await app.edit({ type: 'insert', place: { after: at(app, '<Text') }, componentKey: 'Card.tsx#Card', told, name: 'Card' }); return inside(app).split('\n').slice(1).join('\n') }
  assert.equal(await put({ header: { is: 'words', of: 'Шапка' } }), "<Card header={<Text style={{ color: '#ffffff' }}>Шапка</Text>} />")
  assert.match(await put({ header: { is: 'words', of: 'a < b' } }), />\{['"]a < b['"]\}<\/Text>/)
  assert.match(await put({ header: 1, renderItem: { is: 'read', of: 'id', isWords: true } }), /renderItem=\{\(row\) => <Text style=\{\{ color: '#ffffff' \}\}>\{row\.id\}<\/Text>\}/)
  // Там, где слов ждут самих по себе, они и остаются.
  assert.match(await put({ header: 'Шапка', renderItem: { is: 'read', of: 'id' } }), /header="Шапка" renderItem=\{\(row\) => row\.id\}/)
  // И текст для них приходит вместе с import.
  const bare = appWith({ 'App.tsx': page('<View style={{ padding: 4 }} />', '', 'View'), 'Card.tsx': card })
  await bare.edit({ type: 'insert', place: { after: at(bare, '<View style') }, componentKey: 'Card.tsx#Card', told: { header: { is: 'words', of: 'Шапка' } }, name: 'Card' })
  assert.match(code(bare), /^import \{ Text, View \} from 'react-native'/)
})

const TAKERS = [
  ['TouchableWithoutFeedback', 'TouchableWithoutFeedback, View', '', '<TouchableWithoutFeedback onPress={() => {}}>', '</TouchableWithoutFeedback>'],
  ['TouchableOpacity', 'TouchableHighlight as TouchableOpacity, View', '', '<TouchableOpacity>', '</TouchableOpacity>'],
  ['GestureDetector', 'View', "import { GestureDetector } from 'react-native-gesture-handler'\n", '<GestureDetector gesture={tap}>', '</GestureDetector>'],
  ['Link', 'View', "import { Link } from 'expo-router'\n", '<Link href="/a" asChild>', '</Link>'],
]
test('то, что держит ровно один блок, остаётся с ним одним: они копируются, уходят и переносятся вместе', async () => {
  for (const [name, names, more, open, close] of TAKERS) {
    const own = `${open}\n  <View nativeID="own" />\n${close}`
    const app = appWith({ 'App.tsx': page(`${own}\n<View nativeID="next" />\n<View nativeID="box"><View nativeID="in" /></View>`, '', names, more) })
    const [taker, mine, next, box, inner] = [`<${name}`, '<View nativeID="own"', '<View nativeID="next"', '<View nativeID="box"', '<View nativeID="in"'].map((words) => at(app, words))
    const whole = own.replace(/\n */g, '\n')
    const tried = async (edit) => { app.clear(); await app.edit({ name: 'View', ...edit }); return inside(app) }
    const rest = '<View nativeID="next" />\n<View nativeID="box"><View nativeID="in" /></View>'
    assert.equal(await tried({ type: 'duplicate', id: mine }), `${whole}\n${whole}\n${rest}`, name)
    assert.equal(await tried({ type: 'remove', id: mine }), rest, name)
    assert.equal(await tried({ type: 'move', id: mine, place: { after: next } }), `<View nativeID="next" />\n${whole}\n<View nativeID="box"><View nativeID="in" /></View>`, name)
    // Рядом с таким блоком значит рядом с тем, что его держит.
    assert.equal(await tried({ type: 'move', id: next, place: { before: mine } }), `<View nativeID="next" />\n${whole}\n<View nativeID="box"><View nativeID="in" /></View>`, name)
    assert.match(await tried({ type: 'wrap', id: mine, direction: 'row' }), new RegExp(`^<View style=\\{\\{ flexDirection: 'row', gap: 16 \\}\\}>\\n<${name}`), name)
    await assert.rejects(tried({ type: 'move', id: next, place: { into: taker } }), /Здесь может стоять только один блок/, name)
    // Внутрь самого блока и из других мест всё идёт как обычно.
    assert.match(await tried({ type: 'move', id: inner, place: { after: next } }), /nativeID="next" \/>\n<View nativeID="in" \/>\n<View nativeID="box" ?(\/>|><\/View>)$/, name)
    assert.ok(await tried({ type: 'duplicate', id: box }), name)
    const { elements } = await app.project.model()
    assert.deepEqual([elements[taker].single, elements[box].single], [true, undefined], name)
  }
})

test('место, которое блок отдаёт только по условию, не остаётся пустым', async () => {
  const app = appWith({ 'App.tsx': page(`<Link href="/a" asChild>
  {isOn ? <View nativeID="one" /> : <View nativeID="two" />}
</Link>
<Link href="/b"><View nativeID="three" /></Link>`, '', 'View', "import { Link } from 'expo-router'\n\nconst isOn = true\n") })
  await assert.rejects(app.edit({ type: 'remove', id: at(app, '<View nativeID="one"'), name: 'View' }), /Вокруг этого блока другой, который без него работать не может/)
  // Ссылка без `asChild` держит что угодно.
  await app.edit({ type: 'duplicate', id: at(app, '<View nativeID="three"'), name: 'View' })
  assert.match(code(app), /<Link href="\/b"><View nativeID="three" \/>\s*<View nativeID="three" \/><\/Link>/)
})

test('картинка остаётся картинкой и в другой папке', async () => {
  const files = {
    'assets/tea.png': PNG,
    'App.tsx': page(`<Image source={require('./assets/tea.png')} style={{ width: 20, height: 10 }} />
<Text>One</Text>`, '', 'Image, Text, View'),
    'parts/side/Side.tsx': "import { View } from 'react-native'\n\nexport function Side() {\n  return (\n    <View>\n      <View nativeID=\"in\" />\n    </View>\n  )\n}\n",
  }
  const app = appWith(files)
  const place = { after: at(app, '<View nativeID', 'parts/side/Side.tsx') }
  await app.project.model()
  await app.edit({ type: 'move', id: at(app, '<Image'), name: 'Image', place })
  assert.match(code(app, 'parts/side/Side.tsx'), /<Image source=\{require\('\.\.\/\.\.\/assets\/tea\.png'\)\} style=\{\{ width: 20, height: 10 \}\} \/>/)
  app.clear()
  app.project.copy([at(app, '<Image')], 'clip')
  await app.project.paste(place, 'clip', 'Image')
  assert.match(code(app, 'parts/side/Side.tsx'), /require\('\.\.\/\.\.\/assets\/tea\.png'\)\}/)
  assert.match(code(app), /<Image source=\{require\('\.\/assets/, 'скопированный остаётся на месте')
  await app.project.paste({ after: at(app, '<Text') }, 'clip', 'Image')
  assert.equal(code(app).match(/source=\{require\('\.\/assets\/tea\.png'\)\}/g).length, 2)
})

test('файл своей платформы называют без неё', async () => {
  const card = (words) => `import { Text, View } from 'react-native'\n\nexport function Card() {\n  return <View><Text>${words}</Text></View>\n}\n`
  const app = appWith({ 'App.tsx': page('<Text>One</Text>', '', 'Text, View'), 'ui/Card.native.tsx': card('На телефоне'), 'ui/Card.web.tsx': card('В браузере'), 'ui/Plain.tsx': card('Везде').replace('Card', 'Plain') })
  const { components } = await app.project.model()
  for (const name of ['Card', 'Plain']) await app.edit({ type: 'insert', place: { after: at(app, '<Text') }, componentKey: Object.keys(components).find((key) => key.endsWith(`#${name}`)), name })
  assert.match(code(app), /import \{ Card \} from '\.\/ui\/Card'\n/)
  assert.match(code(app), /import \{ Plain \} from '\.\/ui\/Plain'\n/)
})

test('у картинки с размерами для разных экранов не облегчают один из них', async () => {
  const app = appWith({ 'assets/logo.png': PNG, 'assets/logo@2x.png': PNG, 'assets/logos.png': PNG, 'App.tsx': page('<Text>One</Text>', '', 'Text, View') })
  assert.deepEqual(['logo.png', 'logo@2x.png', 'logos.png'].map((name) => app.project.images().hasScales(`assets/${name}`)), [true, true, false])
})

test('картинка с другого сервера отдаёт свой размер той, что встала на её место', async () => {
  const swap = async (tag, rest = '') => {
    const app = appWith({ 'assets/tea.png': PNG, 'App.tsx': page(tag, rest, 'Image, StyleSheet, View') })
    await app.project.model()
    await app.edit({ type: 'picture', ids: [at(app, '<Image')], src: 'https://example.com/a.png', name: 'tea.png', kept: app.project.assets.put(PNG, 'png'), width: 2, height: 1 })
    return inside(app)
  }
  const FAR = "{ uri: 'https://example.com/a.png', width: 20, height: 10 }"
  assert.equal(await swap(`<Image source={${FAR}} />`), "<Image style={{ width: 20, height: 10 }} source={require('./assets/tea.png')} />")
  assert.equal(await swap(`<Image source={${FAR}} style={{ width: 40 }} />`), "<Image source={require('./assets/tea.png')} style={{ width: 40, height: 10 }} />")
  const sheet = 'const styles = StyleSheet.create({ a: { height: 1 }, b: { width: 1, height: 1 } })\n'
  assert.equal(await swap(`<Image source={${FAR}} style={styles.a} />`, sheet), "<Image source={require('./assets/tea.png')} style={[styles.a, { width: 20 }]} />")
  // Что стиль уже говорит, то и остаётся.
  assert.equal(await swap(`<Image source={${FAR}} style={styles.b} />`, sheet), "<Image source={require('./assets/tea.png')} style={styles.b} />")
  assert.equal(await swap("<Image source={{ uri: 'https://example.com/a.png' }} style={{ width: 40, height: 10 }} />"), "<Image source={require('./assets/tea.png')} style={{ width: 40, height: 10 }} />")
})

test('прокрутке не задают, как лежит то, что в ней, а коробка это знает', async () => {
  const app = appWith({
    'App.tsx': page(`<ScrollView className="p-4"><Text>One</Text></ScrollView>
<Screen className="p-2"><Text>Two</Text></Screen>
<View className="p-1" style={{ paddingTop: 20, opacity: 0.5 }}><Text>Three</Text></View>`, '', 'ScrollView, Text, View', "import { Screen } from './Screen'\n"),
    'Screen.tsx': "import { FlatList as List } from 'react-native'\n\nexport function Screen({ className, children }) {\n  return <List className={className} ListHeaderComponent={children} />\n}\n",
    'global.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n', 'tailwind.config.js': "module.exports = { content: ['./App.tsx'] }\n",
  }, { dependencies: { nativewind: '4.2.7', tailwindcss: '3.4.19' } })
  const { elements } = await app.project.model()
  const [scroll, screen, box, words] = ['<ScrollView', '<Screen', '<View className', '<Text>Three'].map((one) => elements[at(app, one)])
  assert.deepEqual([scroll, screen, box, words].map(({ scrolls, lays }) => [scrolls, lays]), [[true, undefined], [true, undefined], [undefined, true], [undefined, undefined]])
  assert.deepEqual([box.tells?.toSorted(), scroll.tells], [['opacity', 'padding-top'], undefined])
  for (const el of [scroll, screen]) {
    for (const util of ['items-center', 'justify-center']) await assert.rejects(app.edit({ type: 'class', target: el.className.target, changes: { [`/${util.split('-')[0]}`]: util } }), /Прокрутке нельзя задать выравнивание/)
    await app.edit({ type: 'class', target: el.className.target, changes: { '/p': 'p-8' } })
  }
  await app.edit({ type: 'class', target: box.className.target, changes: { '/items': 'items-center' } })
  assert.match(inside(app), /<ScrollView className="p-8">.*\n<Screen className="p-8">.*\n<View className="p-1 items-center"/)
})

test('код с ошибкой не останавливает редактор, даже если в этом файле есть черновики', async () => {
  const code = `import { Text, View } from 'react-native'
import { colors } from './theme'

export default function App() {
  return (
    <View style={{ backgroundColor: colors.paper, borderColor: '#cccccc' }}>
      <Text>Кофе</Text>
    </View>
  )
}
`
  const { project, edit, put } = appWith({ 'App.tsx': code, 'theme.ts': "export const colors = { paper: '#ffffff' }\n" })
  const named = async () => { const { broken, colors } = await project.model(); return [broken.map(({ file }) => file), colors] }
  const names = ['colors.paper']
  assert.deepEqual(await named(), [[], names])
  await edit({ type: 'text', id: 'App.tsx:7:7', index: 0, value: 'Какао' })
  // Кто-то пишет в файле прямо сейчас.
  put('App.tsx', code.replace('return (', 'return (('))
  assert.deepEqual(await named(), [['App.tsx'], names])
  put('App.tsx', code)
  assert.deepEqual(await named(), [[], names])
  assert.match(project.current('App.tsx'), /Какао/)
})
