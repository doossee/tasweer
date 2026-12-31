import { isClear } from "@/lib/colors"

/** Why rounded corners do not show on a block: there is nothing to round, or something inside covers them. */
export function hiddenCorners(dom: Element | undefined): "empty" | "covered" | null {
  const win = dom?.ownerDocument.defaultView
  if (!dom || !win) return null
  const s = win.getComputedStyle(dom)
  const size = parseFloat(s.borderTopLeftRadius)
  // A picture is cut by its own corners, and what is clipped is cut with them.
  if (!size || /^(img|video|canvas|iframe)$/i.test(dom.tagName) || s.overflow !== "visible") return null
  const box = dom.getBoundingClientRect()
  const covers = [...dom.querySelectorAll("*")].slice(0, 400).some((inner) => {
    const at = inner.getBoundingClientRect()
    if (at.width < size || at.height < size || Math.abs(at.left - box.left) > 1 || Math.abs(at.top - box.top) > 1) return false
    const own = win.getComputedStyle(inner)
    return parseFloat(own.borderTopLeftRadius) < size / 2 && (painted(own) || /^(img|video|canvas|iframe)$/i.test(inner.tagName))
  })
  if (covers) return "covered"
  return painted(s) || parseFloat(s.borderTopWidth) > 0 || parseFloat(s.borderBottomWidth) > 0 || s.boxShadow !== "none" || s.outlineStyle !== "none" ? null : "empty"
}

/** Whether a block has a background of its own. */
export const painted = (s: CSSStyleDeclaration) => s.backgroundImage !== "none" || !isClear(s.backgroundColor)
