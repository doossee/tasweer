// A look that is tried on may need a box that the code does not have yet, and a render box of the app answers as if that were around it: src/flutter/app/shell.js runs in the page, and needs nothing of it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const page = {}
new Function('window', readFileSync(new URL('../src/flutter/app/shell.js', import.meta.url), 'utf8'))(page)
const { put, take } = page.tasweerShell

/** As the compiler for browsers makes a class of Dart. This one takes 100 × 20 and writes down what it is asked, and how large it was then in which room. */
class Render {
  #size = null
  #room = null
  said = []
  get size() { return this.#size }
  set size(next) { this.#size = next }
  get constraints() { return this.#room }
  #tell(name) { this.said.push(`${name}: ${this.size} in ${this.constraints}`) }
  layout(room, { parentUsesSize } = {}) { this.#room = `${room}${parentUsesSize ? ' asks' : ''}`, this.performLayout() }
  performLayout() { this.size = '100 × 20', this.#tell('performLayout') }
  performResize() { this.#tell('performResize') }
  paint(context, at) { this.#tell(`paint ${context} ${at}`) }
  applyPaintTransform(child, matrix) { matrix.push(`${child} of ${this.size}`) }
  getDryLayout(room) { return `dry ${room}` }
  getDryBaseline(room, line) { return `${line} of ${room}` }
  getDistanceToActualBaseline(line) { return line === 'alphabetic' ? 15 : null }
  getMinIntrinsicWidth(extent) { return extent + 1 }
  getMaxIntrinsicWidth(extent) { return extent + 2 }
  getMinIntrinsicHeight(extent) { return extent + 3 }
  getMaxIntrinsicHeight(extent) { return extent + 4 }
}
class Text extends Render {
  getMinIntrinsicWidth(extent) { return extent + 10 }
}
/** With a margin of 8 around the box. */
function shelled(box) {
  const hand = {
    layout: (room) => (hand.own = it.layout(`${room} - 16`), '116 × 36'),
    paint: (context, at) => it.paint(context, `${at} + 8`),
    move: (matrix) => matrix.push('8 further'),
    dry: (room) => `${it.dry(`${room} - 16`)} + 16`,
    dryLine: (room, line) => `${it.dryLine(room, line)} + 8`,
    line: (line) => it.line(line) + 8,
    least: (name, extent) => it.least(name, extent) + 16,
  }
  const it = put(box, hand)
  return { it, hand }
}

test('коробка приложения отвечает за новую вокруг неё, а с самой собой имеет дело как всегда', () => {
  const box = new Text()
  box.layout(300)
  const { hand } = shelled(box)
  assert.deepEqual([box.size, box.constraints], ['100 × 20', '300'], 'as long as nobody has laid it out with the new box')
  box.said.length = 0
  box.layout(300, { parentUsesSize: false })
  assert.deepEqual([box.size, box.constraints, hand.own], ['116 × 36', 300, '100 × 20'], 'those around it see what they have told it, and how large both are together')
  // The app lays out again only what has changed in the box.
  box.performLayout()
  box.performResize()
  box.paint('canvas', 40)
  const matrix = []
  box.applyPaintTransform('child', matrix)
  const own = '100 × 20 in 300 - 16 asks'
  assert.deepEqual(box.said, [`performLayout: ${own}`, `performLayout: ${own}`, `performResize: ${own}`, `paint canvas 40 + 8: ${own}`])
  assert.deepEqual(matrix, ['8 further', 'child of 100 × 20'])
  assert.deepEqual([box.getDryLayout(300), box.getDryBaseline(300, 'alphabetic'), box.getDistanceToActualBaseline('alphabetic')], ['dry 300 - 16 + 16', 'alphabetic of 300 + 8', 23])
  assert.deepEqual([box.getMinIntrinsicWidth(0), box.getMaxIntrinsicWidth(0), box.getMinIntrinsicHeight(0), box.getMaxIntrinsicHeight(0)], [26, 18, 19, 20])
  assert.equal(box.size, '116 × 36')
  take(box)
  assert.deepEqual([box.size, box.constraints, box.getMinIntrinsicWidth(0), box.getDryLayout(300)], ['100 × 20', '300 - 16 asks', 10, 'dry 300'])
  assert.deepEqual(Object.getOwnPropertyNames(box), ['said'])
})

test('и после ошибки внутри неё', () => {
  const box = new (class extends Render {
    paint() { assert.fail('no ink') }
  })()
  shelled(box)
  box.layout(300)
  assert.throws(() => box.paint('canvas', 40), /no ink/)
  assert.equal(box.size, '116 × 36')
})

test('чего Flutter называет иначе, за то коробка не отвечает и остаётся как была', () => {
  const box = new (class extends Render {
    get getDryBaseline() { return undefined }
  })()
  assert.equal(put(box, {}), null)
  box.layout(300)
  assert.equal(box.size, '100 × 20')
  assert.deepEqual(Object.getOwnPropertyNames(box), ['said'])
})
