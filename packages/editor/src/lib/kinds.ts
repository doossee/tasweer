// What an element is, as far as its look goes, and what is changed most often in one like it.
import { propertyOf, tokens } from "tasweer/classes"

import type { ElementInfo } from "@/lib/api"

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
    picture: ["img", "svg", "video", "canvas"].includes(el.tag),
    box: ["button", "a", "input"].includes(el.tag) || has("bg", "borderWidth", "shadow", "radius"),
    has,
  }
}

/** The few for the bar by the element. */
export function quickOf(el: ElementInfo, dom: Element | undefined): string[] {
  const { grid, flex, text, picture, box, has } = kindOf(el, dom)
  if (text) return ["fontSize", "weight", "color", "align", ...(box ? ["radius"] : [])]
  if (grid) return ["cols", "gap", ...(has("px", "py") ? ["px", "py"] : ["p"]), "radius"]
  if (flex) return ["direction", "gap", "items", "radius"]
  if (picture) return ["w", "radius"]
  return ["bg", ...(has("px", "py") ? ["px", "py"] : ["p"]), ...(has("maxW") ? ["maxW"] : []), "radius"]
}

/** What the panel shows even while nothing is set. */
export function usualOf(el: ElementInfo, dom: Element | undefined): string[] {
  const { grid, flex, text, picture } = kindOf(el, dom)
  return [
    ...(text ? ["fontSize", "weight", "color", "align"] : []),
    ...(grid ? ["cols", "gap"] : flex ? ["direction", "items", "justify", "gap"] : []),
    ...(picture ? ["w", "h", "fit"] : ["bg"]),
    "radius",
  ]
}
