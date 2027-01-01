// Colours, sizes and styles of text that a project of Flutter has names for: those of its theme, and the constants of its code.
import { countOf, tokens } from '../classes.js'
import { BESIDE_SCHEME, madeIn, numberOf, sizeOf, solid, valueOf } from '../dart/values.js'

/** Colours of the theme of Material, the ones that are used most first. */
const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer', 'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'surface', 'onSurface', 'onSurfaceVariant', 'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest', 'outline', 'outlineVariant',
  'error', 'onError', 'errorContainer', 'onErrorContainer', 'inverseSurface', 'onInverseSurface', 'inversePrimary',
]
/** The rest of them, and those from before there was a scheme. They are offered where the code goes by them. */
const RARE = new Set([
  ...BESIDE_SCHEME, 'background', 'onBackground', 'surfaceVariant', 'surfaceBright', 'surfaceDim', 'surfaceTint', 'shadow', 'scrim',
  ...['primary', 'secondary', 'tertiary'].flatMap((name) => [`${name}Fixed`, `${name}FixedDim`].concat([`on${name[0].toUpperCase()}${name.slice(1)}Fixed`, `on${name[0].toUpperCase()}${name.slice(1)}FixedVariant`])),
])
/** Styles of text of the same theme, with the sizes that they have unless the app says something else. */
export const STYLES = {
  displayLarge: 57, displayMedium: 45, displaySmall: 36, headlineLarge: 32, headlineMedium: 28, headlineSmall: 24, titleLarge: 22, titleMedium: 16, titleSmall: 14,
  bodyLarge: 16, bodyMedium: 14, bodySmall: 12, labelLarge: 14, labelMedium: 12, labelSmall: 11,
}

/** What a constant is the size of, by its name or by that of the class around it. `Sizes.p16` is a padding too, and so is `AppSizes.md`. */
const KINDS = [['radius', /radio?us|radii|(?<![ga]|sur)round|corner/i], ['text', /font|text|typo/i], ['spacing', /spac|gap|pad|inset|margin|indent/i]]
const kindOf = (home, key) => KINDS.find(([, name]) => name.test(key))?.[0] ?? KINDS.find(([, name]) => name.test(home))?.[0] ?? (/siz|dimen/i.test(home) && /^([a-z]{1,3}\d+|x*[sl]|m|\d*x[sl]|sm|md|lg|small|medium|large)$/i.test(key) ? 'spacing' : null)

/**
 * @param {Iterable<import('../dart/libraries.js').Unit>} files of the project
 * @param {import('../dart/libraries.js').Libraries} libraries
 * @returns {{ colors: Record<string, string>, sizes: Record<'spacing' | 'text' | 'radius', Record<string, number>>, units: Record<string, string>, styles: Record<string, string>, added: Record<string, string[]>, given: Record<string, import('../dart/libraries.js').Thing> }} by the names that the code has for them.
 *   `units` has what those sizes are counted in that grow with the screen, `styles` how a style looks where the page tells it, and `added` what the page has to tell of the theme beside what Flutter has in it.
 *   `given` are those of them that are no part of the theme of Flutter: the page asks their classes, `Palette.of(context)`
 */
export function constantsOf(files, libraries) {
  const colors = {}
  const sizes = { spacing: {}, text: {}, radius: {} }
  const units = {}
  const styles = {}
  const added = {}
  const given = {}
  for (const unit of files) for (const thing of [...unit.things.values(), libraries.fileBy(libraries.host.headOf(unit.path))]) {
    if (!/^(class|file)$/.test(thing?.sort) || thing.name.startsWith('_')) continue
    const { name: home, fixed } = thing
    const held = libraries.heldBy(thing)
    for (const [key, kind] of held ? libraries.paletteOf(held) : []) {
      if (!/^[a-z][\w.]*$/.test(key)) continue
      const name = `${home}-${key.replaceAll('.', '-')}`
      if (kind.name === 'Color') colors[`${home}.${key}`] = `var(--color-${name})`
      else styles[`${home}.${key}`] = `var(--type-${name})`
      ;(added[home] ??= []).push(key)
      if (!thing.isAdded) given[home] = thing
    }
    for (const [key, { value, kind }] of fixed) {
      if (key.startsWith('_') || !value) continue
      const name = `${home}.${key}`
      const { code, node } = valueOf(value)
      const made = madeIn(node)
      if (kind?.name === 'TextStyle' || (!kind && made?.name === 'TextStyle')) {
        styles[name] = ''
        continue
      }
      const at = { code, libraries, scope: unit, way: [] }
      const color = kind && !/^(Color|MaterialColor|MaterialAccentColor|dynamic)$/.test(kind.name) ? null : solid(name, at)
      if (color) colors[name] = color
      // The folders that a file is in say nothing of that.
      const of = kind && !/^(double|int|num)$/.test(kind.name) ? null : kindOf(home.replace(/^lib_.*__/, ''), key)
      const size = of && numberOf(valueOf(name).node, at)
      if (!Number.isFinite(size) || size < 0) continue
      sizes[of][name] = size
      const count = countOf(`p-${sizeOf(node, at)}`)
      if (count?.unit) units[name] = count.unit
    }
  }
  return { colors, sizes, units, styles, added, given }
}

/** What each of the colours of the theme is only the app can tell, and it says so on its page. */
const onPage = (names) => Object.fromEntries(names.map((name) => [name, `var(--color-${name})`]))
/** Those that this version of Flutter knows. */
export const rolesOf = (scheme) => onPage(ROLES.filter((name) => new RegExp(`\\b${name}\\b`).test(scheme?.unit.code ?? '')))
/** Those that few apps use, and this one does. */
export const rareIn = (mods) => onPage([...RARE].filter((name) => mods.some((mod) => rolesUsed(mod).rare.has(name))))

/** An app with so many colours of its own has a palette, and keeps to that. */
const PALETTE = 4
/** Of the other ones so many are offered. */
const MOST = 24
/**
 * `Colors.teal` is anybody's colour. Where the project has hardly any names for its own ones, those that its looks have already are the palette, the ones that are used most first.
 * @param {Record<string, string>} own
 */
export function stockIn(mods, own) {
  const [times, values] = [new Map(), new Map(mods.flatMap((mod) => [...mod.colors]))]
  for (const mod of mods) for (const [name, n] of rolesUsed(mod).stock) times.set(name, (times.get(name) ?? 0) + n)
  const isAll = Object.keys(own).length < PALETTE
  const names = [...times.keys()].filter((name) => values.get(name) && (isAll || /^Colors\.(white|black)$/.test(name))).sort((a, b) => times.get(b) - times.get(a)).slice(0, MOST)
  return Object.fromEntries(names.map((name) => [name, values.get(name)]))
}

const usedIn = new WeakMap()
/** Whether the looks in a file go by the colours and the styles of the theme of Material. */
export function rolesUsed(mod) {
  if (!usedIn.has(mod)) {
    const used = { colors: false, styles: false, rare: new Set(), stock: new Map() }
    for (const { className } of mod.elements.values()) {
      for (const cls of tokens(className?.classes ?? '')) {
        if (cls.startsWith('textstyle-')) used.styles ||= Object.hasOwn(STYLES, cls.slice(10))
        else {
          const [, name] = cls.match(/-([a-z][A-Za-z]*|Colors\.[\w.]+)(?:\/\d+)?$/) ?? []
          used.colors ||= ROLES.includes(name)
          if (RARE.has(name)) used.rare.add(name)
          if (name?.startsWith('Colors.')) used.stock.set(name, (used.stock.get(name) ?? 0) + 1)
        }
      }
    }
    usedIn.set(mod, used)
  }
  return usedIn.get(mod)
}

const SPACE = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80, 96, 112, 128, 160, 192, 224, 256, 320, 400, 480, 560, 640]
const LETTERS = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 56, 64]
const ROUND = [0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32]

/** Plain steps, and names of the project where it has one for such a size. */
function steps(plain, own) {
  const named = new Set(Object.values(own))
  return { ...Object.fromEntries(plain.filter((n) => !named.has(n)).map((n) => [n, n])), ...own }
}
const table = (list, value = (name) => name) => Object.fromEntries(list.map((name) => [name, value(name)]))

/** Material draws a height with three shadows, a dark, a middle and a light one: how far down each of them is, how soft and how much larger. */
const HEIGHTS = {
  1: [[2, 1, -1], [1, 1, 0], [1, 3, 0]],
  2: [[3, 1, -2], [2, 2, 0], [1, 5, 0]],
  3: [[3, 3, -2], [3, 4, 0], [1, 8, 0]],
  4: [[2, 4, -1], [4, 5, 0], [1, 10, 0]],
  6: [[3, 5, -1], [6, 10, 0], [1, 18, 0]],
  8: [[5, 5, -3], [8, 10, 1], [3, 14, 2]],
  12: [[7, 8, -4], [12, 17, 2], [5, 22, 4]],
  16: [[8, 10, -5], [16, 24, 2], [6, 30, 5]],
  24: [[11, 15, -7], [24, 38, 3], [9, 46, 8]],
}
const shadowOf = (height) => HEIGHTS[height].map(([down, soft, larger], i) => `0 ${down}px ${soft}px ${larger}px rgb(0 0 0 / ${[0.2, 0.14, 0.12][i]})`).join(', ')

/**
 * The steps of a look, the way the editor has them for a site. Numbers are what Flutter counts in, and there are no other looks for wider screens.
 * @param {ReturnType<typeof constantsOf>} constants
 */
export function themeOf({ sizes, units, styles }, { hasMaterial }) {
  return {
    any: true, max: false, pair: true, on: true, plain: true, units,
    // A plain number is a step of one.
    spacing: { ...steps(SPACE, sizes.spacing), 1: 1 }, text: steps(LETTERS, sizes.text), radius: steps(ROUND, sizes.radius),
    leading: table([1, 1.1, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 2]), tracking: table(['[-0.5px]', '[-0.25px]', '[0px]', '[0.25px]', '[0.5px]', '[1px]', '[1.5px]', '[2px]'], (name) => name.slice(1, -1)),
    weight: { thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900 },
    maxW: {}, screens: {}, font: {}, shadow: table(Object.keys(HEIGHTS), shadowOf),
    typo: { ...styles, ...(hasMaterial ? STYLES : {}) },
  }
}
