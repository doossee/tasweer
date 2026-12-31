// The steps of a project's design system with their sizes: what "p-6" or "rounded-2xl" is in pixels here.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { tailwind3 } from './styles.js'

const ROOT = 16
const UNITS = { px: 1, rem: ROOT }
/** Steps that Tailwind 4 makes out of one unit. */
const SPACE = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96]
/** Tailwind 4 keeps each kind of step under a name of its own. */
const FAMILIES = { text: 'text', radius: 'radius', leading: 'leading', tracking: 'tracking', weight: 'font-weight', shadow: 'shadow', font: 'font', maxW: 'container', screens: 'breakpoint' }

/** The usual steps, for a site that has no Tailwind: a new look goes into its stylesheet there, and there still has to be something to choose from. */
const USUAL = {
  text: { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 48, '6xl': 60 },
  radius: { sm: 4, md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24 },
  leading: { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 },
  tracking: { tighter: '-0.05em', tight: '-0.025em', normal: '0em', wide: '0.025em', wider: '0.05em', widest: '0.1em' },
  weight: { light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800 },
  shadow: { xs: '', sm: '', md: '', lg: '', xl: '', '2xl': '' },
  maxW: { xs: 320, sm: 384, md: 448, lg: 512, xl: 576, '2xl': 672, '3xl': 768, '4xl': 896, '5xl': 1024, '6xl': 1152, '7xl': 1280 },
}
/** Every kind of step that a site says nothing about has the usual ones. */
export const withUsual = (theme) => ({ ...theme, ...Object.fromEntries(Object.entries(USUAL).filter(([kind]) => !Object.keys(theme[kind]).length)) })

/** A length in pixels, a plain number as it is, and anything else as it is written. */
function sized(value, values) {
  const known = (text, left = 5) => (left && text.includes('var(') ? known(text.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (_, name, other) => values.get(name) ?? other ?? ''), left - 1) : text)
  const text = known(String(value).trim())
  const sum = text.replace(/^calc\((.*)\)$/, '$1').replace(/(-?[\d.]+)(px|rem)\b/g, (_, n, unit) => String(n * UNITS[unit]))
  if (!/^[\d.\s+*/()-]+$/.test(sum)) return text
  try {
    // Only digits and signs are left of it by now.
    return Math.round(Function(`return (${sum})`)() * 1000) / 1000
  } catch {
    return text
  }
}

const sizes = (steps = {}, values = new Map()) => Object.fromEntries(Object.entries(steps).map(([name, value]) => [name, sized(Array.isArray(value) ? value[0] : value, values)]))

/** Every custom property of a stylesheet. The last one with a name wins. */
const variables = (css) => new Map([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]*\*?)\s*:\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()]))

const stocks = new Map()
/** The custom properties that Tailwind 4 brings along. */
export function stockOf(root) {
  if (!stocks.has(root)) {
    let found = new Map()
    try {
      found = variables(fs.readFileSync(createRequire(path.join(root, 'package.json')).resolve('tailwindcss/theme.css'), 'utf8'))
    } catch {} // An older one has none.
    stocks.set(root, found)
  }
  return stocks.get(root)
}

function fromCss(root, css) {
  const stock = stockOf(root)
  const own = variables(css)
  // Of two names of one size the project's own goes first.
  const all = new Map([...own, ...stock, ...own])
  const family = (prefix) => {
    const steps = {}
    // "--text-*: initial" puts away what Tailwind has of its own, and "--text-xs: initial" only that one.
    const from = own.get(`--${prefix}-*`) === 'initial' || own.get('--*') === 'initial' ? own : all
    for (const [name, value] of from) {
      const step = name.startsWith(`--${prefix}-`) && name.slice(prefix.length + 3)
      if (step && value !== 'initial' && !step.includes('--') && !(prefix === 'text' && step.startsWith('shadow')) && !(prefix === 'font' && step.startsWith('weight'))) steps[step] = value
    }
    return sizes(steps, all)
  }
  const unit = sized(all.get('--spacing') ?? '0.25rem', all)
  const spacing = { ...Object.fromEntries(SPACE.map((n) => [n, n * unit])), px: 1, ...family('spacing') }
  return { any: true, max: true, pair: true, signLast: true, spacing, ...Object.fromEntries(Object.entries(FAMILIES).map(([kind, prefix]) => [kind, family(prefix)])) }
}

function fromConfig({ require, config }, css) {
  const { theme } = require('tailwindcss/resolveConfig')(config)
  const values = variables(css)
  const own = (name) => sizes({ ...config.theme?.extend?.[name], ...theme[name] }, values)
  const widths = Object.values(theme.screens ?? {})
  const screens = Object.fromEntries(Object.entries(theme.screens ?? {}).filter(([, value]) => typeof value === 'string'))
  const { DEFAULT: _, ...shadow } = theme.boxShadow ?? {}
  return {
    any: false,
    // "max-sm:" came with 3.2, and only for screens that are plain widths in one unit.
    max: require('tailwindcss/package.json').version.split('.')[1] > 1 && widths.every((w) => typeof w === 'string') && new Set(widths.map((w) => w.replace(/[\d.]/g, ''))).size === 1,
    // "size-4" came with 3.4.
    pair: Boolean(theme.size),
    signLast: false,
    spacing: own('spacing'),
    text: own('fontSize'),
    radius: own('borderRadius'),
    leading: sizes(theme.lineHeight, values),
    tracking: sizes(theme.letterSpacing, values),
    weight: sizes(theme.fontWeight, values),
    maxW: own('maxWidth'),
    screens: sizes(screens, values),
    shadow: Object.fromEntries(Object.keys(shadow).map((name) => [name, ''])),
    font: Object.fromEntries(Object.keys(theme.fontFamily ?? {}).map((name) => [name, ''])),
  }
}

/**
 * @param {string} root
 * @param {string} css the stylesheet that brings Tailwind in
 * @param {string[]} [homes] the folders that the config of Tailwind 3 may be in
 * @returns {{ any: boolean, max: boolean, pair: boolean, signLast: boolean } & Record<string, Record<string, number | string>>} steps by kind, a number is pixels or a plain number; `any`: every number is a step of spacing; `max`: there are classes for screens up to a width; `pair`: one class for a width and a height; `signLast`: a class that wins over all others is `mb-0!`, and not `!mb-0`
 */
export function themeOf(root, css, homes = [root]) {
  let theme
  try {
    const old = tailwind3(homes)
    theme = old && fromConfig(old, css)
  } catch {} // A config that does not load has no colours either.
  theme ??= fromCss(root, css)
  for (const kind of ['shadow', 'font']) for (const name of Object.keys(theme[kind])) theme[kind][name] = ''
  return theme
}
