// How the blocks of an app on React Native look, and where another look of them goes. The app is drawn from its own code here, so a change goes all the way: from the panel into the code, and from there back to the page.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { knowSteps } from 'tasweer/classes'
import { phoneWith } from './phone.js'
import { appBy } from './random-app.js'

const { giveLooks, takeLook } = await import('../src/lib/look.ts')
const { sideChanges, sidesOf } = await import('../src/lib/sides.ts')
const { stepsOf } = await import('../src/lib/properties.ts')

const APP = {
  'App.tsx': `import { Link } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Card } from './src/Card'
import { shared } from './src/shared'

const frame = { borderWidth: 1, borderColor: '#cccccc' }

export default function App() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { gap: 8 }]}>
      <Card title="Coffee" style={{ margin: 8 }} />
      <Card title="Tea" isOpen />
      <Card title="Water" style={styles.wide} />
      <Text style={styles.title}>Other</Text>
      <Text style={[styles.title, shared.quiet]}>Quiet <Text style={{ fontWeight: '700' }}>loud</Text></Text>
      <View style={[frame, { paddingHorizontal: 10 }]}><Text>In a frame</Text></View>
      <View style={frame}><Text style={shared.quiet}>Also</Text></View>
      <Link href="/tea" style={styles.link}>Tea</Link>
      <Link href="/more" asChild><Pressable style={styles.button}><Text>More</Text></Pressable></Link>
      <Animated.View style={[styles.box, { opacity: 0.5 }]} />
      <Pressable />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'white' },
  page: { padding: 16 },
  title: { fontSize: 18, lineHeight: 24 },
  wide: { paddingHorizontal: 24, marginTop: 4 },
  link: { color: 'blue' },
  button: { padding: 8, paddingLeft: 12, borderRadius: 6 },
  box: { width: 50, height: 50 },
})
`,
  'src/Card.tsx': `import { StyleSheet, Text, View } from 'react-native'
import { shared } from './shared'

export function Card({ title, isOpen, style }) {
  return (
    <View style={[styles.card, isOpen && styles.open, style]}>
      <Text style={[styles.title, { color: isOpen ? 'red' : 'black' }]}>{title}</Text>
      <Text style={{ fontSize: 12 }}>Small</Text>
      <Label>Plain</Label>
      <Label style={shared.quiet}>Quiet</Label>
    </View>
  )
}
function Label({ children, style, ...rest }) {
  return <Text {...rest} style={[{ fontSize: 13 }, style]}>{children}</Text>
}

const styles = StyleSheet.create({
  card: { padding: 12, borderRadius: 8 },
  title: { fontSize: 18 },
  open: { backgroundColor: 'gold', paddingVertical: 20 },
})
`,
  'src/shared.ts': `import { StyleSheet } from 'react-native'

export const shared = StyleSheet.create({ quiet: { color: '#808080', marginTop: 2 }, row: { flexDirection: 'row' } })
`,
}
const SIDES = ['top', 'right', 'bottom', 'left']
/** What is asked of every block: a class that the panel gives, the lines that it is about, and what the page has to show then. */
const CHANGES = {
  radius: ['rounded-[7px]', ['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => `border-${corner}-radius`), '7px'],
  fontSize: ['text-[19px]', ['font-size'], '19px'],
  color: ['text-[#010203]', ['color'], '#010203'],
  p: ['p-[11px]', SIDES.map((side) => `padding-${side}`), '11px'],
  px: ['px-[7px]', ['padding-left', 'padding-right'], '7px'],
  mt: ['mt-[11px]', ['margin-top'], '11px'],
  gap: ['gap-[11px]', ['row-gap', 'column-gap'], '11px'],
  borderWidth: ['border-[3px]', SIDES.map((side) => `border-${side}-width`), '3px'],
}
/** Words that stand among others have these from them. */
const PASSED = ['color', 'font-size', 'line-height']
/** The change of a property as the panel asks for it: of the sides of a box all are told anew. */
const wishOf = (look, property, util) => { const sides = sidesOf(property); return sides ? sideChanges(sides, look.slot.classes, '', util) : { [`/${property}`]: util } }
const about = { name: 'Block', piece: '', id: 'any' }
const short = ({ of, prop, nth, isLast, isInTag, exact }) => [of ?? (nth === undefined ? 'new' : `${prop}/${nth}`), isLast && 'behind all', isInTag && 'in the tag', exact && `with ${exact}`].filter(Boolean).join(' ')
/** Where the change of a property goes, the best place first. Null where there is none. */
const placesOf = (look, property, util = CHANGES[property][0]) => Object.values(look.editOf(wishOf(look, property, util), about)?.changes ?? {}).at(-1)?.ways.map(short) ?? null

/** Gives each block of an app another look, one property after another. `wrong` is what the page does not show as the editor has said, and `nowhere` the looks that it has no place for. */
async function tryAll(files) {
  const app = phoneWith(files)
  const before = await app.show()
  const names = [...new Set(Object.values(CHANGES).flatMap(([, names]) => names)), 'line-height', 'background-color', 'opacity', 'margin-left', 'width']
  const shotOf = (page) => page.all.map((one) => names.map((name) => page.valueOf(one, name)))
  const was = shotOf(before)
  const [wrong, nowhere] = [[], []]
  let tried = 0
  for (const [id, nodes] of before.tree.byId) for (const nth of nodes.keys()) {
    const own = before.look(id, nth)
    if (!own) continue
    for (const isAll of own.places ? [true, false] : [false]) for (const [property, [util, every, value]] of Object.entries(CHANGES)) {
      const look = own.read(isAll)
      // A gap of one way and the line of one side are settings of their own once they are said, and so they are with classes.
      const isApart = (name) => new RegExp(property === 'gap' ? `\\bgap-${name === 'row-gap' ? 'y' : 'x'}-` : `\\bborder-${name[7]}(-|\\s|$)`).test(look.slot.classes)
      const lines = /^(gap|borderWidth)$/.test(property) ? every.filter((name) => !isApart(name)) : every
      if (!lines.length || !look.only.includes(property)) continue
      const edit = look.editOf(wishOf(look, property, util), { ...about, id })
      const told = `${id}#${nth} ${isAll ? 'all' : 'own'} ${property}`
      if (!edit) { nowhere.push(told); continue }
      tried++
      const on = look.whose(property)
      const promised = new Set([on, ...look.alikeBy(property, null)])
      // Whoever uses the component has said this of the copy, or the block itself has more to say than what it has in common with others.
      const isElsewhere = (isAll && own.hasOwn) || own.isGiven([property])
      await app.edit(edit)
      const after = await app.draw()
      const is = shotOf(after)
      before.all.forEach((one, i) => {
        const [had, shown] = [was, is].map((all) => (name) => all[i][names.indexOf(name)])
        if (one === on && !isElsewhere) {
          const { phone } = after.saidOf(after.all[i])
          for (const name of lines) if (shown(name) !== value || phone.get(name) !== value) wrong.push(`${told}: ${name} is ${shown(name)}, and ${phone.get(name)} on a phone`)
        } else if (one !== on && promised.has(one) && [...lines, ...(property === 'fontSize' ? ['line-height'] : [])].every((name) => shown(name) === had(name) && shown(name) !== value)) wrong.push(`${told}: not seen at "${one.textContent}"`)
        let from = one
        while (from && !promised.has(from)) from = from.parentElement
        const isMeant = (name) => Boolean(from) && (lines.includes(name) || (property === 'fontSize' && name === 'line-height')) && (from === one || PASSED.includes(name))
        for (const [n, name] of names.entries()) if (was[i][n] !== is[i][n] && !isMeant(name)) wrong.push(`${told}: ${name} at "${one.textContent}" as well, ${was[i][n]} → ${is[i][n]}`)
      })
      app.clear()
    }
  }
  return { wrong, nowhere, tried }
}

test('another look of any block is seen where the editor says, in the browser and on a phone', async () => {
  const { wrong, nowhere, tried } = await tryAll(APP)
  // What makes a title quiet is no matter of the titles.
  assert.deepEqual([wrong, nowhere], [[], ['App.tsx:16:7#0 all color', 'App.tsx:16:7#0 all mt']])
  assert.ok(tried > 250, `${tried} changes`)
})

test('in apps that are put together at random another look is seen where the editor says as well', async () => {
  let sum = 0
  for (const seed of [18, 23, 42, 57, 77, 92]) {
    const { wrong, tried } = await tryAll(appBy(seed))
    assert.deepEqual(wrong, [], `app ${seed}`)
    sum += tried
  }
  assert.ok(sum > 500, `${sum} changes`)
})

/** A page with these blocks, where `styles` are the lines of its sheet. */
const pageWith = async (shown, styles, { made = '', imports = '' } = {}) => {
  const app = phoneWith({ 'App.tsx': `import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Link } from 'expo-router'
import Animated from 'react-native-reanimated'${imports}
${made}
export default function App() {
  return <View>
${shown}
  </View>
}
const styles = StyleSheet.create({
${styles}
})
` })
  const page = await app.show()
  /** A block by its tag: the n-th one in the code. */
  const idOf = (tag, n = 0) => Object.values(page.model.elements).filter((one) => one.tag === tag)[n].id
  return { app, page, idOf, at: (tag, n, nth) => page.look(idOf(tag, n), nth) }
}
/** What another look makes of the code. */
const written = async (app, edit) => { await app.edit(edit); const diff = app.diff('App.tsx'); app.clear(); return diff }

test('a style that only one block has is changed itself, and one that several have only for all of them', async () => {
  const { app, page, at } = await pageWith(`
    <Text style={styles.title}>One</Text>
    <Text style={styles.title}>Two</Text>
    <Text style={[styles.title, { opacity: 0.5 }]}>Three</Text>
    <Text style={styles.note}>Four</Text>
    <Text>Five</Text>`, `title: { fontSize: 18 }, note: { fontSize: 12 }`)
  const [one, , three, four, five] = [0, 1, 2, 3, 4].map((n) => at('Text', n))
  assert.deepEqual([one, three, four, five].map(({ places, hasOwn }) => [places, hasOwn]), [[3, false], [3, true], [0, true], [0, false]])
  assert.deepEqual([one.read(true), one.read(false), three.read(false), four.read(false)].map(({ slot }) => slot.classes), ['text-lg', '', 'opacity-50', 'text-xs'])
  assert.deepEqual(one.alike().map((other) => other.textContent), ['Two', 'Three'])
  assert.deepEqual([placesOf(one.read(true), 'color'), placesOf(one.read(false), 'color')], [['styles.title'], ['new', 'new in the tag']])
  // What stands in the tag is changed there.
  assert.deepEqual(placesOf(three.read(false), 'color'), ['style/0', 'new', 'new in the tag'])
  assert.deepEqual([placesOf(four.read(false), 'color'), placesOf(five.read(false), 'color')], [['styles.note', 'new', 'new in the tag'], ['new', 'new in the tag']])
  assert.equal(one.read(false).editOf({ '/fontSize': null }, about), null, 'what the others have is not taken from this one alone')

  assert.equal(await written(app, one.read(true).editOf({ '/color': 'text-[#ff0000]' }, { ...about, id: one.doms.length && page.tree.byDom.get(one.doms[0]).id })), "- title: { fontSize: 18 }, note: { fontSize: 12 }\n+ title: { fontSize: 18, color: '#ff0000' }, note: { fontSize: 12 }")
})

test('what the code puts on for a while keeps its say, and a narrower name wins over a wider one', async () => {
  const { at } = await pageWith(`
    <View style={[styles.card, isOn && styles.on]} />
    <View style={[styles.box, { paddingTop: 2 }]} />
    <View style={styles.other} />`, `card: { padding: 12 }, on: { paddingVertical: 20 }, box: { padding: 4, marginLeft: 3 }, other: { opacity: 1 }`, { made: 'const isOn = true' })
  const [card, box] = [at('View', 1).read(false), at('View', 2).read(false)]
  assert.equal(card.slot.classes, 'px-3 py-5')
  // The last one that says some of it gets all sides. Beneath it they need names of their own.
  assert.deepEqual(placesOf(card, 'p'), ['styles.on', 'styles.card with padding-top,padding-bottom', 'new with padding-top,padding-bottom', 'new in the tag with padding-top,padding-bottom'])
  assert.deepEqual(placesOf(card, 'mt'), ['styles.card', 'new', 'new in the tag'])
  assert.deepEqual(placesOf(box, 'p'), ['style/0', 'new with padding-top', 'new in the tag with padding-top'])
  assert.deepEqual(placesOf(box, 'px'), ['styles.box', 'style/0', 'new', 'new in the tag'])
})

test('what scrolls has the room around its content in another style than its own look', async () => {
  const { app, at, idOf } = await pageWith(`
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}><Text>One</Text></ScrollView>
    <ScrollView><Text>Two</Text></ScrollView>`, `screen: { opacity: 0.9 }, content: { padding: 16 }`)
  const [look, bare] = [at('ScrollView', 0).read(false), at('ScrollView', 1).read(false)]
  assert.equal(look.slot.classes, 'opacity-90 p-4')
  assert.deepEqual(['p', 'gap', 'radius'].map((property) => placesOf(look, property)[0]), ['styles.content', 'styles.content', 'styles.screen'])
  const edit = bare.editOf({ '/p': 'p-2' }, { ...about, id: idOf('ScrollView', 1) })
  assert.match(await written(app, edit), /\+ <ScrollView contentContainerStyle=\{styles\.\w+\}><Text>Two/)
})

test('a phone counts the height of a line in pixels, and it goes with the letters', async () => {
  const { app, at, idOf } = await pageWith(`
    <Text style={styles.text}>One</Text>
    <Text style={styles.plain}>Two</Text>`, `text: { fontSize: 20, lineHeight: 30 },\nplain: { fontSize: 20 },`)
  const [look, plain] = [at('Text', 0).read(false), at('Text', 1).read(false)]
  const say = async (look, n, changes) => (await written(app, look.editOf(changes, { ...about, id: idOf('Text', n) }))).split('\n').at(-1)
  assert.equal(await say(look, 0, { '/fontSize': 'text-[30px]' }), '+ text: { fontSize: 30, lineHeight: 45 },')
  assert.equal(await say(look, 0, { '/fontSize': 'text-[30px]', '/leading': 'leading-[32px]' }), '+ text: { fontSize: 30, lineHeight: 32 },')
  assert.equal(await say(look, 0, { '/leading': 'leading-tight' }), '+ text: { fontSize: 20, lineHeight: 25 },')
  assert.equal(await say(look, 0, { '/tracking': 'tracking-wide' }), '+ text: { fontSize: 20, lineHeight: 30, letterSpacing: 0.5 },')
  // Where nobody says how high it is, it is as high as the letters need.
  assert.equal(await say(plain, 1, { '/fontSize': 'text-[30px]' }), '+ plain: { fontSize: 30 },')
  // The same is shown before it is written.
  assert.deepEqual([look, plain].map((one) => one.tryOn({ fontSize: '30px' }, null).look), [{ fontSize: '30px', lineHeight: '45px' }, { fontSize: '30px' }])
})

test('a copy of a component that is told a style has it from there, and can go back to that of the component', async () => {
  const made = `function Card({ title, style }) {\n  return <View style={[styles.card, style]}><Text>{title}</Text></View>\n}\nfunction Foot() {\n  return <View style={styles.foot} />\n}\nfunction Shut() {\n  return <View><Text>Shut</Text></View>\n}`
  const { app, page, at, idOf } = await pageWith(`
    <Card title="One" style={{ margin: 8 }} />
    <Card title="Two" />
    <Foot />
    <Shut /><Shut />`, `card: { padding: 12, margin: 2 }, foot: { marginTop: 4 }`, { made })
  const [told, plain] = [at('Card', 0), at('Card', 1)]
  assert.deepEqual([told, plain].map((own) => own.read(false).slot.classes), ['m-2', ''])
  assert.deepEqual([told, plain].map((own) => placesOf(own.read(false), 'radius')), [['style/0', 'new', 'new in the tag'], ['new', 'new in the tag']])

  // The block inside has its own look, and knows what is not its own in this copy.
  const [first, second] = [at('View', 0, 0), at('View', 0, 1)]
  assert.equal(first.read(false).slot.classes, 'p-3 m-0.5')
  assert.deepEqual([first, second].map((own) => [own.isGiven(['m']), own.isGiven(['p'])]), [[true, false], [false, false]])
  const back = first.likeOthers(['m'])
  assert.deepEqual(back.map(({ id }) => id), [idOf('Card', 0)])
  assert.equal(await written(app, back[0]), '- <Card title="One" style={{ margin: 8 }} />\n+ <Card title="One" />')

  // One that stands in a single place is changed in what it starts with, and one that takes no style is left as it is.
  assert.deepEqual(placesOf(at('Foot').read(false), 'radius'), ['styles.foot', 'new', 'new in the tag'])
  assert.equal(page.look(idOf('Shut', 0)), null)
})

test('a link that gives its place to what is in it has the look of that', async () => {
  const { app, at, idOf } = await pageWith(`
    <Link href="/a" asChild><Pressable style={styles.button}><Text>A</Text></Pressable></Link>
    <Link href="/b" asChild style={styles.link}><Pressable><Text>B</Text></Pressable></Link>
    <Link href="/c" asChild><Pressable style={({ pressed }) => pressed && styles.button}><Text>C</Text></Pressable></Link>
    <Link href="/d" asChild><Shut /></Link><Shut />
    <Link href="/e" asChild style={{ marginTop: 4, padding: 1 }}><Pressable style={{ padding: 2 }}><Text>E</Text></Pressable></Link>`, `button: { padding: 8, borderRadius: 6 }, link: { padding: 10 }`, { made: 'function Shut() {\n  return <View><Text>Shut</Text></View>\n}' })
  const radius = (own) => own && placesOf(own.read(false), 'radius')[0]
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => radius(at('Link', n))), ['styles.button', 'styles.link', 'new', null, 'style/0'])
  // A style that is worked out is lost on its way there, and then it is the link that dresses the button.
  const edit = at('Pressable', 2).read(false).editOf({ '/radius': 'rounded-lg' }, { ...about, id: idOf('Pressable', 2) })
  assert.match(await written(app, edit), /\+ <Link style=\{styles\.\w+\} href="\/c" asChild>/)
  // The look of the link lies beneath that of the button.
  const last = at('Pressable', 3).read(false)
  assert.deepEqual([last.slot.classes, placesOf(last, 'mt'), placesOf(last, 'p')], ['p-0.5', ['style/0 with margin-top', 'new with margin-top', 'new in the tag with margin-top'], ['style/0', 'new', 'new in the tag']])
})

test('styles are known where something else makes one of them, or hands on copies', async () => {
  const { at } = await pageWith(`
    <Animated.View style={[styles.box, { opacity: 0.5 }]} />
    <Link href="/" style={[styles.link, { marginTop: 3 }]}>One</Link>`, `box: { width: 50 }, link: { color: 'blue' }`)
  const [moves, link] = [at('Animated.View', 0).read(false), at('Link', 0).read(false)]
  assert.deepEqual([moves.slot.classes, link.slot.classes], ['opacity-50 w-12.5', 'text-[#0000ff] mt-0.75'])
  assert.deepEqual([placesOf(moves, 'radius')[0], placesOf(link, 'mt')[0], placesOf(link, 'color')[0]], ['styles.box', 'style/0', 'styles.link'])
})

const LETTERS = ['color', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform']
const BOX = [...SIDES.map((side) => `padding-${side}`), 'background-color', 'border-top-left-radius', 'border-bottom-right-radius', ...SIDES.map((side) => `border-${side}-width`), 'border-left-color', 'opacity']
const plain = (value) => ({ '#ff0000': 'red', '#000000': 'rgb(0, 0, 0)', '#ffd700': 'gold', '#c0c0c0': 'silver', transparent: 'rgba(0, 0, 0, 0)' })[value] ?? value
/** Gives the look of one block to another. `off` are the lines that still differ then, and `code` the lines of App.tsx that are new. */
async function give(app, page, from, to) {
  const { edits, refused } = giveLooks(page.model, takeLook(page.model, from.el, from.one, page), [{ id: to.id, dom: to.one }], page)
  for (const edit of edits) await app.edit(edit)
  const after = await app.draw()
  const code = app.diff('App.tsx').split('\n').flatMap((line) => (line.startsWith('+ ') ? [line.slice(2)] : []))
  app.clear()
  const now = after.all[page.all.indexOf(to.one)]
  const has = (name) => plain(page.valueOf(from.one, name))
  const isScroll = [from, to].some(({ el }) => /Scroll/.test(el.tag))
  return { refused, code, off: [...(from.isText && to.isText ? LETTERS : []), ...BOX].filter((name) => plain(after.valueOf(now, name)) !== has(name) && !(name === 'border-left-color' && has('border-left-width') === '0px') && !(isScroll && name.startsWith('padding'))) }
}
const blocksOn = (page) => [...page.tree.byId].map(([id, [{ doms: [one] }]]) => ({ id, one, el: page.model.elements[id], isText: one.className.includes('css-text') }))

test('the look of a block is given to another one, and what the phone has no word for is told', async () => {
  const { app, page } = await pageWith(`
    <Text style={styles.title}>Title</Text>
    <Text style={styles.title}>Another</Text>
    <Text style={[styles.note, { color: 'red' }]}>Note</Text>
    <Text>Plain</Text>
    <View style={[styles.card, styles.loud]}><Text>In a card</Text></View>
    <View style={[styles.card, { paddingLeft: 30 }]} />
    <Pressable style={styles.button} />
    <Foot />`, `title: { fontSize: 24, lineHeight: 32, fontWeight: '700' }, note: { fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },\ncard: { padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#cccccc' }, loud: { backgroundColor: 'gold', opacity: 0.9 }, button: { paddingHorizontal: 20 }, foot: { marginTop: 4, backgroundColor: 'silver' }`, { made: 'function Foot() {\n  return <View style={styles.foot} />\n}' })
  knowSteps(page.model.theme)
  const all = blocksOn(page)
  const told = []
  for (const from of all) for (const to of all) {
    if (from.one === to.one) continue
    const name = `${from.one.textContent || from.el.tag} → ${to.one.textContent || to.el.tag}`
    const { off, refused } = await give(app, page, from, to)
    if (off.length || refused) told.push(`${name}: ${off.join()}${refused ? ` | ${refused}` : ''}`)
  }
  // Where nobody says how high a line is, the phone has no word for that.
  const high = (name) => `${name}: line-height | Не перенеслось: высота строки. Это задаёт код самого блока`
  assert.deepEqual(told, ['Note → Title', 'Note → Another', 'Plain → Title', 'Plain → Another', 'In a card → Title', 'In a card → Another'].map(high))
})

test('in apps that are put together at random a block comes out like the one whose look it gets', async () => {
  const wrong = []
  let tried = 0
  for (let seed = 1; seed <= 16; seed++) {
    const app = phoneWith(appBy(seed))
    const page = await app.show()
    knowSteps(page.model.theme)
    // Words among others have their letters from those.
    const all = blocksOn(page).filter(({ one }) => !one.parentElement.className?.includes('css-text'))
    for (const [n, from] of all.entries()) for (const to of [1, 3, 4].map((step) => all[(n + step) % all.length])) {
      // What a copy of a component is told from outside covers what the component says.
      const { isGiven, isSwapped } = page.written.native.tags[to.id]?.style ?? {}
      if (from.isText !== to.isText || from.one === to.one || isGiven || isSwapped) continue
      const { off, refused } = await give(app, page, from, to)
      tried++
      if (off.length && !refused) wrong.push(`${seed} ${from.id} → ${to.id}: ${off}`)
    }
  }
  assert.deepEqual(wrong, [])
  assert.ok(tried > 200, `${tried} pairs`)
})

test('blocks that are changed together are as one: what only they have is their own', async () => {
  const { app, page, idOf } = await pageWith(`
    <Text style={styles.title}>One</Text>
    <Text style={styles.title}>Two</Text>
    <Text style={styles.note}>Three</Text>
    <Text style={styles.note}>Four</Text>`, `title: { fontSize: 24 }, note: { fontSize: 12 }`)
  const ids = [0, 1, 2].map((n) => idOf('Text', n))
  const [first, , third] = ids.map((id) => page.look(id, 0, ids))
  assert.deepEqual([first, third].map(({ places, hasOwn }) => [places, hasOwn]), [[0, true], [2, false]])
  assert.deepEqual([placesOf(first.read(false), 'color'), placesOf(third.read(false), 'color')], [['styles.title', 'new', 'new in the tag'], ['new', 'new in the tag']])
  const edits = [first, third].map((own, i) => own.read(false).editOf({ '/color': 'text-[#ff0000]' }, { ...about, id: ids[i * 2] }))
  assert.equal(await written(app, { type: 'pieces', of: edits }), `- <Text style={styles.note}>Three</Text>
+ <Text style={[styles.note, styles.text]}>Three</Text>
- title: { fontSize: 24 }, note: { fontSize: 12 }
+ title: { fontSize: 24, color: '#ff0000' }, note: { fontSize: 12 }, text: { color: '#ff0000' }`)
})

test('a value that the code works out is left to it', async () => {
  const { at } = await pageWith(`
    <View style={{ padding: isOn ? 4 : 8, opacity: 0.5 }} />`, `other: { margin: 1 }`, { made: 'const isOn = true' })
  const own = at('View', 1)
  assert.deepEqual([own.isBound('padding-top', ''), own.isBound('opacity', '')], [true, false])
  // What is said after it counts, and the choice stays as it is.
  assert.deepEqual([placesOf(own.read(false), 'p'), placesOf(own.read(false), 'radius')], [['new in the tag', 'new behind all in the tag'], ['style/0', 'new', 'new in the tag']])
})

test('a copy of a component gives its settings and its own style to another copy', async () => {
  const made = `type Props = { kind?: 'title' | 'small'; isOld?: boolean; style?: object; children?: string }
const page = Date.now() > 0
function Words({ kind = 'small', isOld, style, children }: Props) {
  return <Text style={[kind === 'title' ? styles.title : styles.small, style]}>{children}</Text>
}`
  const { app, page, idOf } = await pageWith(`
    <Words kind="title" style={{ opacity: 0.5 }} isOld>One</Words>
    <Words>Two</Words>
    <Text>Three</Text>
    <Words kind={page ? 'title' : 'small'}>Four</Words>`, `title: { fontSize: 24 }, small: { fontSize: 12 }`, { made })
  knowSteps(page.model.theme)
  const give = (from, to) => giveLooks(page.model, takeLook(page.model, page.model.elements[from], page.tree.byId.get(from)[0].doms[0], page), [{ id: to, dom: page.tree.byId.get(to)[0].doms[0] }], page)
  const line = async ({ edits, refused }) => { assert.equal(refused, null); for (const edit of edits) await app.edit(edit); const diff = app.diff('App.tsx'); app.clear(); return diff.split('\n').filter((one) => one.startsWith('+')).join('\n') }
  const [one, two, three] = [idOf('Words', 0), idOf('Words', 1), idOf('Text', 1)]
  // What it says and whether it is an old one are no matters of looks.
  assert.equal(await line(give(one, two)), '+ <Words style={styles.words} kind="title">Two</Words>\n+ title: { fontSize: 24 }, small: { fontSize: 12 }, words: { opacity: 0.5 }')
  assert.equal(await line(give(two, one)), '+ <Words isOld>One</Words>')
  // One that the code works out stays what it is, and that is said.
  const four = idOf('Words', 2)
  assert.equal(give(one, four).refused, 'Не перенеслось: вид. Это задаёт код самого блока')
  assert.equal(give(four, two).refused, 'Не перенеслось: вид. Это задаёт код самого блока')
  // Another tag has no such settings, and gets all of it as a style.
  assert.match(await line(give(one, three)), /style=\{styles\.\w+\}>Three.*\n\+ .*: \{ fontSize: 24, opacity: 0\.5 \}/)
})

test('copies of a component come out alike line by line, whatever they say themselves', async () => {
  const made = `type Props = { isLoud?: boolean; style?: object; children?: string }
function Card({ isLoud = false, style, children }: Props) {
  return <View style={[styles.box, isLoud && styles.loud, style]}><Text>{children}</Text></View>
}
function Line({ children, ...rest }: Props) {
  return <Text style={styles.line} {...rest}>{children}</Text>
}
function Mark() {
  return <View style={styles.loud} />
}`
  const { app, page } = await pageWith(`
    <Card>Plain</Card>
    <Card style={{ borderLeftWidth: 4, borderTopLeftRadius: 9 }}>Side</Card>
    <Card isLoud>Loud</Card>
    <Card style={{ padding: 3 }}>Narrow</Card>
    <Line>Usual</Line>
    <Line style={{ color: 'red' }}>Red</Line>
    <Line style={{ fontSize: 20 }}>Big</Line>
    <Mark /><Mark />`, `box: { padding: 12, borderWidth: 1, borderRadius: 6 }, loud: { backgroundColor: 'gold' },\n  line: { fontSize: 14, lineHeight: 20, color: 'blue' }`, { made })
  knowSteps(page.model.theme)
  const copies = blocksOn(page).filter(({ el }) => /Card|Line/.test(el.tag))
  const code = {}
  for (const from of copies) for (const to of copies) {
    if (from === to || from.el.tag !== to.el.tag) continue
    const name = `${from.one.textContent} → ${to.one.textContent}`
    const { off, refused, code: lines } = await give(app, page, from, to)
    assert.deepEqual([off, refused], [[], null], name)
    code[name] = lines[0]
  }
  // Only what differs is said, and a style that says nothing any more goes.
  assert.deepEqual([code['Plain → Side'], code['Narrow → Side'], code['Loud → Narrow']], ['<Card>Side</Card>', '<Card style={{ padding: 3 }}>Side</Card>', "<Card style={{ backgroundColor: 'gold' }}>Narrow</Card>"])
  assert.equal(code['Side → Narrow'], '<Card style={{ borderLeftWidth: 4, borderTopLeftRadius: 9 }}>Narrow</Card>')
  // A style of its own takes the place of all that the component says of a line. Without one it has that again.
  assert.deepEqual([code['Usual → Red'], code['Red → Big']], ['<Line>Red</Line>', "<Line style={{ color: 'red' }}>Big</Line>"])

  // One that takes no style where it stands has a look to give all the same.
  const mark = blocksOn(page).find(({ el }) => el.tag === 'Mark')
  assert.deepEqual((await give(app, page, mark, copies[0])).off, [])
})

test('a line that another style covers stays covered when a wide name comes apart', async () => {
  const styles = ['[{ padding: 8 }, { paddingBottom: 3 }]', '[{ paddingVertical: 6 }, { paddingBottom: 3 }]', '[{ borderWidth: 1 }, { borderLeftWidth: 4 }]']
  const { app, at, idOf } = await pageWith(styles.map((style) => `    <View style={${style}} />`).join('\n'), '')
  const after = async (n, changes) => (await written(app, at('View', n).read(false).editOf(changes, { ...about, id: idOf('View', n) }))).match(/^\+ <View style=\{(.*)\} \/>$/m)[1]
  // The first one on the page is the block around them.
  assert.equal(await after(1, { '/pt': null }), '[{ paddingHorizontal: 8 }, { paddingBottom: 3 }]')
  assert.equal(await after(2, { '/pt': null }), '{ paddingBottom: 3 }')
  assert.equal(await after(3, { '/borderT': 'border-t-2' }), '[{ borderWidth: 1, borderTopWidth: 2 }, { borderLeftWidth: 4 }]')
  assert.equal(await after(3, { '/borderT': null }), '[{ borderRightWidth: 1, borderBottomWidth: 1 }, { borderLeftWidth: 4 }]')
})

test('a block is hidden in its own style, and seen again once that says nothing of it', async () => {
  const { app, at, idOf } = await pageWith(`<Text style={styles.note}>One</Text><View style={{ display: 'none', padding: 4 }} />`, `note: { color: 'red' }`)
  const turn = (own, id, util) => written(app, own.read(false).editOf({ '/display': util }, { ...about, id }))
  assert.equal(await turn(at('Text', 0), idOf('Text'), 'hidden'), `- note: { color: 'red' }\n+ note: { color: 'red', display: 'none' }`)
  assert.equal(at('View', 1).read(false).slot.classes, 'hidden p-1')
  assert.match(await turn(at('View', 1), idOf('View', 1), null), /\+ .*<View style=\{\{ padding: 4 \}\} \/>/)
})

test('the panel offers what a phone has words for', async () => {
  const { page, at } = await pageWith(`
    <Text>One</Text><TextInput />
    <ScrollView />
    <Picture source={{ uri: 'https://example.com/tea.png' }} style={{ width: 40, height: 40 }} />`, '', { imports: "\nimport { Image as Picture } from 'react-native'" })
  const has = (tag, ...some) => { const { only } = at(tag, 0).read(false); return some.filter((property) => only.includes(property)) }
  const some = ['fontSize', 'color', 'leading', 'gap', 'direction', 'p', 'pl', 'm', 'radius', 'w', 'cols', 'span', 'fit']
  assert.deepEqual(has('View', ...some), ['gap', 'direction', 'p', 'pl', 'm', 'radius', 'w'])
  assert.deepEqual(has('ScrollView', ...some), ['gap', 'direction', 'p', 'pl', 'm', 'radius', 'w'])
  assert.deepEqual(has('Text', ...some), ['fontSize', 'color', 'leading', 'p', 'pl', 'm', 'radius', 'w'])
  assert.deepEqual(has('TextInput', ...some), ['fontSize', 'color', 'leading', 'p', 'pl', 'm', 'radius', 'w'])
  assert.deepEqual(has('Picture', ...some), ['m', 'radius', 'w'])

  const steps = (property) => Object.fromEntries(stepsOf(property, page.model.theme).map(({ util, css }) => [util, css]))
  // Shares are so many percent there, and nothing goes by the window or by what is in it.
  assert.deepEqual(Object.entries(steps('w')).filter(([, css]) => !/px$/.test(css)), [['w-auto', 'auto'], ['w-full', '100%'], ['w-1/4', '25%'], ['w-1/3', '33.33%'], ['w-1/2', '50%'], ['w-2/3', '66.67%'], ['w-3/4', '75%']])
  assert.deepEqual([steps('position'), steps('overflow'), steps('display')].map(Object.keys), [['static', 'relative', 'absolute'], ['overflow-visible', 'overflow-hidden'], ['hidden']])
})
