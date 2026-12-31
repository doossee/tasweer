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
  assert.throws(() => move('today', { into: id('bare') }), /данные, которых здесь нет/)
  assert.throws(() => move('title', { into: id('bare') }), /данные, которых здесь нет/)
  assert.throws(() => move('cell', { after: id('phrase') }), /данные, которых здесь нет/)
  // There "t" is something else, and here a hook has nowhere to stand.
  assert.throws(() => move('phrase', { into: id('other') }), /данные, которых здесь нет/)
  assert.throws(() => move('phrase', { into: id('arrow') }), /данные, которых здесь нет/)
})

test('внутри своего компонента блок ходит свободно', () => {
  assert.match(move('today', { before: id('phrase') }), /<header>\n {6}<p id="today">/)
  assert.match(move('mark', { after: id('title') }), /<p id="title">\{title\}<\/p>\n {6}<i id="mark">/)
  assert.match(move('title', { before: id('mark') }), /<p id="title">\{title\}<\/p>\n {12}<i id="mark">/)
})

const scopes = parseModule('src/Scopes.tsx', `import { format } from './format'

export function Page({ user, docs, state }) {
  const cells = [{ show: () => <td><u id="cellar">0</u></td> }]
  const head = docs.map((d) => <th><u id="early">{d}</u></th>)
  if (state === 'wait') {
    const label = 'Wait'
    return <aside><b id="label">{label}</b></aside>
  }
  if (state === 'none' || !user) return <aside><p id="out">Enter</p></aside>
  const total = docs.length
  return (
    <main>
      <b id="name">{user.name}</b>
      <b id="total">{total}</b>
      <b id="date">{format(1)}</b>
      <ul>{docs.map((document) => <li><i id="doc">{document.title}</i></li>)}</ul>
      {user && !!state && <section><b id="state">{state.name}</b></section>}
      {user && state && <section><p id="kept">1</p></section>}
      <p id="end">2</p>
    </main>
  )
}

export function Card({ format }) {
  return <main><p id="card">{format}</p></main>
}

export function Rows() {
  const { data, isLoading } = useRows()
  if (isLoading) return <i id="wait">…</i>
  return <main><b id="rows">{data.length}</b><b id="maybe">{data?.length}</b></main>
}

export function Again() {
  const { data } = useRows()
  if (!data) return null
  return <main><p id="again">1</p></main>
}
`)
const idIn = (name) => [...scopes.elements.values()].find((el) => el.props.id === name).id
const carry = (what, place) => apply(scopes, { type: 'move', id: idIn(what), place })

test('имя живёт там, где его завели, и не путается с именем браузера', () => {
  assert.throws(() => carry('label', { after: idIn('end') }), /данные, которых здесь нет/)
  assert.throws(() => carry('doc', { after: idIn('end') }), /данные, которых здесь нет/)
  assert.throws(() => carry('date', { after: idIn('card') }), /именем format названо другое/)
})

test('блок не встаёт раньше, чем появляются его данные', () => {
  assert.throws(() => carry('total', { after: idIn('out') }), /данные, которых здесь нет/)
  assert.throws(() => carry('total', { after: idIn('early') }), /данные, которых здесь нет/)
  // By the time a cell is drawn, everything below it is there.
  assert.match(carry('total', { after: idIn('cellar') }), /<u id="cellar">0<\/u><b id="total">/)
})

test('ранний выход из компонента для блока такое же условие', () => {
  assert.throws(() => carry('name', { after: idIn('out') }), /когда есть user/)
  assert.throws(() => carry('state', { after: idIn('end') }), /когда есть state/)
  assert.match(carry('name', { after: idIn('end') }), /<p id="end">2<\/p>\n {6}<b id="name">/)
  assert.match(carry('state', { after: idIn('kept') }), /<p id="kept">1<\/p><b id="state">/)
  // While the rows are on their way, there are no data yet.
  assert.throws(() => carry('rows', { after: idIn('card') }), /когда есть data/)
  assert.match(carry('maybe', { after: idIn('card') }), /<b id="maybe">/)
  assert.match(carry('rows', { after: idIn('again') }), /<p id="again">1<\/p><b id="rows">/)
})
