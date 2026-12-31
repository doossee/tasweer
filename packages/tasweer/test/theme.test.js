import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { themeOf, withUsual } from '../src/theme.js'

const demo = fileURLToPath(new URL('../../../apps/demo', import.meta.url))

test('размеры Tailwind 4 берутся из темы и из своих переменных проекта', () => {
  const css = `@import "tailwindcss";
    :root { --radius: 0.625rem; }
    /* --radius-lg: 1px; */
    @theme inline {
      --text-row: 0.875rem;
      --text-row--line-height: 1.25rem;
      --radius-lg: var(--radius);
      --radius-md: calc(var(--radius) - 2px);
      --spacing-gutter: 18px;
      --shadow-panel: 0 1px 2px black;
    }`
  const theme = themeOf(demo, css)
  assert.deepEqual([theme.any, theme.max, theme.pair, theme.signLast], [true, true, true, true])
  assert.deepEqual([theme.text.row, theme.text.sm, theme.text['row--line-height']], [14, 14, undefined])
  assert.deepEqual([theme.radius.lg, theme.radius.md, theme.radius.sm], [10, 8, 4])
  assert.deepEqual([theme.spacing['4'], theme.spacing['0.5'], theme.spacing.gutter, theme.spacing.px], [16, 2, 18, 1])
  assert.deepEqual([theme.screens.md, theme.weight.semibold, theme.leading.tight], [768, 600, 1.25])
  assert.equal(theme.tracking.tight, '-0.025em')
  assert.equal(theme.maxW['2xl'], 672)
  assert.ok('panel' in theme.shadow && 'mono' in theme.font)
})

test('проект, который убрал размеры Tailwind, получает только свои', () => {
  const theme = themeOf(demo, '@theme { --text-*: initial; --text-body: 15px; --spacing: 5px; }')
  assert.deepEqual(theme.text, { body: 15 })
  assert.equal(themeOf(demo, '@theme { --text-xs: initial; }').text.xs, undefined)
  assert.equal(theme.spacing['4'], 20)
})

test('размеры Tailwind 3 берутся из его собранного конфига', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-theme-'))
  const tw = path.join(root, 'node_modules/tailwindcss')
  fs.mkdirSync(tw, { recursive: true })
  fs.writeFileSync(path.join(root, 'package.json'), '{}')
  fs.writeFileSync(path.join(root, 'tailwind.config.js'), '')
  fs.writeFileSync(path.join(tw, 'package.json'), '{ "name": "tailwindcss", "version": "3.4.17" }')
  fs.writeFileSync(path.join(tw, 'loadConfig.js'), 'module.exports = () => ({ theme: { fontSize: { sm: ["0.875rem", { lineHeight: "1.25rem" }] }, borderRadius: { DEFAULT: "4px", "2xl": "var(--card)" }, spacing: { 4: "1rem", px: "1px" }, screens: { md: "768px", tall: { raw: "(min-height: 800px)" } }, boxShadow: { DEFAULT: "x", panel: "y" }, fontWeight: { bold: "700" }, size: { 4: "1rem" } } })')
  fs.writeFileSync(path.join(tw, 'resolveConfig.js'), 'module.exports = (config) => config')
  const theme = themeOf(root, ':root { --card: 12px }')
  assert.deepEqual([theme.any, theme.pair, theme.signLast], [false, true, false])
  assert.deepEqual([theme.text, theme.radius, theme.spacing], [{ sm: 14 }, { DEFAULT: 4, '2xl': 12 }, { 4: 16, px: 1 }])
  assert.deepEqual([theme.screens, theme.shadow, theme.weight, theme.font], [{ md: 768 }, { panel: '' }, { bold: 700 }, {}])
  fs.rmSync(root, { recursive: true })
})

test('классы «до ширины» есть с Tailwind 3.2 и только у простых экранов', () => {
  const has = (version, screens) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-theme-'))
    const tw = path.join(root, 'node_modules/tailwindcss')
    fs.mkdirSync(tw, { recursive: true })
    fs.writeFileSync(path.join(root, 'package.json'), '{}')
    fs.writeFileSync(path.join(root, 'tailwind.config.js'), '')
    fs.writeFileSync(path.join(tw, 'package.json'), JSON.stringify({ name: 'tailwindcss', version }))
    fs.writeFileSync(path.join(tw, 'loadConfig.js'), `module.exports = () => ({ theme: { screens: ${JSON.stringify(screens)} } })`)
    fs.writeFileSync(path.join(tw, 'resolveConfig.js'), 'module.exports = (config) => config')
    const { max } = themeOf(root, '')
    fs.rmSync(root, { recursive: true })
    return max
  }
  assert.equal(has('3.4.17', { sm: '640px', md: '768px' }), true)
  assert.equal(has('3.1.8', { sm: '640px' }), false)
  assert.equal(has('3.4.17', { sm: '640px', md: '48rem' }), false)
  assert.equal(has('3.4.17', { sm: '640px', tall: { raw: '(min-height: 800px)' } }), false)
})

test('из двух имён одного размера первым идёт то, что проект дал сам', () => {
  const names = Object.keys(themeOf(demo, '@theme { --radius-card: 0.75rem; }').radius)
  assert.ok(names.indexOf('card') < names.indexOf('xl'))
})

test('у сайта без Tailwind есть из чего выбирать, а свои размеры никто не заменяет', () => {
  const empty = Object.fromEntries(['text', 'radius', 'leading', 'tracking', 'weight', 'shadow', 'font', 'maxW', 'screens'].map((kind) => [kind, {}]))
  const usual = withUsual({ any: true, spacing: { 1: 4 }, ...empty })
  assert.deepEqual([usual.text.base, usual.radius.lg, usual.weight.bold, usual.leading.tight], [16, 8, 700, 1.25])
  assert.ok('md' in usual.shadow)
  assert.deepEqual([usual.spacing, usual.screens], [{ 1: 4 }, {}])
  assert.deepEqual(withUsual({ ...empty, text: { body: 15 } }).text, { body: 15 })
})
