import { useContext } from "react"
import { ChevronDown, Palette, SwatchBook } from "lucide-react"

import { PickList } from "@/components/StepField"
import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { paint } from "@/lib/colors"
import { colorWords, inCode, namesake } from "@/lib/names"
import { SkinContext } from "@/lib/skin"
import { cn } from "@/lib/utils"
import { colorName, isToken } from "tasweer/classes"

export function Swatch({ color, className }: { color: string; className?: string }) {
  return <i className={cn("size-4 shrink-0 rounded-sm border", className)} style={{ background: color }} />
}

type Props = {
  label: string
  title?: string
  look?: "field" | "bare"
  /** It is about letters, not about what they stand on. */
  ink?: boolean
  /** Token name, possibly with opacity: "primary/90". Anything else is off the system. */
  value: string
  /** The colour on the page: all that can be seen of one that is off the system, or comes from the blocks around. */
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

const NOTHING = "0,0,0,0"

/** Picks a colour token. There is no free colour input on purpose: what a token looks like is changed for the whole site at once. */
export function ColorField({ label, title, look = "field", ink = false, value, now, shown, kept, fresh, colors, resolveColor, onPreview, onChange }: Props) {
  const openSkin = useContext(SkinContext)
  const token = colorName(value)
  const known = colors.includes(token)
  // What it has from the blocks around goes by the name of its token too.
  const seen = !value && now ? paint(now) : NOTHING
  const same = seen === NOTHING ? undefined : namesake(colors.filter((c) => paint(resolveColor(c)) === seen), ink)
  const chosen = known ? token : same
  const color = (known ? "" : now) || resolveColor(token) || "transparent"
  const taken = same ? colorWords(same) : seen === NOTHING ? "нет" : "не из дизайн-системы"
  return (
    <Popover defaultOpen={fresh} onOpenChange={(open) => open || onPreview?.(null)}>
      <PopoverTrigger asChild>
        {look === "bare" ? (
          <Button variant="ghost" size="icon-sm" aria-label={label} title={title}>
            {value || seen !== NOTHING ? <Swatch color={color} /> : <Palette />}
          </Button>
        ) : (
          <RowButton aria-label={label} title={inCode(value ? colorWords(value) : taken, value || same || taken)} className={cn("justify-between border bg-input px-2.5 text-foreground", value && !isToken(value, colors) && "border-custom")}>
            <Swatch color={color} />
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
        {openSkin && (
          <div className="sticky -bottom-1.5 -mx-1.5 mt-1 -mb-1.5 border-t bg-popover p-1.5" onPointerEnter={() => onPreview?.(null)}>
            <PopoverClose asChild>
              <RowButton title={chosen && `Изменить «${colorWords(chosen)}» сразу везде`} onFocus={() => onPreview?.(null)} onClick={() => openSkin(chosen)}>
                <SwatchBook className="text-muted-foreground" />
                {chosen ? "Изменить на всём сайте" : "Цвета всего сайта"}
              </RowButton>
            </PopoverClose>
          </div>
        )}
      </PickList>
    </Popover>
  )
}
