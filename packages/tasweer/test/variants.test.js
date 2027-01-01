import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as angular from '@angular/compiler'
import * as compiler from 'svelte/compiler'
import { knowTags, readWith as readAngularWith } from '../src/angularfile.js'
import { looksOf, parseModule } from '../src/parse.js'
import { apply } from '../src/render.js'
import { Selectors } from '../src/selectors.js'
import { readWith } from '../src/sveltefile.js'
import { template } from '../src/templates.js'

readWith(compiler)

const beside = parseModule('src/ui/button/variants.ts', `import { tv } from 'tailwind-variants'
export const button = tv({
  base: ["inline-flex", "rounded-md"],
  variants: {
    variant: { plain: "bg-card", bold: "bg-primary" },
    size: { sm: "h-8", md: "h-9" },
    isLink: { true: "underline", false: "" },
  },
  defaultVariants: { variant: "plain", size: "md" },
})
export const box = tv({ base: "flex gap-2" })
export const dot = tv({ base: "rounded-full", variants: { tone: { calm: "bg-muted", loud: "bg-primary" }, size: { sm: "size-1" } } })
`)
/** What the component of a file can look like. */
const looks = (file, code, ...names) => {
  const mod = parseModule(file, code)
  const [component] = mod.components.values()
  return looksOf(mod, component, names.map((local) => ({ local, cva: beside.cvas.get(local) })))
}
const told = (found) => found && [found.id.split('#')[1], found.base?.classes, Object.keys(found.groups), found.defaults]

test('варианты компонента Astro: те, которые он берёт снаружи, даже если по пути меняет', () => {
  const code = `---
import { button } from './variants'
const { variant, size = 'sm', class: className, ...rest } = Astro.props
const shown = rest.href ? null : variant
---
<a class={button({ variant: shown, size, isLink: Boolean(rest.href), class: className })} {...rest}><slot /></a>
`
  assert.deepEqual(told(looks('src/ui/button/Button.astro', code, 'button')), ['button', 'inline-flex rounded-md', ['variant', 'size'], { variant: 'plain', size: 'sm' }])
  assert.deepEqual(told(looks('src/ui/button/Button.astro', code.replace(/\(\{ variant: shown[^)]*\)[^)]*\)/, '(Astro.props)'), 'button'))[2], ['variant', 'size', 'isLink'], 'что из них берётся, не видно')
})

test('компонент, который надевает чужой вид и выбора не даёт, вариантов не имеет', () => {
  const vue = (value) => `<script setup lang="ts">
import { button } from '.'
const props = defineProps<{ isActive?: boolean, size?: 'sm' | 'md', class?: string }>()
</script>

<template>
  <button :class="cn(${value}, props.class)"><slot /></button>
</template>
`
  assert.equal(looks('src/ui/dialog/DialogAction.vue', vue('button()'), 'button'), null)
  assert.equal(looks('src/ui/dialog/DialogAction.vue', vue("button({ variant: 'bold' })"), 'button'), null)
  assert.deepEqual(told(looks('src/ui/pages/PageLink.vue', vue("button({ variant: isActive ? 'bold' : 'plain', size })"), 'button'))[2], ['size'])
})

test('у частей компонента свой вид, а выбирают их все вместе', () => {
  const code = `<script lang="ts">
  import { box, button, dot } from './variants'
  let { variant = 'bold', size = 'md', tone, ...rest } = $props()
</script>

<div class={box()}>
  <button class={button({ variant, size })} {...rest}></button>
  <i class={dot({ tone, size })}></i>
</div>
`
  const found = looks('src/ui/switch/switch.svelte', code, 'box', 'button', 'dot')
  assert.deepEqual(told(found), ['button', 'flex gap-2', ['variant', 'size', 'tone'], { variant: 'bold', size: 'md' }])
  assert.equal(found.groups.tone.loud.target, 'src/ui/button/variants.ts#dot/tone/loud')
})

test('в компонент без места для содержимого ничего не кладут', () => {
  const made = (slot) => template('Field', { ...parseModule('src/ui/Field.astro', `---\nimport Base from 'some-kit/field'\n---\n<Base.Root {...Astro.props}>${slot}</Base.Root>\n`), exports: new Map([['default', 'Field']]) }, null, 'astro').code
  assert.deepEqual([made(''), made('<slot />')], ['<Field />', '<Field>Текст</Field>'])
})

test('новый вариант встаёт и в тип, который называет их все по одному', () => {
  readAngularWith(angular)
  knowTags(new Selectors('/nowhere'))
  const LOOK = `const look = cva('p-1', { variants: { tone: { calm: 'm-1', loud: 'm-2' } } })\n`
  /** Lines of a file that are others once it has one more look, without what they begin with. */
  const added = (file, code, name = 'new', classes = 'm-1') => {
    const all = code.includes('cva(') ? code : code.replace('LOOK', () => LOOK)
    const next = apply(parseModule(file, all), { type: 'variant', cva: `${file}#look`, group: 'tone', name, classes })
    assert.ok(name in parseModule(file, next).cvas.get('look').groups.tone, next)
    const was = all.split('\n')
    return next.split('\n').filter((line) => !was.includes(line)).map((line) => line.trim())
  }
  const OWN = `const look = cva('p-1', { variants: { tone: { calm: 'm-1', loud: 'm-2', new: 'm-1' } } })`
  const card = (type, top = '') => `${top}LOOK\nexport function Card({ tone }: ${type}) {\n  return <p className={look({ tone })}>x</p>\n}\n`
  assert.deepEqual(added('a.tsx', card(`{ tone?: "calm" | "loud" | undefined; on: boolean }`)), [OWN, 'export function Card({ tone }: { tone?: "calm" | "loud" | "new" | undefined; on: boolean }) {'])
  assert.deepEqual(added('a.tsx', card('{ tone?: Tone }', `type Tone = 'calm' | 'loud'\n`)), [`type Tone = 'calm' | 'loud' | 'new'`, OWN])
  assert.deepEqual(added('a.tsx', card('CardProps', `interface CardProps {\n  tone?:\n    | 'calm'\n    | 'loud'\n}\n`)), [`| 'new'`, OWN])
  for (const type of ['VariantProps<typeof look>', '{ tone: string }', `{ tone: 'calm' | 'loud' | (string & {}) }`, `{ tones: 'calm' | 'loud' }`]) assert.deepEqual(added('a.tsx', card(type)), [OWN], type)
  // Another component of the file has a look of its own, with the same names in it.
  assert.deepEqual(added('a.tsx', `${LOOK}const other = cva('p-1', { variants: { tone: { calm: 'm-1', loud: 'm-2' } } })\n${card(`{ tone?: 'calm' | 'loud' }`).replace('LOOK\n', '')}export function Tag({ tone }: { tone?: 'calm' | 'loud'; on: boolean }) {\n  return <p className={other({ tone })}>x</p>\n}\n`),
    [OWN, `export function Card({ tone }: { tone?: 'calm' | 'loud' | 'new' }) {`])
  assert.deepEqual(added('a.vue', '<script setup lang="ts">\nLOOK\ndefineProps({ tone: { type: String as PropType<"calm" | "loud"> } })\n</script>\n\n<template><p :class="look({ tone })">x</p></template>\n'), [OWN, 'defineProps({ tone: { type: String as PropType<"calm" | "loud" | "new"> } })'])
  assert.deepEqual(added('a.svelte', `<script lang="ts">\nLOOK\nlet { tone }: { tone?: 'calm' | 'loud' } = $props()\n</script>\n<p class={look({ tone })}>x</p>\n`), [OWN, `let { tone }: { tone?: 'calm' | 'loud' | 'new' } = $props()`])
  assert.deepEqual(added('a.astro', `---\nLOOK\ninterface Props { tone?: 'calm' | 'loud' }\nconst { tone } = Astro.props\n---\n<p class={look({ tone })}>x</p>\n`), [OWN, `interface Props { tone?: 'calm' | 'loud' | 'new' }`])
  // Angular would show an error in place of the page for a value that its type does not name.
  for (const [settings, input] of [["template: '<p [class]=\"classes()\">x</p>'", `tone = input<'calm' | 'loud'>('calm')`], ["templateUrl: './a.html'", `tone = input.required<'calm' | 'loud'>()`], ["host: { '[class]': 'classes()' }, template: ''", `@Input() tone: 'calm' | 'loud' = 'calm'`]])
    assert.deepEqual(added('a.ts', `LOOK\n@Component({ selector: 'app-a', ${settings} })\nexport class A {\n  ${input}\n  classes = computed(() => look({ tone: this.tone() }))\n}\n`), [OWN, input.replace(`'loud'`, `'loud' | 'new'`)])
  // It is written like the others: in quotes of the same kind, while there is nothing in it that would end them.
  const lines = 'const look = cva("p-1", {\n  variants: {\n    tone: {\n      calm: "m-1",\n    },\n  },\n})\n'
  assert.deepEqual(added('a.ts', lines, 'dark-red', 'm-1'), ['"dark-red": "m-1",'])
  assert.deepEqual(added('a.ts', lines, 'new', `content-["x"]`), [`new: 'content-["x"]',`])
  assert.deepEqual(added('a.ts', LOOK, 'dark-red', `content-['x']`), [`const look = cva('p-1', { variants: { tone: { calm: 'm-1', loud: 'm-2', 'dark-red': "content-['x']" } } })`])
})
