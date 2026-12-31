// Shows a look on the page before the code has it: straight on the elements, and nothing goes into the code.
import { lookOf } from "@/lib/tree"

export type Look = Record<string, string>

/** `was` is what the elements said themselves, and `set` what they say with our look, the way the browser writes it. Null where one keeps its own. */
type Shown = { elements: HTMLElement[]; names: [string, string][]; was: string[][]; set: (string | null)[][] }
/** What has been chosen and waits for the code, the latest last. */
let waiting: Shown[] = []
/** What is only tried lies over that. */
let tried: Shown | null = null
const all = () => (tried ? [...waiting, tried] : waiting)

/** Takes the look off, but not where the page has written something of its own since then. Returns how to put it back. */
function take({ elements, names, was, set }: Shown) {
  const ours = elements.flatMap(({ style }, i) => names.flatMap(([name, value], j) => (style[name as "color"] === set[i][j] ? [{ style, name: name as "color", value, i, j }] : [])))
  for (const { style, name, i, j } of ours) style[name] = was[i][j]
  return () => {
    for (const { style, name, value, i, j } of ours) {
      if (set[i][j] === null) continue
      was[i][j] = style[name]
      style[name] = value
    }
  }
}
/** Several, the one on top first. */
function takeAll(looks: Shown[]) {
  const back = looks.toReversed().map(take)
  return () => back.toReversed().forEach((put) => put())
}

/** Takes looks off for good. What lies over them stays. */
function release(which: Shown[]) {
  const putBack = takeAll(all().filter((one) => !which.includes(one)))
  takeAll(which)
  waiting = waiting.filter((one) => !which.includes(one))
  if (tried && which.includes(tried)) tried = null
  putBack()
}

/** Nothing is on its way from one look to another until the returned is called: what is moving has neither. */
function still(doms: HTMLElement[]) {
  const own = doms.map((dom) => dom.style.transition)
  for (const dom of doms) dom.style.transition = "none"
  return () => doms.forEach((dom, i) => (dom.style.transition = own[i]))
}
/** Reads something of the page as it is without our looks, or without some of them. */
export function without<T>(read: () => T, looks = all()): T {
  const doms = [...new Set(looks.flatMap(({ elements }) => elements))]
  const putBack = takeAll(looks)
  const goOn = still(doms)
  const value = read()
  goOn()
  putBack()
  // Nobody sees that it was away: it is there again at once.
  const move = still(doms)
  for (const dom of doms) dom.getBoundingClientRect()
  move()
  return value
}

/** Another look, or none, takes the place of the one that was tried before. `keeps`: some of it is not for this element. */
export function preview(doms: Element[], look: Look | null, keeps: (dom: Element, name: string) => boolean = () => false) {
  if (tried) release([tried])
  const names = Object.entries(look ?? {})
  const elements = [...new Set(doms)].filter((dom): dom is HTMLElement => "style" in dom && names.some(([name]) => name !== "transition" && !keeps(dom, name)))
  if (!elements.length) return
  const was = elements.map((dom) => names.map(([name]) => dom.style[name as "color"]))
  const set = elements.map((dom) => names.map(([name, value]) => (keeps(dom, name) ? null : ((dom.style[name as "color"] = value), dom.style[name as "color"]))))
  tried = { elements, names, was, set }
}
/** Nothing is waited for any more: the code goes back to what it was. */
export const drop = () => release(all())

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
/** The page is asked so often. */
const ASKED = 50
/** Something in the code may win over the new classes, so once they have come the look is not kept much longer. A stylesheet may be there before the code that goes with it. */
const LATE = { classes: 1000, styles: 3000 }
/** And a page that never gets them has to show what it is like. */
const HELD = 8000

/** What was tried has been chosen: the look stays until the page has it from the code, so nothing jumps in between. `doms` are to get other classes, and with none it is a stylesheet that brings the look. `onLost`: the page is as it was before, even if it has got new classes. Returns how to take it off when nothing comes of it. */
export function keepPreview(doms: Element[], onLost?: () => void) {
  const mine = tried
  if (!mine) return () => {}
  // What was chosen before for the same is not waited for any more.
  const putBack = takeAll(all())
  for (const { elements, names, set } of waiting)
    for (const [i, dom] of elements.entries())
      if (mine.elements.includes(dom)) set[i] = set[i].map((value, j) => (mine.names.some(([name]) => name === names[j][0]) ? null : value))
  putBack()
  waiting = [...waiting, mine]
  tried = null

  const goOn = still(mine.elements)
  const wanted = read(mine)
  goOn()
  const own = () => without(() => read(mine))
  const had = own()
  const isLike = (look: string[]) => own().every((value, i) => isSame(value, look[i]))
  const from = performance.now()
  let come = Infinity
  const watch = new MutationObserver(() => (come = Math.min(come, performance.now())))
  for (const dom of [...doms, ...mine.elements]) watch.observe(dom, { attributes: true, attributeFilter: ["class"] })
  if (!doms.length) for (const { head } of new Set(mine.elements.map((dom) => dom.ownerDocument))) watch.observe(head, { childList: true, characterData: true, subtree: true })
  const late = doms.length ? LATE.classes : LATE.styles
  const timer = setInterval(() => {
    const now = performance.now()
    const waits = waiting.includes(mine)
    if (waits && now - from < HELD && now - come < late && !isLike(wanted)) return
    clearInterval(timer)
    watch.disconnect()
    if (!waits) return
    if (!isLike(wanted) && isLike(had)) onLost?.()
    release([mine])
  }, ASKED)
  return () => release([mine])
}
