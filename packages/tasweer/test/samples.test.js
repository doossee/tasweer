import assert from 'node:assert/strict'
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

test('a page of the site gets its own React and each component, and reads one only when it is asked for', async (t) => {
  /** These projects have no packages. */
  const react = { name: 'react', enforce: 'pre', resolveId: (id) => (/^react(-dom)?(\/|$)/.test(id) ? `\0${id}` : null), load: (id) => (id.startsWith('\0react') ? 'export const jsxDEV = () => {}, Fragment = 0, createRoot = 0' : null) }
  const site = await open('', { plugins: [react], files: { 'src/components/ui/list.tsx': 'export function List({ rows }: { rows: string[] }) { return <ul>{rows.map((row) => <li key={row}>{row}</li>)}</ul> }\nfunction Inner() { return <hr /> }\n' } })
  t.after(() => site.close())
  const { components } = await site.call('model')
  assert.deepEqual(components['src/components/ui/list.tsx#List'].stubs, { rows: [] })
  const code = await (await fetch(`${site.url}/@id/__x00__virtual:tasweer-samples`)).text()
  assert.match(code, /window\.tasweerSamples = \{\s*React,\s*createRoot,/)
  assert.match(code, /"src\/components\/ui\/list\.tsx#List": \(\) => import\("\/src\/components\/ui\/list\.tsx"\)\.then\(\(m\) => m\["List"\]\)/)
  assert.doesNotMatch(code, /#Inner|from "\/src\//)
})
