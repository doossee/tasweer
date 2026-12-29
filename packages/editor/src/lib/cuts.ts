// How much of a block is seen. A list that scrolls hides what has gone past its ends, and so does every box that cuts off what does not fit.
import { lookOf, rectOf, type Rect, type TreeNode } from "@/lib/tree"

const common = (a: Rect | null, b: Rect | null): Rect | null =>
  a && b ? { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) } : (a ?? b)

/** What a box lets through of the things in it. Null when it cuts nothing off. */
function openingOf(box: Element): Rect | null {
  const { overflowX, overflowY } = lookOf(box)
  const [across, down] = [overflowX, overflowY].map((way) => way !== "visible")
  if (!across && !down) return null
  const { left, top, right, bottom } = box.getBoundingClientRect()
  return { left: across ? left : -Infinity, top: down ? top : -Infinity, right: across ? right : Infinity, bottom: down ? bottom : Infinity }
}

/** Many copies of a block stand in the same boxes, and one look at each is enough. */
export type Seen = Map<Element, Rect | null>

/** The part of the page that an element can be seen in, or null for all of it. */
export function openingAt(dom: Element, seen: Seen = new Map()): Rect | null {
  const { position } = lookOf(dom)
  // The window itself holds it.
  if (position === "fixed") return null
  let box = dom.parentElement
  // What is placed by hand is held by the box that it is placed in, and goes past those between.
  if (position === "absolute") while (box && lookOf(box).position === "static" && lookOf(box).transform === "none") box = box.parentElement
  if (!box || box === dom.ownerDocument.body) return null
  if (!seen.has(box)) seen.set(box, common(openingOf(box), openingAt(box, seen)))
  return seen.get(box)!
}

/** Parts of a pixel are no part of a block. */
const LEAST = 1

/** The part of a place that is seen, or null when nothing of it is. */
export function seenPart(r: Rect | null, opening: Rect | null): Rect | null {
  const part = r && common(r, opening)
  return part && part.right - part.left >= Math.min(LEAST, r.right - r.left) && part.bottom - part.top >= Math.min(LEAST, r.bottom - r.top) ? part : null
}

/** The part of blocks that is seen, or null when nothing of them is. Some show nothing at all, and have no place on the page. */
export function partOf(nodes: TreeNode[], seen?: Seen): Rect | null {
  const [r, dom] = [rectOf(nodes), nodes.flatMap((n) => n.doms).at(0)]
  return r && dom ? seenPart(r, openingAt(dom, seen)) : null
}

/** Which sides of a place are out of sight. */
export const isCut = (r: Rect, part: Rect) => ({
  left: part.left - r.left >= LEAST, top: part.top - r.top >= LEAST, right: r.right - part.right >= LEAST, bottom: r.bottom - part.bottom >= LEAST,
})
