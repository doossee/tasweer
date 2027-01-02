// The page as a list of its blocks, and where a line of that list may be put.
import type { Model, Place } from "@/lib/api"
import { smallName } from "@/lib/flutter"
import { chainOf, hasSpot, homeOf, homesOf, isBefore, isBox, isDressed, isGap, isOpenNode, isPassage, wholeOf, type Tree, type TreeNode } from "@/lib/tree"
import { isComponent } from "@/lib/words"

/** A block that repeats has one line for all its copies: they are the same code. */
export type LayerRow = { nodes: TreeNode[]; key: string; depth: number; parent: boolean }

/** Closed components whose insides are in the list too, by the blocks that they stand in. */
export type Insides = ReadonlyMap<string, string>
/** The insides of a component are there while a part of it is worked on. */
export const insidesOf = (model: Model, node: TreeNode | null, entered: string | null): Insides => new Map(homesOf(model, node, entered).map(({ home, place }) => [place.id, home]))

export function layerRows(model: Model, tree: Tree | undefined, entered: string | null, insides: Insides, closed: ReadonlySet<string>) {
  const rows: LayerRow[] = []
  const shown = (node: TreeNode, open: (string | null)[], above: ReadonlySet<string>) => {
    const el = model.elements[node.id]
    if (!el || isPassage(model, node) || isGap(model, node)) return false
    // What a page hands to the frame around it, its title say, makes the same block of both.
    if (above.has(node.id) && el.owner !== el.component) return false
    return open.some((home) => isOpenNode(model, node, home)) && !(el.component && !isComponent(model, el)) && !isDressed(model, node)
  }
  type Found = { node: TreeNode; open: (string | null)[] }
  const under = ({ node, open }: Found, above: ReadonlySet<string>): Found[] => {
    const home = insides.get(node.id)
    const all = home ? [...open, home] : open
    return node.children.flatMap((child) => (shown(child, all, above) ? [{ node: child, open: all }] : under({ node: child, open: all }, above)))
  }
  const walk = (found: Found[], depth: number, prefix: string, above: ReadonlySet<string>) => {
    const copies = new Map<string, Found[]>()
    for (const one of found) copies.set(one.node.id, [...(copies.get(one.node.id) ?? []), one])
    for (const [id, same] of copies) {
      const key = `${prefix}/${id}`
      const row = { nodes: same.map(({ node }) => node), key, depth, parent: false }
      rows.push(row)
      const before = rows.length
      const all = new Set([...above, id])
      walk(same.flatMap((one) => under(one, all)), depth + 1, key, all)
      row.parent = rows.length > before
      if (closed.has(key)) rows.length = before
    }
  }
  if (tree) walk(under({ node: { id: "", parent: null, children: tree.roots, doms: [] }, open: [entered] }, new Set()), 0, "", new Set())
  return rows
}

const NONE: ReadonlySet<string> = new Set()
/** What has to be opened for the line of a block to be seen. */
export function openTo(model: Model, tree: Tree, entered: string | null, insides: Insides, closed: ReadonlySet<string>, node: TreeNode): ReadonlySet<string> {
  const key = layerRows(model, tree, entered, insides, NONE).find((row) => row.nodes.includes(node))?.key
  return key ? new Set([...closed].filter((k) => !key.startsWith(`${k}/`))) : closed
}

export type LayerDrop = { key: string; at: "before" | "after" | "into"; place: Place }

/** Where a dragged block would go: `part` is how far down the line the pointer is, from 0 to 1. */
export function dropAt(model: Model, tree: Tree, entered: string | null, rows: LayerRow[], index: number, part: number, dragged: string, isClosed: boolean): LayerDrop | null {
  const { nodes, key, parent } = rows[index]
  const { id: held } = nodes[0]
  // Not into itself, nor into what is inside it.
  if (nodes.some((node) => chainOf(node).some((n) => n.id === dragged))) return null
  const el = model.elements[wholeOf(model, tree, held, homeOf(model, held, entered))]
  const own = model.elements[dragged]
  const holds = isBox(model, nodes[0])
  const hasRoom = hasSpot(model, nodes[0], smallName(own))
  if ((holds || hasRoom) && (!el.list || (part > 0.25 && part < 0.75))) return { key, at: "into", place: { into: held, ...(hasRoom && { first: true }) } }
  if (!el.list) return null
  // Under an open box the line is above its first block.
  if (part >= 0.5 && holds && parent && !isClosed) return { key, at: "after", place: { into: held, first: true } }
  const at = part < 0.5 ? "before" : "after"
  if (el === own || (at === "before" ? isBefore(own, el) : isBefore(el, own))) return null
  return { key, at, place: at === "before" ? { before: el.id } : { after: el.id } }
}
