import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { drop, keepPreview, preview, without } = await import('../src/lib/preview.ts')

test('a look is taken off again, but not what the page itself has written meanwhile', () => {
  const [hero, card] = ['url("/hero.jpg")', ''].map((backgroundImage) => ({ style: { backgroundImage, transition: 'all 1s' }, getBoundingClientRect: () => {} }))
  const read = () => [hero, card].map(({ style }) => style.backgroundImage)
  preview([hero, card], { backgroundImage: 'url("/tried.jpg")' })
  assert.deepEqual(read(), ['url("/tried.jpg")', 'url("/tried.jpg")'])
  assert.deepEqual(without(read), ['url("/hero.jpg")', ''])
  assert.equal(without(() => hero.style.transition), 'none', 'on its way to another look it would have neither')
  assert.deepEqual([...read(), hero.style.transition], ['url("/tried.jpg")', 'url("/tried.jpg")', 'all 1s'])

  hero.style.backgroundImage = 'url("/new.jpg")'
  assert.deepEqual(without(read), ['url("/new.jpg")', ''])
  assert.deepEqual(read(), ['url("/new.jpg")', 'url("/tried.jpg")'])
  preview([], null)
  assert.deepEqual(read(), ['url("/new.jpg")', ''])
  assert.deepEqual(without(read), read(), 'nothing is tried any more')
})

/** An element of a page that says a colour and a size by itself, or what is laid over that. */
function element(own) {
  const dom = { style: { color: '', width: '', transition: '' }, isConnected: true, getBoundingClientRect() {} }
  const said = (name) => dom.style[name] || own[name]
  dom.ownerDocument = { head: {}, defaultView: { getComputedStyle: () => ({ get color() { return said('color') }, get width() { return said('width') } }) } }
  return { dom, own }
}
const seen = ({ dom }) => { const { color, width } = dom.ownerDocument.defaultView.getComputedStyle(dom); return [color, width] }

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
