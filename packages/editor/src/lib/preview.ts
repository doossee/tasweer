// Shows a look on the page before it is chosen: straight on the elements, and nothing goes into the code.
import { lookOf } from "@/lib/tree"

export type Look = Record<string, string>

/** `was` is what the elements said themselves, and `set` what they say with our look, the way the browser writes it. Null where one keeps its own. */
type Shown = { elements: HTMLElement[]; names: [string, string][]; was: string[][]; set: (string | null)[][] }
let shown: Shown | null = null

/** Takes the look off, but not where the page has written something of its own since then. Returns how to put it back. */
function take({ elements, names, was, set }: Shown) {
  const ours = elements.flatMap(({ style }, i) => names.flatMap(([name, value], j) => (style[name as "color"] === set[i][j] ? [{ style, name: name as "color", value, was: was[i][j] }] : [])))
  for (const { style, name, was } of ours) style[name] = was
  return () => {
    for (const { style, name, value } of ours) style[name] = value
  }
}

/** Reads something of the page as it is without our look. */
export function without<T>(read: () => T, at = shown): T {
  if (!at) return read()
  const moving = at.elements.map((dom) => dom.style.transition)
  const putBack = take(at)
  // On its way from one look to the other it would have neither.
  for (const dom of at.elements) dom.style.transition = "none"
  const value = read()
  at.elements.forEach((dom, i) => (dom.style.transition = moving[i]))
  putBack()
  return value
}

/** Another look, or none, takes the place of the one before. `keeps`: some of it is not for this element. */
export function preview(doms: Element[], look: Look | null, keeps: (dom: Element, name: string) => boolean = () => false) {
  if (shown) take(shown)
  shown = null
  const names = Object.entries(look ?? {})
  const elements = doms.filter((dom): dom is HTMLElement => "style" in dom && names.some(([name]) => name !== "transition" && !keeps(dom, name)))
  if (!elements.length) return
  const was = elements.map((dom) => names.map(([name]) => dom.style[name as "color"]))
  const set = elements.map((dom) => names.map(([name, value]) => (keeps(dom, name) ? null : ((dom.style[name as "color"] = value), dom.style[name as "color"]))))
  shown = { elements, names, was, set }
}

/** Sizes that differ by less than this are the same: a share of the width may end in the middle of a pixel. */
const HAIR = 0.6
/** There may be several in one value: the place of a picture is "50% 21%". */
const isSame = (one: string, other: string) => {
  const [parts, others] = [one, other].map((value) => value.split(" "))
  return one === other || (parts.length === others.length && parts.every((part, i) => Math.abs(Number.parseFloat(part) - Number.parseFloat(others[i])) < HAIR))
}

/** What the page shows of it now. */
function read(at: Shown) {
  const there = at.elements.filter((one) => one.isConnected)
  const dom = there.find((one) => !at.set[at.elements.indexOf(one)].includes(null)) ?? there[0]
  if (!dom) return []
  const style = lookOf(dom)
  return at.names.flatMap(([name]) => (name === "transition" ? [] : style[name as "color"]))
}
/** The same without our help. */
const ownLook = (at: Shown) => without(() => read(at), at)
function isThere(at: Shown) {
  const wanted = read(at)
  return ownLook(at).every((value, i) => isSame(value, wanted[i]))
}

/** The page is asked so often. */
const ASKED = 50
/** Something in the code may win over the new classes, so once they have come the look is not kept much longer. */
const LATE = 1000
/** And a page that never gets them has to show what it is like. */
const HELD = 8000

/** It has been chosen: the look stays until the page has it from the code, so nothing jumps in between. `onLost`: the page is as it was before, even if it has got new classes. */
export function keepPreview(doms: Element[], onLost?: () => void) {
  const mine = shown
  if (!mine) return
  const had = ownLook(mine)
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
    if (!isThere(mine) && ownLook(mine).every((value, i) => isSame(value, had[i]))) onLost?.()
    take(mine)
    shown = null
  }, ASKED)
}
