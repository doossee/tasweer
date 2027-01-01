import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { classKey } from '../src/classes.js'
import { Project } from '../src/project.js'

async function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tsv-twins-'))
  for (const [file, code] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  const resolve = async (source, importer) => {
    const base = source.startsWith('@/') ? path.join(root, 'src', source.slice(2)) : path.resolve(path.dirname(importer), source)
    return ['', '.tsx', '.ts', '/index.ts'].map((x) => base + x).find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null
  }
  const p = new Project({ root, resolve })
  const { elements } = await p.model()
  return {
    p, root,
    idOf: (tag, file = 'src/DashboardPage.tsx', nth = 0) => Object.values(elements).filter((e) => e.tag === tag && e.file === file)[nth].id,
    now: (file) => p.live(p.scan().mods.get(file)).code.replace(/ data-tsv="[^"]*"/g, ''),
    written: (file) => p.current(file),
  }
}

const CARD = `import type { ReactNode } from "react"

const TONES = { calm: "bg-white", loud: "bg-red-500" }
const LIMIT = 3

type Props = { title: string; tone?: keyof typeof TONES; children?: ReactNode }

/** A number with its name. */
export function StatCard({ title, tone = "calm" }: Props) {
  return (
    <div className={TONES[tone]}>
      <h3 className="text-sm">{title.slice(0, LIMIT)}</h3>
    </div>
  )
}

export const Other = () => <div className={TONES.calm}>1</div>
`
const PAGE = `import { StatCard } from "./StatCard"

export function DashboardPage() {
  return (
    <main>
      <StatCard title="One" />
      <StatCard title="Two" tone="loud" />
    </main>
  )
}
`

test('одно место получает свою копию компонента вместе со своими цветами, другие места остаются при старом', async () => {
  const { p, idOf, now, written } = await project({ 'src/StatCard.tsx': CARD, 'src/DashboardPage.tsx': PAGE })
  const { alone: { key }, files } = await p.detach({ ids: [idOf('StatCard', undefined, 1)] })
  assert.equal(key, 'src/StatCard.tsx#DashboardStatCard')
  assert.deepEqual(files.sort(), ['src/DashboardPage.tsx', 'src/StatCard.tsx'])
  assert.equal(written('src/DashboardPage.tsx'), PAGE.replace('{ StatCard }', '{ DashboardStatCard, StatCard }').replace('<StatCard title="Two"', '<DashboardStatCard title="Two"'))
  assert.equal(written('src/StatCard.tsx'), CARD.replace('export const Other', `const DASHBOARD_TONES = { calm: "bg-white", loud: "bg-red-500" }

export function DashboardStatCard({ title, tone = "calm" }: Props) {
  return (
    <div className={DASHBOARD_TONES[tone]}>
      <h3 className="text-sm">{title.slice(0, LIMIT)}</h3>
    </div>
  )
}

export const Other`))
  // A change in the copy stays in it.
  const model = await p.model()
  assert.equal(model.components[key].usages.length, 1)
  const box = Object.values(model.elements).find((e) => e.owner === key && e.tag === 'div')
  await p.stage({ type: 'class', target: box.id, picked: [1], changes: { [classKey('bg-red-500')]: 'bg-blue-500' } })
  assert.match(now('src/StatCard.tsx'), /DASHBOARD_TONES = \{ calm: "bg-white", loud: "bg-blue-500" \}/)
  assert.match(now('src/StatCard.tsx'), /\nconst TONES = \{ calm: "bg-white", loud: "bg-red-500" \}/)
})

test('вид может идти из другого компонента внутри: копию получают оба, а общий остаётся как был', async () => {
  const { p, idOf, written } = await project({
    'src/ui/modal.tsx': 'export const Modal = ({ title, children }) => (\n  <div className="p-4">\n    <h2>{title}</h2>\n    {children}\n  </div>\n)\nModal.displayName = "Modal"\n',
    'src/ui/index.ts': 'export * from "./modal"\nexport { ConfirmModal } from "./confirm"\n',
    'src/ui/confirm.tsx': 'import { Modal } from "./modal"\n\nexport default function ConfirmModal({ text }) {\n  return <Modal title="Sure?">{text}</Modal>\n}\nexport { ConfirmModal }\n',
    'src/ui/ask.tsx': 'import { useState } from "react"\nimport { Modal } from "./modal"\n\nexport function Ask() {\n  const [on, setOn] = useState(true)\n  return on && <Modal title="Name" />\n}\n',
    'src/DashboardPage.tsx': 'import { ConfirmModal, Modal } from "@/ui"\nimport { Ask } from "@/ui/ask"\n\nexport const DashboardPage = () => <main><ConfirmModal text="1" /><Modal title="2" /><Ask /></main>\n',
  })
  const { alone: { key, by } } = await p.detach({ ids: [idOf('ConfirmModal')], inside: [idOf('Modal', 'src/ui/confirm.tsx')] })
  assert.deepEqual([key, by], ['src/ui/modal.tsx#DashboardModal', undefined])
  assert.match(written('src/DashboardPage.tsx'), /^import \{ Modal \} from "@\/ui"\n[\s\S]*\nimport \{ DashboardConfirmModal \} from "@\/ui\/confirm"\n[\s\S]*<main><DashboardConfirmModal text="1" \/><Modal title="2" \/>/)
  assert.equal(written('src/ui/confirm.tsx'), `import { DashboardModal, Modal } from "./modal"

export default function ConfirmModal({ text }) {
  return <Modal title="Sure?">{text}</Modal>
}

export function DashboardConfirmModal({ text }) {
  return <DashboardModal title="Sure?">{text}</DashboardModal>
}
export { ConfirmModal }
`)
  assert.match(written('src/ui/modal.tsx'), /\nModal\.displayName = "Modal"\n\nexport const DashboardModal = \(\{ title, children \}\) => \([\s\S]*\nDashboardModal\.displayName = "DashboardModal"\n$/)
  // One that remembers something stays a single one, and its window is another one wherever it stands.
  const { alone: asked } = await p.detach({ ids: [idOf('Ask')], inside: [idOf('Modal', 'src/ui/ask.tsx')] })
  assert.deepEqual([asked.key, asked.by], ['src/ui/modal.tsx#AskModal', 'src/ui/ask.tsx#Ask'])
  assert.match(written('src/ui/ask.tsx'), /return on && <AskModal title="Name" \/>/)
})

const MODAL = `import { Dialog } from "some-library"

export type ModalProps = {
  title: string;
  /** What stands below it. */
  children: React.ReactNode;
};

export function Modal({ title, children }: ModalProps) {
  return (
    <Dialog
      title={title}
      footer={null}
    >
      {children}
    </Dialog>
  );
}
`
test('что рисует библиотека, в одном месте узнают по классу: он доходит от места до окна, а компонент остаётся один', async () => {
  const CONFIRM = 'import { useState } from "react"\nimport { Modal } from "./modal"\n\ntype Props = { text: string; onClose(): void }\n\nexport function ConfirmModal({ text, onClose }: Props) {\n  const [busy, setBusy] = useState(false)\n  return <Modal title="Sure?">{text}</Modal>\n}\n'
  const PAGE = 'import { ConfirmModal } from "./ui/confirm"\nimport { Modal } from "./ui/modal"\n\nexport const DashboardPage = () => <main><ConfirmModal text="1" onClose={close} /><Modal title="2">3</Modal></main>\n'
  const { p, idOf, written } = await project({ 'src/ui/modal.tsx': MODAL, 'src/ui/confirm.tsx': CONFIRM, 'src/DashboardPage.tsx': PAGE })
  const place = { ids: [idOf('ConfirmModal')], inside: [idOf('Modal', 'src/ui/confirm.tsx')] }
  const { alone, files } = await p.detach(place)
  assert.deepEqual([alone.key, alone.mark, files.sort()], ['src/ui/modal.tsx#Modal', 'dashboard-confirm-modal', ['src/DashboardPage.tsx', 'src/ui/confirm.tsx', 'src/ui/modal.tsx']])
  assert.equal(written('src/DashboardPage.tsx'), PAGE.replace('<ConfirmModal ', '<ConfirmModal className="dashboard-confirm-modal" '))
  assert.equal(written('src/ui/confirm.tsx'), CONFIRM.replace('onClose(): void }', 'onClose(): void; className?: string }').replace('{ text, onClose }', '{ text, onClose, className }').replace('<Modal ', '<Modal className={className} '))
  assert.equal(written('src/ui/modal.tsx'), MODAL.replace('ReactNode;\n', 'ReactNode;\n  className?: string;\n').replace('{ title, children }', '{ title, children, className }').replace('<Dialog\n', '<Dialog\n      className={className}\n'))
  // Asked once more it is the same class, and there is nothing to write.
  assert.deepEqual([(await p.detach(place)).alone.mark, p.edits.length], ['dashboard-confirm-modal', 3])
  // Another window of the page has a class of its own, and the component takes one already.
  assert.deepEqual([(await p.detach({ ids: [idOf('Modal')] })).alone.mark, p.edits.length], ['dashboard-modal', 5])
  // Taken back, the first one leaves the other whole, and its rules go with it.
  p.edits.push({ uid: 'r', type: 'rule', file: 'src/app.css', selector: '.dashboard-confirm-modal .title', made: true, changes: {} }, { uid: 's', type: 'rule', file: 'src/app.css', selector: '.dashboard-modal .title', made: true, changes: {} })
  p.unstage(p.edits.find(({ name }) => name === 'dashboard-confirm-modal').uid)
  assert.deepEqual(p.edits.map(({ type, name, selector }) => `${type} ${name ?? selector}`).sort(), ['lend Modal', 'rule .dashboard-modal .title', 'wear dashboard-modal'])
  p.edits = p.edits.filter(({ type }) => type !== 'rule')
  assert.equal(written('src/DashboardPage.tsx'), PAGE.replace('<Modal ', '<Modal className="dashboard-modal" '))
  assert.match(written('src/ui/modal.tsx'), /className=\{className\}/)
})

test('блок библиотеки, который сам стоит на странице, получает свой класс, а часть чужого компонента нет', async () => {
  const PAGE = 'import { Form } from "some-library"\nimport { Card } from "./Card"\n\nexport const DashboardPage = () => <main><Form.Item label="1" /><Form.Item label="2" /><Card.Head /></main>\n'
  const { p, idOf, written } = await project({ 'src/Card.tsx': 'export const Card = () => <p>1</p>\nCard.Head = () => <b>2</b>\n', 'src/DashboardPage.tsx': PAGE })
  const { alone } = await p.detach({ ids: [idOf('Form.Item', undefined, 1)] })
  assert.deepEqual(alone, { key: null, mark: 'dashboard-form-item' })
  assert.equal(written('src/DashboardPage.tsx'), PAGE.replace('<Form.Item label="2"', '<Form.Item className="dashboard-form-item" label="2"'))
  await assert.rejects(p.detach({ ids: [idOf('Card.Head')] }), /Отдельного вида для этого места в коде не задать/)
})

test('о месте со своим видом говорит его класс, как только для него есть правило, а из двух классов тот, что стоит реже', async () => {
  const PAGE = 'import { Form } from "some-library"\nimport { Modal } from "./ui/modal"\n\nexport const DashboardPage = () => <main><Modal title="1">1</Modal><Modal title="2">2</Modal><Form.Item label="3" /><Modal className="wide" title="4">4</Modal></main>\n'
  const { p, root, idOf } = await project({ 'src/ui/modal.tsx': MODAL, 'src/DashboardPage.tsx': PAGE, 'src/app.css': '.wide { width: 90% }\n' })
  const marks = async () => Object.values((await p.model()).elements).filter(({ file }) => file.endsWith('Page.tsx')).slice(1).map(({ mark }) => mark ?? null)
  const rule = (name) => fs.appendFileSync(path.join(root, 'src/app.css'), `.${name} .title { color: red }\n`)
  await p.detach({ ids: [idOf('Modal')] })
  await p.detach({ ids: [idOf('Form.Item')] })
  assert.deepEqual(await marks(), [null, null, null, null], 'nothing is different yet about them, and the class of the last one is none of ours')
  rule('dashboard-form-item')
  rule('dashboard-modal')
  assert.deepEqual(await marks(), ['dashboard-modal', null, 'dashboard-form-item', null])
  // A copy of it has the same class, until that gets one more.
  await p.stage({ type: 'duplicate', id: idOf('Modal') })
  assert.deepEqual(await marks(), ['dashboard-modal', 'dashboard-modal', null, 'dashboard-form-item', null])
  const copy = Object.values((await p.model()).elements).filter(({ mark }) => mark === 'dashboard-modal')[1].id
  assert.equal((await p.detach({ ids: [copy] })).alone.mark, 'dashboard-modal-2')
  rule('dashboard-modal-2')
  assert.deepEqual(await marks(), ['dashboard-modal', 'dashboard-modal-2', null, 'dashboard-form-item', null])
})

test('класс получает то, что видно на странице, а не обёртка, у которой нет своего блока', async () => {
  const files = {
    'src/ui.tsx': 'import { Popover as Primitive } from "some-library"\n\nexport const Popover = Primitive.Root\nexport const PopoverTrigger = Primitive.Trigger\nexport const PopoverContent = ({ className, ...props }: { className?: string }) => <Primitive.Portal><Primitive.Content className={className} {...props} /></Primitive.Portal>\n',
    'src/Tip.tsx': 'import { Popover, PopoverContent, PopoverTrigger } from "./ui"\nimport { Calendar } from "some-library"\n\nexport const Tip = ({ label }: { label: string }) => (\n  <Popover>\n    <PopoverTrigger asChild>\n      <Calendar label={label} />\n    </PopoverTrigger>\n    <PopoverContent />\n  </Popover>\n)\n',
    'src/Patch.tsx': 'import { Calendar } from "some-library"\n\nexport const Patch = ({ file, ...made }: { file: string; patch: string }) => <section>{file}<Calendar label={made.patch} /></section>\n',
    'src/Side.tsx': 'import { Calendar } from "some-library"\n\nconst Rows = ({ rows }: { rows: string[] }) => <Calendar rows={rows} />\nexport const Side = ({ name, ...rest }: { name: string; rows: string[] }) => <aside><Calendar label={name} /><Rows {...rest} /></aside>\n',
    'src/DashboardPage.tsx': 'import { Patch } from "./Patch"\nimport { Side } from "./Side"\nimport { Tip } from "./Tip"\n\nexport const DashboardPage = () => <main><Tip label="1" /><Patch file="a" patch="+1" /><Side name="b" rows={[]} /></main>\n',
  }
  const { p, idOf, written } = await project(files)
  for (const tag of ['Tip', 'Patch', 'Side']) assert.deepEqual((await p.detach({ ids: [idOf(tag)] })).alone.mark, `dashboard-${tag.toLowerCase()}`)
  assert.equal(written('src/ui.tsx'), files['src/ui.tsx'])
  // The button that opens it, and what it opens.
  assert.match(written('src/Tip.tsx'), /\(\{ label, className \}: \{ label: string; className\?: string \}\) => \(\n  <Popover>\n    <PopoverTrigger asChild>\n      <Calendar className=\{className\} label=\{label\} \/>/)
  assert.match(written('src/Tip.tsx'), /<PopoverContent className=\{className\} \/>/)
  assert.match(written('src/Patch.tsx'), /\(\{ file, className, \.\.\.made \}: \{ file: string; patch: string; className\?: string \}\) => <section className=\{className\}>/)
  assert.match(written('src/Side.tsx'), /\(\{ name, className, \.\.\.rest \}: \{ name: string; rows: string\[\]; className\?: string \}\) => <aside className=\{className\}><Calendar label=\{name\} \/><Rows \{\.\.\.rest\} \/>/)
})

test('класс места не уходит в общий набор свойств, который стоит и у других блоков', async () => {
  const at = (join) => `import { Select } from "some-library"\n${join ? 'import { cn } from "./cn"\n' : ''}\nexport const DashboardPage = ({ className }) => {\n  const common = { className, size: 2 }\n  return <main><Select {...common} label="1" /><Select\n    {...common}\n    label="2"\n  /></main>\n}\n`
  for (const [join, text] of [[false, '`dashboard-select ${common.className ?? ""}`'], [true, 'cn("dashboard-select", common.className)']]) {
    for (const [nth, was, now] of [[0, '{...common} label="1"', `{...common} className={${text}} label="1"`], [1, '{...common}\n', `{...common}\n    className={${text}}\n`]]) {
      const { p, idOf, written } = await project({ 'src/cn.ts': 'export const cn = (...all: string[]) => all.join(" ")\n', 'src/DashboardPage.tsx': at(join) })
      await p.detach({ ids: [idOf('Select', undefined, nth)] })
      assert.equal(written('src/DashboardPage.tsx'), at(join).replace(was, now))
    }
  }
})

test('компонент берёт класс от места, как бы он ни был записан', async () => {
  const LIB = 'import { Box } from "some-library"\n'
  const files = {
    Plain: ['export function Plain() {\n  return <Box />\n}', 'export function Plain({ className }: { className?: string }) {\n  return <Box className={className} />\n}'],
    Props: ['export const Props = (props: BoxProps) => <Box className="p-4" size={props.size} />', 'export const Props = (props: BoxProps & { className?: string }) => <Box className={`p-4 ${props.className ?? ""}`} size={props.size} />'],
    Either: ['export function Either({ a }: { a: 1 } | { a: 2 }) {\n  return <Box className={`p-${a}`} />\n}', 'export function Either({ a, className = "" }: ({ a: 1 } | { a: 2 }) & { className?: string }) {\n  return <Box className={`p-${a} ${className}`} />\n}'],
    Typed: ['interface TypedProps {\n  a: number\n  b?: string // two\n}\nexport const Typed: React.FC<TypedProps> = ({\n  a,\n  b = "1",\n}) => <Box className={LOOK[a]} title={b} />', 'interface TypedProps {\n  a: number\n  b?: string // two\n  className?: string\n}\nexport const Typed: React.FC<TypedProps> = ({\n  a,\n  b = "1",\n  className = "",\n}) => <Box className={[LOOK[a], className].filter(Boolean).join(" ")} title={b} />'],
    Named: ['import { cn } from "./cn"\nexport function Named({ a }: { a: string, b: string }) {\n  const className = cn("p-4", a)\n  return a ? <Box className={className} /> : <Box className={cn("p-4", a)} />\n}', 'import { cn } from "./cn"\nexport function Named({ a, className: givenClass }: { a: string, b: string, className?: string }) {\n  const className = cn("p-4", a)\n  return a ? <Box className={cn(className, givenClass)} /> : <Box className={cn("p-4", a, givenClass)} />\n}'],
  }
  files.Lost = ['export function Lost({ a, ...rest }: { a: string }) {\n  return <Box {...rest} className="w-full" title={a} />\n}', 'export function Lost({ a, className = "", ...rest }: { a: string; className?: string }) {\n  return <Box {...rest} className={`w-full ${className}`} title={a} />\n}']
  files.Guard = ['export const Guard = ({ ok, children }) => (ok ? <Box>{children}</Box> : <Navigate to="/" />)', 'export const Guard = ({ ok, children, className }) => (ok ? <Box className={className}>{children}</Box> : <Navigate to="/" />)']
  files.Listed = ['const ICON = { size: 1, className: "h-4" } as const\nexport const Listed = () => <Box {...ICON} />', 'const ICON = { size: 1, className: "h-4" } as const\nexport const Listed = ({ className = "" }: { className?: string }) => <Box {...ICON} className={`${ICON.className} ${className}`} />']
  const names = Object.keys(files)
  const { p, idOf, written } = await project({
    ...Object.fromEntries(names.map((name) => [`src/${name}.tsx`, `${LIB}${files[name][0]}\n`])),
    'src/DashboardPage.tsx': `${names.map((name) => `import { ${name} } from "./${name}"`).join('\n')}\nexport const DashboardPage = () => <main>${names.map((name) => `<${name} />`).join('')}</main>\n`,
  })
  for (const name of names) {
    await p.detach({ ids: [idOf(name)] })
    assert.equal(written(`src/${name}.tsx`), `${LIB}${files[name][1]}\n`)
  }
})

test('копия отменяется целиком, вторая копия получает другое имя, а собранный из частей компонент остаётся одним', async () => {
  const { p, idOf, written } = await project({
    'src/StatCard.tsx': CARD,
    'src/Gate.tsx': 'import { connect } from "redux"\n\nfunction Gate({ on }) {\n  return <p>{on}</p>\n}\nexport default connect(all)(Gate)\n',
    'src/Memo.tsx': 'import { memo } from "react"\n\nexport const Row = memo(function Row({ deep }) {\n  return <p>{deep && <Row />}</p>\n})\n',
    'src/DashboardPage.tsx': PAGE.replace('import', 'import Gate from "./Gate"\nimport { Row } from "./Memo"\nimport').replace('<main>', '<main>\n      <Gate />\n      <Row />'),
  })
  await p.track(() => p.detach({ ids: [idOf('StatCard')] }).then(({ files }) => files))
  const second = await p.detach({ ids: [idOf('StatCard', undefined, 1)] })
  assert.equal(second.alone.key, 'src/StatCard.tsx#DashboardStatCard2')
  await p.detach({ ids: [idOf('Row')] })
  assert.match(written('src/Memo.tsx'), /export const DashboardRow = memo\(function DashboardRow\(\{ deep \}\) \{\n  return <p>\{deep && <DashboardRow \/>\}<\/p>\n\}\)\n$/)
  await assert.rejects(p.detach({ ids: [idOf('Gate')] }), /Gate собирается в коде из частей/)
  await assert.rejects(p.detach({ ids: [idOf('main')] }), /Отдельного вида для этого места в коде не задать/)
  // Without the copy its place shows what it showed before.
  p.unstage(p.edits.find((e) => e.as === 'DashboardStatCard2').uid)
  assert.deepEqual(p.edits.map((e) => e.as ?? e.component).sort(), ['DashboardRow', 'DashboardRow', 'DashboardStatCard', 'DashboardStatCard'])
  assert.doesNotMatch(written('src/StatCard.tsx') + written('src/DashboardPage.tsx'), /DashboardStatCard2/)
})

test('вид одного места остаётся, когда файлы меняют мимо Tasweer', async () => {
  const PAGE = 'import { StatCard } from "./StatCard"\nimport { Modal } from "./modal"\n\nexport function DashboardPage() {\n  return (\n    <main>\n      <StatCard title="One" />\n      <StatCard title="Two" />\n      <Modal title="3">3</Modal>\n      <Modal title="4">4</Modal>\n    </main>\n  )\n}\n'
  const files = { 'src/StatCard.tsx': CARD, 'src/modal.tsx': MODAL, 'src/DashboardPage.tsx': PAGE }
  const { p, root, idOf, written } = await project(files)
  await p.detach({ ids: [idOf('StatCard', undefined, 1)] })
  for (const nth of [0, 1]) await p.detach({ ids: [idOf('Modal', undefined, nth)] })
  const was = Object.fromEntries(Object.keys(files).map((file) => [file, written(file)]))
  // In another set of edits the same window has been told apart before, and that is in the code now.
  fs.writeFileSync(path.join(root, 'src/modal.tsx'), was['src/modal.tsx'])
  assert.deepEqual((await p.model()).edits.filter((e) => e.stale), [])
  assert.deepEqual(Object.keys(files).map(written), Object.values(was))
  const more = { 'src/StatCard.tsx': ['const LIMIT = 3\n', '/** So many letters. */\nconst LIMIT = 4\nconst MORE = 1\n'], 'src/modal.tsx': ['import { Dialog }', '// A window.\nimport { Dialog }'], 'src/DashboardPage.tsx': ['    <main>\n', '    <main>\n      <h1>Today</h1>\n'] }
  for (const [file, [from, to]] of Object.entries(more)) fs.writeFileSync(path.join(root, file), files[file].replace(from, () => to))
  const { edits } = await p.model()
  assert.deepEqual(edits.filter((e) => e.stale || e.conflict).map(({ type, name }) => `${type} ${name}`), [])
  for (const [file, [from, to]] of Object.entries(more)) assert.equal(written(file), was[file].replace(from, () => to))
  // Each of the two windows can still be taken back by itself.
  const [first, second] = p.edits.filter(({ type }) => type === 'wear')
  p.unstage(first.uid)
  await p.model()
  assert.match(written('src/modal.tsx'), /className=\{className\}/)
  p.unstage(second.uid)
  await p.model()
  assert.equal(written('src/modal.tsx'), files['src/modal.tsx'].replace(...more['src/modal.tsx']))
})
