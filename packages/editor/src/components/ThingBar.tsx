import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, Copy, Trash2, type LucideIcon } from "lucide-react"

import { ThingQuick } from "@/components/ThingFields"
import { ThingRows } from "@/components/ThingRows"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip } from "@/components/ui/tooltip"
import type { CommandId } from "@/lib/keys"
import { stepsOf, type Thing, type ThingDoing } from "@/lib/things"

/** Stands by a thing of a list that is written in the code: a column, a tab, a line of a menu. */
export function ThingBar({ thing, name, doing }: { thing: Thing; name: string; doing: ThingDoing }) {
  const { list, index } = thing
  const { across, back, on } = stepsOf(thing)
  const button = (label: string, Icon: LucideIcon, run: (() => void) | null, command?: CommandId, keys?: string) => (
    <Tooltip label={label} command={command} keys={keys}>
      <Button variant="ghost" size="icon-sm" aria-label={label} disabled={!run} onClick={run ?? undefined}>
        <Icon />
      </Button>
    </Tooltip>
  )
  return (
    <div data-thing="" className="flex min-w-0 items-center gap-0.5">
      <Popover>
        <Tooltip label="Весь список">
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="max-w-56 gap-1 px-2">
              <span className="truncate">{name}</span>
              <ChevronDown className="text-muted-foreground" />
            </Button>
          </PopoverTrigger>
        </Tooltip>
        <PopoverContent side="top" className="w-60 p-1" onEscapeKeyDown={(e) => (e.target as Element).matches("input") && e.preventDefault()}>
          <ThingRows things={thing} doing={doing} className="max-h-80" />
        </PopoverContent>
      </Popover>
      {list.ordered && (
        <>
          {button(across ? "Левее" : "Выше", across ? ArrowLeft : ArrowUp, back === null ? null : () => doing.move(index, back), undefined, across ? "←" : "↑")}
          {button(across ? "Правее" : "Ниже", across ? ArrowRight : ArrowDown, on === null ? null : () => doing.move(index, on), undefined, across ? "→" : "↓")}
        </>
      )}
      {button("Сделать копию", Copy, () => doing.copy(index), "duplicate")}
      {button("Удалить", Trash2, () => doing.remove(index), "remove")}
      <ThingQuick things={thing} index={index} doing={doing} />
    </div>
  )
}
