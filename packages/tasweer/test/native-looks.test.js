// Как выглядят блоки приложения на React Native: где это сказано в коде, и куда пишется другой вид.
import assert from 'node:assert/strict'
import test from 'node:test'
import { looksFor } from '../src/native/looks.js'
import { signLooks } from '../src/native/places.js'
import { preview } from '../src/draft.js'
import { appWith } from './phone.js'

const CARD = `import { Link } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

export function Card({ title, tone, style }) {
  return (
    <View style={[styles.card, tone && styles.loud, style]}>
      <Text style={[styles.title, { color: tone ? 'red' : 'black' }]}>{title}</Text>
      <Text style={{ fontSize: 12 }}>Мелко</Text>
      <Text>Просто</Text>
    </View>
  )
}

export default function Page() {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card title="Кофе" style={{ margin: 8 }} />
      <Link href="/tea" asChild>
        <Text style={styles.title}>Чай</Text>
      </Link>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { padding: 16 },
  card: {
    padding: 12, // как у списка
    borderRadius: 8,
  },
  title: { fontSize: 18 },
  loud: { backgroundColor: 'gold' },
})
`
/** Что правка говорит о виде: строки CSS и места для них, лучшее первым. */
const look = (id, css, ...ways) => ({ type: 'piece', name: 'Проба', piece: '', id, changes: { '/x': { css, util: null, ways: ways.map((way) => ({ to: 'look', ...way })) } } })
const styleOf = (of, file = 'App.tsx') => ({ file, of: `styles.${of}` })
/** Новый стиль в теге блока. */
const fresh = (id, more = {}) => ({ id, prop: 'style', ...more })

/** Стили каждого тега одной строкой: `?` у тех, что код надевает не всегда. */
async function worn(app) {
  const { tags } = await looksFor(app.project)
  const short = (key) => key.replace(/^.*?#styles\./, '').replace(/^.*\/(\w+)\/(\d+)$/, '$1/$2')
  return Object.fromEntries(Object.entries(tags).map(([id, all]) => [id, Object.entries(all).map(([prop, { own, maybe = [], of = [], isGiven, isCode }]) => `${prop}: ${[...own.map((key) => short(key) + (maybe.includes(key) ? '?' : '')), ...of.map((key) => `${key.replace(/^.*#/, '')}[]`), isGiven && 'from outside', isCode && 'code'].filter(Boolean).join(' ')}`.trim()).join('; ')]))
}

test('редактору сказано, какие стили есть в коде и какие блоки их носят', async () => {
  const app = appWith({ 'App.tsx': CARD })
  const { places, takes } = await looksFor(app.project)
  assert.deepEqual(await worn(app), {
    'App.tsx:6:5': 'style: card loud? from outside',
    'App.tsx:7:7': 'style: title style/0',
    'App.tsx:8:7': 'style: style/0',
    'App.tsx:9:7': 'style:',
    'App.tsx:16:5': 'contentContainerStyle: page; style:',
    'App.tsx:17:7': 'style: style/0',
    'App.tsx:18:7': 'style:',
    'App.tsx:19:9': 'style: title',
  })
  assert.deepEqual(places['App.tsx#styles.title'], { file: 'App.tsx', of: 'styles.title', says: { fontSize: 1 }, by: ['App.tsx:7:7', 'App.tsx:19:9'], isMade: true })
  // Цвет выбирает код: его не переписать.
  assert.deepEqual(places['App.tsx:7:7/style/0'], { id: 'App.tsx:7:7', prop: 'style', nth: 0, says: { color: 0 }, by: ['App.tsx:7:7'] })
  assert.deepEqual(takes, ['App.tsx#Card'])
})

test('про блок внутри ссылки, которая отдаёт ему своё место, сказано, чей вид сверху', async () => {
  const app = appWith({ 'App.tsx': `import { Link } from 'expo-router'
import { Pressable, StyleSheet, Text } from 'react-native'

export function Go({ href, style }) {
  return (
    <Link href={href} asChild>
      <Pressable style={StyleSheet.flatten([styles.go, style])} />
    </Link>
  )
}
export default function Page() {
  return (
    <Link href="/tea" asChild>
      <Pressable style={({ pressed }) => pressed && styles.go}><Text>Чай</Text></Pressable>
    </Link>
  )
}
const styles = StyleSheet.create({ go: { padding: 8 } })
` })
  const { tags, takes } = await looksFor(app.project)
  assert.deepEqual(tags['App.tsx:7:7'].style, { own: ['App.tsx#styles.go'], isGiven: true, isOver: true })
  // Стиль, который считает функция, до такого места не доходит: вид там только у ссылки.
  assert.deepEqual([tags['App.tsx:13:5'].style, tags['App.tsx:14:7'].style], [{ own: [] }, { own: [], isLost: true, isOver: true }])
  assert.deepEqual(takes, ['App.tsx#Go'], 'вид снаружи получает тот, кто стоит на месте ссылки')
})

test('другой вид пишется в стиль, который в коде уже есть', async () => {
  const app = appWith({ 'App.tsx': CARD })
  await app.edit(look('App.tsx:7:7', { 'font-size': '20px' }, styleOf('title')))
  assert.equal(app.diff('App.tsx'), '- title: { fontSize: 18 },\n+ title: { fontSize: 20 },')
  await app.edit(look('App.tsx:6:5', { 'padding-left': '24px', 'padding-right': '24px' }, styleOf('card')))
  await app.edit(look('App.tsx:8:7', { 'font-size': '13px', color: '#333333' }, { id: 'App.tsx:8:7', prop: 'style', nth: 0 }))
  assert.equal(
    app.diff('App.tsx'),
    `- <Text style={{ fontSize: 12 }}>Мелко</Text>
+ <Text style={{ fontSize: 13, color: '#333333' }}>Мелко</Text>
+ paddingHorizontal: 24,
- title: { fontSize: 18 },
+ title: { fontSize: 20 },`
  )
})

test('новый стиль блока встаёт за его собственными и перед тем, что код надевает на время или что дано снаружи', async () => {
  const add = async (id, more) => { const app = appWith({ 'App.tsx': CARD }); await app.edit(look(id, { 'background-color': '#ffffff' }, fresh(id, more))); return app.diff('App.tsx') }
  const entry = (name) => `+ ${name}: { backgroundColor: '#ffffff' },`
  assert.equal(await add('App.tsx:9:7'), `- <Text>Просто</Text>\n+ <Text style={styles.text}>Просто</Text>\n${entry('text')}`)
  assert.equal(await add('App.tsx:9:7', { isInTag: true }), "- <Text>Просто</Text>\n+ <Text style={{ backgroundColor: '#ffffff' }}>Просто</Text>")
  assert.equal(await add('App.tsx:6:5'), `- <View style={[styles.card, tone && styles.loud, style]}>\n+ <View style={[styles.card, styles.box, tone && styles.loud, style]}>\n${entry('box')}`)
  // Когда код красит блок в другой цвет, виден должен быть всё равно новый.
  assert.equal(await add('App.tsx:6:5', { isLast: true }), `- <View style={[styles.card, tone && styles.loud, style]}>\n+ <View style={[styles.card, tone && styles.loud, styles.box, style]}>\n${entry('box')}`)
  // Ссылка отдаёт блоку своё место и кладёт свой вид поверх: список ей не подойдёт.
  assert.equal(await add('App.tsx:19:9'), `- <Text style={styles.title}>Чай</Text>\n+ <Text style={StyleSheet.flatten([styles.title, styles.text])}>Чай</Text>\n${entry('text')}`)
  assert.equal(await add('App.tsx:17:7'), `- <Card title="Кофе" style={{ margin: 8 }} />\n+ <Card title="Кофе" style={[{ margin: 8 }, styles.pageCard]} />\n${entry('pageCard')}`)
})

test('стиль, в котором ничего не осталось, уходит вместе со своим именем', async () => {
  const app = appWith({ 'App.tsx': CARD.replace('<Text>Просто', '<Text style={styles.plain}>Просто').replace("  loud: {", "  plain: { opacity: 0.5 },\n  loud: {") })
  await app.edit(look('App.tsx:9:7', { opacity: null }, styleOf('plain')))
  assert.equal(app.diff('App.tsx'), '- <Text style={styles.plain}>Просто</Text>\n+ <Text>Просто</Text>\n- plain: { opacity: 0.5 },')
  await app.edit(look('App.tsx:8:7', { 'font-size': null }, { id: 'App.tsx:8:7', prop: 'style', nth: 0 }))
  assert.match(app.project.current('App.tsx'), /<Text>Мелко<\/Text>/)
  // Слова о строке уходят с ней, остальные остаются.
  await app.edit(look('App.tsx:6:5', { 'padding-top': null, 'padding-right': null, 'padding-bottom': null, 'padding-left': null }, styleOf('card')))
  assert.match(app.project.current('App.tsx'), /card: \{\n {4}borderRadius: 8,\n {2}\}/)
})

test('размеры называются так, как их называет проект', async () => {
  const theme = 'export const Spacing = { one: 4, two: 8, three: 16, four: 24 } as const\n'
  const code = `import { StyleSheet, View } from 'react-native'
import { Spacing } from './theme'

export default function Page() {
  return <View style={styles.page}><View style={styles.row} /></View>
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.two },
  row: { width: 40 },
})
`
  const app = appWith({ 'App.tsx': code, 'theme.ts': theme })
  const all = (value) => ({ 'padding-top': value, 'padding-right': value, 'padding-bottom': value, 'padding-left': value })
  await app.edit(look('App.tsx:5:10', all('24px'), styleOf('page')))
  assert.equal(app.diff('App.tsx'), '- page: { padding: Spacing.three, gap: Spacing.two },\n+ page: { padding: Spacing.four, gap: Spacing.two },')
  await app.edit(look('App.tsx:5:36', { 'margin-top': '8px' }, styleOf('row')))
  assert.match(app.diff('App.tsx'), /\+ row: \{ width: 40, marginTop: Spacing\.two \}/)
  // Чего среди размеров нет, пишется числом.
  await app.edit(look('App.tsx:5:10', all('20px'), styleOf('page')))
  assert.match(app.diff('App.tsx'), /padding: 20, gap/)
})

test('одно слово вместо имени и значения меняется так же', async () => {
  const code = `import { View } from 'react-native'

export function Box({ style }) {
  const backgroundColor = useTone()
  return <View style={[{ backgroundColor, flex: 1 }, style]} />
}
`
  const app = appWith({ 'Box.tsx': code })
  await app.edit(look('Box.tsx:5:10', { 'background-color': '#ffffff' }, { id: 'Box.tsx:5:10', prop: 'style', nth: 0 }))
  assert.equal(app.diff('Box.tsx'), "- return <View style={[{ backgroundColor, flex: 1 }, style]} />\n+ return <View style={[{ backgroundColor: '#ffffff', flex: 1 }, style]} />")
})

test('то, чего на телефоне нет или что считает код, не пишется, и берётся следующее место', async () => {
  const app = appWith({ 'App.tsx': CARD })
  const color = { id: 'App.tsx:7:7', prop: 'style', nth: 0 }
  await assert.rejects(app.edit(look('App.tsx:7:7', { color: '#ffffff' }, color)))
  assert.equal(app.diff('App.tsx'), '')
  await app.edit(look('App.tsx:7:7', { color: '#ffffff' }, color, fresh('App.tsx:7:7', { isInTag: true })))
  assert.match(app.diff('App.tsx'), /style=\{\[styles\.title, \{ color: tone \? 'red' : 'black' \}, \{ color: '#ffffff' \}\]\}/)
  app.clear()
  await assert.rejects(app.edit(look('App.tsx:6:5', { 'padding-top': '2rem' }, styleOf('card'))))
  // Прокрутка раскладывает содержимое во внутренней коробке, а своему стилю такого не простит.
  await assert.rejects(app.edit(look('App.tsx:16:5', { 'align-items': 'center' }, fresh('App.tsx:16:5'))))
  await app.edit(look('App.tsx:16:5', { 'align-items': 'center' }, styleOf('page')))
  assert.match(app.diff('App.tsx'), /\+ page: \{ padding: 16, alignItems: 'center' \}/)
})

test('строка, которую рядом называют по имени, тоже говорится своим именем', async () => {
  const app = appWith({ 'App.tsx': CARD })
  await app.edit(look('App.tsx:9:7', { 'padding-top': '4px', 'padding-right': '4px', 'padding-bottom': '4px', 'padding-left': '4px' }, fresh('App.tsx:9:7', { isInTag: true, exact: ['padding-left'] })))
  assert.match(app.diff('App.tsx'), /<Text style=\{\{ padding: 4, paddingLeft: 4 \}\}>/)
})

test('стили находятся и за пределами тега: в другом файле, в теме, в функции', async () => {
  const app = appWith({
    'App.tsx': `import { Platform, StyleSheet, Text, View } from 'react-native'
import { shared } from './shared'
import { makeStyles } from './kit'

const box = { padding: 4 }
const useStyles = makeStyles((theme) => ({ hero: { color: theme.text }, side: { margin: 2 } }))

export default function Page({ kind, on }) {
  const own = useStyles()
  const title = [styles.title, on ? styles.on : null]
  return (
    <View style={[shared.page, box]}>
      <Text style={own.hero}>1</Text>
      <Text style={title}>2</Text>
      <Text style={styles[kind]}>3</Text>
      <Text style={Platform.select({ web: styles.on, default: styles.title })}>4</Text>
      <Text style={({ pressed }) => [styles.title, pressed && styles.on]}>5</Text>
      <Text style={paint(kind)}>6</Text>
    </View>
  )
}

const styles = StyleSheet.create({ title: { fontSize: 18 }, on: { opacity: 1 } })
`,
    'shared.ts': "import { StyleSheet } from 'react-native'\n\nexport const shared = StyleSheet.create({ page: { flex: 1 } })\n",
  })
  const { tags } = await looksFor(app.project)
  const own = Object.fromEntries(Object.entries(tags).map(([id, { style }]) => [id.replace('App.tsx:', ''), style]))
  assert.deepEqual(own['12:5'], { own: ['shared.ts#shared.page', 'App.tsx#box'] })
  assert.deepEqual(own['13:7'].own, ['App.tsx#useStyles.hero'])
  assert.deepEqual(own['14:7'], { own: ['App.tsx#styles.title', 'App.tsx#styles.on'], maybe: ['App.tsx#styles.on'] })
  assert.deepEqual(own['15:7'], { own: [], of: ['App.tsx#styles'] })
  assert.deepEqual(own['16:7'], { own: ['App.tsx#styles.on'] })
  assert.deepEqual(own['17:7'], { own: ['App.tsx#styles.title', 'App.tsx#styles.on'], maybe: ['App.tsx#styles.on'] })
  assert.deepEqual(own['18:7'], { own: [], isCode: true })
  await app.edit(look('App.tsx:12:5', { flex: '2 1 0%' }, { file: 'shared.ts', of: 'shared.page' }))
  assert.match(app.diff('shared.ts'), /page: \{ flex: 2 \}/)
})

test('компонент, который отдаёт свой стиль дальше, берёт его и через другой компонент', async () => {
  const app = appWith({
    'parts.tsx': `import { Text, View } from 'react-native'

export function Box({ style, ...rest }) { return <View style={[{ padding: 4 }, style]} {...rest} /> }
export function Plain(props) { return <View {...props} /> }
export function Outer(props) { return <Plain {...props} /> }
export function Own(props) { return <View {...props} style={{ padding: 4 }} /> }
export function Deaf({ title }) { return <Text>{title}</Text> }
`,
  })
  assert.deepEqual((await looksFor(app.project)).takes.toSorted(), ['parts.tsx#Box', 'parts.tsx#Outer', 'parts.tsx#Plain'])
})

test('страница узнаёт свои стили по знакам, и ни одна строка кода с ними не сдвигается', () => {
  const app = appWith({ 'App.tsx': CARD })
  const mod = app.project.read('App.tsx')
  const { code } = preview(mod, null, (s) => signLooks(s, mod))
  const lines = code.split('\n')
  assert.match(code, /const styles = __tsvLook\("App\.tsx#styles", StyleSheet\.create\(\{/)
  assert.match(lines[6], /\[styles\.title, __tsvLook\("App\.tsx:7:7\/style\/0", \{ color: tone \? 'red' : 'black' \}\)\]/)
  assert.match(lines.at(-1), /^function __tsvLook\(/)
  const was = CARD.split('\n')
  for (const [i, line] of was.entries()) if (/^\s*(padding|borderRadius|page|title|loud)\b/.test(line)) assert.equal(lines[i], line)
  // Файлу без стилей знаки не нужны.
  app.put('plain.tsx', "import { View } from 'react-native'\n\nexport const Plain = () => <View />\n")
  const plain = app.project.read('plain.tsx')
  assert.doesNotMatch(preview(plain, null, (s) => signLooks(s, plain)).code, /__tsvLook/)
})
