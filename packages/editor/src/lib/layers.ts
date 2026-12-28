// The page as a list of its blocks, and where a line of that list may be put.
import type { Model, Place } from "@/lib/api"
import { canHold, chainOf, isOpenNode, isShell, wholeOf, type Tree, type TreeNode } from "@/lib/tree"
import { isComponent } from "@/lib/words"

/** A block that repeats has one line for all its copies: they are the same code. */
export type LayerRow = { nodes: TreeNode[]; key: string; depth: number; parent: boolean }

export function layerRows(model: Model, tree: Tree | undefined, entered: string | null, closed: ReadonlySet<string>) {
  const rows: LayerRow[] = []
  const shown = (node: TreeNode) => {
    const el = model.elements[node.id]
    // Routers and providers from packages only wrap what is inside.
    if (el && !el.component && /^[A-Z]/.test(el.tag) && !el.hasClassName && node.children.length) return false
    return Boolean(el && isOpenNode(model, node, entered) && !(el.component && !isComponent(model, el)) && !(el.parent && model.elements[el.parent].props.asChild))
  }
  const lifted = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((node) => (shown(node) ? [node] : lifted(node.children)))
  const walk = (nodes: TreeNode[], depth: number, prefix: string) => {
    const copies = new Map<string, TreeNode[]>()
    for (const node of lifted(nodes)) copies.set(node.id, [...(copies.get(node.id) ?? []), node])
    ;[...copies.values()].forEach((same, i) => {
      const key = `${prefix}/${i}`
      const row = { nodes: same, key, depth, parent: false }
      rows.push(row)
      const before = rows.length
      walk(same.flatMap((node) => node.children), depth + 1, key)
      row.parent = rows.length > before
      if (closed.has(key)) rows.length = before
    })
  }
  walk(tree?.roots ?? [], 0, "")
  return rows
}

const NONE: ReadonlySet<string> = new Set()
/** What has to be opened for the line of a block to be seen. */
export function openTo(model: Model, tree: Tree, entered: string | null, closed: ReadonlySet<string>, node: TreeNode): ReadonlySet<string> {
  const key = layerRows(model, tree, entered, NONE).find((row) => row.nodes.includes(node))?.key
  return key ? new Set([...closed].filter((k) => !key.startsWith(`${k}/`))) : closed
}

export type LayerDrop = { key: string; at: "before" | "after" | "into"; place: Place }

/** Where a dragged block would go: `part` is how far down the line the pointer is, from 0 to 1. */
export function dropAt(model: Model, tree: Tree, entered: string | null, rows: LayerRow[], index: number, part: number, dragged: string, isClosed: boolean): LayerDrop | null {
  const { nodes, key, parent } = rows[index]
  const { id: held } = nodes[0]
  // Not into itself, nor into what is inside it.
  if (nodes.some((node) => chainOf(node).some((n) => n.id === dragged))) return null
  const el = model.elements[wholeOf(model, tree, held, entered)]
  const own = model.elements[dragged]
  const holds = canHold(model.elements[held]) && !isShell(model, nodes[0])
  if (holds && (!el.list || (part > 0.25 && part < 0.75))) return { key, at: "into", place: { into: held } }
  if (!el.list) return null
  // Under an open box the line is above its first block.
  if (part >= 0.5 && holds && parent && !isClosed) return { key, at: "after", place: { into: held, first: true } }
  const at = part < 0.5 ? "before" : "after"
  if (el.list === own.list && (el.unit === own.unit || el.unit === own.unit + (at === "before" ? 1 : -1))) return null
  return { key, at, place: at === "before" ? { before: el.id } : { after: el.id } }
}
