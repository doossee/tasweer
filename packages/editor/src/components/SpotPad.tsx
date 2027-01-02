import type { KeyboardEvent } from "react"

import { isSame, sharesOf, type Step } from "@/lib/properties"
import { cn } from "@/lib/utils"

/** The places lie in so many rows of so many. */
const SIDE = 3
const WAYS: Record<string, [right: number, down: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const within = (n: number, most: number) => Math.max(0, Math.min(n, most))

/** From the top left to the bottom right, row by row. */
const inRows = (steps: Step[]) => {
  const placeOf = ({ css }: Step) => sharesOf(css)!.toReversed()
  return steps.toSorted((a, b) => placeOf(a)[0] - placeOf(b)[0] || placeOf(a)[1] - placeOf(b)[1])
}
/** A place that is none of the nine lies between them: the outer ones are in the middle of the outer thirds. */
const spotOf = ([x, y]: [number, number]) => {
  const [left, top] = [x, y].map((share) => `${(100 + 4 * within(share, 100)) / (2 * SIDE)}%`)
  return { left, top }
}

/** A box with something in it, as small as an icon. */
export function SpotSign({ step }: { step: Step | null }) {
  const at = sharesOf(step?.css)
  return (
    <span aria-hidden className={cn("relative size-3.5 rounded-xs border border-current", !step && "text-muted-foreground")}>
      {at && <span className="absolute size-1 -translate-1/2 bg-current" style={spotOf(at)} />}
    </span>
  )
}

type Props = {
  label: string
  /** The nine places. */
  steps: Step[]
  /** What the code says. It may be any other place as well. */
  step: Step | null
  /** Where the page has it while the code says nothing. */
  faint?: Step | null
  /** It cannot be left without one here. */
  kept?: boolean
  onPreview?(step: Step | null): void
  onChange(step: Step | null): void
}

/** The places in a box, the way they lie in it. Each shows itself on the page while the pointer or the keyboard is on it, and another press on the one that is taken gives it back. */
export function SpotPad({ label, steps, step, faint, kept, onPreview, onChange }: Props) {
  const all = inRows(steps)
  const at = sharesOf((step ?? faint)?.css)
  const on = all.findIndex((one) => isSame(one, step ?? faint ?? null))
  /** One of them is enough for the key that goes from field to field. */
  const home = on < 0 ? (all.length - 1) / 2 : on
  const take = (chosen: Step | null) => {
    onPreview?.(chosen)
    onChange(chosen)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const way = WAYS[e.key]
    if (!way) return
    e.preventDefault()
    const spots = [...e.currentTarget.querySelectorAll("button")]
    const from = spots.indexOf(document.activeElement as HTMLButtonElement)
    const [x, y] = [(from % SIDE) + way[0], Math.floor(from / SIDE) + way[1]].map((n) => within(n, SIDE - 1))
    spots[y * SIDE + x].focus()
    onPreview?.(all[y * SIDE + x])
  }
  return (
    <div role="group" aria-label={label} className="relative grid h-14 w-20 shrink-0 grid-cols-3 rounded-lg bg-input" onKeyDown={onKeyDown} onPointerLeave={() => onPreview?.(null)} onBlur={() => onPreview?.(null)}>
      {all.map((one, i) => {
        const isOn = isSame(one, step)
        return (
          <button
            key={one.util}
            type="button"
            data-step={one.util}
            aria-label={one.name}
            aria-pressed={isOn}
            title={isOn && !kept ? `${one.name}. Нажмите ещё раз, чтобы убрать` : one.name}
            tabIndex={i === home ? 0 : -1}
            className="group/spot flex items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onPointerEnter={() => onPreview?.(one)}
            onClick={() => (isOn ? kept || take(null) : take(one))}
          >
            <span className="size-1 rounded-full bg-muted-foreground group-hover/spot:size-1.5 group-hover/spot:bg-foreground" />
          </button>
        )
      })}
      {at && <span aria-hidden className={cn("pointer-events-none absolute size-2.5 -translate-1/2 rounded-xs border", step ? "border-foreground bg-foreground" : "border-muted-foreground bg-input")} style={spotOf(at)} />}
    </div>
  )
}
