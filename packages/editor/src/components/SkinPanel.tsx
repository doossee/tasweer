import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronDown, Undo2, WandSparkles } from "lucide-react"

import { ColorPicker, Slider } from "@/components/ColorPicker"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Swatch } from "@/components/ui/swatch"
import { getSheets, type Edit, type EditInput, type Model, type NativeLooks, type Skin, type SkinColor, type SkinPlace, type SkinValue } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { contrastOf, hexOf, paint, rgbOf, writtenLike, type Rgb } from "@/lib/colors"
import { isApp, turnDark } from "@/lib/flutter"
import { pressOf } from "@/lib/keys"
import { colorWords, cornerName, inCode, isInk, rawName } from "@/lib/names"
import { hasCome, nativeTheme, paintedOn, pairIn, spotsOn, tryNative, turnFrames, type Spot } from "@/lib/nativeskin"
import { cssOf, groundUnder, isStyles, namedOn, onPage, shownOn, themeOn, toldOn, type Trial } from "@/lib/skin"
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

type At = Pick<SkinPlace, "file" | "way">
const isSame = (one: At, other: At) => one.file === other.file && String(one.way) === String(other.way)
const isAt = (place: At, e: Edit) => e.type === "token" && isSame(place, e)

/** Words on a colour have to be this far from it. */
const READ = 4.5
/** What stands on it, or what it stands on: `primary` and `primary-foreground`. */
function pairOf(colors: SkinColor[], { name }: SkinColor) {
  if (isApp) return colors.find((c) => c.name === groundUnder(name)) ?? colors.find((c) => groundUnder(c.name) === name)
  const other = name === "foreground" ? "background" : name === "background" ? "foreground" : name.endsWith("-foreground") ? name.slice(0, -"-foreground".length) : `${name}-foreground`
  return colors.find((c) => c.name === other)
}

/** Whether all themes have a colour from the same place. */
const isShared = ({ values }: SkinColor) => Object.values(values).length > 1 && Object.values(values).every(({ at }, _, [first]) => isSame(at[0], first.at[0]))
/** What a person should know before a colour of an app is changed. */
function noteOn(color: SkinColor, { isMade, of }: SkinValue): string {
  const isSeed = color.name === "seed"
  if (isMade) return isSeed ? "Своей основы у темы пока нет, и Flutter берёт обычную. Выберите цвет, и остальные сложатся из него." : "Этот цвет Flutter делает сам, из основы темы. Выбранный здесь больше не будет меняться вместе с ней."
  return [isSeed && "Из этого цвета Flutter складывает остальные.", of && `В коде это ${rawName(of)}, и он изменится везде, где стоит.`, !color.isConst && isShared(color) && "Он один для обеих тем."].filter(Boolean).join(" ")
}
/** An app takes so long to turn from one theme to the other, unless it has chosen for itself. */
const TURNS = 1200
/** A page of React Native changes with every element of it, and is looked at again after this. */
const CALM = 150

/** What the code of an app on React Native says of its styles. Null for any other project. */
function useLooks(model: Model): NativeLooks | null {
  const [looks, setLooks] = useState<NativeLooks | null>(null)
  useEffect(() => {
    if (!model.theme.native) return
    let isLate = false
    getSheets().then(({ native }) => void (isLate || setLooks(native ?? null)), () => {})
    return () => void (isLate = true)
  }, [model])
  return looks
}

const Title = ({ children }: { children: ReactNode }) => <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{children}</h3>

/** The colours of the whole site or app, and how round the corners of a site are. Whatever is changed here changes on every page. */
export function SkinPanel({ model, page, asked, onTry: onTrySite, onChange, onDrop, onLeave }: Props) {
  const { skin } = model
  const doc = page?.doc
  const isNative = Boolean(model.theme.native)
  /** What has more than one look goes by what the computer has, and can be told that from here. */
  const canTurn = isApp || isNative
  const looks = useLooks(model)
  const [spots, setSpots] = useState<Spot[]>([])
  const tried = useRef<Trial | null>(null)
  const onTry = (trial: Trial | null) => {
    tried.current = trial
    if (!isNative) return onTrySite(trial)
    const pages = [...document.querySelectorAll("iframe")].flatMap(({ contentDocument: doc }) => (doc?.body && looks ? [{ doc, spots: spotsOn(doc, looks) }] : []))
    tryNative(pages, skin, trial)
  }
  /** The theme that the site shows now, and the one that was asked for here since. */
  const [now, setNow] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  /** All that an app has said of its colours. */
  const [told, setTold] = useState("")
  useLayoutEffect(() => {
    if (!doc || (isNative && !looks)) return
    let timer = 0
    const look = () => {
      timer = 0
      const spots = looks ? spotsOn(doc, looks) : []
      if (isNative) setSpots(spots)
      setNow(isNative ? nativeTheme(doc, skin, spots) : themeOn(doc, skin))
      if (isApp) setTold(doc.documentElement.style.cssText)
    }
    look()
    const watch = new MutationObserver(() => (isNative ? (timer ||= window.setTimeout(look, CALM)) : look()))
    for (const dom of [doc.documentElement, doc.body]) watch.observe(dom, { attributes: true, subtree: isNative })
    return () => (watch.disconnect(), clearTimeout(timer))
  }, [doc, skin, looks])
  useEffect(() => setChosen(null), [now])
  // An app goes by what the computer has, and shows the other theme while that is worked on.
  const wanted = useRef<string | null>(null)
  const [isLate, setLate] = useState(false)
  useEffect(() => {
    if (!canTurn) return
    wanted.current = chosen ?? wanted.current
    if (wanted.current !== null) (isApp ? turnDark : turnFrames)(wanted.current === "dark")
    setLate(false)
    const timer = setTimeout(() => setLate(true), TURNS)
    return () => clearTimeout(timer)
  }, [chosen, doc])
  useEffect(() => () => (isApp ? turnDark : turnFrames)(null), [])
  const theme = skin.themes.find(({ id }) => id === (chosen ?? now)) ?? skin.themes[0]
  const [open, setOpen] = useState<string | null>(null)
  useEffect(
    () => () => {
      if (isNative) tryNative([], skin, null)
      onTrySite(null)
      onLeave()
    },
    []
  )
  const [all, setAll] = useState(false)
  // A constant of an app that its theme goes by is there once, as the colour of the theme.
  const led = new Set(skin.colors.flatMap(({ values, isConst }) => (theme && !isConst && values[theme.id]?.of) || []))
  const colors = skin.colors.filter(({ name, values, isConst }) => theme && values[theme.id] && !(isConst && led.has(name)) && (!values[theme.id].isMade || now === theme.id))
  /** The colour that is open. What was asked for may go by another name here. */
  const opened = !isApp || !open || colors.some(({ name }) => name === open) ? open : (colors.find(({ values }) => values[theme.id].of === open)?.name ?? (colors[0]?.name === "seed" ? "seed" : null))
  const box = useRef<HTMLDivElement>(null)
  /** A colour of the palette that blocks go by themselves is open there. */
  const wish = asked && (isNative && !skin.colors.some(({ name }) => name === asked.name) ? `raw ${asked.name}` : asked.name)
  useEffect(() => void (wish && setOpen(wish)), [asked])
  useEffect(() => {
    if (!asked || !opened || open !== wish) return
    const row = box.current?.querySelector<HTMLElement>(`[data-token="${CSS.escape(opened)}"]`)
    row?.scrollIntoView({ block: "nearest" })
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
  /** Those that have been on the page of an app stay in their place while it gets another colour. */
  const been = useRef({ on: "", names: new Set<string>() })
  const named = useMemo(() => {
    if (!page) return new Set<string>()
    if (!canTurn) return model.theme.mute ? toldOn(page.doc, skin.colors) : namedOn(page.doc, skin.colors.map(({ name }) => name))
    const on = `${theme?.id} ${page.doc.location.pathname}`
    // A page that decides for itself may show another theme than the one that is worked on.
    const names = new Map(colors.flatMap((color) => [color.name, (isApp && color.values[theme.id].of) || color.name].map((name) => [name, css(color, isNative && now !== null && color.values[now] ? now : theme.id)] as const)))
    been.current = { on, names: new Set([...(been.current.on === on ? been.current.names : ["seed", "scaffoldBackgroundColor"]), ...(isNative ? paintedOn(page.doc, spots, names) : shownOn(page, model, names))]) }
    return been.current.names
  }, [page, skin, told, spots, now, theme?.id])
  const isHere = ({ name, values }: SkinColor) => !named.size || named.has(name) || (isApp && named.has(values[theme.id].of ?? ""))
  const [here, others] = [colors.filter(isHere), colors.filter((color) => !isHere(color))]

  if (!theme || !skin.colors.length) return <PanelNote className="p-4">Цвета этого {CALLED.of} записаны не в одном месте, поэтому сразу все их не поменять. Попросите об этом Claude в чате.</PanelNote>

  const isOne = skin.themes.length < 2
  /** The theme of an app and the project itself may both have a colour for the same thing, and then the second one goes by its class too: "Поверхность (AppColors)". */
  const wordsOf = ({ name }: SkinColor) => {
    const [words, home] = [colorWords(name), name.match(isNative ? /^(\w+)\./ : /^([A-Z]\w*)\./)?.[1]]
    return home && colors.some((one) => one.name !== name && colorWords(one.name) === words) ? `${words} (${home})` : words
  }
  const paletteName = (name: string) => (isNative ? colorWords(name) : rawName(name))
  const save = async (edit: Token) => {
    const trial = tried.current
    await onChange(edit)
    if (isNative && trial?.color && doc && looks) await hasCome(doc, looks, trial)
    // Another one may be tried on by now.
    if (!isNative || tried.current === trial) onTry(null)
  }
  const edited = (places: At[]) => model.edits.filter((e) => places.some((place) => isAt(place, e))).map((e) => e.uid)

  const token = (color: SkinColor) => {
    const value = color.values[theme.id]
    const [place, ...also] = value.at
    const isOpen = opened === color.name
    const mine = edited(value.at)
    const inPalette = isStyles(place) ? [] : paletteOf(skin, value.of)
    const words = wordsOf(color)
    const about = { name: color.name, ...(!isOne && !(canTurn && isShared(color)) && { theme: theme.name }) }
    const put = (text: string) => save({ type: "token", file: place.file, way: place.way, value: text, ...about, ...(also.length && { also: also.map(({ file, way }) => ({ file, way })) }) })
    const textOf = (rgb: Rgb) => (isStyles(place) ? writtenLike(rgb, value.color, color.within) : hexOf(rgb))
    const trial = (rgb: Rgb): Trial => ({ color: hexOf(rgb), text: textOf(rgb), on: [{ prop: color.prop, theme: theme.id }] })
    const pair = isNative ? pairIn(colors, color.name) : pairOf(colors, color)
    const contrast = pair?.values[theme.id] ? contrastOf(rgbOf(css(color)), rgbOf(css(pair))) : null
    const isWords = isNative ? isInk(color.name) : isApp ? groundUnder(color.name) !== null : color.name.endsWith("foreground")
    const note = isApp ? noteOn(color, value) : isNative && isShared(color) && "Он один для всех тем."
    return (
      <div key={color.name} data-token={color.name} className={cn("rounded-lg", isOpen && "bg-accent")}>
        <RowButton aria-expanded={isOpen} title={inCode(words, color.name)} onClick={() => (onTry(null), setOpen(isOpen ? null : color.name))}>
          <Swatch color={css(color)} />
          <span className="min-w-0 flex-1 truncate text-foreground">{words}</span>
          {mine.length > 0 && <i className="size-1.5 shrink-0 rounded-full bg-component" title="Изменён" />}
          <span className="max-w-24 truncate text-xs text-muted-foreground">{value.of && !isApp ? paletteName(value.of) : hexOf(rgbOf(css(color)))}</span>
          <ChevronDown className={cn("text-muted-foreground transition-transform", isOpen && "rotate-180")} />
        </RowButton>
        {isOpen && (
          <div className="flex flex-col gap-2.5 p-2 pt-1">
            <ColorPicker color={rgbOf(css(color))} onTry={(rgb) => onTry(trial(rgb))} onChange={(rgb) => void put(textOf(rgb))} />
            {inPalette.length > 0 && <Swatches list={inPalette} on={value.of} nameOf={paletteName} onTry={(raw) => onTry(raw && trial(rgbOf(raw.value)))} onPick={(raw) => void put(raw.name)} />}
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
    on: isStyles(raw) ? [{ prop: raw.name, theme: null }] : [...uses.map(({ name, id }) => ({ prop: skin.colors.find((c) => c.name === name)!.prop, theme: id })), ...(isNative ? [{ prop: raw.name, theme: null }] : [])],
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
          {now !== null && now !== theme.id && (!canTurn || isLate) && <PanelNote className="px-2">{canTurn ? "Приложение само решает, какую тему показывать. Включите в нём эту, и правка будет видна сразу." : "На сайте сейчас другая тема. Включите эту на самом сайте, и правка будет видна сразу."}</PanelNote>}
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
        {(all || others.some(({ name }) => name === opened)) && others.map(token)}
      </section>
      {raws.length > 0 && (
        <section>
          <Title>Палитра</Title>
          <div className="px-2">
            <Swatches list={skin.raw} on={raw?.raw.name} nameOf={paletteName} usesOf={isNative ? undefined : (name) => raws.find((one) => one.raw.name === name)!.uses.length} onPick={({ name }) => (onTry(null), setOpen(open === `raw ${name}` ? null : `raw ${name}`))} />
          </div>
          {raw && (
            <div data-token={`raw ${raw.raw.name}`} className="mt-2 flex flex-col gap-2.5 rounded-lg bg-accent p-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="truncate" title={inCode(paletteName(raw.raw.name), rawName(raw.raw.name))}>{paletteName(raw.raw.name)}</span>
                {(raw.uses.length > 0 || !isNative) && (
                  <PanelNote className="truncate" title={raw.uses.map(({ name }) => colorWords(name)).join(", ")}>
                    {raw.uses.length ? `Стоит в ${plural(raw.uses.length, "цвете", "цветах", "цветах")} ${CALLED.of}` : "Пока нигде не стоит"}
                  </PanelNote>
                )}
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
function Swatches({ list, on, usesOf, nameOf, onTry, onPick }: { list: Raw[]; on?: string; usesOf?(name: string): number; nameOf(name: string): string; onTry?(raw: Raw | null): void; onPick(raw: Raw): void }) {
  return (
    <div className="flex flex-wrap gap-1" onPointerLeave={() => onTry?.(null)}>
      {list.map((raw) => {
        const uses = usesOf?.(raw.name)
        return (
          <button
            key={raw.name}
            type="button"
            aria-label={nameOf(raw.name)}
            aria-pressed={raw.name === on}
            title={[nameOf(raw.name), paint(cssOf(raw.value, null)) && hexOf(rgbOf(cssOf(raw.value, null))), uses !== undefined && (uses ? `в ${plural(uses, "цвете", "цветах", "цветах")}` : "нигде не стоит")].filter(Boolean).join(" · ")}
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
