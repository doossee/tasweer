import { useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"

import { ClassControl } from "@/components/ClassFields"
import { Field } from "@/components/Field"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Edit, EditInput, Model, SkinStyle, StyleValue } from "@/lib/api"
import { SAMPLE, writtenAs } from "@/lib/fonts"
import { inCode, rawName, typesAmong } from "@/lib/names"
import { PROPERTIES, stepBy, themeFor } from "@/lib/properties"
import { isShared, OF_STYLE, placesOf, shownBy, stylesOn, toldOn, utilOf, type Told } from "@/lib/styles"
import type { Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { plural } from "@/lib/words"

export type StyleEdit = Extract<EditInput, { type: "style" }>
type Props = {
  model: Model
  page?: { doc: Document; tree: Tree }
  /** The theme that is looked at. */
  theme: { id: string; name: string }
  /** The fonts of all words that are on the page now. */
  fonts: string[]
  /** The name of the style that is open. */
  open: string | null
  onOpen(name: string | null): void
  onChange(edit: StyleEdit): void
  /** The button that takes edits back, for a style that has some. */
  back(edits: Edit[]): ReactNode
  title(words: string): ReactNode
}

/** What a person should know before a style is changed. */
function noteOn(style: SkinStyle, { isMade, of }: StyleValue, isOne: boolean): string {
  if (isMade) return "Сейчас этот стиль такой, каким его делает Flutter. Что вы поменяете, запишется в тему приложения."
  return [of && `В коде это ${rawName(of)}, и он изменится везде, где стоит.`, !style.isConst && !isOne && isShared(style) && "Он один для обеих тем."].filter(Boolean).join(" ")
}

/** The styles of text of a whole app, those first that are on its page. Whatever is changed here changes on every page. */
export function TypeSection({ model, page, theme, fonts, open, onOpen, onChange, back, title }: Props) {
  const doc = page?.doc
  const isOne = model.skin.themes.length < 2
  const styles = (model.skin.styles ?? []).filter(({ name, values }) => values[theme.id] && (!values[theme.id].isMade || toldOn(doc, name)))
  // A constant that the theme goes by is there once, as the style of the theme.
  const led = new Set(styles.flatMap(({ values, isConst }) => (isConst ? [] : (values[theme.id].of ?? []))))
  const all = styles.filter(({ name, isConst }) => !(isConst && led.has(name)))
  const opened = all.find(({ name }) => name === open) ?? all.find(({ values }) => open && values[theme.id].of === open)
  /** Those that have been on the page stay in their place while it gets another size. */
  const been = useRef({ on: "", names: new Set<string>() })
  const named = useMemo(() => {
    if (!page) return new Set<string>()
    const on = `${theme.id} ${page.doc.location.pathname}`
    been.current = { on, names: new Set([...(been.current.on === on ? been.current.names : []), ...stylesOn(page, model, all, theme.id, fonts)]) }
    return been.current.names
  }, [page, model.skin, fonts, theme.id])
  const [more, setMore] = useState(false)
  const here = all.filter(({ name }) => !named.size || named.has(name))
  const others = all.filter((style) => !here.includes(style))
  if (!all.length) return null

  const wordsOf = typesAmong(all.map(({ name }) => name))
  const row = (style: SkinStyle) => {
    const value = style.values[theme.id]
    const isOpen = style === opened
    const words = wordsOf(style.name)
    const told = toldOn(doc, style.name)
    const places = Object.values(style.values).flatMap(({ at }) => at)
    const mine = model.edits.filter((e) => e.type === "style" && places.some(({ file, way }) => file === e.file && String(way) === String(e.way)))
    const note = noteOn(style, value, isOne)
    const size = stepBy("fontSize", utilOf(value, "fontSize"), model.theme)?.name ?? shownBy("fontSize", told, model.theme)
    const change = (property: string, util: string | null) => {
      const { spots, isAlone } = placesOf(style, theme.id, property)
      const [first, ...also] = spots.map(({ file, way }) => ({ file, way }))
      onChange({ type: "style", ...first, changes: { [`/${property}`]: util }, name: style.name, ...(isAlone && { theme: theme.name }), ...(also.length && { also }) })
    }
    return (
      <div key={style.name} data-type={style.name} className={cn("rounded-lg", isOpen && "bg-accent")}>
        <RowButton aria-expanded={isOpen} title={inCode(words, style.name)} onClick={() => onOpen(isOpen ? null : style.name)}>
          <Sample value={value} told={told} model={model} />
          <span className="min-w-0 flex-1 truncate text-foreground">{words}</span>
          {mine.length > 0 && <i className="size-1.5 shrink-0 rounded-full bg-component" title="Изменён" />}
          <span className="text-xs text-muted-foreground tabular-nums">{size}</span>
          <ChevronDown className={cn("text-muted-foreground transition-transform", isOpen && "rotate-180")} />
        </RowButton>
        {isOpen && (
          <div className="flex flex-col gap-1.5 p-2 pt-1">
            {OF_STYLE.map((property) => {
              const util = utilOf(value, property)
              return (
                <Field key={property} label={PROPERTIES[property].label}>
                  {value.can.includes(property) ? (
                    <ClassControl property={property} util={util} shown={shownBy(property, told, model.theme)} theme={themeFor(model.theme, property, util, value)} letters={Number.parseFloat(size) || undefined} colors={[]} resolveColor={() => ""} onChange={(next) => change(property, next)} />
                  ) : (
                    <PanelNote title="Это собирается в коде. Попросите Claude.">Задаёт код</PanelNote>
                  )}
                </Field>
              )
            })}
            {note && <PanelNote className="pt-1">{note}</PanelNote>}
            {mine.length > 0 && back(mine)}
          </div>
        )}
      </div>
    )
  }
  return (
    <section data-types="">
      {title(others.length ? "Стили текста на этой странице" : "Стили текста")}
      {here.map(row)}
      {others.length > 0 && (
        <RowButton aria-expanded={more} onClick={() => setMore(!more)}>
          <span className="flex-1 text-muted-foreground">{more ? "Остальные стили" : `Ещё ${plural(others.length, "стиль", "стиля", "стилей")}`}</span>
          <ChevronDown className={cn("text-muted-foreground transition-transform", more && "rotate-180")} />
        </RowButton>
      )}
      {(more || (opened && others.includes(opened))) && others.map(row)}
    </section>
  )
}

/** Two letters that are as large and as bold as the style, as far as a row has room for them. */
const [LEAST, MOST] = [10, 18]
function Sample({ value, told, model }: { value: StyleValue; told: Told | null; model: Model }) {
  const of = (property: string) => stepBy(property, utilOf(value, property), model.theme)
  const size = of("fontSize")?.px ?? Number.parseFloat(told?.fontSize ?? "14")
  return (
    <span aria-hidden className="w-7 shrink-0 text-center leading-none text-foreground" style={{ fontSize: Math.min(MOST, Math.max(LEAST, size * 0.8)), fontWeight: of("weight")?.css ?? told?.fontWeight, fontStyle: of("italic")?.css ?? told?.fontStyle, fontFamily: writtenAs(told?.fontFamily ?? "", model.skin.fonts?.[0].name) }}>
      {SAMPLE}
    </span>
  )
}
