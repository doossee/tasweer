import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasStyles, ruleAt, ruleFor, rulesIn, setRule, sheetsIn, signed, takesFrom, toldIn, wordsIn } from '../src/sheets.js'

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

test('each name of a list stands beside each of the others', () => {
  const names = (scss) => rulesIn('a.scss', scss).at(-1).selectors
  assert.deepEqual(names('.a, .b { & + & { gap: 0 } }'), ['.a + .a', '.a + .b', '.b + .a', '.b + .b'])
  assert.deepEqual(names('.a, .b { .c, &:hover { gap: 0 } }'), ['.a .c', '.b .c', '.a:hover', '.b:hover'])
  assert.deepEqual(names('.a { .b & { gap: 0 } }'), ['.b .a'])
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
  assert.equal(after('padding-inline: 4px;', { 'padding-left': '8px', 'padding-right': '8px' }), 'padding-inline: 8px;')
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
  assert.equal(after('background: #fff linear-gradient(red, blue);', { 'background-image': null }), 'background: #fff;')
  // Цвет встаёт на место картинки, которой больше нет, вместе с тем, как она лежала.
  const plain = back('#fff', 'none')
  assert.equal(after('background: linear-gradient(red, blue);', plain), 'background: #fff;')
  assert.equal(after(`background: ${dot}, linear-gradient(red, blue) center / cover;`, plain), 'background: #fff;')
  assert.equal(after('background: #eef;', plain), 'background: #fff;')
  assert.equal(after('background-image: linear-gradient(red, blue);', plain), 'background-image: none;\n  background-color: #fff;')
  assert.equal(after('background: linear-gradient(red, blue) padding-box;', plain), 'background: linear-gradient(red, blue) padding-box;\n  background-image: none;\n  background-color: #fff;')
  // Строка для старых браузеров уходит вместе с главной.
  assert.equal(after('background: red;\n  background: linear-gradient(red, blue);\n  color: red;', back(null, null)), 'color: red;')
  // Одна сторона уходит вместе со всем, что о ней сказано, а остальные остаются.
  const edge = (side, value = null) => Object.fromEntries(['width', 'style', 'color'].map((what) => [`border-${side}-${what}`, value]))
  assert.equal(after('gap: 4px;\n  border-bottom: 1px solid var(--line);', edge('bottom')), 'gap: 4px;')
  assert.equal(after('border: 1px solid red;', edge('left')), 'border: 1px solid red;\n  border-left: none;')
  assert.equal(after('border: 1px solid red;\n  border-left: none;', { 'border-left-width': '2px' }), 'border: 1px solid red;\n  border-left: 2px solid;')
  assert.equal(after('border-top: 1px solid red;\n  border-bottom: 2px solid red;', { 'border-top-width': '3px', 'border-bottom-width': '4px' }), 'border-top: 3px solid red;\n  border-bottom: 4px solid red;')
  assert.equal(after('color: red;', width('1px')), 'color: red;\n  border-width: 1px;')
})

const SIDES = ['top', 'right', 'bottom', 'left']
const edges = (what, value, sides = SIDES) => Object.fromEntries(sides.map((side) => [`border-${side}-${what}`, value]))
const sides = (box, value, some = SIDES) => Object.fromEntries(some.map((side) => [`${box}-${side}`, value]))

test('a line around loses its colour and stays a line, and nobody guesses at what stands behind a variable', () => {
  assert.equal(after('border: 2px solid red;', edges('color', null)), 'border: 2px solid;')
  assert.equal(after('border: 2px solid red;\n  gap: 0;', edges('width', null)), 'gap: 0;')
  assert.equal(after('border: var(--line);', edges('color', null)), 'border: var(--line);\n  border-color: currentcolor;')
  assert.equal(after('border: var(--line);', edges('color', '#0a1')), 'border: var(--line);\n  border-color: #0a1;')
  assert.equal(after('border: var(--w) solid red;', edges('color', '#0a1')), 'border: var(--w) solid #0a1;')
  assert.equal(after('border: 1px solid var(--c);', edges('color', '#0a1')), 'border: 1px solid #0a1;')
  assert.equal(after('border: $w solid darken($ink, 10%);', edges('width', '2px')), 'border: $w solid darken($ink, 10%);\n  border-width: 2px;')
  assert.equal(after('border: var(--w) solid var(--c);', edges('color', '#0a1')), 'border: var(--w) solid var(--c);\n  border-color: #0a1;')
  assert.equal(after('border: calc(var(--w) * 2) solid var(--c);', edges('width', '2px')), 'border: 2px solid var(--c);')
  // A colour alone draws no line.
  assert.equal(after('border: none;', edges('color', 'red')), 'border: none;\n  border-color: red;')
  assert.equal(after('border: inherit;', edges('width', '2px')), 'border: inherit;\n  border-width: 2px;')
})

test('each side is changed where it is said now', () => {
  assert.equal(after('border: 2px solid red;\n  border-bottom: 4px solid blue;', edges('color', 'green')), 'border: 2px solid green;\n  border-bottom: 4px solid green;')
  assert.equal(after('border-color: red;\n  border: 2px dashed navy;', edges('color', 'green')), 'border-color: red;\n  border: 2px dashed green;')
  assert.equal(after('border: 2px solid red;', edges('color', 'green', ['left'])), 'border: 2px solid red;\n  border-left-color: green;')
  assert.equal(after('border-color: red;\n  border-top: 1px solid navy;', edges('color', 'green', ['left'])), 'border-color: red red red green;\n  border-top: 1px solid navy;')
  assert.equal(after('border-inline: 1px solid red;', edges('width', '3px', ['left', 'right'])), 'border-inline: 3px solid red;')
  assert.equal(after('border-top: 2px solid red;\n  gap: 0;', edges('width', '5px')), 'border-top: 5px solid red;\n  gap: 0;\n  border-right-width: 5px;\n  border-bottom-width: 5px;\n  border-left-width: 5px;')
  assert.equal(after('padding-inline: 4px 8px;\n  padding-block: 2px;', sides('padding', '9px', ['left'])), 'padding-inline: 9px 8px;\n  padding-block: 2px;')
  assert.equal(after('padding-inline: 4px 8px;', sides('padding', null, ['left'])), 'padding-right: 8px;')
  assert.equal(after('padding-inline-start: 30px;', sides('padding', '9px', ['left'])), 'padding-inline-start: 9px;')
  assert.equal(after('padding-inline: var(--x);', sides('padding', '9px', ['left'])), 'padding-inline: var(--x);\n  padding-left: 9px;')
  assert.equal(after('padding-inline: 4px;\n  padding-block: 2px;', sides('padding', '9px')), 'padding: 9px;')
  assert.equal(after('inset-inline: 0;\n  top: 0;', { left: '8px' }), 'inset-inline: 8px 0;\n  top: 0;')
  // What is not said in numbers is not taken apart.
  for (const value of ['inherit', 'unset', '$box * 2', '@box + 4px', 'var(--box)']) assert.equal(after(`padding: ${value};`, sides('padding', '4px', ['left'])), `padding: ${value};\n  padding-left: 4px;`)
})

test('a line that has to win over an important one is important itself', () => {
  const strong = (css, more) => ({ '/x': { css, isImportant: true }, ...more })
  const put = (says, changes) => setRule('a.css', `.a {\n  ${says}\n}\n`, { selector: '.a', changes }).slice(7, -3)
  assert.equal(put('gap: 0;', strong({ color: 'red' })), 'gap: 0;\n  color: red !important;')
  assert.equal(put('color: navy;\n  gap: 0;', strong({ color: 'red' })), 'color: red !important;\n  gap: 0;')
  assert.equal(put('color: navy !important;', strong({ color: 'red' })), 'color: red !important;')
  assert.equal(put('gap: 0;', strong(sides('padding', '9px', ['left', 'right']))), 'gap: 0;\n  padding-right: 9px !important;\n  padding-left: 9px !important;')
  assert.equal(put('gap: 0;', strong(sides('padding', '9px'))), 'gap: 0;\n  padding: 9px !important;')
  assert.equal(put('gap: 0;', strong({ color: 'red' }, { '/y': { css: { opacity: '1' } } })), 'gap: 0;\n  color: red !important;\n  opacity: 1;')
  // A rule that there is none of yet.
  assert.equal(setRule('a.css', '.b { gap: 0 }\n', { selector: '.a', made: true, had: null, changes: strong({ color: 'red' }) }), '.b { gap: 0 }\n\n.a {\n  color: red !important;\n}\n')
})

test('where a text goes from the right to the left its lines begin on the right', () => {
  const turned = (says, css) => setRule('a.css', `.a {\n  ${says}\n}\n`, { selector: '.a', changes: { '/x': { css, isTurned: true } } }).slice(7, -3)
  assert.equal(turned('padding-inline-start: 30px;', sides('padding', '50px', ['right'])), 'padding-inline-start: 50px;')
  assert.equal(turned('padding-inline-start: 30px;', sides('padding', '9px', ['left'])), 'padding-inline-start: 30px;\n  padding-left: 9px;')
  assert.equal(turned('margin-inline: 5px 15px;', sides('margin', '25px', ['left'])), 'margin-inline: 5px 25px;')
  assert.equal(turned('margin-inline: 5px 15px;', sides('margin', null, ['left'])), 'margin-right: 5px;')
  assert.equal(turned('border-inline-start: 4px solid red;', edges('width', '2px', ['right'])), 'border-inline-start: 2px solid red;')
  assert.equal(turned('border-start-start-radius: 4px;', { 'border-top-right-radius': '8px' }), 'border-start-start-radius: 8px;')
  assert.equal(turned('padding: 4px 8px;', sides('padding', '9px', ['left'])), 'padding: 4px 8px 4px 9px;')
  // Another change of the same rule may be for a text that goes the usual way.
  const both = { '/a': { css: { 'margin-left': '1px' } }, '/b': { css: { 'padding-right': '2px' }, isTurned: true } }
  assert.equal(setRule('a.css', '.a { margin-inline: 5px 15px; padding-inline: 5px 15px }', { selector: '.a', changes: both }), '.a { margin-inline: 1px 15px; padding-inline: 2px 15px }')
})

test('what stands after it or is important still says the same thing, and the new value has to win over that', () => {
  assert.equal(after('font-size: 12px;\n  font: bold 18px Arial;', { 'font-size': '30px' }), 'font: bold 18px Arial;\n  font-size: 30px;')
  assert.equal(after('font: bold 18px Arial;\n  font-size: 12px;', { 'font-size': '30px' }), 'font: bold 18px Arial;\n  font-size: 30px;')
  assert.equal(after('color: white;\n  background: url(a.png);', { color: null, 'background-color': 'navy' }), 'background: url(a.png);\n  background-color: navy;')
  assert.equal(after('font: 13px Arial !important;', { 'font-size': '30px' }), 'font: 13px Arial !important;\n  font-size: 30px !important;')
  assert.equal(after('margin-bottom: 4px !important;', sides('margin', '12px', ['top'])), 'margin-bottom: 4px !important;\n  margin-top: 12px;')
  assert.equal(after('margin: 4px;\n  margin-bottom: 4px !important;', sides('margin', '12px', ['bottom'])), 'margin: 4px;\n  margin-bottom: 12px !important;')
  assert.equal(after('margin: 4px !important;', sides('margin', '12px', ['top'])), 'margin: 12px 4px 4px !important;')
  assert.equal(after('margin-bottom: 4px !important;\n  margin: 4px;', sides('margin', '12px')), 'margin: 12px !important;')
  assert.equal(after('inline-size: 4px;', { width: '8px' }), 'inline-size: 8px;')
  assert.equal(after('grid-template-columns: 1fr;\n  grid-template: none / 1fr 1fr;', { 'grid-template-columns': '2fr' }), 'grid-template: none / 1fr 1fr;\n  grid-template-columns: 2fr;')
  assert.equal(after('flex: 1;\n  flex-grow: 3;', { flex: '2 1 auto' }), 'flex: 2 1 auto;')
  assert.equal(after('overflow: hidden;\n  overflow-x: auto;', { overflow: 'visible' }), 'overflow: visible;')
  assert.equal(after('row-gap: 4px;\n  grid-gap: 8px;', { 'column-gap': '12px' }), 'row-gap: 4px;\n  grid-gap: 8px 12px;')
  assert.equal(after('gap: 0;\n  grid-gap: var(--x);', { 'column-gap': '12px' }), 'gap: 0;\n  grid-gap: var(--x);\n  column-gap: 12px;')
  // A remark belongs to the line that it stands behind.
  assert.equal(after('color: red; /* brand */', { gap: '0' }), 'color: red; /* brand */\n  gap: 0;')
  assert.equal(after('color: red /* brand */', { gap: '0' }), 'color: red; /* brand */\n  gap: 0;')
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
  // Others have their look from it.
  assert.equal(setRule('a.scss', '.a {\n  color: red;\n}\n', { selector: '.a', isTaken: true, changes: { '/x': { css: { color: null } } } }), '.a {\n}\n')
})

test('a sheet may take its lines from a rule about a class', () => {
  const takes = (css, isPlain = false) => takesFrom({ css, isPlain }, ['.card'])
  for (const css of ['.b { @extend .card; }', '.b { @extend .c, .card !optional; }', '.b:extend(.card all) {}', '.b { color: red; .card(); }', '.b {\n  // such\n  .card;\n}', '.b { #kit > .card() !important; }', '.b { composes: c card from "./c.module.css"; }']) assert.equal(takes(css), true, css)
  for (const css of ['.card { color: red; }', '.b .card { color: red }', '.b { @extend .cards; }', '.b { composes: my-card; }', '/* @extend .card; */', '.b { &.card { gap: 0 } }']) assert.equal(takes(css), false, css)
  assert.equal(takesFrom({ css: '.b { @extend %card; }', isPlain: false }, ['%card']), true)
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

test('the last line of a sheet ends before a new rule begins', () => {
  const add = (code) => setRule('a.scss', code, { made: true, selector: '.a', changes: { '/gap': { css: { gap: '0' } } } })
  const rule = '\n\n.a {\n  gap: 0;\n}\n'
  assert.equal(add("@use 'x'"), `@use 'x';${rule}`)
  assert.equal(add('.b { top: 0 }\n$a: 1px\n'), `.b { top: 0 }\n$a: 1px;${rule}`)
  assert.equal(add("@import 'x' // all\n"), `@import 'x'; // all${rule}`)
  assert.equal(add("@use 'x';\n// all\n"), `@use 'x';\n// all${rule}`)
  assert.equal(add('.b { top: 0 }\n'), `.b { top: 0 }${rule}`)
})

test('of several rules in the same words a new look goes to one that stands far enough down', () => {
  const nth = (code, after, name = 'color') => ruleFor('a.css', code, { selector: '.a', after }, [name]).nth
  const [own, both] = ['.a { margin: 0 }\n', '.a, .b { color: navy }\n']
  // The first of them would lose, so it is a new one. And one further down is good for it.
  assert.deepEqual([nth(own + both, '.a, .b'), nth(own + both, '.a, .b', 'gap'), nth(both + own, '.a, .b'), nth(own + both + own + own, '.a, .b')], [1, 0, 0, 1])
  assert.deepEqual([nth(own), nth(`${own}.c { color: red }\n`), nth(`${own}.c { gap: 0 }\n`), nth('.b { color: red }\n'), nth(`${own}.c { @apply p-4 }\n`)], [0, 1, 0, 0, 1])
  // One that weighs more wins anyway, one that weighs less never does, and nobody knows that of `:is()`. What is about something else is no rival.
  assert.deepEqual(['h1.a', 'h1', '.b .a', '.b:is(p, #x)', 'h1, .b', '.b::before'].map((one) => nth(`${own}${one} { color: red }\n`)), [0, 0, 0, 1, 1, 0])
  assert.equal(ruleFor('a.css', `${own}.b { color: red }\n`, { selector: '.a' }, ['color'], { isFar: ({ selectors }) => selectors[0] === '.b' }).nth, 0)
  const red = (code, more) => setRule('a.css', code, { made: true, selector: '.a', changes: { '/color': { css: { color: 'red' } } }, ...more })
  assert.equal(red(own + both, { after: '.a, .b', nth: 1, had: null }), `${own}${both}\n.a {\n  color: red;\n}\n`)
  // It stands behind the last one with the words that are told, or behind the very one of them.
  const phone = '@media print { .b { gap: 0 } }\n'
  const made = '\n.a {\n  color: red;\n}\n'
  const all = ['.b { top: 0 }\n', '.b { left: 0 }\n', phone]
  const where = (behind) => red(all.join(''), { after: '.b', had: null, ...(behind && { behind }) })
  assert.equal(where(), all.join('') + made)
  assert.equal(where({ at: [], nth: 0 }), `${all[0]}${made}${all[1]}${phone}`)
  assert.equal(where({ at: [], nth: 1 }), `${all[0]}${all[1]}${made}${phone}`)
  assert.equal(where({ at: ['@media print'], nth: 0 }), all.join('') + made)
  // Somebody may have taken it away since.
  assert.equal(where({ at: [], nth: 5 }), all.join('') + made)
})

test('a new rule can stand in the same layer as the one before it', () => {
  const color = { '/color': { css: { color: 'red' } } }
  const put = (code, more) => {
    const edit = { selector: '.a', after: '.btn', isInside: true, ...more }
    const { nth, rule } = ruleFor('a.css', code, edit, ['color'])
    return setRule('a.css', code, { ...edit, made: true, nth, had: rule && wordsIn(rule), changes: color })
  }
  const [btn, hover] = ['  .btn {\n    gap: 0;\n  }\n', '  .btn:hover {\n    color: navy;\n  }\n']
  const [inLayer, alone] = ['  .a {\n    color: red;\n  }\n', '.a {\n  color: red;\n}\n']
  const parts = (...rules) => `@layer parts {\n${rules.join('\n')}}\n`
  assert.equal(put(parts(btn, hover)), parts(btn, inLayer, hover))
  assert.equal(put(parts(btn, hover), { isInside: undefined }), `${parts(btn, hover)}\n${alone}`)
  // For some windows, and behind a rule that is for some of them itself.
  const phone = '@media (max-width: 600px)'
  const inPhone = (rule) => `  ${phone} {\n${rule.replace(/^(?=.)/gm, '  ')}  }\n`
  assert.equal(put(parts(btn, hover), { at: [phone] }), parts(btn, inPhone(inLayer), hover))
  assert.equal(put(parts(inPhone(btn), hover), { behind: { at: [phone], nth: 0 } }), parts(inPhone(btn), inLayer, hover))
  // A layer inside another one, and one that is for some windows alone: that is no place for all of them.
  assert.equal(put(`@layer all {\n${btn}\n  @layer parts {\n    .btn { gap: 0 }\n  }\n}\n`), `@layer all {\n${btn}\n  @layer parts {\n    .btn { gap: 0 }\n\n    .a {\n      color: red;\n    }\n  }\n}\n`)
  const within = `${phone} {\n  @layer parts {\n    .btn { gap: 0 }\n  }\n}\n`
  assert.equal(put(within, { behind: { at: [phone], nth: 0 } }), `${within}\n${alone}`)
  // One that stands in another layer says nothing for this place, whether it comes before or after it.
  const other = '  .a {\n    gap: 0;\n  }\n'
  assert.equal(put(`${parts(other)}${parts(btn)}`, { isInside: undefined }), `${parts(other)}${parts(btn)}\n${alone}`)
  assert.equal(put(`${alone.replace('red', 'gold')}\n${parts(btn, hover)}`), `${alone.replace('red', 'gold')}\n${parts(btn, inLayer, hover)}`)
  assert.equal(put(parts(btn, other, hover)), parts(btn, other.replace(';\n', ';\n    color: red;\n'), hover))
  // The editor hears of it in the words of the code.
  assert.deepEqual(toldIn('a.css', `${phone} { .a { gap: 0 } @layer all { @layer parts { .a { gap: 0 } } } }`).map(({ at, around, nth }) => [at, around, nth]), [[[phone], undefined, 0], [[phone], [phone, '@layer all', '@layer parts'], 1]])
})

test('a rule is found again after somebody has put another one before it', () => {
  const [one, two] = ['.a { gap: 0 }\n', '.a { gap: 1px }\n']
  const red = (code, more) => setRule('a.css', code, { selector: '.a', changes: { '/color': { css: { color: 'red' } } }, ...more })
  const edit = { nth: 0, had: 'gap: 0' }
  assert.equal(red(one, edit), '.a { gap: 0; color: red; }\n')
  assert.equal(red(two + one, edit), `${two}.a { gap: 0; color: red; }\n`)
  // Nobody can tell two of the same kind apart, or one that says something else now.
  assert.equal(red(two + one + one, edit), `.a { gap: 1px; color: red; }\n${one}${one}`)
  assert.equal(red(two, edit), '.a { gap: 1px; color: red; }\n')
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

test('what the code says between quotes is read as the page has it, and written the other way round', () => {
  const code = NOTE(`['.a\\\\:b { background: url(\\'x.png\\') #fff; }']`)
  const [{ selectors, says }] = rulesIn('src/note.ts', code)
  assert.deepEqual([selectors, says[0].value], [['.a\\:b'], "url('x.png') #fff"])
  const blue = { selector: '.a\\:b', changes: { '/bg': { css: { 'background-color': 'blue' } } } }
  assert.equal(setRule('src/note.ts', code, blue), code.replace("#fff", "blue"))
  const line = NOTE("['.a { border: 1px solid url(\\'x\\'); }']")
  assert.equal(setRule('src/note.ts', NOTE('[`.a { border: 1px solid ${INK}; }`]'), { selector: '.a', changes: { '/x': { css: edges('width', '2px') } } }), NOTE('[`.a { border: 2px solid ${INK}; }`]'))
  assert.equal(setRule('src/note.ts', line, { selector: '.a', changes: { '/x': { css: edges('width', '2px') } } }), line.replace('1px', '2px'))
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
