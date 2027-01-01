// Варианты компонента, которые обходятся без cva: их вид стоит в таблице кода, а строку в ней выбирает свойство.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import * as compiler from 'svelte/compiler'
import { detect } from '../src/config.js'
import { parseModule } from '../src/parse.js'
import { Project } from '../src/project.js'
import { apply, classesOf } from '../src/render.js'
import { readWith } from '../src/sveltefile.js'
import { template } from '../src/templates.js'

readWith(compiler)

const looksIn = (file, code) => [...parseModule(file, code).components.values()][0].looks
/** The looks as a person sees them: what is shared, and the words of each variant. */
const told = (looks) => looks && [looks.base?.classes ?? null, Object.fromEntries(Object.entries(looks.groups).map(([name, values]) => [name, Object.fromEntries(Object.entries(values).map(([value, slot]) => [value, slot && slot.classes]))])), looks.defaults, looks.required]
const TONES = "const TONES = { ok: 'text-ok', bad: 'text-bad' }"
const BOTH = { ok: 'text-ok', bad: 'text-bad' }

const TAG = `type Tone = 'ok' | 'bad' | 'off'
const TONES: Record<Tone, string> = { ok: 'text-ok bg-soft', bad: 'text-bad', off: '' }
const SIZES = { sm: 'h-8', md: 'h-9' } as const

export function Tag({ tone = 'ok', size, isOn, children }: { tone?: Tone; size: keyof typeof SIZES; isOn?: boolean; children: React.ReactNode }) {
  return <b className={cn('rounded px-2', TONES[tone], SIZES[size], isOn && 'ring')}>{children}</b>
}
`

test('вид каждого варианта берётся из таблицы, а общее стоит рядом с ней', () => {
  const looks = looksIn('src/Tag.tsx', TAG)
  assert.deepEqual(told(looks), ['rounded px-2', { tone: { ok: 'text-ok bg-soft', bad: 'text-bad', off: '' }, size: { sm: 'h-8', md: 'h-9' } }, { tone: 'ok', size: 'sm' }, ['size']])
  assert.equal(looks.typed, true, 'добавить вариант в таблицу отсюда нельзя')
})

test('правка варианта попадает в его строку таблицы, а общая правка к общим классам', () => {
  const mod = parseModule('src/Tag.tsx', TAG)
  const change = (at, changes) => apply(mod, { type: 'class', target: `src/Tag.tsx#Tag/${at}`, changes })
  assert.match(change('tone/ok', { '/color': 'text-main' }), /ok: 'text-main bg-soft', bad: 'text-bad'/)
  assert.match(change('tone/off', { '/bg': 'bg-card' }), /off: 'bg-card' \}/)
  assert.match(change('size/md', { '/h': 'h-10' }), /\{ sm: 'h-8', md: 'h-10' \} as const/)
  assert.match(change('base', { '/radius': 'rounded-full' }), /cn\('rounded-full px-2', TONES\[tone\]/)
  assert.equal(classesOf(mod, { target: 'src/Tag.tsx#Tag/tone/ok' }), 'text-ok bg-soft')
  assert.throws(() => change('tone/none', { '/bg': 'bg-card' }), /Вариант не найден/)
})

test('без типов варианты известны из самой таблицы', () => {
  const code = (props, look) => `${TONES}\nconst COLS = { 1: 'cols-1', 2: 'cols-2' }\nexport function Tag(${props}) {\n  return <div className="p-4"><b className={${look}} /></div>\n}\n`
  assert.deepEqual(told(looksIn('src/Tag.jsx', code("{ tone: look = 'bad' }", '`rounded ${TONES[look]}`'))), ['rounded', { tone: BOTH }, { tone: 'bad' }, []], 'свойство известно и под другим именем')
  assert.deepEqual(told(looksIn('src/Tag.jsx', code('props', 'TONES[props.tone]'))), [null, { tone: BOTH }, { tone: 'ok' }, ['tone']])
  const columns = looksIn('src/Tag.jsx', code('{ columns = 2 }', '`grid ${COLS[columns] ?? COLS[1]}`'))
  assert.deepEqual([told(columns), columns.numbers], [['grid', { columns: { 1: 'cols-1', 2: 'cols-2' } }, { columns: '2' }, []], ['columns']])
  assert.equal(looksIn('src/Tag.jsx', code('{ list }', 'list.map((tone) => TONES[tone]).join(" ")')), null, 'строку выбирает не свойство')
})

test('таблица известна и там, где вид собирают заранее', () => {
  const inReact = (line) => told(looksIn('src/Tag.jsx', `${TONES}\nexport function Tag({ tone }) {\n  const look = ${line}\n  return <b className={look} />\n}\n`))
  for (const line of ["cn('rounded', TONES[tone])", "useMemo(() => cn('rounded', TONES[tone]), [tone])", "'rounded ' + TONES[tone]"]) assert.deepEqual(inReact(line)?.slice(0, 2), ['rounded', { tone: BOTH }], line)
  const vue = `<script setup lang="ts">\n${TONES}\nconst props = withDefaults(defineProps<{ tone?: keyof typeof TONES }>(), { tone: 'bad' })\nconst look = computed(() => TONES[props.tone])\n</script>\n\n<template><b class="rounded" :class="look"><slot /></b></template>\n`
  assert.deepEqual(told(looksIn('src/Tag.vue', vue)), ['rounded', { tone: BOTH }, { tone: 'bad' }, []])
  for (const line of ['$derived(TONES[tone])', '$derived.by(() => TONES[tone])']) {
    const svelte = `<script lang="ts">\n  ${TONES}\n  let { tone = 'ok' }: { tone?: 'ok' | 'bad' } = $props()\n  let look = ${line}\n</script>\n\n<b class="rounded {look}"></b>\n`
    assert.deepEqual(told(looksIn('src/Tag.svelte', svelte)), ['rounded', { tone: BOTH }, { tone: 'ok' }, []], line)
  }
  const astro = `---\ntype Props = { tone?: 'ok' | 'bad' }\n${TONES}\nconst { tone = 'ok' } = Astro.props\n---\n\n<b class:list={['rounded', TONES[tone]]}><slot /></b>\n`
  assert.deepEqual(told(looksIn('src/Tag.astro', astro)), ['rounded', { tone: BOTH }, { tone: 'ok' }, []])
})

test('вариант, без которого компонента не бывает, получает и новый экземпляр', () => {
  const made = (code) => template('Tag', parseModule('src/Tag.tsx', code))?.code ?? null
  assert.equal(made(TAG), '<Tag size="sm">Текст</Tag>')
  assert.equal(made(`${TONES}\nexport const Tag = ({ tone, children }: { tone: string }) => <b className={TONES[tone]}>{children}</b>\n`), '<Tag tone="ok">Текст</Tag>')
  assert.equal(made("const COLS = { 1: 'cols-1', 2: 'cols-2' }\nexport const Tag = ({ columns, children }: { columns: number }) => <b className={COLS[columns]}>{children}</b>\n"), null, 'число словом не напишешь')
})

test('общий вид можно менять и тогда, когда различия вариантов заданы кодом', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-tables-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const write = (file, code) => (fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }), fs.writeFileSync(path.join(root, file), code))
  write('package.json', '{}')
  write('src/Tag.tsx', TAG)
  write('src/Note.tsx', "export const Note = ({ tone }: { tone: 'ok' | 'bad' }) => <p className={cn('p-4', tone === 'ok' ? 'text-ok' : 'text-bad')} />\n")
  write('src/App.tsx', "import { Note } from './Note'\nimport { Tag } from './Tag'\n\nexport const App = () => <main><Tag size=\"md\">Тест</Tag><Note tone=\"ok\" /></main>\n")
  const p = new Project({ root, resolve: async (source, importer) => (source.startsWith('.') ? `${path.resolve(path.dirname(importer), source)}.tsx` : null), options: detect(root) })
  const { components } = await p.model()
  assert.deepEqual(components['src/Note.tsx#Note'].cva, { id: 'src/Note.tsx#Note', typed: true, base: { target: 'src/Note.tsx#Note/base', classes: 'p-4' }, groups: { tone: { ok: null, bad: null } }, defaults: { tone: 'ok' }, required: ['tone'] })
  assert.deepEqual(components['src/Tag.tsx#Tag'].cva.groups.size.md, { target: 'src/Tag.tsx#Tag/size/md', classes: 'h-9' })
  assert.deepEqual([components['src/Tag.tsx#Tag'].slot, components['src/App.tsx#App'].cva, components['src/App.tsx#App'].slot], [null, null, null])
  await p.track(() => p.stage({ type: 'class', target: 'src/Tag.tsx#Tag/size/md', changes: { '/h': 'h-10' } }))
  await p.track(() => p.stage({ type: 'class', target: 'src/Tag.tsx#Tag/size/md', changes: { '/px': 'px-3' } }))
  assert.match((await p.output())[0].after, /md: 'h-10 px-3' \}/)
  assert.ok(p.draftClasses().includes('px-3'), 'новый класс нужен странице')
})
