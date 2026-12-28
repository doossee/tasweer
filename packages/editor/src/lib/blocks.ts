// Several blocks at once: which of them count, and the edits that change them together.
import { tokens } from "tasweer/classes"

import type { EditInput, ElementInfo, Model, Place } from "@/lib/api"
import { reachable, type Tree } from "@/lib/tree"
import { isComponent, labelAll, labelOf } from "@/lib/words"

/** In the order of the code, and without those that lie in others of them: what is done to a box is done to all in it. */
export function outermost(model: Model, ids: string[]): ElementInfo[] {
  if (ids.length < 2) return ids.map((id) => model.elements[id])
  const all = new Set(ids)
  const inside = ({ parent }: ElementInfo): boolean => Boolean(parent && (all.has(parent) || inside(model.elements[parent])))
  const order = new Map(Object.keys(model.elements).map((id, i) => [id, i]))
  return ids.map((id) => model.elements[id]).filter((el) => !inside(el)).sort((a, b) => order.get(a.id)! - order.get(b.id)!)
}

/** Whether they stand in one box, so that they can be wrapped together. */
export const inOneBox = (blocks: ElementInfo[]) => blocks.every((el) => el.list && el.list === blocks[0].list)
/** Nothing else stands between them. */
const inOneRow = (blocks: ElementInfo[]) => inOneBox(blocks) && blocks.every((el, i) => !i || el.unit === blocks[i - 1].unit + 1)

const ids = (blocks: ElementInfo[]) => blocks.map((el) => el.id)
const ends = (blocks: ElementInfo[]) => ({ id: blocks[0].id, ...(blocks.length > 1 && { last: blocks.at(-1)!.id }) })

/** The first goes to the place, and the others after it, one by one. */
export const moveAll = (model: Model, blocks: ElementInfo[], place: Place): EditInput[] =>
  blocks.map((el, i) => ({ type: "move", id: el.id, name: labelOf(model, el.id), place: i ? { after: blocks[i - 1].id } : place }))

export const removeAll = (model: Model, blocks: ElementInfo[]): EditInput[] => blocks.map((el) => ({ type: "remove", id: el.id, name: labelOf(model, el.id) }))

/** A row of neighbours is copied as a whole, and others each beside itself. */
export const copyAll = (model: Model, blocks: ElementInfo[]): EditInput[] =>
  inOneRow(blocks) ? [{ type: "duplicate", ...ends(blocks), name: labelAll(model, ids(blocks)) }] : blocks.map((el) => ({ type: "duplicate", id: el.id, name: labelOf(model, el.id) }))

/** Those that stand apart come together first. */
export const wrapAll = (model: Model, blocks: ElementInfo[], direction: "row" | "column"): EditInput[] => [
  ...(inOneRow(blocks) ? [] : moveAll(model, blocks, { after: blocks[0].id }).slice(1)),
  { type: "wrap", ...ends(blocks), direction, name: labelAll(model, ids(blocks)) },
]

const looksOf = (el: ElementInfo) => tokens(el.className?.classes ?? "").sort().join(" ")
/** What is made the same way on this page: other copies of the component, or the same tag with the same classes. */
export function alike(model: Model, tree: Tree, id: string, entered: string | null): string[] {
  const el = model.elements[id]
  const looks = looksOf(el)
  if (!looks && !isComponent(model, el)) return [id]
  const same = (o: ElementInfo | undefined) => o && o.tag === el.tag && o.component === el.component && (isComponent(model, el) || looksOf(o) === looks)
  const others = [...tree.byId].filter(([other, nodes]) => other !== id && same(model.elements[other]) && nodes.some((n) => reachable(model, n, entered) === n))
  return [id, ...others.map(([other]) => other)]
}
