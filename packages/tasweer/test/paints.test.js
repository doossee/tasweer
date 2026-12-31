// Colours that the code gives to a tag by themselves, like those of a chart: where each of them stands, and what is written there.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { Project } from '../src/project.js'
import { temp } from './site.js'

const HUES = `export const hues = {
  axis: "#94a3b8",
  blue: "#3b82f6",
  green: "#10b981",
  amber: '#f59e0b',
} as const;

export const series = [
  hues.blue,
  hues.green,
  hues.amber,
] as const;
`
const CHART = `import { Area, Bar, Cell, CartesianGrid, Line } from "recharts";
import { hues, series } from "./hues";

const ENTRIES = hues.blue;
const STATUS: Record<string, string> = { paid: hues.green, late: "#ff0000" };
const COLORS = { income: "#10b981", cost: "#ef4444" };
const colorOf = (n: number) => {
  if (n > 3) return "#123456";
  return hues.axis;
};

export function Chart({ rows, tone }) {
  return (
    <div>
      <CartesianGrid stroke={hues.axis} vertical={false} />
      <Bar dataKey="a" fill={ENTRIES} />
      <p style={{ color: ENTRIES, padding: 4 }}>In</p>
      <Bar dataKey="b" fill="#8b5cf6" />
      {rows.map((row, i) => (
        <Cell key={row.name} fill={STATUS[row.name] ?? series[i % series.length]} fillOpacity={0.4} />
      ))}
      {rows.map((row) => <Cell key={row.day} fill={row.now ? hues.green : hues.blue} />)}
      <linearGradient id="fade"><stop stopColor={series[0]} /><stop stopColor={series[0]} /></linearGradient>
      <Area stroke={series[0]} fill="url(#fade)" />
      <Line stroke={COLORS.income} tick={{ fill: hues.axis, fontSize: 11 }} />
      <Line stroke={tone} />
      <Line stroke={colorOf(rows.length)} />
    </div>
  );
}
`
const roots = []
after(() => roots.forEach((root) => fs.rmSync(root, { recursive: true, force: true })))

/** A project of these files, with what a test asks of it. */
function siteOf(files) {
  const root = temp('paints')
  roots.push(root)
  for (const [file, code] of Object.entries({ 'package.json': '{}', ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  const resolve = async (source, from) => {
    const to = source.startsWith('@/') ? path.join(root, 'src', source.slice(2)) : path.resolve(path.dirname(from), source)
    return ['', '.ts', '.tsx'].map((end) => to + end).find((file) => fs.existsSync(file) && fs.statSync(file).isFile()) ?? null
  }
  const project = new Project({ root, resolve })
  const elements = (file) => [...project.scan().mods.get(file).elements.values()]
  const at = (tag, n = 0, file = 'src/Chart.tsx') => elements(file).filter((el) => el.tag === tag)[n].id
  const paint = async (id, name) => {
    const { paints, sets } = await project.findPaints({ id })
    const found = paints.find((one) => one.name === name)
    return { ...found, set: sets[found?.colors[0]?.set] }
  }
  const change = async (id, name, color, next) => {
    const [first, ...also] = (await paint(id, name)).colors[color].places
    return project.stage({ type: 'paint', name, by: id, ...first, ...(also.length && { also }), ...next })
  }
  const code = (file) => project.drafted().find((d) => d.file === file)?.code ?? fs.readFileSync(path.join(root, file), 'utf8')
  return { project, at, paint, change, code }
}
const chart = () => siteOf({ 'src/hues.ts': HUES, 'src/Chart.tsx': CHART })
const values = ({ colors }) => colors.map((one) => one.value)
const named = ({ set }) => set.colors.map((one) => one.name)

test('a colour is found through the names that the code goes by', async () => {
  const { at, paint } = chart()
  const grid = await paint(at('CartesianGrid'), 'stroke')
  assert.deepEqual(values(grid), ['#94a3b8'])
  assert.equal(grid.colors[0].called, 'axis')
  assert.deepEqual(named(grid), ['axis', 'blue', 'green', 'amber'])
  // A name of the same file is followed to what it stands for: it is changed there.
  const bar = await paint(at('Bar'), 'fill')
  assert.deepEqual(values(bar), ['#3b82f6'])
  assert.equal(bar.colors[0].uses, 2)
  assert.deepEqual(bar.colors[0].places.map(({ id, way, was }) => [id, way, was]), [[undefined, ['ENTRIES'], 'hues.blue']])
  assert.deepEqual(values(await paint(at('Bar', 1), 'fill')), ['#8b5cf6'])
  assert.deepEqual(values(await paint(at('p'), 'style.color')), ['#3b82f6'])
  assert.deepEqual(values(await paint(at('Line'), 'stroke')), ['#10b981'])
  assert.deepEqual(values(await paint(at('Line'), 'tick.fill')), ['#94a3b8'])
})

test('one of a list, a condition and a function have all the colours they may have', async () => {
  const { at, paint } = chart()
  const cell = await paint(at('Cell'), 'fill')
  assert.deepEqual(cell.colors.map(({ at, value }) => [at, value]), [['paid', '#10b981'], ['late', '#ff0000'], ['0', '#3b82f6'], ['1', '#10b981'], ['2', '#f59e0b']])
  assert.deepEqual(values(await paint(at('Cell', 1), 'fill')), ['#10b981', '#3b82f6'])
  assert.deepEqual(values(await paint(at('Line', 2), 'stroke')), ['#123456', '#94a3b8'])
  // What comes from outside may be any: it is not to be changed here.
  assert.deepEqual(values(await paint(at('Line', 1), 'stroke')), [null])
})

test('a gradient is changed by its steps, all of one colour at once', async () => {
  const { project, at, paint, change, code } = chart()
  const area = await paint(at('Area'), 'fill')
  assert.equal(area.colors.length, 1)
  assert.equal(area.colors[0].places.length, 2)
  await change(at('Area'), 'fill', 0, { code: 'series[2]', said: 'amber' })
  assert.match(code('src/Chart.tsx'), /<stop stopColor=\{series\[2\]\} \/><stop stopColor=\{series\[2\]\} \/>/)
  assert.deepEqual(project.edits.map((edit) => Boolean(edit.quiet)), [false, true])
  assert.equal(project.edits[0].pair, project.edits[1].pair)
})

test('another colour is written where the code says it, and the same one leaves nothing', async () => {
  const { project, at, change, code } = chart()
  await change(at('Bar'), 'fill', 0, { code: 'hues.amber', said: 'amber' })
  assert.match(code('src/Chart.tsx'), /const ENTRIES = hues\.amber;/)
  await change(at('Bar'), 'fill', 0, { text: '#abcdef' })
  assert.match(code('src/Chart.tsx'), /const ENTRIES = "#abcdef";/)
  assert.equal(project.edits.length, 1)
  await change(at('Bar'), 'fill', 0, { code: 'hues.blue', said: 'blue' })
  assert.equal(project.edits.length, 0)

  await change(at('Bar', 1), 'fill', 0, { text: '#00ff00' })
  assert.match(code('src/Chart.tsx'), /<Bar dataKey="b" fill="#00ff00" \/>/)
  await change(at('CartesianGrid'), 'stroke', 0, { text: '#eeeeee' })
  assert.match(code('src/Chart.tsx'), /<CartesianGrid stroke="#eeeeee" vertical=\{false\} \/>/)
  await change(at('p'), 'style.color', 0, { code: 'hues.green', said: 'green' })
  assert.match(code('src/Chart.tsx'), /const ENTRIES = hues\.green;/)
  await change(at('Line'), 'tick.fill', 0, { text: '#111111' })
  assert.match(code('src/Chart.tsx'), /tick=\{\{ fill: "#111111", fontSize: 11 \}\}/)
  await change(at('Cell', 1), 'fill', 1, { code: 'hues.axis', said: 'axis' })
  assert.match(code('src/Chart.tsx'), /fill=\{row\.now \? hues\.green : hues\.axis\}/)
  await change(at('Line', 2), 'stroke', 0, { text: '#0a0a0a' })
  assert.match(code('src/Chart.tsx'), /if \(n > 3\) return "#0a0a0a";/)
})

test('one of a list that all charts share is changed in the list', async () => {
  const { project, at, paint, change, code } = chart()
  const { colors } = await paint(at('Cell'), 'fill')
  assert.equal(colors[3].shared, true)
  await change(at('Cell'), 'fill', 3, { code: 'hues.axis', said: 'axis' })
  assert.match(code('src/hues.ts'), /series = \[\n {2}hues\.blue,\n {2}hues\.axis,\n {2}hues\.amber,\n\] as const;/)
  await change(at('Cell'), 'fill', 0, { text: '#222222' })
  assert.match(code('src/Chart.tsx'), /paid: "#222222", late: "#ff0000"/)
  assert.deepEqual(project.edits.map((edit) => edit.file), ['src/hues.ts', 'src/Chart.tsx'])
})

test('a colour of the site goes by its name', async () => {
  const site = siteOf({
    'src/index.css': '@import "tailwindcss";\n:root {\n  --chart-1: oklch(0.6 0.2 40);\n  --chart-2: #2a9d8f;\n}\n@theme inline {\n  --color-chart-1: var(--chart-1);\n  --color-chart-2: var(--chart-2);\n}\n',
    'src/Chart.tsx': 'import { Bar } from "recharts"\nconst config = { desktop: { label: "Desktop", color: "var(--chart-1)" } }\nexport const Chart = () => (\n  <Box config={config}>\n    <Bar fill="var(--color-desktop)" />\n    <Bar fill="var(--chart-2)" />\n  </Box>\n)\n',
  })
  const bar = await site.paint(site.at('Bar'), 'fill')
  assert.equal(bar.colors[0].value, 'var(--chart-1)')
  await site.change(site.at('Bar'), 'fill', 0, { text: 'var(--chart-2)' })
  assert.match(site.code('src/Chart.tsx'), /color: "var\(--chart-2\)"/)
  assert.equal((await site.paint(site.at('Bar', 1), 'fill')).colors[0].called, 'chart-2')
})
