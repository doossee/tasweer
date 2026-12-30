import { useRef, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { CALLED } from "@/lib/called"
import { cn } from "@/lib/utils"

type Props = {
  side: "left" | "right"
  /** What the site believes its window to be. */
  width: number
  /** The site has been made narrower than there is room for. */
  own: boolean
  onPull(width: number): void
  /** All the room again. */
  onReset(): void
}

/** An edge of the site that can be pulled. The site stands in the middle, so its other edge goes the same way. */
export function SiteEdge({ side, width, own, onPull, onReset }: Props) {
  /** How far from the edge it was taken. */
  const taken = useRef(0)
  const [pulled, setPulled] = useState(false)
  /** From the middle of the site to the pointer. */
  const reach = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    return { to: Math.abs(e.clientX - (box.left + box.right) / 2), half: (box.right - box.left) / 2 }
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Ширина ${CALLED.of}`}
      title={`Потяните, чтобы изменить ширину ${CALLED.of}`}
      data-edge={side}
      className={cn("group absolute inset-y-0 z-10 flex w-2 cursor-ew-resize touch-none items-center justify-center", side === "left" ? "right-full" : "left-full")}
      onPointerDown={(e) => {
        if (e.button) return
        const { to, half } = reach(e)
        taken.current = to - half
        e.currentTarget.setPointerCapture(e.pointerId)
        setPulled(true)
      }}
      onPointerMove={(e) => pulled && onPull(Math.round((reach(e).to - taken.current) * 2))}
      onLostPointerCapture={() => setPulled(false)}
      onDoubleClick={onReset}
    >
      <i className={cn("h-10 w-1 rounded-full bg-muted-foreground transition-opacity group-hover:opacity-100", pulled ? "opacity-100" : own ? "opacity-40" : "opacity-0")} />
      {pulled && <Badge className={cn("pointer-events-none absolute top-2 tabular-nums shadow-lg", side === "left" ? "left-full ml-2" : "right-full mr-2")}>{width}</Badge>}
    </div>
  )
}
