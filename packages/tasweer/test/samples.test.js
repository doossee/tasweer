import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { parseModule } from '../src/parse.js'
import { open } from './site.js'

test('what a component cannot do without is known: lists and things that only a page has, but nothing that is drawn or called', () => {
  const { components } = parseModule('src/ui/list.tsx', `
import type { LucideIcon } from 'lucide-react'
type Row = { id: string }
type Rows = readonly Row[]
interface Props {
  rows: Row[]; all: ReadonlyArray<Row>; named: Rows; pair: [Row, Row]; value: Row; range: Range; far?: Row[]
  title: string; count: number; size: 'sm' | 'md'; wide: boolean
  onPick(row: Row): void; onOpen: () => void; head: React.ReactNode; Icon: LucideIcon
}
export function List({ rows, title }: Props) { return <ul title={title}>{rows.map((row) => <li key={row.id} />)}</ul> }
export const Plain = () => <hr />
`)
  assert.deepEqual([components.get('List').stubs, components.get('Plain').stubs], [{ rows: [], all: [], named: [], pair: [], value: {}, range: {} }, {}])
})

/** These projects have no packages. */
const react = { name: 'react', enforce: 'pre', resolveId: (id) => (/^react(-dom)?(\/|$)/.test(id) ? `\0${id}` : null), load: (id) => (id.startsWith('\0react') ? 'export const jsxDEV = () => {}, Fragment = 0, createRoot = 0' : null) }

test('a page of the site gets its own React and each component, and reads one only when it is asked for', async (t) => {
  const site = await open('', { plugins: [react], files: { 'src/components/ui/list.tsx': 'export function List({ rows }: { rows: string[] }) { return <ul>{rows.map((row) => <li key={row}>{row}</li>)}</ul> }\nfunction Inner() { return <hr /> }\n' } })
  t.after(() => site.close())
  const { components } = await site.call('model')
  assert.deepEqual(components['src/components/ui/list.tsx#List'].stubs, { rows: [] })
  const code = await (await fetch(`${site.url}/@id/__x00__virtual:tasweer-samples`)).text()
  assert.match(code, /window\.tasweerSamples = \{\s*React,\s*createRoot,/)
  assert.match(code, /"src\/components\/ui\/list\.tsx#List": \(\) => import\("\/src\/components\/ui\/list\.tsx"\)\.then\(\(m\) => m\["List"\]\)/)
  assert.doesNotMatch(code, /#Inner|from "\/src\//)
})

/** A project where the types of the props stand in a file of their own. */
const FILES = {
  'src/model.ts': `export const TABS = ['open', 'closed'] as const
export type Tab = (typeof TABS)[number]
export type Tone = 'calm' | 'loud'
type Row = { id: string; next?: Row }
export interface Ticket { title: string; tone: Tone; rows: readonly Row[]; at: Date; note?: string; tags: Set<string> }
export interface Base { tone: Tone; wide?: boolean }`,
  'src/parts/badge.tsx': `import { useTranslation } from 'react-i18next'
import type { Base, Tab, Ticket } from '../model'
export function Badge({ tone, tab }: Base & { tab: Tab; about: Ticket['tone'] }) {
  const { t } = useTranslation()
  return <b title={t(tab)}>{tone}</b>
}
export function Card({ ticket, onOpen, t, icon: Icon }: { ticket: Ticket; onOpen(id: string): void; t: (key: string) => string; icon: React.ComponentType }) {
  return <section><Icon /><Badge tone={ticket.tone} tab="open" about="calm" /></section>
}`,
  'src/parts/loud.tsx': `import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { fetchAll } from '../model'
import { Page } from './pages'
import { Badge } from './badge'
export function Loader() { useEffect(() => {}, []); return <i /> }
export function Away() { return <Navigate to="/" /> }
export function Around() { return <div><Loader /></div> }
export function Unknown() { return <Page /> }
export function Later() { const Inner = React.lazy(() => import('./badge')); return <Inner /> }
export function Tree({ depth }: { depth: number }) { return <ul>{depth > 0 && <Tree depth={depth - 1} />}</ul> }`,
  'src/parts/pages.ts': 'export const Page = make()',
  'src/pages/home.tsx': `import { Badge, Card } from '../parts/badge'
import * as Loud from '../parts/loud'
import { Around, Away, Later, Loader, Tree, Unknown } from '../parts/loud'
export function Home() { return <main>
  <Card /><Card /><Badge /><Badge /><Loader /><Loader /><Away /><Away /><Around /><Around /><Unknown /><Unknown /><Later /><Later /><Tree /><Tree />
</main> }`,
}

test('a component that only shows what it is told can stand on any page, and none that asks for something or leads away', async (t) => {
  const site = await open('', { plugins: [react], files: FILES })
  t.after(() => site.close())
  const { components } = await site.call('model')
  const still = Object.values(components).filter((c) => c.still).map((c) => c.name)
  assert.deepEqual(still.sort(), ['Badge', 'Card', 'Tree'])
  const code = await (await fetch(`${site.url}/@id/__x00__virtual:tasweer-samples`)).text()
  assert.match(code, /"src\/parts\/badge\.tsx#Card": \(\) => import/)
  assert.doesNotMatch(code, /#(Loader|Home)"/)
})

test('a page makes samples of React alone, so nothing that is written in Vue is promised one', async (t) => {
  const site = await open('', { files: {
    'package.json': '{"type":"module","dependencies":{"vue":"3.5.0"}}',
    'src/ui/Card.vue': "<script setup lang=\"ts\">\ndefineProps<{ title: string }>()\n</script>\n<template><b>{{ title }}</b></template>\n",
    'src/Home.vue': "<script setup lang=\"ts\">\nimport Card from './ui/Card.vue'\n</script>\n<template><main><Card title=\"a\" /><Card title=\"b\" /></main></template>\n",
  } })
  t.after(() => site.close())
  const card = (await site.call('model')).components['src/ui/Card.vue#Card']
  assert.deepEqual([card.kind, card.exported, card.still, card.props.map(({ name }) => name)], ['reused', true, undefined, ['title']])
})

test('what the types of other files say of a component is known: its variants, its settings, and what it must be told', async (t) => {
  const site = await open('', { files: FILES })
  t.after(() => site.close())
  const { components } = await site.call('model')
  const [badge, card] = ['Badge', 'Card'].map((name) => components[`src/parts/badge.tsx#${name}`])
  assert.deepEqual(Object.entries(badge.cva.groups).map(([name, values]) => [name, Object.keys(values)]), [['tone', ['calm', 'loud']], ['tab', ['open', 'closed']], ['about', ['calm', 'loud']]])
  assert.deepEqual(badge.props.map(({ name, kind }) => [name, kind]), [['tone', 'choice'], ['wide', 'flag'], ['tab', 'choice'], ['about', 'choice']])
  const { shapes } = await site.call('shapes', { keys: [card.key] })
  assert.deepEqual(shapes[card.key], {
    ticket: { is: 'thing', of: {
      title: { is: 'text' }, tone: { is: 'one', value: 'calm' }, rows: { is: 'list', of: { is: 'thing', of: { id: { is: 'text' } } } },
      at: { is: 'date' }, note: { is: 'text', optional: true }, tags: { is: 'set', of: { is: 'text' } },
    } },
    onOpen: { is: 'call', of: null }, t: { is: 'call', of: { is: 'text' } }, icon: { is: 'drawing' },
  })
  // Another list of values in that file is known at once.
  fs.writeFileSync(path.join(site.root, 'src/model.ts'), FILES['src/model.ts'].replace("['open', 'closed']", "['open', 'closed', 'lost']"))
  assert.deepEqual(Object.keys((await site.call('model')).components[badge.key].cva.groups.tab), ['open', 'closed', 'lost'])
})

test('what whoever uses a component gives names to is known as such: tabs, rows of a table, and what its columns take out of them', async (t) => {
  const site = await open('', { files: { ...FILES, 'src/parts/table.tsx': `import type { ReactNode } from 'react'
import type { Lost } from './nowhere'
interface Column<Row> { key: string; header: string; render: (row: Row) => ReactNode; width?: Lost }
interface TableProps<Row> { columns: Column<Row>[]; rows: Row[]; keyFn(row: Row): string; onRowClick?: (row: Row) => void }
export function Table<Row>({ columns, rows, keyFn }: TableProps<Row>) { return <table>{rows.map((row) => <tr key={keyFn(row)}>{columns.map((c) => <td>{c.render(row)}</td>)}</tr>)}</table> }
export function Tabs<K extends string>({ tabs, active }: { tabs: { key: K; label: ReactNode }[]; active: K; onChange: (key: K) => void }) { return <nav>{tabs.map((one) => <a key={one.key}>{one.label}</a>)}</nav> }
export const Named = <T extends { name: string }>({ one }: { one: T; lost: Lost }) => <b>{one.name}</b>
export function Bare() { return <hr /> }
export function Plain({ title }) { return <h2>{title}</h2> }` } })
  t.after(() => site.close())
  const { shapes } = await site.call('shapes', { keys: ['Table', 'Tabs', 'Named', 'Bare', 'Plain'].map((name) => `src/parts/table.tsx#${name}`) })
  const [table, tabs, named, bare, plain] = Object.values(shapes)
  const [text, block, pick, record] = [{ is: 'text' }, { is: 'block' }, { is: 'pick' }, { is: 'record', of: {} }]
  assert.deepEqual(table, {
    columns: { is: 'list', of: { is: 'thing', of: { key: text, header: text, render: { is: 'call', of: block, reads: true } } } },
    rows: { is: 'list', of: record }, keyFn: { is: 'call', of: text, reads: true }, onRowClick: { is: 'call', of: null, optional: true },
  })
  assert.deepEqual(tabs, { tabs: { is: 'list', of: { is: 'thing', of: { key: pick, label: block } } }, active: pick, onChange: { is: 'call', of: null } })
  assert.deepEqual(named, { one: { is: 'record', of: { name: text } }, lost: { is: 'other' } })
  assert.deepEqual([bare, plain], [{}, null], 'nothing is needed, and nothing is said of what is')
})

test('what is a part of something that a library draws is known to be nothing by itself', async (t) => {
  const site = await open('', { files: { ...FILES, 'src/parts/select.tsx': `import { Select as Primitive } from 'radix-ui'
import { Form } from 'antd'
export const Select = (props) => <Primitive.Root {...props} />
export const SelectItem = (props) => <Primitive.Item {...props}><b>{props.children}</b></Primitive.Item>
const Over = (props) => <Primitive.Portal {...props} />
export const SelectList = (props) => <Over><div>{props.children}</div></Over>
export const Label = (props) => <label><SelectItem />{props.children}</label>
export const Field = (props) => <Form.Item {...props} />
export const Loop = (props) => <Loop {...props} />` } })
  t.after(() => site.close())
  const { parts } = await site.call('shapes', { keys: ['Select', 'SelectItem', 'SelectList', 'Label', 'Field', 'Loop'].map((name) => `src/parts/select.tsx#${name}`) })
  assert.deepEqual(parts.map((key) => key.split('#')[1]), ['SelectItem', 'SelectList'])
})
