// The sheets that another one takes in, and how the page gets them with the drafts.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { importedAs, withParts } from '../src/parts.js'
import { namedIn } from '../src/sheets.js'
import { open, temp } from './site.js'

const names = (css, isPlain = false) => namedIn(css, isPlain).map(({ name, start, end }) => (assert.equal(css.slice(start, end), name), name))

test('a sheet names those that it takes in with one word or another', () => {
  assert.deepEqual(names("@import './a.css';\n@import url(b.css) screen and (min-width: 1px);\n@import url(\"c d.css\") layer(x) supports(display: grid);", true), ['./a.css', 'b.css', 'c d.css'])
  assert.deepEqual(names("@use 'vars' as *;\n@use './theme' with ($a: 'x', $b: \"y\");\n@forward 'list' hide list-reset;\n@import 'a', \"b\";\n@import (reference) 'c';"), ['vars', './theme', 'list', 'a', 'b', 'c'])
  assert.deepEqual(names("// @use 'no';\n/* @import 'no'; */\n.a { @include meta.load-css('code'); @include round('no'); }\n@media print { @import 'late'; }"), ['code', 'late'])
})

/** A project of sheets, and what a page gets of one of them. */
function project(files) {
  const root = temp('parts')
  const at = (file) => path.join(root, file)
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(at(file)), { recursive: true })
    fs.writeFileSync(at(file), text)
  }
  for (const [file, text] of Object.entries(files)) put(file, text)
  const drafts = new Map()
  const has = (full) => drafts.has(path.relative(root, full))
  const copy = (file) => fs.readFileSync(at(`beside/${file}`), 'utf8')
  const made = (file, more) =>
    withParts(files[file], at(file), { root, dir: at('beside'), isPlain: file.endsWith('.css'), isChanged: has, textOf: (full) => drafts.get(path.relative(root, full)) ?? fs.readFileSync(full, 'utf8'), ...more })
  return { root, at, drafts, copy, made }
}

test('a sheet takes in copies only when one of them has drafts, and calls them as before', () => {
  const site = project({
    'src/main.scss': "@use 'sass:math';\n@use 'abstracts/vars' as *;\n@use './components';\n@import '../node_modules/kit/kit';\n.a { gap: 0 }\n",
    'src/abstracts/_vars.scss': '$gap: 4px;\n',
    'src/components/_index.scss': "@forward 'card';\n",
    'src/components/_card.scss': "@use '../abstracts/vars' as *;\n.card { gap: $gap }\n",
    'node_modules/kit/_kit.scss': '.kit { gap: 0 }\n',
  })
  const parts = ['src/abstracts/_vars.scss', 'src/components/_index.scss', 'src/components/_card.scss']
  const before = site.made('src/main.scss')
  assert.deepEqual([before.code, before.puts, before.parts], [fs.readFileSync(site.at('src/main.scss'), 'utf8'), [], parts.map(site.at)])
  assert.equal(fs.existsSync(site.at('beside')), false)
  site.drafts.set('src/components/_card.scss', "@use '../abstracts/vars' as *;\n.card { gap: 1px }\n")
  const { code, rev } = site.made('src/main.scss')
  // Sass calls what a file holds by the last word of its name.
  assert.equal(code, "@use 'sass:math';\n@use '../beside/src/abstracts/vars' as *;\n@use '../beside/src/components';\n@import '../node_modules/kit/kit';\n.a { gap: 0 }\n")
  // The copies stand to one another as the files do.
  assert.deepEqual(parts.map(site.copy), ['$gap: 4px;\n', "@forward 'card';\n", site.drafts.get('src/components/_card.scss')])
  assert.equal(site.made('src/main.scss').rev, rev)
  site.drafts.set('src/components/_card.scss', '.card { gap: 2px }\n')
  assert.notEqual(site.made('src/main.scss').rev, rev)
  assert.equal(site.copy('src/components/_card.scss'), '.card { gap: 2px }\n')
})

test('a copy finds all that is no copy where it was', () => {
  const site = project({
    'src/site.css': '@import "./css/note.css" screen;\n@import "@/theme.css";\n@import url("https://fonts.example/a.css?a;b");\n',
    'src/css/note.css': '@import "../site.css";\n@import "../../../out/of/it.css";\n.note { background: url(../img/dot.svg), url("a b.png?x#y"), url(/c.png), url(data:image/png;base64,AA), url(#id) }\n',
    'src/theme.css': '@plugin "./mark.js";\n@plugin "typography";\n@source not "../old";\n@source inline("p-4");\n@source "../extra/**/*.html";\n@theme { --a: 1px }\n',
    'src/more.scss': "@use 'shared/foot';\n@use 'css/pics';\n",
    'src/css/_pics.scss': '$dir: "x";\n.a { background: url("./#{$dir}/a.svg"), url($dir), url("img/" + $dir), url(map.get($a, b)) }\n',
    'lib/shared/_foot.scss': '.foot { gap: 0 }\n',
  })
  const more = { aliased: (name) => name.replace(/^@\//, `${site.at('src')}/`), paths: [site.at('lib')], drawing: (full) => (full === site.at('src/css/a b.png?x#y') ? '/a.png?v=1' : null) }
  site.drafts.set('src/theme.css', '@plugin "./mark.js";\n@plugin "typography";\n@source not "../old";\n@source inline("p-4");\n@source "../extra/**/*.html";\n@theme { --a: 2px }\n')
  assert.equal(site.made('src/site.css', more).code, '@import "../beside/src/css/note.css" screen;\n@import "../beside/src/theme.css";\n@import url("https://fonts.example/a.css?a;b");\n')
  assert.equal(site.copy('src/css/note.css'), '@import "../../../src/site.css";\n@import "../../../../out/of/it.css";\n.note { background: url("../../../src/img/dot.svg"), url("/a.png?v=1"), url(/c.png), url(data:image/png;base64,AA), url(#id) }\n')
  assert.equal(site.copy('src/theme.css'), '@plugin "../../src/mark.js";\n@plugin "typography";\n@source not "../../old";\n@source inline("p-4");\n@source "../../extra/**/*.html";\n@theme { --a: 2px }\n')
  site.drafts.set('lib/shared/_foot.scss', '.foot { gap: 1px }\n')
  assert.equal(site.made('src/more.scss', more).code, "@use '../beside/lib/shared/foot';\n@use '../beside/src/css/pics';\n")
  assert.equal(site.copy('src/css/_pics.scss'), '$dir: "x";\n.a { background: url("../../../src/css/#{$dir}/a.svg"), url($dir), url("img/" + $dir), url(map.get($a, b)) }\n')
})

test('a short name for a folder may stand in package.json', () => {
  const root = temp('parts')
  assert.equal(importedAs(root, '#lib/a.css'), null)
  fs.writeFileSync(path.join(root, 'package.json'), '{ "imports": { "#lib": "./src/lib/index.js", "#lib/*": "./src/lib/*", "#way": { "default": "./a.js" } } }')
  assert.deepEqual(['#lib/styles/a.css', '#lib', '#other/a.css', 'lib/a.css'].map((name) => importedAs(root, name)), [path.join(root, 'src/lib/styles/a.css'), null, null, null])
})

test('the page sees a draft in a sheet that another one takes in, and what is on the disk once the draft is gone', async () => {
  const site = await open('', { files: { 'src/site.css': "@import './base.css';\n.a { gap: 1px }\n", 'src/base.css': "@import './deep/more.css';\n.base { gap: 1px }\n", 'src/deep/more.css': '.more { gap: 1px }\n' } })
  try {
    const css = async () => (await (await fetch(`${site.url}/src/site.css?direct`)).text()).replace(/\s+/g, ' ')
    assert.match(await css(), /\.more \{ gap: 1px \} \.base \{ gap: 1px \} \.a \{ gap: 1px \}/)
    const gap = (file, selector, value) => site.call('edit', { edit: { type: 'piece', name: 'x', piece: '', changes: { '/gap': { css: { gap: value }, ways: [{ to: 'rule', file, selector, at: [], nth: 0 }] } } } })
    await gap('src/deep/more.css', '.more', '7px')
    assert.match(await css(), /\.more \{ gap: 7px \} \.base \{ gap: 1px \} \.a \{ gap: 1px \}/)
    await gap('src/base.css', '.base', '8px')
    assert.match(await css(), /\.more \{ gap: 7px \} \.base \{ gap: 8px \} \.a \{ gap: 1px \}/)
    await site.call('clear', {})
    assert.match(await css(), /\.more \{ gap: 1px \} \.base \{ gap: 1px \} \.a \{ gap: 1px \}/)
  } finally {
    await site.close()
  }
})
