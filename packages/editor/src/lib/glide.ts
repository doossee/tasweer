// Panels at the edges of the window come and go smoothly. The page is laid out once, as it will be in the end, and only
// pictures of its parts travel from where they were: the browser moves those by itself, however busy the site keeps the page.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { flushSync } from "react-dom"

/** SLIDE in packages/desktop/src/main.js is a little more. */
const DURATION = 240
const EASING = "cubic-bezier(0.32, 0.72, 0, 1)"

const calm = matchMedia("(prefers-reduced-motion: reduce)")

type Panel = { side: "left" | "right"; open: boolean; gone(): void }
type Stage = {
  /** Its picture before and after, and what it needs on the way. */
  frames(was: DOMRect, now: DOMRect): Keyframe[] | null
  /** The motion has been seen to begin: what takes long to lay out can be laid out now. */
  underway(): void
  rest(): void
}

const panels = new Map<HTMLElement, Panel>()
const stages = new Map<HTMLElement, Stage>()
/** Where everything was on screen before the change. */
let before: Map<Element, DOMRect> | null = null
let going: Animation[] = []
let turn = 0

/** Marks what travels, and which of its points is followed: `data-glide="left"`, `center` or `right`. */
const marked = () => document.querySelectorAll<HTMLElement>("[data-glide]")
const pointOf = (el: HTMLElement, { left, width }: DOMRect) => left + (el.dataset.glide === "center" ? width / 2 : el.dataset.glide === "right" ? width : 0)

/** The site must not be laid out for every size on the way. */
export const isGliding = () => going.length > 0 || before !== null

/** Called while the page still shows what was before. */
function remember() {
  if (before) return
  before = new Map([...marked(), ...panels.keys(), ...stages.keys()].map((el) => [el, el.getBoundingClientRect()]))
  // Once for all that changes together, and still before anything of it is seen.
  queueMicrotask(glide)
}

function rest() {
  const over = going
  going = []
  // Nothing is seen in between, but whatever measures the page now must find everything in its own place already.
  for (const a of over) a.cancel()
  flushSync(() => {
    for (const { open, gone } of [...panels.values()]) if (!open) gone()
    for (const stage of stages.values()) stage.rest()
  })
}

function glide() {
  const was = before!
  before = null
  const mine = ++turn
  for (const a of going) a.cancel()
  going = []
  const moves: [HTMLElement, Keyframe[]][] = []
  const travel = (el: HTMLElement, from: number, to = 0) => Math.abs(from - to) > 0.5 && moves.push([el, [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }]])
  for (const el of marked()) {
    const from = was.get(el)
    if (from) travel(el, pointOf(el, from) - pointOf(el, el.getBoundingClientRect()))
    else moves.push([el, [{ opacity: 0 }, { opacity: 1 }]])
  }
  for (const [el, { side, open }] of panels) {
    const now = el.getBoundingClientRect()
    const away = side === "left" ? -now.width : now.width
    travel(el, was.has(el) ? was.get(el)!.left - now.left : away, open ? 0 : away)
  }
  for (const [el, stage] of stages) {
    const from = was.get(el)
    const frames = from && stage.frames(from, el.getBoundingClientRect())
    if (frames) moves.push([el, frames])
  }
  going = moves.map(([el, frames]) => el.animate(frames, { duration: calm.matches ? 0 : DURATION, easing: EASING, fill: "both" }))
  if (!going.length) return rest()
  requestAnimationFrame(() => requestAnimationFrame(() => mine === turn && going.length && stages.forEach((s) => s.underway())))
  Promise.all(going.map((a) => a.finished)).then(() => mine === turn && rest(), () => {})
}

/**
 * A panel at the edge of the window. Until it is known whether it is open (null), it is not there, and then it
 * appears at once. Returns whether it is still to be drawn, and a ref for it.
 */
export function useGlide<T extends HTMLElement>(open: boolean | null, side: "left" | "right") {
  const [drawn, setDrawn] = useState(Boolean(open))
  if (open && !drawn) setDrawn(true)
  const box = useRef<T>(null)
  const was = useRef(open)
  if (was.current !== open && was.current !== null) remember()
  useLayoutEffect(() => {
    was.current = open
    const el = box.current
    if (!el) return setDrawn(Boolean(open))
    el.inert = !open
    // On its way out it takes no room any more.
    el.style.position = open ? "" : "absolute"
    el.style[side] = open ? "" : "0"
    panels.set(el, { side, open: Boolean(open), gone: () => setDrawn(false) })
    if (!open && !before) setDrawn(false)
  }, [open, drawn])
  useEffect(() => {
    const el = box.current
    return () => void (el && panels.delete(el))
  }, [drawn])
  return [drawn, box] as const
}

/** The site itself: it is shown as it is until the motion is over. */
export function useMovingSite(box: RefObject<HTMLElement | null>, stage: Stage) {
  const now = useRef(stage)
  now.current = stage
  useEffect(() => {
    const el = box.current!
    stages.set(el, { frames: (...a) => now.current.frames(...a), underway: () => now.current.underway(), rest: () => now.current.rest() })
    return () => void stages.delete(el)
  }, [])
}
