import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

// The page of the editor tells of which kind the project is, before anything of the editor runs.
globalThis.document = { documentElement: { dataset: { platform: 'flutter' } } }
globalThis.window = {}
const { fileUrl } = await import('../src/lib/flutter.ts')
const { lookAt } = await import('../src/lib/photos.ts')

test('an app has all of its files in one folder', () => assert.equal(fileUrl('assets/images/tea.png'), '/assets/assets/images/tea.png'))

test('what there is for a new picture on the canvas, the box around it says', () => {
  /** What is told of a picture that comes after the first block in a box with this look. */
  const asked = (style, width, height, ...pictures) => {
    const root = { contains: () => true }
    const ownerDocument = { defaultView: { tasweerMirror: {}, getComputedStyle: () => ({ paddingLeft: '16px', paddingRight: '16px', alignItems: 'normal', ...style }) }, getElementById: () => root }
    const box = { ownerDocument, clientWidth: width, getBoundingClientRect: () => ({ height }) }
    return lookAt({ byId: new Map([['a', [{ doms: [{ parentElement: box }] }]]]) }, { after: 'a' }, pictures.map((width) => ({ width })))
  }
  // In a row it is no higher than the row, and takes a half of it at most. One that is empty has no height yet.
  assert.deepEqual(asked({ display: 'flex', flexDirection: 'row' }, 332, 48, 800), { room: 150, side: 48 })
  assert.deepEqual(asked({ display: 'flex', flexDirection: 'row' }, 332, 0, 800), { room: 150 })
  // A column pulls a small one over all of its width, and a large one takes that anyway.
  assert.deepEqual(asked({ display: 'flex', flexDirection: 'column' }, 332, 400, 80), { stretch: true, room: 300 })
  assert.equal(asked({ display: 'flex', flexDirection: 'column' }, 332, 400, 800), undefined)
  assert.equal(asked({ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }, 332, 400, 80), undefined)
  assert.deepEqual(asked({ display: 'grid' }, 332, 400, 800), { fills: true })
  assert.equal(asked({ display: 'block' }, 332, 400, 800), undefined)
})
