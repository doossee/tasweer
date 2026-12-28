// How far one block of the page is from another, or from the edges of the one that it stands in.
import type { Rect } from "@/lib/tree"

export type Distance = {
  way: "x" | "y"
  /** Goes from one block to the other. */
  line: Rect
  size: number
  /** Leads from the line to a block that it goes past. */
  guide: Rect | null
}

/** Less than that is not seen, and comes from parts of a pixel. */
const HAIR = 0.5
const holds = (out: Rect, inner: Rect) => out.left <= inner.left + HAIR && out.right >= inner.right - HAIR && out.top <= inner.top + HAIR && out.bottom >= inner.bottom - HAIR

/** Lines from the first block to the second. Where one of them holds the other there are up to four, and side by side they need only one. */
export function distances(one: Rect, other: Rect): Distance[] {
  const across = (from: number, to: number, y: number, guide: Rect | null = null): Distance => ({ way: "x", line: { left: from, right: to, top: y, bottom: y }, size: to - from, guide })
  const down = (from: number, to: number, x: number, guide: Rect | null = null): Distance => ({ way: "y", line: { left: x, right: x, top: from, bottom: to }, size: to - from, guide })
  const inner = holds(other, one) ? one : holds(one, other) ? other : null
  if (inner) {
    const out = inner === one ? other : one
    const [x, y] = [(inner.left + inner.right) / 2, (inner.top + inner.bottom) / 2]
    return [across(out.left, inner.left, y), across(inner.right, out.right, y), down(out.top, inner.top, x), down(inner.bottom, out.bottom, x)].filter((d) => d.size >= HAIR)
  }

  /** The middle of what two spans have in common. Without it the line starts from the first one. */
  const level = (a: [number, number], b: [number, number]) => {
    const [from, to] = [Math.max(a[0], b[0]), Math.min(a[1], b[1])]
    return to - from > HAIR ? { at: (from + to) / 2, missed: null } : { at: (a[0] + a[1]) / 2, missed: from === b[0] ? b[0] : b[1] }
  }
  const found: Distance[] = []
  const [left, right] = [Math.min(one.right, other.right), Math.max(one.left, other.left)]
  if (right - left >= HAIR) {
    const { at, missed } = level([one.top, one.bottom], [other.top, other.bottom])
    const x = other.left === right ? right : left
    found.push(across(left, right, at, missed === null ? null : { left: x, right: x, top: Math.min(at, missed), bottom: Math.max(at, missed) }))
  }
  const [top, bottom] = [Math.min(one.bottom, other.bottom), Math.max(one.top, other.top)]
  if (bottom - top >= HAIR) {
    const { at, missed } = level([one.left, one.right], [other.left, other.right])
    const y = other.top === bottom ? bottom : top
    found.push(down(top, bottom, at, missed === null ? null : { top: y, bottom: y, left: Math.min(at, missed), right: Math.max(at, missed) }))
  }
  return found
}
