import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { isOfFigma, picturesIn, isWritten, svgIn } = await import('../src/lib/pasted.ts')

const XMLNS = 'xmlns="http://www.w3.org/2000/svg"'

test('a drawing is told from any other text', () => {
  const svg = `<svg ${XMLNS} viewBox="0 0 24 24"><path d="M0 0h1"/></svg>`
  for (const text of [svg, ` ${svg};\n`, `<?xml version="1.0"?>\n<!-- made by hand -->\n${svg}`]) assert.equal(svgIn(text)?.code, svg)
  for (const text of ['', 'Меню', `Вот: ${svg}`, `<div>${svg}</div>`, '<svg viewBox="0 0 24 24">']) assert.equal(svgIn(text), null)
})

test('code for React becomes the drawing that it stands for', () => {
  assert.equal(
    svgIn(`<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke={color} width={size} className="size-6" {...props}>
  {/* A house */}
  <path strokeLinecap="round" clipRule='evenodd' d={"m2 12 8-8"} onClick={() => open()} />
</svg>`).code,
    `<svg ${XMLNS} fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
  ` + `
  <path stroke-linecap="round" clip-rule='evenodd' d="m2 12 8-8" />
</svg>`
  )
  // What the code works out nobody can draw without it.
  for (const inside of ['{bars.map((b) => <rect height={b} />)}', '<path d={line(data)} />', '<g>{children}</g>']) assert.equal(svgIn(`<svg ${XMLNS}>${inside}</svg>`), null)
  assert.ok(svgIn('<svg><style>.a{fill:red}</style><path class="a" d="M0 0"/></svg>'))
})

test('a drawing of a page gets the names that a file cannot do without', () => {
  assert.equal(svgIn('<svg viewBox="0 0 9 9"><use xlink:href="#a"/></svg>').code, `<svg ${XMLNS} xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 9 9"><use xlink:href="#a"/></svg>`)
})

test('the name of a drawing comes from its site or its author', () => {
  const nameOf = (attrs, inside = '') => svgIn(`<svg ${attrs}>${inside}</svg>`).name
  assert.equal(nameOf('class="lucide lucide-coffee-icon lucide-coffee"'), 'coffee.svg')
  assert.equal(nameOf('class="icon icon-tabler icons-tabler-outline icon-tabler-cup"'), 'cup.svg')
  assert.equal(nameOf('className="bi bi-cup-hot"'), 'cup-hot.svg')
  assert.equal(nameOf('data-icon="mug-hot" class="svg-inline--fa"'), 'mug-hot.svg')
  assert.equal(nameOf('role="img"', '<title>GitHub / logo</title>'), 'GitHub logo.svg')
  assert.equal(nameOf('class="size-6"'), 'рисунок.svg')
})

test('of all that a program leaves in the clipboard the drawing goes first, and then the picture', () => {
  const data = (text, ...files) => ({ getData: () => text, files })
  const [photo, sheet] = [new File([''], 'a.png', { type: 'image/png' }), new File([''], 'a.pdf', { type: 'application/pdf' })]
  assert.deepEqual(picturesIn(data('https://localhost/a.png', sheet, photo)), [photo])
  assert.deepEqual(picturesIn(data('Меню', sheet)), [])
  const [drawing, ...rest] = picturesIn(data('<svg><path d="M0 0"/></svg>', photo))
  assert.deepEqual([rest.length, drawing.type, isWritten(drawing), isWritten(photo)], [0, 'image/svg+xml', true, undefined])
  assert.deepEqual([isOfFigma('<meta charset="utf-8"><span data-metadata="<!--(figmeta)eyJ9(/figmeta)-->"></span>'), isOfFigma('<b data-buffer="1">Меню</b>')], [true, false])
})
