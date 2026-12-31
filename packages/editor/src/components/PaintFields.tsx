import { ColorField } from "@/components/ColorField"
import { Field } from "@/components/Field"
import type { Actions } from "@/components/Inspector"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { hexOf, rgbOf, writtenLike, type Rgb } from "@/lib/colors"
import { colorWords, inCode } from "@/lib/names"
import { paintEdit, triedOn, type Shown } from "@/lib/paints"
import { SkinContext } from "@/lib/skin"
import { places } from "@/lib/words"

type Props = { id: string; paint: Shown; look: "field" | "bare"; actions: Pick<Actions, "stage" | "preview" | "resolveColor"> }

/** One colour that stands in the code by itself: another name that the code has for one, or any colour where it has no names. */
function PaintField({ id, paint, look, actions }: Props) {
  const { color, named, css, label } = paint
  const isOfSite = Boolean(named && !named.file)
  const colorBy = (name: string) => named?.colors.find((c) => c.name === name)?.value ?? actions.resolveColor(name)
  const called = named?.colors.some((c) => c.name === color.called) ? color.called! : null
  const own = called ? named!.colors.find((c) => c.name === called)!.own : false
  const show = (next: string | null) => actions.preview(next ? triedOn(paint, next) : null, paint.parts, paint.keeps)
  const text = (next: Rgb) => writtenLike(next, color.value && /^(#|rgb|hsl|oklch)/i.test(color.value) ? color.value : "#fff")
  return (
    <SkinContext.Consumer>
      {(openSkin) => (
        <SkinContext value={isOfSite ? openSkin : null}>
          <ColorField
            label={label}
            title={inCode(label, paint.name)}
            look={look}
            value={called ?? `[${hexOf(rgbOf(css))}]`}
            now={css}
            kept
            colors={named?.colors.map((c) => c.name) ?? []}
            resolveColor={colorBy}
            onTurn={
              own
                ? {
                    label: `Изменить «${colorWords(called!)}» везде`,
                    color: css,
                    onTry: (next) => show(hexOf(next)),
                    onChange: (next) => void actions.stage({ type: "token", file: named!.file, way: [...named!.way, called!], value: text(next), name: called! }),
                  }
                : undefined
            }
            onPreview={(next) => show(next && (next.startsWith("[") ? next.slice(1, -1) : colorBy(next)))}
            onChange={(next) => next && void actions.stage(paintEdit(id, paint, next.startsWith("[") ? { text: text(rgbOf(next.slice(1, -1))) } : { called: next }))}
          />
        </SkinContext>
      )}
    </SkinContext.Consumer>
  )
}

/** Who else gets another colour together with this one. */
const reachOf = ({ color }: Shown) => (color.shared ? "Этот цвет общий: он сменится и на других графиках и страницах, которые его берут." : color.uses ? `Этот цвет стоит в ${places(color.uses)} этого файла и сменится везде сразу.` : null)

/** Colours of a block that its classes know nothing of. */
export function PaintFields({ id, paints, actions }: { id: string; paints: Shown[]; actions: Actions }) {
  const known = paints.filter(({ color }) => color.value !== null)
  const notes = new Set(known.flatMap((paint) => reachOf(paint) ?? []))
  return (
    <>
      {known.map((paint) => (
        <Field key={paint.label} label={paint.label}>
          <PaintField id={id} paint={paint} look="field" actions={actions} />
        </Field>
      ))}
      {[...notes].map((note) => (
        <PanelNote key={note}>{note}</PanelNote>
      ))}
      {known.length < paints.length && (
        <>
          <PanelNote>{known.length ? "Другие цвета" : "Цвет"} здесь считает код: он зависит от данных.</PanelNote>
          <Button variant="secondary" onClick={() => actions.ask("Измени цвет этого блока: ")}>
            Поручить Claude
          </Button>
        </>
      )}
    </>
  )
}

/** The same in the bar at the block. */
export const PaintQuick = ({ id, paints, actions }: { id: string; paints: Shown[]; actions: Actions }) =>
  paints.filter(({ color }) => color.value !== null).slice(0, 2).map((paint) => <PaintField key={paint.label} id={id} paint={paint} look="bare" actions={actions} />)
