import { useEffect, useState } from "react"

const keyOf = (name: string) => `tasweer-${name}`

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
