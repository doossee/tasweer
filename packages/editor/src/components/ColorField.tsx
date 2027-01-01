import { useContext, useMemo, useState } from "react"
import { ArrowLeft, ChevronDown, Palette, SwatchBook } from "lucide-react"

import { ColorPicker } from "@/components/ColorPicker"
import { PickList } from "@/components/StepField"
import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Swatch } from "@/components/ui/swatch"
import { CALLED } from "@/lib/called"
import { hexOf, paint, rgbOf, type Rgb } from "@/lib/colors"
import { isApp } from "@/lib/flutter"
import { colorWords, inCode, namesake, wordsAmong } from "@/lib/names"
import { SkinContext } from "@/lib/skin"
import { cn } from "@/lib/utils"
import { colorName, isToken } from "tasweer/classes"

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
  /** The site has names for some colours, and nothing in it asks for no others. */
  isFree?: boolean
  /** What the chosen name stands for can be another colour, for all who go by it. */
  onTurn?: { label: string; color: string; onTry(color: Rgb): void; onChange(color: Rgb): void }
  resolveColor(token: string): string
  /** The pointer is on a colour, and it may be tried on the page. */
  onPreview?(value: string | null): void
  onChange(value: string | null): void
}

const NOTHING = "0,0,0,0"

/** Any colour the way a class has one that goes by no name. */
const loose = (color: Rgb) => `[${hexOf(color)}]`

/**
 * Picks a colour token. A site that has names for its colours gets no free input on purpose: what a token looks like is changed for the whole site at once.
 * One that has none would have nothing to choose from, and one of plain CSS has not decided on them.
 */
export function ColorField({ label, title, look = "field", ink = false, value, now, shown, kept, fresh, colors, isFree = false, onTurn, resolveColor, onPreview, onChange }: Props) {
  const openSkin = useContext(SkinContext)
  const [turning, setTurning] = useState(false)
  const [mixing, setMixing] = useState(false)
  const token = colorName(value)
  const known = colors.includes(token)
  const wordsOf = useMemo(() => wordsAmong(colors), [colors])
  // What it has from the blocks around goes by the name of its token too.
  const seen = !value && now ? paint(now) : NOTHING
  const same = seen === NOTHING ? undefined : namesake(colors.filter((c) => paint(resolveColor(c)) === seen), ink)
  const chosen = known ? token : same
  const color = (known ? "" : now) || resolveColor(token) || "transparent"
  const [red, green, blue, alpha] = rgbOf(color)
  /** `Colors.teal` is a colour of Flutter, and no app can make another one of it. */
  const whole = isApp && chosen && /^(Cupertino)?Colors\./.test(chosen) ? undefined : chosen
  const isDrawn = /gradient\(/.test(value || now || "")
  const taken = isDrawn || same ? colorWords(same ?? (value || now!)) : seen === NOTHING ? "нет" : colors.length && !isFree ? "не из дизайн-системы" : hexOf([red, green, blue, alpha])
  return (
    <Popover defaultOpen={fresh} onOpenChange={(open) => (setTurning(false), setMixing(false), open || onPreview?.(null))}>
      <PopoverTrigger asChild>
        {look === "bare" ? (
          <Button variant="ghost" size="icon-sm" aria-label={label} title={title}>
            {value || seen !== NOTHING ? <Swatch color={color} /> : <Palette />}
          </Button>
        ) : (
          <RowButton aria-label={label} title={inCode(value ? wordsOf(value) : taken, value || same || taken)} className={cn("justify-between border bg-input px-2.5 text-foreground", value && colors.length > 0 && !isFree && !isDrawn && !isToken(value, colors) && "border-custom")}>
            <Swatch color={color} />
            <span className={cn("flex-1 truncate", !value && "text-muted-foreground")}>{value ? wordsOf(value) : shown || taken}</span>
            <ChevronDown className="text-muted-foreground" />
          </RowButton>
        )}
      </PopoverTrigger>
      <PickList align="end" className="w-60" onPointerLeave={() => onPreview?.(null)}>
        {turning && onTurn && (
          <>
            <RowButton onClick={() => setTurning(false)}>
              <ArrowLeft className="text-muted-foreground" />
              {onTurn.label}
            </RowButton>
            <div className="p-1.5">
              <ColorPicker color={rgbOf(onTurn.color)} onTry={onTurn.onTry} onChange={onTurn.onChange} />
            </div>
          </>
        )}
        {!turning && !mixing && colors.map((c) => (
          <PopoverClose asChild key={c}>
            <RowButton aria-selected={c === token} title={inCode(wordsOf(c), c)} onPointerEnter={() => onPreview?.(c)} onFocus={() => onPreview?.(c)} onClick={() => onChange(c)}>
              <Swatch color={resolveColor(c)} />
              <span className="truncate">{wordsOf(c)}</span>
            </RowButton>
          </PopoverClose>
        ))}
        {isFree && colors.length > 0 && (
          <RowButton onClick={() => setMixing(!mixing)}>
            {mixing ? <ArrowLeft className="text-muted-foreground" /> : <Palette className="text-muted-foreground" />}
            Другой цвет
          </RowButton>
        )}
        {(mixing || !colors.length) && (
          <div className="p-1.5">
            {/* What is not seen yet is seen from the first colour on. */}
            <ColorPicker color={[red, green, blue, alpha || 1]} onTry={(next) => onPreview?.(loose(next))} onChange={(next) => onChange(loose(next))} />
          </div>
        )}
        {value && !kept && !mixing && (
          <PopoverClose asChild>
            <RowButton onClick={() => onChange(null)}>Убрать цвет</RowButton>
          </PopoverClose>
        )}
        {onTurn && !turning && (
          <div className="sticky -bottom-1.5 -mx-1.5 mt-1 -mb-1.5 border-t bg-popover p-1.5" onPointerEnter={() => onPreview?.(null)}>
            <RowButton onClick={() => setTurning(true)}>
              <SwatchBook className="text-muted-foreground" />
              {onTurn.label}
            </RowButton>
          </div>
        )}
        {openSkin && colors.length > 0 && !onTurn && !mixing && (
          <div className="sticky -bottom-1.5 -mx-1.5 mt-1 -mb-1.5 border-t bg-popover p-1.5" onPointerEnter={() => onPreview?.(null)}>
            <PopoverClose asChild>
              <RowButton title={whole && `Изменить «${colorWords(whole)}» сразу везде`} onFocus={() => onPreview?.(null)} onClick={() => openSkin(whole)}>
                <SwatchBook className="text-muted-foreground" />
                {whole ? `Изменить ${CALLED.all}` : `Цвета всего ${CALLED.of}`}
              </RowButton>
            </PopoverClose>
          </div>
        )}
      </PickList>
    </Popover>
  )
}
