import { ChevronDown } from "lucide-react"

import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { cn } from "@/lib/utils"
import { colorName } from "tasweer/classes"

function Swatch({ color }: { color: string }) {
  return <i className="size-4 shrink-0 rounded-sm border" style={{ background: color }} />
}

type Props = {
  label: string
  /** Token name, possibly with opacity: "primary/90". Anything else is off the system. */
  value: string
  colors: string[]
  resolveColor(token: string): string
  onChange(value: string | null): void
}

/** Picks a colour token. There is no free colour input on purpose. */
export function ColorField({ label, value, colors, resolveColor, onChange }: Props) {
  const token = colorName(value)
  const known = colors.includes(token)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <RowButton aria-label={label} className={cn("justify-between border bg-input px-2.5 text-foreground", value && !known && "border-custom")}>
          <Swatch color={known ? resolveColor(token) : "transparent"} />
          <span className="flex-1 truncate">{value || "Выберите"}</span>
          <ChevronDown className="text-muted-foreground" />
        </RowButton>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-80 w-60 overflow-y-auto">
        {colors.map((c) => (
          <PopoverClose asChild key={c}>
            <RowButton aria-selected={c === token} onClick={() => onChange(c)}>
              <Swatch color={resolveColor(c)} />
              <span className="truncate">{c}</span>
            </RowButton>
          </PopoverClose>
        ))}
        {value && (
          <PopoverClose asChild>
            <RowButton onClick={() => onChange(null)}>Убрать цвет</RowButton>
          </PopoverClose>
        )}
      </PopoverContent>
    </Popover>
  )
}
