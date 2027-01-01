// Цвета приложения на React Native: где код их держит, как называет и что пишется, когда блок или всё приложение получает другой.
import assert from 'node:assert/strict'
import test from 'node:test'
import { looksFor } from '../src/native/looks.js'
import { appWith } from './phone.js'

/** Блок получает цвет по имени. Лучшее место первым, последним новый стиль: в таблице файла, а где цвета темы там не назвать, прямо в теге. */
const paint = (id, color, ...ways) => ({
  type: 'piece', name: 'Проба', piece: '', id,
  changes: { '/bg': { css: { 'background-color': '' }, color, util: null, ways: [...ways, { id, prop: 'style' }, { id, prop: 'style', isInTag: true }].map((way) => ({ to: 'look', ...way })) } },
})
const styleOf = (of, file) => ({ file, of: `styles.${of}` })
/** Что стоит в файле после правки, а после неё всё как было. */
async function after(app, file, ...edits) {
  for (const edit of edits) await app.edit(edit)
  const diff = app.diff(file)
  app.clear()
  return diff
}
/** Цвета, которые редактор предлагает, и чему они равны. */
const offered = async ({ project }) => { const { colors, colorValues } = await project.model(); return Object.fromEntries(colors.map((name) => [name, colorValues[name]])) }
/** Панель «Цвета»: темы, цвета с их значениями в каждой из них и палитра. */
async function panel({ project }) {
  const { skin } = await project.model()
  const told = ({ color, of }) => (of ? `${color} из ${of}` : color)
  return { themes: skin.themes.map(({ name }) => name), colors: Object.fromEntries(skin.colors.map(({ name, values }) => [name, Object.values(values).map(told).join(' / ')])), raw: skin.raw.map(({ name }) => name) }
}
/** Другой цвет для всего приложения: строка его темы или палитры. */
async function everywhere(app, name, theme, value) {
  const { skin } = await app.project.model()
  const [place] = skin.raw.filter((one) => one.name === name).concat(skin.colors.find((one) => one.name === name)?.values[theme].at ?? [])
  return { type: 'token', file: place.file, way: place.way, value, name }
}

const ONE = {
  'constants/theme.js': `const COLORS = {
  primary: "#312651",
  gray: "#83829A",
  "light-gray": "#FAFAFC",
};
const SIZES = { small: 12, large: 20 };
export { COLORS, SIZES };
`,
  'constants/index.js': `export { COLORS, SIZES } from './theme';\n`,
  'app/index.jsx': `import { StyleSheet, Text, View } from 'react-native';
import { COLORS, SIZES } from '../constants';

export default function Home() {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Дом</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: COLORS['light-gray'], padding: SIZES.small },
  title: { color: COLORS.primary },
});
`,
  'app/other.jsx': `import { StyleSheet, Text, View } from 'react-native';

export default function Other() {
  return (
    <View style={styles.box}>
      <Text>Другое</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#123456' },
});
`,
}

test('один список цветов: редактор знает их по именам, и в код попадает имя', async () => {
  const app = appWith(ONE)
  assert.deepEqual(await offered(app), { 'COLORS.primary': '#312651', 'COLORS.gray': '#83829A', 'COLORS.light-gray': '#FAFAFC' })
  const { places } = await looksFor(app.project)
  assert.deepEqual(places['app/index.jsx#styles.box'].paints, { backgroundColor: 'COLORS.light-gray' })
  assert.deepEqual(places['app/index.jsx#styles.title'].paints, { color: 'COLORS.primary' })
  assert.equal(places['app/other.jsx#styles.box'].paints, undefined)
  // Цвет, которого среди них нет, стоит мимо. Пока у приложения нет своих цветов, мимо не стоит ни один.
  assert.deepEqual([places['app/other.jsx#styles.box'].plain, places['app/index.jsx#styles.box'].plain], [{ backgroundColor: '#123456' }, undefined])
  const bare = { 'app/other.jsx': ONE['app/other.jsx'] }
  assert.equal((await looksFor(appWith(bare).project)).places['app/other.jsx#styles.box'].plain, undefined)
  const box = 'app/index.jsx:6:5'
  assert.equal(await after(app, 'app/index.jsx', paint(box, 'COLORS.gray', styleOf('box', 'app/index.jsx'))), `- box: { backgroundColor: COLORS['light-gray'], padding: SIZES.small },\n+ box: { backgroundColor: COLORS.gray, padding: SIZES.small },`)
  assert.equal(await after(app, 'app/index.jsx', paint(box, 'COLORS.light-gray', styleOf('title', 'app/index.jsx'))), `- title: { color: COLORS.primary },\n+ title: { color: COLORS.primary, backgroundColor: COLORS['light-gray'] },`)
})

test('где цвета ещё не взяты, файл берёт их так же, как другие', async () => {
  const app = appWith(ONE)
  const box = 'app/other.jsx:5:5'
  assert.equal(await after(app, 'app/other.jsx', paint(box, 'COLORS.primary', styleOf('box', 'app/other.jsx'))), `+ import { COLORS } from '../constants';\n- box: { backgroundColor: '#123456' },\n+ box: { backgroundColor: COLORS.primary },`)
  assert.equal(
    await after(app, 'app/other.jsx', paint('app/other.jsx:6:7', 'COLORS.gray')),
    `+ import { COLORS } from '../constants';\n- <Text>Другое</Text>\n+ <Text style={styles.text}>Другое</Text>\n+ text: { backgroundColor: COLORS.gray },`
  )
  // Обычный цвет пишется как есть, даже если такой же есть под именем.
  const plain = { ...paint(box, undefined, styleOf('box', 'app/other.jsx')) }
  plain.changes['/bg'] = { ...plain.changes['/bg'], css: { 'background-color': '#312651' } }
  delete plain.changes['/bg'].color
  assert.equal(await after(app, 'app/other.jsx', plain), `- box: { backgroundColor: '#123456' },\n+ box: { backgroundColor: '#312651' },`)
  await assert.rejects(app.edit(paint(box, 'COLORS.red')), /цвета/)
})

test('цвет меняется сразу во всём приложении там, где он записан', async () => {
  const app = appWith(ONE)
  assert.deepEqual(await panel(app), { themes: [''], colors: { 'COLORS.primary': '#312651', 'COLORS.gray': '#83829A', 'COLORS.light-gray': '#FAFAFC' }, raw: [] })
  await app.edit(await everywhere(app, 'COLORS.light-gray', '', '#eeeeee'))
  assert.equal(app.diff('constants/theme.js'), `- "light-gray": "#FAFAFC",\n+ "light-gray": "#eeeeee",`)
  assert.equal((await offered(app))['COLORS.light-gray'], '#eeeeee')
})

const THEMED = {
  'src/constants/theme.ts': `export const Colors = {
  light: { text: '#000000', background: '#ffffff', card: '#F0F0F3' },
  dark: { text: '#ffffff', background: '#000000', card: '#212225' },
} as const;
`,
  'src/hooks/use-theme.ts': `import { useColorScheme } from 'react-native';
import { Colors } from '../constants/theme';
export function useTheme() {
  const scheme = useColorScheme();
  return Colors[scheme === 'dark' ? 'dark' : 'light'];
}
`,
  'src/app/index.tsx': `import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../hooks/use-theme';

export default function Home() {
  const theme = useTheme();
  const ink = theme.text;
  return (
    <View style={[styles.box, { backgroundColor: theme.background }]}>
      <Text style={{ color: ink }}>Дом</Text>
    </View>
  );
}

const styles = StyleSheet.create({ box: { padding: 8 } });
`,
  'src/components/card.tsx': `import { StyleSheet, Text, View } from 'react-native';

export function Card({ item }) {
  return (
    <View style={styles.box}>
      <Text style={{ color: item.text }}>{item.title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ box: { padding: 8 } });
`,
}

test('светлая и тёмная тема: у цвета одно имя, а компонент получает строку, которая их даёт', async () => {
  const app = appWith(THEMED)
  assert.deepEqual(await offered(app), { 'theme.text': '#000000', 'theme.background': '#ffffff', 'theme.card': '#F0F0F3' })
  assert.deepEqual(await panel(app), { themes: ['Светлая', 'Тёмная'], colors: { 'theme.text': '#000000 / #ffffff', 'theme.background': '#ffffff / #000000', 'theme.card': '#F0F0F3 / #212225' }, raw: [] })
  const { places, themes } = await looksFor(app.project)
  const [home, title, box] = ['src/app/index.tsx:8:5', 'src/app/index.tsx:9:7', 'src/components/card.tsx:5:5']
  assert.deepEqual(places[`${home}/style/0`].paints, { backgroundColor: 'theme.background' })
  assert.deepEqual(places[`${title}/style/0`].paints, { color: 'theme.text' }, 'и через имя в самом компоненте')
  assert.equal(places['src/components/card.tsx:6:7/style/0'].paints, undefined, 'у карточки свой цвет, хотя слово то же')
  // Стиль вне компонента о теме не знает, а тег узнать может.
  assert.equal(places['src/components/card.tsx#styles.box'].themes, undefined)
  assert.deepEqual(themes['src/components/card.tsx#Card'], ['theme'])
  assert.equal(await after(app, 'src/app/index.tsx', paint(home, 'theme.card', { id: home, prop: 'style', nth: 0 })), `- <View style={[styles.box, { backgroundColor: theme.background }]}>\n+ <View style={[styles.box, { backgroundColor: theme.card }]}>`)
  const taken = `+ import { useTheme } from '../hooks/use-theme';\n+ const theme = useTheme();\n- <View style={styles.box}>\n+ <View style={[styles.box, { backgroundColor: theme.card }]}>`
  assert.equal(await after(app, 'src/components/card.tsx', paint(box, 'theme.card', styleOf('box', 'src/components/card.tsx'))), taken)
  assert.equal(await after(app, 'src/constants/theme.ts', await everywhere(app, 'theme.card', 'dark', '#333333')), `- dark: { text: '#ffffff', background: '#000000', card: '#212225' },\n+ dark: { text: '#ffffff', background: '#000000', card: '#333333' },`)
})

test('две правки пользуются одной строкой, и вторая не ломается без первой', async () => {
  const app = appWith(THEMED)
  const [box, title] = ['src/components/card.tsx:5:5', 'src/components/card.tsx:6:7']
  await app.edit(paint(box, 'theme.card'))
  await app.edit(paint(title, 'theme.background', { id: title, prop: 'style', nth: 0 }))
  const words = app.project.current('src/components/card.tsx')
  assert.equal(words.split('useTheme()').length, 2, words)
  const last = app.project.edits.find(({ id }) => id === title)
  app.project.edits = [last]
  assert.equal(
    app.diff('src/components/card.tsx'),
    `+ import { useTheme } from '../hooks/use-theme';\n+ const theme = useTheme();\n- <Text style={{ color: item.text }}>{item.title}</Text>\n+ <Text style={{ color: item.text, backgroundColor: theme.background }}>{item.title}</Text>`
  )
})

test('имя цвета занято: в файл приходит другое имя, а не чужой цвет', async () => {
  const app = appWith({ ...ONE, 'app/other.jsx': ONE['app/other.jsx'].replace('Other() {', 'Other({ COLORS }) {').replace('>Другое<', '>{COLORS}<') })
  const diff = await after(app, 'app/other.jsx', paint('app/other.jsx:5:5', 'COLORS.primary', styleOf('box', 'app/other.jsx')))
  assert.equal(diff, `+ import { COLORS as UiCOLORS } from '../constants';\n- box: { backgroundColor: '#123456' },\n+ box: { backgroundColor: UiCOLORS.primary },`)
})

const PALETTE = {
  'src/theme/palette.ts': `export const palette = {
  blue: { 100: '#dbeafe', 500: '#3b82f6' },
  white: '#fff',
}
`,
  'src/theme/colors.ts': `import { palette } from './palette'
const tint = '#2f95dc'
export const colors = Object.freeze({
  primary: palette.blue[500],
  card: palette.white,
  tint,
})
`,
  'src/theme/index.ts': `import { colors } from './colors'
export * from './palette'
export const theme = { colors, spacing: { sm: 8 } }
`,
  'src/app/index.tsx': `import { StyleSheet, View } from 'react-native'
import { theme } from '@/theme'
export default function Home() {
  return <View style={styles.box} />
}
const styles = StyleSheet.create({ box: { backgroundColor: theme.colors.card, padding: theme.spacing.sm } })
`,
  'tsconfig.json': `{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }`,
}

test('цвета из палитры: можно взять другой из неё, свой цвет или изменить саму палитру', async () => {
  const app = appWith(PALETTE)
  assert.deepEqual(await panel(app), {
    themes: [''],
    colors: { 'theme.colors.primary': '#3b82f6 из palette.blue.500', 'theme.colors.card': '#fff из palette.white', 'theme.colors.tint': '#2f95dc из tint' },
    raw: ['palette.blue.100', 'palette.blue.500', 'palette.white', 'tint'],
  })
  const file = 'src/theme/colors.ts'
  const change = (name, value) => everywhere(app, name, '', value).then((edit) => after(app, edit.file, edit))
  assert.equal(await change('theme.colors.primary', 'palette.blue.100'), `- primary: palette.blue[500],\n+ primary: palette.blue[100],`)
  assert.equal(await change('theme.colors.primary', '#DBEAFE'), `- primary: palette.blue[500],\n+ primary: palette.blue[100],`, 'такой в палитре уже есть')
  assert.equal(await change('theme.colors.primary', '#123456'), `- primary: palette.blue[500],\n+ primary: '#123456',`)
  assert.equal(await change('theme.colors.primary', 'palette.white'), `- primary: palette.blue[500],\n+ primary: '#fff',`, 'у этого другое место в палитре')
  assert.equal(await change('theme.colors.tint', '#123456'), `- tint,\n+ tint: '#123456',`)
  assert.equal(await change('tint', '#123456'), `- const tint = '#2f95dc'\n+ const tint = '#123456'`)
  assert.equal(await change('palette.blue.500', '#123456'), `- blue: { 100: '#dbeafe', 500: '#3b82f6' },\n+ blue: { 100: '#dbeafe', 500: '#123456' },`)
  await assert.rejects(change('theme.colors.primary', 'palette.red'), /цвета/)
  // Правка на правке: цвет стал своим, потом вернулся к имени.
  await app.edit(await everywhere(app, 'theme.colors.card', '', '#123456'))
  assert.equal((await panel(app)).colors['theme.colors.card'], '#123456')
  await app.edit(await everywhere(app, 'theme.colors.card', '', '#654321'))
  assert.equal(app.diff(file), `- card: palette.white,\n+ card: '#654321',`)
  assert.equal(app.project.edits.length, 1)
})

/** Так цвета держал шаблон Expo до 55. */
const OLDER = {
  'constants/Colors.ts': `const tintColorLight = '#0a7ea4';
const tintColorDark = '#fff';

export const Colors = {
  light: { text: '#11181C', tint: tintColorLight },
  dark: { text: '#ECEDEE', tint: tintColorDark },
};
`,
  'hooks/useColorScheme.ts': `export { useColorScheme } from 'react-native';\n`,
  'app/_layout.tsx': `import { Tabs } from 'expo-router';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return <Tabs screenOptions={{ tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint }} />;
}
`,
  'app/index.tsx': `import { Text, View } from 'react-native';

export default function Home() {
  return (
    <View>
      <Text>Дом</Text>
    </View>
  );
}
`,
  'app/two.tsx': `import { Text, View, useColorScheme } from 'react-native';
import { Colors } from '@/constants/Colors';

export default function Two() {
  const colors = Colors[useColorScheme() ?? 'light'];
  return <Text style={{ color: colors.tint }}>Два</Text>;
}
`,
  'tsconfig.json': `{ "compilerOptions": { "paths": { "@/*": ["./*"] } } }`,
}

test('тему даёт не одна строка, а две: компонент получает обе по порядку', async () => {
  const app = appWith(OLDER)
  const box = 'app/index.tsx:5:5'
  assert.deepEqual(await panel(app), { themes: ['Светлая', 'Тёмная'], colors: { 'Colors.text': '#11181C / #ECEDEE', 'Colors.tint': '#0a7ea4 из tintColorLight / #fff из tintColorDark' }, raw: ['tintColorLight', 'tintColorDark'] })
  assert.equal(
    await after(app, 'app/index.tsx', paint(box, 'Colors.tint')),
    `+ import { Colors } from '@/constants/Colors';\n+ import { useColorScheme } from '@/hooks/useColorScheme';\n+ const colorScheme = useColorScheme();\n- <View>\n+ <View style={{ backgroundColor: Colors[colorScheme ?? 'light'].tint }}>`
  )
  // Теперь чаще пишут иначе: сначала тема, потом её цвета.
  const lines = `  const scheme = useColorScheme() ?? 'light';\n  const colors = Colors[scheme];\n`
  const other = appWith({ ...OLDER, 'app/two.tsx': OLDER['app/two.tsx'].replace(/  const colors.*\n/, lines), 'app/three.tsx': OLDER['app/two.tsx'].replace(/  const colors.*\n/, lines) })
  const edit = paint(box, 'colors.tint')
  assert.equal(
    await after(other, 'app/index.tsx', edit),
    `- import { Text, View } from 'react-native';\n+ import { Colors } from '@/constants/Colors';\n+ import { Text, useColorScheme, View } from 'react-native';\n+ const scheme = useColorScheme() ?? 'light';\n+ const colors = Colors[scheme];\n- <View>\n+ <View style={{ backgroundColor: colors.tint }}>`
  )
  // Одна из строк там уже есть: вторая встаёт за ней.
  other.put('app/index.tsx', OLDER['app/index.tsx'].replace('import { Text, View }', 'import { Text, View, useColorScheme }').replace('  return (', `  const scheme = useColorScheme() ?? 'light';\n  const size = 2;\n  return (`))
  assert.equal(
    await after(other, 'app/index.tsx', { ...edit, id: 'app/index.tsx:7:5', changes: { '/bg': { ...edit.changes['/bg'], ways: [{ to: 'look', id: 'app/index.tsx:7:5', prop: 'style' }] } } }),
    `+ import { Colors } from '@/constants/Colors';\n+ const colors = Colors[scheme];\n- <View>\n+ <View style={{ backgroundColor: colors.tint }}>`
  )
})

test('тема с одним видом: её дают React Native Paper и похожие библиотеки', async () => {
  const app = appWith({
    'theme.ts': `import { MD3LightTheme } from 'react-native-paper'
export const theme = {
  ...MD3LightTheme,
  colors: { ...MD3LightTheme.colors, primary: 'tomato', secondary: '#ffcc00' },
}
`,
    'App.tsx': `import { StyleSheet, Text, View } from 'react-native'
import { PaperProvider, useTheme } from 'react-native-paper'
import { theme } from './theme'

function Card() {
  const theme = useTheme()
  return (
    <View style={{ backgroundColor: theme.colors.surface }}>
      <Text style={styles.title}>Карточка</Text>
      <Text style={{ color: theme.colors.primary }}>Цена</Text>
    </View>
  )
}

export default function App() {
  return (
    <PaperProvider theme={theme}>
      <View>
        <Card />
      </View>
    </PaperProvider>
  )
}

const styles = StyleSheet.create({ title: { fontSize: 20 } })
`,
  })
  assert.deepEqual(await panel(app), { themes: [''], colors: { 'theme.colors.primary': 'tomato', 'theme.colors.secondary': '#ffcc00' }, raw: [] })
  const card = 'App.tsx:8:5'
  assert.equal(await after(app, 'App.tsx', paint(card, 'theme.colors.primary', { id: card, prop: 'style', nth: 0 })), `- <View style={{ backgroundColor: theme.colors.surface }}>\n+ <View style={{ backgroundColor: theme.colors.primary }}>`)
  // Тема не меняется, поэтому стиль вне компонента может взять её из файла.
  assert.equal(await after(app, 'App.tsx', paint('App.tsx:9:7', 'theme.colors.secondary', styleOf('title', 'App.tsx'))), `- const styles = StyleSheet.create({ title: { fontSize: 20 } })\n+ const styles = StyleSheet.create({ title: { fontSize: 20, backgroundColor: theme.colors.secondary } })`)
})

test('над тем, кто раздаёт тему, её ещё нет', async () => {
  const app = appWith({
    'theme.ts': `import { DarkTheme, DefaultTheme } from '@react-navigation/native'
export const LightTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: '#f60', text: '#111' } }
export const NightTheme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: '#f93', text: '#eee' } }
export const themes = { light: LightTheme, dark: { ...DarkTheme, colors: { ...DarkTheme.colors, primary: '#f93', text: '#eee' } } }
`,
    'App.tsx': `import { NavigationContainer, useTheme } from '@react-navigation/native'
import { Text, View, useColorScheme } from 'react-native'
import { themes } from './theme'

function Home() {
  const { colors } = useTheme()
  return <Text style={{ color: colors.text, borderColor: colors.notification }}>Дом</Text>
}
function About() {
  return <Text>О нас</Text>
}

export default function App() {
  const scheme = useColorScheme() ?? 'light'
  return (
    <View>
      <NavigationContainer theme={themes[scheme]}>
        <Home />
        <About />
      </NavigationContainer>
    </View>
  )
}
`,
  })
  assert.deepEqual((await looksFor(app.project)).themes, { 'App.tsx#Home': ['colors'], 'App.tsx#About': ['colors'] })
  assert.equal(await after(app, 'App.tsx', paint('App.tsx:10:10', 'colors.primary')), `- return <Text>О нас</Text>\n+ const { colors } = useTheme()\n+ return <Text style={{ backgroundColor: colors.primary }}>О нас</Text>`)
})
