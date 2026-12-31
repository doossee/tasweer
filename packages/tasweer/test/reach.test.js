import assert from 'node:assert/strict'
import test from 'node:test'
import * as angular from '@angular/compiler'
import * as svelte from 'svelte/compiler'
import { readWith as readAngularWith } from '../src/angularfile.js'
import { parseModule } from '../src/parse.js'
import { reach } from '../src/reach.js'
import { apply } from '../src/render.js'
import { readWith as readSvelteWith } from '../src/sveltefile.js'

readAngularWith(angular)
readSvelteWith(svelte)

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
  assert.throws(() => move('today', { into: id('bare') }), /данные \(today\)/)
  assert.throws(() => move('title', { into: id('bare') }), /данные \(title\)/)
  assert.throws(() => move('cell', { after: id('phrase') }), /данные \(row\)/)
  // There "t" is something else, and here a hook has nowhere to stand.
  assert.throws(() => move('phrase', { into: id('other') }), /данные \(t\)/)
  assert.throws(() => move('phrase', { into: id('arrow') }), /данные \(t\)/)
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
  assert.throws(() => carry('label', { after: idIn('end') }), /данные \(label\)/)
  assert.throws(() => carry('doc', { after: idIn('end') }), /данные \(document\)/)
  assert.throws(() => carry('date', { after: idIn('card') }), /именем format названо другое/)
})

test('блок не встаёт раньше, чем появляются его данные', () => {
  assert.throws(() => carry('total', { after: idIn('out') }), /данные \(total\)/)
  assert.throws(() => carry('total', { after: idIn('early') }), /данные \(total\)/)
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

/** What a block needs in its own file when something new has come there since it was copied. In the code "·" is the place for that. */
function later(file, code) {
  const [was, now] = ['', '<s id="new">x</s>'].map((text) => parseModule(file, code.replace('·', text)))
  const find = (mod, name) => [...mod.elements.values()].find((el) => el.props.id === name)
  const { whole, node } = find(was, 'block')
  return reach(was, whole ?? node, now, { after: find(now, 'new').id })
}
/** The same with another list, or whatever else gives the name, at the new place. */
const elsewhere = (file, code) => assert.throws(() => later(file, code), /данные, которых в этом месте нет|называется другое/, `${file}: ${code}`)

test('скопированный блок узнаёт свои данные и рядом с тем, что появилось позже', () => {
  const page = (inner, before = '') => `export function Page({ user, rows, cols }) {\n${before}  return <main>${inner}</main>\n}\n`
  const jsx = (inner, before) => later('src/Page.tsx', page(inner, before))
  assert.deepEqual(jsx('<b id="block">{user.name}</b>·').hooks, [])
  jsx('<b id="block">{title}</b>·', "  const title = user.name + '!'\n")
  jsx('{rows.map((row) => <li key={row.id}><b id="block">{row.name}</b>·</li>)}')
  jsx('{rows.map((row) => { const sum = row.a + row.b; return <li><b id="block">{sum}</b>·</li> })}')
  jsx('<Table rows={rows} cell={(row) => <td><b id="block">{row.name}</b>·</td>} />')
  jsx('<Table columns={columns} />', "  const columns = [{ id: 'a', cell: ({ row }) => <td><b id=\"block\">{row.name}</b>·</td> }]\n")
  // The same list goes over the same things wherever it is written.
  jsx('{rows.map((row) => <li><b id="block">{row.name}</b></li>)}{rows.map((row) => <p>·</p>)}')
  for (const inner of [
    '{rows.map((row) => <li><b id="block">{row.name}</b></li>)}{cols.map((row) => <p>·</p>)}',
    '{rows.map((row) => <li><b id="block">{row.name}</b></li>)}·',
    '<Table rows={rows} cell={(row) => <b id="block">{row.name}</b>} /><Table rows={cols} cell={(row) => <td>·</td>} />',
    '{rows.map((row) => row.parts.map((part) => <b id="block">{part}</b>))}{cols.map((row) => row.parts.map((part) => <p>·</p>))}',
  ]) elsewhere('src/Page.tsx', page(inner))

  const vue = (inner) => `<script setup>\nconst rows = [], cols = []\n</script>\n\n<template>\n  <main>${inner}</main>\n</template>\n`
  for (const inner of [
    '<b id="block">{{ rows.length }}</b>·',
    '<li v-for="row in rows" :key="row.id"><b id="block">{{ row.name }}</b>·</li>',
    '<Table :rows="rows"><template #cell="{ row }"><b id="block">{{ row.name }}</b>·</template></Table>',
  ]) later('src/Page.vue', vue(inner))
  elsewhere('src/Page.vue', vue('<li v-for="row in rows"><b id="block">{{ row.name }}</b></li><li v-for="row in cols"><i>1</i>·</li>'))
  elsewhere('src/Page.vue', vue('<Table :rows="rows"><template #cell="{ row }"><b id="block">{{ row.name }}</b></template></Table><Table :rows="cols"><template #cell="{ row }">·</template></Table>'))

  const kit = (inner) => `<script>\n  let { rows, cols } = $props()\n</script>\n\n<main>${inner}</main>\n`
  for (const inner of [
    '<b id="block">{rows.length}</b>·',
    '{#each rows as row (row.id)}{@const sum = row.a + row.b}<li><b id="block">{sum} {row.a}</b>·</li>{/each}',
    '{#snippet cell(row)}<b id="block">{row.name}</b>·{/snippet}',
    '{#await rows then all}<b id="block">{all.length}</b>·{/await}',
  ]) later('src/Page.svelte', kit(inner))
  elsewhere('src/Page.svelte', kit('{#each rows as row}<b id="block">{row.a}</b>{/each}{#each cols as row}<p>·</p>{/each}'))
  // What a component is given by name is known only inside of it.
  elsewhere('src/Page.svelte', kit('<Card>{#snippet cell(row)}<b id="block">{row.name}</b>{/snippet}</Card>·'))

  later('src/pages/index.astro', '---\nconst rows = []\n---\n\n<main>{rows.map((row) => <li><b id="block">{row.name}</b>·</li>)}</main>\n')
  elsewhere('src/pages/index.astro', '---\nconst rows = [], cols = []\n---\n\n<main>{rows.map((row) => <li><b id="block">{row.name}</b></li>)}{cols.map((row) => <li>·</li>)}</main>\n')

  for (const inner of [
    '@for (row of rows; track row.id) {<li><b id="block">{{ row.name }} {{ $index }}</b>·</li>}',
    '<li *ngFor="let row of rows; let i = index"><b id="block">{{ row.name }} {{ i }}</b>·</li>',
    '@if (user$ | async; as user) {<b id="block">{{ user.name }}</b>·}',
    '<section *ngIf="user$ | async as user"><b id="block">{{ user.name }}</b>·</section>',
    '@let sum = rows.length * 2;<b id="block">{{ sum }}</b>·',
    '<input #field class="p-1"><b id="block" (click)="field.focus()">1</b>·',
    '<ng-template let-row><b id="block">{{ row.name }}</b>·</ng-template>',
    // Columns of one table are given the same row.
    '<table [dataSource]="rows"><ng-container matColumnDef="a"><td *matCellDef="let row" class="p-1"><b id="block">{{ row.name }}</b></td></ng-container><ng-container matColumnDef="b"><td *matCellDef="let row">·</td></ng-container></table>',
  ]) later('src/app/page.html', `<main>${inner}</main>\n`)
  for (const inner of [
    '@for (row of rows; track row.id) {<b id="block">{{ row.name }}</b>}@for (row of cols; track row.id) {<p>·</p>}',
    '@if (user(); as one) {<i>1</i><b id="block">{{ one.name }}</b>}@if (cart(); as one) {<p>·</p>}',
    '<table [dataSource]="rows"><td *matCellDef="let row"><b id="block">{{ row.name }}</b></td></table><table [dataSource]="cols"><td *matCellDef="let row">·</td></table>',
    '<section><input #field><b id="block" (click)="field.focus()">1</b></section>@if (ok) {<textarea #field></textarea>·}',
  ]) elsewhere('src/app/page.html', `<main>${inner}</main>\n`)
})

test('одинаковые с виду списки, поля и таблицы не путаются: данные у каждого свои', () => {
  /** A block goes to another place of the same code. */
  const moved = (file, code) => {
    const mod = parseModule(file, code.replace('·', '<s id="new">x</s>'))
    const find = (name) => [...mod.elements.values()].find((el) => el.props.id === name).id
    return apply(mod, { type: 'move', id: find('block'), place: { after: find('new') } })
  }
  const stays = (file, code, names) => assert.throws(() => moved(file, code), { message: `Блок использует данные, которых в этом месте нет: ${names}.` }, `${file}: ${code}`)
  const jsx = (inner, before = '') => `export function Page({ rows, cols, ok }) {\n${before}  return <main>${inner}</main>\n}\n`
  for (const [inner, before, names = 'row'] of [
    ['<List items={rows}>{(row) => <li><b id="block">{row.name}</b></li>}</List><List items={cols}>{(row) => <li>·</li>}</List>'],
    // The two look the same, and what stands around them does not.
    ['<Rows of={rows}><List>{(row) => <p><b id="block">{row.name}</b></p>}</List></Rows><Rows of={cols}><List>{(row) => <p>·</p>}</List></Rows>'],
    ['<Field name="a">{(row) => <><b id="block">{row.name}</b></>}</Field><Field name="b">{(row) => <>·</>}</Field>'],
    ['{rows.map(one)}{cols.map(two)}', '  const one = useCallback((row) => <p><b id="block">{row.name}</b></p>, [])\n  const two = useCallback((row) => <p>·</p>, [])\n'],
    ['{rows.map(one)}{cols.map(two)}', '  function one(row) { return <p><b id="block">{row.name}</b></p> }\n  function two(row) { return <p>·</p> }\n'],
    ['<Table columns={[{ cell(row) { return <p><b id="block">{row.name}</b></p> } }, { cell(row) { return <p>·</p> } }]} />'],
    ['{rows.map((row) => { function open() { show(row) }; return <p><b id="block" onClick={open}>1</b></p> })}{rows.map((row) => { function open() { hide(row) }; return <p>·</p> })}', '', 'open'],
    ['{rows.map((row) => { let sum = 0; sum += row.a; return <p><b id="block">{sum}</b></p> })}{rows.map((row) => { let sum = 0; sum += row.b; return <p>·</p> })}', '', 'sum'],
  ]) stays('src/Page.tsx', jsx(inner, before), names)
  // The same function of the same words is the same thing.
  moved('src/Page.tsx', jsx('{rows.map((row) => { const open = () => show(row); return <p><b id="block" onClick={open}>1</b></p> })}{rows.map((row) => { const open = () => show(row); return <p>·</p> })}'))
  stays('src/pages/index.astro', '---\nconst rows = [], cols = []\n---\n\n<main><List items={rows}>{(row) => <li><b id="block">{row.name}</b></li>}</List><List items={cols}>{(row) => <li>·</li>}</List></main>\n', 'row')
  const vue = '<template #body="{ data }"><p>'
  stays('src/Page.vue', `<template>\n  <main><Table :value="rows"><Column header="A">${vue}<b id="block">{{ data.name }}</b></p></template></Column></Table><Table :value="cols"><Column header="A">${vue}·</p></template></Column></Table></main>\n</template>\n`, 'data')
  // Columns of one table are given the same row.
  stays('src/app/page.html', '<table [dataSource]="rows"><td *matCellDef="let row"><b id="block">{{ row.name }}</b></td></table><table [dataSource]="rows"><td *matCellDef="let row">·</td></table>\n', 'row')
  moved('src/app/page.html', '<table [dataSource]="rows"><ng-container matColumnDef="a"><td *matCellDef="let row"><b id="block">{{ row.name }}</b></td></ng-container><ng-container matColumnDef="b"><td *matCellDef="let row">·</td></ng-container></table>\n')
})

test('блок с this остаётся в своём классе', () => {
  const shop = (first, second) => `import { Component } from 'react'

export class Rows extends Component {
  row(one) {
    return <li id="row">{one}</li>
  }
  render() {
    const { rows } = this.props
    return <main id="rows">${first}</main>
  }
}

export class Cols extends Component {
  render() {
    const { rows } = this.props
    return <main id="cols">${second}</main>
  }
}

export const Plain = () => <main id="plain" />
`
  const move = (block, into) => {
    const mod = parseModule('src/Page.tsx', shop(`<p id="block">${block}</p>`, ''))
    const find = (name) => [...mod.elements.values()].find((el) => el.props.id === name).id
    return apply(mod, { type: 'move', id: find('block'), place: { into: find(into) } })
  }
  const missing = (names) => ({ message: `Блок использует данные, которых в этом месте нет: ${names}.` })
  assert.throws(() => move('{rows.length}', 'cols'), missing('rows'))
  assert.throws(() => move('{this.props.rows.length} <this.Row />', 'cols'), missing('this.props.rows.length, this.Row'))
  assert.throws(() => move('<i onClick={() => this.open()}>1</i>', 'plain'), missing('this.open'))
  assert.match(move('{this.props.rows.length}', 'row'), /<li id="row">\{one\}<p id="block">\{this\.props\.rows\.length\}<\/p><\/li>/)
  assert.match(move('<i onClick={function () { this.focus() }}>1</i>', 'plain'), /<main id="plain">\s*<p id="block">/)
})
