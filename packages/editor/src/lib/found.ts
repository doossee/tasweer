// What the server says of the selected block by its code.
import { useEffect, useReducer, useRef } from "react"

import type { Model } from "@/lib/api"

/** Asks for it, once for as long as the code stays as it is. */
export function askedOnce<T>(ask: (model: Model, id: string) => Promise<T>) {
  const known = new WeakMap<Model, Map<string, T>>()
  return function useFound(model: Model, id: string | null): T | undefined {
    const [, renew] = useReducer((n: number) => n + 1, 0)
    useEffect(() => {
      if (!id || known.get(model)?.has(id)) return
      let over = false
      ask(model, id).then((found) => {
        known.set(model, (known.get(model) ?? new Map<string, T>()).set(id, found))
        if (!over) renew()
      }).catch(() => {})
      return () => void (over = true)
    }, [id, model])
    // Until the code after an edit is read, what was known before it still stands.
    const before = useRef<{ id: string | null; found?: T }>({ id: null })
    if (before.current.id !== id) before.current = { id }
    return (before.current.found = known.get(model)?.get(id ?? "") ?? before.current.found)
  }
}
