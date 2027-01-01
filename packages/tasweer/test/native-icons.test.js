// Иконки приложения на React Native в коде: какая из них стоит в теге или в данных, чем она сменяется, и где сказаны её размер и цвет.
import assert from 'node:assert/strict'
import test from 'node:test'
import { findIcon } from '../src/icons.js'
import { looksFor } from '../src/native/looks.js'
import { appWith } from './phone.js'

const FILES = {
  'app/index.tsx': `import { Ionicons } from '@expo/vector-icons'
import { Home } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { IconSymbol } from '../ui/icon-symbol'
import { Row } from '../ui/row'
import { TabBarIcon } from '../ui/tab-bar-icon'

const LINKS = [
  { icon: 'cart', title: 'cart' },
  { icon: 'heart', title: 'Нравится' },
]

export default function Page({ isOpen, tint }) {
  return (
    <View>
      <Ionicons name="home" size={24} color="black" />
      <Ionicons name={isOpen ? 'close' : 'menu'} size={24} color={tint} />
      <Home size={20} color="#208AEF" strokeWidth={1.5} />
      <IconSymbol name="house.fill" size={28} color="#208AEF" />
      <TabBarIcon name="code" color={tint} />
      {LINKS.map((one) => <Row key={one.title} {...one} />)}
      <Pressable>
        <Text style={styles.label}>Заказать</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  label: { color: '#ffffff' },
})
`,
  'ui/row.tsx': `import { Ionicons } from '@expo/vector-icons'
import { Text, View } from 'react-native'

export function Row({ icon, title }) {
  return (
    <View>
      <Ionicons name={icon} size={20} />
      <Text>{title}</Text>
    </View>
  )
}
`,
  'ui/icon-symbol.tsx': `import MaterialIcons from '@expo/vector-icons/MaterialIcons'

const MAPPING = {
  'house.fill': 'home',
  'paperplane.fill': 'send',
}

export function IconSymbol({ name, size = 24, color, style }: { name: keyof typeof MAPPING; size?: number; color: string; style?: object }) {
  return <MaterialIcons color={color} size={size} name={MAPPING[name]} style={style} />
}
`,
  'ui/tab-bar-icon.tsx': `import FontAwesome from '@expo/vector-icons/FontAwesome'

export function TabBarIcon(props: { name: string; color: string }) {
  return <FontAwesome size={28} style={{ marginBottom: -3 }} {...props} />
}
`,
  'ui/palette.ts': `export const COLORS = { primary: '#3b5bdb', onPrimary: '#ffffff' }\n`,
  'ui/note.tsx': `import { Text } from 'react-native'
import { COLORS } from './palette'

export const Note = () => <Text style={{ color: COLORS.primary }}>Заметка</Text>
`,
}
const [IONICONS, MATERIAL, AWESOME, LUCIDE] = ['@expo/vector-icons/Ionicons', '@expo/vector-icons/MaterialIcons', '@expo/vector-icons/FontAwesome', 'lucide-react-native']
const PAGE = 'app/index.tsx'

/** The app, with the ids of its tags by their names. */
async function open(files = FILES) {
  const phone = appWith(files)
  const { elements } = await phone.project.model()
  const ids = (tag, file = PAGE) => Object.values(elements).filter((el) => el.tag === tag && el.file === file).map(({ id }) => id)
  return { ...phone, elements, ids }
}

test('смена иконки: меняется слово в теге, в условии, в данных и в списке имён', async () => {
  const { project, ids, edit, diff, clear } = await open()
  const [home, menu] = ids('Ionicons')
  const [inRow] = ids('Ionicons', 'ui/row.tsx')
  const [symbol, tab] = [ids('IconSymbol')[0], ids('TabBarIcon')[0]]
  const find = (names, source, through, said = []) => findIcon(project, { ids: through, source, names, said })

  assert.deepEqual(await find(['home'], IONICONS, [home]), [{ file: PAGE, id: home, line: 16, was: 'home', words: [] }])
  await edit({ type: 'icon', id: home, was: 'home', name: 'heart', source: IONICONS })
  assert.equal(diff(PAGE), '- <Ionicons name="home" size={24} color="black" />\n+ <Ionicons name="heart" size={24} color="black" />')
  clear()

  const [place] = await find(['menu'], IONICONS, [menu])
  assert.deepEqual([place.way, place.was, place.sources], ['1', 'menu', [IONICONS]], 'из двух слов на странице сейчас второе')
  await edit({ type: 'icon', id: menu, way: place.way, was: 'menu', name: 'list', source: IONICONS })
  assert.equal(diff(PAGE), "- <Ionicons name={isOpen ? 'close' : 'menu'} size={24} color={tint} />\n+ <Ionicons name={isOpen ? 'close' : 'list'} size={24} color={tint} />")
  await assert.rejects(edit({ type: 'icon', id: menu, way: '0', was: 'close', name: 'X', source: LUCIDE, from: IONICONS }), /Иконка в коде уже другая/, 'код выбирает из слов одного семейства')
  clear()

  // The same word stands beside it as a title, which is no icon.
  const row = ids('Row')[0]
  const inData = await find(['cart'], IONICONS, [inRow, row], ['cart'])
  assert.deepEqual(inData.map(({ file, line, was }) => [file, line, was]), [[PAGE, 9, 'cart']])
  await edit({ type: 'icon', file: PAGE, way: inData[0].way, was: 'cart', name: 'gift', source: IONICONS })
  assert.equal(diff(PAGE), "- { icon: 'cart', title: 'cart' },\n+ { icon: 'gift', title: 'cart' },")
  clear()

  const mapped = await find(['home'], MATERIAL, [ids('MaterialIcons', 'ui/icon-symbol.tsx')[0], symbol])
  assert.deepEqual(mapped.map(({ file, line, was }) => [file, line, was]), [['ui/icon-symbol.tsx', 4, 'home']])
  await edit({ type: 'icon', file: 'ui/icon-symbol.tsx', way: mapped[0].way, was: 'home', name: 'house', source: MATERIAL })
  assert.equal(diff('ui/icon-symbol.tsx'), "- 'house.fill': 'home',\n+ 'house.fill': 'house',")
  clear()

  const handed = await find(['code'], AWESOME, [ids('FontAwesome', 'ui/tab-bar-icon.tsx')[0], tab])
  assert.deepEqual(handed.map(({ file, by, was }) => [file, by, was]), [[PAGE, tab, 'code']])
})

test('иконка другого набора приходит со своим импортом, а прежний уходит', async () => {
  const { ids, edit, diff, clear } = await open()
  const [home] = ids('Ionicons')
  const [house] = ids('Home')
  await edit({ type: 'icon', id: home, was: 'home', name: 'Heart', source: LUCIDE, from: IONICONS })
  assert.equal(diff(PAGE), "- import { Home } from 'lucide-react-native'\n+ import { Heart, Home } from 'lucide-react-native'\n- <Ionicons name=\"home\" size={24} color=\"black\" />\n+ <Heart size={24} color=\"black\" />")
  clear()
  await edit({ type: 'icon', id: house, was: 'Home', name: 'home', source: IONICONS, from: LUCIDE })
  assert.equal(diff(PAGE), "- import { Home } from 'lucide-react-native'\n- <Home size={20} color=\"#208AEF\" strokeWidth={1.5} />\n+ <Ionicons name=\"home\" size={20} color=\"#208AEF\" strokeWidth={1.5} />")
  clear()
  // The code takes each family as the files beside it do.
  await edit({ type: 'icon', id: home, was: 'home', name: 'star', source: AWESOME, from: IONICONS })
  assert.match(diff(PAGE), /^\+ import FontAwesome from '@expo\/vector-icons\/FontAwesome'$/m)
  assert.match(diff(PAGE), /^\+ <FontAwesome name="star" size=\{24\} color="black" \/>$/m)
  clear()
  for (const name of ['Heart', 'two words', 'a"b']) await assert.rejects(edit({ type: 'icon', id: home, was: 'home', name: name === 'Heart' ? 'heart"' : name, source: IONICONS }), /Такой иконки в наборе нет/)
})

const LETTER = { fontSize: 'size', color: 'color' }
test('размер и цвет иконки сказаны в её теге, и у своих компонентов-иконок тоже', async () => {
  const { project, ids } = await open()
  const { places, tags } = await looksFor(project)
  const tagOf = (id) => { const { told, says } = places[`${id}/tag/0`] ?? {}; return told && { told, says } }
  const [home, menu] = ids('Ionicons')
  assert.deepEqual(tagOf(home), { told: LETTER, says: { fontSize: 1, color: 1 } })
  assert.deepEqual(tagOf(menu), { told: LETTER, says: { fontSize: 1, color: 0 } }, 'цвет приходит снаружи')
  assert.deepEqual(tagOf(ids('Home')[0]), { told: { width: 'size', height: 'size', color: 'color' }, says: { width: 1, height: 1, color: 1 } })
  assert.deepEqual(tagOf(ids('IconSymbol')[0]), { told: LETTER, says: { fontSize: 1, color: 1 } })
  const [symbol] = ids('MaterialIcons', 'ui/icon-symbol.tsx')
  assert.deepEqual(tagOf(symbol), { told: LETTER, says: { fontSize: 0, color: 0 } }, 'то, что дают компоненту, внутри него не сказать')
  const [tab] = ids('TabBarIcon')
  assert.deepEqual(tagOf(tab), { told: { color: 'color' }, says: { color: 0 } }, 'размера нет среди того, что компонент принимает по своему типу')
  assert.deepEqual([tags[tab].style, tags[ids('IconSymbol')[0]].style], [{ own: [], isFull: true }, { own: [] }], 'стиль берёт только второй из них')
  assert.equal(tagOf(ids('Row')[0]), undefined, 'в строке есть не только иконка')
  // Without a type it is told all that it hands on.
  const loose = await open({ ...FILES, 'ui/tab-bar-icon.tsx': FILES['ui/tab-bar-icon.tsx'].replace(': { name: string; color: string }', '') })
  assert.deepEqual((await looksFor(loose.project)).places[`${loose.ids('TabBarIcon')[0]}/tag/0`].told, LETTER)
})

test('другой размер и цвет иконки пишутся в её тег', async () => {
  const { ids, edit, diff, clear } = await open()
  const write = async (id, css, color) => {
    clear()
    await edit({ type: 'piece', name: 'Иконка', piece: '', id, changes: { '/x': { css, util: null, ...(color && { color }), ways: [{ to: 'look', id, prop: 'tag', nth: 0 }] } } })
    return diff(PAGE)
  }
  const [home] = ids('Ionicons')
  assert.equal(await write(home, { 'font-size': '30px' }), '- <Ionicons name="home" size={24} color="black" />\n+ <Ionicons name="home" size={30} color="black" />')
  assert.equal(await write(home, { color: '#ff0000' }), '- <Ionicons name="home" size={24} color="black" />\n+ <Ionicons name="home" size={24} color="#ff0000" />')
  assert.equal(await write(home, { color: null }), '- <Ionicons name="home" size={24} color="black" />\n+ <Ionicons name="home" size={24} />')
  assert.equal(await write(home, { color: '' }, 'COLORS.primary'), "- import { TabBarIcon } from '../ui/tab-bar-icon'\n+ import { TabBarIcon } from '../ui/tab-bar-icon'\n+ import { COLORS } from '../ui/palette'\n- <Ionicons name=\"home\" size={24} color=\"black\" />\n+ <Ionicons name=\"home\" size={24} color={COLORS.primary} />".replace("- import { TabBarIcon } from '../ui/tab-bar-icon'\n+ import { TabBarIcon } from '../ui/tab-bar-icon'\n", ''))
  const [house] = ids('Home')
  assert.equal(await write(house, { width: '32px', height: '32px' }), '- <Home size={20} color="#208AEF" strokeWidth={1.5} />\n+ <Home size={32} color="#208AEF" strokeWidth={1.5} />')
  const [symbol] = ids('IconSymbol')
  assert.equal(await write(symbol, { 'font-size': '20px' }), '- <IconSymbol name="house.fill" size={28} color="#208AEF" />\n+ <IconSymbol name="house.fill" size={20} color="#208AEF" />')
  await assert.rejects(write(ids('TabBarIcon')[0], { 'font-size': '20px' }), 'такой настройки у компонента нет')
})

test('новая иконка получает цвет слов рядом по его имени в приложении', async () => {
  const { ids, edit, diff, clear } = await open()
  const [button] = ids('Pressable')
  const insert = (icon) => { clear(); return edit({ type: 'insert', place: { into: button }, icon }) }
  await insert({ name: 'cart', source: IONICONS, props: { size: 16, color: '#ffffff' }, paint: 'COLORS.onPrimary' })
  assert.equal(diff(PAGE), "+ import { COLORS } from '../ui/palette'\n+ <Ionicons name=\"cart\" size={16} color={COLORS.onPrimary} />")
  await insert({ name: 'Heart', source: LUCIDE, props: { size: 16, color: '#ffffff' }, paint: 'COLORS.gone' })
  assert.match(diff(PAGE), /^\+ <Heart size=\{16\} color="#ffffff" \/>$/m, 'имя, которого больше нет, заменяет сам цвет')
  await insert({ name: 'Heart', source: LUCIDE, props: {} })
  assert.match(diff(PAGE), /^\+ <Heart \/>$/m)
})
