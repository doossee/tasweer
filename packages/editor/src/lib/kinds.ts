// What an element is, as far as its look goes, and what is changed most often in one like it.
import { propertyOf, splitClass, tokens } from "tasweer/classes"

import type { ComponentInfo, ElementInfo, Model, Slot } from "@/lib/api"
import { wornBy } from "@/lib/ways"

/** What a place decides for a component that stands in it. */
export const PLACING = ["display", "m", "w", "maxW", "minW", "h", "stretch", "grow", "shrink", "span", "self", "position", "top", "right", "bottom", "left", "z", "items", "justify"]
/** What this copy of a component has already been given of its own. It wins over the component, so it can only be changed here. */
export const ownLook = (classes: string) => (tokens(classes) as string[]).flatMap((cls) => propertyOf(splitClass(cls).util) ?? [])

/** A window over the page. It takes no room among the others, so there is nothing to stand in a row with. */
export const isAfloat = (dom: Element | undefined) => [dom, dom?.firstElementChild].some((d) => d?.ownerDocument.defaultView?.getComputedStyle(d).position === "fixed")

/** It is a component that does nothing with the classes it is given. */
export const isDeaf = (model: Model, el: ElementInfo) => !el.hasClassName && el.component !== null && !model.components[el.component].takesClass
/** Why the look of a block is not changed here on a site without Tailwind. */
export const MUTE = "На этом сайте нет Tailwind, а вид здесь меняется его классами."
/** Where the classes of an element are, or can be. Nothing when all of them come from somewhere else, and when classes do nothing on the site. */
export function slotOf(model: Model, el: ElementInfo, dom: Element | undefined): Slot | null {
  if (model.theme.mute) return null
  if (el.className) return wornBy(el.className, dom, Boolean(el.component))
  return el.hasClassName || isDeaf(model, el) ? null : { target: el.id, classes: "" }
}

/** The names that the code asks for the texts of an element by. A component that is told none in its tag has its own. */
export const keysOf = (model: Model, el: ElementInfo) =>
  el.phrases.length || !el.component ? el.phrases : [...new Set(Object.values(model.elements).flatMap((e) => (e.owner === el.component ? e.phrases : [])))]

/** The block that a component starts with. */
export const rootOf = (model: Model, component: ComponentInfo) => Object.values(model.elements).find((el) => el.owner === component.key && !el.parent)

/** The file of the component has no classes to change its look by. `why` says so to the person, and `ask` is the beginning of a request to Claude. */
export function fixedLook(model: Model, component: ComponentInfo): { why: string; ask: string } | null {
  const { name, system, slot, cva } = component
  if (model.theme.mute) return { why: MUTE, ask: `Измени вид ${name}: ` }
  if (!system || slot || cva?.base || Object.values(cva?.groups ?? {}).some((values) => Object.values(values).some(Boolean))) return null
  const root = rootOf(model, component)
  // Variants without classes go on to a component from outside of the project. `Comp` of shadcn is a tag in a variable, and parts of Radix have no look.
  return cva?.typed && root && !root.component && /^(?!Comp|Slot)[A-Z]\w*$/.test(root.tag)
    ? { why: `Цвет, скругление и форму ${name} задаёт тема библиотеки, одна на весь сайт.`, ask: `Измени в теме библиотеки вид ${name}: ` }
    : { why: `Вид ${name} собирается в коде, здесь его не изменить.`, ask: `Измени вид ${name}: ` }
}

/** Words straight in the element, not in the blocks that it holds. */
const speaks = (dom: Element) => [...dom.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim())

export function kindOf(el: ElementInfo, dom: Element | undefined) {
  const classes: string[] = tokens(el.className?.classes ?? "")
  const has = (...properties: string[]) => classes.some((cls) => properties.includes(propertyOf(cls) ?? ""))
  const grid = classes.some((cls) => cls === "grid" || cls === "inline-grid")
  const flex = classes.some((cls) => cls === "flex" || cls === "inline-flex")
  return {
    grid,
    flex,
    // What comes from code may be words as well as blocks, and only the page knows.
    text: el.texts.length > 0 || el.phrases.length > 0 || (el.dynamicText && !!dom && speaks(dom)),
    // The component of a framework that shows a picture: `Image` of Next.
    picture: ["img", "video", "canvas"].includes(el.tag) || (!el.component && dom?.localName === "img"),
    box: ["button", "a", "input"].includes(el.tag) || has("bg", "borderWidth", "shadow", "radius"),
    has,
  }
}

/** An icon has nothing but its size and its colour, and a line of its drawing not even that. */
const isDrawing = (el: ElementInfo, dom: Element | undefined) => Boolean(el.icon) || el.tag === "svg" || (!el.component && dom?.localName === "svg")
const isLine = (dom: Element | undefined) => Boolean(dom?.parentElement?.closest("svg"))

/** The few for the bar by the element. */
export function quickOf(el: ElementInfo, dom: Element | undefined): string[] {
  if (isLine(dom)) return []
  if (isDrawing(el, dom)) return ["size", "color"]
  const { grid, flex, text, picture, box, has } = kindOf(el, dom)
  if (text) return ["fontSize", "weight", "color", "align", ...(box ? ["radius"] : [])]
  if (grid) return ["cols", "gap", ...(has("px", "py") ? ["px", "py"] : ["p"]), "radius"]
  if (flex) return ["direction", "gap", "items", "radius"]
  if (picture) return ["w", "radius"]
  return ["bg", ...(has("px", "py") ? ["px", "py"] : ["p"]), ...(has("maxW") ? ["maxW"] : []), "radius"]
}

/** What the panel shows even while nothing is set. `pair`: the design system has one class for the width and the height. */
export function usualOf(el: ElementInfo, dom: Element | undefined, pair: boolean): string[] {
  const { grid, flex, text, picture, has } = kindOf(el, dom)
  if (isLine(dom)) return []
  if (isDrawing(el, dom)) return [...(pair && !has("w", "h") ? ["size"] : ["w", "h"]), "color"]
  return [
    ...(text ? ["fontSize", "weight", "color", "align"] : []),
    ...(grid ? ["cols", "gap"] : flex ? ["direction", "items", "justify", "gap"] : []),
    ...(picture ? ["w", "h", "fit"] : ["bg"]),
    "radius",
  ]
}
