// Icons of an app on React Native: letters of a font and drawings, whose tags say by settings how they look.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { knowSteps } from 'tasweer/classes'
import { dom } from './page.js'
import { phoneWith } from './phone.js'

globalThis.window ??= {}
const { calledIn, settledIn, swapsFor, titlesOf, usualLook } = await import('../src/lib/icons.ts')
const { isLetter, lettersIn, readable } = await import('../src/lib/letters.ts')
const { giveLooks, takeLook } = await import('../src/lib/look.ts')
const { iconBeside } = await import('../src/lib/own.ts')

const [IONICONS, AWESOME, LUCIDE] = ['@expo/vector-icons/Ionicons', '@expo/vector-icons/FontAwesome', 'lucide-react-native']
const SIGN = '\ue000'

test('a letter of a font is an icon where its tag says the font, and words are words', () => {
  const text = (words, font = '', cls = 'css-text-1') => {
    const one = dom(`div.${cls}`)
    one.style.fontFamily = font
    one.childNodes = [words].flat().map((word) => (typeof word === 'string' ? { nodeType: 3, nodeValue: word } : Object.assign(word, { nodeType: 1 })))
    return one
  }
  const letters = [text(SIGN, 'ionicons'), text('\u{f0123}', 'material-community'), text('\uf005', 'FontAwesome'), text('*', '"FontAwesome6Free-Solid"')]
  assert.deepEqual(letters.map(isLetter), [true, true, true, true])
  const others = [text(SIGN), text('Home', 'ionicons'), text('*', 'Inter'), text('', 'ionicons'), text([SIGN, 'Home'], 'ionicons'), text(SIGN, 'ionicons', 'css-view-1'), null]
  assert.deepEqual(others.map(isLetter), others.map(() => false))
  // What is tried in its place stands inside of it for a while.
  assert.equal(isLetter(text([SIGN, dom('svg[data-tasweer-drawn]')], 'ionicons')), true)
  assert.equal(readable(`${SIGN} Cart`).trim(), 'Cart')
  const row = dom('div.css-view-1', [letters[0], text('Cart')])
  row.querySelectorAll = () => row.children
  assert.deepEqual(lettersIn(row), [letters[0]])
})

const theme = { native: true, mute: true, any: true, pair: true, spacing: { 6: 24 } }
const tag = (id, icon, props, more) => ({ id, tag: icon === LUCIDE ? 'Home' : 'Ionicons', icon, props, dynamic: [], texts: [], component: null, className: null, ...more })
const modelOf = (...elements) => ({ theme, elements: Object.fromEntries(elements.map((el) => [el.id, el])) })
const setOf = (usual) => ({ all: [['home']], draw: async (names, { size = usual } = {}) => names.map(() => `<svg width="${size}" height="${size}">`) })
const doc = { createElement: () => ({}), head: { append: (script) => script.onload() }, defaultView: { tasweerIcons: { [IONICONS]: setOf(12), [LUCIDE]: setOf(24) } } }
const drawing = (side) => ({ ownerDocument: doc, getAttribute: (name) => (name === 'width' ? String(side) : null), getBoundingClientRect: () => ({ width: side }) })

test('an icon of an app keeps its size and its colour when another one takes its place', async () => {
  const swap = async (el, source, name, place = {}) => swapsFor(modelOf(el, tag('b', IONICONS, { name: 'bell', size: 24, color: 'red' })), { svg: drawing(el.props.size ?? 24), source: el.icon, look: {}, places: [{ id: 'a', file: 'a.tsx', was: 'home', words: [], ...place }] }, { source, name })
  const icon = (source, from, more) => ({ type: 'icon', id: 'a', was: 'home', name: 'heart', source, ...(from && { from }), ...more })
  assert.deepEqual(await swap(tag('a', IONICONS, { name: 'home', size: 20 }), IONICONS, 'heart'), [icon(IONICONS)])
  // The code chooses between two words, and the second one is seen now.
  assert.deepEqual(await swap(tag('a', IONICONS, { size: 20 }), IONICONS, 'heart', { way: '1' }), [icon(IONICONS, null, { way: '1' })])
  // A letter that is told nothing is half as large as a drawing, and nobody asked for the colour of the others.
  assert.deepEqual(await swap(tag('a', LUCIDE, {}), IONICONS, 'heart'), [icon(IONICONS, LUCIDE), { type: 'prop', id: 'a', name: 'size', value: 24 }])
  assert.deepEqual(await swap(tag('a', LUCIDE, { size: 18, color: 'blue' }), IONICONS, 'heart'), [icon(IONICONS, LUCIDE)])
  assert.deepEqual(await swap(tag('a', IONICONS, { name: 'home', size: 18 }), LUCIDE, 'heart'), [icon(LUCIDE, IONICONS)])
})

test('a new icon of an app looks like the others there, and none is as small as a letter without a size', () => {
  const red = tag('a', IONICONS, { name: 'home', size: 20, color: 'red' })
  assert.deepEqual(usualLook(modelOf(red, tag('b', LUCIDE, { size: 18 })), IONICONS), { size: 20, color: 'red' })
  assert.deepEqual(usualLook(modelOf(red), LUCIDE), { size: 20, color: 'red' }, 'a set that has none here yet')
  assert.deepEqual([usualLook(modelOf(), IONICONS), usualLook(modelOf(), LUCIDE)], [{ size: 24 }, {}])
})

test('families of letters are called by their names', () => {
  const named = (...sources) => [...titlesOf(sources).values()]
  assert.deepEqual(named(IONICONS, AWESOME, LUCIDE, '@expo/vector-icons/MaterialCommunityIcons', '@expo/vector-icons/MaterialIcons', '@expo/vector-icons/FontAwesome6'), ['Ionicons', 'Font Awesome', 'Lucide', 'Material Community', 'Material', 'Font Awesome 6'])
  assert.equal(calledIn({ all: [['arrow-up-circle-2']] }, 'arrow-up-circle-2'), 'Arrow Up Circle 2')
  const el = tag('a', IONICONS, { name: 'home', size: 20, color: 'black' })
  assert.deepEqual(settledIn({ by: 'a', source: IONICONS }, el, true, true), ['name', 'size', 'width', 'height', 'color'], 'the panel has other fields for all of them')
})

const APP = {
  'App.tsx': `import { Ionicons } from '@expo/vector-icons'
import { Home } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { IconSymbol } from './src/IconSymbol'
import { COLORS } from './src/palette'
import { TabBarIcon } from './src/TabBarIcon'

export default function App() {
  return (
    <View>
      <Ionicons name="home" size={24} color="#111111" />
      <Ionicons name="cart" />
      <Home size={20} color="#208aef" />
      <Home />
      <IconSymbol name="house.fill" size={28} color={COLORS.primary} />
      <TabBarIcon name="star" color="#ff8800" />
      <Pressable style={styles.button}>
        <Text style={styles.label}>Order</Text>
      </Pressable>
      <View>
        <Text style={{ fontSize: 30, color: '#223344' }}>Title</Text>
      </View>
      <View />
    </View>
  )
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', padding: 8 },
  label: { color: COLORS.onPrimary, fontSize: 16 },
})
`,
  'src/IconSymbol.tsx': `import MaterialIcons from '@expo/vector-icons/MaterialIcons'

const MAPPING = { 'house.fill': 'home' }

export function IconSymbol({ name, size = 24, color, style }: { name: string; size?: number; color: string; style?: object }) {
  return <MaterialIcons color={color} size={size} name={MAPPING[name]} style={style} />
}
`,
  'src/TabBarIcon.tsx': `import FontAwesome from '@expo/vector-icons/FontAwesome'

export function TabBarIcon(props: { name: string; color: string }) {
  return <FontAwesome size={28} style={{ marginBottom: -3 }} {...props} />
}
`,
  'src/palette.ts': `export const COLORS = { primary: '#3b5bdb', onPrimary: '#ffffff' }\n`,
}
/** What one icon of the app is offered, and what becomes of the code and of the page with another look. */
async function open() {
  const phone = phoneWith(APP)
  const shown = await phone.show()
  knowSteps({ text: { lg: ['18px', null] }, spacing: {} })
  const { elements } = shown.model
  const idOf = (line) => Object.values(elements).find((el) => el.file === 'App.tsx' && phone.project.disk('App.tsx').split('\n')[el.line - 1].trim().startsWith(line)).id
  /** How an icon is seen: a letter by its style, and a drawing by what its lines say. */
  const seen = ({ tree, valueOf }, id) => { const [one] = tree.byId.get(id)[0].doms; return one.localName === 'svg' ? [one.getAttribute('width'), one.getAttribute('stroke')] : [valueOf(one, 'font-size'), valueOf(one, 'color')] }
  async function give(id, changes) {
    phone.clear()
    const edit = shown.look(id).read(false).editOf(changes, { name: 'Icon', piece: '', id })
    if (!edit) return null
    await phone.edit(edit)
    const after = await phone.show()
    return { code: phone.diff('App.tsx').split('\n').filter((line) => line.startsWith('+')).join('\n'), seen: seen(after, id) }
  }
  return { ...phone, ...shown, idOf, give, seen: (id) => seen(shown, id) }
}

test('the size and the colour of an icon are said in its tag, and the page shows them', async () => {
  const { look, idOf, give, seen } = await open()
  const [home, cart, house, bare, symbol, tab] = ['<Ionicons name="home"', '<Ionicons name="cart"', '<Home size', '<Home />', '<IconSymbol', '<TabBarIcon'].map(idOf)
  const offered = (id) => { const { slot, only, quick, isIcon } = look(id).read(false); return { classes: slot.classes, quick, isIcon, spare: only.length } }
  assert.deepEqual(offered(home), { classes: 'text-2xl text-[#111111]', quick: ['fontSize', 'color'], isIcon: true, spare: 10 })
  assert.deepEqual(offered(house), { classes: 'size-5 text-[#208aef]', quick: ['size', 'color'], isIcon: true, spare: 10 })
  assert.deepEqual(offered(tab), { classes: 'text-[#ff8800]', quick: ['color'], isIcon: true, spare: 1 }, 'its component takes nothing but a colour')
  assert.deepEqual(seen(symbol), ['28px', '#3b5bdb'])

  const larger = { '/fontSize': 'text-[30px]' }
  const wider = { '/size': 'size-[30px]' }
  assert.deepEqual(await give(home, larger), { code: '+ <Ionicons name="home" size={30} color="#111111" />', seen: ['30px', '#111111'] })
  assert.deepEqual(await give(cart, larger), { code: '+ <Ionicons size={30} name="cart" />', seen: ['30px', 'black'] })
  assert.deepEqual(await give(house, wider), { code: '+ <Home size={30} color="#208aef" />', seen: ['30', '#208aef'] })
  assert.deepEqual(await give(bare, wider), { code: '+ <Home size={30} />', seen: ['30', 'currentColor'] })
  assert.deepEqual(await give(symbol, larger), { code: '+ <IconSymbol name="house.fill" size={30} color={COLORS.primary} />', seen: ['30px', '#3b5bdb'] })
  assert.equal(await give(tab, larger), null)

  const named = { '/color': 'text-COLORS.primary' }
  assert.deepEqual(await give(home, named), { code: '+ <Ionicons name="home" size={24} color={COLORS.primary} />', seen: ['24px', '#3b5bdb'] })
  assert.deepEqual(await give(house, named), { code: '+ <Home size={20} color={COLORS.primary} />', seen: ['20', '#3b5bdb'] })
  assert.deepEqual(await give(tab, named), { code: '+ <TabBarIcon name="star" color={COLORS.primary} />', seen: ['28px', '#3b5bdb'] })
  // Room around it is no setting of an icon.
  const spaced = await give(home, { '/mt': 'mt-[8px]' })
  assert.match(spaced.code, /^\+ <Ionicons style=\{styles\.\w+\} name="home" size=\{24\} color="#111111" \/>\n\+ \w+: \{ marginTop: 8 \},$/)
})

test('a tried look is seen in the lines of a drawing, each of which has the colour for itself', async () => {
  const { look, idOf } = await open()
  const its = look(idOf('<Home size')).read(false)
  const { doms, look: tried, keeps } = its.tryOn({ color: 'red' }, null)
  const [svg, line] = doms
  assert.deepEqual([svg.localName, line.localName, tried.stroke, tried.fill], ['svg', 'path', 'red', 'red'])
  assert.deepEqual([keeps(svg, 'stroke'), keeps(line, 'stroke'), keeps(line, 'fill')], [false, false, true], 'what has no fill gets none')
})

test('an icon gets the look of another one, be it a letter or a drawing', async () => {
  const { model, tree, written, idOf, edit, clear, show } = await open()
  const domOf = (id) => tree.byId.get(id)[0].doms[0]
  const [home, house] = [idOf('<Ionicons name="home"'), idOf('<Home size')]
  const carry = async (from, to) => {
    clear()
    const { edits } = giveLooks(model, takeLook(model, model.elements[from], domOf(from), { tree, written }), [{ id: to, dom: domOf(to) }], { tree, written })
    for (const one of [edits].flat()) await edit(one)
    return (await show()).tree.byId.get(to)[0].doms[0]
  }
  const svg = await carry(home, house)
  assert.equal(svg.getAttribute('stroke'), '#111111')
  const { memoizedProps } = (await carry(house, home)).__reactFiber$1
  assert.equal(Object.assign({}, ...memoizedProps.style).color, '#208aef')
})

test('a new icon beside words has their colour by its name, and in a row their height', async () => {
  const { model, tree, written, idOf } = await open()
  const beside = (at, source = IONICONS) => iconBeside(model, tree, written, at, { name: 'cart', source, props: { size: 24, color: 'black' } })
  const [button, label, title] = [idOf('<Pressable'), idOf('<Text style={styles.label}'), idOf('<Text style={{ fontSize: 30')]
  const white = { name: 'cart', source: IONICONS, props: { size: 20, color: '#ffffff' }, paint: 'COLORS.onPrimary' }
  assert.deepEqual(beside({ into: button }), white)
  assert.deepEqual(beside({ after: label }), white)
  assert.deepEqual(beside({ before: title }).props, { size: 24, color: '#223344' }, 'above a title it is as large as the others of the app')
  assert.deepEqual(beside({ into: button }, 'iconoir-react-native').props, { size: 24, color: '#ffffff', width: 20, height: 20 })
  assert.deepEqual(beside({ after: idOf('<View />') }).props, { size: 24, color: 'black' }, 'no words stand there')
})
