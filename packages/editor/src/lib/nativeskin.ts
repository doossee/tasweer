// The colours of an app on React Native where they are seen: which of its themes a page shows, which of the names stand there, and how the page looks with another colour behind one of them.
import { useEffect, useState } from "react"
import { aboutOf } from "tasweer/native"

import { getSheets, type Model, type NativeLooks, type Skin, type SkinColor } from "@/lib/api"
import { paint } from "@/lib/colors"
import { reactIn } from "@/lib/marks"
import { isInk } from "@/lib/names"
import { objectsIn } from "@/lib/native"
import type { Trial } from "@/lib/skin"
import { HOST_TAGS, lookOf, speaks, type Fiber } from "@/lib/tree"

/** What the code of an app on React Native says of its styles. Null for any other project. */
export function useLooks(model: Model): NativeLooks | null {
  const [looks, setLooks] = useState<NativeLooks | null>(null)
  useEffect(() => {
    if (!model.theme.native) return
    let isLate = false
    getSheets().then(({ native }) => void (isLate || setLooks(native ?? null)), () => {})
    return () => void (isLate = true)
  }, [model])
  return looks
}

/** A colour that an element of the page has by its name, in these lines. `value` is what the app has for it now. Where the code works out which one it takes, `theme[type]`, there is no name. */
export type Spot = { dom: HTMLElement; name: string | null; lines: string[]; value: string }

/** All on the page that the code gives one of its colours. */
export function spotsOn(doc: Document, { places }: NativeLooks): Spot[] {
  const made = (doc.defaultView as (Window & { __tasweerLook?: { of(style: object): string | undefined } }) | null)?.__tasweerLook
  const spots: Spot[] = []
  const add = (dom: HTMLElement, style: Record<string, unknown>) => {
    const place = places[made!.of(style) ?? ""]
    for (const [name, value] of place ? Object.entries(style) : [])
      if (typeof value === "string" && /color$/i.test(name) && (place.paints?.[name] || place.says[name] === 0)) spots.push({ dom, name: place.paints?.[name] ?? null, lines: aboutOf(name).lines, value })
  }
  /** The component nearest to an element tells it its style. */
  const walk = (first: Fiber | null, style: unknown) => {
    for (let fiber = first; fiber; fiber = fiber.sibling) {
      const isHost = HOST_TAGS.has(fiber.tag)
      if (isHost) for (const one of objectsIn(style)) add(fiber.stateNode as HTMLElement, one)
      const props = fiber.memoizedProps
      walk(fiber.child, isHost ? null : props && typeof props === "object" && ("style" in props || props["data-tsv"]) ? props.style : style)
    }
  }
  if (made) for (const at of [doc, ...doc.querySelectorAll("body, body > *")]) walk(reactIn(at), null)
  return spots
}

const DARK = "(prefers-color-scheme: dark)"
/** The theme that a page shows: the one whose colours it has. An app may have chosen that itself. Without any of them it is the one for what the computer has. */
export function nativeTheme(doc: Document, { themes, colors }: Skin, spots: Spot[]): string {
  const themed = colors.filter(({ isConst }) => !isConst)
  const counts = new Map(themes.map(({ id }) => [id, 0]))
  for (const spot of spots)
    for (const { id } of themes) if (themed.some(({ name, values }) => (spot.name ?? name) === name && values[id] && paint(values[id].color) === paint(spot.value))) counts.set(id, counts.get(id)! + 1)
  const most = Math.max(...counts.values())
  const best = [...counts].flatMap(([id, n]) => (n === most ? [id] : []))
  const usual = doc.defaultView?.matchMedia(DARK).matches ? "dark" : ""
  return best.includes(usual) ? usual : best[0]
}
/** Tells the pages that the computer is dark, or that it is light, and with null what it really is: a page asks the frame around it. */
export const turnFrames = (isDark: boolean | null) => {
  for (const frame of document.querySelectorAll("iframe")) frame.style.colorScheme = isDark === null ? "" : isDark ? "dark" : "light"
}

/** Which of these colours are on a page: by their names, or by what it is painted with, since the code may choose one of them by itself. */
export function paintedOn(doc: Document, spots: Spot[], css: Map<string, string>): Set<string> {
  const [grounds, inks] = [new Set<string>(), new Set<string>()]
  for (const dom of doc.body.querySelectorAll("*")) {
    const style = lookOf(dom)
    grounds.add(paint(style.backgroundColor))
    for (const side of ["Top", "Right", "Bottom", "Left"] as const) if (Number.parseFloat(style[`border${side}Width`]) > 0) grounds.add(paint(style[`border${side}Color`]))
    if (speaks(dom)) inks.add(paint(style.color))
    if (dom.localName === "svg" || dom.closest("svg")) for (const line of [style.fill, style.stroke, style.color]) if (line !== "none") inks.add(paint(line))
  }
  const named = new Set<string | null>(spots.map(({ name }) => name))
  return new Set([...css].flatMap(([name, color]) => (named.has(name) || inks.has(paint(color)) || (!isInk(name) && grounds.has(paint(color))) ? [name] : [])))
}

/** Blocks with colours that stand in the code by themselves, where the app has names for its colours: one of those that have such a style, and the colours by what they are for. */
export function plainIn(model: Model, { places }: NativeLooks): { id: string; colors: [name: string, value: string][] }[] {
  const found = new Map<string, [string, string][]>()
  for (const { plain, by } of Object.values(places)) {
    const id = plain && by.find((id) => { const owner = model.elements[id]?.owner; return owner && !model.components[owner]?.system })
    if (id) found.set(id, [...(found.get(id) ?? []), ...Object.entries(plain!)])
  }
  return [...found].map(([id, colors]) => ({ id, colors }))
}

/** What a colour for words stands on: `colors.onPrimary` on `colors.primary`, and all other words on the background. */
export function groundOf(name: string): string | null {
  const [, home, own] = name.match(/^(.*?)([^.]+)$/)!
  const on = own.match(/^on([A-Z]\w*)$/)?.[1]
  if (on) return home + on[0].toLowerCase() + on.slice(1)
  const under = own.match(/^(.+?)[-_]?(foreground|text)$/i)?.[1]
  return under ? home + under : isInk(name) ? home + (own === own.toUpperCase() ? "BACKGROUND" : "background") : null
}
export const pairIn = (colors: SkinColor[], name: string) => colors.find((one) => one.name === groundOf(name)) ?? colors.find((one) => groundOf(one.name) === name)

/** So often and so long a page is asked whether it has got another colour from the code. */
const [ASKED, WAITED] = [50, 3000]
/** Resolves once a page has the colour that has been tried on it, so that nothing jumps in between. */
export async function hasCome(doc: Document, looks: NativeLooks, { color, on }: Trial): Promise<void> {
  const names = new Set(on.map(({ prop }) => prop))
  for (let waited = 0; waited < (laid.length && WAITED); waited += ASKED) {
    if (spotsOn(doc, looks).some(({ name, value }) => (name === null || names.has(name)) && paint(value) === paint(color!))) return
    await new Promise((done) => setTimeout(done, ASKED))
  }
}

type Said = [style: CSSStyleDeclaration, line: string, value: string, priority: string]
let laid: Said[] = []
/** Shows another colour wherever the page has one of these names, and with null all as it is. What the page has written there itself since then stays. */
export function tryNative(pages: { doc: Document; spots: Spot[] }[], { themes, colors }: Skin, trial: Trial | null) {
  for (const [style, line, value, priority] of laid) if (style.getPropertyPriority(line)) style.setProperty(line, value, priority)
  laid = []
  if (!trial?.color) return
  for (const { doc, spots } of pages) {
    const theme = nativeTheme(doc, { themes, colors } as Skin, spots)
    const isNow = (one: Trial["on"][number]) => one.theme === null || one.theme === theme || colors.some(({ name, isConst }) => isConst && name === one.prop)
    const names = new Set(trial.on.flatMap((one) => (isNow(one) ? [one.prop] : [])))
    // What has no name there is taken to be the only one that looks so.
    const alike = (value: string) => colors.filter(({ values }) => values[theme] && paint(values[theme].color) === paint(value))
    for (const { dom, name, lines, value } of spots) {
      const own = name ?? (alike(value).length === 1 ? alike(value)[0].name : null)
      if (own === null || !names.has(own) || !dom.isConnected) continue
      // Another style may say the same line, and then this one is not seen.
      const seen = lines.filter((line) => paint(lookOf(dom).getPropertyValue(line)) === paint(value))
      for (const line of seen) {
        laid.push([dom.style, line, dom.style.getPropertyValue(line), dom.style.getPropertyPriority(line)])
        dom.style.setProperty(line, trial.color, "important")
      }
    }
  }
}
