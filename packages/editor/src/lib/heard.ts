// What the whole window hears: keys, presses, and what the app around has to say.
import { useEffect, useLayoutEffect, useRef } from "react"

/** Listens to the window. What is done about an event may be another thing after every drawing, but the listener stays: React may draw the page anew in the middle of an event, and a listener that has only been put there then does not get it. */
export function useWindow(listeners: Record<string, (e: never) => void>) {
  const latest = useRef(listeners)
  useLayoutEffect(() => void (latest.current = listeners))
  useEffect(() => {
    const hear = (e: Event) => latest.current[e.type]?.(e as never)
    const names = Object.keys(latest.current)
    for (const name of names) window.addEventListener(name, hear)
    return () => names.forEach((name) => window.removeEventListener(name, hear))
  }, [])
}
