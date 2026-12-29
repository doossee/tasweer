import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronDown, Undo2 } from "lucide-react"

import { Swatch } from "@/components/ColorField"
import { ColorPicker, Slider } from "@/components/ColorPicker"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import type { Edit, EditInput, Model, Skin, SkinColor, SkinPlace } from "@/lib/api"
import { pressOf } from "@/lib/keys"
import { contrastOf, hexOf, paint, rgbOf, writtenLike, type Rgb } from "@/lib/colors"
import { colorWords, cornerName, inCode, rawName } from "@/lib/names"
import { cssOf, isStyles, namedOn, themeOn, type Trial } from "@/lib/skin"
import type { Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { plural } from "@/lib/words"

type Token = Extract<EditInput, { type: "token" }>
type Props = {
  model: Model
  /** The page and what stands on it now. */
  page?: { doc: Document; tree: Tree }
  /** A colour that was asked for in another place. */
  asked: { name: string } | null
  onTry(trial: Trial | null): void
  /** Resolves when the page has it. */
  onChange(edit: Token): Promise<unknown>
  onDrop(edits: string[]): void
  onLeave(): void
}

const isAt = (place: SkinPlace, e: Edit) => e.type === "token" && e.file === place.file && String(e.way) === String(place.way)

/** Words on a colour have to be this far from it. */
const READ = 4.5
/** What stands on it, or what it stands on: `primary` and `primary-foreground`. */
function pairOf(colors: SkinColor[], { name }: SkinColor) {
  const other = name === "foreground" ? "background" : name === "background" ? "foreground" : name.endsWith("-foreground") ? name.slice(0, -"-foreground".length) : `${name}-foreground`
  return colors.find((c) => c.name === other)
}

const Title = ({ children }: { children: ReactNode }) => <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{children}</h3>

/** The colours of the whole site and how round its corners are. Whatever is changed here changes on every page. */
export function SkinPanel({ model, page, asked, onTry, onChange, onDrop, onLeave }: Props) {
  const { skin } = model
  const doc = page?.doc
  /** The theme that the site shows now, and the one that was asked for here since. */
  const [now, setNow] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  useLayoutEffect(() => {
    if (!doc) return
    const look = () => setNow(themeOn(doc, skin))
    look()
    const watch = new MutationObserver(look)
    for (const dom of [doc.documentElement, doc.body]) watch.observe(dom, { attributes: true })
    return () => watch.disconnect()
  }, [doc, skin])
  useEffect(() => setChosen(null), [now])
  const theme = skin.themes.find(({ id }) => id === (chosen ?? now)) ?? skin.themes[0]
  const [open, setOpen] = useState<string | null>(null)
  useEffect(
    () => () => {
      onTry(null)
      onLeave()
    },
    []
  )
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => void (asked && setOpen(asked.name)), [asked])
  useEffect(() => {
    if (!asked || open !== asked.name) return
    const row = box.current?.querySelector<HTMLElement>(`[data-token="${CSS.escape(asked.name)}"]`)
    row?.scrollIntoView({ block: "nearest" })
  }, [asked, open])
  // After a press with the mouse no part of the panel has the keyboard, and Esc still closes what is open here first.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (pressOf(e) !== "Escape" || (e.target as HTMLElement).closest("input, textarea, [role=menu], [data-slot=popover-content], [data-slot=dialog-content]")) return
      e.preventDefault()
      e.stopPropagation()
      onTry(null)
      setOpen(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open])
  const [all, setAll] = useState(false)
  const colors = skin.colors.filter(({ values }) => theme && values[theme.id])
  const named = useMemo(() => (page ? namedOn(page.doc, skin.colors.map(({ name }) => name)) : new Set<string>()), [page, skin])
  const [here, others] = [true, false].map((is) => colors.filter(({ name }) => (named.has(name) || !named.size) === is))

  if (!theme || !skin.colors.length) return <PanelNote className="p-4">Цвета этого сайта записаны не в одном месте, поэтому сразу все их не поменять. Попросите об этом Claude в чате.</PanelNote>

  const css = (color: SkinColor, id = theme.id) => cssOf(color.values[id].color, color.within)
  const isOne = skin.themes.length < 2
  const save = async (edit: Token) => {
    await onChange(edit)
    onTry(null)
  }
  const edited = (places: SkinPlace[]) => model.edits.filter((e) => places.some((place) => isAt(place, e))).map((e) => e.uid)

  const token = (color: SkinColor) => {
    const value = color.values[theme.id]
    const [place, ...also] = value.at
    const isOpen = open === color.name
    const mine = edited(value.at)
    const inPalette = isStyles(place) ? [] : paletteOf(skin, value.of)
    const words = colorWords(color.name)
    const put = (text: string) => save({ type: "token", file: place.file, way: place.way, value: text, name: color.name, ...(!isOne && { theme: theme.name }), ...(also.length && { also: also.map(({ file, way }) => ({ file, way })) }) })
    const textOf = (rgb: Rgb) => (isStyles(place) ? writtenLike(rgb, value.color, color.within) : hexOf(rgb))
    const trial = (rgb: Rgb): Trial => ({ color: hexOf(rgb), text: textOf(rgb), on: [{ prop: color.prop, theme: theme.id }] })
    const pair = pairOf(colors, color)
    const contrast = pair?.values[theme.id] ? contrastOf(rgbOf(css(color)), rgbOf(css(pair))) : null
    return (
      <div key={color.name} data-token={color.name} className={cn("rounded-lg", isOpen && "bg-accent")}>
        <RowButton aria-expanded={isOpen} title={inCode(words, color.name)} onClick={() => (onTry(null), setOpen(isOpen ? null : color.name))}>
          <Swatch color={css(color)} />
          <span className="min-w-0 flex-1 truncate text-foreground">{words}</span>
          {mine.length > 0 && <i className="size-1.5 shrink-0 rounded-full bg-component" title="Изменён" />}
          <span className="max-w-24 truncate text-xs text-muted-foreground">{value.of ? rawName(value.of) : hexOf(rgbOf(css(color)))}</span>
          <ChevronDown className={cn("text-muted-foreground transition-transform", isOpen && "rotate-180")} />
        </RowButton>
        {isOpen && (
          <div className="flex flex-col gap-2.5 p-2 pt-1">
            <ColorPicker color={rgbOf(css(color))} onTry={(rgb) => onTry(trial(rgb))} onChange={(rgb) => void put(textOf(rgb))} />
            {inPalette.length > 0 && <Swatches list={inPalette} on={value.of} onTry={(raw) => onTry(raw && trial(rgbOf(raw.value)))} onPick={(raw) => void put(raw.name)} />}
            {contrast !== null && contrast < READ && <PanelNote className="text-destructive">{color.name.endsWith("foreground") ? "Этот текст" : "Текст"} на {color.name.endsWith("foreground") ? "своём фоне" : "этом цвете"} читается плохо: контраст {contrast.toFixed(1)}, а нужно {READ}</PanelNote>}
            {mine.length > 0 && <Back onPress={() => onDrop(mine)} />}
          </div>
        )}
      </div>
    )
  }

  const raws = skin.raw.map((raw) => ({ raw, uses: skin.colors.flatMap(({ name, values }) => Object.entries(values).flatMap(([id, { of }]) => (of === raw.name ? [{ name, id }] : []))) }))
  const raw = raws.find((one) => open === `raw ${one.raw.name}`)
  const trialOf = ({ raw, uses }: (typeof raws)[number], rgb: Rgb): Trial => ({
    color: hexOf(rgb),
    text: writtenLike(rgb, raw.value),
    on: isStyles(raw) ? [{ prop: raw.name, theme: null }] : uses.map(({ name, id }) => ({ prop: skin.colors.find((c) => c.name === name)!.prop, theme: id })),
  })
  const corners = skin.corners.filter((one) => one.theme === "" || one.theme === theme.id)
  return (
    <div ref={box} data-skin="" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2">
      {!isOne && (
        <div className="flex flex-col gap-1.5">
          <Segmented aria-label="Тема" value={theme.id || "usual"} onValueChange={(id) => (onTry(null), setChosen(id === "usual" ? "" : id))}>
            {skin.themes.map(({ id, name }) => (
              <SegmentedItem key={id} value={id || "usual"} className="flex-1">
                {name}
              </SegmentedItem>
            ))}
          </Segmented>
          {now !== null && now !== theme.id && <PanelNote className="px-2">На сайте сейчас другая тема. Включите эту на самом сайте, и правка будет видна сразу.</PanelNote>}
        </div>
      )}
      <section>
        <Title>{others.length ? "На этой странице" : "Цвета"}</Title>
        {here.map(token)}
        {others.length > 0 && (
          <RowButton aria-expanded={all} onClick={() => setAll(!all)}>
            <span className="flex-1 text-muted-foreground">{all ? "Остальные цвета" : `Ещё ${plural(others.length, "цвет", "цвета", "цветов")}`}</span>
            <ChevronDown className={cn("text-muted-foreground transition-transform", all && "rotate-180")} />
          </RowButton>
        )}
        {(all || others.some(({ name }) => name === open)) && others.map(token)}
      </section>
      {raws.length > 0 && (
        <section>
          <Title>Палитра</Title>
          <div className="px-2">
            <Swatches list={skin.raw} on={raw?.raw.name} usesOf={(name) => raws.find((one) => one.raw.name === name)!.uses.length} onPick={({ name }) => (onTry(null), setOpen(open === `raw ${name}` ? null : `raw ${name}`))} />
          </div>
          {raw && (
            <div className="mt-2 flex flex-col gap-2.5 rounded-lg bg-accent p-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="truncate">{rawName(raw.raw.name)}</span>
                <PanelNote className="truncate" title={raw.uses.map(({ name }) => colorWords(name)).join(", ")}>
                  {raw.uses.length ? `Стоит в ${plural(raw.uses.length, "цвете", "цветах", "цветах")} сайта` : "Пока нигде не стоит"}
                </PanelNote>
              </div>
              <ColorPicker key={raw.raw.name} color={rgbOf(cssOf(raw.raw.value, null))} onTry={(rgb) => onTry(trialOf(raw, rgb))} onChange={(rgb) => void save({ type: "token", file: raw.raw.file, way: raw.raw.way, value: writtenLike(rgb, raw.raw.value), name: raw.raw.name })} />
              {edited([raw.raw]).length > 0 && <Back onPress={() => onDrop(edited([raw.raw]))} />}
            </div>
          )}
        </section>
      )}
      {corners.length > 0 && (
        <section>
          <Title>Скругление углов</Title>
          {corners.map((one) => {
            const [, digits, unit = ""] = one.value.match(/^([\d.]+)(\w*)$/) ?? []
            const size = Number(digits) * (unit === "rem" ? 16 : 1)
            const text = (px: number) => `${unit === "rem" ? Number((px / 16).toFixed(4)) : px}${unit}`
            const mine = edited([one])
            return (
              <div key={one.way.join()} className="flex h-8 items-center gap-2 px-2">
                {corners.length > 1 && (
                  <span className="w-28 shrink-0 truncate text-subtle" title={inCode(cornerName(one.name), one.name)}>
                    {cornerName(one.name)}
                  </span>
                )}
                <Slider label={corners.length > 1 ? `Скругление: ${cornerName(one.name)}` : "Скругление"} value={size} most={32} said={`${size} пикселей`} onChange={(px, isEnd) => (isEnd ? void save({ type: "token", file: one.file, way: one.way, value: text(px), name: one.name }) : onTry({ text: text(px), on: [{ prop: one.way.at(-1)!, theme: null }] }))} />
                <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{size}px</span>
                {mine.length > 0 && (
                  <Button variant="ghost" size="icon-xs" aria-label="Вернуть как было" title="Вернуть как было" onClick={() => onDrop(mine)}>
                    <Undo2 />
                  </Button>
                )}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

const Back = ({ onPress }: { onPress(): void }) => (
  <Button variant="secondary" size="sm" className="self-start" onClick={onPress}>
    <Undo2 />
    Вернуть как было
  </Button>
)

type Raw = Skin["raw"][number]
/** The colours of the palette that one of them belongs to. */
function paletteOf({ raw }: Skin, name: string | undefined): Raw[] {
  const at = raw.find((one) => one.name === name)
  return at ? raw.filter((one) => one.file === at.file && String(one.way.slice(0, -1)) === String(at.way.slice(0, -1))) : []
}

/** Colours in rows, to press one of them. */
function Swatches({ list, on, usesOf, onTry, onPick }: { list: Raw[]; on?: string; usesOf?(name: string): number; onTry?(raw: Raw | null): void; onPick(raw: Raw): void }) {
  return (
    <div className="flex flex-wrap gap-1" onPointerLeave={() => onTry?.(null)}>
      {list.map((raw) => {
        const uses = usesOf?.(raw.name)
        return (
          <button
            key={raw.name}
            type="button"
            aria-label={rawName(raw.name)}
            aria-pressed={raw.name === on}
            title={[rawName(raw.name), paint(cssOf(raw.value, null)) && hexOf(rgbOf(cssOf(raw.value, null))), uses !== undefined && (uses ? `в ${plural(uses, "цвете", "цветах", "цветах")}` : "нигде не стоит")].filter(Boolean).join(" · ")}
            className="size-5 rounded-md border outline-none aria-pressed:ring-2 aria-pressed:ring-ring focus-visible:ring-2 focus-visible:ring-ring"
            style={{ background: cssOf(raw.value, null) }}
            onPointerEnter={() => onTry?.(raw)}
            onClick={() => onPick(raw)}
          />
        )
      })}
    </div>
  )
}
