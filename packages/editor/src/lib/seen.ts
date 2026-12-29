// What is seen at a point of the site, which is more than what the mouse gets there.
import { lookOf } from "@/lib/tree"

const isIn = (r: DOMRect, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
export const isOnText = (range: Range, x: number, y: number) => [...range.getClientRects()].some((r) => isIn(r, x, y))
/** A piece of text of the element itself at a point. */
export function textAt(dom: Element, x: number, y: number): Text | null {
  const range = dom.ownerDocument.createRange()
  return [...dom.childNodes].find((n): n is Text => n.nodeType === 3 && (range.selectNodeContents(n), isOnText(range, x, y))) ?? null
}

const DRAWN = "img, svg, video, canvas"
/** They hold nothing themselves, and what is drawn over them stands beside them. */
const HOLLOW = `${DRAWN}, input, textarea, select, iframe`
/** What floats over a page and is larger than that is there for beauty: a glow, or a pattern of lines. */
const SMALL = 96

/** Many designs let the mouse through the icons of their buttons, and through the words that stand over a field. A person points at them all the same. */
export function seenAt(doc: Document, x: number, y: number): Element | null {
  const hit = doc.elementFromPoint(x, y)
  if (!hit || hit === doc.documentElement || hit === doc.body) return hit
  let found = hit
  const look = (parent: Element, floats = false) => {
    for (const dom of parent.children) {
      const box = dom.getBoundingClientRect()
      const isBox = box.width > 0 || box.height > 0
      if (isBox && !isIn(box, x, y)) continue
      const style = lookOf(dom)
      if (!isBox && style.display !== "contents") continue
      const floating = floats || /absolute|fixed/.test(style.position)
      const isDrawn = dom.matches(DRAWN)
      if (style.pointerEvents === "none" && (isDrawn ? !floating || Math.max(box.width, box.height) <= SMALL : textAt(dom, x, y)) && dom.checkVisibility({ opacityProperty: true, visibilityProperty: true })) found = dom
      if (!isDrawn) look(dom, floating)
    }
  }
  look((hit.matches(HOLLOW) && hit.parentElement?.parentElement) || hit)
  return found
}
