import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as ng from '@angular/compiler'
import * as svelte from 'svelte/compiler'
import { readWith as readAngular } from '../src/angularfile.js'
import { saidInTag } from '../src/inline.js'
import { parseModule } from '../src/parse.js'
import { apply } from '../src/render.js'
import { readWith as readSvelte } from '../src/sveltefile.js'

readAngular(ng)
readSvelte(svelte)

const FILES = {
  jsx: ['a.tsx', (style) => `export const A = ({ w, more }) => <p style=${style}>Hi</p>\n`],
  vue: ['a.vue', (style) => `<template>\n  <p ${style}>Hi</p>\n</template>\n`],
  svelte: ['a.svelte', (style) => `<script>\n  let c = 1\n</script>\n\n<p ${style}>Hi</p>\n`],
  astro: ['a.astro', (style) => `---\nconst c = 1\n---\n\n<p ${style}>Hi</p>\n`],
  angular: ['a.component.html', (style) => `<p ${style}>Hi</p>\n`],
}
const open = (lang, style) => {
  const [file, around] = FILES[lang]
  const mod = parseModule(file, around(style))
  const [before, behind] = around('|').split('|')
  return { mod, element: [...mod.elements.values()][0], bare: (code) => code.slice(before.length, -behind.length) }
}
const says = (lang, style) => { const { mod, element } = open(lang, style); return saidInTag(mod, element) }
/** The same style with other lines, as the tag has it afterwards. */
const after = (lang, style, css) => {
  const { mod, element, bare } = open(lang, style)
  return bare(apply(mod, { type: 'inline', uid: 'x', id: element.id, changes: { '/x': { css } } }))
}

test('what a tag says of its look is read by the names of CSS', () => {
  assert.deepEqual(says('jsx', `{{ padding: 8, 'z-index': 2, lineHeight: 1.5, WebkitLineClamp: 2, marginTop: -4, color: w, ...more, '--gap': 3, width: \`10%\` }}`), {
    padding: '8px', 'z-index': '2', 'line-height': '1.5', '-webkit-line-clamp': '2', 'margin-top': '-4px', color: null, '--gap': '3', width: '10%',
  })
  assert.equal(says('jsx', '{more}'), null, 'only the code knows')
  assert.equal([...parseModule('a.jsx', 'export const A = () => <p>Hi</p>').elements.values()].map((element) => saidInTag(null, element))[0], undefined, 'it says nothing')
  assert.deepEqual(says('vue', `style="gap: 1rem; color: red" :style="{ color: c, 'font-size': '12px' }"`), { gap: '1rem', color: null, 'font-size': '12px' })
  assert.equal(says('vue', ':style="[a, { gap: 1 }]"'), null)
  assert.deepEqual(says('svelte', 'style="gap: 1rem"'), { gap: '1rem' })
  assert.equal(says('svelte', 'style="color: {c}; gap: 2px"'), null)
  assert.deepEqual(says('astro', `style={{ display: 'flex' }}`), { display: 'flex' })
  assert.deepEqual(says('angular', 'style="gap: 1rem"'), { gap: '1rem' })
  assert.deepEqual(says('angular', `[ngStyle]="{ 'color': c, gap: '2px' }"`), { color: null, gap: '2px' })
})

test('another look is written the way that the code has it there', () => {
  assert.equal(after('jsx', `{{ display: 'flex', gap: '1rem' }}`, { 'row-gap': '8px', 'column-gap': '8px' }), `{{ display: 'flex', gap: '8px' }}`)
  assert.equal(after('jsx', '{{ gap: 16, opacity: 0.5 }}', { 'row-gap': '8px', 'column-gap': '8px', opacity: '1' }), '{{ gap: 8, opacity: 1 }}')
  assert.equal(after('jsx', '{{ padding: 16 }}', { 'padding-left': '4px' }), `{{ padding: "16px 16px 16px 4px" }}`)
  assert.equal(after('jsx', '{{ padding: 16 }}', { 'font-size': '13px' }), '{{ padding: 16, fontSize: 13 }}')
  assert.equal(after('jsx', `{{ padding: '1em' }}`, { 'font-family': '"Inter", serif', 'font-weight': '600' }), `{{ padding: '1em', fontFamily: '"Inter", serif', fontWeight: 600 }}`)
  assert.equal(after('jsx', `{{ padding: '16px' }}`, { opacity: '0.5', 'font-size': '13px' }), `{{ padding: '16px', opacity: 0.5, fontSize: '13px' }}`)
  assert.equal(after('jsx', `{{ display: 'flex', gap: '1rem' }}`, { 'font-size': '13px' }), `{{ display: 'flex', gap: '1rem', fontSize: '13px' }}`)
  assert.equal(after('jsx', `{{ margin: '0 0 8px', width: '100%', gap: 8 }}`, { 'font-size': '13px' }), `{{ margin: '0 0 8px', width: '100%', gap: 8, fontSize: 13 }}`)
  assert.equal(after('jsx', '{{ ...more }}', { color: 'red' }), '{{ ...more, color: "red" }}')
  assert.equal(after('jsx', '{{}}', { color: 'red' }), '{{ color: "red" }}')
  assert.equal(after('jsx', `{{ display: 'flex' as const, gap: 4 }}`, { display: 'grid' }), `{{ display: 'grid' as const, gap: 4 }}`)
  assert.equal(after('vue', 'style="gap: 1rem"', { color: 'red' }), 'style="gap: 1rem; color: red"')
  assert.equal(after('vue', 'style="color: red !important; gap: 1rem"', { color: 'blue', opacity: '1' }), 'style="color: blue !important; gap: 1rem; opacity: 1"')
  assert.equal(after('vue', 'style="gap: 1rem;"', { color: 'red', 'font-family': '"Inter"' }), `style="gap: 1rem; color: red; font-family: 'Inter';"`)
  assert.equal(after('vue', `:style="{ 'font-size': '12px', color: c }"`, { 'font-size': '14px', 'text-align': 'center' }), `:style="{ 'font-size': '14px', color: c, 'text-align': 'center' }"`)
  assert.equal(after('vue', `:style="{ gap: '4px' }"`, { 'font-family': '"Inter", serif' }), `:style="{ gap: '4px', fontFamily: '\\'Inter\\', serif' }"`)
  assert.equal(after('astro', `style={{ gap: '4px' }}`, { 'row-gap': '8px', 'column-gap': '4px' }), `style={{ gap: '8px 4px' }}`)
  assert.equal(after('angular', `[style]="{ gap: '4px' }"`, { 'font-size': '13px' }), `[style]="{ gap: '4px', fontSize: '13px' }"`)
})

test('the sides of a line are the other way round in a text from the right to the left', () => {
  const { mod, element, bare } = open('jsx', '{{ paddingInlineStart: 30 }}')
  const put = (css) => bare(apply(mod, { type: 'inline', uid: 'x', id: element.id, changes: { '/x': { css, isTurned: true } } }))
  assert.equal(put({ 'padding-right': '50px' }), '{{ paddingInlineStart: 50 }}')
  assert.equal(put({ 'padding-left': '9px' }), '{{ paddingInlineStart: 30, paddingLeft: 9 }}')
})

test('each line of a style that is told line by line stays on a line of its own', () => {
  const many = `{{\n    display: 'flex',\n    gap: 8, // between them\n    padding: 4,\n  }}`
  assert.equal(after('jsx', many, { color: 'red' }), many.replace('padding: 4,', `padding: 4,\n    color: 'red',`))
  assert.equal(after('jsx', many, { 'padding-top': null, 'padding-right': null, 'padding-bottom': null, 'padding-left': null }), many.replace('\n    padding: 4,', ''))
  assert.equal(after('vue', 'style="\n    gap: 8px;\n    color: red;\n  "', { opacity: '0.5' }), 'style="\n    gap: 8px;\n    color: red;\n    opacity: 0.5;\n  "')
})

test('a tag that says nothing of its look gets a style of its own', () => {
  const tag = (lang, css, code) => {
    const [file, around] = FILES[lang]
    const mod = parseModule(file, code ?? around('').replace('<p ', '<p').replace('style=', ''))
    const [element] = mod.elements.values()
    return apply(mod, { type: 'inline', uid: 'x', id: element.id, changes: { '/x': { css } } }).match(/<p[^]*?>(?=Hi)/)[0]
  }
  const css = { 'font-size': '20px', border: '1px solid red', 'font-family': '"Inter", serif' }
  const text = `<p style="font-size: 20px; border: 1px solid red; font-family: 'Inter', serif">`
  assert.equal(tag('jsx', css), `<p style={{ fontSize: 20, border: "1px solid red", fontFamily: "\\"Inter\\", serif" }}>`)
  for (const lang of ['vue', 'svelte', 'astro', 'angular']) assert.deepEqual([lang, tag(lang, css)], [lang, text])
  assert.equal(tag('jsx', { color: 'red' }, `import a from 'a'\nexport const A = () => <p title="x">Hi</p>`), `<p style={{ color: 'red' }} title="x">`)
  // There is nothing to take off, and nobody knows what else comes to it.
  assert.equal(tag('jsx', { color: null }), '<p>')
  assert.throws(() => tag('jsx', { color: 'red' }, 'export const A = (props) => <p {...props}>Hi</p>'), /собирается в коде/)
})

test('remarks and free room between the lines stay where they are', () => {
  const big = { 'font-size': '13px' }
  assert.equal(after('jsx', '{{ gap: 8 /* x */, opacity: 1 }}', { opacity: '0.5' }), '{{ gap: 8 /* x */, opacity: 0.5 }}')
  assert.equal(after('jsx', '{{ gap: 8 /* x */, opacity: 1 }}', { 'row-gap': '4px', 'column-gap': '4px' }), '{{ gap: 4 /* x */, opacity: 1 }}')
  assert.equal(after('jsx', '{{ gap: 8 , opacity: 1 }}', big), '{{ gap: 8 , opacity: 1, fontSize: 13 }}')
  assert.equal(after('jsx', '{{ gap: 8 /* x */ }}', big), '{{ gap: 8 /* x */, fontSize: 13 }}')
  assert.equal(after('jsx', '{{\n  gap: 8 // x\n  , opacity: 1\n}}', big), '{{\n  gap: 8 // x\n  , opacity: 1, fontSize: 13\n}}')
  // A style that only has a remark in it.
  assert.equal(after('jsx', '{{ /* note */ }}', big), '{{ /* note */ fontSize: 13 }}')
  assert.equal(after('jsx', '{{ // note\n}}', big), '{{ // note\nfontSize: 13\n}}')
  assert.equal(after('jsx', '{{\n  // note\n}}', big), '{{\n  // note\n  fontSize: 13\n}}')
})

test('what is not said any more goes, and an empty style goes with its attribute', () => {
  assert.equal(after('jsx', '{{ gap: 8, color: w, order: 1 }}', { order: null }), '{{ gap: 8, color: w }}')
  assert.equal(after('jsx', '{{ gap: 8, color: w, order: 1 }}', { 'row-gap': null, 'column-gap': null }), '{{ color: w, order: 1 }}')
  const { mod, element } = open('vue', 'id="a" style="gap: 8px" class="b"')
  assert.match(apply(mod, { type: 'inline', uid: 'x', id: element.id, changes: { '/gap': { css: { 'row-gap': null, 'column-gap': null } } } }), /<p id="a" class="b">/)
})

test('what only the running page knows is not written over', () => {
  assert.throws(() => after('jsx', '{{ color: w }}', { color: 'red' }), /вычисляется/)
  assert.throws(() => after('jsx', '{{ padding: w }}', { 'padding-left': '4px' }), /вычисляется/)
  assert.throws(() => after('jsx', '{more}', { color: 'red' }), /собирается в коде/)
})
