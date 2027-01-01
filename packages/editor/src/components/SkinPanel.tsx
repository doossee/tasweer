import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronDown, Undo2, WandSparkles } from "lucide-react"

import { ColorPicker, Slider } from "@/components/ColorPicker"
import { FontSection, type FontEdit } from "@/components/FontSection"
import { ShapeSection } from "@/components/ShapeSection"
import { TypeSection, type StyleEdit } from "@/components/TypeSection"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Swatch } from "@/components/ui/swatch"
import type { Edit, EditInput, Model, Skin, SkinColor, SkinPlace, SkinValue } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { contrastOf, hexOf, paint, rgbOf, writtenLike, type Rgb } from "@/lib/colors"
import { isApp, mirrorOf, turnDark } from "@/lib/flutter"
import { pressOf } from "@/lib/keys"
import { colorWords, cornerName, inCode, rawName, wordsAmong } from "@/lib/names"
import { cssOf, FONT, groundUnder, isStyles, namedOn, onPage, SHAPE, shownOn, themeOn, toldOn, TYPE, type Trial } from "@/lib/skin"
import type { Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { plural } from "@/lib/words"

type Token = Extract<EditInput, { type: "token" }>
type Props = {
  model: Model
  /** The page and what stands on it now. */
  page?: { doc: Document; tree: Tree }
  /** This page on all screens that are open. Others than before when one of them has changed. */
  screens: object
  /** A colour that was asked for in another place, a font, a style of text or some corners: `font Inter`, `type titleLarge`, `shape cardTheme`. */
  asked: { name: string } | null
  onTry(trial: Trial | null): void
  /** Resolves when the page has it. */
  onChange(edit: Token | FontEdit | StyleEdit): Promise<unknown>
  onDrop(edits: string[]): void
  onLeave(): void
}

type Spot = Pick<SkinPlace, "file" | "way">
const isSame = (one: Spot, other: Spot) => one.file === other.file && String(one.way) === String(other.way)
const isAt = (place: Spot, e: Edit) => e.type === "token" && isSame(place, e)

/** Words on a colour have to be this far from it. */
const READ = 4.5
/** What stands on it, or what it stands on: `primary` and `primary-foreground`. */
function pairOf(colors: SkinColor[], { name }: SkinColor) {
  if (isApp) return colors.find((c) => c.name === groundUnder(name)) ?? colors.find((c) => groundUnder(c.name) === name)
  const other = name === "foreground" ? "background" : name === "background" ? "foreground" : name.endsWith("-foreground") ? name.slice(0, -"-foreground".length) : `${name}-foreground`
  return colors.find((c) => c.name === other)
}

/** Whether both themes have a colour from the same place. */
const isShared = ({ values }: SkinColor) => Object.values(values).length > 1 && Object.values(values).every(({ at }, _, [first]) => isSame(at[0], first.at[0]))
/** What a person should know before a colour of an app is changed. */
function noteOn(color: SkinColor, { isMade, of }: SkinValue): string {
  const isSeed = color.name === "seed"
  if (isMade) return isSeed ? "Своей основы у темы пока нет, и Flutter берёт обычную. Выберите цвет, и остальные сложатся из него." : "Этот цвет Flutter делает сам, из основы темы. Выбранный здесь больше не будет меняться вместе с ней."
  return [isSeed && "Из этого цвета Flutter складывает остальные.", of && `В коде это ${rawName(of)}, и он изменится везде, где стоит.`, !color.isConst && isShared(color) && "Он один для обеих тем."].filter(Boolean).join(" ")
}
/** An app takes so long to turn from one theme to the other, unless it has chosen for itself. */
const TURNS = 1200

const Title = ({ children }: { children: ReactNode }) => <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{children}</h3>

const NONE: string[] = []

/** What of the panel is no colour. */
const isOther = (name: string) => [FONT, TYPE, SHAPE].some((kind) => name.startsWith(kind))

/** The colours of the whole site or app, the fonts and the styles of text of an app, and how round the corners are. Whatever is changed here changes on every page. */
export function SkinPanel({ model, page, screens, asked, onTry, onChange, onDrop, onLeave }: Props) {
  const { skin } = model
  const doc = page?.doc
  /** The theme that the site shows now, and the one that was asked for here since. */
  const [now, setNow] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  /** All that an app has said of its colours. */
  const [told, setTold] = useState("")
  useLayoutEffect(() => {
    if (!doc) return
    const look = () => {
      setNow(themeOn(doc, skin))
      if (isApp) setTold(doc.documentElement.style.cssText)
    }
    look()
    const watch = new MutationObserver(look)
    for (const dom of [doc.documentElement, doc.body]) watch.observe(dom, { attributes: true })
    return () => watch.disconnect()
  }, [doc, skin])
  useEffect(() => setChosen(null), [now])
  // An app goes by what the computer has, and shows the other theme while that is worked on.
  const wanted = useRef<string | null>(null)
  const [isLate, setLate] = useState(false)
  useEffect(() => {
    if (!isApp) return
    wanted.current = chosen ?? wanted.current
    if (wanted.current) turnDark(wanted.current === "dark")
    setLate(false)
    const timer = setTimeout(() => setLate(true), TURNS)
    return () => clearTimeout(timer)
  }, [chosen, doc])
  // A screen that is opened beside the first one meanwhile shows the same theme.
  useEffect(() => void (isApp && wanted.current && turnDark(wanted.current === "dark")), [screens])
  useEffect(() => () => void (isApp && turnDark(null)), [])
  const theme = skin.themes.find(({ id }) => id === (chosen ?? now)) ?? skin.themes[0]
  const [open, setOpen] = useState<string | null>(null)
  useEffect(
    () => () => {
      onTry(null)
      onLeave()
    },
    []
  )
  const [all, setAll] = useState(false)
  // A constant of an app that its theme goes by is there once, as the colour of the theme.
  const led = new Set(skin.colors.flatMap(({ values, isConst }) => (theme && !isConst && values[theme.id]?.of) || []))
  const colors = skin.colors.filter(({ name, values, isConst }) => theme && values[theme.id] && !(isConst && led.has(name)) && (!values[theme.id].isMade || now === theme.id))
  /** The colour that is open. What was asked for may go by another name here. */
  const opened = !isApp || !open || isOther(open) || colors.some(({ name }) => name === open) ? open : (colors.find(({ values }) => values[theme.id].of === open)?.name ?? (colors[0]?.name === "seed" ? "seed" : null))
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => void (asked && setOpen(asked.name)), [asked])
  useEffect(() => {
    if (!asked || !opened || open !== asked.name) return
    const find = (...places: string[]) => places.map((place) => box.current?.querySelector<HTMLElement>(place)).find(Boolean)
    // A browser may have more to say of a scroll, and that is nothing to end this effect with.
    if (opened.startsWith(FONT)) return void find("[data-fonts]")?.scrollIntoView({ block: "nearest" })
    if (opened.startsWith(TYPE)) return void find("[data-type]:has([aria-expanded=true])", "[data-types]")?.scrollIntoView({ block: "start" })
    const row = opened.startsWith(SHAPE) ? find("[data-shape].bg-accent", "[data-shapes]") : find(`[data-token="${CSS.escape(opened)}"]`)
    row?.scrollIntoView({ block: "nearest" })
    if (opened.startsWith(SHAPE)) row?.querySelector("input")?.focus({ preventScroll: true })
  }, [asked, open, opened])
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
  const css = (color: SkinColor, id = theme.id) => cssOf(isApp ? onPage(doc, color.values[id].color) : color.values[id].color, color.within)
  const seen = useMemo(() => (isApp && page ? mirrorOf(page.doc)?.seen : undefined), [page, skin, told])
  /** Those that have been on the page of an app stay in their place while it gets another colour. */
  const been = useRef({ on: "", names: new Set<string>() })
  const named = useMemo(() => {
    if (!page) return new Set<string>()
    if (!isApp) return model.theme.mute ? toldOn(page.doc, skin.colors) : namedOn(page.doc, skin.colors.map(({ name }) => name))
    const on = `${theme?.id} ${page.doc.location.pathname}`
    const names = new Map(colors.flatMap((color) => [color.name, color.values[theme.id].of ?? color.name].map((name) => [name, css(color)] as const)))
    been.current = { on, names: new Set([...(been.current.on === on ? been.current.names : ["seed", "scaffoldBackgroundColor"]), ...shownOn(page, model, names, seen)]) }
    return been.current.names
  }, [page, skin, seen, theme?.id])
  const isHere = ({ name, values }: SkinColor) => !named.size || named.has(name) || (isApp && named.has(values[theme.id].of ?? ""))
  const [here, others] = [colors.filter(isHere), colors.filter((color) => !isHere(color))]

  if (!theme || !(skin.colors.length || skin.fonts?.length || skin.styles?.length || skin.shapes?.length)) return <PanelNote className="p-4">Цвета {isApp ? "этого приложения" : "этого сайта"} записаны не в одном месте, поэтому сразу все их не поменять. Попросите об этом Claude в чате.</PanelNote>

  const isOne = skin.themes.length < 2
  const wordsOf = wordsAmong(colors.map(({ name }) => name))
  const save = async (edit: Token) => {
    await onChange(edit)
    onTry(null)
  }
  const edited = (places: Spot[]) => model.edits.filter((e) => places.some((place) => isAt(place, e))).map((e) => e.uid)

  const token = (color: SkinColor) => {
    const value = color.values[theme.id]
    const [place, ...also] = value.at
    const isOpen = opened === color.name
    const mine = edited(value.at)
    const inPalette = isStyles(place) ? [] : paletteOf(skin, value.of)
    const words = wordsOf(color.name)
    const about = { name: color.name, ...(!isOne && !(isApp && isShared(color)) && { theme: theme.name }) }
    const put = (text: string) => save({ type: "token", file: place.file, way: place.way, value: text, ...about, ...(also.length && { also: also.map(({ file, way }) => ({ file, way })) }) })
    const textOf = (rgb: Rgb) => (isStyles(place) ? writtenLike(rgb, value.color, color.within) : hexOf(rgb))
    const trial = (rgb: Rgb): Trial => ({ color: hexOf(rgb), text: textOf(rgb), on: [{ prop: color.prop, theme: theme.id }] })
    const pair = pairOf(colors, color)
    const contrast = pair?.values[theme.id] ? contrastOf(rgbOf(css(color)), rgbOf(css(pair))) : null
    const isWords = isApp ? groundUnder(color.name) !== null : color.name.endsWith("foreground")
    const note = isApp && noteOn(color, value)
    return (
      <div key={color.name} data-token={color.name} className={cn("rounded-lg", isOpen && "bg-accent")}>
        <RowButton aria-expanded={isOpen} title={inCode(words, color.name)} onClick={() => (onTry(null), setOpen(isOpen ? null : color.name))}>
          <Swatch color={css(color)} />
          <span className="min-w-0 flex-1 truncate text-foreground">{words}</span>
          {mine.length > 0 && <i className="size-1.5 shrink-0 rounded-full bg-component" title="Изменён" />}
          <span className="max-w-24 truncate text-xs text-muted-foreground">{value.of && !isApp ? rawName(value.of) : hexOf(rgbOf(css(color)))}</span>
          <ChevronDown className={cn("text-muted-foreground transition-transform", isOpen && "rotate-180")} />
        </RowButton>
        {isOpen && (
          <div className="flex flex-col gap-2.5 p-2 pt-1">
            <ColorPicker color={rgbOf(css(color))} onTry={(rgb) => onTry(trial(rgb))} onChange={(rgb) => void put(textOf(rgb))} />
            {inPalette.length > 0 && <Swatches list={inPalette} on={value.of} onTry={(raw) => onTry(raw && trial(rgbOf(raw.value)))} onPick={(raw) => void put(raw.name)} />}
            {contrast !== null && contrast < READ && <PanelNote className="text-destructive">{isWords ? "Этот текст" : "Текст"} на {isWords ? "своём фоне" : "этом цвете"} читается плохо: контраст {contrast.toFixed(1)}, а нужно {READ}</PanelNote>}
            {note && <PanelNote>{note}</PanelNote>}
            {mine.length > 0 && <Back onPress={() => onDrop(mine)} />}
            {value.free && !mine.length && (
              <Button variant="secondary" size="sm" className="self-start" onClick={() => void save({ type: "token", ...value.free!, value: "", ...about })}>
                <WandSparkles />
                Пусть Flutter выберет сам
              </Button>
            )}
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
          {now !== null && now !== theme.id && (!isApp || isLate) && <PanelNote className="px-2">{isApp ? "Приложение само решает, какую тему показывать. Включите в нём эту, и правка будет видна сразу." : "На сайте сейчас другая тема. Включите эту на самом сайте, и правка будет видна сразу."}</PanelNote>}
        </div>
      )}
      {colors.length > 0 && (
        <section>
          <Title>{!others.length ? "Цвета" : skin.styles?.length ? "Цвета на этой странице" : "На этой странице"}</Title>
          {here.map(token)}
          {others.length > 0 && (
            <RowButton aria-expanded={all} onClick={() => setAll(!all)}>
              <span className="flex-1 text-muted-foreground">{all ? "Остальные цвета" : `Ещё ${plural(others.length, "цвет", "цвета", "цветов")}`}</span>
              <ChevronDown className={cn("text-muted-foreground transition-transform", all && "rotate-180")} />
            </RowButton>
          )}
          {(all || others.some(({ name }) => name === opened)) && others.map(token)}
        </section>
      )}
      {isApp && (
        <FontSection
          model={model}
          page={page}
          seen={seen?.fonts ?? NONE}
          open={open?.startsWith(FONT) ? open.slice(FONT.length) : null}
          onOpen={(name) => setOpen(name === null ? null : FONT + name)}
          onChange={onChange}
          back={(edits) => <Back isSmall onPress={() => onDrop(edits.map((e) => e.uid))} />}
          title={(words) => <Title>{words}</Title>}
        />
      )}
      {isApp && (
        <TypeSection
          model={model}
          page={page}
          theme={theme}
          fonts={seen?.fonts ?? NONE}
          open={open?.startsWith(TYPE) ? open.slice(TYPE.length) : null}
          onOpen={(name) => setOpen(name && TYPE + name)}
          onChange={(edit) => void onChange(edit)}
          back={(edits) => <Back onPress={() => onDrop(edits.map((e) => e.uid))} />}
          title={(words) => <Title>{words}</Title>}
        />
      )}
      {isApp && (
        <ShapeSection
          model={model}
          page={page}
          theme={theme}
          open={open?.startsWith(SHAPE) ? open.slice(SHAPE.length) : null}
          onChange={(edit) => void onChange(edit)}
          back={(edits) => <Back isSmall onPress={() => onDrop(edits.map((e) => e.uid))} />}
          title={(words) => <Title>{words}</Title>}
        />
      )}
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
                  {raw.uses.length ? `Стоит в ${plural(raw.uses.length, "цвете", "цветах", "цветах")} ${CALLED.of}` : "Пока нигде не стоит"}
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
                {mine.length > 0 && <Back isSmall onPress={() => onDrop(mine)} />}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

const BACK = "Вернуть как было"
const Back = ({ isSmall, onPress }: { isSmall?: boolean; onPress(): void }) => (
  <Button {...(isSmall ? { variant: "ghost", size: "icon-xs", "aria-label": BACK, title: BACK } : { variant: "secondary", size: "sm", className: "self-start" })} onClick={onPress}>
    <Undo2 />
    {!isSmall && BACK}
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
