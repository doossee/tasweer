import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, Copy, Trash2, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import type { CommandId } from "@/lib/keys"
import { besideOf, isAcross, type Thing, type ThingDoing } from "@/lib/things"

/** Stands by a thing of a list that is written in the code: a column, a tab, a line of a menu. */
export function ThingBar({ thing, name, doing }: { thing: Thing; name: string; doing: ThingDoing }) {
  const { list, index } = thing
  const [back, on] = [besideOf(thing, true), besideOf(thing, false)]
  const [Before, After] = isAcross(thing) ? [ArrowLeft, ArrowRight] : [ArrowUp, ArrowDown]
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
        <PopoverContent side="top" className="max-h-80 w-60 overflow-y-auto">
          {list.things.map((one, i) => (
            <PopoverClose asChild key={i}>
              <RowButton aria-selected={i === index} disabled={!list.items.includes(i)} title={list.items.includes(i) ? undefined : "Сейчас не видно на странице"} className="disabled:opacity-50" onClick={() => doing.pick(i)}>
                <span className="truncate">{one.name}</span>
              </RowButton>
            </PopoverClose>
          ))}
        </PopoverContent>
      </Popover>
      {list.ordered && (
        <>
          {button("Раньше", Before, back === null ? null : () => doing.move(back))}
          {button("Позже", After, on === null ? null : () => doing.move(on))}
        </>
      )}
      {button("Сделать копию", Copy, doing.copy, "duplicate")}
      {button("Удалить", Trash2, doing.remove, "remove")}
    </div>
  )
}
