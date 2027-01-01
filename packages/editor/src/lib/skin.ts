// The skin of the site on its page: what its styles say of the colours is changed right there, in the same rules, so every theme and every part of the page keeps its own.
import { createContext } from "react"

import type { Edit, Model, Skin, SkinColor, SkinPlace } from "@/lib/api"
import { posed, rulesOn, STATES, variablesIn } from "@/lib/cascade"
import { paint, rgbOf, writtenLike } from "@/lib/colors"
import { brightnessOn, isApp, type Seen } from "@/lib/flutter"
import { isInk } from "@/lib/names"
import type { Tree } from "@/lib/tree"

/** Opens the colours of the whole site, at the one with this name. */
export const SkinContext = createContext<((name?: string) => void) | null>(null)
/** What that panel has in it. */
export const IN_SKIN = isApp ? "Цвета и стили" : "Цвета"
/** Fonts, styles of text and corners stand there beside the colours, and some may be called the same: `font Inter`, `type title`, `shape AppRadius.card`. The letters that a phone has itself go without a name. */
export const [FONT, TYPE, SHAPE] = ["font ", "type ", "shape "]
/** What that panel opens for an edit of the whole app, or null for any other edit. */
export const askedBy = (edit: Edit) => (edit.type === "font" ? FONT + edit.value : edit.type === "style" ? (edit.changes["/radius"] ? SHAPE : TYPE) + edit.name : edit.type === "token" && isApp ? edit.name : null)

/** What is only tried on. `on` are the custom properties that it stands behind, each in one theme, or in every one, and corners that the code keeps go by their names. `text` is what a stylesheet would say. */
export type Trial = { color?: string; text: string; on: { prop: string; theme: string | null }[] }

export const isStyles = ({ file }: SkinPlace) => /\.(css|scss|sass|less|vue|svelte|astro)$/.test(file)
/** The colour itself, when only its numbers are there. */
export const cssOf = (text: string, within: string | null) => (/^-?[\d.]+(deg|%)?[\s,]/.test(text) ? `${within ?? (text.includes("%") ? "hsl" : "rgb")}(${text})` : text)

/** A rule of the page with what its custom properties say themselves, and how round it makes the corners when that is all it is for. */
type Rule = { style: CSSStyleDeclaration; scopes: string[]; own: Map<string, string> }
const known = new WeakMap<CSSStyleSheet, Rule[]>()

function* rulesIn(rules: CSSRuleList, scopes: string[] = []): Generator<Rule> {
  for (const rule of rules as unknown as Iterable<CSSStyleRule & CSSMediaRule>) {
    const own = [...(rule.style ?? [])].filter((name) => (name.startsWith("--") ? !name.startsWith("--tw-") : name.endsWith("-radius") && /rounded/.test(rule.selectorText)))
    const inner = [...scopes, rule.selectorText ?? rule.conditionText ?? ""]
    if (own.length) yield { style: rule.style, scopes: inner, own: new Map(own.map((name) => [name, rule.style.getPropertyValue(name).trim()])) }
    if (rule.cssRules?.length) yield* rulesIn(rule.cssRules, inner)
  }
}
const rulesOf = (doc: Document) =>
  [...doc.styleSheets, ...doc.adoptedStyleSheets].flatMap((sheet) => {
    if (!known.has(sheet)) {
      let found: Rule[] = []
      try {
        found = [...rulesIn(sheet.cssRules)]
      } catch {} // One from another address is closed.
      known.set(sheet, found)
    }
    return known.get(sheet)!
  })

/** A colour that Flutter makes itself is only known on the page: `var(--color-primary)`. */
export const onPage = (doc: Document | undefined, text: string) => text.replace(/^var\((--[\w-]+)\)$/, (_, name: string) => doc?.documentElement.style.getPropertyValue(name).trim() || "transparent")

const plain = (text: string) => text.replace(/\s+/g, "").toLowerCase()
const isSame = (one: string, other: string, within: string | null) => plain(one) === plain(other) || (!/var\(/.test(one + other) && paint(cssOf(one, within)) === paint(cssOf(other, within)))
/** Whether a colour of this theme is what stands there: as the files have it, or as the drafts do. */
const says = (text: string, { within, values }: SkinColor, theme: string) => {
  const { color, was, at } = values[theme]
  return [color, was ?? color, at.at(-1)!.value].some((one) => isSame(text, one, within))
}

/** A rule that says so many of the colours of a theme, and hardly any other, is about that theme whatever it is called. */
const [MANY, MOST] = [3, 0.6]
/** Which theme a rule of the page is about. */
function themeIn({ scopes, own }: Rule, { themes, colors }: Skin): string | null {
  const text = scopes.join(" ").toLowerCase()
  const fits = themes.flatMap(({ id }) => {
    const told = colors.filter(({ prop, values }) => own.has(prop) && values[id])
    const same = told.filter((color) => says(own.get(color.prop)!, color, id)).length
    const isNamed = told.some(({ values }) => values[id].at.some((at) => isStyles(at) && at.way.slice(0, -1).some((scope) => plain(scope) === plain(scopes.at(-1)!))))
    return isNamed || (same >= MANY && same >= told.length * MOST) ? [{ id, same, isCalled: id !== "" && text.includes(id) }] : []
  })
  return fits.sort((a, b) => b.same - a.same || Number(b.isCalled) - Number(a.isCalled))[0]?.id ?? null
}
const about = new WeakMap<Rule, { skin: Skin; theme: string | null }>()
const themeOf = (rule: Rule, skin: Skin) => {
  if (about.get(rule)?.skin !== skin) about.set(rule, { skin, theme: themeIn(rule, skin) })
  return about.get(rule)!.theme
}

const inPixels = (text: string) => (/^[\d.]+$/.test(text) ? `${text}px` : text)
/**
 * Classes such as `rounded-2xl` may have the numbers of the corners in them. Those from the code are there since the configuration
 * of Tailwind was read, and the drafts do not get to them. Those of a stylesheet come with it once they have been let go.
 */
function rounded(own: string, { corners }: Skin, trial: Trial | null) {
  const told = corners.filter((one) => (isStyles(one) ? one.value === own : own.endsWith("px") && inPixels(one.was ?? one.value) === own))
  const texts = new Set(told.map(({ way, value }) => inPixels(trial?.on.some(({ prop }) => prop === way.at(-1)) ? trial.text : value)))
  // Two that have been the same cannot be told from each other.
  return texts.size === 1 ? [...texts][0] : own
}

/** What a rule has to say of one of its properties. */
function wanted(rule: Rule, prop: string, own: string, skin: Skin, trial: Trial | null): string {
  if (!prop.startsWith("--")) return rounded(own, skin, trial)
  const color = skin.colors.find((c) => c.prop === prop)
  const theme = color ? themeOf(rule, skin) : null
  const value = theme === null ? undefined : color!.values[theme]
  const like = (text: string) => writtenLike(rgbOf(cssOf(text, color?.within ?? null)), own, color?.within)
  const one = [...skin.raw, ...skin.corners].find((one) => isStyles(one) && one.way.at(-1) === prop && [one.value, one.was].some((text) => text !== undefined && isSame(own, text, null)))
  if (trial?.on.some((at) => at.prop === prop && (at.theme === null ? Boolean(value ?? one) : at.theme === theme))) return trial.color && value && !isStyles(value.at.at(-1)!) ? like(trial.color) : trial.text
  if (value) return says(own, color!, theme!) && !value.was ? own : isStyles(value.at.at(-1)!) ? value.at.at(-1)!.value : like(value.color)
  return one?.was === undefined ? own : one.value
}

/** Pages that have been painted, and with what: they have to get back what they were. */
const painted = new WeakMap<Document, { skin: Skin; trial: Trial | null }>()
const isChanged = ({ colors, raw, corners }: Skin) => [...colors.flatMap(({ values }) => Object.values(values)), ...raw, ...corners].some(({ was }) => was !== undefined)

/** Shows on the page the colours and corners that the drafts have, and what is being tried on. */
export function paintSkin(doc: Document, skin: Skin, trial: Trial | null = null) {
  if (!painted.has(doc)) {
    if (!trial && !isChanged(skin)) return
    // With a new class the page gets its styles once more, the way the files have them.
    new MutationObserver(() => repaint(doc)).observe(doc.head, { childList: true, characterData: true, subtree: true })
  }
  painted.set(doc, { skin, trial })
  repaint(doc)
}
function repaint(doc: Document) {
  const { skin, trial } = painted.get(doc)!
  const props = new Set([...skin.colors.map(({ prop }) => prop), ...[...skin.raw, ...skin.corners].map(({ way }) => way.at(-1)!), ...(trial?.on.map(({ prop }) => prop) ?? [])])
  for (const rule of rulesOf(doc))
    for (const [prop, own] of rule.own) {
      if (prop.startsWith("--") && !props.has(prop)) continue
      const text = wanted(rule, prop, own, skin, trial)
      if (rule.style.getPropertyValue(prop).trim() !== text) rule.style.setProperty(prop, text, rule.style.getPropertyPriority(prop))
    }
}

/** The theme that a page shows now. */
export function themeOn(doc: Document, skin: Skin): string | null {
  if (isApp) return skin.themes.length < 2 ? (skin.themes[0]?.id ?? null) : brightnessOn(doc) || null
  const style = doc.defaultView?.getComputedStyle(doc.documentElement)
  if (!style) return null
  const counts = skin.themes.map(({ id }) => ({ id, same: skin.colors.filter((color) => color.values[id] && says(style.getPropertyValue(color.prop).trim(), color, id)).length }))
  return counts.sort((a, b) => b.same - a.same)[0]?.id ?? null
}

/** What a colour was before an edit and what it is after it. Nothing for an edit of something else. */
export function turnOf({ colors, raw }: Skin, e: Edit): [string, string] | null {
  if (e.type !== "token" || e.was === undefined) return null
  const color = colors.find(({ name, values }) => name === e.name && Object.values(values).some(({ at }) => at.some(({ file, way }) => file === e.file && String(way) === String(e.way))))
  const [was, is] = [e.was, e.value].map((text) => {
    const name = text.match(/^var\(\s*(--[\w-]+)/)?.[1] ?? text
    const near = raw.find((one) => one.name === name)?.value ?? Object.values(colors.find(({ prop }) => prop === name)?.values ?? {})[0]?.color
    return cssOf(near ?? text, color?.within ?? null)
  })
  return CSS.supports("color", was) && CSS.supports("color", is) ? [was, is] : null
}

/** Which of these colours the classes of a page name: `bg-primary/90` names "primary". The page itself and its words have the first two without any class. */
export function namedOn(doc: Document, names: string[]): Set<string> {
  const classes = new Set([...doc.querySelectorAll("[class]")].flatMap((dom) => [...dom.classList]))
  return new Set([...["background", "foreground"].filter((name) => names.includes(name)), ...namedIn(classes, names)])
}
/** The same where no class says a colour: `color: var(--accent)` in a rule about something on the page, or in the tag itself. */
export function toldOn(doc: Document, colors: Pick<SkinColor, "name" | "prop">[]): Set<string> {
  const names = new Map(colors.map(({ name, prop }) => [prop, name]))
  const found = new Set<string>()
  // What is behind the name of another colour is not on the page by that.
  const read = (css: string) => variablesIn(css.replace(/(^|;)\s*--[\w-]+\s*:[^;]*/g, "")).forEach((prop) => names.has(prop) && found.add(names.get(prop)!))
  const isThere = (selector: string) => {
    const plain = STATES.reduce(posed, selector).replaceAll(":not(*)", ":where(*)").replace(/::[\w-]+(\([^)]*\))?/g, "")
    try {
      return /[\s>+~]$|^$/.test(plain) || doc.querySelector(plain) !== null
    } catch {
      return false
    }
  }
  for (const { each, style } of rulesOn(doc)) if (style.cssText.includes("var(") && each.some(({ text }) => isThere(text))) read(style.cssText)
  for (const dom of doc.querySelectorAll('[style*="var("]')) read(dom.getAttribute("style")!)
  return found
}
function namedIn(classes: Iterable<string>, names: Iterable<string>): Set<string> {
  const wanted = new Set(names)
  const found = new Set<string>()
  for (const cls of classes) {
    let name = cls.slice(cls.lastIndexOf(":") + 1).replace(/\/.*$/, "")
    while (name.includes("-")) {
      name = name.slice(name.indexOf("-") + 1)
      if (wanted.has(name)) found.add(name)
    }
  }
  return found
}

/** What the words of a colour's name say that it is for. */
const LINES = /outline|divider|border|line/i
/** Such grounds are never what words are painted with. */
const GROUNDS = /surface|background|ground|container|card|canvas/i
/**
 * Which of the colours of an app are on its page. The looks of its widgets name some, and others are only seen there: Flutter has painted a button with them, or a bar.
 * @param css what each of them is on the page now
 * @param all what the page is painted with
 */
export function shownOn({ tree }: { tree: Tree }, { elements }: Pick<Model, "elements">, css: Map<string, string>, all: Seen | undefined): Set<string> {
  const named = namedIn(new Set([...tree.byId.keys()].flatMap((id) => elements[id]?.className?.classes.split(/\s+/) ?? [])), css.keys())
  const [grounds, inks, lines] = [all?.grounds, all?.inks, all?.lines].map((colors = []) => new Set(colors.map(paint)))
  // Two that look the same cannot be told from each other there, and then it is the one that a look names.
  const taken = new Set([...named].map((name) => `${isInk(name)} ${paint(css.get(name)!)}`))
  const seen = (name: string) => {
    const color = paint(css.get(name)!)
    if (taken.has(`${isInk(name)} ${color}`)) return false
    if (isInk(name)) return inks.has(color)
    return grounds.has(color) || (LINES.test(name) ? lines.has(color) : !GROUNDS.test(name) && inks.has(color))
  }
  const found = new Set([...css.keys()].filter((name) => named.has(name) || seen(name)))
  // White stands on many a colour, and only some of those are there.
  return new Set([...found].filter((name) => named.has(name) || !css.has(groundUnder(name) ?? "") || found.has(groundUnder(name)!)))
}
/** What a colour for words stands on: `onPrimary` on `primary`, and `AppPalette.onSuccess` on `AppPalette.success`. A part of the theme says both by itself. */
export function groundUnder(name: string): string | null {
  if (/^[a-z]\w*Theme\..*foregroundColor$/.test(name)) return name.replace(/foregroundColor$/, "backgroundColor")
  const [, home = "", first, rest] = /^(\w+\.)?on([A-Z])(\w*)$/.exec(name) ?? []
  return first ? home + first.toLowerCase() + rest.replace(/(?<=^urface)Variant$/, "") : null
}
