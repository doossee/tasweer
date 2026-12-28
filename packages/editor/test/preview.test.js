import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { preview, without } = await import('../src/lib/preview.ts')

test('a look is taken off again, but not what the page itself has written meanwhile', () => {
  const [hero, card] = ['url("/hero.jpg")', ''].map((backgroundImage) => ({ style: { backgroundImage, transition: 'all 1s' } }))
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
