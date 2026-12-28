import { useEffect, useState } from "react"

/** A small habit of this developer, kept between visits. What is kept but makes no sense any more is forgotten. */
export function useKept<T>(name: string, initial: T) {
  const key = `tasweer-${name}`
  const [value, setValue] = useState<T>(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(key) ?? "null")
      if (kept === null || typeof kept !== typeof initial) return initial
      return typeof kept === "object" ? { ...initial, ...kept } : kept
    } catch {
      return initial
    }
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}
