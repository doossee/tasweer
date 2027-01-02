// Room inside and outside of a block, side by side: which class decides each side, and what to write to change some of them.
import type { Changes, EditInput, Model } from "@/lib/api"
import { isFlutter } from "@/lib/flutter"
import { without } from "@/lib/preview"
import { chainTo, given, type Acting } from "@/lib/properties"
import { lookOf } from "@/lib/tree"

export type Box = "p" | "m"
export type Side = "t" | "r" | "b" | "l"
export const ALL = ["t", "r", "b", "l"] as const

export const isBox = (property: string): property is Box => property === "p" || property === "m"
export const codesOf = (box: Box) => ["", "x", "y", ...ALL].map((code) => box + code)

/** The sides that a property is about, `px` is left and right, or null for one that is about something else. */
export function sidesOf(property: string): { box: Box; codes: Side[] } | null {
  const [, box, code] = property.match(/^([pm])([xytrbl]?)$/) ?? []
  if (!box) return null
  return { box: box as Box, codes: code === "x" ? ["l", "r"] : code === "y" ? ["t", "b"] : code ? [code as Side] : [...ALL] }
}

/** Whether a place decides about a property, where `only` names those that it does. It may decide about some sides of a box and not about others. */
export const decidesOn = (only: string[] | null | undefined, property: string) => !only || (isBox(property) ? codesOf(property) : sidesOf(property) ? chainTo(property) : [property]).some((one) => only.includes(one))

/** What stands behind the name of a class for a side: "4", "auto" or "-2". */
const amount = (util: string) => util.replace(/^(-?)[pm][xytrbl]?-/, "$1")
const named = (property: string, value: string) => `${value.startsWith("-") ? "-" : ""}${property}-${value.replace(/^-/, "")}`
/** The class of another side in the words of this one: `p-4` is `px-4` for the sides. */
export const restated = (property: string, util: string) => named(property, amount(util))

/** What decides some sides together. Null when it is not the same for each of them. */
export function decides({ box, codes }: { box: Box; codes: Side[] }, find: (properties: string[]) => Acting | null): Acting | null {
  const [first, ...rest] = codes.map((code) => find(chainTo(box + code)))
  return first && rest.every((at) => at && amount(at.util) === amount(first.util)) ? first : null
}

/** The classes for four sides, as few of them as it takes, in place of those that are there. */
function classesFor(box: Box, classes: string, condition: string, sides: Record<Side, string | null>): Changes {
  const changes: Changes = Object.fromEntries(codesOf(box).filter((code) => given(classes, [code], condition)).map((code) => [`${condition}/${code}`, null]))
  const put = (code: string, value: string | null) => {
    if (value === null) return
    const util = named(box + code, value)
    changes[`${condition}/${box}${code}`] = condition ? `${condition}:${util}` : util
  }
  const { t, r, b, l } = sides
  if (t === b && l === r && t === l) put("", t)
  else {
    l === r ? put("x", l) : (put("l", l), put("r", r))
    t === b ? put("y", t) : (put("t", t), put("b", b))
  }
  return changes
}

/** Gives some sides another size, or takes it away. The others keep what the place gives them. */
export function sideChanges({ box, codes }: { box: Box; codes: Side[] }, classes: string, condition: string, util: string | null): Changes {
  const sides = Object.fromEntries(ALL.map((code) => [code, given(classes, chainTo(box + code), condition)?.util ?? null]).map(([code, own]) => [code, own && amount(own)])) as Record<Side, string | null>
  for (const code of codes) sides[code] = util && amount(util)
  return classesFor(box, classes, condition, sides)
}

const CSS = { p: "padding", m: "margin" }
const EDGE = { t: "Top", r: "Right", b: "Bottom", l: "Left" }
/**
 * A widget may have room that nobody has told it: a field and a button get theirs from the theme. Dart tells all sides together, so a change of one goes with what the others are on the page.
 * And a box that gets told for the first time where something stands in it would grow to all the room that there is, unless it is as large as what is around it says.
 */
export function withRoom(model: Pick<Model, "platform" | "elements">, edit: EditInput, domOf: (id: string) => Element | undefined): EditInput {
  if (edit.type !== "class" || !isFlutter(model)) return edit
  const classes = model.elements[edit.target]?.className?.classes ?? ""
  const boxes = (["p", "m"] as const).filter((box) => codesOf(box).some((code) => edit.changes[`/${code}`]) && !codesOf(box).some((code) => given(classes, [code], "")))
  const isPlaced = Boolean(edit.changes["/innerAt"]) && !given(classes, ["innerAt"], "")
  const dom = boxes.length || isPlaced ? domOf(edit.target) : undefined
  if (!dom) return edit
  const sidesIn = (box: Box) => {
    const look = lookOf(dom)
    return Object.fromEntries(ALL.map((side) => [side, Math.round((Number.parseFloat(look[`${CSS[box]}${EDGE[side]}` as "color"]) || 0) * 100) / 100]))
  }
  const fixed = Number(lookOf(dom).getPropertyValue("--tasweer-fixed"))
  return {
    ...edit,
    ...(boxes.length > 0 && { room: without(() => Object.fromEntries(boxes.map((box) => [box, sidesIn(box)]))) }),
    ...(isPlaced && { fixed: { x: (fixed & 1) > 0, y: (fixed & 2) > 0 } }),
  }
}
