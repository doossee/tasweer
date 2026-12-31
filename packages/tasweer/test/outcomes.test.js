// Settings that the code chooses for a block by what the data says: which values they may come to, where each of them stands, and what is written there.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { Project } from '../src/project.js'
import { temp } from './site.js'

const FILES = {
  'package.json': '{}',
  'src/Badge.tsx': `export type Tone = 'info' | 'good' | 'bad' | 'plain'
export function Badge({ tone, children }: { tone: Tone; children?: React.ReactNode }) {
  return <span className={'badge badge-' + tone}>{children}</span>
}
`,
  'src/tones.ts': `import type { Tone } from './Badge'

export const TONES: Record<string, Tone> = { paid: 'good', late: 'bad' }
export function toneOf(state: string, left: number): Tone {
  switch (state) {
    case 'new':
    case 'sent':
      return 'info'
    case 'done':
      return 'good'
  }
  if (state === 'lost' || state === 'broken') return 'bad'
  if (left < 3) return 'bad'
  return 'plain'
}
`,
  'src/Order.tsx': `import { useMemo } from 'react'
import { Badge } from './Badge'
import { TONES, toneOf } from './tones'

type Status = 'open' | 'busy' | 'closed'
export function Order({ status, order, isMine }) {
  const looks: Record<Status, { tone: 'info' | 'plain'; label: string }> = {
    open: { tone: 'info', label: 'Open' },
    busy: { tone: "info", label: 'Busy' },
    closed: { tone: 'plain', label: 'Closed' },
  }
  const look = looks[status] ?? looks.open
  const { tone, label: words } = looks[status]
  const kept = useMemo(() => ({ on: 'good', off: 'plain' }) as const, [])
  return (
    <div>
      <Badge tone={look.tone}>{look.label}</Badge>
      <Badge tone={tone}>{words}</Badge>
      <Badge tone={TONES[order.state] ?? 'plain'}>{order.state}</Badge>
      <Badge tone={toneOf(order.state, order.left)}>{order.left}</Badge>
      <Badge tone={order.kind === 'gift' ? 'good' : isMine ? 'info' : 'plain'}>{order.kind}</Badge>
      <Badge tone={kept[order.switch]}>{order.switch}</Badge>
      <Badge tone={order.tone}>{order.tone}</Badge>
      <Badge tone="bad">Bad</Badge>
    </div>
  )
}
`,
}
const roots = []
after(() => roots.forEach((root) => fs.rmSync(root, { recursive: true, force: true })))

function shop() {
  const root = temp('outcomes')
  roots.push(root)
  for (const [file, code] of Object.entries(FILES)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  const resolve = async (source, from) => ['.ts', '.tsx'].map((end) => path.resolve(path.dirname(from), source) + end).find((file) => fs.existsSync(file)) ?? null
  const project = new Project({ root, resolve })
  const badges = [...project.scan().mods.get('src/Order.tsx').elements.values()].filter((el) => el.tag === 'Badge')
  const outcomes = async (n) => (await project.findOutcomes({ id: badges[n].id, names: ['tone'] })).outcomes.tone
  const change = async (n, isIt, text) => {
    const { file, id, way, was, at } = (await outcomes(n)).find(isIt)
    return project.stage({ type: 'paint', name: 'tone', by: badges[n].id, file, ...(id && { id }), way, was, at, text })
  }
  const code = (file) => project.drafted().find((d) => d.file === file)?.code ?? FILES[file]
  return { project, outcomes, change, code }
}
const told = (all) => all.map(({ value, at }) => [value, ...at].join(' '))

test('every value that a setting may come to is found, with the case it is for', async () => {
  const { outcomes } = shop()
  assert.deepEqual(told(await outcomes(0)), ['info open', 'info busy', 'plain closed'])
  assert.deepEqual(told(await outcomes(1)), ['info open', 'info busy', 'plain closed'], 'under a name for a part of it')
  assert.deepEqual(told(await outcomes(2)), ['good paid', 'bad late', 'plain'], 'in a table of another file, and for all others')
  assert.deepEqual(told(await outcomes(3)), ['info new sent', 'good done', 'bad lost broken', 'bad', 'plain'], 'what a function gives back')
  assert.deepEqual(told(await outcomes(4)), ['good gift', 'info', 'plain'], 'a condition right there')
  assert.deepEqual(told(await outcomes(5)), ['good on', 'plain off'], 'what is made once and kept')
  assert.deepEqual(await outcomes(6), [], 'the data itself says it')
  assert.equal(await outcomes(7), undefined, 'the tag says it, and nothing is chosen')
  assert.deepEqual((await outcomes(2)).map((one) => Boolean(one.shared)), [true, true, false])
})

test('another value goes to the case that it is for, and the same one leaves nothing', async () => {
  const { project, change, code } = shop()
  await change(0, ({ at }) => at[0] === 'busy', 'plain')
  assert.match(code('src/Order.tsx'), /busy: \{ tone: "plain", label: 'Busy' \}/)
  await change(0, ({ at }) => at[0] === 'busy', 'info')
  assert.equal(project.edits.length, 0)
  await change(3, ({ at }) => at[0] === 'lost', 'plain')
  assert.match(code('src/tones.ts'), /state === 'broken'\) return 'plain'\n {2}if \(left < 3\) return 'bad'/)
  await change(4, ({ value }) => value === 'plain', 'bad')
  assert.match(code('src/Order.tsx'), /order\.kind === 'gift' \? 'good' : isMine \? 'info' : 'bad'/)
  assert.deepEqual(project.edits.map(({ at }) => at), [['lost', 'broken'], []])
})

test('a table that allows only some values allows the new one too', async () => {
  const { project, change, code } = shop()
  await change(0, ({ at }) => at[0] === 'open', 'bad')
  assert.match(code('src/Order.tsx'), /Record<Status, \{ tone: 'info' \| 'plain' \| 'bad'; label: string \}>/)
  await change(0, ({ at }) => at[0] === 'closed', 'bad')
  assert.match(code('src/Order.tsx'), /Record<Status, \{ tone: 'info' \| 'plain' \| 'bad'; label: string \}>/)
  // A name for the values belongs to others as well.
  await change(2, ({ at }) => at[0] === 'paid', 'info')
  assert.match(code('src/tones.ts'), /Record<string, Tone> = \{ paid: 'info', late: 'bad' \}/)
  await change(0, ({ at }) => at[0] === 'open', 'info')
  await change(0, ({ at }) => at[0] === 'closed', 'plain')
  assert.equal(code('src/Order.tsx'), FILES['src/Order.tsx'])
  assert.equal(project.edits.length, 1)
})
