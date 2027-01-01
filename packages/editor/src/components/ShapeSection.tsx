import { Fragment, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"

import { ClassControl } from "@/components/ClassFields"
import { Field } from "@/components/Field"
import type { StyleEdit } from "@/components/TypeSection"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Edit, Model, ShapeValue, SkinShape } from "@/lib/api"
import { inCode, rawName, shapesAmong } from "@/lib/names"
import { themeFor } from "@/lib/properties"
import { editsOn, numbersOf, ownAmong, roundOf, shapesOn, spotsOf, usualOf } from "@/lib/shapes"
import type { Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { plural } from "@/lib/words"

type Props = {
  model: Model
  page?: { tree: Tree }
  /** The theme that is looked at. */
  theme: { id: string; name: string }
  /** The name of those that were asked for in another place. */
  open: string | null
  onChange(edit: StyleEdit): void
  /** The button that takes edits back, for corners that have some. */
  back(edits: Edit[]): ReactNode
  title(words: string): ReactNode
}

/** Under «Кнопки» there is no need to say so again: "с рамкой". */
const ofKind = (words: string) => words.replace(/^Кнопки /, "")
/** What a person should know before some corners are changed. */
function hintOn(words: string, { name, isConst }: SkinShape, { isMade, of }: ShapeValue) {
  if (isMade) return "Сейчас так скругляет сам Flutter. Что вы поменяете, запишется в тему приложения."
  return isConst ? inCode(words, name) : of && `В коде это ${rawName(of)}, и он изменится везде, где стоит.`
}

/** How round the cards, the buttons and the fields of a whole app are, and every size that its code has a name for. Those come first that are on its page. */
export function ShapeSection({ model, page, theme, open, onChange, back, title }: Props) {
  const shapes = (model.skin.shapes ?? []).filter(({ values }) => values[theme.id])
  // A size that the theme goes by is there once, as what has it.
  const led = new Set(shapes.flatMap(({ values, isConst }) => (isConst ? [] : (values[theme.id].of ?? []))))
  const all = shapes.filter(({ name, isConst }) => !(isConst && led.has(name)))
  const opened = all.flatMap((shape) => [shape, ...(shape.parts ?? [])]).find(({ name }) => name === open) ?? all.find(({ values }) => open && values[theme.id].of === open)
  /** Where kinds of one thing have differed they can be told apart from then on: what a person is changing does not go away under their hands. */
  const apart = useRef(new Set<string>())
  for (const { name, parts, values } of all) if (parts && (values[theme.id].isMixed || parts.includes(opened!))) apart.current.add(name)
  const named = useMemo(() => (page ? shapesOn(page.tree, model, all, theme.id) : new Set<string>()), [page, model, theme.id])
  const numbers = useMemo(() => numbersOf(model.theme), [model.theme])
  const [more, setMore] = useState(false)
  const here = all.filter(({ name }) => !named.size || named.has(name))
  const others = all.filter((shape) => !here.includes(shape))
  if (!all.length) return null

  const wordsOf = shapesAmong(all.map(({ name }) => name))
  const isOpen = (shape: SkinShape) => shape === opened || Boolean(shape.parts?.includes(opened!))
  const field = (shape: SkinShape, isPart = false) => {
    const value = shape.values[theme.id]
    const util = roundOf(value)
    const words = wordsOf(shape.name)
    const mine = editsOn(model, shape, theme.id)
    const { all, own } = ownAmong(model, shape)
    const change = (next: string) => {
      const { spots, isAlone } = spotsOf(shape, theme.id)
      const [first, ...also] = spots
      onChange({ type: "style", ...first, changes: { "/radius": next }, name: shape.name, ...(isAlone && { theme: theme.name }), ...(also.length && { also }) })
    }
    const scale = themeFor(shape.isConst || value.of ? numbers : model.theme, "radius", util, value)
    return (
      <div key={shape.name} data-shape={shape.name} className={cn("rounded-lg px-2 py-0.5", isPart && "[&>*>:first-child]:pl-2", shape === opened && "bg-accent")}>
        <Field label={isPart ? ofKind(words) : words} title={hintOn(words, shape, value)} note={own > 0 && <span title="Эти блоки говорят о своём скруглении сами, и здесь оно не поменяется.">{own === all ? "у всех своё" : `у ${own} из ${all} своё`}</span>}>
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              {value.can.includes("radius") ? (
                <ClassControl property="radius" about={words} util={util} shown={usualOf(value, model.theme)} kept theme={scale} colors={[]} resolveColor={() => ""} onChange={(next) => next && change(next)} />
              ) : (
                <PanelNote title="Это собирается в коде. Попросите Claude.">Задаёт код</PanelNote>
              )}
            </div>
            {mine.length > 0 && back(mine)}
          </div>
        </Field>
      </div>
    )
  }
  const row = (shape: SkinShape) => (
    <Fragment key={shape.name}>
      {field(shape)}
      {apart.current.has(shape.name) && shape.parts?.map((part) => part.values[theme.id] && field(part, true))}
    </Fragment>
  )
  return (
    <section data-shapes="">
      {title(others.length ? "Скругление на этой странице" : "Скругление углов")}
      {here.map(row)}
      {others.length > 0 && (
        <RowButton aria-expanded={more} onClick={() => setMore(!more)}>
          <span className="flex-1 text-muted-foreground">{more ? "Остальные скругления" : `Ещё ${plural(others.length, "скругление", "скругления", "скруглений")}`}</span>
          <ChevronDown className={cn("text-muted-foreground transition-transform", more && "rotate-180")} />
        </RowButton>
      )}
      {(more || others.some(isOpen)) && others.map(row)}
    </section>
  )
}
