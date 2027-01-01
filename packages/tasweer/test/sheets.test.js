import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasStyles, ruleAt, rulesIn, setRule, sheetsIn, signed } from '../src/sheets.js'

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

test('only what a component really has for styles counts as one of its sheets', () => {
  const own = '<style lang="scss" scoped>\n.a { gap: 0 }\n</style>\n'
  const had = (file, before) => sheetsIn(file, before + own).map(({ css, start, isPlain }) => [css.trim(), (before + own).slice(start, start + css.length) === css, isPlain])
  const [it] = had('a.vue', '')
  assert.deepEqual(it, ['.a { gap: 0 }', true, false])
  // Styles from another file are in that one.
  for (const before of ['<!-- <style>.b { gap: 0 }</style> -->\n', '<style src="./b.css" />\n', '<style src="./b.css"></style>\n', "<script setup>\nconst html = '<style>.b { gap: 0 }</style>'\n</script>\n", '<script src="./b.js" />\n']) assert.deepEqual(had('a.vue', before), [it], before)
  assert.deepEqual(had('a.vue', '<style data-is="a > b">.b { gap: 0 }</style>\n'), [['.b { gap: 0 }', true, true], it])
  assert.deepEqual(had('a.svelte', '<svelte:head><style>.b { gap: 0 }</style></svelte:head>\n'), [it])
  for (const before of ["---\nconst html = '<style>.b { gap: 0 }</style>'\n---\n", '{/* <style>.b { gap: 0 }</style> */}\n']) assert.deepEqual(had('a.astro', before), [it], before)
  assert.deepEqual(had('a.astro', '<style define:vars={{ a: b > 1 ? {} : 2 }}>.b { gap: 0 }</style>\n'), [['.b { gap: 0 }', true, true], it])
})

test('styles that stand in a template of Angular are its sheets as well, in its own file or between quotes', () => {
  const html = '<style>\n  .pill { gap: 0 }\n</style>\n<!-- <style>.no { gap: 0 }</style> -->\n<a class="pill">Чай</a>\n<style>.more { gap: 0 }</style>\n'
  const of = (file, code) => sheetsIn(file, code).map(({ css, start, quote }) => { assert.equal(code.slice(start, start + css.length), css); return [css.trim(), quote] })
  assert.deepEqual(of('src/app/home.html', html), [['.pill { gap: 0 }', undefined], ['.more { gap: 0 }', undefined]])
  const wide = setRule('src/app/home.html', html, { selector: '.pill', changes: { '/gap': { css: { gap: '8px' } } } })
  assert.equal(wide, html.replace('.pill { gap: 0 }', '.pill { gap: 8px }'))
  assert.equal(setRule('src/app/home.html', html, { made: true, selector: '.pill:hover', after: '.pill', changes: { '/gap': { css: { gap: '8px' } } } }), html.replace('.pill { gap: 0 }\n', '.pill { gap: 0 }\n\n  .pill:hover {\n    gap: 8px;\n  }\n'))

  const code = `@Component({ selector: 'app-home', styles: ['.a { gap: 0 }', '.b { gap: 0 }'], template: \`${html}\` })\nexport class Home {}\n`
  assert.deepEqual(of('src/app/home.ts', code), [['.a { gap: 0 }', "'"], ['.b { gap: 0 }', "'"], ['.pill { gap: 0 }', '`'], ['.more { gap: 0 }', '`']])
  assert.deepEqual([hasStyles('src/app/home.ts', code), hasStyles('src/app/home.ts', code.replace(/<style[^]*<\/style>/, '').replace(/styles: \[.*?\], /, '')), hasStyles('src/app/home.html', '<p>Чай</p>')], [true, false, false])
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

test('a new line stands behind what a mixin brings, and takes its place nowhere else', () => {
  const inner = (rule, css, file = 'a.less') => setRule(file, `.a {\n  ${rule}\n}\n`, { selector: '.a', changes: { '/x': { css } } }).slice(7, -3)
  assert.equal(inner('color: @ink;\n  .round(8px);\n\n  b { gap: 0 }', { 'border-radius': '0px' }), 'color: @ink;\n  .round(8px);\n  border-radius: 0px;\n\n  b { gap: 0 }')
  assert.equal(inner('color: @ink;\n  .round(8px);', { color: null, 'border-radius': '0px' }), '.round(8px);\n  border-radius: 0px;')
  assert.equal(inner('@include round(8px);\n  color: red;', { 'border-radius': '0px' }, 'a.scss'), '@include round(8px);\n  color: red;\n  border-radius: 0px;')
  assert.equal(inner('color: red;\n  @include round(8px);', { color: 'blue' }, 'a.scss'), 'color: blue;\n  @include round(8px);')
  assert.equal(setRule('a.less', '.a { #kit > .round; }\n', { selector: '.a', changes: { '/x': { css: { gap: '0' } } } }), '.a { #kit > .round; gap: 0; }\n')
})

test('it does not matter what all sides had once each of them gets something else', () => {
  const sides = (value) => Object.fromEntries(['top', 'right', 'bottom', 'left'].map((side) => [`padding-${side}`, value]))
  assert.equal(after('padding: var(--box);\n  gap: 0;', sides(null)), 'gap: 0;')
  assert.equal(after('padding: var(--box);\n  gap: 0;', sides('8px')), 'padding: 8px;\n  gap: 0;')
  assert.equal(after('padding: $box * 2;\n  padding-inline: $box;\n  gap: 0;', { ...sides('8px'), 'padding-left': '4px' }), 'padding: 8px 8px 8px 4px;\n  gap: 0;')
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
  assert.equal(after('text-decoration: none;', { 'text-decoration-line': 'underline' }), 'text-decoration: underline;')
  assert.equal(after('color: red;\n  text-decoration: none;', { 'text-decoration-line': null }), 'color: red;')
  assert.equal(after('text-decoration: underline dotted;', { 'text-decoration-line': 'line-through' }), 'text-decoration: line-through dotted;')
  assert.equal(after('place-items: center;', { 'align-items': null }), 'justify-items: center;')
  assert.equal(after('place-items: center;\n  color: red;', { 'align-items': 'start' }), 'place-items: start center;\n  color: red;')
  assert.equal(after('justify-items: center;', { 'align-items': 'start' }), 'place-items: start center;')
  assert.equal(after('align-items: center;', { 'align-items': 'start', 'justify-content': 'end' }), 'align-items: start;\n  justify-content: end;')
  // Фон говорит сразу о цвете и о картинке.
  const back = (color, image) => ({ 'background-color': color, 'background-image': image })
  const dot = 'url(dot.svg) 12px center / 16px no-repeat'
  assert.equal(after(`background: #eef ${dot};`, { 'background-color': null }), `background: ${dot};`)
  assert.equal(after(`background: #eef ${dot};`, { 'background-color': 'red' }), `background: red ${dot};`)
  assert.equal(after(`background: ${dot};`, { 'background-color': 'red' }), `background: ${dot};\n  background-color: red;`)
  assert.equal(after('background: var(--at) url(dot.svg);', { 'background-color': 'red' }), 'background: var(--at) url(dot.svg);\n  background-color: red;')
  assert.equal(after('background: linear-gradient(red, blue);\n  color: red;', { 'background-image': null }), 'color: red;')
  assert.equal(after('background: linear-gradient(red, blue);', back('#fff', null)), 'background-color: #fff;')
  assert.equal(after('background: var(--glow);', back('#fff', null)), 'background: #fff;')
  assert.equal(after('background: linear-gradient(red, blue);\n  background-color: red;', { 'background-color': null }), 'background: linear-gradient(red, blue);')
  assert.equal(after('background: #fff linear-gradient(red, blue);', { 'background-image': null }), 'background: #fff linear-gradient(red, blue);\n  background-image: none;')
  // Одна сторона уходит вместе со всем, что о ней сказано, а остальные остаются.
  const edge = (side, value = null) => Object.fromEntries(['width', 'style', 'color'].map((what) => [`border-${side}-${what}`, value]))
  assert.equal(after('gap: 4px;\n  border-bottom: 1px solid var(--line);', edge('bottom')), 'gap: 4px;')
  assert.equal(after('border: 1px solid red;', edge('left')), 'border: 1px solid red;\n  border-left: none;')
  assert.equal(after('border: 1px solid red;\n  border-left: none;', { 'border-left-width': '2px' }), 'border: 1px solid red;\n  border-left: 2px solid;')
  assert.equal(after('border-top: 1px solid red;\n  border-bottom: 2px solid red;', { 'border-top-width': '3px', 'border-bottom-width': '4px' }), 'border-top: 3px solid red;\n  border-bottom: 4px solid red;')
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

test('a rule about a state says no more of it', () => {
  const change = (code, selector, key, css, util) => setRule('src/a.css', code, { selector, changes: { [key]: { css, util } } })
  const nested = 'ul a {\n  color: red;\n  &:hover {\n    opacity: 1;\n  }\n}\n'
  assert.equal(change(nested, 'ul a:hover', 'hover/color', { color: 'blue' }, 'hover:text-x'), nested.replace('opacity: 1;', 'opacity: 1;\n    color: blue;'))
  assert.equal(change('.a:hover { color: red; }', '.a:hover', 'hover/color', { color: null }, null), '')
  assert.equal(change('.a:hover { @apply bg-card p-4; }', '.a:hover', 'hover/bg', { 'background-color': 'red' }, 'hover:bg-red-500'), '.a:hover { @apply bg-red-500 p-4; }')
  assert.equal(change('.a:focus { color: red; }', '.a:focus', 'focus-visible/color', { color: 'blue' }, 'focus-visible:text-x'), '.a:focus { color: blue; }')
  assert.throws(() => change('.a:hover { color: red; }', '.a:hover', 'active/color', { color: 'blue' }, 'active:text-x'), /нет места/)
  assert.throws(() => change('.a-hover { color: red; }', '.a-hover', 'hover/color', { color: 'blue' }, 'hover:text-x'), /нет места/)
})

test('a rule that says nothing any more goes as a whole', () => {
  const change = (code, selector, css, at) => setRule('src/a.css', code, { selector, at, changes: { '/x': { css } } })
  assert.equal(change('.a { top: 0; }\n\n.b {\n  color: red;\n}\n\n.c { top: 0; }\n', '.b', { color: null }), '.a { top: 0; }\n\n.c { top: 0; }\n')
  assert.equal(change('.b {\n  color: red;\n}\n\n.c { top: 0; }\n', '.b', { color: null }), '.c { top: 0; }\n')
  assert.equal(change('.a {\n  top: 0;\n\n  &:hover {\n    color: red;\n  }\n}\n', '.a:hover', { color: null }), '.a {\n  top: 0;\n}\n')
  assert.equal(change('.a { color: red } .b { top: 0 }', '.a', { color: null }), '.b { top: 0 }')
  // It says something else yet, holds another one, or has a remark about it.
  assert.equal(change('.a { color: red; top: 0; }', '.a', { color: null }), '.a { top: 0; }')
  assert.equal(change('.a {\n  color: red;\n  .b { top: 0; }\n}\n', '.a', { color: null }), '.a {\n  .b { top: 0; }\n}\n')
  assert.equal(change('/* All links. */\n.a {\n  color: red;\n}\n', '.a', { color: null }), '/* All links. */\n.a {\n}\n')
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

test('a new rule for some screens goes to the others that are for them', () => {
  const phone = '@media (max-width: 600px)'
  const add = (code, more) => setRule('a.css', code, { made: true, selector: '.a', at: [phone], changes: { '/gap': { css: { gap: '8px' } } }, ...more })
  const block = `${phone} {\n  .a {\n    gap: 8px;\n  }\n}\n`
  const wide = `.a { gap: 0 }\n\n${phone} {\n  .b { gap: 1px }\n}\n`
  assert.equal(add(wide, { after: '.a' }), wide.replace('1px }\n', '1px }\n\n  .a {\n    gap: 8px;\n  }\n'))
  assert.equal(add(`.a { gap: 0 }\n${phone} { .b { gap: 1px } }\n`, { after: '.a' }), `.a { gap: 0 }\n${phone} { .b { gap: 1px } .a { gap: 8px; } }\n`)
  // Further up it would lose against the rule that it is to win over, and at the end against all that stands behind it.
  assert.equal(add(`${phone} { .b { gap: 1px } }\n.a { gap: 0 }\n`, { after: '.a' }), `${phone} { .b { gap: 1px } }\n.a { gap: 0 }\n\n${block}`)
  assert.equal(add(`${phone} { .b { gap: 1px } }\n.c { gap: 0 }\n`), `${phone} { .b { gap: 1px } }\n.c { gap: 0 }\n\n${block}`)
  assert.equal(add(`.c { gap: 0 }\n${phone} { .b { gap: 1px } }\n`), `.c { gap: 0 }\n${phone} { .b { gap: 1px } .a { gap: 8px; } }\n`)
  // One with another condition around it is another place.
  const printed = `@media print { ${phone} { .b { gap: 1px } } }\n`
  assert.equal(add(printed), `${printed}\n${block}`)
})

test('a rule that another one is to win over goes right before that', () => {
  const phone = '@media (max-width: 600px) {\n  .a { gap: 1px }\n}\n'
  const add = (file, code, more) => setRule(file, code, { made: true, selector: '.a', before: '.a', changes: { '/gap': { css: { gap: '8px' } } }, ...more })
  const made = '.a {\n  gap: 8px;\n}\n\n'
  assert.equal(add('a.css', `.b { gap: 0 }\n\n${phone}`), `.b { gap: 0 }\n\n${made}${phone}`)
  assert.equal(add('a.css', `.b { gap: 0 }\n\n${phone}`, { at: ['@media print'] }), `.b { gap: 0 }\n\n@media print {\n  .a {\n    gap: 8px;\n  }\n}\n\n${phone}`)
  // Where nothing stands before it, its remark still belongs to it, and what is taken in comes first.
  const start = '@import url(http://tea.test/a.css);\n'
  assert.equal(add('a.css', `${start}${phone}`), `${start}${made}${phone}`)
  assert.equal(add('a.scss', `${start}\n/* Phones\n   and such */\n// all of them\n${phone}`), `${start}\n${made}/* Phones\n   and such */\n// all of them\n${phone}`)
  const set = (text) => text.replace(/^(?=.)/gm, '  ')
  assert.equal(add('a.vue', `<p/>\n\n<style>\n${set(`/* Phones */\n${phone}`)}</style>\n`), `<p/>\n\n<style>\n${set(`${made}/* Phones */\n${phone}`)}</style>\n`)
  // Once that one is gone there is nothing left to go before.
  assert.equal(add('a.css', '.b { gap: 0 }\n'), '.b { gap: 0 }\n\n.a {\n  gap: 8px;\n}\n')
})

const NOTE = (styles) => `import { Component } from '@angular/core';

@Component({
  selector: 'app-note',
  template: '<p class="note">Чай</p>',
  styles: ${styles},
})
export class Note {}
`
test('a class of Angular may have its styles in it, between quotes of any kind', () => {
  const [one, list] = [NOTE('`\n    .note { color: red; }\n  `'), NOTE("[\n    '.note { color: red }', // the usual one\n    /* and */ \".note-on::before { content: 'a'; margin: 0 }\",\n  ]")]
  assert.deepEqual([seen('src/note.ts', one), seen('src/note.ts', list)], [[['.note', 'color: red']], [['.note', 'color: red'], ['.note-on::before', "content: 'a'", 'margin: 0']]])
  assert.deepEqual(rulesIn('src/note.ts', list).map(({ line }) => line), [7, 8])
  // Styles that are asked for by a name are none of these, and neither is a file that is no component.
  assert.deepEqual([seen('src/note.ts', NOTE('sheet')), seen('src/note.ts', "export const look = { styles: '.a { color: red }' }")], [[], []])
  assert.throws(() => setRule('src/note.ts', NOTE('sheet'), { made: true, selector: '.a', changes: { '/x': { css: { gap: '1px' } } } }), /больше нет/)
  const blue = (file, code, selector, css = { color: 'blue' }) => setRule(file, code, { selector, changes: { '/x': { css } } })
  assert.equal(blue('src/note.ts', one, '.note'), one.replace('red', 'blue'))
  assert.equal(blue('src/note.ts', list, '.note-on::before', { 'font-family': '"A", \'B\'' }), list.replace('margin: 0', `margin: 0; font-family: \\"A\\", 'B';`))
})

test('a new rule stands in the styles of the file, set in as the others', () => {
  const made = (after) => ({ made: true, selector: '.new', after, changes: { '/color': { css: { color: 'gray' } } } })
  const vue = '<template>\n  <p class="a">x</p>\n</template>\n\n<style scoped>\n.a {\n  color: red;\n}\n</style>\n'
  assert.equal(setRule('a.vue', vue, made()), vue.replace('}\n</style>', '}\n\n.new {\n  color: gray;\n}\n</style>'))
  const svelte = '<p class="a">x</p>\n\n<style>\n  .a {\n    color: red;\n  }\n\n  .b { gap: 0 }\n</style>\n'
  assert.equal(setRule('a.svelte', svelte, made('.a')), svelte.replace('red;\n  }\n', 'red;\n  }\n\n  .new {\n    color: gray;\n  }\n'))
  // Of several sheets it is the one with the rule that it is like.
  const two = '<style>\n.a { color: red }\n</style>\n<style scoped>\n.b { color: red }\n</style>\n'
  assert.equal(setRule('a.vue', two, made('.a')), two.replace('.a { color: red }\n', '.a { color: red }\n\n.new {\n  color: gray;\n}\n'))
  assert.equal(setRule('a.vue', '<style>\n</style>\n', made()), '<style>\n.new {\n  color: gray;\n}\n</style>\n')
  // One that is like another rule has no place without it. The first of all brings the styles along.
  assert.throws(() => setRule('a.vue', '<template>x</template>\n', made('.a')), /больше нет/)
  assert.equal(setRule('a.vue', '<template>x</template>\n', made()), '<template>x</template>\n\n<style scoped>\n.new {\n  color: gray;\n}\n</style>\n')
  const [lines, words] = [NOTE('`\n    .note {\n      color: red;\n    }\n  `'), NOTE("'.note { color: red }'")]
  assert.equal(setRule('src/note.ts', lines, made()), lines.replace('red;\n    }\n', 'red;\n    }\n\n    .new {\n      color: gray;\n    }\n'))
  assert.equal(setRule('src/note.ts', words, made()), words.replace('red }', 'red } .new { color: gray; }'))
})

test('the same words in two sheets of one file are two rules', () => {
  const pair = `${NOTE("'.box { color: red }'")}\n${NOTE("'.top { gap: 0 } .box { color: red }'").replace('class Note', 'class Other')}`
  assert.deepEqual(rulesIn('src/pair.ts', pair).map(({ sheet, selectors }) => [sheet, ...selectors]), [[0, '.box'], [1, '.top'], [1, '.box']])
  const gray = { made: true, selector: '.top', changes: { '/color': { css: { color: 'gray' } } } }
  // One that only the second has is none of the first.
  const first = setRule('src/pair.ts', pair, { ...gray, sheet: 0 })
  assert.equal(first, pair.replace("red }'", "red } .top { color: gray; }'"))
  assert.equal(setRule('src/pair.ts', first, { ...gray, sheet: 0, changes: { '/color': { css: { color: 'black' } } } }), first.replace('gray', 'black'))
  assert.equal(setRule('src/pair.ts', pair, { ...gray, sheet: 1 }), pair.replace('gap: 0 }', 'gap: 0; color: gray; }'))
  const after = { ...gray, selector: '.new', after: '.box' }
  assert.equal(setRule('src/pair.ts', pair, { ...after, sheet: 1 }), pair.replace("gap: 0 } .box { color: red }'", "gap: 0 } .box { color: red } .new { color: gray; }'"))
  assert.equal(setRule('src/pair.ts', pair, { ...after, sheet: 0 }), pair.replace("'.box { color: red }'", "'.box { color: red } .new { color: gray; }'"))
  assert.throws(() => setRule('src/pair.ts', pair, { ...after, sheet: 2 }), /больше нет/)
})

test('a value from the code between the words of a sheet is only a value', () => {
  const code = NOTE('`\n    .note { color: ${TONE}; gap: 0 }\n    .note-${KIND} { margin: 0 }\n  `')
  assert.deepEqual(seen('src/note.ts', code), [['.note', 'color: ${TONE}', 'gap: 0'], ['.note-${KIND}', 'margin: 0']])
  assert.equal(setRule('src/note.ts', code, { selector: '.note', changes: { '/gap': { css: { gap: '4px' } } } }), code.replace('gap: 0', 'gap: 4px'))
})

test('a sheet says at its end which file it was, as long as nobody is in the middle of writing it', () => {
  assert.equal(signed('src/a b/it\'s.css', '.a { color: red }\n'), '.a { color: red }\n\ntasweer-sheet { --tasweer-file: "src/a%20b/it%27s.css"; }\n')
  for (const css of ['', '$gap: 4px;\n', '.a { color: red', '.a { color: red }\n/* and', '.a { color: red }\n.b']) assert.equal(signed('src/a.scss', css), css)
  assert.equal(signed('src/note.ts', NOTE("['.a { color: red }', '$gap: 4px']")), NOTE(`['.a { color: red } tasweer-sheet { --tasweer-file: "src/note.ts"; }', '$gap: 4px']`))
  // A file may have several of them, also with the same words.
  assert.equal(signed('src/note.ts', NOTE("['$gap: 4px', `.a { color: red } // last`]")), NOTE('[\'$gap: 4px\', `.a { color: red } // last\ntasweer-sheet { --tasweer-file: "src/note.ts?index=1"; }`]'))
  assert.equal(signed('src/note.ts', NOTE('".a { color: red }"')), NOTE(`".a { color: red } tasweer-sheet { --tasweer-file: 'src/note.ts'; }"`))
  // Names between braces open nothing, and a line that nobody has ended gets its end.
  const SIGN = 'tasweer-sheet { --tasweer-file: "src/a.scss"; }'
  for (const css of ['.a-#{$b} { margin: #{$gap}; }', '@media #{$phone} { .a { gap: 0; } }', '.@{kit}-a { gap: 0 }']) assert.equal(signed('src/a.scss', css), `${css}\n${SIGN}\n`)
  assert.equal(signed('src/a.scss', '.a { gap: 0 }\n@include b // last'), `.a { gap: 0 }\n@include b // last\n;\n${SIGN}\n`)
  assert.equal(signed('src/a.sass', '.a\n  gap: 0'), '.a\n  gap: 0\ntasweer-sheet\n  --tasweer-file: "src/a.sass"\n')
  assert.equal(signed('src/_a.sass', '$gap: 0\n=b\n  gap: 0\n'), '$gap: 0\n=b\n  gap: 0\n')
  // Sass wants all lines of a file to be set in by the same sign.
  assert.equal(signed('src/a.sass', '.a\n\tgap: 0\n'), '.a\n\tgap: 0\n\ntasweer-sheet\n\t--tasweer-file: "src/a.sass"\n')
  assert.equal(signed('src/a.sass', '.a\n  gap: 0\n\t\n.b\n'), '.a\n  gap: 0\n\t\n.b\n\ntasweer-sheet\n  --tasweer-file: "src/a.sass"\n')
})

test('where others have not said which file they were, a sheet also says where it begins', () => {
  const [others, sheet] = [`tasweer-others { --tasweer-file: ""; }`, `tasweer-sheet { --tasweer-file: "src/a.css"; }`]
  assert.equal(signed('src/a.css', '@charset "utf-8";\n@import "x.css";\n@layer a, b;\n/* { */\n@media print { .a { gap: 0 } }\n', true), `@charset "utf-8";\n@import "x.css";\n@layer a, b;\n/* { */\n${others} @media print { .a { gap: 0 } }\n\n${sheet}\n`)
  // In a CSS module every rule has to be about a class.
  assert.equal(signed('src/a.module.css', '.a { gap: 0 }\n', true), `.${others} .a { gap: 0 }\n\n.${sheet.replace('a.css', 'a.module.css')}\n`)
  assert.equal(signed('src/a.module.css', '@value gap: 4px;\n', true), '@value gap: 4px;\n')
  // The brackets of a list may begin a line, and no rule can stand between them.
  assert.equal(signed('src/a.module.sass', '@use "x"\n$a: (\n  b: 0\n)\n.a\n  gap: 0\n', true), '@use "x"\n$a: (\n  b: 0\n)\n.tasweer-others\n  --tasweer-file: ""\n.a\n  gap: 0\n\n.tasweer-sheet\n  --tasweer-file: "src/a.module.sass"\n')
})

test('rules before those that a sheet takes from another one have a sign of their own', () => {
  const SIGN = 'tasweer-sheet { --tasweer-file: "src/a.scss"; }'
  const end = `\n${SIGN}\n`
  assert.equal(signed('src/a.scss', "@import 'x';\n.a { gap: 0 }\n"), `@import 'x';\n.a { gap: 0 }\n${end}`)
  assert.equal(signed('src/a.scss', ".a { gap: 0 }\n@import 'x';\n@include meta.load-css('y');\n.b { gap: 0 }\n"), `.a { gap: 0 }\n${SIGN} @import 'x';\n${SIGN} @include meta.load-css('y');\n.b { gap: 0 }\n${end}`)
  assert.equal(signed('src/a.scss', ".a {\n  @import 'x';\n}\n"), `.a {\n  ${SIGN} @import 'x';\n}\n${end}`)
})
