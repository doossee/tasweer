// Вид, который код собирает из частей: одни классы стоят всегда, другие зависят от условия.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import * as angular from '@angular/compiler'
import * as svelte from 'svelte/compiler'
import { knowTags, readWith as readAngularWith } from '../src/angularfile.js'
import { detect } from '../src/config.js'
import { fold, output, play } from '../src/draft.js'
import { EditError } from '../src/errors.js'
import { everyClass } from '../src/looks.js'
import { parseModule } from '../src/parse.js'
import { Project } from '../src/project.js'
import { rebase } from '../src/rebase.js'
import { apply } from '../src/render.js'
import { Selectors } from '../src/selectors.js'
import { readWith } from '../src/sveltefile.js'

const moduleOf = (value) => parseModule('Tab.tsx', `export const Tab = () => <i className=${value} />\n`)
const only = (mod) => [...mod.elements.values()][0]
/** The parts of a look the way the editor gets them. */
const partsIn = (mod) => only(mod).className?.parts.map((part) => part.ways?.map((way) => way && way.classes) ?? part.classes) ?? null
const partsOf = (value) => partsIn(moduleOf(value))
const write = (value, edit) => {
  const mod = moduleOf(value)
  return apply(mod, { type: 'class', target: only(mod).id, ...edit }).match(/className=([\s\S]*) \/>/)[1]
}
const change = (value, changes, ...picked) => write(value, { changes, picked })
const TAB = '{`px-3 text-sm ${on ? "bg-primary font-bold" : "text-muted"}`}'

test('части вида читаются во всех привычных записях', () => {
  assert.deepEqual(partsOf('"px-3 text-sm"'), ['px-3 text-sm'])
  assert.deepEqual(partsOf(TAB), ['px-3 text-sm', ['bg-primary font-bold', 'text-muted']])
  assert.deepEqual(partsOf('{cn("p-2", on && "bg-primary", className)}'), ['p-2', ['bg-primary', ''], [null]])
  assert.deepEqual(partsOf('{["p-2", on ? "a" : "b", more].filter(Boolean).join(" ")}'), ['p-2', ['a', 'b'], [null]])
  assert.deepEqual(partsOf('{n > 90 ? "text-ok" : n > 70 ? "text-mid" : undefined}'), [['text-ok', 'text-mid', '']])
  assert.deepEqual(partsOf('{`p-2 ${tone ?? (off ? "text-muted" : "text-main")}`}'), ['p-2', [null, 'text-muted', 'text-main']])
  assert.deepEqual(partsOf('{cn(`p-2 ${on ? "a" : "b"}`, "m-2")}'), ['p-2', ['a', 'b'], 'm-2'])
  assert.deepEqual(partsOf('{(on ? "a" : "b") as string}'), [['a', 'b']])
  assert.deepEqual(partsOf('{"p-2 " + "m-2 " + (on ? "a" : "b") + " text-" + size}'), ['p-2', 'm-2', ['a', 'b'], [null]], 'сумма строк то же, что шаблон')
})

test('в сумме строк правка остаётся в кавычках своей строки', () => {
  const SUM = '{"px-3 text-sm " + "gap-2 " + (on ? "font-bold" : "text-muted")}'
  assert.equal(change(SUM, { '/radius': 'rounded-lg' }, 0), '{"px-3 text-sm rounded-lg " + "gap-2 " + (on ? "font-bold" : "text-muted")}')
  assert.equal(change(SUM, { '/gap': 'gap-4' }, 0), '{"px-3 text-sm " + "gap-4 " + (on ? "font-bold" : "text-muted")}')
  assert.equal(change(SUM, { '/color': 'text-main' }, 1), '{"px-3 text-sm " + "gap-2 " + (on ? "font-bold" : "text-main")}')
  assert.equal(change('{"px-3" + " m-2 " + tone}', { '/m': null }, null), '{"px-3" + " " + tone}', 'слова рядом не слипаются')
  assert.equal(change('{(on ? "p-2" : "p-4") + (off ? " m-1" : "")}', { '/bg': 'bg-card' }, 0, 1), '{"bg-card " + (on ? "p-2" : "p-4") + (off ? " m-1" : "")}')
})

test('классы с кавычками внутри встают между другими, а где это невозможно, код остаётся целым', () => {
  readWith(svelte)
  readAngularWith(angular)
  knowTags(new Selectors('/nowhere'))
  const [ONE, TWO, BOTH] = ["content-['x']", 'content-["x"]', `content-['x"']`]
  const page = (quote) => ['page.ts', `@Component({ selector: 'app-page', template: ${quote}<p CLASS>x</p>${quote} })\nexport class Page {}\n`]
  const tagP = (mod) => [...mod.elements.values()].find((e) => e.tag === 'p')
  /** What stands in place of `was` after an edit that adds such classes, or null when it is refused. */
  const got = ([file, around], was, content) => {
    const code = around.replace('CLASS', () => was)
    const mod = parseModule(file, code)
    const edit = { uid: 'u', type: 'class', target: tagP(mod).id, changes: { '/content': content } }
    let next = null
    try {
      next = output(mod, play(fold(mod, []).draft, edit))
    } catch (error) {
      if (!(error instanceof EditError)) throw error
      return null
    }
    assert.ok(tagP(parseModule(file, next)).className.classes.split(' ').includes(content), next)
    const [head, tail] = around.split('CLASS')
    return next.slice(head.length, -tail.length)
  }
  const jsx = ['Tab.tsx', 'export const Tab = () => <p CLASS>x</p>\n']
  assert.equal(got(jsx, 'className="m-1"', ONE), `className="m-1 ${ONE}"`)
  assert.equal(got(jsx, 'className="m-1"', TWO), `className='m-1 ${TWO}'`)
  assert.equal(got(jsx, 'className="m-1"', BOTH), null, 'у свойства только два вида кавычек')
  assert.equal(got(jsx, 'className={cn("m-1", on)}', BOTH), `className={cn(\`m-1 ${BOTH}\`, on)}`)
  assert.equal(got(jsx, 'className={on}', ONE), null)
  // A sign before a quote is a part of the class in an attribute. In the code it only keeps a string from its end.
  assert.equal(got(jsx, String.raw`className="before:content-['\'']"`, 'p-4'), String.raw`className="before:content-['\''] p-4"`)
  assert.equal(got(jsx, String.raw`className={cn('before:content-[\'x\']', on)}`, 'p-4'), `className={cn("before:content-['x'] p-4", on)}`)
  // A string of a sum gets other quotes as a whole. A template and an attribute have no others.
  assert.equal(got(jsx, `className={'m-1 ' + on}`, ONE), `className={"m-1 ${ONE} " + on}`)
  assert.equal(got(jsx, String.raw`className={'before:content-[\'x\'] ' + on}`, BOTH), `className={\`before:content-['x'] ${BOTH} \` + on}`)
  assert.equal(got(jsx, 'className={`m-1 ${on}`}', ONE), `className={\`m-1 ${ONE} \${on}\`}`)
  assert.equal(got(jsx, 'className={`m-1 ${on}`}', 'content-[`x`]'), null)
  const vue = ['Tab.vue', '<template>\n  <p CLASS>x</p>\n</template>\n']
  assert.equal(got(vue, ':class="`m-1 ${on}`"', TWO), null)
  assert.equal(got(vue, `:class="'m-1'"`, ONE), `:class="\`m-1 ${ONE}\`"`)
  assert.equal(got(vue, `:class="'m-1'"`, TWO), null, 'это кавычки самого свойства')
  assert.equal(got(vue, `:class="{ 'm-1': on }"`, TWO), `class='${TWO}' :class="{ 'm-1': on }"`)
  const kit = ['Tab.svelte', '<p CLASS>x</p>\n']
  assert.equal(got(kit, "class={'m-1'}", BOTH), `class={\`m-1 ${BOTH}\`}`)
  assert.equal(got(kit, 'class="m-1"', TWO), `class='m-1 ${TWO}'`)
  assert.equal(got(kit, 'class="m-1 {on}"', ONE), `class="m-1 ${ONE} {on}"`)
  assert.equal(got(kit, 'class="m-1 {on}"', TWO), null)
  const astro = ['Tab.astro', '<p CLASS>x</p>\n']
  assert.equal(got(astro, 'class={on}', TWO), `class:list={['${TWO}', on]}`)
  assert.equal(got(astro, 'class="m-1"', TWO), `class='m-1 ${TWO}'`)
  assert.equal(got(page('`'), 'class="m-1"', TWO), `class='m-1 ${TWO}'`)
  assert.equal(got(page('`'), `[class]="'m-1'"`, ONE), null, 'такие кавычки стоят вокруг всего шаблона')
  assert.equal(got(page('`'), `[class]="'m-1 ' + on"`, ONE), null)
  assert.equal(got(['page.html', '<p CLASS>x</p>\n'], `[class]="'m-1 ' + on"`, ONE), `[class]="\`m-1 ${ONE} \` + on"`)
  // Here the quotes of the template have a sign before them wherever they come in it, also in the classes that were there.
  assert.equal(got(page('"'), 'class=\\"m-1\\"', 'p-4'), 'class=\\"m-1 p-4\\"')
  assert.equal(got(page('"'), 'class=\\"m-1\\"', TWO), `class='m-1 content-[\\"x\\"]'`)
  assert.equal(got(page("'"), 'class="m-1"', ONE), `class="m-1 content-[\\'x\\']"`)
})

test('в Svelte к списку и к объекту класс добавляется списком, а не строкой', () => {
  readWith(svelte)
  const add = (was, lines = '') => {
    const mod = parseModule('Tab.svelte', `<script>\n  let { on, look } = $props()\n${lines}</script>\n\n<p ${was}>x</p>\n`)
    return apply(mod, { type: 'class', target: only(mod).id, changes: { '/p': 'p-4' } }).match(/<p (.*)>x<\/p>/)[1]
  }
  assert.equal(add("class={{ 'font-bold': on }}"), "class={['p-4', { 'font-bold': on }]}")
  assert.equal(add("class={on ? 'font-bold' : { italic: on }}"), "class={['p-4', on ? 'font-bold' : { italic: on }]}")
  // Nobody can tell from here what the component is given.
  assert.equal(add('class={look}'), "class={['p-4', look]}")
  assert.equal(add('class={all}', '  const all = $derived({ italic: on })\n'), "class={['p-4', all]}")
  assert.equal(add('class={all}', '  const all = $derived(on ? "m-1" : "m-2")\n'), 'class="p-4 {all}"')
  assert.equal(add('class={["m-1", { italic: on }]}'), 'class={["m-1 p-4", { italic: on }]}')
  assert.equal(add('class="{look}"'), 'class="p-4 {look}"')
})

test('класс без кавычек, как бывает в HTML, меняется на месте', () => {
  readWith(svelte)
  readAngularWith(angular)
  for (const [file, head = '', tail = ''] of [['Tab.vue', '<template>', '</template>'], ['Tab.svelte'], ['Tab.astro'], ['tab.html']]) {
    const mod = parseModule(file, `${head}<p class=m-1 id=a>x</p>${tail}\n`)
    const change = (changes) => apply(mod, { type: 'class', target: only(mod).id, changes }).match(/<p (.*)>x<\/p>/)[1]
    assert.deepEqual([change({ '/p': 'p-4' }), change({ '/m': 'm-3' }), change({ '/m': null })], ['class="m-1 p-4" id=a', 'class="m-3" id=a', 'class="" id=a'], file)
  }
})

test('слово, которое продолжается в выражении, ещё не класс', () => {
  assert.deepEqual(partsOf('{`text-${size} px-2 w-${width}`}'), [[null], 'px-2', [null]])
  assert.deepEqual(partsOf('{`tab${on ? " bg-primary" : ""}`}'), ['tab', ['bg-primary', '']])
  assert.deepEqual(partsOf('{`tab${on ? "-on" : ""} p-2`}'), [[null], 'p-2'])
  assert.deepEqual(partsOf('{`${a}${b} p-2`}'), [[null], [null], 'p-2'])
})

test('о виде, который весь приходит из другого места, здесь ничего не известно', () => {
  for (const value of ['{styles.tab}', '{TONES[tone]}', '{look}', '{styles.className.on}', '{props["className"]}', '{`${a} ${b}`}', '{cn(buttonVariants({ variant }), className)}', '{t.tab?.on}']) assert.equal(partsOf(value), null, value)
})

/** A file with a component that has `lines` before its markup, and `top` before itself. */
const fileOf = (value, lines = '', top = '') => parseModule('Tab.tsx', `${top}\nexport function Tab({ on, tone, size }) {\n  ${lines}\n  return <i className=${value} />\n}\n`)
const NAMED = {
  'имя рядом с разметкой': ['{look}', 'const look = `px-3 ${on ? "bg-primary" : "bg-card"}`', '', ['px-3', ['bg-primary', 'bg-card']]],
  'имя в начале файла': ['{cn(BASE, on && ACTIVE)}', '', 'const BASE = "px-3"\nconst ACTIVE = "bg-primary" as const', ['px-3', ['bg-primary', '']]],
  'таблица': ['{`px-3 ${TONES[tone]}`}', '', 'const TONES: Record<string, string> = { ok: "text-ok", bad: "text-bad" }', ['px-3', ['text-ok', 'text-bad']]],
  'строка таблицы по имени': ['{TONES.ok}', '', 'const TONES = { ok: "text-ok", bad: "text-bad" } as const', ['text-ok']],
  'таблица в таблице': ['{THEME[tone].ink}', '', 'const THEME = { light: { ink: "text-dark", bg: "bg-light" }, dark: { ink: "text-light" } }', [['text-dark', 'text-light']]],
  'строка таблицы под своим именем': ['{theme.ink}', 'const theme = on ? THEME.light : THEME.dark', 'const THEME = { light: { ink: "text-dark" }, dark: { ink: "text-light" } }', [['text-dark', 'text-light']]],
  'функция': ['{itemClass(on)}', 'const itemClass = (active) => `px-3 ${active ? "bg-primary" : "bg-card"}`', '', ['px-3', ['bg-primary', 'bg-card']]],
  'функция с несколькими ответами': ['{toneOf(tone)}', '', 'function toneOf(tone) {\n  if (tone === "ok") return "text-ok"\n  switch (tone) {\n    case "bad": return "text-bad"\n    default: return "text-main"\n  }\n}', [['text-ok', 'text-bad', 'text-main']]],
  'функция, которую зовёт библиотека': ['{({ isActive }) => cn("px-3", isActive ? "bg-primary" : "bg-card")}', '', '', ['px-3', ['bg-primary', 'bg-card']]],
}
test('вид читается и там, где он записан под именем', () => {
  for (const [name, [value, lines, top, parts]] of Object.entries(NAMED)) assert.deepEqual(partsIn(fileOf(value, lines, top)), parts, name)
})

test('имя, за которым не одно и то же, остаётся неизвестным', () => {
  const unknown = {
    'меняется по ходу': ['{look}', 'let look = "px-3"\n  if (on) look += " bg-primary"', ''],
    'приходит снаружи': ['{size}', '', 'const size = "px-3"'],
    'нужно и другим файлам': ['{LOOK}', '', 'export const LOOK = "px-3"'],
    'ведёт само к себе': ['{a}', 'const b = on ? a : a\n  const a = b', ''],
    'не из этого файла': ['{TONES[tone]}', '', 'import { TONES } from "./tones"'],
    'в таблице такого нет': ['{TONES.good}', '', 'const TONES = { ok: "text-ok" }'],
  }
  for (const [name, [value, lines, top]] of Object.entries(unknown)) assert.equal(partsIn(fileOf(value, lines, top)), null, name)
})

test('правка идёт туда, где вид записан', () => {
  const codeOf = (name, changes, ...picked) => {
    const [value, lines, top] = NAMED[name]
    const mod = fileOf(value, lines, top)
    return apply(mod, { type: 'class', target: only(mod).id, changes, picked })
  }
  assert.match(codeOf('имя рядом с разметкой', { '/bg': 'bg-muted' }, 1), /const look = `px-3 \$\{on \? "bg-primary" : "bg-muted"\}`/)
  assert.match(codeOf('имя в начале файла', { '/px': 'px-6' }, 0), /const BASE = "px-6"\nconst ACTIVE = "bg-primary" as const/)
  assert.match(codeOf('таблица', { '/color': 'text-new' }, 1), /\{ ok: "text-ok", bad: "text-new" \}/)
  assert.match(codeOf('таблица', { '/weight': 'font-bold' }, 1), /className=\{`px-3 font-bold \$\{TONES\[tone\]\}`\}/)
  assert.match(codeOf('строка таблицы под своим именем', { '/color': 'text-new' }, 1), /dark: \{ ink: "text-new" \}/)
  assert.match(codeOf('функция с несколькими ответами', { '/color': 'text-new' }, 1), /case "bad": return "text-new"/)
  assert.match(codeOf('функция, которую зовёт библиотека', { '/bg': 'bg-new' }, 0), /cn\("px-3", isActive \? "bg-new" : "bg-card"\)/)
})

test('классы, которые приходят вместе с другими свойствами, правятся там, где они', () => {
  const mod = parseModule('Icon.tsx', `const ICON = { size: 16, className: "shrink-0" } as const
const BIG = { className: "size-9" }
const PLAIN = { size: 16 }
export const Icons = ({ on, ...more }) => (
  <p>
    <Bell {...ICON} />
    <Bell {...PLAIN} />
    <Bell {...more} />
    <Bell {...ICON} className="size-6" />
    <Bell className="size-6" {...ICON} />
    <Bell {...(on ? ICON : BIG)} />
  </p>
)`)
  const bells = [...mod.elements.values()].filter((e) => e.tag === 'Bell')
  assert.deepEqual(bells.map((e) => [e.hasClassName, e.className?.classes ?? null]), [[true, 'shrink-0'], [false, null], [false, null], [true, 'size-6'], [true, 'shrink-0'], [true, null]])
  const change = (nth, changes) => apply(mod, { type: 'class', target: bells[nth].id, changes })
  assert.match(change(0, { '/color': 'text-main' }), /className: "shrink-0 text-main" \}/)
  assert.match(change(3, { '/size': 'size-4' }), /\{\.\.\.ICON\} className="size-4"/)
  assert.match(change(1, { '/color': 'text-main' }), /<Bell className="text-main" \{\.\.\.PLAIN\} \/>/)
  // What the place gives is there under its own name alone, and words beside it need both.
  const field = parseModule('Field.tsx', 'export function Field({ className, on }) {\n  const common = { className, on }\n  return <p><Bell {...common} /></p>\n}')
  const [bell] = [...field.elements.values()].filter((e) => e.tag === 'Bell')
  assert.match(apply(field, { type: 'class', target: bell.id, changes: { '/color': 'text-main' } }), /const common = \{ className: `text-main \$\{className \?\? ""\}`, on \}/)
  // The class of one place is not for all that the things in the brackets go to.
  assert.match(apply(mod, { type: 'wear', id: bells[5].id, name: 'icons-bell' }), /<Bell \{\.\.\.\(on \? ICON : BIG\)\} className=\{`icons-bell \$\{\(on \? ICON : BIG\)\.className \?\? ""\}`\} \/>/)
})

test('меняется то состояние, которое на странице', () => {
  assert.equal(change(TAB, { '/bg': 'bg-card' }, 0), '{`px-3 text-sm ${on ? "bg-card font-bold" : "text-muted"}`}')
  assert.equal(change(TAB, { '/color': 'text-main' }, 1), '{`px-3 text-sm ${on ? "bg-primary font-bold" : "text-main"}`}')
  assert.equal(change(TAB, { '/weight': 'font-medium' }, 1), '{`px-3 text-sm ${on ? "bg-primary font-bold" : "text-muted font-medium"}`}', 'в другом состоянии жирность уже своя')
  assert.equal(change(TAB, { '/weight': null }, 0), '{`px-3 text-sm ${on ? "bg-primary" : "text-muted"}`}')
})

test('общее меняется во всех состояниях сразу', () => {
  assert.equal(change(TAB, { '/fontSize': 'text-lg' }, 1), '{`px-3 text-lg ${on ? "bg-primary font-bold" : "text-muted"}`}')
  assert.equal(change(TAB, { '/radius': 'rounded-lg' }, 1), '{`px-3 text-sm rounded-lg ${on ? "bg-primary font-bold" : "text-muted"}`}')
  const card = '{on ? "rounded-xl px-4 border-primary" : "rounded-xl px-4 border-divider"}'
  assert.equal(change(card, { '/px': 'px-6' }, 1), '{on ? "rounded-xl px-6 border-primary" : "rounded-xl px-6 border-divider"}')
  assert.equal(change(card, { '/shadow': 'shadow-md' }, 0), '{on ? "rounded-xl px-4 border-primary shadow-md" : "rounded-xl px-4 border-divider shadow-md"}')
  assert.equal(change(card, { '/px': null, '/pl': 'pl-2', '/pr': 'pr-4' }, 0), '{on ? "rounded-xl pl-2 pr-4 border-primary" : "rounded-xl pl-2 pr-4 border-divider"}')
})

test('состояние без своих слов получает их', () => {
  assert.equal(change('{cn("p-2", on && "bg-primary", className)}', { '/bg': 'bg-card' }, 1, null), '{cn("p-2", on ? "bg-primary" : "bg-card", className)}')
  assert.equal(change('{late ? "text-danger" : undefined}', { '/color': 'text-main' }, 1), '{late ? "text-danger" : "text-main"}')
  assert.equal(change('{late ? "text-danger" : undefined}', { '/weight': 'font-bold' }, 1), '{late ? "text-danger font-bold" : "font-bold"}')
  assert.equal(change('{`tab${on ? " bg-primary" : ""}`}', { '/bg': 'bg-card' }, 1), '{`tab${on ? " bg-primary" : " bg-card"}`}')
  assert.equal(change("{cn('p-2', open && small && 'bg-primary')}", { '/bg': 'bg-card' }, 1), "{cn('p-2', open && small ? 'bg-primary' : 'bg-card')}")
})

test('по просьбе меняется только одно состояние, а другие остаются с тем, что было', () => {
  // The change has been made in all of them already.
  const after = change(TAB, { '/fontSize': 'text-lg' }, 0)
  assert.equal(write(after, { changes: { '/fontSize': 'text-lg' }, picked: [0], alone: 'px-3 text-sm bg-primary font-bold' }), '{`px-3 ${on ? "bg-primary font-bold text-lg" : "text-muted text-sm"}`}')
  assert.equal(write(change(TAB, { '/radius': 'rounded' }, 1), { changes: { '/radius': 'rounded' }, picked: [1], alone: 'px-3 text-sm text-muted' }), '{`px-3 text-sm ${on ? "bg-primary font-bold" : "text-muted rounded"}`}')
  const box = { '/px': null, '/pl': 'pl-1', '/pr': 'pr-2' }
  assert.equal(write(change(TAB, box, 0), { changes: box, picked: [0], alone: 'px-3 text-sm bg-primary font-bold' }), '{`text-sm ${on ? "bg-primary font-bold pl-1 pr-2" : "text-muted px-3"}`}')
  assert.equal(write('{cn("p-2", on && "bg-primary")}', { changes: { '/p': 'p-4' }, picked: [0], alone: 'p-2 bg-primary' }), '{cn(on ? "bg-primary p-4" : "p-2")}')
  assert.throws(() => write('{cn("p-2", tone)}', { changes: { '/p': 'p-4' }, picked: [null], alone: 'p-2' }), /несколько видов/)
})

test('у одинаковых с виду состояний вид остаётся одинаковым', () =>
  assert.equal(change('{a ? "text-danger" : b ? "text-danger" : "text-main"}', { '/color': 'text-warning' }, 0), '{a ? "text-warning" : b ? "text-warning" : "text-main"}'))

test('где постоянных классов нет, для них находится место', () => {
  assert.equal(change('{cn(on && "bg-primary", className)}', { '/p': 'p-3' }, 0, null), '{cn("p-3", on && "bg-primary", className)}')
  assert.equal(change('{`${on ? "bg-primary" : "bg-card"} ${tone}`}', { '/p': 'p-3' }, 0, null), '{`p-3 ${on ? "bg-primary" : "bg-card"} ${tone}`}')
})

test('блок, который носит только то, что ему дали, получает и своё', () => {
  const dressed = (value, args = '{ className }', top = '') => {
    const mod = parseModule('Box.tsx', `${top}export const Box = (${args}) => <i className=${value} />\n`)
    assert.equal(only(mod).className.classes, '', value)
    return apply(mod, { type: 'class', target: only(mod).id, changes: { '/mt': 'mt-4' }, picked: [null] }).match(/className=([\s\S]*) \/>/)[1]
  }
  assert.equal(dressed('{className}'), '{`mt-4 ${className ?? ""}`}')
  assert.equal(dressed('{className}', '{ className = "" }: Props'), '{`mt-4 ${className}`}')
  assert.equal(dressed('{className}', '{ className = size }: Props'), '{`mt-4 ${className ?? ""}`}', 'what stands there may be nothing')
  assert.equal(dressed('{className || undefined}', '{ className = "" }'), '{`mt-4 ${className}`}')
  assert.equal(dressed("{className ?? ''}"), '{`mt-4 ${className ?? ""}`}')
  assert.equal(dressed('{props.className}', 'props'), '{`mt-4 ${props.className ?? ""}`}')
  assert.equal(dressed('{bodyClass}', '{ bodyClass }', "import a from 'a'\n"), "{`mt-4 ${bodyClass ?? ''}`}")
  assert.equal(dressed('{className}', '{ className }', "import { cn } from '@/lib/utils'\n"), "{cn('mt-4', className)}")
  assert.equal(dressed('{className || undefined}', '{ className }', 'import clsx from "clsx"\n'), '{clsx("mt-4", className || undefined)}')
  assert.deepEqual(partsOf('{className}'), [[null]], 'there may be classes on the page that only the copies know')
})

test('остальная запись остаётся как была', () => {
  assert.equal(change('{`flex\n  gap-2 ${on ? "p-2" : "p-4"}\n  items-center`}', { '/items': null }, 0), '{`flex\n  gap-2 ${on ? "p-2" : "p-4"}`}')
  assert.equal(change('{`${on ? "p-2" : "p-4"} flex ${tone}`}', { '/display': null }, 0, null), '{`${on ? "p-2" : "p-4"} ${tone}`}')
  assert.equal(change('"a  b"', { '/bg': null }), '"a  b"')
})

test('без ответа страницы состояние не угадывается', () => {
  assert.throws(() => change(TAB, { '/color': 'text-main' }, null), /несколько видов/)
  assert.equal(change(TAB, { '/fontSize': 'text-lg' }, null), '{`px-3 text-lg ${on ? "bg-primary font-bold" : "text-muted"}`}', 'а общему оно не нужно')
  assert.throws(() => change('{`p-2 ${tone ?? "text-main"}`}', { '/color': 'text-danger' }, 0), /несколько видов/, 'на странице то, что пришло из другого места')
})

const PAGE = `export function Tabs({ list, now }) {
  return (
    <div>
      {list.map((one) => (
        <a key={one} className={\`px-3 \${one === now ? "bg-primary px-3" : "text-muted"}\`}>{one}</a>
      ))}
      <button className={\`rounded px-4 \${now ? "bg-primary" : ""}\`}>Go</button>
      <button className="rounded px-4">Stop</button>
    </div>
  )
}
`
const project = (more) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tsv-looks-'))
  const files = { 'src/Tabs.tsx': PAGE, 'src/components/ui/button.tsx': 'export const Button = ({ className, children }) => <button className={cn("px-2", className)}>{children}</button>\n', ...more }
  for (const [file, code] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  return new Project({ root, resolve: async () => null, options: detect(root) })
}
const idOf = (model, tag, nth = 0) => Object.values(model.elements).filter((e) => e.file === 'src/Tabs.tsx' && e.tag === tag)[nth].id

test('правки одного состояния складываются, а разных идут по очереди', async () => {
  const p = project()
  const id = idOf(await p.model(), 'a')
  const stage = (picked, changes) => p.track(() => p.stage({ type: 'class', target: id, picked: [picked], changes }))
  await stage(0, { '/bg': 'bg-card' })
  await stage(0, { '/weight': 'font-bold' })
  assert.deepEqual(p.edits.map((e) => [e.changes, e.was]), [[{ '/bg': 'bg-card', '/weight': 'font-bold' }, 'px-3 bg-primary px-3']])
  await stage(1, { '/color': 'text-main' })
  await stage(0, { '/radius': 'rounded' })
  await stage(1, { '/radius': 'rounded-lg' })
  await stage(0, { '/radius': 'rounded-xl' })
  assert.equal(p.edits.length, 5)
  assert.match((await p.output())[0].after, /className=\{`px-3 font-bold rounded-xl \$\{one === now \? "bg-card px-3" : "text-main"\}`\}/)
  while (p.edits.length) p.unstage(p.edits.at(-1).uid)
  assert.deepEqual(await p.output(), [])
})

test('правка для всех состояний становится правкой одного, а другое в ней остаётся', async () => {
  const p = project()
  const id = idOf(await p.model(), 'a')
  const stage = (changes, alone) => p.track(() => p.stage({ type: 'class', target: id, picked: [1], changes, ...(alone && { alone }) }))
  await stage({ '/radius': 'rounded' })
  await stage({ '/shadow': 'shadow' })
  await stage({ '/radius': 'rounded-xl' })
  await stage({ '/radius': 'rounded-xl' }, p.edits[0].was)
  assert.deepEqual(p.edits.map((e) => [e.changes, e.was]), [[{ '/shadow': 'shadow' }, 'px-3 text-muted'], [{ '/radius': 'rounded-xl' }, 'px-3 text-muted']])
  assert.match((await p.output())[0].after, /`px-3 shadow \$\{one === now \? "bg-primary px-3" : "text-muted rounded-xl"\}`/)
})

test('если вид у нескольких блоков один, об этом сказано', async () => {
  const p = project({ 'src/Tabs.tsx': 'const LOOK = "px-3"\nexport const Tabs = () => <div><a className={LOOK} /><b className={cn(LOOK, "m-1")} /><i className="px-3" /></div>\n' })
  const { elements } = await p.model()
  const change = (tag, changes) => p.track(() => p.stage({ type: 'class', target: idOf({ elements }, tag), changes }))
  assert.deepEqual((await change('a', { '/px': 'px-6' })).shared, { uses: 2, was: null })
  assert.equal((await change('b', { '/m': 'm-2' })).shared, undefined)
  assert.equal((await change('i', { '/px': 'px-4' })).shared, undefined)
  assert.match((await p.output())[0].after, /LOOK = "px-6"[\s\S]*cn\(LOOK, "m-2"\)[\s\S]*className="px-4"/)
})

test('кнопку с несколькими видами не предлагают заменить на готовую', async () => {
  const { custom, elements } = await project().model()
  assert.deepEqual(custom.map((c) => c.id), [idOf({ elements }, 'button', 1)])
  assert.deepEqual(elements[idOf({ elements }, 'button')].className.parts, ['rounded px-4', ['bg-primary', '']])
  assert.equal(elements[idOf({ elements }, 'button', 1)].className.parts, undefined)
})

test('кнопку, которая выглядит как слова или картинка, не предлагают заменить на готовую', async () => {
  const page = `export const Tabs = () => <><button className="text-primary hover:underline">All</button><button className="cursor-pointer border-0 bg-transparent p-0"><img src="a.png" /></button><button className="h-8 text-sm">Next</button><button>Go</button></>\n`
  const { custom, elements } = await project({ 'src/Tabs.tsx': page }).model()
  assert.deepEqual(custom.map((c) => c.id), [idOf({ elements }, 'button', 2), idOf({ elements }, 'button', 3)])
})

test('кнопку, которая открывает окно, предлагают заменить на готовую, а ссылку с видом кнопки нет', async () => {
  const page = 'export const Tabs = () => <><DialogTrigger asChild><button className="px-4">Open</button></DialogTrigger><Button asChild><a className="bg-x px-4">Go</a></Button></>\n'
  const dialog = 'export const DialogTrigger = (props) => <Primitive.Trigger {...props} />\n'
  const { custom, elements, components } = await project({ 'src/Tabs.tsx': page, 'src/components/ui/dialog.tsx': dialog }).model()
  assert.deepEqual(custom.map((c) => c.id), [idOf({ elements }, 'button')])
  // Whoever clicks there means the button too.
  assert.deepEqual(['DialogTrigger', 'Button'].map((tag) => elements[idOf({ elements }, tag)].bare), [true, undefined])
  assert.equal(elements[Object.values(components).find(({ name }) => name === 'DialogTrigger').hands].tag, 'Primitive.Trigger')
})

test('правка состояния ждёт, если состояний в коде стало другое число', () => {
  const before = parseModule('Tabs.tsx', PAGE)
  const target = [...before.elements.values()].find((e) => e.tag === 'a').id
  const after = (from, to) => rebase([{ type: 'class', target, picked: [1], changes: { '/color': 'text-main' }, rev: 'a' }], before, parseModule('Tabs.tsx', PAGE.replace(from, to)))
  assert.equal(after('Stop', 'Wait').filter(Boolean).length, 1)
  assert.deepEqual(after('import', 'import').map(Boolean), [true])
  // The line of the element itself has to stay as it was for its address to hold, so the look comes from a change around it.
  const other = parseModule('Tabs.tsx', PAGE)
  other.elements.get(target).className.parts.push({ ways: [null] })
  assert.deepEqual(rebase([{ type: 'class', target, picked: [1], changes: {}, rev: 'a' }], before, other), [null])
})

test('стили нужны всем состояниям, а не только тому, что на экране', () =>
  assert.deepEqual(everyClass(only(moduleOf(TAB)).className), ['px-3', 'text-sm', 'bg-primary', 'font-bold', 'text-muted']))
