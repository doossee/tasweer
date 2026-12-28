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
