// Shows a look on the page before it is chosen: straight on the elements, and nothing goes into the code.
import { lookOf } from "@/lib/tree"

export type Look = Record<string, string>

type Shown = { elements: HTMLElement[]; names: [string, string][]; was: string[][] }
let shown: Shown | null = null

const put = ({ elements, names }: Shown) => {
  for (const dom of elements) for (const [name, value] of names) dom.style[name as "color"] = value
}
const take = ({ elements, names, was }: Shown) => elements.forEach((dom, i) => names.forEach(([name], j) => (dom.style[name as "color"] = was[i][j])))

/** Another look, or none, takes the place of the one before. */
export function preview(doms: Element[], look: Look | null) {
  if (shown) take(shown)
  shown = null
  const names = Object.entries(look ?? {})
  const elements = doms.filter((dom): dom is HTMLElement => "style" in dom)
  if (!names.length || !elements.length) return
  shown = { elements, names, was: elements.map((dom) => names.map(([name]) => dom.style[name as "color"])) }
  put(shown)
}

/** Sizes that differ by less than this are the same: a share of the width may end in the middle of a pixel. */
const HAIR = 0.6
/** There may be several in one value: the place of a picture is "50% 21%". */
const isSame = (one: string, other: string) => {
  const [parts, others] = [one, other].map((value) => value.split(" "))
  return one === other || (parts.length === others.length && parts.every((part, i) => Math.abs(Number.parseFloat(part) - Number.parseFloat(others[i])) < HAIR))
}

/** Whether the page looks like this without our help. */
function isThere(at: Shown) {
  const dom = at.elements.find((one) => one.isConnected)
  if (!dom) return true
  const style = lookOf(dom)
  const names = at.names.map(([name]) => name).filter((name) => name !== "transition")
  const read = () => names.map((name) => style[name as "color"])
  const wanted = read()
  const { transition } = dom.style
  take(at)
  // On its way from one look to the other it would have neither.
  dom.style.transition = "none"
  const own = read()
  dom.style.transition = transition
  put(at)
  return own.every((value, i) => isSame(value, wanted[i]))
}

/** The page is asked so often. */
const ASKED = 50
/** Something in the code may win over the new classes, so once they have come the look is not kept much longer. */
const LATE = 1000
/** And a page that never gets them has to show what it is like. */
const HELD = 8000

/** It has been chosen: the look stays until the page has it from the code, so nothing jumps in between. `onLost`: the page has not got any new classes. */
export function keepPreview(doms: Element[], onLost?: () => void) {
  const mine = shown
  if (!mine) return
  const from = performance.now()
  let come = Infinity
  const watch = new MutationObserver(() => (come = Math.min(come, performance.now())))
  for (const dom of [...doms, ...mine.elements]) watch.observe(dom, { attributes: true, attributeFilter: ["class"] })
  const timer = setInterval(() => {
    const now = performance.now()
    if (shown === mine && now - from < HELD && now - come < LATE && !isThere(mine)) return
    clearInterval(timer)
    watch.disconnect()
    if (shown !== mine) return
    if (come === Infinity && !isThere(mine)) onLost?.()
    take(mine)
    shown = null
  }, ASKED)
}
