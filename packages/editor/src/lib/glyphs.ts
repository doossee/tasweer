// Icons of a Flutter app are letters of its fonts. The editor draws them with the same fonts, and tells by the names of a set in which styles it has each icon.
import { capital } from "tasweer/called"
import { drawnAs, fontOf, letterIn } from "tasweer/glyphs"
import { isLetters } from "tasweer/iconnames"

import { SITE } from "@/lib/api"

type Font = { family: string; fonts: { asset: string; weight?: number; style?: string }[] }
let learning: Promise<void> | null = null
/** Gives the editor the fonts of the app. The browser takes each of them only when something is written with it. */
export function learnFonts(): Promise<void> {
  return (learning ??= fetch(`${SITE}assets/FontManifest.json`)
    .then((res) => res.json())
    .then((all: Font[]) => {
      for (const { family, fonts } of all)
        for (const { asset, weight = 400, style = "normal" } of fonts) document.fonts.add(new FontFace(fontOf(family), `url("${SITE}assets/${encodeURI(asset)}")`, { weight: String(weight), style }))
    })
    .catch(() => void (learning = null)))
}

/** An icon of the page for the editor when no set of the project has it. Nothing for a drawing. */
export function ownFace(svg: Element): string | null {
  const letter = letterIn(svg.getAttribute("data-glyph"))
  if (!letter) return null
  void learnFonts()
  return drawnAs(letter)
}

/** Whether a set comes from the code of an app: `package:flutter/material.dart#Icons`. */
export const isOfDart = (source: string | null | undefined) => /\.dart#\w+$/.test(source ?? "")
/** Whether the names of a set tell in which of its styles an icon is drawn: `home_outlined`, `home-outline`. Others have a setting for that, or a set for each. */
export const hasStyles = (source: string | null | undefined) => isOfDart(source) || isLetters(source)
/** What the code calls an icon there: `Icons.home`. */
export const codeName = ({ source, name }: { source: string; name: string }) => `${source.split("#")[1]}.${name}`

/** Sets that everybody knows under another name than that of their class. */
const TITLES: Record<string, string[]> = { Icons: ["Material"], Symbols: ["Material Symbols"], MdiIcons: ["Material Design"] }
/** `App` alone says nothing: these are the "App Icons". */
const SHORT = 3
/** What a set is called: "Phosphor", and then "Bold" for `PhosphorIconsBold`. */
export function titleOf(source: string): string[] {
  const [, set] = source.split("#")
  if (Object.hasOwn(TITLES, set)) return TITLES[set]
  const parts = set.split(/(?<=[a-z\d])Icons?(?=[A-Z\d]|$)/).filter(Boolean)
  return (parts[0].length > SHORT ? parts : [set]).map((part) => part.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2"))
}

/** How names end that say in which style an icon is drawn. One set calls its icons of lines copies of the others. */
const STYLES: Record<string, string> = {
  outlined: "Контур", outline: "Контур", line: "Линии", linear: "Линии", regular: "Линии", copy: "Линии", filled: "Заливка", fill: "Заливка", solid: "Заливка", rounded: "Скруглённые", round: "Скруглённые", sharp: "Острые",
  light: "Лёгкие линии", thin: "Тонкие линии", bold: "Жирные линии", duotone: "Два тона", twotone: "Два тона", bulk: "Два слоя", broken: "С разрывами",
}
const ENDS = Object.keys(STYLES)
/** `home_24_regular` is drawn for that size, and `building_2_fill` is the second of the buildings. Families in apps on React Native say `home-outline`. */
const [SNAKE, CAMEL] = [new RegExp(`^(.+?)[_-]((?:\\d\\d_)?(?:${ENDS.join("|")}))$`), new RegExp(`^(.+?)(${ENDS.map(capital).join("|")})$`)]
/** The name of an icon has nothing to say of its style. */
const PLAIN = "plain"
/** What an icon is, and how it is drawn, by its name. */
function cut(name: string): [base: string, style: string] {
  const [, base, end] = name.match(SNAKE) ?? name.match(CAMEL) ?? [undefined, name, PLAIN]
  return [base, end.toLowerCase()]
}
const wordOf = (style: string) => style.replace(/^\d+_/, "")
const sizeOf = (style: string) => Number(style.match(/^\d+/)?.[0] ?? 0)

/** A style is one when so many of the icons are drawn in it. Otherwise it is only what somebody has called an icon. */
const [MANY, SHARE] = [20, 0.1]
type Style = { style: string; title: string }
export type Styles = {
  all: Style[]
  /** The one that most of these icons have. */
  usualOf(names: string[]): string
  /** Which one an icon has, and what it is without that. */
  read(name: string): { base: string; style: string }
  /** The whole set in one style. An icon that is not drawn in it stands there in another one. */
  drawnIn(style: string): string[][]
  /** The same icon in all the styles that it has, with the name that it has in each. */
  kin(name: string): (Style & { name: string })[]
}
const known = new WeakMap<string[][], Styles | null>()
/** In which styles a set has its icons. Null for one that has a single style, as most of them do. */
export function stylesOf(all: string[][]): Styles | null {
  if (!known.has(all)) known.set(all, findStyles(all))
  return known.get(all)!
}
function findStyles(all: string[][]): Styles | null {
  const uses = new Map<string, Set<string>>()
  const bases = new Set<string>()
  for (const [name] of all) {
    const [base, style] = cut(name)
    bases.add(base)
    if (!uses.has(style)) uses.set(style, new Set())
    uses.get(style)!.add(base)
  }
  const usual = [...uses].filter(([, of]) => of.size >= Math.max(MANY, bases.size * SHARE)).map(([style]) => style)
  const styles = usual.filter((style) => style !== PLAIN)
  if (!styles.length) return null
  styles.sort((a, b) => ENDS.indexOf(wordOf(a)) - ENDS.indexOf(wordOf(b)) || sizeOf(a) - sizeOf(b))

  const titles = styles.map((style) => STYLES[wordOf(style)])
  const isSized = styles.some(sizeOf)
  const read = (name: string) => {
    const [base, end] = cut(name)
    if (styles.includes(end) || (isSized && sizeOf(end))) return { base, style: end }
    // `person_outline` is drawn like all the `_outlined` ones there.
    const same = isSized || end === PLAIN ? undefined : styles[titles.indexOf(STYLES[end])]
    return same ? { base, style: same } : { base: name, style: PLAIN }
  }
  const icons = new Map<string, { style: string; names: string[] }[]>()
  for (const names of all) {
    const { base, style } = read(names[0])
    icons.set(base, [...(icons.get(base) ?? []), { style, names }])
  }
  /** What stands there next to lines is filled, and the other way round. */
  const plain = titles.some((title) => /^(Контур|Линии)$/.test(title)) ? "Заливка" : titles.includes("Заливка") ? "Линии" : "Обычные"
  const named = (style: string): Style => ({ style, title: [style === PLAIN ? plain : STYLES[wordOf(style)], sizeOf(style) || []].flat().join(", ") })
  const list = [...usual.filter((style) => style === PLAIN), ...styles].map(named)

  /** `home_filled` is one more way to draw `home`, and `chart_line` is no way to draw a `chart`. */
  const rootOf = (base: string) => {
    const [root, end] = cut(base)
    return [plain, ...titles].includes(STYLES[wordOf(end)]) && icons.has(root) ? root : null
  }
  /** The one that is most like it, where an icon is not drawn in a style. */
  const nearest = (base: string, wanted: string) => {
    if (rootOf(base)) return null
    const [first, ...others] = icons.get(base)!
    const far = ({ style }: { style: string }) => (wordOf(style) === wordOf(wanted) ? 0 : style === PLAIN ? 1 : 2)
    return others.reduce((best, one) => (far(one) < far(best) ? one : best), first).names
  }
  const drawn = new Map<string, string[][]>()
  return {
    all: list,
    usualOf(names) {
      const uses = names.map((name) => read(name).style)
      const count = ({ style }: Style) => uses.filter((one) => one === style).length
      return list.reduce((most, one) => (count(one) > count(most) ? one : most)).style
    },
    read,
    drawnIn(wanted) {
      if (!drawn.has(wanted))
        drawn.set(wanted, all.filter((names) => {
          const { base, style } = read(names[0])
          return style === wanted || (nearest(base, wanted) === names && icons.get(base)!.every((one) => one.style !== wanted))
        }))
      return drawn.get(wanted)!
    },
    kin(name) {
      const { base, style: now } = read(all.find((names) => names.includes(name))?.[0] ?? name)
      const own = icons.get(base) ?? []
      const same = own.length > 1 ? own : (icons.get(rootOf(base) ?? base) ?? [])
      // It may be of a size that few others have.
      return [...(list.some(({ style }) => style === now) ? [] : [named(now)]), ...list].flatMap(({ style, title }) => {
        const called = style === now ? name : same.find((one) => one.style === style)?.names[0]
        return called ? [{ style, title, name: called }] : []
      })
    },
  }
}
