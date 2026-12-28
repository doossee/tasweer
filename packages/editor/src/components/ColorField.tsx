import { ChevronDown, Palette } from "lucide-react"

import { PickList } from "@/components/StepField"
import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { colorWords, inCode } from "@/lib/names"
import { cn } from "@/lib/utils"
import { colorName } from "tasweer/classes"

export function Swatch({ color }: { color: string }) {
  return <i className="size-4 shrink-0 rounded-sm border" style={{ background: color }} />
}

type Props = {
  label: string
  title?: string
  look?: "field" | "bare"
  /** Token name, possibly with opacity: "primary/90". Anything else is off the system. */
  value: string
  /** The colour on the page while no token is set. */
  now?: string
  /** Said instead of its name. */
  shown?: string
  /** It cannot be taken away here. */
  kept?: boolean
  /** Open from the start. */
  fresh?: boolean
  colors: string[]
  resolveColor(token: string): string
  /** The pointer is on a colour, and it may be tried on the page. */
  onPreview?(value: string | null): void
  onChange(value: string | null): void
}

/** Any way of writing a colour as the numbers behind it, so that two of them can be compared. */
let brush: CanvasRenderingContext2D | null = null
const painted = new Map<string, string>()
function paint(color: string) {
  let found = painted.get(color)
  if (found === undefined) {
    brush ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!
    brush.clearRect(0, 0, 1, 1)
    brush.fillStyle = "transparent"
    brush.fillStyle = color
    brush.fillRect(0, 0, 1, 1)
    painted.set(color, (found = String(brush.getImageData(0, 0, 1, 1).data)))
  }
  return found
}
const NOTHING = "0,0,0,0"

/** Picks a colour token. There is no free colour input on purpose. */
export function ColorField({ label, title, look = "field", value, now, shown, kept, fresh, colors, resolveColor, onPreview, onChange }: Props) {
  const token = colorName(value)
  const known = colors.includes(token)
  // What it has from the blocks around goes by the name of its token too.
  const seen = !value && now ? paint(now) : NOTHING
  const same = seen === NOTHING ? undefined : colors.find((c) => paint(resolveColor(c)) === seen)
  const taken = same ? colorWords(same) : seen === NOTHING ? "нет" : "не из дизайн-системы"
  return (
    <Popover defaultOpen={fresh} onOpenChange={(open) => open || onPreview?.(null)}>
      <PopoverTrigger asChild>
        {look === "bare" ? (
          <Button variant="ghost" size="icon-sm" aria-label={label} title={title}>
            {value ? <Swatch color={known ? resolveColor(token) : "transparent"} /> : seen === NOTHING ? <Palette /> : <Swatch color={now!} />}
          </Button>
        ) : (
          <RowButton aria-label={label} title={inCode(value ? colorWords(value) : taken, value || same || taken)} className={cn("justify-between border bg-input px-2.5 text-foreground", value && !known && "border-custom")}>
            <Swatch color={known ? resolveColor(token) : (!value && now) || "transparent"} />
            <span className={cn("flex-1 truncate", !value && "text-muted-foreground")}>{value ? colorWords(value) : shown || taken}</span>
            <ChevronDown className="text-muted-foreground" />
          </RowButton>
        )}
      </PopoverTrigger>
      <PickList align="end" className="w-60" onPointerLeave={() => onPreview?.(null)}>
        {colors.map((c) => (
          <PopoverClose asChild key={c}>
            <RowButton aria-selected={c === token} title={inCode(colorWords(c), c)} onPointerEnter={() => onPreview?.(c)} onFocus={() => onPreview?.(c)} onClick={() => onChange(c)}>
              <Swatch color={resolveColor(c)} />
              <span className="truncate">{colorWords(c)}</span>
            </RowButton>
          </PopoverClose>
        ))}
        {value && !kept && (
          <PopoverClose asChild>
            <RowButton onClick={() => onChange(null)}>Убрать цвет</RowButton>
          </PopoverClose>
        )}
      </PickList>
    </Popover>
  )
}
