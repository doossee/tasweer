import { useEffect, useReducer } from "react"

import type { Model } from "@/lib/api"
import { lookOf } from "@/lib/tree"

/** The page takes an edit a little later than the model does. */
const LANDED = [250, 900]

/** How an element looks now, with all that it has taken from others. It is read again when an edit gets to the page. */
export function useStyle(dom: Element | undefined, model: Model): CSSStyleDeclaration | null {
  const [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const timers = LANDED.map((ms) => setTimeout(again, ms))
    return () => timers.forEach(clearTimeout)
  }, [model, dom])
  return dom?.isConnected && dom.ownerDocument.defaultView ? lookOf(dom) : null
}
