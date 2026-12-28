import { useEffect, useState } from "react"

/** Tasweer opened in Tasweer has the address of the one that edits it. It runs from its sources, and what is opened in one must not open in the other. */
export const keyOf = (name: string) => `tasweer-${import.meta.env.DEV ? "inner-" : ""}${name}`

/** What is kept but makes no sense any more is forgotten. */
export function readKept<T>(name: string, initial: T): T {
  try {
    const kept = JSON.parse(localStorage.getItem(keyOf(name)) ?? "null")
    if (kept === null || typeof kept !== typeof initial) return initial
    return typeof kept === "object" ? { ...initial, ...kept } : kept
  } catch {
    return initial
  }
}

/** A small habit of this developer, kept between visits. */
export function useKept<T>(name: string, initial: T) {
  const [value, setValue] = useState<T>(() => readKept(name, initial))
  useEffect(() => localStorage.setItem(keyOf(name), JSON.stringify(value)), [name, value])
  return [value, setValue] as const
}
