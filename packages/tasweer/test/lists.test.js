import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { changeText, fillGaps, kinOf, listsIn, placeIn, thingOf } from '../src/lists.js'
import { Project } from '../src/project.js'
import { temp } from './site.js'

/** What a file becomes when a thing of one of its lists is moved, copied or removed. */
function change(code, name, act, index, more) {
  const { things } = listsIn('a.ts', code).lists.find((l) => l.path === name)
  return changeText('a.ts', code, { path: name, index, was: thingOf(code, things[index].node), act, ...more })
}

const COLUMNS = `import { x } from './x'
import { y } from './y'

const columns = [
  // The first one
  { key: 'name', header: x('users.name') }, // stays
  { key: 'mail', header: x('users.mail') },
  {
    key: 'role',
    header: y('users.role'),
  },
]
`

test('a thing goes to another place with the comments around it', () => {
  assert.equal(
    change(COLUMNS, 'columns', 'move', 0, { to: 2 }).slice(COLUMNS.indexOf('const')),
    `const columns = [
  { key: 'mail', header: x('users.mail') },
  {
    key: 'role',
    header: y('users.role'),
  },
  // The first one
  { key: 'name', header: x('users.name') }, // stays
]
`,
  )
  assert.equal(change("const a = [{ id: 'one' }, { id: 'two' }, { id: 'three' }]\n", 'a', 'move', 2, { to: 0 }), "const a = [{ id: 'three' }, { id: 'one' }, { id: 'two' }]\n")
  assert.equal(change("const a = [\n  { id: 'one' },\n  { id: 'two' }\n]\n", 'a', 'move', 0, { to: 1 }), "const a = [\n  { id: 'two' },\n  { id: 'one' }\n]\n")
})

/** What a file becomes when a thing of one list goes into another one. */
const carried = (code, name, index, into, to) => change(code, name, 'move', index, { to, into: placeIn('a.ts', code, into, to) })

const NAV = `const nav = [
  {
    title: 'Park',
    items: [
      // The first one
      { label: 'Cars', to: '/cars' }, // often
      {
        label: 'Gates',
        to: '/gates',
      },
    ],
  },
  { title: 'Money', items: [{ label: 'Bills', to: '/bills' }] },
  {
    title: 'Other',
    items: [
      { label: 'Help', to: '/help' },
      { label: 'About', to: '/about' }
    ],
  },
]
`

test('a thing goes into another list, and stands there the way its new neighbours do', () => {
  const gone = NAV.replace(/ {6}\{\n[^]*? {6}\},\n/, '')
  assert.equal(carried(NAV, 'nav/0/items', 1, 'nav/2/items', 1), gone.replace("'/help' },\n", "'/help' },\n      {\n        label: 'Gates',\n        to: '/gates',\n      },\n"))
  assert.equal(carried(NAV, 'nav/0/items', 1, 'nav/2/items', 0), gone.replace("      { label: 'Help'", "      {\n        label: 'Gates',\n        to: '/gates',\n      },\n      { label: 'Help'"))
  // The last one there has no comma, and none has the new one.
  assert.equal(carried(NAV, 'nav/0/items', 1, 'nav/2/items', 2), gone.replace("'/about' }\n", "'/about' },\n      {\n        label: 'Gates',\n        to: '/gates',\n      }\n"))
  assert.equal(carried(NAV, 'nav/2/items', 1, 'nav/1/items', 1), NAV.replace("'/help' },\n      { label: 'About', to: '/about' }\n", "'/help' }\n").replace("'/bills' }]", "'/bills' }, { label: 'About', to: '/about' }]"))
  assert.equal(carried(NAV, 'nav/2/items', 0, 'nav/1/items', 0), NAV.replace("      { label: 'Help', to: '/help' },\n", '').replace("[{ label: 'Bills'", "[{ label: 'Help', to: '/help' }, { label: 'Bills'"))
})

test('the comments of a thing go along into another list, and the only one leaves nothing behind', () => {
  const moved = carried(NAV, 'nav/0/items', 0, 'nav/2/items', 1)
  assert.equal(moved, NAV.replace("      // The first one\n      { label: 'Cars', to: '/cars' }, // often\n", '').replace("'/help' },\n", "'/help' },\n      // The first one\n      { label: 'Cars', to: '/cars' }, // often\n"))
  assert.equal(carried(NAV, 'nav/1/items', 0, 'nav/2/items', 1), NAV.replace("[{ label: 'Bills', to: '/bills' }]", '[]').replace("'/help' },\n", "'/help' },\n      { label: 'Bills', to: '/bills' },\n"))
  // In one line they have to end before it does.
  assert.ok(carried(NAV, 'nav/0/items', 0, 'nav/1/items', 1).includes("[{ label: 'Bills', to: '/bills' }, /* The first one */ { label: 'Cars', to: '/cars' } /* often */]"))
})

test('lists of the same kind stand at the same place of another thing', () => {
  const kin = (code, path) => kinOf(listsIn('a.ts', code).lists, path).map((l) => l.path)
  assert.deepEqual(kin(NAV, 'nav/0/items'), ['nav/1/items', 'nav/2/items'])
  assert.deepEqual(kin(NAV, 'nav'), [])
  const apart = "const PARK = [{ to: '/cars' }]\nconst MONEY = [{ to: '/bills' }, { to: '/debts' }]\nconst OTHER = [{ to: '/help' }]\nconst nav = [{ title: 'Park', items: PARK }, { title: 'Money', items: MONEY }]\n"
  assert.deepEqual(kin(apart, 'PARK'), ['MONEY'])
  assert.deepEqual(kin(apart, 'OTHER'), [])
  // Something of the function may be used in the one that is made there.
  assert.deepEqual(kin("const PARK = [{ to: '/cars' }]\nfunction Nav({ t }) {\n  const money = [{ to: t('bills') }]\n  const nav = [{ items: PARK }, { items: money }]\n}\n", 'Nav/money'), [])
})

test('what is removed takes its line, its comments and its imports', () => {
  const left = change(COLUMNS, 'columns', 'remove', 2)
  assert.equal(left, COLUMNS.replace("import { y } from './y'\n", '').replace(/ {2}\{\n[^]*? {2}\},\n/, ''))
  assert.equal(change(COLUMNS, 'columns', 'remove', 0), COLUMNS.replace(/ {2}\/\/ The first one\n.*\n/, ''))
  assert.equal(change("const a = [\n  { id: 'one' },\n  { id: 'two' }\n]\n", 'a', 'remove', 1), "const a = [\n  { id: 'one' }\n]\n")
  assert.equal(change("const a = [{ id: 'one' }, { id: 'two' }]\n", 'a', 'remove', 0), "const a = [{ id: 'two' }]\n")
})

test('a copy is told from the first one by the code, and may have phrases of its own', () => {
  const code = "const a = [\n  { id: 'one', label: t('menu.one') },\n  { id: 'one2', label: 'Two' },\n]\n"
  assert.equal(change(code, 'a', 'copy', 0, { keys: { 'menu.one': 'menu.one2' } }), code.replace("one') },\n", "one') },\n  { id: 'one3', label: t('menu.one2') },\n"))
  // A name that is read is no id.
  assert.equal(change("const a = [{ name: 'Home' }, { name: 'Work' }]\n", 'a', 'copy', 1), "const a = [{ name: 'Home' }, { name: 'Work' }, { name: 'Work' }]\n")
})

test('a copy of a thing with a number gets the next one', () => {
  const rows = (...ids) => `const a = [\n${ids.map((id) => `  { id: ${id}, size: 3 },\n`).join('')}]\n`
  assert.equal(change(rows(1, 2, 7), 'a', 'copy', 0), rows(1, 8, 2, 7))
  assert.equal(change("const a = [{ key: 1 }, { key: 2 }]\n", 'a', 'copy', 1), "const a = [{ key: 1 }, { key: 2 }, { key: 3 }]\n")
  // Numbers that repeat, and those with a part of one, are about something else.
  assert.equal(change(rows(1, 1), 'a', 'copy', 0), rows(1, 1, 1))
  assert.equal(change(rows(1.5, 2), 'a', 'copy', 0), rows(1.5, 1.5, 2))
})

test('a thing that is there only sometimes moves with what it depends on', () => {
  const code = "const a = [\n  { id: 'one' },\n  isAdmin && { id: 'two' },\n  ...(isAdmin ? [{ id: 'three' }] : []),\n]\n"
  assert.equal(change(code, 'a', 'move', 2, { to: 0 }), "const a = [\n  ...(isAdmin ? [{ id: 'three' }] : []),\n  { id: 'one' },\n  isAdmin && { id: 'two' },\n]\n")
})

test('a thing is known by what the code says of it, wherever it is by now', () => {
  const [first] = listsIn('a.ts', COLUMNS).lists
  const was = thingOf(COLUMNS, first.things[0].node)
  const longer = COLUMNS.replace('= [\n', "= [\n  { key: 'id', header: 'No' },\n")
  assert.equal(changeText('a.ts', longer, { path: 'columns', index: 0, was, act: 'remove' }), change(longer, 'columns', 'remove', 1))
  // Only its words are others.
  const renamed = COLUMNS.replace('users.name', 'users.title')
  assert.equal(changeText('a.ts', renamed, { path: 'columns', index: 0, was, act: 'remove' }), change(renamed, 'columns', 'remove', 0))
  assert.throws(() => changeText('a.ts', COLUMNS, { path: 'columns', index: 0, was: '{ other: 1, header: 2 }', act: 'remove' }), /уже другой/)
})

test('a thing is told something else where it says what it is', () => {
  const set = (code, name, index, key, value) => change(code, name, 'set', index, { key, value })
  // It stands before what draws the thing, and in lines where the others do.
  assert.equal(set("const a = [{ key: 'sum', render: (x) => x.sum }, { key: 'day' }]\n", 'a', 0, 'align', 'right'), "const a = [{ key: 'sum', align: 'right', render: (x) => x.sum }, { key: 'day' }]\n")
  assert.equal(set(COLUMNS, 'columns', 2, 'width', 120), COLUMNS.replace("header: y('users.role'),\n", "header: y('users.role'),\n    width: 120,\n"))
  const wide = "const a = [{ key: \"sum\", width: 90 }, { key: \"day\", width: 80, fixed: true }]\n"
  assert.equal(set(wide, 'a', 0, 'width', 140), wide.replace('90', '140'))
  assert.equal(set(wide, 'a', 0, 'width', null), wide.replace(', width: 90', ''))
  assert.equal(set(wide, 'a', 1, 'width', null), wide.replace(', width: 80', ''))
  assert.equal(set(wide, 'a', 1, 'note', 'the "last"'), wide.replace('fixed: true', 'fixed: true, note: "the \\"last\\""'))
  // One that is there only sometimes, and one that a function makes for this list alone.
  assert.equal(set("const a = [{ key: 'one' }, ...(isAdmin ? [{ key: 'two' }] : [])]\n", 'a', 1, 'width', 60), "const a = [{ key: 'one' }, ...(isAdmin ? [{ key: 'two', width: 60 }] : [])]\n")
  const made = "const mail = (t) => ({ key: 'mail', header: t('mail') })\nconst a = [mail(t), { key: 'name' }]\n"
  assert.equal(set(made, 'a', 0, 'width', 60), made.replace("t('mail')", "t('mail'), width: 60"))
  assert.throws(() => set(made.replace('const mail', 'export const mail'), 'a', 0, 'width', 60), /другое место кода/)
})

/** A project that says in two languages what its table, its tabs and its menu are called. */
function project(t, files) {
  const root = temp('lists')
  t.after(() => fs.rmSync(root, { recursive: true }))
  const words = (users, menu) => JSON.stringify({ users, menu, common: { new: 'New' } }, null, 2) + '\n'
  const all = {
    'package.json': '{"name":"x"}',
    'src/locales/ru.json': words({ name: 'Имя', mail: 'Почта', status: 'Статус', any: 'Любой статус', on: 'Работает' }, { park: 'Парк', cars: 'Машины', gates: 'Въезды', money: 'Деньги', bills: 'Счета' }),
    'src/locales/en.json': words({ name: 'Name', mail: 'Mail', status: 'Status', any: 'Any status', on: 'Works' }, { park: 'Park', cars: 'Cars', gates: 'Gates', money: 'Money', bills: 'Bills' }),
    ...files,
  }
  for (const [name, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  const resolve = async (source, from) => {
    const at = path.join(root, path.dirname(path.relative(root, from)), source)
    return ['.tsx', '.ts', ''].map((end) => at + end).find((file) => fs.existsSync(file)) ?? null
  }
  const made = new Project({ root, resolve })
  const find = async (groups, files = ['src/Page.tsx'], beside) => (await made.findLists({ groups, files, page: ['Имя', 'Почта', 'Статус', 'Парк'], beside })).lists
  return { find, stage: (input) => made.stage(input), edits: () => made.edits, code: (file) => made.drafted().find((d) => d.file === file)?.code }
}
const row = (at, ...names) => ({ at, items: names.map((name) => [name].flat()) })

const PAGE = `import { useTranslation } from 'react-i18next'
import { Table } from './Table'

export function Page({ rows }) {
  const { t } = useTranslation()
  const columns = [
    { key: 'name', header: t('users.name'), badge: t('common.new') },
    { key: 'mail', header: t('users.mail'), render: (row) => <b>{t('common.new')}</b> },
    { key: 'status', header: t('users.status') },
    { key: 'more', header: 'Ещё' },
  ]
  return <Table columns={columns} rows={rows} />
}
`
const TABLE = 'export const Table = ({ columns }) => <table><thead><tr>{columns.map((c) => <th key={c.key}>{c.header}</th>)}</tr></thead></table>\n'

test('columns are found by their names, and one gets another name where the code has it', async (t) => {
  const { find, stage, code } = project(t, { 'src/Page.tsx': PAGE, 'src/Table.tsx': TABLE })
  // One of them is not on the page, and one there is not from the list.
  const [list] = await find([row(1, 'Имя', 'Статус', 'Ещё', 'Итого')])
  assert.deepEqual([list.path, list.index, list.ordered, list.items, list.things.map((c) => c.name)], ['Page/columns', 2, true, [0, 2, 3, -1], ['Имя', 'Почта', 'Статус', 'Ещё']])
  assert.deepEqual(list.things[2].words, { type: 'locale', space: list.things[2].words.space, path: ['users', 'status'], locale: 'ru' })
  assert.deepEqual(list.things[3].words, { type: 'literal', file: 'src/Page.tsx', index: 0, was: 'Ещё' })
  await stage({ ...list.things[2].words, value: 'Состояние' })
  await stage({ ...list.things[3].words, value: 'Прочее' })
  assert.match(code('src/locales/ru.json'), /"status": "Состояние"/)
  assert.match(code('src/Page.tsx'), /header: 'Прочее'/)
})

test('a page that sorts them itself, and rows that are made of data', async (t) => {
  const { find } = project(t, { 'src/Page.tsx': PAGE, 'src/Table.tsx': TABLE })
  assert.equal((await find([row(0, 'Ещё', 'Статус', 'Почта', 'Имя')]))[0].ordered, false)
  // Farther on in a line there are its contents, and not its name.
  assert.deepEqual(await find([row(0, ['A-1', '12', 'Анна', 'парковка', 'Имя'], ['A-2', '14', 'Олег', 'парковка', 'Почта'], ['A-3', '15', 'Лев', 'парковка', 'Статус'])]), [])
})

test('moving again goes on with the same edit, and back is no edit at all', async (t) => {
  const { find, stage, edits, code } = project(t, { 'src/Page.tsx': PAGE, 'src/Table.tsx': TABLE })
  const [{ file, path: way, things }] = await find([row(0, 'Имя', 'Почта', 'Статус', 'Ещё')])
  const move = (index, to) => stage({ type: 'list', file, path: way, index, was: things[0].was, act: 'move', to, said: 'Имя', name: 'Колонка «Имя»' })
  await move(0, 1)
  await move(1, 2)
  assert.deepEqual(edits().map((e) => [e.index, e.to]), [[0, 2]])
  assert.deepEqual(code(file).match(/key: '\w+'/g), ["key: 'mail'", "key: 'status'", "key: 'name'", "key: 'more'"])
  await move(2, 0)
  assert.deepEqual(edits(), [])
})

const MENU = `const LINKS = { '/cars': { label: 'menu.cars' }, '/gates': { label: 'menu.gates' }, '/bills': { label: 'menu.bills' } }
const NAV = {
  owner: [
    ['menu.park', ['/cars', '/gates']],
    ['menu.money', ['/bills']],
  ],
  guest: [
    ['menu.park', ['/cars', '/gates']],
    ['menu.money', ['/bills']],
  ],
}
export const Menu = ({ t, who }) => NAV[who].map(([title, links]) => <section key={title}><h3>{t(title)}</h3>{links.map((to) => <a key={to} href={to}>{t(LINKS[to].label)}</a>)}</section>)
`

test('a line of a menu goes to another group, also to one that has a single line, and back', async (t) => {
  const { find, stage, edits, code } = project(t, { 'src/Page.tsx': MENU })
  const file = 'src/Page.tsx'
  const [own] = await find([row(0, 'Машины', 'Въезды')])
  assert.equal(own.path, 'NAV/owner/0/1')
  // Whoever has another menu is not on the page, and a group stands there only once.
  const beside = await find([row(null, 'Счета'), row(null, 'Помощь', 'О нас')], [file], own)
  assert.deepEqual(beside.map(({ path, group, items }) => [path, group, items]), [['NAV/owner/1/1', 0, [0]]])
  // All groups may stand in one row with their titles.
  const [mixed] = await find([row(null, 'Парк', 'Машины', 'Въезды', 'Деньги', 'Счета')], [file], own)
  assert.deepEqual(mixed.items, [-1, -1, -1, -1, 0])

  const move = (path, index, to, into) => stage({ type: 'list', file, path, index, was: own.things[0].was, act: 'move', to, into, said: 'Машины', name: 'Пункт «Машины»' })
  await move('NAV/owner/0/1', 0, 1, 'NAV/owner/1/1')
  assert.match(code(file), /owner: \[\n {4}\['menu\.park', \['\/gates'\]\],\n {4}\['menu\.money', \['\/bills', '\/cars'\]\],/)
  const [{ uid }] = edits()
  await move('NAV/owner/1/1', 1, 0)
  assert.match(code(file), /owner: \[\n {4}\['menu\.park', \['\/gates'\]\],\n {4}\['menu\.money', \['\/cars', '\/bills'\]\],/)
  assert.deepEqual(edits().map((e) => e.uid), [uid])
  await move('NAV/owner/1/1', 0, 1, 'NAV/owner/0/1')
  assert.match(code(file), /owner: \[\n {4}\['menu\.park', \['\/gates', '\/cars'\]\],\n {4}\['menu\.money', \['\/bills'\]\],/)
  await move('NAV/owner/0/1', 1, 0)
  assert.deepEqual(edits(), [])
})

test('a copy gets a name of its own in every language', async (t) => {
  const { find, stage, edits, code } = project(t, { 'src/Page.tsx': PAGE, 'src/Table.tsx': TABLE })
  const [{ file, path: way, things }] = await find([row(0, 'Имя', 'Почта', 'Статус', 'Ещё')])
  await stage({ type: 'list', file, path: way, index: 0, was: things[0].was, act: 'copy', said: 'Имя', name: 'Колонка «Имя»' })
  // What other places say as well stays one phrase.
  assert.match(code(file), /\n {4}\{ key: 'name2', header: t\('users\.name2'\), badge: t\('common\.new'\) \},\n {4}\{ key: 'mail'/)
  assert.match(code('src/locales/ru.json'), /"name": "Имя",\n {4}"name2": "Имя"/)
  assert.match(code('src/locales/en.json'), /"name": "Name",\n {4}"name2": "Name"/)
  assert.equal(new Set(edits().map((e) => e.pair)).size, 1)
})

test('a copy may go to another place at once, also into another list', async (t) => {
  const { find, stage, edits, code } = project(t, { 'src/Page.tsx': PAGE, 'src/Table.tsx': TABLE, 'src/Menu.tsx': MENU })
  const [{ file, path: way, things }] = await find([row(0, 'Имя', 'Почта', 'Статус', 'Ещё')])
  const heads = () => [...code(file).matchAll(/\{ key: '(\w+)'/g)].map(([, key]) => key)
  const copy = (to) => stage({ type: 'list', file, path: way, index: 0, was: things[0].was, act: 'copy', to, said: 'Имя', name: 'Колонка «Имя»' })
  await copy(2)
  assert.deepEqual(heads(), ['name', 'mail', 'name2', 'status', 'more'])
  await copy(0)
  assert.deepEqual(heads(), ['name3', 'name', 'mail', 'name2', 'status', 'more'])
  assert.equal(edits().filter((e) => e.type === 'list').length, 2)

  const menu = 'src/Menu.tsx'
  const [own] = await find([row(0, 'Машины', 'Въезды')], [menu])
  await stage({ type: 'list', file: menu, path: own.path, index: 0, was: own.things[0].was, act: 'copy', to: 1, into: 'NAV/owner/1/1', said: 'Машины', name: 'Пункт «Машины»' })
  assert.match(code(menu), /owner: \[\n {4}\['menu\.park', \['\/cars', '\/gates'\]\],\n {4}\['menu\.money', \['\/bills', '\/cars'\]\],/)
})

const GRID = `import type { ReactNode } from 'react'
import type { Side } from './sides'
export type Column<T> = {
  key: string
  header: string
  render?: (row: T) => ReactNode
  align?: Side
  /** Pixels. */
  width?: number | string
  sortable?: boolean
  sortKey?: string
  fixed?: 'left'
}
export function Grid<T>({ columns }: { columns: Column<T>[]; rows: T[] }) { return <table><thead><tr>{columns.map((c) => <th key={c.key}>{c.header}</th>)}</tr></thead></table> }
`
const TYPED = `import { Grid, type Column } from './ui'
type Row = { name: string }
WHERE
export function Page({ t, rows, w }) { return <Grid columns={columns} rows={rows} /> }
`
const THINGS = "[{ key: 'name', header: t('users.name'), width: 120 }, { key: 'mail', header: t('users.mail'), align: 'right', width: w }]"

test('what a column can be told is read from the type that the code gives the list, wherever that is', async (t) => {
  const ways = {
    'const columns: Column<Row>[] = LIST': 'a variable', 'const columns = LIST satisfies Column<Row>[]': 'a check', 'const columns = useMemo<Column<Row>[]>(() => LIST, [])': 'a call',
    'const columns = make()\nfunction make(): Column<Row>[] { return LIST }': 'a function', 'type Columns<T> = Array<Column<T>>\nconst columns: Columns<Row> = isAll ? LIST : []': 'another type', 'const columns = LIST': 'the component that gets it',
  }
  for (const [where, what] of Object.entries(ways)) {
    const { find } = project(t, { 'src/Page.tsx': TYPED.replace('WHERE', where.replace('LIST', THINGS)), 'src/ui.tsx': "export * from './grid'\n", 'src/grid.tsx': GRID, 'src/sides.ts': "export type Side = 'left' | 'right'\n" })
    const [{ settings, things }] = await find([row(0, 'Имя', 'Почта')])
    assert.deepEqual(settings.map(({ name, kind, values, numbers, note }) => [name, kind, values ?? numbers ?? note]), [['align', 'choice', ['left', 'right']], ['width', 'text', true], ['sortable', 'flag', undefined], ['fixed', 'choice', ['left']]], what)
    assert.deepEqual(things.map(({ props, codes }) => [props, codes]), [[{ key: 'name', width: 120 }, ['header']], [{ key: 'mail', align: 'right' }, ['header', 'width']]])
  }
})

test('the columns of a library are known, and where nothing tells it, the others of the list do', async (t) => {
  const told = async (code) => (await project(t, { 'src/Page.tsx': code }).find([row(0, 'Имя', 'Почта')]))[0].settings.map(({ name, kind }) => `${name} ${kind}`)
  const antd = ['width text', 'align choice', 'fixed choice', 'ellipsis flag', 'hidden flag']
  const list = "[{ dataIndex: 'name', title: t('users.name') }, { dataIndex: 'mail', title: t('users.mail') }]"
  assert.deepEqual(await told(`import { Table } from 'antd'\nexport const Page = ({ t }) => <Table columns={${list}} />\n`), antd)
  assert.deepEqual(await told(`import { Table, type TableProps } from 'antd'\nexport const Page = ({ t }) => { const columns: TableProps<Row>['columns'] = ${list}; return <Table columns={columns} /> }\n`), antd)
  assert.deepEqual(await told(`import type { ColumnsType } from 'antd/es/table'\nexport const Page = ({ t }) => { const columns: ColumnsType<Row> = ${list}; return <List columns={columns} /> }\n`), antd)
  assert.deepEqual(await told("export const Page = ({ t }) => [{ key: 'a', label: t('users.name'), align: 'right' }, { key: 'b', label: t('users.mail'), wide: true, sortKey: 'mail' }].map((c) => <th key={c.key}>{c.label}</th>)\n"), ['align choice', 'wide flag'])
})

test('a column is told something else, and the same as before is no edit at all', async (t) => {
  const { find, stage, edits, code } = project(t, { 'src/Page.tsx': PAGE, 'src/Table.tsx': TABLE })
  const file = 'src/Page.tsx'
  const set = async (key, value) => {
    const [{ path, things }] = await find([row(0, 'Имя', 'Почта', 'Статус', 'Ещё')], [file, 'src/Table.tsx'])
    return stage({ type: 'list', file, path, index: 0, was: things[0].was, act: 'set', key, value, said: 'Имя', name: 'Колонка «Имя»' })
  }
  await set('width', 120)
  await set('width', 140)
  await set('align', 'right')
  assert.match(code(file), /\{ key: 'name', header: t\('users\.name'\), badge: t\('common\.new'\), width: 140, align: 'right' \}/)
  assert.deepEqual(edits().map(({ key, value }) => [key, value]), [['width', 140], ['align', 'right']])
  await set('align', null)
  assert.deepEqual(edits().map(({ key, value }) => [key, value]), [['width', 140]])
  await set('width', null)
  assert.deepEqual(edits(), [])
})

test('names may stand apart from the list', async (t) => {
  const { find } = project(t, {
    'src/Page.tsx': `import { NAV } from './nav'\nexport const Page = () => <nav>{NAV.admin.map(([s, items]) => <Section key={s} name={s} items={items} />)}</nav>\n`,
    'src/nav.ts': `const ITEMS = {
  '/cars': { label: ['menu.cars', 'Cars'] },
  '/gates': { label: ['menu.gates', 'Gates'] },
  '/bills': { label: ['menu.bills', 'Bills'] },
}
const SECTIONS = { park: ['menu.park', 'Park'], money: ['menu.money', 'Money'] }
export const NAV = {
  guest: [
    ['money', ['/bills']],
    ['park', ['/cars', '/gates']],
  ],
  admin: [
    ['park', ['/cars', '/gates']],
    ['money', ['/bills']],
  ],
}
`,
  })
  const sections = row(0, ['Парк', 'Машины', 'Въезды'], ['Деньги', 'Счета'])
  const [lines, whole] = await find([row(1, 'Машины', 'Въезды'), sections])
  // The same lines are there for others too, and what stands around tells whose they are.
  assert.deepEqual([lines.path, lines.index, lines.things.map((l) => l.name)], ['NAV/admin/0/1', 1, ['Машины', 'Въезды']])
  assert.deepEqual([whole.path, whole.things.map((l) => l.name)], ['NAV/admin', ['Парк', 'Деньги']])
  // Their names can be others, and a copy would need more than a name.
  assert.deepEqual(lines.things[0].words.path, ['menu', 'cars'])
  assert.equal(lines.things[0].named, true)
})

test('a closed list to choose from is known by what is chosen', async (t) => {
  const { find } = project(t, {
    'src/Page.tsx': `import { Select } from './Select'
export function Page() {
  const { t } = useTranslation()
  const states = [{ value: 'any', label: t('users.any') }, { value: 'on', label: t('users.on') }, { value: 'off', label: 'Выключен' }]
  const titles = [{ title: t('users.any') }, { title: 'Другое' }]
  return <Select options={states} aria-label={titles[0].title} />
}
`,
    'src/Select.tsx': 'export const Select = ({ options }) => <button aria-haspopup="listbox">{options[0].label}</button>\n',
  })
  const [list] = await find([row(null, 'Любой статус')])
  assert.deepEqual([list.path, list.items, list.things.map((o) => o.name)], ['Page/states', [0], ['Любой статус', 'Работает', 'Выключен']])
  assert.deepEqual(await find([row(null, 'Что-то ещё')]), [])
})

const MADE = `const mailColumn = (t) => ({ key: 'mail', header: t('users.mail') })
const plain = (key, header) => ({ key, header })
function roleColumn({ t }, isWide) {
  const header = isWide ? t('users.roleAndPlace') : t('users.role')
  return { key: 'role', header, cell: () => 'Nobody' }
}
const base = (t) => [plain('id', 'Number'), { key: 'name', header: t('users.name') }]
const other = (t) => { const header = t('users.other'); return header }

export const columns = (t, c) => [
  ...base(t),
  mailColumn(t),
  roleColumn(c, true),
  plain('state', 'State'),
  elsewhere(t),
]
`

test('a thing that a function of the file makes is called by what the function says', () => {
  const { things } = listsIn('a.ts', MADE).lists.find((l) => l.path === 'columns')
  assert.deepEqual(things.map(({ said, ids, parts }) => [said.map((s) => s.text), ids, parts?.map((p) => p.said.at(-1).text)]), [
    [[], [], ['Number', 'users.name']],
    [['users.mail'], ['mail'], undefined],
    [['users.roleAndPlace', 'users.role'], ['role'], undefined],
    // What it is given is said right in the list.
    [['state', 'State'], [], undefined],
    [[], [], undefined],
  ])
})

test('things without a name are known by those around them', () => {
  const nameless = (...all) => (t) => all.includes(t)
  assert.deepEqual(fillGaps([-1, 1, -1, 3], 4, nameless(0, 2)), [0, 1, 2, 3])
  assert.deepEqual(fillGaps([0, -1, -1], 3, nameless(1, 2)), [0, 1, 2])
  // One is missing on the page, or one of them has a name, and it is not there.
  assert.deepEqual(fillGaps([0, -1, 3], 4, nameless(1, 2)), [0, -1, 3])
  assert.deepEqual(fillGaps([0, -1, -1, 3], 4, nameless(1)), [0, -1, -1, 3])
})
