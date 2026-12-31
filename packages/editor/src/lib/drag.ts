import type { Place } from "@/lib/api"

/** Finds the first of some places that takes what is carried, or null. Each is asked about once, and until it has answered there is nothing to say: undefined. */
export function judge(ask: (place: Place) => Promise<string | null>) {
  const answers = new Map<string, boolean | undefined>()
  return <D extends { place: Place | null; own?: boolean }>(drops: D[]): D | null | undefined => {
    for (const drop of drops) {
      if (!drop.place || drop.own) return drop
      const key = JSON.stringify(drop.place)
      if (!answers.has(key)) {
        answers.set(key, undefined)
        // When nobody can tell, the drop itself will.
        ask(drop.place).then((why) => answers.set(key, !why), () => answers.set(key, true))
      }
      const fits = answers.get(key)
      if (fits !== false) return fits && drop
    }
    return null
  }
}

/** While something is carried, `each` runs on every frame, and Esc puts it back and does nothing else. Returns how to end it. */
export function carry(each: () => void, putBack: () => void) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return
    e.preventDefault()
    e.stopImmediatePropagation()
    putBack()
  }
  let frame = 0
  const next = () => {
    each()
    frame = requestAnimationFrame(next)
  }
  frame = requestAnimationFrame(next)
  window.addEventListener("keydown", onKey, true)
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener("keydown", onKey, true)
  }
}

const END = 32
const FAST = 18
/** How far a scrolled area goes in one frame when something is carried to one of its ends, or beyond it. */
export function pullOf(at: number, from: number, to: number) {
  const over = Math.min(0, at - from - END) || Math.max(0, at - to + END)
  return Math.max(-FAST, Math.min(FAST, over / 2))
}

/** So far a line of a list is moved before it is clear that it is taken out of there. */
const TAKEN = 5
/** For the press on something that can be pulled out onto the site: `onPull` comes once, as soon as it is on its way. */
export function pullOut(e: { button: number; clientX: number; clientY: number }, onPull: () => void) {
  if (e.button) return
  const move = ({ clientX, clientY }: PointerEvent) => {
    if (Math.hypot(clientX - e.clientX, clientY - e.clientY) < TAKEN) return
    end()
    onPull()
  }
  const end = () => {
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", end)
  }
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", end)
}
