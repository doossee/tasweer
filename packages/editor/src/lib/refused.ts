// A change that came to nothing: fields that show it already go back to what the code has.
import { useSyncExternalStore } from "react"

let times = 0
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** How many of them there have been. */
export const useRefused = () => useSyncExternalStore(subscribe, () => times)
export function refuse() {
  times++
  listeners.forEach((listener) => listener())
}
