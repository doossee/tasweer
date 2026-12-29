import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { shapeOf } from '../src/icondrawer.js'
import { IconBook } from '../src/iconbook.js'
import { temp } from './site.js'

/** Sets of icons in the ways that packages have them, drawn by the React of this repository. */
const SETS = {
  // Names of its own beside those of the set, and one that is built of a general one.
  'marks-icons/index.js': `
const { createElement: h, forwardRef } = require('react')
const Icon = forwardRef(({ size = 24, stroke = 2, d, ...rest }, ref) => h('svg', { ref, width: size, height: size, strokeWidth: stroke, ...rest }, h('path', { d })))
Icon.displayName = 'Icon'
const made = (name, d) => Object.assign(forwardRef((props, ref) => h(Icon, { ref, d, ...props })), { displayName: name })
const House = made('House', 'M1 1h2')
module.exports = { Icon, Home: House, HouseIcon: House, House, Star: made('Star', 'M5 5h5'), Broken: () => { throw new Error('нет') }, makeIcon: made, VERSION: '1' }`,
  // Without names, as an import only, and with ways to draw them.
  'phosphor-like/package.json': '{ "type": "module", "exports": { "import": "./icons.js" } }',
  'phosphor-like/icons.js': `
import { createElement as h } from 'react'
const paths = { regular: 'M9 9', bold: 'M8 8', fill: 'M7 7' }
export const [StarIcon] = [({ weight = 'regular', size = '1em' }) => h('svg', { width: size, height: size }, h('path', { d: paths[weight] }))].map((one) => Object.defineProperty(one, 'name', { value: '' }))
export const Leaf = ({ weight = 'regular' }) => h('svg', null, h('circle', { r: weight === 'bold' ? 4 : 3 }))`,
}
function open(t) {
  const root = temp('icons')
  for (const [name, text] of Object.entries(SETS)) {
    const file = path.join(root, 'node_modules', name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, text)
  }
  for (const name of ['react', 'react-dom', 'scheduler']) fs.symlinkSync(path.join(import.meta.dirname, '../../../node_modules', name), path.join(root, 'node_modules', name))
  const book = new IconBook(() => path.join(root, 'page.tsx'))
  t.after(() => book.close())
  return book
}

test('набор иконок рисуется без страницы, пакетами самого проекта', async (t) => {
  const book = open(t)
  assert.deepEqual(await book.all('marks-icons'), [['Broken'], ['Home', 'House', 'HouseIcon'], ['Icon'], ['Star']])
  const [star, broken, none] = await book.draw('marks-icons', ['Star', 'Broken', 'Nothing'], { size: 16, className: 'size-4' })
  assert.equal(star, '<svg width="16" height="16" stroke-width="2" class="size-4"><path d="M5 5h5"></path></svg>')
  assert.deepEqual([broken, none], [null, null])
  assert.deepEqual(await book.all('phosphor-like'), [['Leaf'], ['StarIcon']], 'пакет, который можно только импортировать')
  assert.equal(await book.all('not-installed-icons'), null)
  // It goes when nobody needs it, and comes back for whoever asks.
  const waiting = book.all('marks-icons')
  book.close()
  assert.equal(await waiting, null)
  assert.equal((await book.all('marks-icons')).length, 4)
})

test('иконка страницы узнаётся по имени компонента и по рисунку', async (t) => {
  const book = open(t)
  const sources = ['marks-icons', 'phosphor-like']
  const find = (svg, ...makers) => book.find({ sources, svg, makers: makers.map(([called, look = {}]) => ({ called: [called].flat(), look })) })
  const [house, star, other] = ['M1 1h2', 'M5 5h5', 'M0 0'].map((d) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" data-tsv="a:1:1"><path fill="red" d="${d}"></path></svg>`)
  assert.deepEqual(await find(house, ['Icon', { d: 'M1 1h2' }], ['House', { size: 20 }]), [{ source: 'marks-icons', names: ['Home', 'House', 'HouseIcon'], look: { d: 'M1 1h2' } }].map((one) => ({ ...one, look: one.look, names: ['Icon'] })))
  assert.deepEqual(await find(house, ['House', { size: 20 }]), [{ source: 'marks-icons', names: ['Home', 'House', 'HouseIcon'], look: { size: 20 } }])
  // The component of the site has the same name, and another drawing.
  assert.deepEqual(await find(other, ['Star']), [])
  assert.deepEqual((await find(star, ['Menu'])).map(({ names }) => names), [['Star']], 'имя ничего не сказало, а рисунок сказал')
  // The page may say in one place for all how they are drawn.
  assert.deepEqual(await find('<svg><circle r="4"/></svg>', ['Leaf', { size: 18 }]), [{ source: 'phosphor-like', names: ['Leaf'], look: { size: 18, weight: 'bold' } }])
  assert.deepEqual(await find('<svg><path d="M7 7"></path></svg>', ['', { size: 18 }]), [{ source: 'phosphor-like', names: ['StarIcon'], look: { weight: 'fill', size: 18 } }])
  assert.deepEqual(await find('<svg></svg>', ['Star']), [])
})

test('рисунок узнаётся по линиям, а не по размеру и цвету', () => {
  const one = '<svg width="24" height="24" stroke="red"><title>Дом</title><path d="M1 1" stroke-width="2"/><rect x="1" y="2" width="3" height="4" rx="1"/></svg>'
  const same = '<svg class="a" data-tsv="x" width="16"><path stroke-width="1" d="M1 1"></path><g><rect rx="1" height="4" width="3" y="2" x="1"></rect></g></svg>'
  assert.equal(shapeOf(one), shapeOf(same))
  assert.notEqual(shapeOf(one), shapeOf(same.replace('M1 1', 'M1 2')))
})
