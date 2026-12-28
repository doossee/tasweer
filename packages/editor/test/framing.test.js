import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.window = {}
const { cutOf, pulled, regionOf } = await import('../src/lib/framing.ts')

const box = (width, height, left = 0, top = 0) => ({ left, top, right: left + width, bottom: top + height })
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`)

test('a frame shows the part of a picture that its place says', () => {
  const lies = (place, zoom) => {
    const { whole, at } = cutOf(box(100, 100, 10, 20), { width: 400, height: 200 }, place, zoom)
    return [whole.left, whole.top, whole.right, whole.bottom, at.x, at.y]
  }
  assert.deepEqual(lies('50% 50%'), [-40, 20, 160, 120, 50, 50])
  assert.deepEqual(lies('0% 50%'), [10, 20, 210, 120, 0, 50])
  assert.deepEqual(lies({ x: 100, y: 50 }), [-90, 20, 110, 120, 100, 50])
  assert.deepEqual(lies('-20px 50%').slice(0, 5), [-10, 20, 190, 120, 20], 'a place in pixels')
  assert.deepEqual(lies('50% 0%', 1), [-140, 20, 260, 220, 50, 0], 'a picture of its own size')
})

test('a picture that is all there, or nearly so, needs no moving', () => {
  assert.equal(cutOf(box(200, 100), { width: 400, height: 200 }, '50% 50%'), null)
  assert.equal(cutOf(box(200, 100), { width: 400, height: 204 }, '50% 50%'), null)
  assert.equal(cutOf(box(200, 100), { width: 100, height: 50 }, '50% 50%', 1), null, 'one that is smaller than its frame')
  assert.ok(cutOf(box(200, 100), { width: 400, height: 220 }, '50% 50%'))
})

test('a picture goes with the hand, and its ends and the middle hold it', () => {
  const cut = cutOf(box(100, 100), { width: 200, height: 100 }, '50% 50%')
  assert.deepEqual(pulled(cut, 20, 30), { x: 30, y: 50 }, 'it only goes where something is cut off')
  assert.deepEqual(pulled(cut, 70, 0), { x: 0, y: 50 }, 'and no farther than it ends')
  assert.deepEqual(pulled(cut, -47, 0, 6), { x: 100, y: 50 })
  assert.deepEqual(pulled(cut, -5, 0, 6), { x: 50, y: 50 })
  assert.deepEqual(pulled(cut, -7, 0, 6), { x: 57, y: 50 })
})

test('a part is cut so that the frame shows the same, wherever the code lays a picture', () => {
  /** What is seen, in the pixels of the picture. */
  const seen = ({ frame, whole }, { width }) => {
    const by = (whole.right - whole.left) / width
    return [frame.left - whole.left, frame.top - whole.top, frame.right - whole.left, frame.bottom - whole.top].map((n) => n / by)
  }
  const size = { width: 1600, height: 900 }
  const shares = [0, 20, 50, 85, 100]
  for (const frame of [box(300, 300, 5, 7), box(900, 200)]) for (const now of shares) for (const then of shares) {
    const said = `${now} instead of ${then}`
    const cut = cutOf(frame, size, { x: now, y: now })
    const part = regionOf(cut, { x: then, y: then }, size)
    assert.ok(part.left > -1e-6 && part.top > -1e-6 && part.left + part.width < size.width + 1e-6 && part.top + part.height < size.height + 1e-6, said)
    // Nothing is cut off when the ends of the picture are to be seen.
    const [left, top, right, bottom] = seen(cutOf(frame, part, { x: then, y: then }) ?? { frame, whole: frame }, part)
    seen(cut, size).forEach((n, i) => near([part.left + left, part.top + top, part.left + right, part.top + bottom][i], n, said))
    if (now === then) near(part.width * part.height, size.width * size.height, 'one that lies as before stays whole')
  }
})
