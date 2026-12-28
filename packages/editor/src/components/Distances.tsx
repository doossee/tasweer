import { distances } from "@/lib/distances"
import type { Rect } from "@/lib/tree"
import { cn } from "@/lib/utils"

type Props = {
  one: Rect
  other: Rect
  /** Where a part of the page is on the canvas. */
  place(r: Rect): { left: number; top: number; width: number; height: number }
}

/** The number goes beside a line that is too short for it, on the canvas. */
const ROOM = { x: 34, y: 22 }

/** How far two blocks are from each other, or a block from the edges of the one around it, in pixels of the page. */
export function Distances({ one, other, place }: Props) {
  return (
    <div data-distances="" aria-hidden="true" className="pointer-events-none absolute inset-0 text-mark-measure">
      {distances(one, other).map(({ way, line, size, guide }, i) => {
        const { left, top, width, height } = place(line)
        const long = way === "x" ? width : height
        const fits = long >= ROOM[way]
        return (
          <div key={i}>
            {guide && <span className={cn("absolute border-dashed border-current", way === "x" ? "border-l" : "border-t")} style={place(guide)} />}
            <span className={cn("absolute border-current", way === "x" ? "h-[7px] -translate-y-1/2 border-x" : "w-[7px] -translate-x-1/2 border-y")} style={way === "x" ? { left, top, width } : { left, top, height }}>
              <span className={cn("absolute bg-current", way === "x" ? "inset-x-0 top-[3px] h-px" : "inset-y-0 left-[3px] w-px")} />
            </span>
            <span
              className={cn("absolute rounded-sm bg-mark-measure px-1 text-xs text-mark-foreground tabular-nums", way === "x" ? "-translate-x-1/2" : "-translate-y-1/2", fits ? (way === "x" ? "-translate-y-1/2" : "-translate-x-1/2") : way === "x" ? "mt-1.5" : "ml-1.5")}
              style={{ left: left + (way === "x" ? width / 2 : 0), top: top + (way === "y" ? height / 2 : 0) }}
            >
              {Math.round(size)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
