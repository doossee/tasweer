// The block that a line of a list stands for, or the component, while the pointer is over that line. Only the outlines on the site follow it.
import { useSyncExternalStore } from "react"

let pointed: string | null = null
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const usePointed = () => useSyncExternalStore(subscribe, () => pointed)
export function point(id: string | null) {
  if (id === pointed) return
  pointed = id
  listeners.forEach((listener) => listener())
}
