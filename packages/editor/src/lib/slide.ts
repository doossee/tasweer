import { useLayoutEffect, useRef, useState } from "react"

/** Same as SLIDE in packages/desktop/src/main.js. */
const DURATION = 220
const EASING = "cubic-bezier(0.25, 0.8, 0.25, 1)"

const calm = matchMedia("(prefers-reduced-motion: reduce)")

/**
 * A panel at the edge of the window that comes and goes smoothly. It moves by its margin, so what stands
 * beside it takes the room at the same pace, and the panel itself keeps its width.
 * Until it is known whether it is open (null), it is not there, and then it appears at once.
 * Returns whether it is still to be drawn, and a ref for it.
 */
export function useSlide<T extends HTMLElement>(open: boolean | null, side: "left" | "right", gap = 0) {
  const [drawn, setDrawn] = useState(Boolean(open))
  if (open && !drawn) setDrawn(true)
  const box = useRef<T>(null)
  const was = useRef(open)
  const running = useRef<Animation | null>(null)
  useLayoutEffect(() => {
    const before = was.current
    was.current = open
    if (before === open || before === null) return
    const el = box.current
    if (!el) return setDrawn(Boolean(open))
    el.inert = !open
    const edge = side === "left" ? "marginLeft" : "marginRight"
    const away = `${-el.offsetWidth - gap}px`
    // Turned round halfway, it goes on from where it is.
    const from = running.current ? getComputedStyle(el)[edge] : open ? away : "0px"
    running.current?.cancel()
    const move = el.animate({ [edge]: [from, open ? "0px" : away] }, { duration: calm.matches ? 0 : DURATION, easing: EASING, fill: "forwards" })
    running.current = move
    move.onfinish = () => {
      running.current = null
      // Gone, it stays away until it is taken off the page.
      if (open) move.cancel()
      else setDrawn(false)
    }
  }, [open])
  return [drawn, box] as const
}
