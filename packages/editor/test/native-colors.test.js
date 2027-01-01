// The colours of an app on React Native by the names that its code has for them: which of them a block is offered, what is written when it gets one, and what the panel with all colours finds on a page.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { knowSteps } from 'tasweer/classes'
import { looksFor } from '../../tasweer/src/native/looks.js'
import { phoneWith } from './phone.js'
import { appBy } from './random-app.js'

const { giveLooks, takeLook } = await import('../src/lib/look.ts')
const { groundOf, hasCome, nativeTheme, paintedOn, plainIn, spotsOn, tryNative } = await import('../src/lib/nativeskin.ts')

const APP = {
  'App.tsx': `import { StyleSheet, Text, View } from 'react-native'
import { Card } from './src/Card'
import { COLORS } from './src/palette'

export default function App() {
  return (
    <View style={styles.page}>
      <Text style={styles.title}>Title</Text>
      <Text style={styles.title}>Other</Text>
      <Text style={styles.note}>Note</Text>
      <Card tone="card" />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { backgroundColor: COLORS.white },
  title: { color: COLORS.primary, fontSize: 18 },
  note: { color: '#3b5bdb' },
})
`,
  'src/Card.tsx': `import { Text, View } from 'react-native'
import { useTheme } from './useTheme'

export function Card({ tone }) {
  const theme = useTheme()
  return (
    <View style={{ backgroundColor: theme[tone], padding: 8 }}>
      <Text style={{ color: theme.text }}>In a card</Text>
      <Text style={{ color: theme.quiet }}>Quiet</Text>
    </View>
  )
}
`,
  'src/palette.ts': `export const COLORS = { primary: '#3b5bdb', white: '#ffffff', gray: { 500: '#adb5bd' } }\n`,
  'src/theme.ts': `export const Colors = {
  light: { text: '#000000', quiet: '#60646c', card: '#f0f0f3' },
  dark: { text: '#ffffff', quiet: '#b0b4ba', card: '#212225' },
} as const
`,
  'src/useTheme.ts': `import { useColorScheme } from 'react-native'
import { Colors } from './theme'

export function useTheme() {
  const scheme = useColorScheme()
  return Colors[scheme === 'dark' ? 'dark' : 'light']
}
`,
}
const THEMES = { light: '', dark: 'dark' }
const CONSTANTS = ['COLORS.primary', 'COLORS.white', 'COLORS.gray.500']
const THEMED = ['theme.text', 'theme.quiet', 'theme.card']

/** What a name stands for while the computer is a light or a dark one. */
const valueIn = ({ skin, colorValues }, name, scheme) => skin.colors.find((one) => one.name === name)?.values[THEMES[scheme]]?.color ?? colorValues[name]
/** What is asked of a block that gets a colour by its name: words have it themselves, and a box behind them. */
const wishFor = (one, name) => (one.className.includes('css-text') ? ['color', { '/color': `text-${name}` }] : ['background-color', { '/bg': `bg-${name}` }])
const about = { name: 'Block', piece: '' }
/** All blocks of a page, each with the element that it is there. */
const blocksOn = (page) => [...page.tree.byId].map(([id, [{ doms: [one] }]]) => ({ id, one, el: page.model.elements[id], isText: one.className.includes('css-text') }))
const linesOf = (diff) => diff.split('\n').filter(Boolean)

/** Gives every block each of the colours that it is offered. `wrong` is where the page does not have the colour then, or the code does not have the name. */
async function paintAll(files, { most = Infinity } = {}) {
  const app = phoneWith(files)
  const page = await app.show()
  const wrong = []
  let tried = 0
  for (const { id, one } of blocksOn(page)) {
    const own = page.look(id)
    for (const isAll of own?.places ? [true, false] : own ? [false] : []) for (const name of own.colorsFor(isAll).slice(0, most)) {
      const look = own.read(isAll)
      const [line, wish] = wishFor(one, name)
      const [[way, util]] = Object.entries(wish)
      if (!look.only.includes(way.slice(1)) || look.slot.classes.split(' ').includes(util)) continue
      const edit = look.editOf(wish, { ...about, id })
      if (!edit) continue
      const told = `${id} ${isAll ? 'all' : 'own'} ${name}`
      // Whoever uses a component may say something else of this copy.
      const isElsewhere = (isAll && own.hasOwn) || own.isGiven([way.slice(1)])
      tried++
      try { await app.edit(edit) } catch (error) { wrong.push(`${told}: ${error.message}`); continue }
      const code = Object.keys(files).flatMap((file) => linesOf(app.diff(file))).filter((line) => line.startsWith('+ '))
      // A copy that says something else itself does not show that the component has this one already.
      if (code.length && !code.some((line) => new RegExp(`\\b${name.split('.').at(-1)}\\b`).test(line))) wrong.push(`${told}: ${code.join()}`)
      for (const scheme of isElsewhere ? [] : ['light', 'dark']) {
        const after = await app.draw(scheme)
        const shown = after.valueOf(after.all[page.all.indexOf(look.whose(way.slice(1)))], line)
        if (shown !== valueIn(page.model, name, scheme)) wrong.push(`${told}: ${shown} on a ${scheme} computer`)
      }
      app.clear()
    }
  }
  return { wrong, tried }
}

test('a block is offered the colours that can be said where it gets its look', async () => {
  const page = await phoneWith(APP).show()
  const at = (word) => page.look(blocksOn(page).find(({ one }) => one.textContent === word).id)
  // A style with a name is made once for all themes. In the tag of a component the theme may be asked for, and the lines for that come with it.
  assert.deepEqual(at('Title').colorsFor(true).toSorted(), CONSTANTS.toSorted())
  assert.deepEqual([at('Title').colorsFor(false), at('In a card').colorsFor(false)].map((all) => all.toSorted()), [[...CONSTANTS, ...THEMED].toSorted(), [...CONSTANTS, ...THEMED].toSorted()])
})

test('a colour that is chosen by its name is written by that, and seen in both themes', async () => {
  const { wrong, tried } = await paintAll(APP)
  assert.deepEqual(wrong, [])
  assert.ok(tried > 40, `${tried} colours`)
})

test('a field shows the name that the code has, and no name for what only looks the same', async () => {
  const page = await phoneWith(APP).show()
  const look = (word) => page.look(blocksOn(page).find(({ one }) => one.textContent === word).id)
  const classes = (word, isAll = false) => look(word).read(isAll).slot.classes.split(' ').filter((one) => /^(text|bg)-(\[#|\w+\.)/.test(one)).join(' ')
  assert.deepEqual([classes('Title', true), classes('Quiet'), classes('Note')], ['text-COLORS.primary', 'text-theme.quiet', 'text-[#3b5bdb]'])
})

test('colours that stand past the names of the app are told of, by a block that has them', async () => {
  const past = async (files) => { const app = phoneWith(files); return plainIn(await app.project.model(), await looksFor(app.project)) }
  const [found, ...others] = await past(APP)
  const { elements } = await phoneWith(APP).project.model()
  assert.deepEqual([elements[found.id].texts[0].value, found.colors, others], ['Note', [['color', '#3b5bdb']], []])
  // The same block twice is one of them, and what is not seen is no colour.
  const files = { ...APP, 'App.tsx': APP['App.tsx'].replace("<View style={styles.page}>", "<View style={[styles.page, { borderColor: 'red', shadowColor: 'transparent' }]}>").replace('backgroundColor: COLORS.white', "backgroundColor: '#eee'") }
  const all = await past(files)
  assert.deepEqual(all.map(({ colors }) => Object.fromEntries(colors)).toSorted((a, b) => Object.keys(b).length - Object.keys(a).length), [{ backgroundColor: '#eee', borderColor: 'red' }, { color: '#3b5bdb' }])
})

test('a look that goes to another block brings its colours by their names', async () => {
  const app = phoneWith(APP)
  const page = await app.show()
  knowSteps(page.model.theme)
  const at = (word) => blocksOn(page).find(({ one }) => one.textContent === word)
  const give = async (from, to) => {
    const { edits, refused } = giveLooks(page.model, takeLook(page.model, from.el, from.one, page), [{ id: to.id, dom: to.one }], page)
    for (const edit of edits) await app.edit(edit)
    const code = ['App.tsx', 'src/Card.tsx'].flatMap((file) => linesOf(app.diff(file)))
    app.clear()
    return { refused, code }
  }
  assert.deepEqual(await give(at('Title'), at('Note')), { refused: null, code: [`- note: { color: '#3b5bdb' },`, `+ note: { color: COLORS.primary, fontSize: 18 },`] })
  // A component that has not asked for the theme yet does that now. A style with a name has none, so this stands in the tag.
  const { refused, code } = await give(at('Quiet'), at('Note'))
  assert.equal(refused, null)
  assert.deepEqual(code.filter((line) => /theme/i.test(line)), [`+ import { useTheme } from './src/useTheme'`, '+ const theme = useTheme()', '+ <Text style={[styles.note, { color: theme.quiet }]}>Note</Text>'])
})

/** The same app with names for its colours: those of the theme in its components, and constants in all styles that are made once. */
const withNames = (files) => {
  const named = (code) => code.replaceAll(`'gold'`, 'Paint.sun').replaceAll(`'red'`, 'Paint.fire').replaceAll(`'#123456'`, 'Paint.deep.sea')
  const themed = (code) => code.replace(/^((?:export default )?function \w+\(.*\) \{\n)([^]*?)^\}/gm, (all, head, body) => {
    const its = body.replaceAll(`'#eeeeee'`, 'theme.card').replaceAll(`'#123456'`, 'theme.quiet')
    return its === body ? all : `${head}  const theme = useTheme()\n${its}}`
  })
  const app = named(themed(files['App.tsx'])).replace('import { shared, Space }', 'import { Paint, shared, Space }')
  return {
    ...files,
    'App.tsx': app.includes('useTheme()') ? app.replace(/^(import .* from '\.\/src\/shared'\n)/m, `$1import { useTheme } from './src/useTheme'\n`) : app,
    'src/shared.ts': named(files['src/shared.ts']).replace('export const shared', `export const Paint = { sun: '#ffd700', fire: '#ff0000', deep: { sea: '#123456' } }\nexport const shared`),
    'src/theme.ts': APP['src/theme.ts'],
    'src/useTheme.ts': APP['src/useTheme.ts'],
  }
}

test('in apps that are put together at random every colour goes where it is chosen for as well', async () => {
  let sum = 0
  for (const seed of [3, 18, 42, 57, 77]) {
    const { wrong, tried } = await paintAll(withNames(appBy(seed)), { most: 5 })
    assert.deepEqual(wrong, [], `app ${seed}`)
    sum += tried
  }
  assert.ok(sum > 150, `${sum} colours`)
})

test('in apps that are put together at random a look brings its colours for both themes', async () => {
  const wrong = []
  let named = 0
  for (const seed of [7, 119, 146, 151, 169, 236, 298]) {
    const app = phoneWith(withNames(appBy(seed)))
    const [page, dark] = [await app.show(), await app.draw('dark')]
    knowSteps(page.model.theme)
    const all = blocksOn(page)
    for (const [n, from] of all.entries()) for (const to of [1, 2, 3].map((step) => all[(n + step) % all.length])) {
      // What a copy of a component is told from outside covers what the component says.
      const { isGiven, isSwapped } = page.written.native.tags[to.id]?.style ?? {}
      if (from.isText !== to.isText || from.one === to.one || isGiven || isSwapped) continue
      const { edits } = giveLooks(page.model, takeLook(page.model, from.el, from.one, page), [{ id: to.id, dom: to.one }], page)
      const lines = edits.flatMap(({ changes }) => Object.values(changes).flatMap(({ color, css }) => (color ? Object.keys(css) : [])))
      if (!lines.length) continue
      named++
      for (const edit of edits) await app.edit(edit)
      const after = await app.draw('dark')
      app.clear()
      const [was, is] = [dark.all[page.all.indexOf(from.one)], after.all[page.all.indexOf(to.one)]]
      for (const line of lines) if (dark.valueOf(was, line) !== after.valueOf(is, line)) wrong.push(`${seed} ${from.id} → ${to.id}: ${line} is ${after.valueOf(is, line)}, and not ${dark.valueOf(was, line)}`)
    }
  }
  assert.deepEqual(wrong, [])
  assert.ok(named > 30, `${named} looks`)
})

test('the panel knows which theme a page shows, and which of the colours are there', async () => {
  const app = phoneWith(APP)
  for (const scheme of ['light', 'dark']) {
    const { doc, model, written } = await app.show(scheme)
    const spots = spotsOn(doc, written.native)
    assert.deepEqual(spots.map(({ name }) => name), ['COLORS.white', 'COLORS.primary', 'COLORS.primary', null, 'theme.text', 'theme.quiet'])
    assert.equal(nativeTheme(doc, model.skin, spots), THEMES[scheme])
    // What the code works out is there by what the page is painted with.
    const names = new Map(model.skin.colors.map(({ name }) => [name, valueIn(model, name, scheme)]))
    assert.deepEqual([...paintedOn(doc, spots, names)].toSorted(), ['COLORS.primary', 'COLORS.white', ...THEMED].toSorted())
  }
  // A page without any of these colours shows what the computer has.
  const plain = await phoneWith({ ...APP, 'App.tsx': `import { Text } from 'react-native'\nexport default function App() {\n  return <Text>Plain</Text>\n}\n` }).show('dark')
  assert.equal(nativeTheme(plain.doc, plain.model.skin, spotsOn(plain.doc, plain.written.native)), 'dark')
})

test('a colour that is tried on is seen wherever the page has it, and taken off again', async () => {
  const { doc, all, model, written } = await phoneWith(APP).show()
  const pages = [{ doc, spots: spotsOn(doc, written.native) }]
  const styled = () => all.filter((one) => one.style.cssText).map((one) => `${one.textContent}: ${one.style.cssText}`)
  const on = (prop, theme = null) => ({ color: '#00ff00', text: '#00ff00', on: [{ prop, theme }] })
  tryNative(pages, model.skin, on('COLORS.primary'))
  assert.deepEqual(styled(), ['Title: color: #00ff00 !important;', 'Other: color: #00ff00 !important;'])
  // The code works this one out, and only one colour looks so. Another one goes off before it comes.
  tryNative(pages, model.skin, on('theme.card', ''))
  assert.deepEqual(styled(), ['In a cardQuiet: background-color: #00ff00 !important;'])
  // The page shows the light theme, and has nothing of the dark one.
  tryNative(pages, model.skin, on('theme.text', 'dark'))
  assert.deepEqual(styled().filter((one) => one.includes('#00ff00')), [])
  tryNative([], model.skin, null)
  assert.deepEqual(styled().filter((one) => one.includes('important')), [])
})

test('a colour stays tried on until the page has it from the code', async () => {
  const app = phoneWith(APP)
  const { doc, model, written } = await app.show()
  const trial = { color: '#00ff00', text: '#00ff00', on: [{ prop: 'COLORS.primary', theme: null }] }
  tryNative([{ doc, spots: spotsOn(doc, written.native) }], model.skin, trial)
  let isDone = false
  const done = hasCome(doc, written.native, trial).then(() => (isDone = true))
  await new Promise((resolve) => setTimeout(resolve, 120))
  assert.equal(isDone, false)
  const { file, way } = model.skin.colors.find(({ name }) => name === 'COLORS.primary').values[''].at[0]
  await app.edit({ type: 'token', file, way, value: '#00ff00', name: 'COLORS.primary' })
  const next = await app.draw()
  Object.assign(doc, { __reactContainer$1: next.doc.__reactContainer$1 })
  Object.assign(doc.defaultView, { __tasweerLook: next.doc.defaultView.__tasweerLook })
  await done
  assert.equal(isDone, true)
  tryNative([], model.skin, null)
})

test('words are read on the colour that they are for', () => {
  const grounds = { 'COLORS.onPrimary': 'COLORS.primary', 'colors.primaryForeground': 'colors.primary', 'theme.text': 'theme.background', 'theme.textSecondary': 'theme.background', TEXT: 'BACKGROUND', 'theme.card': null }
  assert.deepEqual(Object.fromEntries(Object.keys(grounds).map((name) => [name, groundOf(name)])), grounds)
})
