import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as compiler from 'svelte/compiler'
import { looksOf, parseModule } from '../src/parse.js'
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
