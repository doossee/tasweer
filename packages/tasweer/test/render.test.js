import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { createTwoFilesPatch } from 'diff'
import { changeClasses, classKey, isToken, knowSteps, layoutClasses, splitClass, strongly } from '../src/classes.js'
import { parseModule } from '../src/parse.js'
import { git } from '../src/git.js'
import { fold, output, play, preview } from '../src/draft.js'
import { Project } from '../src/project.js'
import { rebase } from '../src/rebase.js'
import { apply, EditError } from '../src/render.js'
import { detect } from '../src/config.js'
import { bornId } from '../src/ids.js'
import { addImports } from '../src/imports.js'
import { slug } from '../src/slug.js'
import { readWith } from '../src/sveltefile.js'
import { readWith as readAngularWith } from '../src/angularfile.js'
import { template } from '../src/templates.js'
import * as angularCompiler from '@angular/compiler'
import MagicString from 'magic-string'
import * as svelte from 'svelte/compiler'

readWith(svelte)

const PAGE = `import { Link } from "react-router"

import { Badge } from "@/components/ui/badge"

export function Page() {
  return (
    <main>
      <h1 className="text-4xl md:text-6xl">Hello</h1>
      <p>
        One
        two
      </p>
      <Badge variant="secondary">New</Badge>
      <div>
        <button type="button" className="mt-2 rounded bg-blue-600 px-4">Go</button>
        <Link to="/x" className="rounded px-4">Open</Link>
        {list.map((x) => <i key={x}>{x}</i>)}
      </div>
    </main>
  )
}
`
const BUTTON = `const buttonVariants = cva(
  "inline-flex rounded-md font-medium",
  {
    variants: {
      variant: {
        default: "bg-primary hover:bg-primary/90",
        ghost: "hover:bg-accent",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 rounded-md px-3",
        pill: "h-8 rounded-full px-3",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)
export function Button({ className, variant, size, ...props }) {
  return <button className={cn(buttonVariants({ variant, size, className }))} {...props} />
}
`
const page = parseModule('Page.tsx', PAGE)
const button = parseModule('button.tsx', BUTTON)
const el = (tag) => [...page.elements.values()].find((e) => e.tag === tag)
let uid = 0
const draft = (mod, edits) => edits.reduce((d, e) => play(d, { uid: `u${++uid}`, ...e }), fold(mod, []).draft)
const render = (mod, edits) => ({ code: output(mod, draft(mod, edits)) })
const run = (...edits) => render(page, edits).code
const swap = (id, extra) => ({ type: 'replace', id, component: 'Button', importPath: '@/components/ui/button', props: { variant: 'outline' }, ...extra })

test('no edits leave the source untouched', () => assert.equal(run(), PAGE))

test('text keeps indentation and escapes JSX', () => {
  assert.match(run({ type: 'text', id: el('p').id, index: 0, value: 'Three' }), /<p>\n {8}Three\n {6}<\/p>/)
  assert.match(run({ type: 'text', id: el('h1').id, index: 0, value: 'a < b' }), /\{"a < b"\}/)
  const sum = parseModule('a.tsx', 'export const A = () => <p>Total:&nbsp;<b>1</b>&#160; kg\n</p>')
  const { id } = sum.elements.values().next().value
  assert.match(render(sum, [{ type: 'text', id, index: 0, value: 'Sum:' }, { type: 'text', id, index: 2, value: 'g' }]).code, /<p>Sum:&nbsp;<b>1<\/b>&#160; g\n<\/p>/)
})

test('props are changed, added and removed', () => {
  const id = el('Badge').id
  assert.match(run({ type: 'prop', id, name: 'variant', value: 'outline' }), /<Badge variant="outline">/)
  assert.match(run({ type: 'prop', id, name: 'variant', value: null }), /<Badge>New/)
  assert.match(run({ type: 'prop', id, name: 'size', value: 'sm' }), /<Badge size="sm" variant="secondary">/)
})

const move = (tag, place) => ({ type: 'move', id: el(tag).id, place })
const inOrder = (code, seq) => {
  const places = seq.map((x) => code.indexOf(x))
  assert.ok(places.every((p) => p > 0), code)
  assert.deepEqual(places, [...places].sort((a, b) => a - b), code)
  parseModule('x.tsx', code)
}

test('blocks change places and carry their edits', () => {
  const code = run(
    move('div', { before: el('h1').id }),
    move('button', { after: el('Link').id }),
    { type: 'text', id: el('h1').id, index: 0, value: 'Hi' },
    { type: 'text', id: el('button').id, index: 0, value: 'Run' }
  )
  inOrder(code, ['<div>', '<Link', 'Run</button>', 'list.map', '</div>', 'Hi</h1>', '<p>', '<Badge'])
})

test('a block moves into another container and takes its indentation', () => {
  assert.match(run(move('p', { into: el('div').id })), /\{x\}<\/i>\)\}\n {8}<p>\n {10}One\n {10}two\n {8}<\/p>\n {6}<\/div>/)
  assert.match(run(move('Badge', { into: el('div').id, first: true })), /<div>\n {8}<Badge variant="secondary">New<\/Badge>\n {8}<button/)
  assert.equal(run(move('button', { after: el('div').id }), move('button', { before: el('Link').id })), PAGE)
})

test('moves that would break the code are refused', () => {
  assert.throws(() => run(move('div', { into: el('button').id })), EditError)
  assert.throws(() => run(move('i', { before: el('h1').id })), EditError)
  const local = parseModule('t.tsx', 'const A = ({ a }) => <p><b>{a}</b></p>\nconst B = () => <i><u>1</u></i>\n')
  const [, b, i, u] = [...local.elements.keys()]
  assert.throws(() => render(local, [{ type: 'move', id: b, place: { into: i } }]), /данные, которых здесь нет/)
  assert.match(render(local, [{ type: 'move', id: u, place: { after: b } }]).code, /\{a\}<\/b><u>1<\/u><\/p>/)
  assert.throws(() => run({ type: 'remove', id: el('main').id }), EditError)
})

test('blocks without gaps can move too', () => {
  const tight = parseModule('t.tsx', 'const A = () => <p><b>1</b><i>2</i><u>3</u></p>')
  const [, b, , u] = [...tight.elements.keys()]
  assert.match(render(tight, [{ type: 'move', id: u, place: { before: b } }]).code, /<p><u>3<\/u><b>1<\/b><i>2<\/i><\/p>/)
})

test('a removed block takes its comment and the imports only it needed', () => {
  const mod = parseModule('t.tsx', `import { A, B } from "./x"
import C from "./c"

const P = () => (
  <main>
    {/* Hero */}
    <A />

    {/* Rest */}
    <B />

    <C />
  </main>
)
`)
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  assert.equal(render(mod, [{ type: 'remove', id: id('A') }, { type: 'remove', id: id('C') }]).code, `import { B } from "./x"

const P = () => (
  <main>
    {/* Rest */}
    <B />
  </main>
)
`)
  assert.match(render(mod, [{ type: 'move', id: id('C'), place: { before: id('A') } }]).code, /<main>\n {4}<C \/>\n\n {4}\{\/\* Hero \*\/\}\n {4}<A \/>\n\n {4}\{\/\* Rest/)
})

test('copies and new blocks can be edited like the rest', () => {
  const copy = { type: 'duplicate', id: el('h1').id, uid: 'c' }
  const code = run(copy, { type: 'text', id: 'Page.tsx:+c:0', index: 0, value: 'Again' })
  assert.match(code, /<h1 className="text-4xl md:text-6xl">Hello<\/h1>\n {6}<h1 className="text-4xl md:text-6xl">Again<\/h1>/)
  const card = { type: 'insert', uid: 'n', place: { after: el('p').id }, code: '<Card>\n  <CardTitle>T</CardTitle>\n</Card>', needs: ['Card', 'CardTitle'].map((component) => ({ component, importPath: '@/components/ui/card' })) }
  const next = run(card, { type: 'text', id: 'Page.tsx:+n:1', index: 0, value: 'Title' })
  assert.match(next, /badge"\nimport \{ Card, CardTitle \} from "@\/components\/ui\/card"\n/)
  assert.match(next, /<\/p>\n {6}<Card>\n {8}<CardTitle>Title<\/CardTitle>\n {6}<\/Card>\n {6}<Badge/)
})

test('a new block has its levels as deep as those of the file', () => {
  const at = (margin, code, more = {}) => {
    const mod = parseModule('t.tsx', `const A = () => (\n${margin}<main>\n${margin}${margin}<h1>Hi</h1>\n${margin}</main>\n)\n`)
    const goal = [...mod.elements.values()].find((e) => e.tag === 'h1').id
    return render(mod, [{ type: 'insert', place: { after: goal }, code, needs: [], ...more }]).code.split('<h1>Hi</h1>\n')[1].split(`\n${margin}</main>`)[0]
  }
  const row = '<ul>\n  <li>\n    <b>a</b>\n  </li>\n</ul>'
  assert.equal(at('\t', row), '\t\t<ul>\n\t\t\t<li>\n\t\t\t\t<b>a</b>\n\t\t\t</li>\n\t\t</ul>')
  assert.equal(at('    ', '<p>\n  a\n</p>'), '        <p>\n            a\n        </p>')
  assert.equal(at('  ', '<p>\n\ta\n</p>'), '    <p>\n      a\n    </p>', 'one that was copied from a file with others')
  assert.equal(at('\t', '<p title={`a\n  b`}>\n  {`c\n    d`}\n</p>'), '\t\t<p title={`a\n  b`}>\n\t\t\t{`c\n    d`}\n\t\t</p>', 'what is text stays as it is')
})

test('empty and self-closing containers open up', () => {
  const mod = parseModule('t.tsx', 'const A = () => (\n  <main>\n    <div className="a" />\n    <div></div>\n    <p>x</p>\n  </main>\n)\n')
  const [, a, b, p] = [...mod.elements.keys()]
  assert.match(render(mod, [{ type: 'move', id: p, place: { into: a } }]).code, /<div className="a">\n {6}<p>x<\/p>\n {4}<\/div>/)
  assert.match(render(mod, [{ type: 'move', id: p, place: { into: b } }]).code, /<div>\n {6}<p>x<\/p>\n {4}<\/div>/)
})

test('a block is wrapped in a row', () =>
  assert.match(run({ type: 'wrap', id: el('p').id, classes: 'flex gap-4' }), /<div className="flex gap-4">\n {8}<p>\n {10}One\n {10}two\n {8}<\/p>\n {6}<\/div>/))

test('in a paragraph a wrap is no block', () => {
  const code = 'const A = () => <p>Go <b>on</b></p>\n'
  const mod = parseModule('a.jsx', code)
  const draft = play(fold(mod, []).draft, { uid: 'u', type: 'wrap', id: [...mod.elements.keys()][1], classes: 'flex' })
  assert.equal(output(mod, draft), 'const A = () => <p>Go <span className="flex"><b>on</b></span></p>\n')
})

test('neighbours are wrapped and copied together', () => {
  const mod = parseModule('t.tsx', `const A = ({ on }) => (
  <main>
    <h1>1</h1>

    {/* Two */}
    {on && <p>2</p>}
    <b>3</b>
    <i>4</i>
  </main>
)
`)
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  const code = (...edits) => render(mod, edits).code
  const wrap = { type: 'wrap', id: id('h1'), last: id('b'), classes: 'flex' }
  assert.equal(code(wrap), `const A = ({ on }) => (
  <main>
    <div className="flex">
      <h1>1</h1>

      {/* Two */}
      {on && <p>2</p>}
      <b>3</b>
    </div>
    <i>4</i>
  </main>
)
`)
  assert.match(code({ type: 'duplicate', id: id('b'), last: id('i') }), /<b>3<\/b>\n {4}<i>4<\/i>\n\n {4}<b>3<\/b>\n {4}<i>4<\/i>\n {2}<\/main>/)
  assert.throws(() => code({ ...wrap, id: id('i') }), /соседними/)
  assert.throws(() => code({ ...wrap, last: id('main') }), /соседними/)
  const later = parseModule('t.tsx', mod.code.replace('const A', '// note\nconst A'))
  assert.match(render(later, rebase([wrap], mod, later)).code, /<b>3<\/b>\n {4}<\/div>/)
})

test('hand-written button becomes the system one and keeps its place', () => {
  const code = run(swap(el('button').id))
  assert.match(code, /import \{ Button \} from "@\/components\/ui\/button"\n/)
  assert.match(code, /<Button variant="outline" type="button" className="mt-2">Go<\/Button>/)
})

test('new attributes and imports follow the layout of the file', () => {
  const mod = parseModule('t.tsx', 'const A = () => (\n  <button\n    type="button"\n    className="px-4"\n  >\n    x\n  </button>\n)\n')
  const code = render(mod, [swap([...mod.elements.keys()][0])]).code
  assert.equal(code, 'import { Button } from "@/components/ui/button"\n\nconst A = () => (\n  <Button\n    variant="outline"\n    type="button"\n  >\n    x\n  </Button>\n)\n')
})

test('a new import leaves the remarks of the others where they are', () => {
  const added = (head, importPath = '@/components/ui/button') => {
    const code = `${head}export const A = () => <button>x</button>\n`
    const mod = parseModule('t.tsx', code)
    const s = new MagicString(code)
    addImports(s, mod, [{ component: 'Button', importPath }])
    return s.toString().slice(0, s.toString().indexOf('\nexport const A'))
  }
  assert.equal(added("import a from '@/a' // the first\n\n"), "import a from '@/a' // the first\nimport { Button } from '@/components/ui/button'\n")
  // What is said of the next line goes on being about that one.
  assert.equal(added("// eslint-disable-next-line import/order\nimport z from '@/z'\n\n"), "import { Button } from '@/components/ui/button'\n// eslint-disable-next-line import/order\nimport z from '@/z'\n")
  assert.equal(added("import a from '@/a'\n// @ts-ignore\nimport z from '@/z'\n\n"), "import a from '@/a'\nimport { Button } from '@/components/ui/button'\n// @ts-ignore\nimport z from '@/z'\n")
})

test('a link is wrapped, also when it moves', () => {
  const code = run(swap(el('Link').id, { wrap: true, uid: 'w' }), { type: 'move', id: 'Page.tsx:+w:0', place: { before: el('button').id } })
  assert.match(code, /<div>\n {8}<Button variant="outline" asChild><Link to="\/x">Open<\/Link><\/Button>\n {8}<button/)
})

test('размер текста со своим именем не путается с цветом', () => {
  assert.equal(classKey('text-row'), '/color')
  knowSteps({ text: { row: 13 } })
  assert.deepEqual([classKey('text-row'), classKey('md:text-row/6'), classKey('text-rows')], ['/fontSize', 'md/fontSize', '/color'])
  knowSteps({})
})

test('скругление, тень и жирность со своими именами сменяются такими же', () => {
  const look = 'rounded-card hover:shadow-soft font-heavy font-serif p-4'
  assert.deepEqual(['rounded-card', 'shadow-soft', 'font-heavy'].map(classKey), [null, null, '/font'])
  knowSteps({ radius: { card: 14 }, shadow: { soft: '' }, weight: { heavy: 850 } })
  assert.deepEqual(['rounded-card', 'hover:shadow-soft', 'font-heavy', 'font-serif', 'shadow-brand'].map(classKey), ['/radius', 'hover/shadow', '/weight', '/font', null])
  assert.equal(changeClasses(look, { '/radius': 'rounded-lg', 'hover/shadow': 'hover:shadow-none', '/weight': 'font-bold' }), 'rounded-lg hover:shadow-none font-bold font-serif p-4')
  assert.equal(changeClasses('rounded-lg p-4', { '/radius': 'rounded-card' }), 'rounded-card p-4')
  knowSteps({})
})

test('стороны встают на место общего отступа', () => {
  assert.equal(changeClasses('flex p-4 text-sm', { '/p': null, '/pl': 'pl-2', '/pr': 'pr-4', '/py': 'py-4' }), 'flex pl-2 pr-4 py-4 text-sm')
  assert.equal(changeClasses('flex pl-2 text-sm pr-4', { '/pl': null, '/pr': null, '/px': 'px-3' }), 'flex px-3 text-sm')
  assert.equal(changeClasses('flex', { '/p': null, '/px': 'px-3' }), 'flex px-3')
})

test('class edits touch one property only', () => {
  assert.equal(changeClasses('a rounded-md hover:bg-x', { '/radius': 'rounded-full' }), 'a rounded-full hover:bg-x')
  assert.equal(changeClasses('a p-2', { '/p': null, 'md/bg': 'md:bg-y' }), 'a md:bg-y')
  assert.equal(classKey('[a&]:hover:bg-primary/90'), '[a&]:hover/bg')
  assert.equal(classKey('text-muted-foreground'), '/color')
  assert.equal(classKey('text-sm/6'), '/fontSize')
  assert.equal(classKey('border-t'), '/borderT')
  assert.deepEqual(['border-t-2', 'border-tint', 'border-dashed', '-mt-2', 'min-h-screen', 'flex-1', 'leading-6', 'truncate', 'sm:-left-4'].map(classKey), ['/borderT', '/borderColor', '/borderStyle', '/mt', '/minH', '/stretch', '/leading', '/long', 'sm/left'])
  assert.deepEqual(['bg-gradient-to-r', 'bg-opacity-50', 'text-opacity-70', 'border-opacity-10'].map(classKey), [null, null, null, null])
  assert.equal(changeClasses('fixed bg-black bg-opacity-50', { '/bg': 'bg-white' }), 'fixed bg-white bg-opacity-50')
  assert.ok(isToken('primary/[0.04]', ['primary']) && isToken('primary/90', ['primary']) && !isToken('blue-600', ['primary']))
  assert.equal(layoutClasses('mt-2 px-4 md:w-full bg-x'), 'mt-2 md:w-full')
})

test('класс с восклицательным знаком сильнее других, и то, что встаёт на его место, тоже', () => {
  assert.deepEqual([splitClass('hover:!mb-0'), splitClass('mb-0!'), splitClass('mb-0')], [{ mod: 'hover', util: 'mb-0', strong: true }, { mod: '', util: 'mb-0', strong: true }, { mod: '', util: 'mb-0', strong: false }])
  assert.deepEqual(['!mb-0', 'mb-0!', 'md:!p-4'].map(classKey), ['/mb', '/mb', 'md/p'])
  assert.deepEqual([strongly('hover:mt-2'), strongly('mt-2', true), strongly('!mt-2', true)], ['hover:!mt-2', 'mt-2!', '!mt-2'])
  const cases = [
    ['!mb-0 flex', { '/mb': 'mb-2' }, '!mb-2 flex'],
    ['flex mb-0!', { '/mb': 'mb-2' }, 'flex mb-2!'],
    ['!mb-0', { '/mb': null }, ''],
    // The strong one is what the page shows, wherever it stands.
    ['!mb-0 mb-4', { '/mb': 'mb-2' }, '!mb-2 mb-4'],
    // Other sides are no rivals, and those that it is about too are.
    ['!mb-0', { '/mt': 'mt-2' }, '!mb-0 mt-2'],
    ['!px-0', { '/pl': 'pl-2' }, '!px-0 !pl-2'],
    ['!m-0', { '/m': null, '/mx': 'mx-0', '/my': 'my-2' }, '!mx-0 !my-2'],
    ['!w-9', { '/size': 'size-4', '/w': null }, '!size-4'],
    // What always holds wins over a state, and what a state says does not win over the rest.
    ['!bg-white', { 'hover/bg': 'hover:bg-red' }, '!bg-white hover:!bg-red'],
    ['hover:!bg-white', { '/bg': 'bg-red' }, 'hover:!bg-white bg-red'],
  ]
  for (const [classes, changes, after] of cases) assert.equal(changeClasses(classes, changes), after)
})

test('a base change also updates sizes that repeated it', () => {
  const cva = button.cvas.get('buttonVariants')
  const code = render(button, [{ type: 'class', target: cva.base.target, changes: { '/radius': 'rounded-xl' } }]).code
  assert.match(code, /"inline-flex rounded-xl font-medium"/)
  assert.match(code, /sm: "h-8 rounded-xl px-3"/)
  assert.match(code, /pill: "h-8 rounded-full px-3"/)
})

test('вид, записанный списком, правится в той его строке, где он стоит', () => {
  const code = `const button = tv({
  base: [
    // place
    "relative inline-flex rounded-md px-3",
    "font-medium",
    focusRing,
  ],
  variants: {
    variant: { primary: ["bg-primary", "hover:bg-primary/90"], plain: null, own: OWN },
    level: { 1: "text-4xl", 2: ["text-2xl", "rounded-md"] },
    wide: { true: "w-full", false: "" },
  },
  defaultVariants: { variant: "primary", level: 2, wide: false },
})
`
  const mod = parseModule('button.ts', code)
  const { base, groups, defaults, numbers } = mod.cvas.get('button')
  assert.equal(base.classes, 'relative inline-flex rounded-md px-3 font-medium')
  assert.deepEqual([groups.variant.primary.classes, groups.variant.plain, groups.variant.own], ['bg-primary hover:bg-primary/90', null, null], 'выбрать можно и то, чьих классов здесь нет')
  assert.deepEqual([defaults, numbers], [{ variant: 'primary', level: '2', wide: 'false' }, ['level']])
  const change = (target, changes) => render(mod, [{ type: 'class', target, changes }]).code
  assert.equal(change(base.target, { '/radius': 'rounded-xl', '/weight': 'font-bold' }), code.replaceAll('rounded-md', 'rounded-xl').replace('font-medium', 'font-bold'))
  assert.equal(change(base.target, { '/shadow': 'shadow-sm' }), code.replace('rounded-md px-3"', 'rounded-md px-3 shadow-sm"'))
  assert.equal(change(base.target, { '/weight': null }), code.replace(',\n    "font-medium"', ''))
  assert.equal(change(groups.variant.primary.target, { 'hover/bg': 'hover:bg-accent' }), code.replace('hover:bg-primary/90', 'hover:bg-accent'))
  // The way of the newer `cva`, and one that only says what all have in common.
  const others = parseModule('b.ts', 'const a = cva({ base: "p-2", variants: { size: { sm: "p-1" } } })\nconst b = tv({ base: "p-3" })\nconst c = tv({ slots: { base: "p-4" } })\nconst d = cva(["p-5", "m-1"])')
  assert.deepEqual([...others.cvas].map(([name, one]) => [name, one.base.classes, Object.keys(one.groups)]), [['a', 'p-2', ['size']], ['b', 'p-3', []], ['d', 'p-5 m-1', []]])
})

test('a new variant lands next to the others', () => {
  const code = render(button, [{ type: 'variant', cva: 'button.tsx#buttonVariants', group: 'variant', name: 'promo', classes: 'bg-accent' }]).code
  assert.match(code, /ghost: "hover:bg-accent",\n {8}promo: "bg-accent",\n/)
  assert.ok(parseModule('b.tsx', code).cvas.get('buttonVariants').groups.variant.promo)
})

test('marks go before spreads so the page instance wins', () => {
  assert.match(preview(button).code, /<button data-tsv="button\.tsx:\d+:\d+" className/)
})

test('loops, owners and dynamic text are recognised', () => {
  assert.equal(el('i').loop, true)
  assert.equal(el('i').direct, false)
  assert.equal(el('i').dynamicText, true)
  assert.equal(el('h1').owner, 'Page')
  assert.equal(el('p').texts[0].value, 'One two')
})

test('a block that code shows on a condition is not text', () => {
  const words = (child) => [...parseModule('T.tsx', `export const T = ({ on, name, list }) => <div>{${child}}</div>`).elements.values()].find((e) => e.tag === 'div').dynamicText
  assert.deepEqual(['on && <b />', 'on ? <b /> : null', 'list.map((x) => <b key={x} />)'].map(words), [false, false, false])
  assert.deepEqual(['name', 'on && name', "on ? 'Да' : <b />", 'list.length', 'list.map((x) => x)'].map(words), [true, true, true, true, true])
})

test('drafts follow code that moved, and stop when it is gone', () => {
  const edits = [
    { type: 'text', uid: 'a', id: el('h1').id, index: 0, value: 'Hi', rev: 'a' },
    { type: 'move', uid: 'b', id: el('p').id, place: { into: el('div').id }, rev: 'a' },
  ]
  const shifted = parseModule('Page.tsx', PAGE.replace('export function', '// note\n\nexport function'))
  const moved = rebase(edits, page, shifted)
  const code = render(shifted, moved).code
  assert.match(code, /Hi<\/h1>/)
  assert.match(code, /<\/p>\n {6}<\/div>/)
  assert.deepEqual(rebase(edits, page, parseModule('Page.tsx', PAGE.replace('Hello', 'Other'))).map(Boolean), [false, true])
})

/** A small project on disk. */
function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tsv-test-'))
  for (const [file, code] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  const resolve = async (source, importer) => {
    const base = source.startsWith('@/') ? path.join(root, 'src', source.slice(2)) : path.resolve(path.dirname(importer), source)
    return ['', '.tsx', '.ts', '/index.ts'].map((x) => base + x).find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null
  }
  return { root, p: new Project({ root, resolve, options: detect(root) }), read: (f) => fs.readFileSync(path.join(root, f), 'utf8') }
}
const stage = async (p, edit) => (await p.track(() => p.stage(edit))).select
const HOME = `import { Button } from "@/components/ui/button"

export function Home() {
  return (
    <main>
      <h1 className="text-xl">Hello</h1>
      <Button>Go</Button>
    </main>
  )
}
`
test('где нет Tailwind, ряд и колонка получаются из стилей, а не из классов', async () => {
  const added = async (packages) => {
    const { root, p } = project({ 'package.json': packages, 'src/Home.tsx': 'export const Home = () => (\n  <main>\n    <h1>Hi</h1>\n  </main>\n)\n' })
    const id = async (tag) => Object.values((await p.model()).elements).find((el) => el.tag === tag).id
    await stage(p, { type: 'wrap', id: await id('h1'), direction: 'column' })
    await stage(p, { type: 'insert', block: 'row', place: { into: await id('main') } })
    await stage(p, { type: 'insert', block: 'heading', place: { into: await id('main') } })
    const [{ code }] = p.drafted()
    fs.rmSync(root, { recursive: true })
    return code.match(/<(div|h2)[^>]*>/g).join(' ')
  }
  assert.equal(await added('{}'), "<div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}> <div style={{ display: 'flex', gap: '1rem' }}> <h2>")
  assert.equal(await added('{ "devDependencies": { "tailwindcss": "4.1.0" } }'), '<div className="flex flex-col gap-4"> <div className="flex gap-4"> <h2 className="text-2xl font-semibold">')
})

const files = {
  'src/Home.tsx': HOME,
  'src/components/ui/button/button.tsx': 'export const Button = ({ children }) => <button className="px-2">{children}</button>\n',
  'src/components/ui/button/index.ts': "export * from './button'\n",
  'src/components/ui/card.tsx': 'export function Card(p) { return <div {...p} /> }\nexport function CardContent(p) { return <div {...p} /> }\n',
  'src/components/ui/dialog.tsx': `import { Dialog as Primitive } from "radix-ui"
const Dialog = Primitive.Root
const DialogTrigger = Primitive.Trigger
function DialogContent(p) { return <div {...p} /> }
function DialogHeader(p) { return <div {...p} /> }
function DialogTitle(p) { return <div {...p} /> }
export { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle }
`,
  'src/components/ui/tabs.tsx': 'export function Tabs(p) { return <div {...p} /> }\nexport function TabsTrigger(p) { return <button {...p} /> }\n',
}

test('drafts merge, vanish when they cancel out, and leave one by one', async () => {
  const { p } = project(files)
  const model = await p.model()
  const id = (tag, m = model) => Object.values(m.elements).find((e) => e.file === 'src/Home.tsx' && e.tag === tag).id
  assert.equal(p.uiDir, 'src/components/ui')
  assert.equal(model.elements[id('Button')].component, 'src/components/ui/button/button.tsx#Button')
  await stage(p, { type: 'class', target: id('h1'), changes: { '/fontSize': 'text-2xl' } })
  await stage(p, { type: 'class', target: id('h1'), changes: { '/weight': 'font-bold' } })
  assert.deepEqual(p.edits.map((e) => [e.changes, e.was]), [[{ '/fontSize': 'text-2xl', '/weight': 'font-bold' }, 'text-xl']])
  p.unstage(p.edits[0].uid, { '/weight': null })
  assert.deepEqual(p.edits.map((e) => e.changes), [{ '/fontSize': 'text-2xl', '/weight': null }])
  p.unstage(p.edits[0].uid, { '/fontSize': 'text-xl' })
  assert.equal(p.edits.length, 0)
  await stage(p, { type: 'class', target: id('h1'), changes: { '/fontSize': 'text-2xl' } })
  await stage(p, { type: 'class', target: id('h1'), changes: { '/fontSize': 'text-xl' } })
  assert.equal(p.edits.length, 0)
  const copy = await stage(p, { type: 'duplicate', id: id('h1') })
  await stage(p, { type: 'text', id: copy, index: 0, value: 'Two' })
  await stage(p, { type: 'text', id: id('h1'), index: 0, value: 'One' })
  assert.match((await p.output())[0].after, /One<\/h1>\n {6}<h1 className="text-xl">Two/)
  p.unstage(p.edits[0].uid)
  assert.deepEqual(p.edits.map((e) => e.value), ['One'])
})

test('та же правка, записанная сильнее, отменяется вместе с первой', async () => {
  const { p } = project(files)
  const { id } = Object.values((await p.model()).elements).find((e) => e.file === 'src/Home.tsx' && e.tag === 'h1')
  const say = (cls, goesOn) => p.track(() => p.stage({ type: 'class', target: id, changes: { '/mt': cls } }), goesOn)
  const said = () => p.edits.map((e) => e.changes['/mt'])
  await say('mt-4')
  await say('!mt-4', true)
  assert.deepEqual([said(), p.past.length], [['!mt-4'], 1])
  p.travel('past', 'future')
  assert.deepEqual(said(), [])
  p.travel('future', 'past', false)
  assert.deepEqual(said(), ['!mt-4'])
  // Without a step before it, it is one itself.
  p.past = []
  await say('mt-6', true)
  assert.equal(p.past.length, 1)
})

test('правка текста находит свои слова, что бы ни ушло рядом с ними', async () => {
  const { root, p, read } = project({ 'src/Home.tsx': 'export function Home() {\n  return (\n    <p>\n      One\n      <br />\n      Two\n      <br />\n      Three\n    </p>\n  )\n}\n' })
  const id = async (tag) => Object.values((await p.model()).elements).find((e) => e.tag === tag).id
  const said = async () => (await p.output())[0].after.match(/<p>([^]*)<\/p>/)[1].replace(/\s+/g, ' ').trim()
  await stage(p, { type: 'text', id: await id('p'), index: 2, value: 'TWO' })
  await stage(p, { type: 'remove', id: await id('br') })
  // The third text stands where the second one was.
  await stage(p, { type: 'text', id: await id('p'), index: 2, value: 'THREE' })
  assert.equal(await said(), 'One TWO <br /> THREE')
  p.unstage(p.edits[1].uid)
  assert.equal(await said(), 'One <br /> TWO <br /> THREE')
  p.unstage(p.edits[0].uid)
  await stage(p, { type: 'remove', id: await id('br') })
  p.edits.reverse()
  assert.equal(await said(), 'One Two <br /> THREE')
  // The line of the removed one is another by now, and the text is still the same.
  fs.writeFileSync(path.join(root, 'src/Home.tsx'), read('src/Home.tsx').replace('<br />', '<br className="wide" />'))
  assert.deepEqual((await p.model()).edits.map((e) => [e.type, e.stale]), [['remove', true], ['text', false]])
  assert.equal(await said(), 'One <br className="wide" /> Two <br /> THREE')
  fs.writeFileSync(path.join(root, 'src/Home.tsx'), read('src/Home.tsx').replace('Three', 'Drei'))
  assert.deepEqual((await p.model()).edits.map((e) => e.stale), [true, true])
  // Drafts from before the words were kept go by the place alone.
  p.edits = [{ type: 'text', uid: 'a', file: 'src/Home.tsx', rev: p.read('src/Home.tsx').rev, id: await id('p'), index: 0, value: 'Eins' }]
  assert.equal(await said(), 'Eins <br className="wide" /> Two <br /> Drei')
})

test('components are inserted with their parts, or not offered at all', async () => {
  const { p } = project(files)
  const { insertable, elements } = await p.model()
  assert.deepEqual(insertable.map((c) => c.name).sort(), ['Button', 'Card', 'Dialog'])
  const h1 = Object.values(elements).find((e) => e.tag === 'h1').id
  await stage(p, { type: 'insert', componentKey: 'src/components/ui/card.tsx#Card', place: { after: h1 } })
  const [{ after }] = await p.output()
  assert.match(after, /<Card>\n {8}<CardContent>Текст<\/CardContent>\n {6}<\/Card>/)
  assert.match(after, /import \{ Card, CardContent \} from "\.\/components\/ui\/card"\n\nexport/)
})

test('в папке страницы рядом с ней лежат и другие компоненты: они ставятся сами по себе', async () => {
  const one = (text) => `<template>\n  <div class="p-2">${text}</div>\n</template>\n`
  const { p } = project({
    'package.json': '{ "dependencies": { "vue": "^3.5.0" } }',
    'src/App.vue': '<template>\n  <main>\n    <h1>Чай</h1>\n  </main>\n</template>\n',
    'src/users/Users.vue': `<script setup>\nimport Avatar from './Avatar.vue'\n</script>\n\n<template>\n  <ul>\n    <Avatar />\n    <Avatar />\n  </ul>\n</template>\n`, 'src/users/Avatar.vue': one('Лицо'),
    'src/components/ui/card/Card.vue': one('<slot />'), 'src/components/ui/card/CardTitle.vue': one('<slot />'), 'src/components/ui/card/CardContent.vue': one('<slot />'),
  })
  const { insertable, elements } = await p.model()
  assert.deepEqual(insertable.map((c) => c.name).sort(), ['Avatar', 'Card'])
  const h1 = Object.values(elements).find((e) => e.tag === 'h1').id
  await stage(p, { type: 'insert', componentKey: 'src/users/Avatar.vue#Avatar', place: { after: h1 } })
  await stage(p, { type: 'insert', componentKey: 'src/components/ui/card/Card.vue#Card', place: { after: h1 } })
  const [{ after }] = await p.output()
  assert.match(after, /<Card>\n {6}<CardTitle>Заголовок<\/CardTitle>\n {6}<CardContent>Текст<\/CardContent>\n {4}<\/Card>\n {4}<Avatar \/>/)
})

test('a dialog comes with its trigger and content', async () => {
  const { p } = project(files)
  const h1 = Object.values((await p.model()).elements).find((e) => e.tag === 'h1').id
  await stage(p, { type: 'insert', componentKey: 'src/components/ui/dialog.tsx#Dialog', place: { after: h1 } })
  const [{ after }] = await p.output()
  assert.match(after, /<DialogTrigger asChild><Button>Открыть<\/Button><\/DialogTrigger>/)
  assert.doesNotMatch(after, /DialogDescription/)
  assert.match(after, /import \{ Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger \}/)
})

test('a block moves to another file with its imports, and back as one step', async () => {
  const { p } = project({ ...files, 'src/parts/Side.tsx': 'export const Side = () => (\n  <aside>\n    <p>x</p>\n  </aside>\n)\n', 'src/Home.tsx': HOME.replace('</main>', '<Side /></main>').replace('import', 'import { Side } from "./parts/Side"\nimport') })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  const born = await stage(p, { type: 'move', id: id('Button'), place: { into: id('aside') } })
  const out = Object.fromEntries((await p.output()).map((o) => [o.file, o.after]))
  assert.doesNotMatch(out['src/Home.tsx'], /Button/)
  assert.match(out['src/parts/Side.tsx'], /import \{ Button \} from "@\/components\/ui\/button"\n[\s\S]*<\/p>\n {4}<Button>Go<\/Button>\n {2}<\/aside>/)
  await stage(p, { type: 'text', id: born, index: 0, value: 'Run' })
  assert.match((await p.output()).find((o) => o.file.includes('Side')).after, /Run<\/Button>/)
  p.unstage(p.edits[0].uid)
  assert.equal(p.edits.length, 0)
})

test('several blocks move to another file in their order', async () => {
  const { p } = project({ ...files, 'src/parts/Side.tsx': 'export function Side() {\n  return (\n    <aside>\n      <p>x</p>\n    </aside>\n  )\n}\n' })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  // The second is told to stand after the first, whose address is another one by then.
  await p.track(() => p.stageAll([
    { type: 'move', id: id('h1'), name: 'h1', place: { after: id('p') } },
    { type: 'move', id: id('Button'), name: 'Button', place: { after: id('h1') } },
  ]))
  const side = (await p.output()).find((o) => o.file === 'src/parts/Side.tsx').after
  assert.match(side, /<p>x<\/p>\s*<h1 className="text-xl">Hello<\/h1>\s*<Button>Go<\/Button>\s*<\/aside>/)
  assert.equal(p.past.length, 1)
})

test('основа компонента в другой файл не уходит', async () => {
  const { root, p } = project({ ...files, 'src/parts/Side.tsx': 'export const Side = () => (\n  <aside>\n    <p>x</p>\n  </aside>\n)\n' })
  const { elements } = await p.model()
  const of = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  await assert.rejects(stage(p, { type: 'move', id: of('aside'), place: { after: of('h1') } }), /Это основа страницы или компонента, отдельно её не взять/)
  assert.deepEqual(p.edits, [])
  fs.rmSync(root, { recursive: true })
})

test('a block in the place that another one gives away goes together with that', async () => {
  const code = `import { Button } from "@/components/ui/button"

export function Home({ isOn }) {
  return (
    <main>
      <h1>Hello</h1>
      <Button asChild><a href="/a">Go</a></Button>
      <Button asChild={false}><i>Plain</i></Button>
      <Button asChild>{isOn ? <b>One</b> : <s>Two</s>}</Button>
    </main>
  )
}
`
  const { root, p } = project({ ...files, 'src/Home.tsx': code })
  const { elements } = await p.model()
  const id = (tag, nth = 0) => Object.values(elements).filter((e) => e.tag === tag)[nth].id
  const tried = async (edit) => { await stage(p, edit); const [{ after }] = await p.output(); p.unstage(p.edits[0].uid); return after.match(/<main>\n([\s\S]*) {4}<\/main>/)[1].split('\n').map((line) => line.trim()).slice(0, -1) }
  const [hello, go, plain, one] = code.split('\n').slice(5, 9).map((line) => line.trim())
  assert.deepEqual(await tried({ type: 'duplicate', id: id('a') }), [hello, go, go, plain, one])
  assert.deepEqual(await tried({ type: 'remove', id: id('a') }), [hello, plain, one])
  assert.deepEqual(await tried({ type: 'move', id: id('a'), place: { before: id('h1') } }), [go, hello, plain, one])
  assert.deepEqual(await tried({ type: 'move', id: id('h1'), place: { after: id('a') } }), [go, hello, plain, one])
  await assert.rejects(stage(p, { type: 'move', id: id('h1'), place: { into: id('Button') } }), /Здесь может стоять только один блок/)
  await assert.rejects(stage(p, { type: 'remove', id: id('b') }), /который без него работать не может/)
  // A button that is a button itself holds as much as anyone likes.
  assert.match((await tried({ type: 'duplicate', id: id('i') })).join(' '), /<Button asChild=\{false\}><i>Plain<\/i> ?<i>Plain<\/i><\/Button>/)
  assert.deepEqual([0, 1, 2].map((nth) => elements[id('Button', nth)].single), [true, undefined, true])
  fs.rmSync(root, { recursive: true })
})

test('a place is tried without a trace', async () => {
  const { root, p } = project({ ...files, 'src/parts/Side.tsx': 'export function Side({ name }) {\n  return (\n    <aside>\n      <p>{name}</p>\n    </aside>\n  )\n}\n' })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  const tried = (tag, place) => p.refusal(() => p.stageAll([{ type: 'move', id: id(tag), name: tag, place }]))
  assert.equal(await tried('h1', { after: id('p') }), null)
  assert.match(await tried('p', { after: id('h1') }), /данные, которых здесь нет/)
  assert.deepEqual([p.edits, p.past], [[], []])
  await stage(p, { type: 'text', id: id('h1'), index: 0, value: 'Hi' })
  // The file changes meanwhile: the edit still finds its way there.
  fs.writeFileSync(path.join(root, 'src/Home.tsx'), HOME.replace('<main>', '<main>\n      <hr />'))
  await tried('Button', { before: id('h1') })
  assert.equal((await p.model()).edits[0].stale, false)
})

test('copied blocks go anywhere with all they need, even when they are gone from their place', async () => {
  const { p } = project({
    ...files,
    'src/i18n.ts': 'export const useWords = () => ({ t: (key) => key })\n',
    'src/Home.tsx': `import { Button } from "@/components/ui/button"
import { useWords } from "./i18n"

export function Home() {
  const { t } = useWords()
  return (
    <main>
      <h1>{t("hello")}</h1>
      <Button>Go</Button>
    </main>
  )
}
`,
    'src/parts/Side.tsx': 'export function Side() {\n  return (\n    <aside>\n      <p>x</p>\n    </aside>\n  )\n}\n',
  })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  const paste = async (place, clip) => (await p.track(() => p.paste(place, clip, 'copy'))).select
  const out = async (file) => (await p.output()).find((o) => o.file === file)?.after
  p.copy([id('h1'), id('Button')], 'one')
  await stage(p, { type: 'remove', id: id('h1') })
  await paste({ into: id('aside') }, 'one')
  assert.equal(await out('src/parts/Side.tsx'), `import { useWords } from "../i18n"
import { Button } from "@/components/ui/button"

export function Side() {
  const { t } = useWords()
  return (
    <aside>
      <p>x</p>
      <h1>{t("hello")}</h1>
      <Button>Go</Button>
    </aside>
  )
}
`)
  // Once more, at the other end: the hook is there already, and the order stays.
  const last = await paste({ after: id('p') }, 'one')
  const side = await out('src/parts/Side.tsx')
  assert.equal(side.match(/useWords\(\)/g).length, 1)
  assert.match(side, /<p>x<\/p>\n {6}<h1>\{t\("hello"\)\}<\/h1>\n {6}<Button>Go<\/Button>\n {6}<h1>/)
  assert.equal((await p.model()).elements[last].tag, 'Button')
  // Back home nothing has to be brought along.
  await paste({ after: id('Button') }, 'one')
  assert.match(await out('src/Home.tsx'), /const \{ t \} = useWords\(\)\n {2}return \(\n {4}<main>\n {6}<Button>Go<\/Button>\n {6}<h1>\{t\("hello"\)\}<\/h1>\n {6}<Button>/)
  await assert.rejects(paste({ into: id('aside') }, 'other'), /уже нет/)
  // Pulled off the page as they are now, they leave alone what was copied before.
  await paste({ before: id('p') }, [id('Button')])
  assert.match(await out('src/parts/Side.tsx'), /<aside>\n {6}<Button>Go<\/Button>\n {6}<p>x/)
  const again = await paste({ after: id('p') }, 'one')
  assert.equal((await p.model()).elements[again].tag, 'Button')
  await assert.rejects(paste({ into: id('aside') }, ['src/Home.tsx:1:1']))
})

test('several blocks that show data of their component go together to another place in it', async () => {
  const { p } = project({ 'src/Sums.tsx': 'export function Sums({ sums }) {\n  return (\n    <ul>\n      <li>First</li>\n      <b>{sums.all}</b>\n      <i>{sums.paid}</i>\n    </ul>\n  )\n}\n' })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  await p.track(() => p.paste({ before: id('li') }, [id('b'), id('i')], 'copy'))
  assert.match((await p.output())[0].after, /<ul>\n {6}<b>\{sums\.all\}<\/b>\n {6}<i>\{sums\.paid\}<\/i>\n {6}<li>/)
})

test('скопированный блок с данными вставляется сколько угодно раз подряд, и после других правок тоже', async () => {
  const jsx = (inner) => ({ 'src/Page.tsx': `export function Page({ rows }) {\n  ${inner}\n}\n` })
  const vue = (inner) => ({ 'package.json': '{ "dependencies": { "vue": "3.5.0" } }', 'src/Page.vue': `<script setup>\ndefineProps(['rows'])\n</script>\n\n<template>\n  <main>${inner}</main>\n</template>\n` })
  const kit = (inner) => ({ 'package.json': '{ "dependencies": { "svelte": "5.40.0" } }', 'src/Page.svelte': `<script>\n  let { rows } = $props()\n</script>\n\n<main>${inner}</main>\n` })
  const li = '<li><b>{row.name}</b><i>1</i></li>'
  for (const files of [
    jsx(`return <ul>{rows.map((row) => ${li})}</ul>`),
    jsx(`return <Table rows={rows} render={(row) => ${li}} />`),
    jsx(`return <Table rows={rows}>{(row) => ${li}}</Table>`),
    jsx(`const line = (row) => ${li}\n  return <ul>{rows.map(line)}</ul>`),
    jsx(`const line = useCallback((row) => ${li}, [])\n  return <ul>{rows.map(line)}</ul>`),
    jsx(`function line(row) {\n    return ${li}\n  }\n  return <ul>{rows.map(line)}</ul>`),
    jsx('return <ul>{rows.map((one) => {\n    const icon = <u>1</u>\n    return <li><b>{icon}</b><i>1</i></li>\n  })}</ul>'),
    { 'src/Page.tsx': `function line(row) {\n  return ${li}\n}\n\nexport const Page = ({ rows }) => <ul>{rows.map(line)}</ul>\n` },
    { 'src/Page.tsx': `export class Page extends Component {\n  render() {\n    const { row } = this.props\n    return ${li}\n  }\n}\n` },
    vue('<li v-for="row in rows"><b>{{ row.name }}</b><i>1</i></li>'),
    vue('<Table :rows="rows"><template #cell="{ row }"><b>{{ row.name }}</b><i>1</i></template></Table>'),
    vue('<Table v-slot="{ row }" :rows="rows"><b>{{ row.name }}</b><i>1</i></Table>'),
    kit('{#each rows as row}<b>{row.name}</b><i>1</i>{/each}'),
    kit('<Table {rows}>{#snippet cell(row)}<b>{row.name}</b><i>1</i>{/snippet}</Table>'),
  ]) {
    const { root, p } = project(files)
    const { elements } = await p.model()
    const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
    const paste = async (place) => (await p.track(() => p.paste(place, 'one', 'copy'))).select
    const said = Object.values(files).at(-1)
    p.copy([id('b')], 'one')
    const born = await paste({ after: id('b') }).catch((error) => assert.fail(`${error.message} ${said}`))
    await paste({ after: born }).catch((error) => assert.fail(`${error.message} ${said}`))
    await stage(p, { type: 'class', target: id('i'), changes: { '/p': 'p-2' } })
    await stage(p, { type: 'remove', id: born })
    await paste({ after: id('i') }).catch((error) => assert.fail(`${error.message} ${said}`))
    const [{ after }] = await p.output()
    assert.match(after, /<b>\{+ ?[^}]+ ?\}+<\/b>\s*<b>\{+ ?[^}]+ ?\}+<\/b>\s*<i class(Name)?="p-2">1<\/i>\s*<b>/)
    fs.rmSync(root, { recursive: true })
  }
})

test('в блок, который наполняет готовый HTML, ничего не положить: страница от этого не откроется', () => {
  const angular = '<main><article [innerHTML]="text"></article><p>1</p></main>\n'
  readAngularWith(angularCompiler)
  for (const [file, code] of Object.entries({
    'Page.tsx': 'export const Page = () => <main><article dangerouslySetInnerHTML={{ __html: text }} /><p>1</p></main>\n',
    'Page.vue': '<template><main><article v-html="text" /><p>1</p></main></template>\n',
    'Page.svelte': '<main><article contenteditable bind:innerHTML={text}></article><p>1</p></main>\n',
    'Page.astro': '<main><article set:html={text} /><p>1</p></main>\n',
    'page.html': angular,
  })) {
    const mod = parseModule(file, code)
    const by = (tag) => [...mod.elements.values()].find((el) => el.tag === tag)
    assert.equal(by('article').takes, false, file)
    assert.equal(by('main').takes, undefined, file)
    assert.throws(() => apply(mod, { type: 'move', id: by('p').id, place: { into: by('article').id } }), { message: 'Внутрь этого блока ничего не положить: его текст целиком приходит из кода.' }, file)
    assert.throws(() => apply(mod, { type: 'insert', code: '<hr />', needs: [], place: { into: by('article').id } }), /ничего не положить/, file)
  }
})

test('в таблице место только для её строк и ячеек, а им самим только в таблице', () => {
  readAngularWith(angularCompiler)
  const table = '<table><tbody><tr><td><b>1</b></td></tr><tr><td><i>2</i></td></tr></tbody></table>'
  for (const [file, code] of Object.entries({
    'Page.tsx': `export const Page = () => <main>${table}<p>3</p><Row /></main>\n`,
    'Page.vue': `<template><main>${table}<p>3</p><Row /></main></template>\n`,
    'Page.svelte': `<main>${table}<p>3</p><Row /></main>\n`,
    'Page.astro': `<main>${table}<p>3</p><Row /></main>\n`,
    'page.html': `<main>${table}<p>3</p><app-row /></main>\n`,
  })) {
    const mod = parseModule(file, code)
    const by = (tag, n = 0) => [...mod.elements.values()].filter((el) => (el.node.said ?? el.tag) === tag)[n].id
    const move = (id, place) => apply(mod, { type: 'move', id, place })
    const wrap = (tag) => apply(mod, { type: 'wrap', id: by(tag), classes: 'flex' })
    for (const place of [{ after: by('tr') }, { before: by('td') }, { into: by('tr') }, { into: by('tbody') }]) assert.throws(() => move(by('p'), place), /Положите его в ячейку/, file)
    for (const place of [{ into: by('main') }, { after: by('p') }, { into: by('td', 1) }]) assert.throws(() => move(by('td'), place), /живут только в таблице/, file)
    for (const tag of ['tr', 'td', 'tbody']) assert.throws(() => wrap(tag), /Части таблицы/, file)
    assert.match(move(by('p'), { into: by('td') }), /<td><b>1<\/b><p>3<\/p><\/td>/)
    assert.match(move(by('tr'), { after: by('tr', 1) }), /<tbody><tr><td><i>2<\/i><\/td><\/tr><tr>/)
    assert.match(move(by('td'), { after: by('td', 1) }), /<\/i><\/td><td><b>/)
    assert.match(wrap('table'), /<div class(Name)?="flex"><table>/)
    assert.match(wrap('b'), /<td><div class(Name)?="flex"><b>/)
    // Nobody can tell what a component shows.
    assert.match(move(by(file === 'page.html' ? 'app-row' : 'Row'), { after: by('tr') }), /<\/tr><(Row|app-row) \/><tr>/)
  }
})

test('в рисунке место только для его частей, а им самим только в рисунке', () => {
  readAngularWith(angularCompiler)
  const drawing = '<svg viewBox="0 0 9 9"><g><path d="M0 0"/></g><circle r="2"/><foreignObject><div><i>1</i></div></foreignObject></svg>'
  const body = `<main><p>3</p><mark>5</mark><a href="#">4</a>${drawing}<button><svg viewBox="0 0 1 1"><rect width="1"/></svg></button></main>`
  for (const [file, code] of Object.entries({ 'Page.tsx': `export const Page = () => ${body}\n`, 'Page.vue': `<template>${body}</template>\n`, 'Page.svelte': `${body}\n`, 'Page.astro': `${body}\n`, 'page.html': `${body}\n` })) {
    const mod = parseModule(file, code)
    const by = (tag, n = 0) => [...mod.elements.values()].filter((el) => (el.node.said ?? el.tag) === tag)[n].id
    const move = (id, place) => apply(mod, { type: 'move', id, place })
    const wrap = (tag) => apply(mod, { type: 'wrap', id: by(tag), classes: 'flex' })
    for (const place of [{ into: by('p') }, { after: by('p') }, { into: by('a') }, { into: by('main') }, { into: by('div') }]) for (const tag of ['path', 'circle']) assert.throws(() => move(by(tag), place), /Это часть рисунка/, `${file} ${tag}`)
    for (const place of [{ into: by('g') }, { after: by('circle') }, { into: by('svg') }]) for (const tag of ['p', 'button', 'mark']) assert.throws(() => move(by(tag), place), /Внутрь рисунка другой блок не положить/, `${file} ${tag}`)
    for (const tag of ['circle', 'path', 'g']) assert.throws(() => wrap(tag), /Часть рисунка в ряд или колонку не обернуть/, file)
    assert.throws(() => apply(mod, { type: 'replace', id: by('circle'), component: 'Star', importPath: './Star', props: {} }), /Часть рисунка на компонент не заменить/, file)
    assert.match(move(by('circle'), { into: by('g') }), /<path d="M0 0"\/>\s*<circle r="2"\/>\s*<\/g>/)
    assert.match(move(by('rect'), { after: by('circle') }), /<circle r="2"\/>\s*<rect width="1"\/>/)
    assert.match(move(by('p'), { into: by('div') }), /<i>1<\/i>\s*<p>3<\/p>\s*<\/div><\/foreignObject>/)
    // A drawing itself stands where any block does, and a link may be a part of one.
    assert.match(move(by('svg', 1), { into: by('p') }), /<p>3\s*<svg viewBox="0 0 1 1">/)
    assert.match(move(by('a'), { after: by('circle') }), /<circle r="2"\/>\s*<a href="#">/)
    assert.match(wrap('svg'), /<div class(Name)?="flex"><svg viewBox="0 0 9 9">/)
    assert.match(wrap('i'), /<foreignObject><div><div class(Name)?="flex"><i>/)
    assert.match(apply(mod, { type: 'duplicate', id: by('circle') }), /(<circle r="2"\/>\s*){2}/)
  }
})

test('чего нет вокруг блока, о том говорит его сосед: строка таблицы и часть рисунка в отдельном компоненте', () => {
  const code = `const Row = () => (
  <>
    <td>1</td>
    <td>2</td>
  </>
)
const Star = () => (
  <>
    <path d="M0 0" />
    <circle r="2" />
  </>
)
const Page = () => (
  <Card>
    <p>3</p>
    <b>4</b>
  </Card>
)
const Table = () => <table><tbody><tr><th>5</th></tr></tbody></table>
const Mark = () => <g><rect width="1" /></g>
`
  const mod = parseModule('Parts.tsx', code)
  const by = (tag, n = 0) => [...mod.elements.values()].filter((el) => el.tag === tag)[n].id
  const move = (tag, place) => apply(mod, { type: 'move', id: by(tag), place })
  assert.throws(() => move('p', { after: by('td') }), /Положите его в ячейку/)
  for (const place of [{ after: by('circle') }, { into: by('g') }]) assert.throws(() => move('p', place), /Внутрь рисунка другой блок не положить/)
  for (const place of [{ after: by('p') }, { into: by('Card') }]) {
    assert.throws(() => move('path', place), /Это часть рисунка/)
    assert.throws(() => move('th', place), /живут только в таблице/)
  }
  assert.match(move('th', { after: by('td') }), /<td>1<\/td>\s*<th>5<\/th>/)
  assert.match(move('rect', { after: by('path') }), /<path d="M0 0" \/>\s*<rect width="1" \/>/)
  assert.throws(() => apply(mod, { type: 'wrap', id: by('path'), classes: 'flex' }), /Часть рисунка в ряд или колонку не обернуть/)
})

test('новый вариант называет и тип в другом файле, чьё бы имя он там ни носил', async () => {
  const looks = `import { cva } from "class-variance-authority"\n\nexport const chip = cva("px-2", { variants: { tone: { plain: "bg-card", bold: "bg-primary" } } })\n`
  const { root, p } = project({
    'src/Home.tsx': `import { Chip } from "./ui/chip"\nimport { Tag } from "./ui/tag"\n\nexport const Home = () => (\n  <main>\n    <Chip tone="plain">Чай</Chip>\n    <Tag tone="plain">Улун</Tag>\n  </main>\n)\n`,
    'src/ui/looks.tsx': looks,
    'src/ui/types.ts': `export type Tone = "plain" | "bold"\nexport type Other = "plain" | "bold"\n`,
    'src/ui/chip.tsx': `import { chip as look } from "./looks"\nimport type { Tone as Voice } from "./types"\n\nexport const Chip = ({ tone, ...rest }: { tone?: Voice }) => <b className={look({ tone })} {...rest} />\n`,
    'src/ui/tag.tsx': `import { chip } from "./looks"\n\ntype Props = {\n  tone?:\n    | "plain"\n    | "bold"\n}\nexport const Tag = ({ tone, ...rest }: Props) => <i className={chip({ tone })} {...rest} />\nexport const Label = ({ tone }: { tone?: "plain" | "bold" }) => <u title={tone} />\n`,
  })
  await p.model()
  const { files } = await p.track(() => p.stage({ type: 'variant', cva: 'src/ui/looks.tsx#chip', group: 'tone', name: 'loud', classes: 'bg-accent' }))
  assert.deepEqual(files.sort(), ['src/ui/looks.tsx', 'src/ui/tag.tsx', 'src/ui/types.ts'])
  const out = Object.fromEntries((await p.output()).map(({ file, after }) => [file, after]))
  assert.match(out['src/ui/looks.tsx'], /bold: "bg-primary", loud: "bg-accent" \}/)
  assert.equal(out['src/ui/types.ts'], `export type Tone = "plain" | "bold" | "loud"\nexport type Other = "plain" | "bold"\n`)
  assert.match(out['src/ui/tag.tsx'], /\| "plain"\n {4}\| "bold"\n {4}\| "loud"\n\}/)
  assert.match(out['src/ui/tag.tsx'], /tone\?: "plain" \| "bold" \}\) => <u/, 'этот компонент вида оттуда не берёт')
  assert.deepEqual([p.past.length, p.edits.filter((e) => !e.quiet).length], [1, 1])
  p.unstage(p.edits.find((e) => e.type === 'variant').uid)
  assert.deepEqual(p.edits, [])
  fs.rmSync(root, { recursive: true })
})

test('Svelte не собирает страницу, где браузер вынесет блок наружу, поэтому правка на такое место не встаёт', async () => {
  const page = '<main>\n  <a href="/one"><span>Чай</span></a>\n  <a href="/two">Ещё</a>\n  <form><b>1</b></form>\n</main>\n\n<style lang="scss">\n  $a: 1px;\n</style>\n'
  const { root, p } = project({ 'package.json': '{ "dependencies": { "svelte": "5.40.0" } }', 'src/Page.svelte': page })
  const all = Object.values((await p.model()).elements)
  const by = (tag, n = 0) => all.filter((el) => el.tag === tag)[n].id
  await assert.rejects(stage(p, { type: 'move', id: by('a', 1), place: { into: by('span') } }), { message: 'Блок <a> внутрь <a> не положить: браузер его оттуда вынесет, и Svelte с такой страницей не соберётся.' })
  assert.equal(p.edits.length, 0)
  await stage(p, { type: 'move', id: by('form'), place: { into: by('span') } })
  fs.rmSync(root, { recursive: true })
})

test('компонент не встаёт внутрь того, что показывает он сам, и страница от этого не замирает', async () => {
  const { p } = project({
    'src/Home.tsx': 'import { Card } from "./parts/Card"\nimport { Tree } from "./parts/Tree"\n\nexport function Home() {\n  return (\n    <main>\n      <h1>Чай</h1>\n      <Card />\n      <Row />\n      <Tree />\n    </main>\n  )\n}\n\nfunction Row() {\n  return (\n    <section>\n      <p>Ряд</p>\n    </section>\n  )\n}\n',
    'src/parts/Card.tsx': 'import { Logo } from "./Logo"\n\nexport const Card = () => (\n  <article>\n    {window.on && <Logo />}\n  </article>\n)\n',
    'src/parts/Logo.tsx': 'export const Logo = () => (\n  <figure>\n    <b>Чай</b>\n  </figure>\n)\n',
    'src/parts/Tree.tsx': 'export const Tree = ({ all = [] }) => (\n  <ul>\n    {all.map((one) => <Tree key={one.id} all={one.all} />)}\n    <li>Чай</li>\n  </ul>\n)\n',
  })
  const model = await p.model()
  const id = (tag) => Object.values(model.elements).find((e) => e.tag === tag).id
  const [card, tree] = ['src/parts/Card.tsx#Card', 'src/parts/Tree.tsx#Tree']
  const itself = (name) => ({ message: `${name} нельзя положить внутрь него самого.` })
  const round = (name, other) => ({ message: `${name} сюда не положить: внутри него уже есть ${other}, и они показывали бы друг друга без конца.` })
  const insert = (componentKey, place) => stage(p, { type: 'insert', componentKey, name: 'x', place })
  await assert.rejects(insert(card, { into: id('article') }), itself('Card'))
  await assert.rejects(insert(card, { into: id('figure') }), round('Card', 'Logo'))
  await assert.rejects(insert('src/Home.tsx#Home', { into: id('figure') }), round('Home', 'Logo'))
  await assert.rejects(stage(p, { type: 'replace', id: id('b'), componentKey: card, props: {} }), round('Card', 'Logo'))
  await assert.rejects(stage(p, { type: 'move', id: id('Card'), place: { into: id('figure') } }), round('Card', 'Logo'))
  p.copy([id('Card')], 'one')
  await assert.rejects(p.track(() => p.paste({ into: id('figure') }, 'one', 'copy')), round('Card', 'Logo'))
  // Two components of one file: what goes from one of them to the other stays there, and is asked about as well.
  await assert.rejects(stage(p, { type: 'move', id: id('Row'), place: { after: id('p') } }), itself('Row'))
  assert.equal(p.edits.length, 0)
  await stage(p, { type: 'move', id: id('Card'), place: { after: id('p') } })
  // By now a row is in the drafts of a card, and so it is known before anything is written.
  await assert.rejects(insert('src/Home.tsx#Home', { into: id('article') }), round('Home', 'Card'))
  // One that shows itself already knows when to stop.
  await insert(tree, { into: id('ul') })
  assert.deepEqual(p.edits.map((e) => e.type), ['move', 'insert'])
  const { p: vue } = project({ 'src/Card.vue': "<script setup>\nimport Logo from './Logo.vue'\n</script>\n\n<template>\n  <article><Logo /></article>\n</template>\n", 'src/Logo.vue': '<template>\n  <figure><b>Чай</b></figure>\n</template>\n' })
  const figure = Object.values((await vue.model()).elements).find((e) => e.tag === 'figure').id
  await assert.rejects(stage(vue, { type: 'insert', componentKey: 'src/Card.vue#Card', name: 'x', place: { into: figure } }), round('Card', 'Logo'))
  await assert.rejects(stage(vue, { type: 'insert', componentKey: 'src/Logo.vue#Logo', name: 'x', place: { into: figure } }), itself('Logo'))
})

test('rewritten code keeps the ids of what stayed', async () => {
  const { p, read } = project(files)
  const h1 = Object.values((await p.model()).elements).find((e) => e.tag === 'h1').id
  await stage(p, { type: 'text', id: h1, index: 0, value: 'Hi' })
  const drafted = p.drafted()[0].code
  const after = drafted.replace('<h1 className="text-xl">Hi</h1>', '<p>New</p>\n      <h1 className="text-3xl">Hi</h1>\n      <Extra />').replace('import', 'import { Extra } from "./Extra"\nimport')
  await p.track(() => p.stagePatches([{ file: 'src/Home.tsx', before: drafted, after }, { file: 'src/Extra.tsx', before: null, after: 'export const Extra = () => <b>E</b>\n' }], 'task', 'T'))
  const { elements } = await p.model()
  assert.deepEqual([elements[h1].tag, elements[h1].className.classes, elements[h1].texts[0].value], ['h1', 'text-3xl', 'Hi'])
  assert.ok(Object.values(elements).some((e) => e.file === 'src/Extra.tsx' && e.tag === 'b'))
  await p.write()
  assert.match(read('src/Extra.tsx'), /<b>E/)
  p.travel('past', 'future', true)
  assert.equal(fs.existsSync(path.join(p.root, 'src/Extra.tsx')), false)
  p.unstage(p.edits.at(-1).uid)
  assert.deepEqual(p.edits.map((e) => e.type), ['text'])
})

test('правка кода встаёт на место и там, где рядом ушли импорты, которые больше не нужны', async () => {
  const code = `import a from './a.png'
import b from './b.png'
import c from './c.png'

const items = ['чай', 'кофе']

export function Page() {
  return (
    <main>
      <img src={a} />
      <img src={b} />
      <p>{items.join()}</p>
    </main>
  )
}
`
  const mod = parseModule('src/Page.tsx', code)
  const [a, b] = [...mod.elements.values()].filter((e) => e.tag === 'img').map((e) => e.id)
  const removed = [a, b].map((id, i) => ({ type: 'remove', id, uid: `r${i}` }))
  const before = output(mod, fold(mod, removed).draft)
  assert.doesNotMatch(before, /[ab]\.png/)
  // It is made of what goes into the file, and played over a draft that still has the imports.
  const patch = createTwoFilesPatch('a', 'a', before, before.replace("'кофе'", "'какао'"), '', '', { context: 3 })
  const { draft, failed } = fold(mod, [...removed, { type: 'patch', uid: 'p', patch }])
  assert.equal(failed.size, 0)
  assert.equal(output(mod, draft), before.replace("'кофе'", "'какао'"))
  assert.match(output(mod, draft), /c\.png/, 'этот не был нужен и раньше, а чужое остаётся')
})

test('phrases are found and changed in every kind of translation file', async () => {
  const { p } = project({
    ...files,
    'public/locales/ru/common.json': '{\n  "home": {\n    "title": "Привет, {{name}}"\n  }\n}\n',
    'public/locales/en/common.json': '{\n  "home": {}\n}\n',
    'src/i18n/messages.ts': "export const messages = {\n  ru: { save: 'Сохранить' },\n  en: { save: 'Save' },\n} as const\n",
    'src/T.tsx': 'export const T = () => <p title={t("save")}>{t("common:home.title")}</p>\n',
  })
  const el = Object.values((await p.model()).elements).find((e) => e.file === 'src/T.tsx')
  assert.deepEqual(el.phrases.sort(), ['common:home.title', 'save'])
  const [title] = (await p.findPhrases({ keys: ['common:home.title'] })).phrases
  assert.deepEqual(title.values, { ru: 'Привет, {{name}}', en: '' })
  assert.equal((await p.findPhrases({ texts: ['Привет, Анна'] })).phrases[0].key, 'common.home.title')
  await stage(p, { type: 'locale', ...title.at.en, locale: 'en', value: 'Hi "all"' })
  const [save] = (await p.findPhrases({ texts: ['Save'] })).phrases
  await stage(p, { type: 'locale', ...save.at.ru, locale: 'ru', value: "Со'хранить" })
  const out = Object.fromEntries((await p.output()).map((o) => [o.file, o.after]))
  assert.deepEqual(JSON.parse(out['public/locales/en/common.json']), { home: { title: 'Hi "all"' } })
  assert.match(out['src/i18n/messages.ts'], /ru: \{ save: 'Со\\'хранить' \}/)
  assert.equal((await p.findPhrases({ texts: ['Hi "all"'] })).phrases.length, 1)
})

test('строка кода меняется там, где на неё показали, даже если такая уже есть', async () => {
  const { p } = project({ 'src/Page.tsx': `const items = ['Готово', 'Отмена', 'Назад']\nexport const Page = () => items.map((x) => <p>{x}</p>)\n` })
  const write = async (index, was, value) => {
    await stage(p, { type: 'literal', file: 'src/Page.tsx', index, was, value })
    return p.current('src/Page.tsx').split('\n')[0]
  }
  assert.equal(await write(0, 'Отмена', 'Готово'), "const items = ['Готово', 'Готово', 'Назад']")
  assert.equal(await write(0, 'Готово', 'Сделано'), "const items = ['Сделано', 'Готово', 'Назад']")
  assert.equal(await write(0, 'Готово', 'Нет'), "const items = ['Сделано', 'Нет', 'Назад']")
  // The last one goes on with the same edit.
  assert.equal(await write(0, 'Нет', 'Да'), "const items = ['Сделано', 'Да', 'Назад']")
  assert.equal(p.edits.length, 3)
})

test('правка не выходит за папку проекта и не пишет пустоту вместо слов', async () => {
  const { p: outer } = project({ 'other.ts': 'export const words = "Привет"\n', 'app/src/Page.tsx': 'export const Page = () => <p />\n', 'app/src/i18n/ru.json': '{ "title": "Привет" }\n' })
  const p = new Project({ root: path.join(outer.root, 'app'), resolve: async () => null })
  await assert.rejects(stage(p, { type: 'literal', file: '../other.ts', index: 0, was: 'Привет', value: 'Пока' }), /не из этого проекта/)
  assert.throws(() => p.put('../other.ts', ''), /не из этого проекта/)
  const [{ layers, path: way }] = p.phrases().phrases
  await assert.rejects(stage(p, { type: 'locale', space: layers.ru[0].space, path: way, locale: 'ru' }), /нет места/)
  assert.deepEqual(p.edits, [])
})

const SPOKEN = {
  ...files,
  'src/locales/ru.json': '{\n  "cards": {\n    "inside": "Сейчас внутри",\n    "rows_one": "{{count}} строка",\n    "rows_few": "{{count}} строки",\n    "sum": "Сумма"\n  }\n}\n',
  'src/locales/en.json': '{\n  "cards": {\n    "inside": "Inside now",\n    "rows_one": "{{count}} row",\n    "sum": "Sum"\n  }\n}\n',
  'src/T.tsx': `export function T() {
  return (
    <main>
      <h2 title={t("cards.sum")}>{t("cards.inside")}</h2>
      <p>{t("cards.rows", { count: 3 })}</p>
    </main>
  )
}
`,
  'src/U.tsx': 'export const U = () => <b>{t("cards.inside")}</b>\n',
}

test('скопированный блок получает свою фразу, а исходный остаётся со старой', async () => {
  const { p } = project(SPOKEN)
  const say = (id, value, more = {}) => p.track(() => p.stageAll([{ type: 'locale', space: 'src/locales', path: ['cards', 'inside'], locale: 'ru', value, ids: [id], ...more }]))
  const out = async () => Object.fromEntries((await p.output()).map((o) => [o.file, o.after]))
  const { elements } = await p.model()
  const h2 = Object.values(elements).find((e) => e.tag === 'h2').id
  const copy = await stage(p, { type: 'duplicate', id: h2, name: 'h2' })
  const asked = { keys: ['cards.inside'], texts: ['Сейчас внутри'] }
  assert.equal((await p.findPhrases({ ...asked, ids: [copy] })).phrases[0].uses, 1)
  await say(copy, 'Свободно мест')
  const files = await out()
  assert.match(files['src/T.tsx'], /<h2 title=\{t\("cards.sum"\)\}>\{t\("cards.inside"\)\}<\/h2>\s*<h2 title=\{t\("cards.sum"\)\}>\{t\("cards.inside2"\)\}<\/h2>/)
  assert.match(files['src/locales/ru.json'], /"inside": "Сейчас внутри",\n {4}"inside2": "Свободно мест",\n {4}"rows_one"/)
  assert.deepEqual(JSON.parse(files['src/locales/en.json']).cards.inside2, 'Inside now')
  assert.equal(p.edits.filter((e) => !e.quiet).length, 2)
  // Other words for the same phrase go on with it, and all of it leaves together.
  await p.track(() => p.stageAll([{ type: 'locale', space: 'src/locales', path: ['cards', 'inside2'], locale: 'en', value: 'Free places', ids: [copy] }]))
  assert.equal(JSON.parse((await out())['src/locales/en.json']).cards.inside2, 'Free places')
  p.unstage(p.edits.find((e) => e.value === 'Свободно мест').uid)
  assert.deepEqual(p.edits.map((e) => e.type), ['duplicate'])
  // What was copied is not to change the copy either, and one step takes all of that back.
  const steps = p.past.length
  await say(h2, 'Внутри')
  assert.match((await out())['src/T.tsx'], /"cards.inside2"[\s\S]*"cards.inside"/)
  assert.equal(p.past.length, steps + 1)
  p.travel('past', 'future')
  assert.deepEqual(p.edits.map((e) => e.type), ['duplicate'])
  // Without the copy its words are of no use.
  await say(copy, 'Свободно мест')
  p.unstage(p.edits[0].uid)
  assert.equal(p.edits.length, 0)
})

test('общая фраза меняется везде, а по просьбе только здесь', async () => {
  const { p } = project(SPOKEN)
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  const say = (path, tag, value, more) => p.stageAll([{ type: 'locale', space: 'src/locales', path: ['cards', path], locale: 'ru', value, ids: [id(tag)], ...more }])
  const words = async (lang = 'ru') => JSON.parse((await p.output()).find((o) => o.file === `src/locales/${lang}.json`)?.after ?? 'null')?.cards
  assert.equal((await p.findPhrases({ keys: ['cards.inside'], texts: ['Сейчас внутри'], ids: [id('b')] })).phrases[0].uses, 2)
  const { shared } = await say('inside', 'b', 'Внутри')
  assert.deepEqual(shared, { uses: 2, was: 'Сейчас внутри' })
  assert.equal((await words()).inside, 'Внутри')
  await say('inside', 'b', 'Внутри', { alone: shared.was })
  assert.deepEqual([(await words()).inside, (await words()).inside2, (await words('en')).inside2], ['Сейчас внутри', 'Внутри', 'Inside now'])
  assert.match((await p.output()).find((o) => o.file === 'src/U.tsx').after, /t\("cards.inside2"\)/)
  // A phrase that stands in one place needs no words about it, and one with forms takes all of them along.
  assert.equal((await say('sum', 'h2', 'Итого')).shared, null)
  await say('rows_few', 'p', '{{count}} ряда', { alone: '{{count}} строки' })
  assert.deepEqual(Object.entries(await words()).filter(([key]) => key.startsWith('rows2')), [['rows2_one', '{{count}} строка'], ['rows2_few', '{{count}} ряда']])
  assert.match((await p.output()).find((o) => o.file === 'src/T.tsx').after, /t\("cards.rows2", \{ count: 3 \}\)/)
})

test('applied drafts can be taken back until the file changes', async () => {
  const { root, p, read } = project(files)
  const h1 = Object.values((await p.model()).elements).find((e) => e.tag === 'h1').id
  await stage(p, { type: 'text', id: h1, index: 0, value: 'Hi' })
  assert.deepEqual(await p.write(), ['src/Home.tsx'])
  assert.match(read('src/Home.tsx'), /Hi<\/h1>/)
  p.travel('past', 'future', true)
  assert.equal(read('src/Home.tsx'), HOME)
  assert.equal(p.edits.length, 1)
  p.travel('future', 'past', false)
  assert.match(read('src/Home.tsx'), /Hi<\/h1>/)
  assert.equal(p.edits.length, 0)
  fs.appendFileSync(path.join(root, 'src/Home.tsx'), '// mine\n')
  assert.throws(() => p.travel('past', 'future', true), EditError)
})

const box = (name, inside) => `export function ${name}() {\n  return (\n    <main>\n${inside.map((line) => `      ${line}\n`).join('')}    </main>\n  )\n}\n`
const boxes = { 'src/A.tsx': box('A', ['<h1>A</h1>', '<p>Block</p>', '<h2>End</h2>']), 'src/B.tsx': box('B', ['<i>B</i>']), 'src/C.tsx': box('C', ['<b>C</b>']) }
/** Finds an element of the page as it is now. */
const finder = (p) => (file, tag) => [...p.live(p.read(file)).elements.values()].find((e) => e.tag === tag).id

test('блок, который перенесли несколько раз, не теряется, какой бы шаг ни сняли', async () => {
  const { p } = project(boxes)
  const at = finder(p)
  const now = () => Object.keys(boxes).map((file) => p.current(file))
  const carry = (from, to, tag, what = 'p') => stage(p, { type: 'move', id: at(from, what), place: { after: at(to, tag) }, name: what })
  await carry('src/A.tsx', 'src/B.tsx', 'i')
  const there = now()
  await carry('src/B.tsx', 'src/A.tsx', 'h2')
  assert.deepEqual(now(), [box('A', ['<h1>A</h1>', '<h2>End</h2>', '<p>Block</p>']), boxes['src/B.tsx'], boxes['src/C.tsx']])
  p.unstage(p.edits.at(-1).uid)
  assert.deepEqual(now(), there)
  // Back in its own place nothing is left to tell.
  await carry('src/B.tsx', 'src/A.tsx', 'h1')
  assert.deepEqual([now(), p.edits], [Object.values(boxes), []])
  // Without the first step there is nothing to carry on.
  await carry('src/A.tsx', 'src/B.tsx', 'i')
  await carry('src/B.tsx', 'src/C.tsx', 'b')
  p.unstage(p.edits.find((e) => e.file === 'src/A.tsx').uid)
  assert.deepEqual([now(), p.edits], [Object.values(boxes), []])
})

test('блок возвращается, когда снимают то, что в нём сделали до переноса', async () => {
  const files = { ...boxes, 'src/A.tsx': box('A', ['<section>', '  <p>Block</p>', '  <u>1</u>', '</section>', '<h2>End</h2>']) }
  for (const first of [{ type: 'text', index: 0, value: 'New' }, { type: 'move', place: { file: 'src/C.tsx', tag: 'b' } }, { type: 'move', place: { file: 'src/A.tsx', tag: 'h2' } }]) {
    const { p } = project(files)
    const at = finder(p)
    await stage(p, { ...first, id: at('src/A.tsx', 'p'), ...(first.place && { place: { after: at(first.place.file, first.place.tag) } }) })
    const { uid } = p.edits[0]
    await stage(p, { type: 'move', id: at('src/A.tsx', 'section'), place: { after: at('src/B.tsx', 'i') } })
    p.unstage(uid)
    assert.deepEqual([Object.keys(files).map((file) => p.current(file)), p.edits], [Object.values(files), []])
  }
})

test('правка, которой нет места, ждёт вместе со своей второй половиной', async () => {
  const { p, read } = project(boxes)
  const at = finder(p)
  await stage(p, { type: 'move', id: at('src/A.tsx', 'p'), place: { after: at('src/B.tsx', 'i') }, name: 'p' })
  await stage(p, { type: 'text', id: at('src/A.tsx', 'h1'), index: 0, value: 'AA' })
  // The neighbour is gone, and the block still knows what it has come into.
  const other = box('B', ['<u>new</u>'])
  fs.writeFileSync(path.join(p.root, 'src/B.tsx'), other)
  assert.deepEqual((await p.model()).edits.map((e) => [e.type, e.stale]), [['insert', false], ['remove', false], ['text', false]])
  // Its own words are other ones in the code: nobody knows which of them should move.
  fs.writeFileSync(path.join(p.root, 'src/A.tsx'), read('src/A.tsx').replace('Block', 'New words'))
  assert.deepEqual((await p.model()).edits.map((e) => [e.type, e.stale]), [['insert', true], ['remove', true], ['text', false]])
  assert.deepEqual(await p.write(), ['src/A.tsx'])
  assert.deepEqual([read('src/A.tsx'), read('src/B.tsx')], [boxes['src/A.tsx'].replace('>A<', '>AA<').replace('Block', 'New words'), other])
  assert.deepEqual(p.edits.map((e) => e.type), ['insert', 'remove'])
  assert.deepEqual(await p.write(), [])
  // The words are the old ones again, and so there is a place for both.
  fs.writeFileSync(path.join(p.root, 'src/A.tsx'), read('src/A.tsx').replace('New words', 'Block'))
  assert.deepEqual((await p.model()).edits.map((e) => e.stale), [false, false])
})

test('файлы пишутся все или ни одного', async () => {
  const { p, read } = project(boxes)
  const at = finder(p)
  await stage(p, { type: 'move', id: at('src/A.tsx', 'p'), place: { after: at('src/B.tsx', 'i') }, name: 'p' })
  const locked = (name, run) => {
    const { put } = p
    p.put = (file, code) => {
      if (file === name) throw Object.assign(new Error('no'), { code: 'EACCES' })
      put.call(p, file, code)
    }
    return Promise.resolve().then(run).finally(() => delete p.put)
  }
  await assert.rejects(locked('src/B.tsx', () => p.write()), /src\/B\.tsx \(EACCES\)/)
  assert.deepEqual([read('src/A.tsx'), p.edits.length, p.past.length], [boxes['src/A.tsx'], 2, 1])
  await p.write()
  const applied = read('src/A.tsx')
  await assert.rejects(locked('src/B.tsx', () => p.travel('past', 'future', true)), /EACCES/)
  assert.equal(read('src/A.tsx'), applied)
  p.travel('past', 'future', true)
  assert.equal(read('src/A.tsx'), boxes['src/A.tsx'])
})

test('правки фраз проверяются за один проход по файлу', async () => {
  const words = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, `Слово ${i}`]))
  const { p } = project({ 'src/Page.tsx': 'export const Page = () => <p />\n', 'locales/ru.json': JSON.stringify(words) })
  for (const key of Object.keys(words)) await stage(p, { type: 'locale', space: 'locales', path: [key], locale: 'ru', value: 'Да' })
  let reads = 0
  p.disk = (file) => (reads++, Project.prototype.disk.call(p, file))
  assert.equal((await p.model()).edits.filter((e) => !e.stale).length, 30)
  assert.ok(reads < 10, `${reads}`)
  // Somebody has not finished with the file yet.
  fs.writeFileSync(path.join(p.root, 'locales/ru.json'), '{ "k1": ')
  assert.equal((await p.model()).edits.filter((e) => e.stale).length, 30)
})

test('концы строк остаются такими, какими были', async () => {
  const crlf = (text) => text.replaceAll('\n', '\r\n')
  const page = `import { A } from "./A"\n\nexport function Page() {\n  return (\n    <main>\n      <h1>Hi</h1>\n\n      <p>\n        One\n\n        <b>1</b>\n      </p>\n\n      <A />\n    </main>\n  )\n}\n`
  const words = '{\n  "ru": { "a": "А" },\n  "en": {}\n}\n'
  const edits = [
    (id) => ({ type: 'move', id: id('h1'), place: { after: id('p') } }),
    (id) => ({ type: 'duplicate', id: id('p') }),
    (id) => ({ type: 'wrap', id: id('p'), direction: 'row' }),
    (id) => ({ type: 'remove', id: id('p') }),
    (id) => ({ type: 'insert', place: { before: id('p') }, block: 'row' }),
    () => ({ type: 'locale', space: 'locales/all#0', path: ['a'], locale: 'en', value: 'A' }),
  ]
  for (const edit of edits) {
    const [lf, windows] = await Promise.all([(text) => text, crlf].map(async (ends) => {
      const { p } = project({ 'src/Page.tsx': ends(page), 'src/A.tsx': ends('export const A = () => <i />\n'), 'locales/all.json': ends(words) })
      await stage(p, edit((tag) => finder(p)('src/Page.tsx', tag)))
      return (await p.output())[0].after
    }))
    assert.ok(lf && !/ \n/.test(lf), lf)
    assert.equal(windows, crlf(lf))
  }
})

test('файл, который следует настройкам Prettier и редактора, следует им и после правки', async () => {
  const { p } = project({
    ...boxes,
    'package.json': '{}',
    'node_modules/prettier/index.js': `const own = {
  resolveConfig: async (file, options) => ({ tabWidth: options?.editorconfig ? 6 : 2 }),
  format: async (code, { tabWidth }) => (tabWidth === 6 ? code.replace('<h1>Long</h1>', '<h1>\\n        Long\\n      </h1>') : ''),
}
module.exports = Object.create(null)
for (const name of Object.keys(own)) module.exports[name] = own[name]
`,
  })
  await stage(p, { type: 'text', id: finder(p)('src/A.tsx', 'h1'), index: 0, value: 'Long' })
  assert.match((await p.output())[0].after, /<h1>\n {8}Long\n {6}<\/h1>/)
})

test('файл в старой кодировке остаётся нетронутым', async () => {
  const { p } = project(boxes)
  const old = Buffer.concat([Buffer.from('// '), Buffer.from([0xcf, 0xf0, 0xe8]), Buffer.from(`\n${boxes['src/A.tsx']}`)])
  await stage(p, { type: 'text', id: finder(p)('src/B.tsx', 'i'), index: 0, value: 'BB' })
  fs.writeFileSync(path.join(p.root, 'src/A.tsx'), old)
  await assert.rejects(stage(p, { type: 'text', id: finder(p)('src/A.tsx', 'h1'), index: 0, value: 'AA' }), /старой кодировке/)
  assert.throws(() => p.put('src/A.tsx', ''), /старой кодировке/)
  assert.deepEqual(await p.write(), ['src/B.tsx'])
  assert.deepEqual(fs.readFileSync(path.join(p.root, 'src/A.tsx')), old)
})

test('a session branch gets a commit while the working copy stays put', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tsv-test-'))
  const sh = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim()
  sh('init', '-q', '-b', 'main')
  sh('config', 'user.name', 'T')
  sh('config', 'user.email', 't@example.com')
  fs.mkdirSync(path.join(dir, 'app'))
  fs.writeFileSync(path.join(dir, 'app/a.txt'), 'one\n')
  sh('add', '.')
  sh('commit', '-qm', 'start')
  const repo = git(path.join(dir, 'app'))
  await repo.commitTo('tasweer/x', [{ file: 'a.txt', content: 'two\n' }], 'first')
  await repo.commitTo('tasweer/x', [{ file: 'a.txt', content: 'three\n' }], 'second')
  assert.equal(sh('show', 'tasweer/x:app/a.txt'), 'three')
  assert.equal(sh('rev-list', '--count', 'main..tasweer/x'), '2')
  assert.equal(sh('status', '--porcelain'), '')
  await assert.rejects(repo.commitTo('tasweer/x', [{ file: 'a.txt', content: 'three\n' }], 'same'))
  fs.rmSync(dir, { recursive: true })
})

test('session names become branch names', () => assert.equal(slug('Новая шапка, v2'), 'novaya-shapka-v2'))

test('variants are read from the props type when there is no cva', () => {
  const mod = parseModule('b.tsx', `type P = { variant?: "a" | "b"; tone: "x" | "y"; type?: "button" | "submit" }
export const Btn = ({ variant = "b", tone }: P) => <button className={tone}>{variant}</button>`)
  const { groups, defaults, required, typed } = mod.components.get('Btn').options
  assert.deepEqual([Object.keys(groups), defaults, required, typed], [['variant', 'tone'], { variant: 'b', tone: 'x' }, ['tone'], true])
})

test('props that need no code are read from the types', () => {
  const mod = parseModule('src/Card.tsx', `
type Tone = 'calm' | 'loud'
interface CardProps {
  label: string
  /** Shows a spinner in place of the value. */
  busy?: boolean
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: React.ReactNode
  columns?: 1 | 2 | 3
  rows?: number
  tone?: Tone
  mark?: boolean | 'off'
  onOpen?: () => void
  className?: string
  items: string[]
}
export const Card = ({ busy = true, columns = 2, rows, ...rest }: Readonly<CardProps>) => <div {...rest}>{rows}</div>`)
  const props = Object.fromEntries(mod.components.get('Card').props.map(({ name, ...p }) => [name, p]))
  assert.deepEqual(Object.keys(props), ['label', 'busy', 'hint', 'columns', 'rows', 'tone', 'mark'])
  assert.deepEqual(props.busy, { kind: 'flag', optional: true, fallback: true, note: 'Shows a spinner in place of the value.' })
  assert.deepEqual(props.columns, { kind: 'choice', values: [1, 2, 3], optional: true, fallback: 2 })
  assert.deepEqual([props.label.kind, props.label.optional, props.rows.kind, props.mark.kind], ['text', false, 'number', 'flag'])
})

test('keys of phrases are read also where only a part of them is known', () => {
  const mod = parseModule('src/T.tsx', 'export const T = ({ s, ok }) => <p title={t(ok ? "a.yes" : "a.no")}>{t(`status.${s}`)}{t(`${s}`)}</p>')
  assert.deepEqual([...mod.elements.values()][0].phrases.sort(), ['a.no', 'a.yes', 'status.*'])
})

test('слова столбцов таблицы находятся по имени, под которым их передали', async () => {
  const { p } = project({
    ...files,
    'src/locales/ru.json': '{"users":{"name":"Название","empty":"Пусто","saved":"Готово"},"shops":{"name":"Название"}}',
    'src/T.tsx': `export function T({ rows }) {
  const columns = useMemo(() => [{ key: "name", title: t("users.name"), render: (row) => <b>{t("users.row")}</b> }], [t])
  const save = () => toast(t("users.saved"))
  return <Table columns={columns} empty={t("users.empty")} onSave={save} rows={rows} />
}
`,
    'src/Shops.tsx': 'export const Shops = () => <Table title={t("shops.name")} />\n',
  })
  const el = Object.values((await p.model()).elements).find((e) => e.file === 'src/T.tsx' && e.tag === 'Table')
  assert.deepEqual(el.phrases, ['users.name', 'users.empty'])
  const words = async (keys) => (await p.findWords({ text: 'Название', keys, files: ['src/T.tsx'] })).phrases.map((f) => f.key)
  assert.deepEqual(await words(el.phrases), ['users.name'])
  // The words that are named right here are others, but these can still be told by the file.
  assert.deepEqual(await words(['users.empty']), ['users.name'])
  const inText = async (keys) => (await p.findWords({ text: 'Название', keys, files: ['src/T.tsx'], prose: true })).phrases.map((f) => f.key)
  assert.deepEqual([await inText([]), await inText(['users.name'])], [[], ['users.name']], 'слово внутри длинного текста совпадает с фразой случайно, если её здесь никто не называет')
})

test('у фразы с числом несколько форм, но для человека она одна', async () => {
  const { p } = project({
    ...files,
    'src/locales/ru.json': '{"home":{"title":"Главная","at_one":"на {{count}} парковке","at_few":"на {{count}} парковках","at_many":"на {{count}} парковках"}}',
    'src/locales/en.json': '{"home":{"at_one":"at {{count}} site","at_other":"at {{count}} sites"}}',
    'src/H.tsx': 'export const H = ({ n }) => <p>{t("home.at", { count: n })}</p>\n',
  })
  const find = async (text) => (await p.findPhrases({ keys: ['home.at'], texts: [text], page: ['Главная', text] })).phrases.map(({ key, forms }) => [key, ...(forms ?? []).map(({ like, value }) => `${like}: ${value}`)])
  assert.deepEqual(await find('на 22 парковках'), [['home.at_few', '1: на {{count}} парковке']])
  assert.deepEqual(await find('на 1 200 парковках'), [['home.at_many', '1: на {{count}} парковке']])
  assert.deepEqual(await find('на 1 парковке'), [['home.at_one', '2: на {{count}} парковках', '5: на {{count}} парковках']])

  const say = (locale, form, value) => p.stage({ type: 'locale', space: 'src/locales', path: ['home', `at_${form}`], locale, value })
  const seen = async () => (await p.model()).edits.map(({ path, value, quiet, left }) => `${path[1]} ${value}${quiet ? ' тихо' : ''}${left ? ` | ${left}` : ''}`)
  await say('ru', 'few', 'в {{count}} местах')
  assert.deepEqual(await seen(), ['at_few в {{count}} местах | en,другие числа', 'at_many в {{count}} местах тихо'], 'те же слова для других чисел меняются вместе')
  const [asked] = p.behind()
  assert.deepEqual(asked.left.map((l) => `${l.as}: ${l.value}`).sort(), ['en_one: at {{count}} site', 'en_other: at {{count}} sites', 'ru_one: на {{count}} парковке'])
  p.stageTranslations([asked], [{ ru_one: 'в {{count}} месте', en_one: 'in {{count}} place', en_other: 'in {{count}} places' }])
  assert.deepEqual((await seen()).slice(2).sort(), ['at_one in {{count}} place', 'at_one в {{count}} месте', 'at_other in {{count}} places'])
  assert.deepEqual(p.behind(), [])
})

test('одинаковые слова различает место, которое их показывает', async () => {
  const shops = Array.from({ length: 14 }, (_, i) => `shop${i}`)
  const { p } = project({
    ...files,
    'src/locales/ru.json': JSON.stringify(Object.fromEntries(shops.map((name) => [name, { name: 'Название', save: 'Сохранить' }]))),
    'src/Table.tsx': 'export const Table = ({ columns, count = "4" }) => <table>{columns.map((c) => <th>{c.title}</th>)}<p>{count.padStart(2, "0")}</p></table>\n',
    'src/columns.ts': `import { pad } from './pad'\nexport const columns = (t) => [{ title: t('shop13.name') }, { title: pad('7') }]\n`,
    'src/pad.ts': 'export const pad = (n) => n.padStart(2, "0")\n',
    'src/Shop.tsx': `import { Table } from './Table'\nimport { columns } from './columns'\nexport const Shop = ({ t }) => <Table columns={columns(t)} title={t('shop12.save')} total={{ value: '5', of: ['6'] }} />\n`,
    'src/All.tsx': `import { Shop } from './Shop'\nexport const All = ({ t }) => <main title={t('shop3.name', { defaultValue: 'Название' })} data-step="3"><Shop t={t} /></main>\n`,
  })
  const find = async (text, files = ['src/Table.tsx', 'src/Shop.tsx', 'src/All.tsx']) => {
    const { phrases, literals } = await p.findWords({ text, keys: [], files })
    return [...phrases.map((f) => f.key), ...literals.map((l) => `${l.file}:${l.name}`)]
  }
  assert.deepEqual(await find('Название'), ['shop13.name'], 'сначала то, что называет таблица и её колонки, потом страница')
  assert.deepEqual(await find('Название', ['src/All.tsx']), ['shop3.name'])
  assert.deepEqual(await find('Сохранить'), ['shop12.save'])
  assert.deepEqual(await find('4'), ['src/Table.tsx:count'])
  assert.deepEqual([await find('5'), await find('6')], [['src/Shop.tsx:value'], ['src/Shop.tsx:of']])
  const joined = async (text) => (await p.findWords({ text, keys: ['shop1.save', 'shop1.name'] })).joined
  assert.deepEqual([await joined('Сохранить · Alfa'), await joined('Alfa')], [true, false], 'имя из данных не собрано из фраз, хотя они и стоят рядом')
  // Handed to a function, or far from here: on the page such a number is mostly another one.
  assert.deepEqual([await find('0'), await find('7'), await find('3', ['src/Table.tsx'])], [[], [], []])
})

test('компонент с именем встроенного объекта не подменяет его', () => {
  const mod = parseModule('a.tsx', `import x from './x'\n\nexport const A = () => {\n  if (!x) throw new Error('no')\n  return <div>{x}</div>\n}\n`)
  const s = new MagicString(mod.code)
  assert.equal(addImports(s, mod, [{ component: 'Error', importPath: './error' }]).get('Error'), 'UiError')
  assert.match(s.toString(), /import \{ Error as UiError \} from '.\/error'/)
})

test('код и примечания вокруг правки остаются', () => {
  const page = (inside) => `export function A() {\n  return (\n    <main>\n      ${inside}\n      <p>1</p>\n    </main>\n  )\n}\n`
  const at = (mod, tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  const run = (code, type, tag, more) => {
    const mod = parseModule('a.tsx', code)
    return render(mod, [{ type, id: at(mod, tag), name: 'x', ...more(mod) }]).code
  }
  const drop = (imports) => run(imports + page('<X />'), 'remove', 'X', () => ({})).split('export function')[0]
  assert.equal(drop('import { X } from "./x"; import { Y } from "./y"; const z = Y\n'), 'import { Y } from "./y"; const z = Y\n')
  assert.equal(drop('import { X } from "./x" // the mark\nimport { Y } from "./y"\n'), 'import { Y } from "./y"\n')
  assert.equal(drop('import {\n  W, // first\n  X, // second\n  Y,\n} from "./x"\nY(W)\n'), 'import {\n  W, // first\n  Y,\n} from "./x"\nY(W)\n')
  assert.equal(drop('import {\n  W, // first\n  X,\n} from "./x"\nW()\n'), 'import {\n  W, // first\n} from "./x"\nW()\n')
  assert.equal(drop('import { W, X, Y } from "./x"\nY(W)\n'), 'import { W, Y } from "./x"\nY(W)\n')
  assert.equal(drop('import W, { X } from "./x"\nW()\n'), 'import W from "./x"\nW()\n')
  assert.equal(drop('import X, { W } from "./x"\nW()\n'), 'import { W } from "./x"\nW()\n')

  const add = (head) => run(head + page('<b />'), 'insert', 'p', (mod) => ({ place: { after: at(mod, 'p') }, code: '<X><Y /></X>', needs: [{ component: 'X', importPath: './x' }, { component: 'Y', importPath: './y' }] })).split('export function')[0]
  const both = 'import { X } from "./x"\nimport { Y } from "./y"\n\n'
  assert.equal(add(''), both)
  assert.equal(add('\uFEFF'), `\uFEFF${both}`)
  assert.equal(add('// @ts-nocheck\n'), `// @ts-nocheck\n${both}`)
  assert.equal(add('"use client"\n\n'), `"use client"\n\n${both}`)
  assert.equal(add('/* Made by us */\n\n/** The page. */\n'), `/* Made by us */\n\n${both}/** The page. */\n`)

  assert.match(run(page('<div>\n        {/* keep the box */}\n      </div>'), 'move', 'p', (mod) => ({ place: { into: at(mod, 'div') } })), /<div>\n {8}\{\/\* keep the box \*\/\}\n {8}<p>1<\/p>\n {6}<\/div>/)
  assert.match(run(page('<b\n        // why\n        id="b"\n      />'), 'prop', 'b', () => ({ name: 'title', value: 'x' })), /<b\n {8}title="x"\n {8}\/\/ why\n {8}id="b"\n/)
})

test('import, который пришёл со вставленным блоком, уходит вместе с ним', () => {
  const page = (head, inside) => `${head}export function A() {\n  return (\n    <main>${inside}</main>\n  )\n}\n`
  const back = (head, needs) => {
    const code = page(head, '<p>1</p>')
    const mod = parseModule('a.tsx', code)
    const { id } = [...mod.elements.values()].find(({ tag }) => tag === 'p')
    const tag = needs.at(-1).component
    const [put, gone] = [{ type: 'insert', uid: 'aa', place: { after: id }, code: `<${tag} />`, needs }, { type: 'remove', uid: 'bb', id: bornId('a.tsx', 'aa') }]
    assert.match(render(mod, [put]).code, new RegExp(`import .*\\b${tag}\\b.* from`))
    return [render(mod, [put, gone]).code, code]
  }
  for (const head of ['', 'import { Text } from "ui"\n\n', 'import { Card } from "./card"\n\n']) assert.equal(...back(head, [{ component: 'X', importPath: 'ui' }]))
  // One that nobody has used before was there for a reason that is not ours.
  assert.equal(...back('import { Y } from "./y"\n\n', [{ component: 'X', importPath: './x' }]))
  // JSX may need React by its name, though nothing speaks of it.
  const [code] = back('', [{ component: 'React', imported: 'default', importPath: 'react' }, { component: 'X', importPath: './x' }])
  assert.match(code, /^import React from "react"\n/)
})

test('то, что приносит Claude, остаётся как есть, и он может вернуть блок, который пришёл и ушёл', () => {
  const PAGE = `import { a } from './a'\nimport { b } from './b'\n\nexport function A() {\n  return (\n    <main>\n      <h1>{a}</h1>\n      <p>{b}</p>\n      <i>1</i>\n      <i>2</i>\n      <u>3</u>\n    </main>\n  )\n}\n`
  const mod = parseModule('a.tsx', PAGE)
  const at = (tag) => [...mod.elements.values()].find((el) => el.tag === tag).id
  const [text, put] = [{ type: 'text', uid: 'cc', id: at('i'), index: 0, value: 'Один' }, { type: 'insert', uid: 'aa', place: { after: at('h1') }, code: '<Badge />', needs: [{ component: 'Badge', importPath: './Badge' }] }]
  const gone = { type: 'remove', uid: 'bb', id: bornId('a.tsx', 'aa') }
  const next = (edits) => fold(mod, edits)
  /** What Claude makes of the file as it would be with these drafts. */
  const patch = (edits, change, uid = 'dd') => {
    const before = output(mod, next(edits).draft)
    return { type: 'patch', uid, patch: createTwoFilesPatch('a.tsx', 'a.tsx', before, change(before)) }
  }
  const brings = (line, tag) => (code) => code.replace("from './b'\n", `from './b'\n${line}\n`).replace('<u>3</u>', `<u>3</u>\n      ${tag}`)
  const edits = [text, put, gone]
  const again = patch(edits, brings("import { Badge } from './Badge'", '<Badge />'))
  const { draft, failed } = next([...edits, again])
  assert.equal(failed.size, 0)
  assert.equal(output(mod, draft), brings("import { Badge } from './Badge'", '<Badge />')(PAGE.replace('>1<', '>Один<')))
  // Blocks keep their ids on the way: a change of one that stood there before finds it.
  assert.equal(next([...edits, again, { type: 'text', uid: 'ee', id: at('u'), index: 0, value: 'Три' }]).failed.size, 0)
  // Somebody may need what Claude imports though no code speaks of it: a chart its parts, a comment its type.
  const quiet = patch([text], brings("import { Chart } from 'chart.js/auto'", '<b />'))
  assert.match(output(mod, next([text, quiet]).draft), /import \{ Chart \} from 'chart\.js\/auto'\n/)
})

test('блок из нескольких строк встаёт среди слов ровно, а пробелы между словами остаются', () => {
  const put = (inside, place, code = '<svg>\n  <path />\n</svg>') => {
    const mod = parseModule('a.tsx', `export const A = () => (\n  <main>\n    ${inside}\n  </main>\n)\n`)
    const at = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
    return render(mod, [{ type: 'insert', place: Object.fromEntries(Object.entries(place).map(([side, tag]) => [side, tag === true || at(tag)])), code, needs: [] }]).code.split('  <main>\n')[1].split('\n  </main>')[0].replace(/^ {4}/gm, '')
  }
  const [first, last] = [{ into: 'button', first: true }, { into: 'button' }]
  // A parent in one line opens up.
  assert.equal(put('<button>Меню</button>', first), '<button>\n  <svg>\n    <path />\n  </svg>\n  Меню\n</button>')
  assert.equal(put('<button><X /> Меню</button>', last), '<button>\n  <X /> Меню\n  <svg>\n    <path />\n  </svg>\n</button>')
  assert.equal(put('<button>Меню</button>', first, '<X />'), '<button><X />Меню</button>')
  // In one of several lines there is room for more.
  assert.equal(put('<button>\n      Меню\n    </button>', first), '<button>\n  <svg>\n    <path />\n  </svg>\n  Меню\n</button>')
  assert.equal(put('<button>\n      Меню\n    </button>', last, '<X />'), '<button>\n  Меню\n  <X />\n</button>')
  assert.equal(put('<button>\n      <X /> Меню\n    </button>', first), '<button>\n  <svg>\n    <path />\n  </svg>\n  <X /> Меню\n</button>')
  assert.equal(put('<button>\n      Меню <X />\n    </button>', last), '<button>\n  Меню <X />\n  <svg>\n    <path />\n  </svg>\n</button>')
  // A line break here would take away a space.
  assert.equal(put('<p>Раз <b>два</b> три</p>', { after: 'b' }), '<p>Раз <b>два</b><svg>\n  <path />\n</svg> три</p>')
  assert.equal(put('<button>Меню </button>', first), '<button><svg>\n  <path />\n</svg>Меню </button>')
  // What leaves such a line takes the space beside it along only from the edge.
  const drop = (inside) => {
    const mod = parseModule('a.tsx', `export const A = () => (\n  <p>\n    ${inside}\n  </p>\n)\n`)
    return render(mod, [{ type: 'remove', id: [...mod.elements.values()].find((e) => e.tag === 'X').id }]).code.split('<p>\n')[1].split('\n  </p>')[0]
  }
  assert.deepEqual([drop('<X /> Меню'), drop('Меню <X />'), drop('Раз <X /> два'), drop('Раз <X />\n    два')], ['    Меню', '    Меню', '    Раз  два', '    Раз\n    два'])
})

test('без обязательных данных компонент не предлагается, готовый виджет вставляется без текста', () => {
  const mod = parseModule('a.tsx', `import { DayPicker } from 'react-day-picker'
type P = { options: string[]; label?: string }
export function Pick({ options }: P) { return <ul className="p-2">{options}</ul> }`)
  assert.deepEqual(mod.components.get('Pick').needs, ['options'])
  assert.equal(mod.components.get('Pick').takesClass, false)
  assert.equal(template('Pick', mod), null)
  const calendar = parseModule('c.tsx', `import { DayPicker } from 'react-day-picker'\nexport function Calendar({ className, ...props }) { return <DayPicker className={className} {...props} /> }`)
  assert.equal(calendar.components.get('Calendar').takesClass, true)
  assert.equal(template('Calendar', calendar).code, '<Calendar />')
})

test('известно, какому блоку компонент отдаёт всё, что ему сказано', () => {
  const tagOf = (body, said = '{ label, ...props }') => {
    const mod = parseModule('a.tsx', `export const One = (${said}) => { ${body} }`)
    return mod.elements.get(mod.components.get('One').hands)?.tag ?? null
  }
  assert.equal(tagOf('return <Button size="lg" {...props}>{label}</Button>'), 'Button')
  assert.equal(tagOf('return <Button {...props} />', 'props: Props'), 'Button')
  assert.equal(tagOf('const { label, ...rest } = props\n  return <Button {...rest}>{label}</Button>', 'props'), 'Button')
  assert.equal(tagOf('return on ? <Button {...props} /> : <i />'), 'Button')
  assert.equal(tagOf('return <><Modal {...props} /><Toast /></>'), 'Modal')
  // Which of them it is, only the page knows. What stands inside, or what others show, is not the copy itself.
  assert.equal(tagOf('return on ? <Button {...props} /> : <Link {...props} />'), null)
  assert.equal(tagOf('return <div><Modal {...props} /></div>'), null)
  assert.equal(tagOf('return <Card extra={<><Row {...props} /></>} />'), null)
  assert.equal(tagOf('return <Table render={(row) => <Row row={row} {...props} />} />'), null)
  assert.equal(tagOf('return <Button {...ICON} />'), null)
})

test('известно, каким блокам внутри компонент отдаёт всё, и какой из них носит его вид', () => {
  const about = (body, said = '{ label, className, ...props }', before = '') => {
    const mod = parseModule('a.tsx', `${before}\nexport const One = (${said}) => { ${body} }`)
    const { hands, passes, takes, face } = mod.components.get('One')
    const tag = (id) => mod.elements.get(id)?.tag ?? null
    return { hands: tag(hands), passes: passes.map(tag), takes, face: tag(face) }
  }
  // A field with a sign in it, a window over the page, rows that others show.
  assert.deepEqual(about('return <div className="relative"><Search /><input className={cn("h-9", className)} {...props} /></div>'), { hands: null, passes: ['input'], takes: ['label', 'className'], face: null })
  assert.deepEqual(about('return <Portal><Shade className="fixed" /><Content className={cn("fixed", className)} {...props} /></Portal>'), { hands: null, passes: ['Content'], takes: ['label', 'className'], face: 'Content' })
  assert.deepEqual(about('return <Table render={(row) => <Row row={row} {...props} />} />', 'props').passes, ['Row'])
  // The one that it starts with is no part of it, and a part of all is not all.
  assert.deepEqual(about('const { label, ...rest } = props\n  return <Button {...rest}><Icon {...label} /></Button>', 'props'), { hands: 'Button', passes: [], takes: ['label'], face: null })
  // It wears what it is given under another name, or as it is, and not where the first one has classes too.
  const worn = (inside, said) => about(`return <Tip>${inside}</Tip>`, said).face
  assert.deepEqual([worn('<b className={look} />', '{ className: look }'), worn('<b className={props.className} />', 'props'), worn('<b className="classNames" />'), about('return <p className="p-2"><b className={className} /></p>').face], ['b', 'b', null, null])
  // Variants of its own are the look of the component itself, and so is the block that has them.
  const looks = 'const looks = cva("px-4", { variants: { size: { sm: "h-8" } } })'
  assert.deepEqual(about('return <Tip><button className={cn(looks({ size }), className)} {...props} /></Tip>', '{ size, className, ...props }', looks), { hands: null, passes: [], takes: ['size', 'className'], face: null })
})

test('блок не уезжает из условия, от которого зависят его данные', () => {
  const mod = parseModule('a.tsx', `export function A({ user, open }) {
  return (
    <main>
      <h1>Hi</h1>
      {user && (
        <section>
          <p>{user.name}</p>
          <i>{user?.name}</i>
          <b>{open}</b>
        </section>
      )}
    </main>
  )
}`)
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  const move = (what, place) => play(mod, { type: 'move', uid: '1', id: id(what), place, name: 'x' })
  assert.throws(() => move('p', { after: id('h1') }), /виден не всегда/)
  assert.ok(move('p', { after: id('b') }))
  assert.ok(move('i', { after: id('h1') }))
  assert.ok(move('b', { after: id('h1') }))
})

test('блок с условием переносится, копируется и уходит вместе с ним', () => {
  const mod = parseModule('a.tsx', `export function A({ user, rows }) {
  const admin = useAdmin()
  return (
    <main>
      <h1>Hi</h1>
      {admin && <Button>Export</Button>}
      {user ? (
        <Card />
      ) : (
        <Empty />
      )}
      {rows.length ? <Table /> : null}
      {rows.map((r) => <i key={r}>{r}</i>)}
      {render(<b />)}
      <p>End</p>
    </main>
  )
}`)
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  const edit = (type, tag, more) => render(mod, [{ type, id: id(tag), name: 'x', ...more }])
  assert.deepEqual([...mod.elements.values()].filter((e) => e.list).map((e) => [e.tag, e.moves]), [['h1', true], ['Button', true], ['Card', true], ['Empty', true], ['Table', true], ['i', false], ['b', false], ['p', true]])
  assert.match(edit('move', 'Button', { place: { after: id('p') } }).code, /<h1>Hi<\/h1>\n {6}\{user \? [^]*<p>End<\/p>\n {6}\{admin && <Button>Export<\/Button>\}\n {4}<\/main>/)
  assert.match(edit('move', 'Empty', { place: { before: id('h1') } }).code, /<main>\n {6}\{user \? \(\n {8}<Card \/>\n {6}\) : \(\n {8}<Empty \/>\n {6}\)\}\n {6}<h1>/)
  assert.match(edit('duplicate', 'Button').code, /(\{admin && <Button>Export<\/Button>\}\n {6}){2}\{user/)
  assert.match(edit('remove', 'Button').code, /<\/h1>\n {6}\{user/)
  assert.match(edit('remove', 'Table').code, /\)\}\n {6}\{rows\.map/)
  // The other way of the condition stays.
  assert.match(edit('remove', 'Card').code, /\{user \? null : \(\n {8}<Empty \/>/)
  assert.match(edit('remove', 'Empty').code, /<Card \/>\n {6}\) : null\}/)
  assert.throws(() => edit('remove', 'i'), /повторяется/)
  assert.throws(() => edit('move', 'b', { place: { before: id('h1') } }), /собирается в коде/)
})

test('рядом с единственной кнопкой в свойстве встаёт вторая, и её можно унести или убрать', () => {
  const mod = parseModule('a.tsx', `export function A({ can, rows }) {
  return (
    <Shell
      title="Hi"
      actions={<Button>New</Button>}
      extra={can && <Link>More</Link>}
      icon={can ? <Sun /> : <Moon />}
      cell={(x) => <i>{x}</i>}
    >
      <p>End</p>
      <Row side={<b>1</b>}>{rows.map((r) => <Item key={r} tail={<u>{r}</u>} />)}</Row>
    </Shell>
  )
}`)
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  const edit = (type, tag, more) => render(mod, [{ type, id: id(tag), name: 'x', ...more }]).code
  const moves = (tag) => mod.elements.get(id(tag)).moves
  assert.deepEqual(['Button', 'Link', 'Sun', 'Moon', 'i', 'b', 'u', 'Shell'].map(moves), [true, true, true, true, true, true, true, false])
  const text = '<Button>\n  Old\n</Button>'
  assert.match(edit('insert', 'p', { place: { after: id('Button') }, code: text, needs: [] }), /title="Hi"\n {6}actions=\{\n {8}<>\n {10}<Button>New<\/Button>\n {10}<Button>\n {12}Old\n {10}<\/Button>\n {8}<\/>\n {6}\}\n {6}extra/)
  assert.match(edit('move', 'p', { place: { before: id('Link') } }), /extra=\{\n {8}<>\n {10}<p>End<\/p>\n {10}\{can && <Link>More<\/Link>\}\n {8}<\/>\n {6}\}\n[^]*>\n {6}<Row/)
  assert.match(edit('duplicate', 'b'), /<Row side=\{\n {8}<>\n {10}<b>1<\/b>\n {10}<b>1<\/b>\n {8}<\/>\n {6}\}>/)
  assert.match(edit('move', 'Button', { place: { after: id('p') } }), /title="Hi"\n {6}extra[^]*<p>End<\/p>\n {6}<Button>New<\/Button>\n/)
  assert.match(edit('move', 'Link', { place: { into: id('Shell') } }), /<\/Row>\n {6}\{can && <Link>More<\/Link>\}\n {4}<\/Shell>/)
  assert.doesNotMatch(edit('remove', 'Link'), /extra/)
  assert.match(edit('remove', 'Sun'), /icon=\{can \? null : <Moon \/>\}/)
  assert.match(edit('wrap', 'Button', { classes: 'flex' }), /actions=\{<div className="flex"><Button>New<\/Button><\/div>\}/)
  assert.equal(edit('move', 'Button', { place: { after: id('Button') } }), mod.code)
  assert.throws(() => edit('move', 'u', { place: { after: id('p') } }), /r/)
})

test('блок, который код делает в одном месте, а показывает в другом, можно убрать, скопировать и поставить рядом ещё один', () => {
  const mod = parseModule('a.tsx', `const link = (row) => <Link to={row.id} />

export function A({ rows, can }) {
  let actions = null
  if (can) actions = <Button>New</Button>
  const icon = <Sun />
  const columns = [
    { title: "On", render: (row) => (row.on ? <On /> : <Off row={row} />) },
    {
      title: "Name",
      render: (row) => (
        <b>
          {row.name}
        </b>
      ),
    },
    { title: "End", render(row) { return <i>{row.end}</i> } },
  ]
  return (
    <Shell actions={actions} icon={icon} tabs={[{ key: "a", children: <p>One</p> }]}>
      <h1>Hi</h1>
      <Table columns={columns} />
      {rows.map((row) => <Item key={row.id} />)}
    </Shell>
  )
}`)
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  const edit = (type, tag, more) => render(mod, [{ type, id: id(tag), name: 'x', ...more }]).code
  const about = (tag) => ['moves', 'alone'].map((name) => Boolean(mod.elements.get(id(tag))[name]))
  for (const tag of ['Link', 'Button', 'Sun', 'On', 'Off', 'b', 'i', 'p']) assert.deepEqual(about(tag), [true, true], tag)
  assert.deepEqual([about('Shell'), about('h1'), about('Item')], [[false, false], [true, false], [false, false]])
  assert.notEqual(mod.elements.get(id('b')).list, mod.elements.get(id('i')).list)

  assert.match(edit('remove', 'Button'), /if \(can\) actions = null\n/)
  assert.match(edit('remove', 'Off'), /render: \(row\) => \(row\.on \? <On \/> : null\) \}/)
  assert.match(edit('remove', 'b'), /title: "Name",\n {6}render: \(row\) => null,\n/)
  assert.match(edit('remove', 'i'), /render\(row\) \{ return null \}/)
  assert.match(edit('remove', 'p'), /children: null \}/)
  assert.match(edit('remove', 'Link'), /^const link = \(row\) => null\n/)

  assert.match(edit('duplicate', 'Sun'), /const icon = \(\n {4}<>\n {6}<Sun \/>\n {6}<Sun \/>\n {4}<\/>\n {2}\)\n/)
  assert.match(edit('duplicate', 'b'), /render: \(row\) => \(\n {8}<>\n( {10}<b>\n {12}\{row\.name\}\n {10}<\/b>\n){2} {8}<\/>\n {6}\),/)
  // What decides between two blocks is a part of both of them.
  assert.match(edit('duplicate', 'On'), /<>\n( {8}\{row\.on \? <On \/> : <Off row=\{row\} \/>\}\n){2} {6}<\/>/)
  assert.match(edit('insert', 'h1', { place: { before: id('Button') }, code: '<u />', needs: [] }), /actions = \(\n {4}<>\n {6}<u \/>\n {6}<Button>New<\/Button>\n {4}<\/>\n {2}\)\n/)
  assert.match(edit('move', 'h1', { place: { after: id('p') } }), /children: \(\n {6}<>\n {8}<p>One<\/p>\n {8}<h1>Hi<\/h1>\n {6}<\/>\n {4}\) \}/)

  assert.match(edit('move', 'Sun', { place: { before: id('h1') } }), /const icon = null\n[^]*\n {6}<Sun \/>\n {6}<h1>/)
  // Whoever may not see it here would see it there.
  assert.throws(() => edit('move', 'Button', { place: { before: id('h1') } }), /виден не всегда/)
  assert.throws(() => edit('move', 'b', { place: { before: id('h1') } }), /данные, которых здесь нет/)
})

test('страницу сайта, основу компонента и строку списка со своего места не убрать', () => {
  const mod = parseModule('a.tsx', `const routes = [{ path: "/", element: <Home /> }, { path: "/b", Component: () => <Second /> }, { errorElement: <Oops /> }]
const site = <Site />
const withFrame = (Page) => (props) => <Frame><Page {...props} /></Frame>
const show = (Page) => { return <Page /> }

export class Old extends Component {
  render() {
    return <old-one />
  }
}

export const Inner = memo(() => <inner-one />)

export default (props) => <main>
  <Route path="/c" element={<Third />} render={() => <Fourth />} />
  <Route path="/d"><Fifth /></Route>
  <Switcher element={<Sixth />} aside={<Seventh />} />
</main>`)
  const about = Object.fromEntries([...mod.elements.values()].map((e) => [e.tag, [e.moves, Boolean(e.page)]]))
  assert.deepEqual(about, {
    Home: [false, false], Second: [false, false], Oops: [false, false], Site: [false, false], Frame: [false, false], Page: [false, false],
    'old-one': [false, false], 'inner-one': [false, false], main: [false, false], Route: [true, false],
    Third: [false, true], Fourth: [false, false], Fifth: [false, true], Switcher: [true, false], Sixth: [false, true], Seventh: [true, false],
  })
})

test('известно, в чём открываются страницы сайта и что держит весь сайт', () => {
  const held = (file, code) => [...parseModule(file, code).elements.values()].filter((e) => e.pages).map((e) => e.tag).join(' ')
  const routes = (from) => `import { Outlet, Route, Routes } from "${from}"
const App = () => <div><Top /><section><Routes><Route path="/" element={<Home />} /></Routes></section><Bottom /></div>`
  assert.equal(held('App.tsx', routes('react-router')), 'div section Routes')
  // The same name of another package is a block like any other.
  assert.equal(held('App.tsx', routes('./ours')), '')
  assert.equal(held('Shell.tsx', `import { Outlet } from "react-router"\nexport const Shell = () => <Layout><Menu /><main>{ready && <Outlet />}</main></Layout>`), 'Layout main Outlet')

  assert.equal(held('main.tsx', 'createRoot(at).render(<StrictMode><Theme><App /></Theme></StrictMode>)'), 'StrictMode Theme App')
  assert.equal(held('main.tsx', 'hydrateRoot(at, <StrictMode><App /><Toaster /></StrictMode>)'), 'StrictMode App')
  // Where the page is written right there, only what holds it all has to stay.
  assert.equal(held('main.tsx', 'createRoot(at).render(<main><Hero /></main>)'), 'main')
  assert.equal(held('card.tsx', 'const Card = () => { modal.render(<p>Готово</p>); return <i /> }'), '')

  assert.equal(held('App.vue', '<template><div><Top /><main><RouterView /></main></div></template>'), 'div main RouterView')
  assert.equal(held('src/layouts/default.vue', '<template><div><slot /></div></template>'), 'div slot')
  assert.equal(held('src/Card.vue', '<template><div><slot /></div></template>'), '')
  // What goes to a slot with a name is a part of the page, and not all of it.
  assert.equal(held('src/layouts/default.vue', '<template><div><main><slot name="default" /></main><footer><slot name="foot" /></footer></div></template>'), 'div main slot')

  // Next.js gives the pages to its layouts as `children`. Other components of the file take blocks like any other does.
  const layout = `const Row = ({ children }) => <p>{children}</p>
export default function Root({ children }: { children: React.ReactNode }) { return <html><body><Row>Меню</Row><main>{children}</main></body></html> }`
  assert.equal(held('src/app/layout.tsx', layout), 'html body main')
  assert.equal(held('src/app/(shop)/cart/template.tsx', layout), 'html body main')
  assert.equal(held('src/shell/layout.tsx', layout), '')
  assert.equal(held('pages/_app.tsx', 'export default function App({ Component, pageProps }) { return <Theme><Top /><Component {...pageProps} /></Theme> }'), 'Theme Component')
  assert.equal(held('src/Poly.tsx', 'export const Poly = ({ as: Component }) => <b><Component /></b>'), '')

  // Those that are there by the page that is open, whatever words that goes by. Other conditions are about the person, or about what has been loaded.
  const byPage = (file, code) => [...parseModule(file, code).elements.values()].filter((e) => e.byPage).map((e) => e.tag).join(' ')
  const app = (body) => `import { Outlet, useLocation } from 'react-router-dom'\nexport function App() { const { pathname } = useLocation(); const isBare = pathname.startsWith('/in'); ${body} }`
  assert.equal(byPage('src/App.tsx', app(`return <div>{pathname === '/' && <Sale><b /></Sale>}{user && <Me />}{isBare ? <Mini /> : <><Top /><i /></>}<Outlet /></div>`)), 'Sale Mini Top i')
  assert.equal(byPage('src/App.tsx', app('if (isBare) return <Outlet />; return <div><Top /><Outlet /></div>')), 'Outlet div')
  assert.equal(byPage('src/App.tsx', app('if (isLoading) return <Spinner />; return <div><Top /><Outlet /></div>')), '')
  assert.equal(byPage('src/App.tsx', app("switch (pathname) { case '/a': return <Top />; default: return <Mini /> }")), 'Top Mini')
  const odd = "<script setup>\nconst isOdd = computed(() => useRoute().path === '/odd')\n</script>\n"
  assert.equal(byPage('App.vue', `${odd}<template><Top v-if="isOdd" /><Mini v-else /><RouterView /><template v-if="$route.meta.sale"><i /><b><u /></b></template><Me v-if="user" /></template>`), 'Top Mini template i b')

  // The component is known too: its place for the pages may stand in no block at all.
  const frames = (file, code) => [...parseModule(file, code).components.values()].filter((c) => c.frame).map((c) => c.name).join(' ')
  assert.equal(frames('src/app/layout.tsx', layout), 'Root')
  assert.equal(frames('src/app/shop/layout.tsx', 'export default ({ children }) => children'), '')
  assert.equal(frames('src/app/shop/layout.tsx', 'export default function Shop({ children }) { return <><Tabs />{children}</> }'), 'Shop')
  assert.equal(frames('App.vue', '<template><Top /><RouterView /></template>'), 'App')
  assert.equal(frames('main.tsx', 'createRoot(at).render(<App />)'), '')
})

test('в другом файле блок сохраняет всё, что значили его имена', async () => {
  const { p } = project({
    'src/Home.tsx': `import * as React from "react"
import { Plus } from "./icons"
import { useCart } from "./cart"
import { price } from "./money"
import type { Row } from "./types"
import { Part as SidePart, type Kind } from "./Side"

export type Mode = "a"

export function Home() {
  const { rows } = useCart()
  return (
    <main>
      <section>
        <Tile icon={Plus} look={{ Plus }} plus={rows[0].Plus}>{price(100)}</Tile>
        <SidePart kind={"x" as Kind} mode={"a" as Mode} />
        <React.Fragment>{(rows as Row[]).length}</React.Fragment>
      </section>
      <h1>Hi</h1>
    </main>
  )
}

export const Tile = (props) => <b {...props} />
`,
    'src/Side.tsx': `import React from "react"
import { useCart } from "./other"
import { Plus } from "./math"

export type Kind = "x"
export function Part() { return <i /> }
export function Side() {
  const all = useCart().map((x) => x.price)
  return (
    <aside>
      <p>{Plus(1, 2)}</p>
    </aside>
  )
}
`,
    'src/icons.tsx': 'export const Plus = () => <svg />\n',
    'src/types.ts': 'export type Row = {}\n',
  })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  await stage(p, { type: 'move', id: id('section'), place: { after: id('p') } })
  const side = (await p.output()).find((o) => o.file === 'src/Side.tsx').after
  assert.equal(side, `import React from "react"
import { useCart as useUiCart } from "./cart"
import { Tile } from "./Home"
import type { Mode } from "./Home"
import { Plus as UiPlus } from "./icons"
import { price } from "./money"
import { useCart } from "./other"
import { Plus } from "./math"
import type { Row } from "./types"

export type Kind = "x"
export function Part() { return <i /> }
export function Side() {
  const { rows } = useUiCart()
  const all = useCart().map((x) => x.price)
  return (
    <aside>
      <p>{Plus(1, 2)}</p>
      <section>
        <Tile icon={UiPlus} look={{ Plus: UiPlus }} plus={rows[0].Plus}>{price(100)}</Tile>
        <Part kind={"x" as Kind} mode={"a" as Mode} />
        <React.Fragment>{(rows as Row[]).length}</React.Fragment>
      </section>
    </aside>
  )
}
`)
})

test('первые импорты файла встают по порядку, а типы React известны и без импорта', async () => {
  const { p } = project({
    'src/Home.tsx': `import { Go } from "./go"
import { cn } from "@/lib/cn"
import { Link } from "react-router"

export function Home() {
  return (
    <main>
      <Link to="/" className={cn("p-4")}><Go /></Link>
      <button onClick={(event: React.MouseEvent) => event.preventDefault()}>Go</button>
    </main>
  )
}
`,
    'src/Side.tsx': 'export const Side = () => <aside><p>x</p></aside>\n',
    'src/Bar.tsx': 'import * as React from "react"\n\nexport const Bar = () => <nav><b>x</b></nav>\n',
  })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  await stage(p, { type: 'move', id: id('Link'), place: { after: id('p') } })
  assert.match(p.current('src/Side.tsx'), /^import \{ Link \} from "react-router"\nimport \{ cn \} from "@\/lib\/cn"\nimport \{ Go \} from ".\/go"\n\nexport const Side/)
  await stage(p, { type: 'move', id: id('button'), place: { after: id('b') } })
  assert.match(p.current('src/Bar.tsx'), /^import \* as React from "react"\n\nexport const Bar = .*React\.MouseEvent/)
})

test('несколько блоков с данными вставляются подряд, и не один раз', async () => {
  const page = (more = '') => `export function Home({ user, rows }) {
  const title = user.name + "!"
  return (
    <main>
      <h1>{title}</h1>
      <p>{user.name}</p>${more}
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <b>{row.name}</b>
            <i>{row.price}</i>
          </li>
        ))}
      </ul>
    </main>
  )
}
`
  const { root, p } = project({ 'src/Home.tsx': page() })
  let model = await p.model()
  const id = (tag) => Object.values(model.elements).find((e) => e.tag === tag).id
  const paste = async (place, clip) => {
    const { select } = await p.track(() => p.paste(place, clip, 'copy'))
    model = await p.model()
    return select
  }
  p.copy([id('h1'), id('p')], 'one')
  const last = await paste({ after: id('ul') }, 'one')
  await paste({ after: last }, 'one')
  assert.match(p.current('src/Home.tsx'), /<\/ul>\n(?: {6}<h1>\{title\}<\/h1>\n {6}<p>\{user\.name\}<\/p>\n){2} {4}<\/main>/)
  p.copy([id('b'), id('i')], 'two')
  const inner = await paste({ after: id('i') }, 'two')
  await paste({ after: inner }, 'two')
  assert.equal(p.current('src/Home.tsx').match(/<b>\{row\.name\}<\/b>\n {12}<i>/g).length, 3)
  await assert.rejects(paste({ after: last }, 'two'), /показывает данные, которых здесь нет/)
  // Somebody changes the file after that, and the places in it are others.
  for (const [tags, more, place, wanted] of [
    [['h1', 'p'], '\n      <hr />\n      <s>new</s>', { after: 's' }, /<s>new<\/s>\n {6}<h1>\{title\}<\/h1>\n {6}<p>\{user\.name\}<\/p>\n {6}<ul>/],
    [['b', 'i'], '\n      <em>new</em>', { before: 'b' }, /<li key=\{row\.id\}>\n(?: {12}<b>\{row\.name\}<\/b>\n {12}<i>\{row\.price\}<\/i>\n){2}/],
  ]) {
    p.edits = []
    model = await p.model()
    p.copy(tags.map((tag) => id(tag)), more)
    fs.writeFileSync(path.join(root, 'src/Home.tsx'), page(more))
    model = await p.model()
    const [[where, tag]] = Object.entries(place)
    await paste({ [where]: id(tag) }, more)
    assert.match(p.current('src/Home.tsx'), wanted)
  }
})

test('условие остаётся на месте, когда на другой странице о нём не знают', async () => {
  const { p } = project({
    'src/Home.tsx': 'import { Button } from "./ui"\n\nexport function Home({ admin }) {\n  return (\n    <main>\n      <h1>Hi</h1>\n      {admin && <Button>Go</Button>}\n    </main>\n  )\n}\n',
    'src/Side.tsx': 'export function Side() {\n  return (\n    <aside>\n      <p>x</p>\n    </aside>\n  )\n}\n',
    'src/Bar.tsx': 'export function Bar({ admin }) {\n  return (\n    <nav>\n      <b>x</b>\n    </nav>\n  )\n}\n',
    'src/ui.tsx': 'export const Button = (props) => <button {...props} />\n',
  })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  const out = async (file) => (await p.output()).find((o) => o.file === file)?.after
  p.copy([id('Button')], 'one')
  assert.equal((await p.track(() => p.paste({ after: id('p') }, 'one', 'copy'))).left, 'admin')
  assert.match(await out('src/Side.tsx'), /<p>x<\/p>\n {6}<Button>Go<\/Button>/)
  // At home the condition is known, and it comes along.
  assert.equal((await p.track(() => p.paste({ before: id('h1') }, 'one', 'copy'))).left, undefined)
  assert.match(await out('src/Home.tsx'), /<main>\n {6}\{admin && <Button>Go<\/Button>\}\n {6}<h1>/)
  // A move never opens to everyone what only some may see.
  await assert.rejects(stage(p, { type: 'move', id: id('Button'), place: { after: id('p') } }), /данные, которых здесь нет/)
})

test('состояние остаётся в своём компоненте, а общее для всех есть и в другом', async () => {
  const { p } = project({
    'src/Page.tsx': `import { useRef } from "react"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useDisclosure, useIsMobile, useMenu, useUser } from "./hooks"
import { useCart } from "./store"

export function Page() {
  const { t } = useTranslation()
  const { isOpen, onOpen } = useDisclosure()
  const { show } = useMenu()
  const isMobile = useIsMobile()
  const user = useUser()
  const box = useRef(null)
  const { register } = useForm()
  const rows = useCart()
  return (
    <main>
      <a onClick={onOpen}>1</a>
      <b onClick={show}>1</b>
      <i ref={box}>1</i>
      <u {...register("x")}>1</u>
      <h1>{t("hi")}</h1>
      <h2>{isMobile ? 1 : 2}</h2>
      <h3>{user.name}</h3>
      <h4>{rows.length}</h4>
    </main>
  )
}

export function Header() {
  const { isOpen, onOpen } = useDisclosure()
  return (
    <header>
      <p>x</p>
    </header>
  )
}
`,
    'src/Side.tsx': 'export function Side() {\n  return (\n    <aside>\n      <s>x</s>\n    </aside>\n  )\n}\n',
    'src/hooks.ts': `import * as React from "react"
import { useContext, useEffect, useState as useKept } from "react"
const User = React.createContext(null)
export function useDisclosure() {
  const [isOpen, setOpen] = useKept(false)
  const onOpen = () => setOpen(true)
  return { isOpen, onOpen }
}
export const useMenu = () => {
  const menu = useDisclosure()
  return React.useMemo(() => ({ show: menu.onOpen }), [menu])
}
export function useIsMobile() {
  const [is, setIs] = React.useState<boolean | undefined>(undefined)
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)")
    query.addEventListener("change", () => setIs(query.matches))
  }, [])
  return !!is
}
export const useUser = () => useContext(User)
`,
    'src/store.ts': 'import { create } from "zustand"\nexport const useCart = create((set) => ({ rows: [], add: () => set({}) }))\n',
  })
  const { elements } = await p.model()
  const id = (tag) => Object.values(elements).find((e) => e.tag === tag).id
  for (const place of [{ after: id('p') }, { after: id('s') }]) {
    for (const tag of ['a', 'b', 'i', 'u']) await assert.rejects(stage(p, { type: 'move', id: id(tag), place }), /связан с тем, что стоит рядом/)
    for (const tag of ['h1', 'h2', 'h3', 'h4']) await stage(p, { type: 'duplicate', id: id(tag) })
    for (const tag of ['h1', 'h2', 'h3', 'h4']) await stage(p, { type: 'move', id: Object.values((await p.model()).elements).findLast((e) => e.tag === tag && e.owner.endsWith('#Page')).id, place })
  }
  for (const [file, from] of [['src/Page.tsx', 'export function Header'], ['src/Side.tsx', 'export function Side']]) {
    const code = p.current(file)
    for (const line of ['const { t } = useTranslation()', 'const isMobile = useIsMobile()', 'const user = useUser()', 'const rows = useCart()']) assert.ok(code.slice(code.indexOf(from)).includes(line), `${file}: ${line}`)
  }
})

test('в другую ветку условия блок тоже не переносится', () => {
  const mod = parseModule('a.tsx', `export function A({ user }) {
  return <main>{user ? <section><p>{user.name}</p></section> : <aside><b>Hi</b></aside>}</main>
}`)
  const id = (tag) => [...mod.elements.values()].find((e) => e.tag === tag).id
  assert.throws(() => play(mod, { type: 'move', uid: '1', id: id('p'), place: { after: id('b') }, name: 'x' }), /виден не всегда/)
})

test('компонент знает, показывает ли он вложенное', () => {
  const mod = parseModule('a.tsx', `
export function Card(props) { return <div {...props} /> }
export function Input({ label, ...props }) { return <label>{label}<input {...props} /></label> }
export function Check(props) { return <Root {...props}><Icon /></Root> }
export function Row({ children }) { return <div>{children}</div> }
export function Page() { return <main /> }`)
  assert.deepEqual([...mod.components.values()].map((c) => [c.name, c.takesChildren]), [['Card', true], ['Input', false], ['Check', false], ['Row', true], ['Page', false]])
})

test('вариант от Claude начинается со страницы без другого варианта', async () => {
  const { p } = project(files)
  const h1 = Object.values((await p.model()).elements).find((e) => e.tag === 'h1').id
  await stage(p, { type: 'text', id: h1, index: 0, value: 'Hi' })
  const before = p.drafted()[0].code
  await p.track(() => p.stagePatches([{ file: 'src/Home.tsx', before, after: before.replace('text-xl', 'text-5xl') }, { file: 'src/New.tsx', before: null, after: 'export const New = () => <b>N</b>\n' }], 'first', 'T'))
  assert.match(p.drafted()[0].code, /text-5xl/)
  const base = p.as({ ...p.state(), edits: p.edits.filter((e) => e.pair !== 'first') })
  assert.deepEqual(base.drafted(), [{ file: 'src/Home.tsx', code: before }])
  assert.equal(p.edits.length, 3, 'сам проект не меняется')
})

test('после отмены записанного файла не остаётся и папок, которые появились ради него', () => {
  const { root, p } = project({ 'src/Home.tsx': HOME })
  const isThere = (name) => fs.existsSync(path.join(root, name))
  fs.mkdirSync(path.join(root, 'src/empty'))
  const write = (...all) => p.putAll(all.map((file) => ({ file, before: null, after: 'export {}\n' })))
  const undo = (...all) => p.putAll(all.map((file) => ({ file, before: 'export {}\n', after: null })))
  write('src/shared/price/price.ts', 'src/shared/price/index.ts', 'src/empty/one.ts')
  undo('src/shared/price/price.ts', 'src/empty/one.ts')
  assert.deepEqual([isThere('src/shared/price/index.ts'), isThere('src/empty')], [true, true], 'в папке ещё что-то есть, а другую сделал человек')
  undo('src/shared/price/index.ts')
  assert.deepEqual([isThere('src/shared'), isThere('src')], [false, true])
  write('src/shared/price.ts')
  fs.writeFileSync(path.join(root, 'src/shared/mine.ts'), '')
  undo('src/shared/price.ts')
  assert.ok(isThere('src/shared/mine.ts'))
})
