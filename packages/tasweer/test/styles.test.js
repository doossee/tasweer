import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { forPage } from '../src/next/marks.js'
import { readCss, tailwindOf, withDrafts } from '../src/styles.js'

const STYLES = '@tailwind base;\n@tailwind utilities;\n'

/** A project with a Tailwind 3 that only says what it was asked for. */
function project(config, version = '3.4.17') {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-styles-')))
  const write = (file, code) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), code)
  }
  write('package.json', '{}')
  write('tailwind.config.js', `module.exports = ${config}`)
  write('node_modules/tailwindcss/package.json', JSON.stringify({ name: 'tailwindcss', version, main: 'index.js' }))
  write('node_modules/tailwindcss/index.js', 'module.exports = (config) => config')
  write('node_modules/tailwindcss/loadConfig.js', 'module.exports = (file) => require(file)')
  write('node_modules/postcss/index.js', 'module.exports = ([config]) => ({ process: async () => ({ css: config.content[0].raw.split(" ").map((cls) => `.${cls}{}`).join("\\n") }) })')
  write('node_modules/.vite/tasweer-classes.txt', '')
  const classFile = path.join(root, 'node_modules/.vite/tasweer-classes.txt')
  return {
    root, write, classFile,
    drafts: (code = STYLES, file = 'src/styles.css') => withDrafts(code, path.join(root, file), { root, classFile, classes: () => ['p-40', 'mt-2'] }),
    /** The config that a stylesheet names, and what it says. */
    named(code, from = 'src/styles.css') {
      const file = path.resolve(root, path.dirname(from), code.match(/@config "(.+?)"/)[1])
      return { file, ...createRequire(file)(file) }
    },
    isClassFile: (file) => path.resolve(file) === classFile,
    remove: () => fs.rmSync(root, { recursive: true }),
  }
}

test('классы черновика приходят в Tailwind 3 через его же конфиг, а стили страницы не меняются', async () => {
  const { drafts, named, isClassFile, remove } = project('{ theme: { extend: { spacing: { gutter: "18px" } } }, content: ["./index.html", { raw: "<b class=font-bold>" }] }')
  const css = await drafts()
  assert.ok(css.startsWith(STYLES))
  const { file, theme, content } = named(css)
  assert.equal(theme.extend.spacing.gutter, '18px')
  assert.deepEqual(content.files.slice(0, 2), ['./index.html', { raw: '<b class=font-bold>' }])
  assert.ok(isClassFile(content.files[2]))
  // A stylesheet or a config that is touched would send Tailwind through the whole project again.
  fs.utimesSync(file, 1, 1)
  assert.equal(await drafts(), css)
  assert.equal(fs.statSync(file).mtimeMs, 1000)
  remove()
})

test('конфиг, который назвали сами стили, остаётся в силе', async () => {
  const { root, write, drafts, named, remove } = project('{ content: [] }')
  write('styles/admin.config.js', 'module.exports = { prefix: "adm-", content: { relative: true, files: ["../src/**/*.jsx", "!../src/old.jsx"], extract: { md: 1 } } }')
  const css = await drafts('@config "../styles/admin.config.js";\n' + STYLES)
  assert.equal(css.match(/@config/g).length, 1)
  const { prefix, content } = named(css)
  assert.equal(prefix, 'adm-')
  // It counts its files from its own folder.
  assert.deepEqual(content.files.slice(0, 2), [`${root}/styles/../src/**/*.jsx`, `!${root}/styles/../src/old.jsx`])
  assert.deepEqual([content.relative, content.extract], [false, { md: 1 }])
  remove()
})

test('что Tailwind 3 нашёл в строке, ищется один раз', async () => {
  const { write, drafts, named, remove } = project('{ prefix: "adm-", content: [] }')
  write('node_modules/tailwindcss/resolveConfig.js', 'module.exports = (config) => ({ separator: ":", ...config })')
  write('node_modules/tailwindcss/lib/lib/defaultExtractor.js', 'exports.asked = []\nexports.defaultExtractor = ({ tailwindConfig: { prefix, separator } }) => (line) => (exports.asked.push(line), [prefix, separator, line])')
  const { file, content } = named(await drafts())
  const { asked } = createRequire(file)('tailwindcss/lib/lib/defaultExtractor')
  const look = content.extract.DEFAULT
  assert.deepEqual([look('<a>'), look('<b>'), look('<a>')], [['adm-', ':', '<a>'], ['adm-', ':', '<b>'], ['adm-', ':', '<a>']])
  assert.deepEqual(asked, ['<a>', '<b>'])
  // A project that looks for classes in its own way goes on with that.
  write('styles/own.config.js', 'module.exports = { content: { files: [], extract: () => ["own"] } }')
  assert.deepEqual(named(await drafts('@config "../styles/own.config.js";\n' + STYLES)).content.extract.DEFAULT('<a>'), ['own'])
  remove()
})

test('старому Tailwind 3 правила черновика дописываются в стили', async () => {
  for (const [config, version] of [['{ content: [] }', '3.1.8'], ['{ purge: [], content: [] }', '3.4.17']]) {
    const { drafts, remove } = project(config, version)
    assert.equal(await drafts(), `${STYLES}\n.p-40{}\n.mt-2{}`)
    remove()
  }
})

test('Next собирает стили в другой программе и узнаёт классы черновика из файла', async () => {
  const asked = []
  const { root, classFile, write, remove } = project('{ purge: [], content: [] }')
  const css = () => forPage({ resourcePath: path.join(root, 'src/globals.css'), addDependency: (file) => asked.push(file), getOptions: () => ({ root, src: 'src', classFile }) }, STYLES)
  assert.equal((await css()).code, `${STYLES}\n`)
  write(path.relative(root, classFile), 'p-40\nmt-2')
  assert.equal((await css()).code, `${STYLES}\n.p-40{}\n.mt-2{}`)
  assert.ok(asked.includes(classFile))
  remove()
})

test('версия Tailwind видна и по стилям, которые собраны из частей', () => {
  const three = project('{}')
  const of = ({ root }, code, file = 'src/styles/index.scss') => tailwindOf(code, path.join(root, file), root)
  assert.equal(of(three, STYLES), 3)
  // The same words mean another version where that one is installed.
  const whole = "@import 'tailwindcss/base';\n@import 'tailwindcss/utilities';\n"
  assert.equal(of(three, whole), 3)
  const four = project('{}', '4.1.0')
  assert.equal(of(four, whole), 4)
  assert.equal(of(four, '@import "tailwindcss/theme";\n@tailwind utilities;\n'), 4)
  fs.rmSync(path.join(four.root, 'node_modules/tailwindcss'), { recursive: true })
  assert.equal(of(four, '@import "tailwindcss";'), 4, 'пакет может лежать там, откуда его отсюда не видно')
  // Sass leaves out the end of a name and the line before it. Nobody but the one who makes the sheet sees such a part.
  three.write('src/styles/parts/_tailwind.scss', `$gap: 4px;\n${STYLES}`)
  three.write('src/styles/_index-of.scss', "@forward 'parts/tailwind';\n@use 'sass:math';\n")
  assert.equal(of(three, "@use 'index-of' as *;\n.a { gap: $gap }"), 3)
  assert.equal(of(three, "@use 'gone';\n@import url('https://fonts.example/a.css');\n"), null)
  three.write('src/a.css', '@import "./b.css";\n:root { --a: 1 }')
  three.write('src/b.css', '@import "./a.css";\n@import "tailwindcss";\n:root { --b: 2 }')
  assert.equal(readCss(path.join(three.root, 'src/a.css')).trim(), '@import "tailwindcss";\n:root { --b: 2 }\n:root { --a: 1 }')
  for (const { remove } of [three, four]) remove()
})

test('Next узнаёт о классах черновика и из стилей, общих для нескольких сайтов', async () => {
  const { root, classFile, remove } = project('{}', '4.1.0')
  const site = path.join(root, 'apps/web')
  const touchFile = path.join(site, 'touch.css')
  const css = async (file, code) => (await forPage({ resourcePath: path.join(root, file), addDependency() {}, getOptions: () => ({ root: site, src: 'src', classFile, touchFile }) }, code)).code
  assert.match(await css('packages/ui/globals.css', '@import "tailwindcss";'), /@source "[^"]*tasweer-classes\.txt";\n@import "\.\.\/\.\.\/apps\/web\/touch\.css";/)
  for (const [file, code] of [['packages/ui/card.css', '.card {}'], ['packages/ui/card.tsx', 'export const Card = () => <b>Чай</b>'], ['node_modules/kit/a.css', '@import "tailwindcss";']]) assert.equal(await css(file, code), code)
  remove()
})
