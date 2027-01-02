// What an element is, as far as its look goes, and what is changed most often in one like it.
import { MADE, propertyOf, splitClass, tokens } from "tasweer/classes"

import type { ComponentInfo, ElementInfo, Model, Slot, Theme } from "@/lib/api"
import { ownOf } from "@/lib/copies"
import { isButton, isFlutter, widgetsAt } from "@/lib/flutter"
import { acting } from "@/lib/properties"
import { lookOf, speaks } from "@/lib/tree"
import { wornBy } from "@/lib/ways"

/** What a place decides for a component that stands in it. */
export const PLACING = ["display", "m", "w", "maxW", "minW", "h", "stretch", "grow", "shrink", "span", "self", "position", "top", "right", "bottom", "left", "z", "items", "justify"]
/** What this copy of a component has already been given of its own. It wins over the component, so it can only be changed here. */
export const ownLook = (classes: string) => (tokens(classes) as string[]).flatMap((cls) => propertyOf(splitClass(cls).util) ?? [])

/** A window over the page. It takes no room among the others, so there is nothing to stand in a row with. */
export const isAfloat = (dom: Element | undefined) => [dom, dom?.firstElementChild].some((d) => d?.ownerDocument.defaultView?.getComputedStyle(d).position === "fixed")

/** It is a component that does nothing with the classes it is given, or a widget of Flutter that has nothing to change in its look. */
export const isDeaf = (model: Model, el: ElementInfo) => (isFlutter(model) ? !el.className : !el.hasClassName && el.component !== null && !model.components[el.component].takesClass)
/** A copy of a widget that is told its look right where it stands, `AppButton(color: …)`. A component of a site has that inside, one for all of its copies. */
export const hasOwnLook = (model: Model, el: ElementInfo) => isFlutter(model) && [...(el.className?.can ?? []), ...(el.className?.busy ?? [])].some((property) => !PLACING.includes(property))
/** What nothing in the code says of a block of Flutter yet, and what it can have all the same: the background of a text, the width of a button. */
const madeFor = ({ makes = [] }: Slot): string[] => makes.flatMap((kind) => MADE[kind])
/** The properties that a place decides about, where those are not all of them. A widget of Flutter knows itself what it has, and what of that its code picks. */
export const onlyIn = (slot: Slot, isInstance: boolean): string[] | undefined => {
  const { can, busy = [], classes } = slot
  return can ? [...new Set([...can, ...busy, ...madeFor(slot)])] : isInstance ? [...PLACING, ...ownLook(classes)] : undefined
}
/** What of it a hand can change on the page. What the code picks stays as it is, and so does what this copy of a component says itself. */
export function inHand(model: Model, slot: Slot, isInstance: boolean, dom: Element | undefined): string[] | null {
  const { busy = [], own = {} } = slot
  // A button of an app draws itself as high as it is told. All else may hold more than fits, and gets no lower than that.
  const isPressed = isFlutter(model) && dom && widgetsAt(dom).some((id) => model.elements[id] && isButton(model.elements[id]))
  return onlyIn(slot, isInstance)?.filter((property) => !busy.includes(property) && !own[property] && !(isPressed && property === "minH")) ?? null
}
/** The same for several of them together: what one of them has and another does not is no business of all. */
export function onlyInAll(slots: Slot[], areInstances: boolean, isOneKind: boolean): string[] | undefined {
  const [first, ...others] = slots.map((slot) => (slot.can ? onlyIn(slot, false)! : null))
  if (first) return first.filter((property) => others.every((list) => list?.includes(property)))
  return areInstances ? [...PLACING, ...(isOneKind ? slots.flatMap((slot) => ownLook(slot.classes)) : [])] : undefined
}
/** A part of the design system is looked at apart from the pages, with all its variants side by side. An app of Flutter has no place for that yet, and it is opened where it stands. */
export const isStaged = (model: Model, key: string | null | undefined) => !isFlutter(model) && Boolean(key && model.components[key]?.system)
/** The block that dresses an element. A component that is used once is a block like any other for whoever looks at the page, and what it looks like stands in the one that it starts with. */
export function wearerOf(model: Model, el: ElementInfo, dom: Element | undefined): ElementInfo {
  const component = el.component ? model.components[el.component] : null
  // Where classes do nothing, there is no point in handing it some.
  if (isFlutter(model) || component?.kind !== "single" || (component.takesClass && !model.theme.mute)) return el
  const starts = Object.values(model.elements).filter((one) => one.owner === el.component && !one.parent)
  const start = starts.length > 1 ? starts.find((one) => one.id === (dom as HTMLElement | undefined)?.dataset.tsv) : starts[0]
  return start ? wearerOf(model, start, dom) : el
}
/** Where the classes of an element are, or can be. Nothing when all of them come from somewhere else, and when classes do nothing on the site. */
export function slotOf(model: Model, of: ElementInfo, dom: Element | undefined): Slot | null {
  if (model.theme.mute) return null
  const el = wearerOf(model, of, dom)
  if (el.className) {
    const taken = isFlutter(model) && dom && lookOf(dom).getPropertyValue("--taken")
    const own = ownOf(model, el, dom)
    return { ...wornBy(el.className, dom, Boolean(el.component)), ...(taken && { taken: taken.split(" ") }), ...(Object.keys(own).length > 0 && { own }) }
  }
  return el.hasClassName || el.chart === "part" || isDeaf(model, el) ? null : { target: el.id, classes: "" }
}

/** The names that the code asks for the texts of an element by. A component that is told none in its tag has its own. */
export const keysOf = (model: Model, el: ElementInfo) =>
  el.phrases.length || !el.component ? el.phrases : [...new Set(Object.values(model.elements).flatMap((e) => (e.owner === el.component ? e.phrases : [])))]

/** What a copy of a component is told in its tag. */
export const propsIn = (el: ElementInfo) => Object.fromEntries(Object.entries(el.props).map(([name, value]) => [name, String(value)]))
/** The block that a component starts with. */
export const rootOf = (model: Model, component: ComponentInfo) => Object.values(model.elements).find((el) => el.owner === component.key && !el.parent)

/** The code itself has classes there. Without them it is only a place for some, beside those that a component is given from outside. */
export const isWorded = (slot: Slot | null | undefined) => Boolean(slot && (slot.classes || slot.parts?.flat().some(Boolean)))
/** The file of the component has classes that say how it looks. */
export const hasClasses = ({ slot, cva }: ComponentInfo) => isWorded(slot) || Boolean(cva?.base || Object.values(cva?.groups ?? {}).some((values) => Object.values(values).some(Boolean)))

/** The file of the component has no classes to change its look by, or they do nothing on the site, and where that comes from is only seen on a page. `why` says so to the person, and `ask` is the beginning of a request to Claude. */
export function fixedLook(model: Model, component: ComponentInfo): { why: string; ask: string } | null {
  const { name, system, usages } = component
  const ask = `Измени вид ${name}: `
  if (isFlutter(model) || (!model.theme.mute && (!system || hasClasses(component)))) return null
  return { why: usages.length ? `Вид ${name} меняется прямо на странице, где он стоит.` : `${name} пока нигде не стоит. Поставьте его на страницу, и там меняется любая его часть.`, ask }
}

/** What says how words look. */
const TYPE = ["typo", "font", "fontSize", "weight", "color", "align", "leading", "tracking", "letters", "italic", "line", "long"]

/** A field shows words too: those that are typed there, or are to be. */
const isField = (el: ElementInfo, dom: Element | undefined) => {
  const name = dom?.localName ?? el.tag
  return /^(textarea|select)$/.test(name) || (name === "input" && !/^(checkbox|radio|range|file|color|image)$/.test(String((dom as HTMLInputElement | undefined)?.type ?? el.props.type ?? "text")))
}

export function kindOf(el: ElementInfo, dom: Element | undefined) {
  const classes = (tokens(el.className?.classes ?? "") as string[]).map(splitClass).flatMap(({ mod, util }) => (mod ? [] : [util]))
  const has = (...properties: string[]) => classes.some((cls) => properties.includes(propertyOf(cls) ?? ""))
  const grid = classes.some((cls) => cls === "grid" || cls === "inline-grid")
  const flex = classes.some((cls) => cls === "flex" || cls === "inline-flex")
  const said = classes.flatMap((cls) => propertyOf(cls) ?? [])
  /** All that its code says of it is how words look: `<p className="text-sm"><Money value={sum} /></p>`. */
  const isWords = said.some((property) => TYPE.includes(property)) && said.every((property) => TYPE.includes(property) || PLACING.includes(property.replace(/^m\w$/, "m")))
  return {
    grid,
    flex,
    // What comes from code may be words as well as blocks, and only the page knows.
    text: isField(el, dom) || el.texts.length > 0 || el.phrases.length > 0 || Boolean(dom && (speaks(dom) || (isWords && !grid && !flex && dom.textContent!.trim()))),
    // The component of a framework that shows a picture: `Image` of Next.
    picture: ["img", "video", "canvas"].includes(el.tag) || (!el.component && dom?.localName === "img"),
    box: ["button", "a", "input"].includes(el.tag) || has("bg", "borderWidth", "shadow", "radius"),
    has,
  }
}

/** An icon has nothing but its size and its colour, and a line of its drawing not even that. */
const isDrawing = (el: ElementInfo, dom: Element | undefined) => Boolean(el.icon) || el.tag === "svg" || (!el.component && dom?.localName === "svg")
const isLine = (dom: Element | undefined) => Boolean(dom?.parentElement?.closest("svg"))

/** A box and words in one. */
const BUTTON = ["bg", "color", "fontSize", "radius"]
/** Where only some of the look can be changed, those that count most go first. Sizes are for what has little else. */
const FIRST = ["fontSize", "weight", "size", "cols", "direction", "gap", "gapX", "gapY", "items", "bg", "color", "innerAt", "align", "p", "radius", "fit", "opacity", "aspect"]
const SIZES = ["w", "h", "maxW"]
/** What each block has on a site, and a person looks for first. */
const DRESS = ["bg", "radius"]
/** With one of these a block may be larger than what is in it, and that has a place there. */
const ROOMY = ["w", "h", "size", "minW", "minH", "aspect", "stretch"]
const USUAL = ["typo", "fontSize", "weight", "color", "align", "size", "cols", "direction", "items", "justify", "gap", "gapX", "gapY", "bg", "radius", "fit", "opacity", "aspect"]
/** So many have room in the bar. */
const FEW = 4

/** What a copy of a component has been given of its own wins over the component, so the bar at it has that: the few of it that are changed most often. */
export const quickOwn = (classes: string, width: number, theme: Theme) =>
  FIRST.flatMap((property) => (property === "p" ? ["p", "px", "py"] : property)).filter((property) => acting(classes, [property], width, theme)).slice(0, FEW)

/** The few for the bar by the element. */
export function quickOf(el: ElementInfo, dom: Element | undefined): string[] {
  const { can, classes = "" } = el.className ?? {}
  if (can) {
    if (BUTTON.every((property) => can.includes(property))) return BUTTON
    const there = (list: string[]) => list.filter((property) => can.includes(property))
    const first = there(FIRST)
    const byPairs = /(^| )p[xy]-/.test(classes)
    return [...first, ...(first.length < 3 ? there(SIZES) : [])].flatMap((property) => (property === "p" && byPairs ? ["px", "py"] : property)).slice(0, FEW)
  }
  if (isLine(dom)) return []
  if (isDrawing(el, dom)) return ["size", "color"]
  const { grid, flex, text, picture, box, has } = kindOf(el, dom)
  if (isField(el, dom)) return BUTTON
  if (text) return ["fontSize", "weight", "color", "align", ...(box ? ["radius"] : [])]
  if (grid) return ["cols", "gap", ...(has("px", "py") ? ["px", "py"] : ["p"]), "radius"]
  if (flex) return ["direction", "gap", "items", "radius"]
  if (picture) return ["w", "radius"]
  return ["bg", ...(has("px", "py") ? ["px", "py"] : ["p"]), ...(has("maxW") ? ["maxW"] : []), "radius"]
}

/** What the panel shows even while nothing is set. `pair`: the design system has one class for the width and the height. */
export function usualOf(el: ElementInfo, dom: Element | undefined, pair: boolean): string[] {
  const { can, classes = "" } = el.className ?? {}
  if (can) {
    const may = [...can, ...madeFor(el.className!)]
    // A row or a column says itself where its blocks stand.
    const isRoomy = !can.includes("direction") && (tokens(classes) as string[]).some((cls) => ROOMY.includes(propertyOf(cls) ?? ""))
    return [...new Set([...[...USUAL, ...(can.includes("bg") ? [] : SIZES)].filter((property) => can.includes(property)), ...[...DRESS, ...(isRoomy ? ["innerAt"] : [])].filter((property) => may.includes(property))])]
  }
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
