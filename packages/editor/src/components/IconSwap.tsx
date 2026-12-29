import { useEffect, useRef, useState, type ReactElement } from "react"
import { ImageUp } from "lucide-react"

import { IconPicker } from "@/components/IconPicker"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Tooltip } from "@/components/ui/tooltip"
import type { IconPlace, Model } from "@/lib/api"
import { drawnAs, tryIcon, type Icon, type IconChoice } from "@/lib/icons"
import { takesPasted } from "@/lib/pasted"
import { places } from "@/lib/words"

export type IconDoing = {
  icon: Icon
  /** Where the choice is open. */
  at: "bar" | "panel" | null
  onOpen(at: "bar" | "panel" | null): void
  /** Resolves when the page has it, or will not have it. */
  put(choice: IconChoice, places: IconPlace[]): Promise<unknown>
  /** A drawing of the person takes its place: a file that they choose, or what they have copied. */
  own?: { choose(): void; put(file: File): void } | null
}

const ALL = "all"

/** Another icon in the place of one: the choice opens by the button that is given, and shows itself on the page. */
export function IconSwap({ model, doing: { icon, at, onOpen, put, own }, by, children }: { model: Model; doing: IconDoing; by: "bar" | "panel"; children: ReactElement }) {
  const [place, setPlace] = useState(ALL)
  const doc = icon.svg.ownerDocument
  const open = at === by
  /** Of several drawings that are on their way the last one is meant. */
  const turn = useRef(0)
  const show = async (one: IconChoice | null) => {
    const mine = ++turn.current
    if (!one) return tryIcon(null, null)
    const drawn = await drawnAs(model, icon, one)
    if (mine === turn.current) tryIcon(icon.svg, drawn)
  }
  const change = (open: boolean) => {
    if (!open) void show(null)
    setPlace(ALL)
    onOpen(open ? by : null)
  }
  // The block may be gone, and the choice with it.
  useEffect(() => () => void (open && show(null)), [open])
  const pick = async (one: IconChoice) => {
    const places = place === ALL ? icon.places : [icon.places[Number(place)]]
    await show(one)
    onOpen(null)
    await put(one, places)
  }
  return (
    <Popover open={open} onOpenChange={change}>
      <Tooltip label="Другая иконка из набора проекта">
        <PopoverTrigger asChild>{children}</PopoverTrigger>
      </Tooltip>
      <PopoverContent className="w-80" onPaste={own ? takesPasted((file) => (change(false), own.put(file))) : undefined}>
        <IconPicker
          model={model}
          doc={doc}
          icon={icon}
          onTry={(one) => void show(one)}
          onPick={(one) => void pick(one)}
          foot={
            own && (
              <Button variant="ghost" size="sm" onClick={() => (change(false), own.choose())}>
                <ImageUp />Свой рисунок…
              </Button>
            )
          }
        >
          {icon.places.length > 1 && (
            <div className="flex items-center gap-2 px-1.5">
              <PanelNote className="flex-1">Код называет её в {places(icon.places.length)}. Где сменить?</PanelNote>
              <Select value={place} onValueChange={setPlace}>
                <SelectTrigger aria-label="Где сменить" className="w-32" />
                <SelectContent>
                  <SelectItem value={ALL}>Везде</SelectItem>
                  {icon.places.map(({ words, line }, i) => (
                    <SelectItem key={i} value={String(i)}>
                      {words[0] ?? `Строка ${line}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {!icon.places.length && <PanelNote className="px-1.5">Код выбирает эту иконку сам, поэтому заменит её Claude. Нажмите на новую, и просьба будет готова.</PanelNote>}
        </IconPicker>
      </PopoverContent>
    </Popover>
  )
}

/** The icon as it is now. */
export const IconFace = ({ face }: { face: string }) => <span aria-hidden className="contents" dangerouslySetInnerHTML={{ __html: face }} />
