import { useEffect, useState } from "react"
import { MoveHorizontal, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { CALLED } from "@/lib/called"
import { readWidth } from "@/lib/widths"

export type Screen = { value: string; label: string; icon: LucideIcon; note?: string }

type Props = {
  screens: Screen[]
  /** One of the screens, or a width. */
  value: string
  /** What the site is wide now. */
  width: number
  /** Where the look of this site changes. */
  turns: number[]
  onPick(value: string): void
}

/** Which screens the site is shown on: one of the usual, or any width. */
export function ViewMenu({ screens, value, width, turns, onPick }: Props) {
  const [open, setOpen] = useState(false)
  const current = screens.find((s) => s.value === value)
  const Icon = current?.icon ?? MoveHorizontal
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size={current ? "icon-sm" : "sm"} aria-label="Экраны" title={`Экран: ${current?.label ?? `${value} пикселей`}`}>
          <Icon />
          {!current && <span className="tabular-nums">{value}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60">
        {screens.map((s) => (
          <PopoverClose asChild key={s.value}>
            <RowButton aria-selected={s.value === value} onClick={() => onPick(s.value)}>
              <s.icon />
              <span className="flex-1">{s.label}</span>
              {s.note && <span className="text-xs text-muted-foreground tabular-nums">{s.note}</span>}
            </RowButton>
          </PopoverClose>
        ))}
        <div className="mt-1.5 border-t pt-1.5">
          <OwnWidth width={width} onPick={onPick} onDone={() => setOpen(false)} />
          {turns.length > 0 && (
            <div className="flex flex-wrap gap-0.5 px-1 pt-1" title={`На этих ширинах вид ${CALLED.of} меняется`}>
              {turns.map((turn) => (
                <Button key={turn} variant="ghost" size="sm" className="h-6 px-1.5 font-normal tabular-nums" aria-pressed={value === String(turn)} onClick={() => onPick(String(turn))}>
                  {turn}
                </Button>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Enter takes the width, and the arrows try the next ones on the site at once. */
function OwnWidth({ width, onPick, onDone }: { width: number; onPick(value: string): void; onDone(): void }) {
  const [draft, setDraft] = useState(String(width))
  useEffect(() => setDraft(String(width)), [width])
  return (
    <form
      className="flex h-8 items-center gap-2 px-2"
      onSubmit={(e) => {
        e.preventDefault()
        const next = readWidth(draft)
        if (next) onPick(String(next))
        onDone()
      }}
    >
      <MoveHorizontal className="size-4 shrink-0 text-subtle" />
      <span className="flex-1 text-subtle">Своя ширина</span>
      <Input
        aria-label="Своя ширина"
        inputMode="numeric"
        className="h-7 w-16 px-2 text-right tabular-nums"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
          e.preventDefault()
          const next = readWidth(String((readWidth(draft) ?? width) + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 100 : 10)))
          if (next) onPick(String(next))
        }}
      />
    </form>
  )
}
