import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'
import { inline } from './page.js'

const { drop, keepPreview, preview, without } = await import('../src/lib/preview.ts')

test('a look is taken off again, but not what the page itself has written meanwhile', () => {
  const [hero, card] = ['url("/hero.jpg")', ''].map((backgroundImage) => ({ style: inline({ backgroundImage, transition: 'all 1s' }), getBoundingClientRect: () => {} }))
  const read = () => [hero, card].map(({ style }) => style.backgroundImage)
  preview([hero, card], { backgroundImage: 'url("/tried.jpg")' })
  assert.deepEqual(read(), ['url("/tried.jpg")', 'url("/tried.jpg")'])
  assert.deepEqual(without(read), ['url("/hero.jpg")', ''])
  assert.equal(without(() => hero.style.transition), 'none', 'on its way to another look it would have neither')
  assert.deepEqual([...read(), hero.style.transition], ['url("/tried.jpg")', 'url("/tried.jpg")', 'all 1s'])
  // What is pulled by a handle moves at once, and has its own way to move again when it is let go.
  preview([hero, card], { backgroundImage: 'url("/pulled.jpg")', transition: 'none' })
  without(read)
  drop()
  assert.deepEqual([...read(), hero.style.transition], ['url("/hero.jpg")', '', 'all 1s'])
  preview([hero, card], { backgroundImage: 'url("/tried.jpg")' })

  hero.style.backgroundImage = 'url("/new.jpg")'
  assert.deepEqual(without(read), ['url("/new.jpg")', ''])
  assert.deepEqual(read(), ['url("/new.jpg")', 'url("/tried.jpg")'])
  preview([], null)
  assert.deepEqual(read(), ['url("/new.jpg")', ''])
  assert.deepEqual(without(read), read(), 'nothing is tried any more')

  // The page may write the very same, `style={{ backgroundImage }}`, and then it is its own.
  preview([card], { backgroundImage: 'url("/tried.jpg")' })
  card.style.setProperty('background-image', 'url("/tried.jpg")')
  preview([], null)
  assert.equal(card.style.backgroundImage, 'url("/tried.jpg")')
})

/** An element of a page that says a colour and a size by itself, or what is laid over that. With `10px!` a class wins over all that is not important. */
function element(own) {
  const dom = { style: inline({ color: '', width: '', transition: '' }), isConnected: true, getBoundingClientRect() {} }
  const said = (name) => (dom.style[name] && (dom.style.important.has(name) || !/!$/.test(own[name])) ? dom.style[name] : own[name].replace(/!$/, ''))
  dom.ownerDocument = { head: {}, defaultView: { getComputedStyle: () => ({ get color() { return said('color') }, get width() { return said('width') } }) } }
  return { dom, own }
}
const seen = ({ dom }) => { const { color, width } = dom.ownerDocument.defaultView.getComputedStyle(dom); return [color, width] }

test('a look is seen also over a class that wins over everything else', () => {
  const title = element({ color: 'black', width: '10px!' })
  title.dom.style.width = '20px'
  assert.deepEqual(seen(title), ['black', '10px'])
  title.dom.style.width = ''
  preview([title.dom], { width: '20px' })
  assert.deepEqual([seen(title), without(() => seen(title)), seen(title)], [['black', '20px'], ['black', '10px'], ['black', '20px']])
  preview([], null)
  assert.deepEqual([seen(title), title.dom.style.width], [['black', '10px'], ''])
})

test('what was chosen stays on the page until the code has it', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  globalThis.MutationObserver = class { observe() {} disconnect() {} }
  const title = element({ color: 'black', width: '10px' })
  const ask = () => t.mock.timers.tick(60)

  preview([title.dom], { color: 'red' })
  keepPreview([title.dom])
  // The list closes after a choice, and shows none any more.
  preview([], null)
  assert.deepEqual(seen(title), ['red', '10px'])
  // The next thing is tried and chosen meanwhile.
  preview([title.dom], { color: 'blue', width: '20px' })
  assert.deepEqual(seen(title), ['blue', '20px'])
  preview([], null)
  assert.deepEqual(seen(title), ['red', '10px'])
  preview([title.dom], { width: '20px' })
  keepPreview([title.dom])
  ask()
  assert.deepEqual(seen(title), ['red', '20px'], 'nothing has come yet')
  title.own.color = 'red'
  ask()
  assert.deepEqual([title.dom.style.color, seen(title)], ['', ['red', '20px']], 'the code has the first, and the second is still waited for')
  title.own.width = '20px'
  ask()
  assert.deepEqual([title.dom.style.width, seen(title)], ['', ['red', '20px']])
})

test('an element of an app that stands for another widget by now tells nothing of what was chosen', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const words = element({ color: 'black', width: '10px' })
  words.dom.tasweer = ['lib/a.dart:3:5']
  const said = []
  preview([words.dom], { width: '20px' })
  keepPreview([words.dom], { isTaken: () => true, isHere: () => true, onLost: () => said.push('lost') })
  t.mock.timers.tick(60)
  assert.deepEqual(seen(words), ['black', '20px'])
  // A box has come around the words, and that is the block now.
  words.dom.tasweer = []
  t.mock.timers.tick(60)
  assert.deepEqual([words.dom.style.width, seen(words), said], ['', ['black', '10px'], []])
})

test('the last choice counts, and one that comes to nothing goes away alone', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const title = element({ color: 'black', width: '10px' })
  preview([title.dom], { color: 'red' })
  const first = keepPreview([title.dom])
  preview([title.dom], { color: 'blue' })
  keepPreview([title.dom])
  title.own.color = 'blue'
  t.mock.timers.tick(60)
  assert.deepEqual([title.dom.style.color, seen(title)], ['', ['blue', '10px']], 'the first one is not shown again')
  first()
  assert.deepEqual(seen(title), ['blue', '10px'])

  preview([title.dom], { width: '20px' })
  keepPreview([title.dom])
  preview([title.dom], { color: 'red' })
  const refused = keepPreview([title.dom])
  refused()
  assert.deepEqual(seen(title), ['blue', '20px'])
  drop()
  assert.deepEqual([seen(title), without(() => seen(title))], [['blue', '10px'], ['blue', '10px']])
  preview([], null)
  assert.equal(keepPreview([title.dom])(), undefined, 'there is nothing to keep')
})

test('a class that something else wins over is said in a stronger way, and the page shows the choice all the while', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  let at = 0
  t.mock.method(performance, 'now', () => at)
  let tell
  globalThis.MutationObserver = class { constructor(come) { tell = come } observe() {} disconnect() {} }
  const title = element({ color: 'black', width: '10px' })
  const pass = (ms) => { for (let left = ms; left > 0; left -= 50) { at += 50; t.mock.timers.tick(50) } }
  const said = []
  let [isTaken, isHere] = [true, true]
  const choose = (width) => {
    said.length = 0
    preview([title.dom], { width })
    keepPreview([title.dom], { isTaken: () => isTaken, isHere: () => isHere, onWeak: (dom) => Boolean(said.push(dom === title.dom ? 'stronger' : 'another')), onLost: () => said.push('lost') })
  }

  choose('20px')
  tell()
  pass(900)
  assert.deepEqual([said, seen(title)], [[], ['black', '20px']])
  pass(200)
  assert.deepEqual([said, seen(title)], [['stronger'], ['black', '20px']])
  title.own.width = '20px'
  tell()
  pass(50)
  assert.deepEqual([said, title.dom.style.width, seen(title)], [['stronger'], '', ['black', '20px']])

  choose('30px')
  tell(), pass(1100), tell(), pass(1100)
  assert.deepEqual([said, seen(title)], [['stronger', 'lost'], ['black', '20px']])
  pass(5000)
  assert.deepEqual(said, ['stronger', 'lost'])

  // The class is there before its styles are.
  isHere = false
  choose('40px')
  tell(), pass(3000)
  assert.deepEqual([said, seen(title)], [[], ['black', '40px']])
  isHere = true
  pass(1100)
  assert.deepEqual(said, ['stronger'])
  drop()

  // What changes before the code has the choice is about something else, however long that takes.
  isTaken = false
  choose('60px')
  tell(), pass(9000)
  assert.deepEqual([said, seen(title)], [[], ['black', '60px']])
  isTaken = true
  pass(900)
  assert.deepEqual(said, [])
  pass(200)
  assert.deepEqual(said, ['stronger'])
  // Another choice for the same has taken over meanwhile.
  choose('50px')
  pass(50)
  title.own.width = '50px'
  pass(3000)
  assert.deepEqual([said, seen(title)], [[], ['black', '50px']])
})
