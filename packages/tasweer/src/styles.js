// Reads the project's Tailwind setup. Version 4 lives in CSS, version 3 in a config file.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

/** A stylesheet with the local files it imports. */
export function readCss(file, seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(file)) return ''
  seen.add(file)
  return fs.readFileSync(file, 'utf8').replace(/@import\s+(?:url\()?["'](\.[^"']+)["']\)?[^;]*;/g, (_, to) => readCss(path.resolve(path.dirname(file), to), seen))
}

const CONFIGS = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'].map((ext) => `tailwind.config.${ext}`)

/** The project's own Tailwind 3 with its config, or null. */
export function tailwind3(root) {
  const file = CONFIGS.map((name) => path.join(root, name)).find((f) => fs.existsSync(f))
  if (!file) return null
  const require = createRequire(path.join(root, 'package.json'))
  if (!require('tailwindcss/package.json').version.startsWith('3.')) return null
  return { require, config: require('tailwindcss/loadConfig')(file) }
}

/** Colours the project adds or defines itself; Tailwind's stock palette is not a design system. */
export async function tailwindColors(root) {
  const tw = tailwind3(root)
  if (!tw) return {}
  const presets = (tw.config.presets ?? []).filter((p) => typeof p === 'object')
  const colors = {}
  const add = (values, prefix = '') => {
    for (const [name, value] of Object.entries(values ?? {})) {
      const key = name === 'DEFAULT' ? prefix : prefix ? `${prefix}-${name}` : name
      if (typeof value === 'string') colors[key] = value.replace(/\s*\/\s*<alpha-value>/, '')
      else if (typeof value === 'object') add(value, key)
    }
  }
  for (const { theme } of [...presets, tw.config]) for (const set of [theme?.colors, theme?.extend?.colors]) if (typeof set === 'object') add(set)
  for (const plain of ['transparent', 'current', 'inherit']) delete colors[plain]
  return colors
}

/** Tailwind 3 looks for classes in files on disk, so drafts are generated separately. */
export async function draftCss(root, classes) {
  const tw = tailwind3(root)
  if (!tw || !classes.length) return ''
  const plugin = tw.require('tailwindcss')
  const postcss = createRequire(tw.require.resolve('tailwindcss/package.json'))('postcss')
  const config = { ...tw.config, content: [{ raw: classes.join(' '), extension: 'html' }], safelist: [] }
  return (await postcss([plugin(config)]).process('@tailwind utilities;', { from: undefined })).css
}
