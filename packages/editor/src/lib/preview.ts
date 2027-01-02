// Shows a look on the page before the code has it: straight on the elements, and nothing goes into the code.
import { widgetsAt } from "@/lib/flutter"
import { lookOf } from "@/lib/tree"

export type Look = Record<string, string>

/** `was` is what the elements said themselves, and `set` what they say with our look, the way the browser writes it. Null where one keeps its own. `stood` are the widgets that each of them stood for, where it is an app. */
type Shown = { elements: HTMLElement[]; names: [string, string][]; was: Said[][]; set: (string | null)[][]; stood: string[][] }
type Said = { value: string; priority: string }
/** What has been chosen and waits for the code, the latest last. */
let waiting: Shown[] = []
/** What is only tried lies over that. */
let tried: Shown | null = null
const all = () => (tried ? [...waiting, tried] : waiting)

const called = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/^webkit/, "-webkit")
/** Ours is seen whatever else dresses the element, also over what says that it is important. Returns it the way the browser writes it. */
function lay(style: CSSStyleDeclaration, name: string, value: string) {
  style.setProperty(called(name), value, "important")
  return style[name as "color"]
}

/** One look may lie over another, and that one is important too. */
const saidOn = (style: CSSStyleDeclaration, name: string): Said => ({ value: style[name as "color"], priority: style.getPropertyPriority(called(name)) })
const putOn = (style: CSSStyleDeclaration, name: string, { value, priority }: Said) => style.setProperty(called(name), value, priority)

/** Takes the look off, but not where the page has written something of its own since then, which may be the same: only ours is important there. Returns how to put it back. */
function take({ elements, names, was, set }: Shown) {
  const isOurs = (style: CSSStyleDeclaration, name: string, value: string | null) => style[name as "color"] === value && (!value || style.getPropertyPriority(called(name)) === "important")
  const ours = elements.flatMap(({ style }, i) => names.flatMap(([name, value], j) => (isOurs(style, name, set[i][j]) ? [{ style, name, value, i, j }] : [])))
  for (const { style, name, i, j } of ours) putOn(style, name, was[i][j])
  return () => {
    for (const { style, name, value, i, j } of ours) {
      if (set[i][j] === null) continue
      was[i][j] = saidOn(style, name)
      lay(style, name, value)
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
  const own = doms.map(({ style }) => saidOn(style, "transition"))
  for (const { style } of doms) lay(style, "transition", "none")
  return () => doms.forEach(({ style }, i) => putOn(style, "transition", own[i]))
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
  const was = elements.map(({ style }) => names.map(([name]) => saidOn(style, name)))
  const set = elements.map((dom) => names.map(([name, value]) => (keeps(dom, name) ? null : lay(dom.style, name, value))))
  tried = { elements, names, was, set, stood: elements.map(widgetsAt) }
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

/** The element that tells for all of them. One of an app may stand for something else by now: with a background a text is in a box, which is the block from then on, and the element only its words. */
function witness(at: Shown): HTMLElement | undefined {
  const there = at.elements.filter((one, i) => one.isConnected && (!at.stood[i].length || at.stood[i].some((id) => widgetsAt(one).includes(id))))
  return there.find((one) => !at.set[at.elements.indexOf(one)].includes(null)) ?? there[0]
}
/** What the page shows of it now. */
function read(at: Shown) {
  const dom = witness(at)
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

type Turns = {
  /** The code has it. Before that nothing is late. */
  isTaken?(): boolean
  /** The page has all that the new classes stand for. Its styles may come later than the classes do. */
  isHere?(): boolean
  /** Something else wins over the new classes on this element. True when the code gets to say them in a stronger way: then the look stays for one more turn. */
  onWeak?(dom: Element): boolean
  /** The page is as it was before, even if it has got new classes. */
  onLost?(): void
}
/**
 * What was tried has been chosen: the look stays until the page has it from the code, so nothing jumps in between. `doms` are to get other classes,
 * and with none it is a stylesheet that brings the look. Returns how to take it off when nothing comes of it.
 */
export function keepPreview(doms: Element[], { isTaken = () => true, isHere = () => true, onWeak, onLost }: Turns = {}) {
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
  const kept = mine.set.flat().filter((value) => value !== null).length

  const goOn = still(mine.elements)
  const wanted = read(mine)
  goOn()
  const own = () => without(() => read(mine))
  const had = own()
  const isLike = (look: string[]) => own().every((value, i) => isSame(value, look[i]))
  let from = performance.now()
  let come = Infinity
  let isLast = !onWeak
  const watch = new MutationObserver(() => (come = Math.min(come, performance.now())))
  for (const dom of [...doms, ...mine.elements]) watch.observe(dom, { attributes: true, attributeFilter: ["class"] })
  if (!doms.length) for (const { head } of new Set(mine.elements.map((dom) => dom.ownerDocument))) watch.observe(head, { childList: true, characterData: true, subtree: true })
  const late = doms.length ? LATE.classes : LATE.styles
  const timer = setInterval(() => {
    const now = performance.now()
    if (!isTaken()) [from, come] = [now, Math.max(come, now)]
    const waits = waiting.includes(mine)
    if (waits && now - from < HELD && !isLike(wanted)) {
      if (now - come < late) return
      if (!isHere()) return void (come = now)
    }
    // Something else has been chosen for the same in the meantime, and that one tells how it went.
    const isOver = !waits || mine.set.flat().filter((value) => value !== null).length < kept
    const isLost = !isOver && !isLike(wanted) && isLike(had)
    if (isLost && !isLast && isHere() && onWeak!(witness(mine)!)) {
      ;[from, come, isLast] = [now, Infinity, true]
      return
    }
    clearInterval(timer)
    watch.disconnect()
    if (!waits) return
    if (isLost) onLost?.()
    release([mine])
  }, ASKED)
  return () => release([mine])
}
