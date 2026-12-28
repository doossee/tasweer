import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Copy, Pencil, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { carry, pullOf } from "@/lib/drag"
import { calledOf, nameOfThing, type ThingDoing, type Things } from "@/lib/things"
import { cn } from "@/lib/utils"

/** Pixels before a press becomes dragging. */
const PULL = 5

/** All things of a list, in the order of the code. One that is not on the page now can be changed all the same. */
export function ThingRows({ things, doing, className }: { things: Things; doing: ThingDoing; className?: string }) {
  const { list, index, closed } = things
  const rows = useRef<HTMLUListElement>(null)
  const drag = useRef<{ from: number; x: number; y: number; active: boolean; gap: number | null; free?(): void } | null>(null)
  const [gap, setGap] = useState<number | null>(null)
  /** What one of them is called from now on: while it is being written, and until the page has it. */
  const [naming, setNaming] = useState<{ index: number; words: string; ready?: boolean } | null>(null)
  useEffect(() => setNaming((naming) => (naming?.ready ? null : naming)), [list])
  useEffect(() => {
    const row = rows.current?.querySelector<HTMLElement>("[aria-selected=true]")
    row?.scrollIntoView({ block: "nearest" })
    // The keyboard goes along with the one that has moved.
    if (row && rows.current!.contains(document.activeElement) && !document.activeElement!.matches("input")) row.focus()
  }, [index, list.things.length])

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

  const rename = (i: number) => list.things[i].words && setNaming({ index: i, words: list.things[i].name })
  const save = async () => {
    if (!naming || naming.ready) return
    const { index, words } = naming
    if (!words.trim() || words === list.things[index].name) return setNaming(null)
    setNaming({ ...naming, ready: true })
    if (!(await doing.rename(index, words))) setNaming(null)
  }
  /** A line that has the keyboard is what its keys are about, and not the block on the page. */
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const to = i + (e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0)
    if ((e.target as Element).matches("input")) return
    if (e.key === "F2") rename(i)
    else if (e.key === "Delete" || e.key === "Backspace") doing.remove(i)
    else if (to !== i) list.ordered && list.things[to] && doing.move(i, to)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <>
      <ul ref={rows} data-things="" className={cn("overflow-y-auto select-none", gap !== null && "cursor-grabbing", className)} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={letGo}>
        {list.things.map((thing, i) => {
          const unseen = !closed && !list.items.includes(i)
          const name = naming?.index === i ? naming.words : calledOf(thing)
          if (naming?.index === i && !naming.ready)
            return (
              <li key={i} className="flex h-7 items-center">
                <Input
                  autoFocus
                  className="h-7 px-2"
                  aria-label={`Новое название: ${thing.name}`}
                  value={name}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setNaming({ index: i, words: e.target.value })}
                  onBlur={save}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") save()
                    if (e.key === "Escape") setNaming(null)
                  }}
                />
              </li>
            )
          const button = (label: string, icon: ReactNode, run: () => void) => (
            <Button variant="ghost" size="icon-sm" className="size-6" aria-label={`${label}: ${nameOfThing(things, i)}`} title={label} onClick={run}>
              {icon}
            </Button>
          )
          return (
            <li key={i} className="group relative flex items-center rounded-lg hover:bg-accent has-aria-selected:bg-secondary" onKeyDown={(e) => onKeyDown(e, i)}>
              <RowButton
                size="layer"
                className={cn("flex-1 pl-2 hover:bg-transparent aria-selected:bg-transparent", unseen && "opacity-60")}
                aria-selected={i === index}
                title={unseen ? "Сейчас этого нет на странице" : name}
                onClick={() => doing.pick(i)}
                onDoubleClick={() => rename(i)}
                onPointerDown={(e) => {
                  if (e.button === 0 && list.ordered) drag.current = { from: i, x: e.clientX, y: e.clientY, active: false, gap: null }
                }}
              >
                <span className="truncate">{name}</span>
              </RowButton>
              <span className="flex w-0 shrink-0 overflow-hidden group-focus-within:w-auto group-hover:w-auto group-hover:pr-1 group-focus-within:pr-1">
                {thing.words && button("Переименовать", <Pencil />, () => rename(i))}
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
