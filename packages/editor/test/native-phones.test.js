// What is changed in an app on React Native has to work on a phone as well. There a page ends with an error where a browser only shows something else, and a style counts that no browser has told of.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { phoneWith } from './phone.js'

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
/** The block that begins with this line of a file. */
const at = (files, file, words) => {
  const lines = files[file].split('\n')
  const line = lines.findIndex((one) => one.includes(words))
  return `${file}:${line + 1}:${lines[line].indexOf(words) + 1}`
}
/** The edit that the panel makes of it, and null where it makes none. */
async function wish(app, id, changes, { isAll = false, nth = 0 } = {}) {
  const shown = await app.show()
  const edit = shown.look(id, nth).read(isAll).editOf(changes, { name: 'Block', piece: '', id })
  if (edit) await app.edit(edit)
  return edit
}
/** A line of CSS of every element with these words, first in the browser and then on a phone. */
async function seen(app, words, name) {
  const { all, valueOf, saidOf } = await app.draw()
  return all.filter((one) => one.textContent === words && !one.children.length).map((one) => [valueOf(one, name), saidOf(one).phone.get(name)])
}

const THEME = `import { useColorScheme } from 'react-native'
const Colors = { light: { text: '#111111', card: '#eeeeee' }, dark: { text: '#ffffff', card: '#222222' } }
export function useTheme() {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light']
}
`

test('a new style goes to a table only where the block can have it from there', async () => {
  const bare = { 'App.tsx': page('<Text style={text}>One</Text>', `const { text } = StyleSheet.create({ text: { padding: 4 } })\n`) }
  let app = phoneWith(bare)
  // The names of such a table are all that the file knows of it.
  await wish(app, at(bare, 'App.tsx', '<Text'), { '/mt': 'mt-[11px]' })
  assert.deepEqual(await seen(app, 'One', 'margin-top'), [['11px', '11px']])
  assert.doesNotMatch(app.project.current('App.tsx'), /styles\./)

  const chosen = { 'App.tsx': `import { StyleSheet, Text, useColorScheme } from 'react-native'

const themes = {
  light: StyleSheet.create({ box: { padding: 4 } }),
  dark: StyleSheet.create({ box: { padding: 4 } }),
}
export default function App() {
  const styles = themes[useColorScheme()]
  return <Text style={styles.box}>One</Text>
}
` }
  app = phoneWith(chosen)
  // Of two tables only one is on the page, and nothing is written into the other without a word.
  await wish(app, at(chosen, 'App.tsx', '<Text'), { '/mt': 'mt-[11px]' })
  for (const scheme of ['light', 'dark']) {
    const { all, valueOf } = await app.draw(scheme)
    assert.equal(valueOf(all.find((one) => one.textContent === 'One'), 'margin-top'), '11px', scheme)
  }

  const apart = { 'App.tsx': `import { Card } from './Card'
export default function App() {
  return <Card />
}
`, 'Card.tsx': `import { StyleSheet, Text } from 'react-native'

export function Card() {
  return <Text>One</Text>
}
export default StyleSheet.create({ page: { padding: 4 } })
` }
  app = phoneWith(apart)
  // A table without a name cannot be asked for anything.
  await wish(app, at(apart, 'Card.tsx', '<Text'), { '/mt': 'mt-[11px]' })
  assert.deepEqual(await seen(app, 'One', 'margin-top'), [['11px', '11px']])
})

test('a colour that changes with the theme is asked for only in what is a component', async () => {
  const list = { 'App.tsx': `import { FlatList, Text, View } from 'react-native'
import { useTheme } from './useTheme'

const Row = ({ item }) => {
  return <Text>{item.name}</Text>
}
export default function App() {
  const theme = useTheme()
  return (
    <View style={{ backgroundColor: theme.card }}>
      <FlatList data={[{ name: 'One' }]} renderItem={Row} />
    </View>
  )
}
`, 'useTheme.js': THEME }
  let app = phoneWith(list)
  const shown = await app.show()
  // A list calls this one itself, again and again, and no hook may stand there.
  assert.deepEqual(shown.look(at(list, 'App.tsx', '<Text'), 0).colorsFor(false).filter((name) => name.startsWith('theme.')), [])

  const short = { 'App.tsx': `import { Text, View } from 'react-native'
import { useTheme } from './useTheme'

const Hello = () => { return <Text>Hi</Text> }
function Strict() {
  'use no memo'
  return <Text>Oh</Text>
}
const Card = () => {
  const theme = useTheme()
  return <View style={{ backgroundColor: theme.card }} />
}
export default () => <View><Hello /><Strict /><Card /></View>
`, 'useTheme.js': THEME }
  app = phoneWith(short)
  await wish(app, at(short, 'App.tsx', '<Text>Hi'), { '/color': 'text-theme.text' })
  await wish(app, at(short, 'App.tsx', '<Text>Oh'), { '/color': 'text-theme.text' })
  const code = app.project.current('App.tsx')
  assert.match(code, /const Hello = \(\) => \{ const theme = useTheme\(\); return <Text style=\{\{ color: theme\.text \}\}>Hi<\/Text> \}/)
  // A word to the compiler is one only as the very first thing there.
  assert.match(code, /function Strict\(\) \{\n {2}'use no memo'\n {2}const theme = useTheme\(\)\n/)
  for (const words of ['Hi', 'Oh']) assert.deepEqual(await seen(app, words, 'color'), [['#111111', '#111111']], words)
})

test('no file is asked for something that asks for it in its turn', async () => {
  const files = { 'App.tsx': `import { Text, View } from 'react-native'
import { Card, colors } from './ui'

export default function App() {
  return (
    <View>
      <Text style={{ color: colors.primary }}>One</Text>
      <Card />
    </View>
  )
}
`, 'ui/index.ts': `export { Card } from './Card'
export { colors } from './colors'
`, 'ui/colors.ts': `export const colors = { primary: '#3b5bdb' }
`, 'ui/Card.tsx': `import { StyleSheet, Text } from 'react-native'

export function Card() {
  return <Text style={styles.card}>Two</Text>
}
const styles = StyleSheet.create({ card: { padding: 8 } })
` }
  const app = phoneWith(files)
  await wish(app, at(files, 'ui/Card.tsx', '<Text'), { '/color': 'text-colors.primary' })
  assert.doesNotMatch(app.project.current('ui/Card.tsx'), /from '\.(\/index)?'|from '\.\.\/ui'/)
  assert.deepEqual(await seen(app, 'Two', 'color'), [['#3b5bdb', '#3b5bdb']])
})

test('a copy of a block has a look of its own from then on', async () => {
  const files = { 'App.tsx': page('<Text>One</Text>', '', 'Text, View') }
  const app = phoneWith(files)
  const id = at(files, 'App.tsx', '<Text')
  await wish(app, id, { '/fontSize': 'text-[19px]' })
  await app.edit({ type: 'duplicate', id, name: 'Text' })
  await wish(app, id, { '/fontSize': 'text-[30px]' })
  assert.deepEqual(await seen(app, 'One', 'font-size'), [['30px', '30px'], ['19px', '19px']])
})

test('a style that the code uses in yet another way is not that of one block', async () => {
  const files = { 'App.tsx': page(`<Text style={styles.card}>One</Text>
<Text style={{ ...styles.card, margin: 3 }}>Two</Text>`, `const styles = StyleSheet.create({
  card: { padding: 4 },
})
`) }
  const app = phoneWith(files)
  await wish(app, at(files, 'App.tsx', '<Text style={styles'), { '/p': 'p-[11px]' })
  assert.deepEqual(await seen(app, 'One', 'padding-top'), [['11px', '11px']])
  assert.deepEqual(await seen(app, 'Two', 'padding-top'), [['4px', '4px']])
})

test('a table that other files see is that of one block only as long as no one else asks for it', async () => {
  const card = (rest) => ({ 'App.tsx': `import { StyleSheet, View } from 'react-native'
${rest ? "import { Side } from './Side'\n" : ''}
export default function App() {
  return <View><View style={styles.card} />${rest ? '<Side />' : ''}</View>
}
export const styles = StyleSheet.create({
  card: { padding: 4 },
})
`, ...(rest && { 'Side.tsx': `import { View } from 'react-native'\nimport { styles } from './App'\n\nexport const Side = () => ${rest}\n` }) })
  const written = async (rest) => { const files = card(rest); const app = phoneWith(files); await wish(app, at(files, 'App.tsx', '<View style'), { '/p': 'p-[11px]' }); return app.project.current('App.tsx') }
  assert.match(await written(''), /<View style=\{styles\.card\} \/>[\s\S]* card: \{ padding: 11 \},/)
  for (const rest of ['<View style={styles.card} />', '<View style={{ ...styles.card, margin: 1 }} />', '<View hitSlop={styles.card.padding} />']) assert.match(await written(rest), / card: \{ padding: 4 \},/, rest)
})

test('a style that has gone leaves its name to nobody who comes before it goes', async () => {
  const files = { 'App.tsx': page(`<Text style={styles.text}>One</Text>
<Text>Two</Text>`, `
const styles = StyleSheet.create({
  text: { color: 'red' },
})
`) }
  const app = phoneWith(files)
  await wish(app, at(files, 'App.tsx', '<Text style'), { '/color': null })
  await wish(app, at(files, 'App.tsx', '<Text>Two'), { '/fontSize': 'text-[19px]' })
  assert.deepEqual(await seen(app, 'One', 'font-size'), [['14px', undefined]])
  assert.deepEqual(await seen(app, 'Two', 'font-size'), [['19px', '19px']])
})

test('what one copy of a component says by another name than "style" stays with it', async () => {
  const files = { 'App.tsx': `import { StyleSheet, Text, View } from 'react-native'

const Card = ({ title, containerStyle }) => <Text style={[styles.card, containerStyle]}>{title}</Text>
export default function App() {
  return (
    <View>
      <Card title="One" containerStyle={{ padding: 20 }} />
      <Card title="Two" />
    </View>
  )
}
const styles = StyleSheet.create({ card: { padding: 4 } })
` }
  const app = phoneWith(files)
  await wish(app, at(files, 'App.tsx', '<Text style'), { '/p': 'p-[11px]' })
  assert.deepEqual(await seen(app, 'One', 'padding-top'), [['20px', '20px']])
  assert.deepEqual(await seen(app, 'Two', 'padding-top'), [['11px', '11px']])
})

test('a style that the code picks one of several is given another one behind it', async () => {
  const sheet = `const styles = StyleSheet.create({
  a: { backgroundColor: 'red' },
  b: { backgroundColor: 'blue' },
})
`
  const picked = { 'App.tsx': page(`<Text style={on ? styles.a : styles.b}>One</Text>
<Text style={on ? styles.a : styles.b}>Two</Text>
<Text style={[(on && styles.b)]}>Three</Text>`, `const on = true
${sheet}`) }
  const app = phoneWith(picked)
  await wish(app, at(picked, 'App.tsx', '<Text style={on ? styles.a : styles.b}>One'), { '/bg': 'bg-[#040506]' })
  await wish(app, at(picked, 'App.tsx', '<Text style={[(on'), { '/p': 'p-[11px]' })
  assert.deepEqual(await seen(app, 'One', 'background-color'), [['#040506', '#040506']])
  assert.deepEqual(await seen(app, 'Two', 'background-color'), [['red', 'red']])
  assert.deepEqual(await seen(app, 'Three', 'padding-top'), [['11px', '11px']])

  const pressed = { 'App.tsx': page(`<Pressable style={({ pressed }) => (pressed ? styles.b : styles.a)} />
<Pressable style={({ pressed }) => (pressed ? styles.b : styles.a)} />`, sheet, 'Pressable, StyleSheet, View') }
  const touched = phoneWith(pressed)
  await wish(touched, at(pressed, 'App.tsx', '<Pressable'), { '/bg': 'bg-[#040506]' })
  const { all, valueOf } = await touched.draw()
  assert.deepEqual(all.slice(1).map((one) => valueOf(one, 'background-color')), ['#040506', 'red'])
})

test('a size goes by a name only where that is a name for such a size', async () => {
  const files = { 'App.tsx': page('<View style={styles.card} />', `const SIZES = { base: 8, radius: 12, padding: 24, h1: 30, h2: 19, h3: 11, h4: 7 }
const styles = StyleSheet.create({
  card: { padding: SIZES.padding, borderRadius: SIZES.radius },
})
`) }
  const app = phoneWith(files)
  const id = at(files, 'App.tsx', '<View style')
  await wish(app, id, { '/p': 'p-[11px]' })
  await wish(app, id, { '/radius': 'rounded-[7px]' })
  assert.match(app.project.current('App.tsx'), /card: \{ padding: 11, borderRadius: 7 \}/)
})

test('a table keeps its remarks and the ends of its lines', async () => {
  const files = { 'App.tsx': `import { StyleSheet, View } from 'react-native'

export default function App() {
  return <View />
}
const styles = StyleSheet.create({
  b: { margin: 2 } // the last
})
` }
  let app = phoneWith(files)
  await wish(app, 'App.tsx:4:10', { '/bg': 'bg-[#040506]' })
  assert.match(app.project.current('App.tsx'), /\n {2}b: \{ margin: 2 \}, \/\/ the last\n {2}\w+: \{ backgroundColor: '#040506' \}\n\}\)/)
  app = phoneWith({ 'App.tsx': files['App.tsx'].replaceAll('\n', '\r\n') })
  await wish(app, 'App.tsx:4:10', { '/bg': 'bg-[#040506]' })
  assert.doesNotMatch(app.project.current('App.tsx'), /\r\r|[^\r]\n/)
})

test('what scrolls is never told how its content is laid out', async () => {
  const files = { 'App.tsx': `import { ScrollView, Text, View } from 'react-native'

const Screen = ({ style, children }) => <ScrollView style={style}>{children}</ScrollView>

export default function App() {
  return (
    <View>
      <Screen style={{ padding: 8 }}>
        <Text>One</Text>
      </Screen>
      <ScrollView style={{ padding: 8 }}><Text>Two</Text></ScrollView>
      <View style={{ padding: 8 }}><Text>Three</Text></View>
    </View>
  )
}
` }
  const app = phoneWith(files)
  const shown = await app.show()
  for (const [words, isThere] of [['<Screen', false], ['<ScrollView style={{', false], ['<View style', true]]) {
    const id = at(files, 'App.tsx', words)
    const look = shown.look(id, 0).read(false)
    for (const [property, util] of [['items', 'items-center'], ['justify', 'justify-center']]) {
      const edit = look.editOf({ [`/${property}`]: util }, { name: 'Block', piece: '', id })
      // A tag of a component is not one that scrolls by its name, but what it puts on the page is.
      assert.equal(Boolean(edit), words !== '<Screen', `${words} ${property}`)
      if (!edit) continue
      await app.edit(edit)
      // What is in `ScrollView` lies in a box of its own, and that one may be told.
      const line = app.project.current('App.tsx').split('\n').find((line) => line.includes(isThere ? 'Three' : 'Two'))
      assert.match(line, isThere ? /<View style=\{\{ padding: 8, (alignItems|justifyContent): 'center' \}\}>/ : /<ScrollView contentContainerStyle=\{\{ (alignItems|justifyContent): 'center' \}\} style=\{\{ padding: 8 \}\}>/)
      app.clear()
    }
  }
})

test('a shadow is one thing, whatever names it is said by', async () => {
  const files = { 'App.tsx': page(`<View style={styles.card} />
<View style={styles.plain} />`, `const styles = StyleSheet.create({
  card: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  plain: { padding: 4 },
})
`) }
  const app = phoneWith(files)
  const shown = await app.show()
  const id = at(files, 'App.tsx', '<View style={styles.card')
  const look = shown.look(id, 0).read(false)
  // Each of its names alone is no shadow.
  assert.doesNotMatch(look.slot.classes, /shadow-\S+ .*shadow-/)
  await wish(app, id, { '/shadow': 'shadow-md' })
  const code = app.project.current('App.tsx')
  assert.match(code, /card: \{ boxShadow: '[^']+' \}/)
})

test('what gives its place to another block gets one object for a style', async () => {
  const files = { 'App.tsx': `import { Link } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'

const Button = ({ style, title }) => <Text style={[styles.button, style]}>{title}</Text>
export default function App() {
  return (
    <View>
      <Link href="/a" asChild><Text style={styles.link}>One</Text></Link>
      <Link href="/b" asChild><Button title="Two" style={styles.link} /></Link>
    </View>
  )
}
const styles = StyleSheet.create({ button: { padding: 4 }, link: { margin: 2 } })
` }
  const app = phoneWith(files)
  await wish(app, at(files, 'App.tsx', '<Text style={styles.link'), { '/p': 'p-[11px]' })
  assert.deepEqual(await seen(app, 'One', 'padding-top'), [['11px', '11px']])
  await wish(app, at(files, 'App.tsx', '<Button title'), { '/p': 'p-[13px]' })
  assert.deepEqual(await seen(app, 'Two', 'padding-top'), [['13px', '13px']])
  assert.deepEqual(await seen(app, 'Two', 'margin-top'), [['2px', '2px']])
  // A list there would be laid over as if it was an object, and nothing would be left of it.
  assert.doesNotMatch(app.project.current('App.tsx'), /asChild><\w+[^>]* style=\{\[/)
})

test('a share of the room is said in the words of a phone', async () => {
  for (const [util, grow, shrink, basis] of [['flex-none', '0', '0', 'auto'], ['flex-auto', '1', '1', 'auto'], ['flex-1', '1', '1', '0%']]) {
    const files = { 'App.tsx': page('<View style={{ padding: 8 }} />') }
    const app = phoneWith(files)
    await wish(app, at(files, 'App.tsx', '<View style'), { '/stretch': util })
    const { all, saidOf } = await app.draw()
    const said = saidOf(all.find((one) => saidOf(one).phone.get('padding-top') === '8px')).phone
    assert.deepEqual([said.get('flex-grow'), said.get('flex-shrink'), said.get('flex-basis') ?? 'auto'], [grow, shrink, basis], util)
  }
})

test('what a style takes from another one can be taken back as well', async () => {
  const sheet = `const base = { padding: 8, opacity: 0.5 }
const styles = StyleSheet.create({ a: { ...base, margin: 4 } })
`
  const files = { 'App.tsx': page('<View style={styles.a} />', sheet) }
  const app = phoneWith(files)
  const id = at(files, 'App.tsx', '<View style')
  await wish(app, id, { '/p': null })
  assert.match(app.project.current('App.tsx'), /a: \{ \.\.\.base, margin: 4, padding: undefined \}/)
  assert.equal((await app.show()).look(id, 0).read(false).slot.classes, 'opacity-50 m-1')
  // And a value that comes later takes the place of that.
  app.put('App.tsx', app.project.current('App.tsx'))
  app.clear()
  await wish(app, id, { '/p': 'p-3' })
  assert.match(app.project.current('App.tsx'), /a: \{ \.\.\.base, margin: 4, padding: 12 \}/)
  // Where the other style has a name for more sides as well, this one cannot be taken out of it.
  const sides = { 'App.tsx': page('<View style={{ ...base, margin: 4 }} />', `const base = { padding: 8, paddingTop: 12 }\n`) }
  assert.equal(await wish(phoneWith(sides), at(sides, 'App.tsx', '<View style'), { '/pt': null }), null)
})

test('the kind of a border is one for all sides there', async () => {
  const files = { 'App.tsx': page('<View style={{ borderLeftWidth: 1 }} />') }
  const app = phoneWith(files)
  await wish(app, at(files, 'App.tsx', '<View style'), { '/borderStyle': 'border-dashed' })
  assert.match(app.project.current('App.tsx'), /style=\{\{ borderLeftWidth: 1, borderStyle: 'dashed' \}\}/)
})

test('round corners of a box with a picture behind it cut that off', async () => {
  const files = { 'App.tsx': page(`<ImageBackground source={{ uri: 'https://example.com/a.png' }} style={{ padding: 8 }} />`, '', 'ImageBackground, View') }
  const app = phoneWith(files)
  const id = at(files, 'App.tsx', '<ImageBackground')
  const shown = await app.show()
  const look = shown.look(id, 0).read(false)
  assert.equal(look.tryOn({ borderTopLeftRadius: '8px' }, null).look.overflow, 'hidden')
  await wish(app, id, { '/radius': 'rounded-lg' })
  assert.match(app.project.current('App.tsx'), /style=\{\{ padding: 8, borderRadius: 8, overflow: 'hidden' \}\}/)
  await wish(app, id, { '/radius': null })
  assert.doesNotMatch(app.project.current('App.tsx'), /borderRadius/)
})
