// Several blocks at once: which of them count, and the edits that change them together.
import { tokens } from "tasweer/classes"

import { addressOf, type Around, type EditInput, type ElementInfo, type Model, type Place } from "@/lib/api"
import { isInChart } from "@/lib/charts"
import { isPiece } from "@/lib/flutter"
import { bearerOf, isBefore, neighbours, reachable, type Tree } from "@/lib/tree"
import { isComponent, labelAll, labelOf } from "@/lib/words"

/** A block as it stands in the code, with all that goes with it: a hint or a condition around a button. `picked` is what the person has selected of it, and `called` what they would say goes: the button, when it was its words. */
export type Block = ElementInfo & { picked: string; called: string }

/** In the order of the code, and without those that lie in others of them: what is done to a box is done to all in it. */
export function outermost(model: Model, ids: string[], whole: (id: string) => string): Block[] {
  const blocks = new Map(ids.map((picked) => [whole(picked), picked]))
  const inside = ({ parent }: ElementInfo): boolean => Boolean(parent && (blocks.has(parent) || inside(model.elements[parent])))
  const found = [...blocks].map(([id, picked]) => ({ ...model.elements[id], picked, called: bearerOf(model, picked) })).filter((el) => !inside(el))
  if (found.length < 2) return found
  const order = new Map(Object.keys(model.elements).map((id, i) => [id, i]))
  return found.sort((a, b) => order.get(a.id)! - order.get(b.id)!)
}

/** Which of the elements of a block is the picked one, in the order of the code. */
export const nthIn = (model: Model, { id, picked }: Block) => {
  const ids = Object.keys(model.elements)
  return ids.indexOf(picked) - ids.indexOf(id)
}
/** The same one in a copy of the block. Its elements are numbered in that order, and not each of them is one that a person picks: in an app several widgets may be one block. */
export const nthOf = (model: Model, copy: string, n: number) => {
  const ids = Object.keys(model.elements)
  const id = ids[ids.indexOf(copy) + n]
  return n && id?.replace(/\d+$/, "") === copy.replace(/\d+$/, "") ? id : copy
}

/** Whether they stand in one box, so that they can be wrapped together. */
export const inOneBox = (blocks: ElementInfo[]) => blocks.every((el) => el.list && el.list === blocks[0].list)
export const canWrap = (model: Model, blocks: ElementInfo[]) => inOneBox(blocks) && !blocks.some((el) => isInChart(model, el) || isPiece(model, el))
/** Nothing else stands between them. */
const inOneRow = (blocks: ElementInfo[]) => inOneBox(blocks) && blocks.every((el, i) => !i || isBefore(blocks[i - 1], el))

export const nameAll = (model: Model, blocks: Block[]) => labelAll(model, blocks.map((el) => el.called))
const ends = (blocks: Block[]) => ({ id: blocks[0].id, ...(blocks.length > 1 && { last: blocks.at(-1)!.id }) })

/** The first goes to the place, and the others after it, one by one. Where something keeps them apart from each other, they go together in their own row, and that with them. */
export function moveAll(model: Model, blocks: Block[], place: Place): EditInput[] {
  const goal = model.elements[addressOf(place)]
  if (blocks.length > 1 && !("into" in place) && goal?.list === blocks[0].list && inOneRow(blocks) && neighbours(model, goal).some((el) => el.gap)) return [{ type: "move", ...ends(blocks), name: nameAll(model, blocks), place }]
  return blocks.map((el, i) => ({ type: "move", id: el.id, name: labelOf(model, el.called), place: i ? { after: blocks[i - 1].id } : place }))
}

export const removeAll = (model: Model, blocks: Block[]): EditInput[] => blocks.map((el) => ({ type: "remove", id: el.id, name: labelOf(model, el.called) }))

/** A row of neighbours is copied as a whole, and others each beside itself. */
export const copyAll = (model: Model, blocks: Block[]): EditInput[] =>
  inOneRow(blocks) ? [{ type: "duplicate", ...ends(blocks), name: nameAll(model, blocks) }] : blocks.map((el) => ({ type: "duplicate", id: el.id, name: labelOf(model, el.called) }))

/** Those that stand apart come together first. */
export const wrapAll = (model: Model, blocks: Block[], direction: Around): EditInput[] => [
  ...(inOneRow(blocks) ? [] : moveAll(model, blocks, { after: blocks[0].id }).slice(1)),
  { type: "wrap", ...ends(blocks), direction, name: nameAll(model, blocks) },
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
