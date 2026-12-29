import { Field } from "@/components/Field"
import { IconFace, IconSwap, type IconDoing } from "@/components/IconSwap"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import type { EditInput, Model } from "@/lib/api"
import { looksOf } from "@/lib/icons"

/** The icon that the selected block is, or has, and the way in which its set draws it. */
export function IconField({ model, id, doing, onStage }: { model: Model; id: string; doing: IconDoing; onStage(edit: EditInput): void }) {
  const { icon } = doing
  const el = model.elements[id]
  const looks = icon.by === id ? looksOf(icon.source) : null
  const fixed = looks && el.dynamic.includes(looks.setting)
  /** Where each style of an icon has a name of its own, another one is another icon. */
  const kin = icon.places.length && icon.kin && icon.kin.length > 1 ? icon.kin : null
  return (
    <>
      <div className="flex items-center gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-lg border bg-input [&_svg]:size-6">
          <IconFace face={icon.face} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <PanelNote className="max-w-full truncate text-foreground">{icon.called || "Нарисована в коде"}</PanelNote>
          <IconSwap model={model} doing={doing} by="panel">
            <Button variant="secondary" size="sm">
              Сменить…
            </Button>
          </IconSwap>
        </div>
      </div>
      {kin && (
        <Field label="Вид иконки" title={icon.names[0]}>
          <Select value={icon.names[0]} onValueChange={(name) => void doing.put({ source: icon.source!, name }, icon.places)}>
            <SelectTrigger aria-label="Вид иконки" />
            <SelectContent>
              {kin.map(({ title, name }) => (
                <SelectItem key={name} value={name} title={name}>
                  {title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {looks && (
        <Field label="Вид иконки" title={looks.setting}>
          <Select disabled={fixed!} value={fixed ? "" : String(el.props[looks.setting] ?? icon.look[looks.setting] ?? looks.usual)} onValueChange={(value) => onStage({ type: "prop", id, name: looks.setting, value })}>
            <SelectTrigger aria-label="Вид иконки">Задаётся в коде</SelectTrigger>
            <SelectContent>
              {Object.entries(looks.values).map(([value, name]) => (
                <SelectItem key={value} value={value} title={value}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    </>
  )
}
