import { useEffect, useRef } from "react"
import { Component } from "lucide-react"

import { Badge } from "@/components/ui/badge"

/** So far from the pointer, that it hides nothing of the place. */
const ASIDE = 14

/** What is on its way to a place on the site goes with the pointer, with a `note` about that place. */
export function CarriedName({ name, note }: { name: string; note?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const go = ({ clientX, clientY }: PointerEvent) => {
      box.current!.style.translate = `${clientX + ASIDE}px ${clientY + ASIDE}px`
      box.current!.hidden = false
    }
    window.addEventListener("pointermove", go)
    return () => window.removeEventListener("pointermove", go)
  }, [])
  return (
    <div ref={box} hidden data-carried-name="" className="pointer-events-none fixed top-0 left-0 z-50">
      <Badge variant="component" className="shadow-lg">
        <Component className="size-3.5" />
        {note ? `${name} · ${note}` : name}
      </Badge>
    </div>
  )
}
