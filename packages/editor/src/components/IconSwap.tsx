import { useEffect, useRef, useState, type ReactElement } from "react"

import { IconPicker } from "@/components/IconPicker"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Tooltip } from "@/components/ui/tooltip"
import type { IconPlace, Model } from "@/lib/api"
import { lookIn, setOn, tryIcon, usualLook, type Icon, type IconChoice } from "@/lib/icons"
import { places } from "@/lib/words"

export type IconDoing = {
  icon: Icon
  /** Where the choice is open. */
  at: "bar" | "panel" | null
  onOpen(at: "bar" | "panel" | null): void
  /** Resolves when the page has it, or will not have it. */
  put(choice: IconChoice, places: IconPlace[]): Promise<unknown>
}

const ALL = "all"

/** Another icon in the place of one: the choice opens by the button that is given, and shows itself on the page. */
export function IconSwap({ model, doing: { icon, at, onOpen, put }, by, children }: { model: Model; doing: IconDoing; by: "bar" | "panel"; children: ReactElement }) {
  const [place, setPlace] = useState(ALL)
  const doc = icon.svg.ownerDocument
  const open = at === by
  /** Of several drawings that are on their way the last one is meant. */
  const turn = useRef(0)
  const show = async (one: IconChoice | null) => {
    const mine = ++turn.current
    if (!one) return tryIcon(null, null)
    const set = await setOn(doc, one.source)
    const [drawn] = (await set?.draw([one.name], one.source === icon.source ? icon.look : usualLook(model, one.source))) ?? []
    if (mine === turn.current) tryIcon(icon.svg, drawn ?? null)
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
      <PopoverContent className="w-80">
        <IconPicker doc={doc} sources={[...new Set([...(icon.source ? [icon.source] : []), ...model.icons])]} now={icon.names} lookIn={(source) => lookIn(model, source, icon)} about={icon.about} onTry={(one) => void show(one)} onPick={(one) => void pick(one)}>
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
