/** Shows a look on the page before it is chosen: straight on the elements, and nothing goes into the code. */
export type Look = Record<string, string>

const HELD = 1500
/** The new styles come right after the new class. */
const STYLED = 150

let back: (() => void) | null = null
/** The elements it is shown on. */
let dressed: HTMLElement[] = []

/** Another look, or none, takes the place of the one before. */
export function preview(doms: Element[], look: Look | null) {
  back?.()
  back = null
  const names = Object.entries(look ?? {})
  const elements = doms.filter((dom): dom is HTMLElement => "style" in dom)
  if (!names.length || !elements.length) return
  dressed = elements
  const was = elements.map((dom) => names.map(([name]) => dom.style[name as "color"]))
  for (const dom of elements) for (const [name, value] of names) dom.style[name as "color"] = value
  back = () => elements.forEach((dom, i) => names.forEach(([name], j) => (dom.style[name as "color"] = was[i][j])))
}

/** It has been chosen: the look stays until the page has it from the code, so nothing flickers in between. */
export function keepPreview() {
  const mine = back
  if (!mine) return
  const end = () => {
    watch.disconnect()
    clearTimeout(timer)
    if (back !== mine) return
    mine()
    back = null
  }
  const watch = new MutationObserver(() => setTimeout(end, STYLED))
  for (const dom of dressed) watch.observe(dom, { attributes: true, attributeFilter: ["class"] })
  const timer = setTimeout(end, HELD)
}
