import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { ChevronDown, Download } from "lucide-react"

import { FontList } from "@/components/FontList"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { keepFont, type Edit, type EditInput, type Model, type SkinFont } from "@/lib/api"
import { fontsOn, OF_PHONE, SAMPLE, useSamples } from "@/lib/fonts"
import { learnFonts } from "@/lib/glyphs"
import { cn } from "@/lib/utils"
import { plural, weightOf } from "@/lib/words"

export type FontEdit = Extract<EditInput, { type: "font" }>
type Props = {
  model: Model
  page?: { doc: Document }
  /** The fonts of all words that are on the page now. */
  seen: string[]
  /** The font whose list is open. One without a name is that of the phone. */
  open: string | null
  onOpen(name: string | null): void
  /** Resolves to nothing when it was refused. */
  onChange(edit: FontEdit): Promise<unknown>
  /** The button that takes edits back, for a font that has some. */
  back(edits: Edit[]): ReactNode
  title(words: string): ReactNode
}

const nameOf = ({ name }: Pick<SkinFont, "name">) => name ?? ""

/** The fonts of a whole app, those first that its page is written with. Another one that is chosen here comes into all of the code, with its files. */
export function FontSection({ model, page, seen, open, onOpen, onChange, back, title }: Props) {
  const fonts = model.skin.fonts ?? []
  /** The names that the open one has had since: while one after another is tried on the list stays where it is. */
  const [trail, setTrail] = useState<string[]>([])
  useEffect(() => setTrail(open === null ? [] : [open]), [open])
  const opened = open === null ? undefined : [...trail, open].reverse().flatMap((name) => fonts.find((font) => nameOf(font) === name) ?? [])[0]
  const box = useRef<HTMLElement>(null)
  const anchor = useRef<HTMLElement | null>(null)
  anchor.current = (opened && box.current?.querySelector<HTMLElement>(`[data-font="${CSS.escape(nameOf(opened))}"]`)) ?? box.current
  useEffect(() => void learnFonts(true), [model.skin.fonts])
  const isOwn = (font: SkinFont) => !font.library && !font.isLacking
  const lettersOf = useSamples(fonts.flatMap((font) => (font.name === null ? [] : { name: font.name, isOwn: isOwn(font) })))

  const [coming, setComing] = useState<string | null>(null)
  /** The last one that was pressed. Those before it need not get to the page any more. */
  const wanted = useRef<string | null>(null)
  const turn = useRef<Promise<void>>(Promise.resolve())
  const now = useRef<string | null>(null)
  if (!coming) now.current = opened?.name ?? null
  const pick = (value: string) => {
    if (value === (coming ?? now.current)) return
    wanted.current = value
    setComing(value)
    // What keeps the files from coming the edit says itself.
    const files = keepFont(value).catch(() => null)
    turn.current = turn.current.then(async () => {
      await files
      if (wanted.current !== value) return
      if (now.current !== value && (await onChange({ type: "font", was: now.current, value }))) {
        if (names.has(now.current ?? "")) names.add(value)
        now.current = value
        setTrail((all) => [...all, value])
      }
      if (wanted.current === value) setComing(null)
    })
  }

  const [more, setMore] = useState(false)
  /** Those that have been on the page stay in their place while it gets another one. */
  const been = useRef({ at: "", names: new Set<string>() })
  const at = page?.doc.location.pathname ?? ""
  if (been.current.at !== at) been.current = { at, names: new Set() }
  const { names } = been.current
  for (const name of fontsOn(fonts, seen)) names.add(name)
  const here = fonts.filter((font) => !names.size || names.has(nameOf(font)))
  const others = fonts.filter((font) => !here.includes(font))
  if (!fonts.length) return null

  const row = (font: SkinFont) => {
    const { name, isMain, isLacking, isKnown, bytes } = font
    const isOpen = font === opened
    const mine = model.edits.filter((e) => e.type === "font" && !e.quiet && e.value === name)
    return (
      <div key={nameOf(font)} data-font={nameOf(font)} className={cn("rounded-lg", isOpen && "bg-accent")}>
        <div className="flex items-center gap-1">
          <RowButton aria-haspopup="dialog" aria-expanded={isOpen} title={name === null ? "Тот, что есть в телефоне: Roboto на Android, San Francisco на iPhone" : name} onClick={() => onOpen(isOpen ? null : nameOf(font))}>
            <span aria-hidden className="w-7 shrink-0 text-center text-base leading-none text-foreground" style={{ fontFamily: name === null ? undefined : lettersOf({ name, isOwn: isOwn(font) }) }}>
              {SAMPLE}
            </span>
            <span className="min-w-0 flex-1 truncate text-foreground">{name ?? OF_PHONE}</span>
            {isMain && fonts.length > 1 && <span className="text-xs text-muted-foreground">основной</span>}
            <ChevronDown className={cn("text-muted-foreground transition-transform", isOpen && "rotate-180")} />
          </RowButton>
          {mine.length > 0 && back(mine)}
        </div>
        {name !== null && isLacking && (
          <div className="flex flex-col items-start gap-2 px-2 pt-0.5 pb-2">
            <PanelNote>Файлов этого шрифта в проекте нет, поэтому в телефоне на его месте будет обычный.</PanelNote>
            {isKnown && (
              <Button variant="secondary" size="sm" onClick={() => void onChange({ type: "font", was: name, value: name })}>
                <Download />
                Добавить файлы
              </Button>
            )}
          </div>
        )}
        {bytes !== undefined && <PanelNote className="px-2 pt-0.5 pb-2">Файлы этого шрифта весят {weightOf(bytes)}, и приложение больше на столько же.</PanelNote>}
      </div>
    )
  }
  return (
    <section ref={box} data-fonts="">
      {title(others.length ? "Шрифты на этой странице" : fonts.length > 1 ? "Шрифты" : "Шрифт")}
      {here.map(row)}
      {others.length > 0 && (
        <RowButton aria-expanded={more} onClick={() => setMore(!more)}>
          <span className="flex-1 text-muted-foreground">{more ? "Остальные шрифты" : `Ещё ${plural(others.length, "шрифт", "шрифта", "шрифтов")}`}</span>
          <ChevronDown className={cn("text-muted-foreground transition-transform", more && "rotate-180")} />
        </RowButton>
      )}
      {(more || (opened && others.includes(opened))) && others.map(row)}
      <Popover open={Boolean(opened)} onOpenChange={(on) => !on && onOpen(null)}>
        <PopoverAnchor virtualRef={anchor as RefObject<HTMLElement>} />
        <PopoverContent
          side="left"
          className="w-80"
          // A row opens and closes its list itself.
          onInteractOutside={(e) => box.current?.contains(e.target as Node) && e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            anchor.current?.querySelector("button")?.focus()
          }}
        >
          {opened && <FontList now={opened.name} coming={coming} onPick={pick} />}
        </PopoverContent>
      </Popover>
    </section>
  )
}
