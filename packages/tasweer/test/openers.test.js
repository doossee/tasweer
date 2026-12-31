// What brings a block to the page that is not there: the press that opens its window, and only one that does nothing else.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { Project } from '../src/project.js'

/** A site of these files. `openers` asks for the block with a tag, and gives each press by its tag and name. */
async function site(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-openers-'))
  const put = (name, code) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), code)
  }
  put('package.json', '{"dependencies":{"react":"19"}}')
  for (const [name, code] of Object.entries(files)) put(name, code)
  const resolve = async (source, from) => ['.tsx', '.ts'].map((end) => path.resolve(path.dirname(from), source) + end).find((file) => fs.existsSync(file)) ?? null
  const project = new Project({ root, resolve })
  const { elements } = await project.model()
  const all = Object.values(elements)
  return async (tag, owner) => {
    const { id } = all.find((el) => el.tag === tag && (!owner || el.owner.endsWith(`#${owner}`)))
    const { openers, closed } = await project.findOpeners({ id, seen: all.map((el) => el.id) })
    return { closed, openers: openers.map(({ id, name, ...more }) => [elements[id].props.title ?? elements[id].tag, name, ...Object.values(more)]) }
  }
}

test('a window is opened by the button that only opens it', async () => {
  const ask = await site({
    'src/page.tsx': `import { useState } from 'react'
      import { useNavigate } from 'react-router-dom'
      import { save } from './api'
      export function Page({ rows }) {
        const [open, setOpen] = useState(false)
        const [note, setNote] = useState('')
        const go = useNavigate()
        const { reset: clear } = useForm()
        return (
          <div>
            <button title="saves" onClick={() => { save(note); setOpen(true) }} />
            <button title="leaves" onClick={() => { go('/'); setOpen(true) }} />
            <button title="closes" onClick={() => setOpen(false)} />
            <button title="opens" onClick={(event) => { event.stopPropagation(); clear(); setNote(''); setOpen(true) }} />
            <input title="types" onChange={(event) => setNote(event.target.value)} />
            {open ? <Dialog onClose={() => setOpen(false)} /> : null}
            {rows.length > 0 && <Total />}
          </div>
        )
      }
      function Dialog() { return <dialog /> }
      function Total() { return <b /> }`,
    'src/api.ts': `export const save = (note: string) => fetch('/notes', { method: 'POST', body: note })`,
  })
  assert.deepEqual(await ask('Dialog'), { closed: true, openers: [['opens', 'onClick']] })
  // Data brings that one, and no press.
  assert.deepEqual(await ask('Total'), { closed: false, openers: [] })
})

test('a window whose state is in a hook, that is told of it on its way, and the same hook twice', async () => {
  const ask = await site({
    'src/use-window.ts': `import { useState } from 'react'
      export function useWindow() {
        const [item, setItem] = useState<object | null>(null)
        return { item, show: (next: object) => setItem(next), create: () => setItem({ isNew: true }), hide: () => setItem(null) }
      }`,
    'src/page.tsx': `import { useWindow } from './use-window'
      import { Table, Act } from './table'
      export function Page({ rows }) {
        const order = useWindow()
        const guest = useWindow()
        return (
          <div>
            <Act title="new order" onClick={order.create} />
            <Act title="new guest" onClick={() => guest.create()} />
            <Table title="orders" rows={rows} onPick={order.show} />
            <OrderHost open={order.item !== null} onClose={order.hide} />
            {guest.item && <Guest />}
          </div>
        )
      }
      function OrderHost(props) { return <Order {...props} /> }
      function Order({ open }) { if (!open) return null; return <section /> }
      function Guest() { return <aside /> }`,
    'src/table.tsx': `export function Table({ rows, onPick }) { return <ul>{rows.map((row) => <li key={row.id} onClick={() => onPick(row)} />)}</ul> }
      export function Act({ title, onClick }) { return <button onClick={onClick}>{title}</button> }`,
  })
  // A row of a table is needed for the one that is told what has been pressed. The button in Act does in each place something else.
  assert.deepEqual(await ask('section'), { closed: true, openers: [['new order', 'onClick'], ['li', 'onClick'], ['orders', 'onPick', true]] })
  assert.deepEqual(await ask('Guest'), { closed: true, openers: [['new guest', 'onClick']] })
})

test('a tab is chosen by its name, and the last one is what is left', async () => {
  const ask = await site({
    'src/page.tsx': `import { useState } from 'react'
      type Tab = 'people' | 'roles' | 'log'
      export function Page() {
        const [tab, setTab] = useState<Tab>('people')
        const [view, setView] = useState<'list' | 'map'>('list')
        return (
          <div>
            <Tabs title="tabs" active={tab} onChange={setTab} />
            <select title="views" value={view} onChange={(event) => setView(event.target.value)} />
            {tab === 'people' ? <People /> : tab === 'roles' ? <Roles /> : <Log />}
            {view === 'map' && <Map />}
          </div>
        )
      }
      function People() { return <i /> }
      function Roles() { return <b /> }
      function Log() { return <u /> }
      function Map() { return <s /> }`,
  })
  assert.deepEqual((await ask('Roles')).openers, [['tabs', 'onChange', ['roles']]])
  assert.deepEqual((await ask('Log')).openers, [['tabs', 'onChange', ['log']]])
  assert.deepEqual((await ask('Map')).openers, [['views', 'onChange', [{ target: { value: 'map' } }]]])
})
