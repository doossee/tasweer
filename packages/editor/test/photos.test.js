import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

// The window of the editor: nothing of a page that is not in its own window has any look here.
globalThis.window = { getComputedStyle: () => ({ backgroundImage: '' }) }
const { pictureIn } = await import('../src/lib/photos.ts')

test('a picture in a frame is found, also while its page is being loaded anew', () => {
  for (const defaultView of [{ getComputedStyle: () => ({ backgroundImage: 'none' }) }, null]) {
    const photo = { localName: 'img', textContent: '', ownerDocument: { defaultView } }
    const frame = { localName: 'span', textContent: '', ownerDocument: { defaultView }, querySelectorAll: () => [photo] }
    assert.equal(pictureIn({ doms: [frame] }), photo)
  }
})

test('a drawing of the code is one thing, however many lines it has', () => {
  const ownerDocument = { defaultView: { getComputedStyle: () => ({ backgroundImage: 'none' }) } }
  const svg = { localName: 'svg', textContent: 'Чашка', ownerDocument }
  // Its name is for those who cannot see it, and is no word of the link around it.
  const link = (more = '') => ({ localName: 'a', textContent: `Чашка ${more}`, ownerDocument, querySelectorAll: () => [svg] })
  const isIt = (dom) => dom === svg
  for (const dom of [svg, link()]) assert.equal(pictureIn({ doms: [dom] }, isIt), svg)
  assert.equal(pictureIn({ doms: [link('кофе')] }, isIt), null)
  assert.equal(pictureIn({ doms: [svg] }), null)
})
