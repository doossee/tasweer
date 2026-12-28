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
