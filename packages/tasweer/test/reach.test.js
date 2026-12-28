import assert from 'node:assert/strict'
import test from 'node:test'
import { parseModule } from '../src/parse.js'
import { apply } from '../src/render.js'

const page = parseModule('src/Page.tsx', `import { useTranslation } from 'react-i18next'
import { useCart } from './cart'

export function Header({ title }) {
  const { t } = useTranslation()
  const { data: rows } = useCart({ size: 10 })
  const today = rows.at(-1)
  return (
    <header>
      <p id="phrase">{t('hello')}</p>
      <p id="rows">{rows.length}</p>
      <p id="today">{today}</p>
      <p id="title">{title}</p>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <b id="cell">{row.name}</b>
            <i id="mark">{t('mark')}</i>
          </li>
        ))}
      </ul>
    </header>
  )
}

export function Same() {
  const { t, i18n } = useTranslation()
  return <main id="same"><p id="first">1</p></main>
}

export function Bare() {
  return (
    <main id="bare">
      <p id="last">2</p>
    </main>
  )
}

export function Other({ t }) {
  return <main id="other"><p>3</p></main>
}

export const Arrow = () => <main id="arrow"><p>4</p></main>
`)
const id = (name) => [...page.elements.values()].find((el) => el.props.id === name).id
const move = (what, place) => apply(page, { type: 'move', id: id(what), place })

test('блок с фразой переезжает туда, где фразы берут так же', () => {
  assert.match(move('phrase', { after: id('first') }), /<p id="first">1<\/p><p id="phrase">\{t\('hello'\)\}<\/p><\/main>/)
})

test('хук, без которого блоку не обойтись, появляется в другом компоненте', () => {
  const code = move('phrase', { after: id('last') })
  assert.match(code, /export function Bare\(\) \{\n {2}const \{ t \} = useTranslation\(\)\n {2}return \(/)
  assert.match(code, /<p id="last">2<\/p>\n {6}<p id="phrase">/)
  assert.match(move('rows', { into: id('bare') }), /export function Bare\(\) \{\n {2}const \{ data: rows \} = useCart\(\{ size: 10 \}\)\n {2}return/)
})

test('данные самого компонента остаются в нём', () => {
  assert.throws(() => move('today', { into: id('bare') }), /нет: today/)
  assert.throws(() => move('title', { into: id('bare') }), /нет: title/)
  assert.throws(() => move('cell', { after: id('phrase') }), /нет: row/)
  // There "t" is something else, and here a hook has nowhere to stand.
  assert.throws(() => move('phrase', { into: id('other') }), /нет: t/)
  assert.throws(() => move('phrase', { into: id('arrow') }), /нет: t/)
})

test('внутри своего компонента блок ходит свободно', () => {
  assert.match(move('today', { before: id('phrase') }), /<header>\n {6}<p id="today">/)
  assert.match(move('mark', { after: id('title') }), /<p id="title">\{title\}<\/p>\n {6}<i id="mark">/)
  assert.match(move('title', { before: id('mark') }), /<p id="title">\{title\}<\/p>\n {12}<i id="mark">/)
})
