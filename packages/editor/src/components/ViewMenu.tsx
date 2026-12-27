import { Monitor, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"

type View = { value: string; label: string; icon: LucideIcon }

/** Which screens the site is shown on. The value may be a width that a check has pointed at. */
export function ViewMenu({ views, value, onPick }: { views: View[]; value: string; onPick(value: string): void }) {
  const current = views.find((v) => v.value === value)
  const Icon = current?.icon ?? Monitor
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size={current ? "icon-sm" : "sm"} aria-label="Экраны" title={`Экран: ${current?.label ?? `${value} px`}`}>
          <Icon />
          {!current && value}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56">
        {views.map((v) => (
          <PopoverClose asChild key={v.value}>
            <RowButton aria-selected={v.value === value} onClick={() => onPick(v.value)}>
              <v.icon />
              {v.label}
            </RowButton>
          </PopoverClose>
        ))}
      </PopoverContent>
    </Popover>
  )
}
