import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rulesIn, ruleAt, setRule } from '../src/sheets.js'

const CSS = `:root { --card: 255 255 255; }

/* The .old { rule } is gone. */
@layer components {
  .card {
    @apply rounded-xl border p-4;
  }
}

.tabs .item {
  color: rgb(var(--text));
  padding: 0 11px;
  background: url("data:image/svg+xml;utf8,<svg>{}</svg>") no-repeat;
}
.tabs .item-on, .tabs .thumb { background: rgb(var(--card)); border: 1px solid red }

@media (max-width: 640px) {
  .tabs .item {
    padding-left: 4px;
  }
}
`
const seen = (file, code) => rulesIn(file, code).map(({ selectors, at, says, applies }) => [selectors.join(', '), ...(at.length ? [at.join(' ')] : []), ...says.map(({ name, value }) => `${name}: ${value}`), ...applies.map(({ classes }) => `@${classes}`)])

test('a stylesheet is read rule by rule, whatever stands in its comments and pictures', () => {
  assert.deepEqual(seen('a.css', CSS), [
    [':root', '--card: 255 255 255'],
    ['.card', '@rounded-xl border p-4'],
    ['.tabs .item', 'color: rgb(var(--text))', 'padding: 0 11px', 'background: url("data:image/svg+xml;utf8,<svg>{}</svg>") no-repeat'],
    ['.tabs .item-on, .tabs .thumb', 'background: rgb(var(--card))', 'border: 1px solid red'],
    ['.tabs .item', '@media (max-width: 640px)', 'padding-left: 4px'],
  ])
  assert.equal(ruleAt(rulesIn('a.css', CSS), { selector: '.tabs .item', at: ['@media (max-width: 640px)'] }).line, 18)
})

test('rules in rules are told by what they are about', () => {
  const scss = `$gap: 4px;
@mixin round { border-radius: 4px; }
.card { // a card
  color: #{$ink};
  &:hover, &.is-on { color: red; }
  > .title { font: { size: 12px; } margin: 0 !important; }
  &__text { @include round; width: calc(100% - (2 * 4px)); }
  @media print { display: none; }
}
@keyframes in { from { opacity: 0 } to { opacity: 1 } }
`
  assert.deepEqual(seen('a.scss', scss), [
    ['.card', 'color: #{$ink}'],
    ['.card:hover, .card.is-on', 'color: red'],
    ['.card > .title', 'margin: 0'],
    ['.card__text', 'width: calc(100% - (2 * 4px))'],
    ['.card', '@media print', 'display: none'],
  ])
})

test('the styles in the file of a component are read in their places', () => {
  const vue = `<template><a>{{ 1 }}</a></template>\n<style lang="scss" scoped>\n.a { .b { color: red; } }\n</style>\n`
  assert.deepEqual(seen('a.vue', vue), [['.a'], ['.a .b', 'color: red']])
  assert.match(setRule('a.vue', vue, { selector: '.a .b', changes: { '/color': { css: { color: 'blue' } } } }), /\.a \{ \.b \{ color: blue; \} \}/)
})

/** What becomes of one rule. */
const after = (rule, css, util, key = '/x') => setRule('a.css', `.a {\n  ${rule}\n}\n`, { selector: '.a', changes: { [key]: { css, util } } }).slice(7, -3)

test('a line gets another value, and a new one comes where there is none', () => {
  assert.equal(after('color: red;', { color: 'blue' }), 'color: blue;')
  assert.equal(after('color: red !important;', { color: 'blue' }), 'color: blue !important;')
  assert.equal(after('color: red', { 'font-size': '13px' }), 'color: red;\n  font-size: 13px;')
  assert.equal(after('color: red;\n  gap: 4px;', { color: null }), 'gap: 4px;')
  assert.equal(after('background: rgb(var(--a));', { 'background-color': 'rgb(var(--b))' }), 'background: rgb(var(--b));')
  assert.equal(after('background: url(a.png);', { 'background-color': 'red' }), 'background: url(a.png);\n  background-color: red;')
  assert.equal(setRule('a.css', '.a { color: red }', { selector: '.a', changes: { '/w': { css: { width: '4px' } } } }), '.a { color: red; width: 4px; }')
  assert.equal(setRule('a.css', '.a {}\n', { selector: '.a', changes: { '/w': { css: { width: '4px' } } } }), '.a {\n  width: 4px;\n}\n')
})

test('sides are told apart only where they have to be', () => {
  assert.equal(after('padding: 0 11px;', { 'padding-left': '20px', 'padding-right': '20px' }), 'padding: 0 20px;')
  assert.equal(after('padding: 0 11px;', { 'padding-left': '20px' }), 'padding: 0 11px 0 20px;')
  assert.equal(after('padding: 4px;', { 'padding-top': '8px', 'padding-right': '8px', 'padding-bottom': '8px', 'padding-left': '8px' }), 'padding: 8px;')
  assert.equal(after('padding-left: 4px;', { 'padding-left': '8px' }), 'padding-left: 8px;')
  assert.equal(after('padding-inline: 4px;', { 'padding-left': '8px', 'padding-right': '8px' }), 'padding-right: 8px;\n  padding-left: 8px;')
  assert.equal(after('padding: var(--box);', { 'padding-left': '8px' }), 'padding: var(--box);\n  padding-left: 8px;')
  assert.equal(after('color: red;', { 'padding-top': '8px', 'padding-right': '8px', 'padding-bottom': '8px', 'padding-left': '8px' }), 'color: red;\n  padding: 8px;')
  assert.equal(after('gap: 4px;', { 'column-gap': '8px' }), 'gap: 4px 8px;')
  assert.equal(after('border-radius: 4px 4px 0 0;', { 'border-radius': '12px' }), 'border-radius: 12px;')
  assert.equal(after('border-top-left-radius: 4px;\n  color: red;', { 'border-radius': '12px' }), 'border-radius: 12px;\n  color: red;')
})

test('a line around says several things at once', () => {
  const [width, color] = ['width', 'color'].map((what) => (value) => Object.fromEntries(['top', 'right', 'bottom', 'left'].map((side) => [`border-${side}-${what}`, value])))
  assert.equal(after('border: 1px solid rgb(var(--line));', width('2px')), 'border: 2px solid rgb(var(--line));')
  assert.equal(after('border: 1px solid rgb(var(--line));', color('red')), 'border: 1px solid red;')
  assert.equal(after('border: none;', width('1px')), 'border: 1px solid;')
  assert.equal(after('border-bottom: 1px solid red;', { 'border-bottom-width': '3px' }), 'border-bottom: 3px solid red;')
  assert.equal(after('color: red;', width('1px')), 'color: red;\n  border-width: 1px;')
})

test('a rule that is made of classes stays one', () => {
  assert.equal(after('@apply rounded-xl p-4;', { 'border-radius': '8px' }, 'rounded-lg', '/radius'), '@apply rounded-lg p-4;')
  assert.equal(after('@apply rounded-xl p-4;', { 'font-size': '13px' }, 'text-[13px]', '/fontSize'), '@apply rounded-xl p-4 text-[13px];')
  assert.equal(after('@apply rounded-xl;', { 'border-radius': null }, null, '/radius'), '')
  assert.equal(after('@apply rounded-xl;\n  color: red;', { width: '4px' }, 'w-1', '/w'), '@apply rounded-xl;\n  color: red;\n  width: 4px;')
  assert.equal(after('@apply p-4 hover:bg-card;', { 'background-color': 'red' }, 'hover:bg-red-500', 'hover/bg'), '@apply p-4 hover:bg-red-500;')
  assert.throws(() => after('color: red;', { color: 'blue' }, 'hover:text-x', 'hover/color'), /нет места/)
})

test('a new rule comes after the one that it is like', () => {
  const made = { made: true, selector: '.tabs .item-off', after: '.tabs .item', changes: { '/color': { css: { color: 'gray' } } } }
  const first = '.tabs .item {\n  color: red;\n}\n\n.b { color: red; }\n'
  const next = setRule('a.css', first, made)
  assert.equal(next, '.tabs .item {\n  color: red;\n}\n\n.tabs .item-off {\n  color: gray;\n}\n\n.b { color: red; }\n')
  // Once it is there, the same change goes into it.
  assert.equal(setRule('a.css', next, { ...made, changes: { '/color': { css: { color: 'black' } } } }), next.replace('gray', 'black'))
  assert.equal(setRule('a.css', '.b {\n    color: red;\n}', { ...made, at: ['@media print'], selector: '.c, .d' }), '.b {\n    color: red;\n}\n\n@media print {\n    .c,\n    .d {\n        color: gray;\n    }\n}\n')
  assert.equal(setRule('a.css', '', made), '.tabs .item-off {\n  color: gray;\n}\n')
  assert.throws(() => setRule('a.css', first, { ...made, made: false }), /больше нет/)
})
