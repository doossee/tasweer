import assert from 'node:assert/strict'
import { test } from 'node:test'
import MagicString from 'magic-string'
import React, { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { bordered, marked } from '../src/astro/drawn.js'
import { BORDERED, DRAWN, leaveBorders, leaveMarks } from '../src/astro/marks.js'
import { parseModule } from '../src/parse.js'

/** The way of Astro to make a piece of a page. What stands in it may come later. */
const render = async ([before, after], inside) => {
  let text = ''
  const drawn = await (typeof inside === 'function' ? inside() : inside)
  typeof drawn === 'string' ? (text = drawn) : drawn.render({ write: (chunk) => (text += chunk) })
  return before + text + after
}
/** The way of Astro to show a component: its own ones are functions that give text, and those of React are drawn by React. */
const draw = async (_, name, Component, props) => {
  if (typeof Component === 'string') return `<${Component} ${JSON.stringify(props)}>`
  if (Component.isAstroComponentFactory) return Component(props)
  const text = renderToString(h(Component, props))
  return { render: (to) => to.write(text) }
}
const show = (Component, props, name = 'Card') => marked(draw, render)({}, name, Component, props)
const id = (file, place) => `tsv:${encodeURIComponent(`src/${file}:${place}`)}`

test('компонент на странице Astro оставляет метки вокруг того, что нарисовал', async () => {
  const Card = Object.assign(({ title, ...more }) => `<div>${title}${JSON.stringify(more)}</div>`, { isAstroComponentFactory: true })
  assert.equal(await show(Card, { 'data-tsv': 'src/a.astro:3:1', title: 'Чай' }), `<!--${id('a.astro', '3:1')} Card--><div>Чай{}</div><!--/tsv-->`)
  assert.equal(await show(Card, { title: 'Чай' }), '<div>Чай{}</div>')
  // Under the name of a component there may be a tag, and that one has its id like any other.
  assert.equal(await show('h2', { 'data-tsv': 'src/a.astro:3:1' }, 'Tag'), '<h2 {"data-tsv":"src/a.astro:3:1"}>')
})

test('компонент React без скриптов оставляет метки и внутри себя, а живой остаётся таким, каким он сам себя нарисует', async () => {
  const frame = bordered(React)
  const Icon = frame(function Icon({ size, ...more }) {
    return h('i', { 'data-more': JSON.stringify(more) }, size)
  })
  const Badge = frame(function Badge({ children }) {
    return h('b', null, 'Новое', children)
  })
  const Card = frame(() => h('div', null, 'Чай ', h(Badge, { 'data-tsv': 'src/Card.tsx:2:3' }, h(Icon, { 'data-tsv': 'src/Card.tsx:3:5', size: 4 })), h(Icon, { size: 5 })))
  const still = await show(Card, { 'data-tsv': 'src/a.astro:3:1' })
  assert.equal(
    still,
    `<!--${id('a.astro', '3:1')} Card--><div>Чай <!--${id('Card.tsx', '2:3')} Badge--><b>Новое<!--${id('Card.tsx', '3:5')} Icon--><i data-more="{}">4</i><!--/tsv--></b><!--/tsv--><i data-more="{}">5</i></div><!--/tsv-->`
  )
  const alive = await show(Card, { 'data-tsv': 'src/a.astro:3:1', 'client:load': true })
  assert.equal(alive.match(/<!--tsv:/g).length, 1)
  assert.match(alive, /<b>Новое<i data-more="\{[^"]*Card\.tsx:3:5/)
})

test('код страницы Astro берёт компоненты через нас, как бы его ни собрали', () => {
  const lines = ['import { Fragment, render as $$render,\n  renderComponent as $$renderComponent, unescapeHTML as $$unescapeHTML } from "astro/compiler-runtime";', "import{render as $$render,renderComponent as $$renderComponent}from'astro/runtime/server/index.js'"]
  for (const line of lines) {
    const code = leaveMarks(`${line}\nconst a = $$render\`\${$$renderComponent($$result, "Card", Card, {})}\``).toString()
    assert.match(code, /renderComponent as \$\$tsvComponent, render as \$\$tsvRender/)
    assert.ok(code.includes(`import { marked as $$tsvMarked } from "${DRAWN}";\nconst $$renderComponent = $$tsvMarked($$tsvComponent, $$tsvRender);`))
    // Pages use the word that they have always used.
    assert.match(code, /\$\{\$\$renderComponent\(\$\$result, "Card"/)
  }
  assert.equal(leaveMarks('export const a = 1'), null)
})

test('каждый компонент файла React получает границы и там, где его берут раньше', () => {
  const code = `export const pair = [Card, Badge]
export function Card() {
  return <div />
}
const Badge = () => <b />
export default function () {
  return <Card />
}
`
  const s = new MagicString(code)
  leaveBorders(s, parseModule('src/Card.tsx', code))
  const made = s.toString()
  assert.ok(made.startsWith(`import { tsvBordered } from '${BORDERED}';Card = tsvBordered(Card);`))
  assert.match(made, /const Badge = tsvBordered\(\(\) => <b \/>\)/)
})
