import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { Project } from '../src/project.js'

function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tsv-asis-'))
  for (const [file, code] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  const resolve = async (source, importer) => {
    const base = path.resolve(path.dirname(importer), source)
    return ['', '.tsx', '.ts'].map((x) => base + x).find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null
  }
  const p = new Project({ root, resolve })
  return { p, now: (file) => p.live(p.scan().mods.get(file)).code.replace(/ data-tsv="[^"]*"/g, '') }
}
const block = (id, told = {}, kids) => ({ is: 'block', id, told, ...(kids !== undefined && { kids }) })
const thing = (of) => ({ is: 'thing', of })
const ACT = { is: 'act' }

const AWAY = `export function Away() {
  return (
    <main>
      <hr />
    </main>
  )
}
`
/** Two pages, the blocks of the first by their tags, and the place at the end of the second. */
async function pages(code, more = {}) {
  const { p, now } = project({ 'src/Home.tsx': code, 'src/Away.tsx': AWAY, ...more })
  const { elements } = await p.model()
  const idOf = (tag, nth = 0) => Object.values(elements).filter((e) => e.tag === tag && e.file === 'src/Home.tsx')[nth].id
  return { p, now, idOf, place: { after: Object.values(elements).find((e) => e.tag === 'hr').id } }
}
const HOME_OF_UI = `import { Card, Note, Table, Tabs } from "./ui"

export const Home = () => <main><Card label="1" /><Note>1</Note><Table columns={[]} rows={[]} /><Tabs tabs={[]} /></main>
`
const between = (code) => code.slice(code.indexOf('<hr />') + 7, code.indexOf('    </main>'))

test('копия на другой странице показывает то, что было на экране: слова, цвета, условия и строки списка', async () => {
  const { p, now, idOf, place } = await pages(`import { Badge, Card, Row } from "./ui"
import { cn } from "./cn"

export function Home({ user, rows, tone, onOpen }) {
  const total = rows.length
  return (
    <main>
      <Card
        title={user.name}
        tone={tone}
        wide
        onOpen={() => onOpen(user.id)}
        look={{ width: total }}
        className={cn("p-4", tone === "red" && "bg-red-500")}
        key={user.id}
      >
        <p onClick={onOpen} className="flex">
          Всего: {total} шт.
        </p>
        {user.isNew && (
          <Badge tone="green">
            Новый
          </Badge>
        )}
        {rows.map((row) => (
          <Row key={row.id} row={row} onEdit={() => onOpen(row.id)}>
            <b>{row.name}</b>
          </Row>
        ))}
        {rows.length ? <i>{rows[0].name}</i> : <u>Пусто</u>}
        {user.isOld && <s>Старый</s>}
        <Badge tone="blue">Всегда</Badge>
      </Card>
    </main>
  )
}
`, { 'src/ui.tsx': 'export const Badge = (p) => <em {...p} />\nexport const Card = (p) => <div {...p} />\nexport const Row = (p) => <li {...p} />\n', 'src/cn.ts': 'export const cn = (...all) => all.join(" ")\n' })
  const row = (id, name) => block(idOf('Row'), { row: thing({ id, name, 'a-b': [1, null] }), onEdit: ACT }, block(idOf('b'), {}, name))
  const seen = block(idOf('Card'), { title: 'Ада "Лав"', tone: 'red', wide: true, onOpen: ACT, look: thing({ width: 2 }), className: 'p-4 bg-red-500' }, [
    block(idOf('p'), { onClick: ACT, className: 'flex' }, ['Всего: ', 2, ' шт.']),
    block(idOf('Badge'), { tone: 'green' }, 'Новый'),
    [row(1, 'Чай'), row(2, '{Кофе}')],
    block(idOf('i'), {}, 'Чай'),
    false,
    block(idOf('Badge', 1), { tone: 'blue' }, 'Всегда'),
  ])
  // Without what is seen it is refused as before, and the clipboard keeps both.
  await assert.rejects(p.paste(place, [idOf('Card')]), /данные, которых здесь нет/)
  p.copy([idOf('Card')], 'one', [seen])
  assert.equal(await p.refusal(() => p.paste(place, 'one')), null)
  const { isStill, select } = await p.paste(place, 'one', 'Card')
  assert.ok(isStill && select)
  assert.equal(between(now('src/Away.tsx')), `      <Card
        title={"Ада \\"Лав\\""}
        tone="red"
        wide
        onOpen={() => {}}
        look={{ width: 2 }}
        className="p-4 bg-red-500"
      >
        <p className="flex">
          Всего: 2 шт.
        </p>
        <Badge tone="green">
          Новый
        </Badge>
        <Row row={{ id: 1, name: "Чай", "a-b": [1, null] }} onEdit={() => {}}>
          <b>Чай</b>
        </Row>
        <Row row={{ id: 2, name: "{Кофе}", "a-b": [1, null] }} onEdit={() => {}}>
          <b>{"{Кофе}"}</b>
        </Row>
        <i>Чай</i>
        <Badge tone="blue">Всегда</Badge>
      </Card>
`)
  assert.match(now('src/Away.tsx'), /^import \{ Badge, Card, Row \} from "\.\/ui"/)
  assert.doesNotMatch(now('src/Away.tsx'), /cn/)
})

test('то, что знает и другая страница, остаётся живым, а функция с данными и чужой блок копию не дают', async () => {
  const { p, now, idOf, place } = await pages(`import { useTranslation } from "react-i18next"
import { Chart } from "./ui"

export function Home({ user, children }) {
  const { t } = useTranslation()
  return (
    <main>
      <p title={t("a")}>{t("b")}: {user.name}</p>
      <Chart format={(v) => v + user.id} />
      <div>{children}</div>
    </main>
  )
}
`, { 'src/ui.tsx': 'export const Chart = (p) => <svg {...p} />\n' })
  await p.paste(place, [idOf('p')], 'Абзац', [block(idOf('p'), { title: 'Раз' }, ['Два', ': ', 'Ада'])])
  assert.match(now('src/Away.tsx'), /const \{ t \} = useTranslation\(\)[^]*<p title=\{t\("a"\)\}>\{t\("b"\)\}: Ада<\/p>/)
  for (const [tag, seen] of [['Chart', block(idOf('Chart'), { format: ACT })], ['div', block(idOf('div'), {}, block('src/Other.tsx:1:1', {}, 'x'))]])
    await assert.rejects(p.paste(place, [idOf(tag)], tag, [seen]), /данные, которых здесь нет/)
})

test('блок страницы, написанной классом, тоже встаёт таким, каким был на экране', async () => {
  const { p, now, idOf, place } = await pages(`import { Component } from "react"
import { Card } from "./ui"

export class Home extends Component {
  state = { open: 2 }
  render() {
    return (
      <main>
        <Card title={this.props.title} onOpen={() => this.setState({ open: 0 })} wide>
          <b>{this.state.open}</b> open
        </Card>
      </main>
    )
  }
}
`, { 'src/ui.tsx': 'export const Card = (p) => <section {...p} />\n' })
  const seen = block(idOf('Card'), { title: 'Заказы', onOpen: ACT, wide: true }, [block(idOf('b'), {}, 2), ' open'])
  await assert.rejects(p.paste(place, [idOf('Card')], 'Карточка'), /данные, которых здесь нет/)
  await p.paste(place, [idOf('Card')], 'Карточка', [seen])
  assert.equal(between(now('src/Away.tsx')), `      <Card title="Заказы" onOpen={() => {}} wide>
        <b>2</b> open
      </Card>
`)
})

test('часть, которую знал только её файл, становится общей, и отмена возвращает оба файла', async () => {
  const { p, now, idOf, place } = await pages(`const LABELS = { a: "Чай" }
type Tone = "red" | "blue"
function Mark({ tone }: { tone: Tone }) {
  return <i>{tone}</i>
}

export function Home() {
  return (
    <main>
      <p title={LABELS.a}><Mark tone={"red" as Tone} /></p>
    </main>
  )
}
`)
  const before = now('src/Home.tsx')
  await p.track(() => p.paste(place, [idOf('p')], 'Абзац'))
  assert.equal(now('src/Home.tsx'), before.replace('const LABELS', 'export const LABELS').replace('type Tone', 'export type Tone').replace('function Mark', 'export function Mark'))
  assert.match(now('src/Away.tsx'), /import \{ LABELS, Mark \} from "\.\/Home"\nimport type \{ Tone \} from "\.\/Home"[^]*<p title=\{LABELS\.a\}><Mark tone=\{"red" as Tone\} \/><\/p>/)
  // One of the two goes only with the other.
  const [share, insert] = p.edits
  assert.deepEqual([share.type, share.quiet, insert.type, share.pair === insert.pair], ['share', true, 'insert', true])
  p.unstage(insert.uid)
  assert.deepEqual(p.edits, [])
  assert.equal(now('src/Home.tsx'), before)
})

test('две копии, которым нужно одно и то же, не мешают друг другу, и без одной другая остаётся целой', async () => {
  const { p, now, idOf, place } = await pages(`const LABELS = { a: "Чай" }

export function Home() {
  return (
    <main>
      <p>{LABELS.a}</p>
      <b>{LABELS.a}</b>
    </main>
  )
}
`)
  await p.track(() => p.paste(place, [idOf('p'), idOf('b')], 'Два'))
  await p.track(() => p.paste(place, [idOf('b')], 'Ещё'))
  assert.equal(now('src/Home.tsx').match(/export const LABELS/g).length, 1)
  const [, first, , second] = p.edits
  p.unstage(first.uid)
  p.unstage(second.uid)
  assert.match(now('src/Home.tsx'), /^export const LABELS/)
  assert.match(now('src/Away.tsx'), /import \{ LABELS \} from "\.\/Home"[^]*<b>\{LABELS\.a\}<\/b>/)
  p.unstage(p.edits.at(-1).uid)
  assert.match(now('src/Home.tsx'), /^const LABELS/)
})

test('несколько вещей в одной подписи пишутся так, как стоят в коде, а чего не видно, того нет', async () => {
  const { p, now, idOf, place } = await pages(`import { Tile } from "./ui"

export function Home({ data }) {
  return (
    <main>
      <Tile
        value={
          <>
            {data.count}
            {data.most > 0 ? <span className="text-sm"> / {data.most}</span> : null}
          </>
        }
        note={data.note ? <>Всего {data.note}</> : null}
        mark={data.mark}
      />
    </main>
  )
}
`, { 'src/ui.tsx': 'export const Tile = (p) => <div>{p.value}{p.note}</div>\n' })
  const span = block(idOf('span'), { className: 'text-sm' }, [' / ', 9])
  await p.paste(place, [idOf('Tile')], 'Плитка', [block(idOf('Tile'), { value: block(null, {}, [5, span]), note: block(null, {}, ['Всего ', 7]) })])
  assert.equal(between(now('src/Away.tsx')), `      <Tile
        value={
          <>
            5
            <span className="text-sm"> / 9</span>
          </>
        }
        note={<>Всего 7</>}
      />
`)
  await assert.rejects(p.paste(place, [idOf('Tile')], 'Плитка', [block(idOf('Tile'), { value: block(null, {}, [5, null]), mark: { is: 'other' } })]), /данные, которых здесь нет/)
})

test('компонент проекта встаёт с придуманным: короткое в одну строку, вкладки и колонки списком, слова между тегами', async () => {
  const { p, now, place } = await pages(HOME_OF_UI, { 'src/ui.tsx': `export const Card = ({ label }) => <div>{label}</div>
export const Tabs = (p) => <nav>{p.tabs.map((one) => <a key={one.key} onClick={() => p.onChange(one.key)}>{one.label}</a>)}</nav>
export const Table = ({ columns, rows, keyFn }) => <table>{rows.map((row) => <tr key={keyFn(row)}>{columns.map((c) => <td key={c.key}>{c.render(row)}</td>)}</tr>)}</table>
export const Note = ({ children }) => <p>{children}</p>
` })
  const read = (of) => ({ is: 'read', of })
  const put = (name, told, inside) => p.stage({ type: 'insert', place, componentKey: `src/ui.tsx#${name}`, told, ...(inside && { inside }) }, name)
  await put('Table', { columns: [thing({ key: 'A-101', header: 'Колонка 1', render: read('first') })], rows: [thing({ id: '1', first: 'Значение 1.1' })], keyFn: read('id') })
  await put('Tabs', { tabs: [thing({ key: 'first', label: 'Подпись 1' }), thing({ key: 'second', label: 'Подпись 2' })], active: 'first', onChange: ACT })
  await put('Note', {}, 'Скидка {10%}')
  await put('Card', { label: 'Подпись' })
  assert.equal(between(now('src/Away.tsx')), `      <Card label="Подпись" />
      <Note>{"Скидка {10%}"}</Note>
      <Tabs
        tabs={[{ key: "first", label: "Подпись 1" }, { key: "second", label: "Подпись 2" }]}
        active="first"
        onChange={() => {}}
      />
      <Table
        columns={[{ key: "A-101", header: "Колонка 1", render: (row) => row.first }]}
        rows={[{ id: "1", first: "Значение 1.1" }]}
        keyFn={(row) => row.id}
      />
`)
  assert.deepEqual(now('src/Away.tsx').match(/^import \{ (.*) \} from "\.\/ui"/)?.[1].split(', ').sort(), ['Card', 'Note', 'Table', 'Tabs'])
  assert.ok(p.edits.every((edit) => !edit.told && !edit.inside), 'the code has it all')
  await assert.rejects(put('Card', { label: ACT }), /данные, которых здесь нет/)
})
