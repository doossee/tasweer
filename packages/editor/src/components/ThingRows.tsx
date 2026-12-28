import { useEffect, useRef, useState, type PointerEvent } from "react"
import { Copy, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { carry, pullOf } from "@/lib/drag"
import { nameOfThing, type ThingDoing, type Things } from "@/lib/things"
import { cn } from "@/lib/utils"

/** Pixels before a press becomes dragging. */
const PULL = 5

/** All things of a list, in the order of the code. One that is not on the page now can be moved all the same. */
export function ThingRows({ things, doing, className }: { things: Things; doing: ThingDoing; className?: string }) {
  const { list, index } = things
  const rows = useRef<HTMLUListElement>(null)
  const drag = useRef<{ from: number; x: number; y: number; active: boolean; gap: number | null; free?(): void } | null>(null)
  const [gap, setGap] = useState<number | null>(null)
  useEffect(() => void rows.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" }), [index, list.things.length])

  const letGo = () => {
    drag.current?.free?.()
    drag.current = null
    setGap(null)
  }
  useEffect(() => () => drag.current?.free?.(), [])
  const aim = () => {
    const d = drag.current!
    const at = [...rows.current!.children].findIndex((row) => {
      const { top, height } = row.getBoundingClientRect()
      return d.y < top + height / 2
    })
    d.gap = at < 0 ? list.things.length : at
    setGap(d.gap)
  }
  /** At its ends the list goes on by itself. */
  const roll = () => {
    const box = rows.current!
    const { top, bottom } = box.getBoundingClientRect()
    const was = box.scrollTop
    box.scrollBy(0, pullOf(drag.current!.y, top, bottom))
    if (box.scrollTop !== was) aim()
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    // The button was let go outside of the list.
    if (!e.buttons) return letGo()
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < PULL) return
      d.active = true
      d.free = carry(roll, letGo)
      rows.current!.setPointerCapture(e.pointerId)
    }
    d.y = e.clientY
    aim()
  }
  const onPointerUp = () => {
    const d = drag.current
    letGo()
    if (!d?.active || d.gap === null) return
    const to = d.gap > d.from ? d.gap - 1 : d.gap
    if (to !== d.from) doing.move(d.from, to)
  }

  return (
    <>
      <ul ref={rows} data-things="" className={cn("overflow-y-auto select-none", gap !== null && "cursor-grabbing", className)} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={letGo}>
        {list.things.map((thing, i) => {
          const unseen = !list.items.includes(i)
          const button = (label: string, icon: React.ReactNode, run: () => void) => (
            <Button variant="ghost" size="icon-sm" className="size-6" aria-label={`${label}: ${nameOfThing(things, i)}`} title={label} onClick={run}>
              {icon}
            </Button>
          )
          return (
            <li key={i} className="group relative flex items-center rounded-lg hover:bg-accent has-aria-selected:bg-secondary">
              <RowButton
                size="layer"
                className={cn("flex-1 pl-2 hover:bg-transparent aria-selected:bg-transparent", unseen && "opacity-60")}
                aria-selected={i === index}
                title={unseen ? "Сейчас этого нет на странице" : thing.name}
                onClick={() => unseen || doing.pick(i)}
                onPointerDown={(e) => {
                  if (e.button === 0 && list.ordered) drag.current = { from: i, x: e.clientX, y: e.clientY, active: false, gap: null }
                }}
              >
                <span className="truncate">{thing.name}</span>
              </RowButton>
              <span className="flex w-0 shrink-0 overflow-hidden group-focus-within:w-auto group-hover:w-auto group-hover:pr-1 group-focus-within:pr-1">
                {button("Сделать копию", <Copy />, () => doing.copy(i))}
                {button("Удалить", <Trash2 />, () => doing.remove(i))}
              </span>
              {gap === i && <Line at="-top-px" />}
              {gap === list.things.length && i === gap - 1 && <Line at="-bottom-px" />}
            </li>
          )
        })}
      </ul>
      {!list.ordered && <PanelNote className="px-2 pt-1.5">Порядок на странице задаёт не этот список, а данные.</PanelNote>}
    </>
  )
}

const Line = ({ at }: { at: string }) => <span className={cn("pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-mark", at)} />
