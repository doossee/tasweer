import { useState } from "react"
import { classKey, isToken, propertyOf, splitClass, tokens } from "tasweer/classes"

import { ColorField } from "@/components/ColorField"
import { Field } from "@/components/Field"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import type { Changes, Slot } from "@/lib/api"
import { ADDABLE, conditionLabel, PROPERTIES, splitKey } from "@/lib/properties"

const REMOVE = "—"
const ALWAYS = "всегда"

type Props = {
  slot: Slot
  colors: string[]
  resolveColor(token: string): string
  /** Limit the list, e.g. to placement for instances of a component. */
  only?: string[]
  onChange(changes: Changes): void
}

/** Edits a class string property by property. */
export function ClassFields({ slot, colors, resolveColor, only, onChange }: Props) {
  const [adding, setAdding] = useState<string | null>(null)
  const [when, setWhen] = useState("")
  const allowed = (property: string | null): property is string => Boolean(property && PROPERTIES[property] && (!only || only.includes(property)))

  const rows = new Map<string, string>()
  for (const cls of tokens(slot.classes)) {
    const { mod, util } = splitClass(cls)
    if (allowed(propertyOf(util)) && conditionLabel(mod) !== null) rows.set(classKey(cls)!, cls)
  }
  if (adding && !rows.has(adding)) rows.set(adding, "")
  const missing = Object.keys(PROPERTIES).filter((p) => allowed(p) && !rows.has(`${when}/${p}`))

  return (
    <div className="flex flex-col gap-1.5">
      {[...rows].map(([key, cls]) => {
        const { condition, property } = splitKey(key)
        const def = PROPERTIES[property]
        const { util } = splitClass(cls)
        const set = (next: string | null) => {
          setAdding(null)
          onChange({ [key]: next && (condition ? `${condition}:${next}` : next) })
        }
        const note = conditionLabel(condition)
        if (def.color) {
          const value = util.replace(/^[a-z]+-/, "")
          const stray = value && !isToken(value, colors)
          return (
            <Field key={key} label={def.label} note={stray ? <span className="text-custom">не из токенов</span> : note}>
              <ColorField label={def.label} value={value} colors={colors} resolveColor={resolveColor} onChange={(c) => set(c && `${def.color}-${c}`)} />
            </Field>
          )
        }
        if (def.icons) {
          return (
            <Field key={key} label={def.label} note={note}>
              <Segmented aria-label={def.label} value={util} onValueChange={set}>
                {Object.entries(def.icons).map(([value, [Icon, name]]) => (
                  <SegmentedItem key={value} value={value} aria-label={name} title={name} className="px-0">
                    <Icon />
                  </SegmentedItem>
                ))}
              </Segmented>
            </Field>
          )
        }
        const options = def.options!
        return (
          <Field key={key} label={def.label} note={note}>
            <Select value={util} onValueChange={(v) => set(v === REMOVE ? null : v)}>
              <SelectTrigger aria-label={def.label}>Выберите</SelectTrigger>
              <SelectContent>
                {util && !options.includes(util) && <SelectItem value={util}>{util}</SelectItem>}
                {options.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
                {util && <SelectItem value={REMOVE}>Убрать</SelectItem>}
              </SelectContent>
            </Select>
          </Field>
        )
      })}
      {missing.length > 0 && (
        <div className="grid grid-cols-5 gap-2">
          <div className="col-span-3">
            <Select key={`${when}${rows.size}`} onValueChange={(p) => setAdding(`${when}/${p}`)}>
              <SelectTrigger aria-label="Добавить свойство" className="border-dashed bg-transparent">
                Добавить
              </SelectTrigger>
              <SelectContent>
                {missing.map((p) => (
                  <SelectItem key={p} value={p}>
                    {PROPERTIES[p].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Select value={when || ALWAYS} onValueChange={(v) => setWhen(v === ALWAYS ? "" : v)}>
              <SelectTrigger aria-label="Когда действует" className="border-dashed bg-transparent">
                {ALWAYS}
              </SelectTrigger>
              <SelectContent>
                {ADDABLE.map((c) => (
                  <SelectItem key={c} value={c || ALWAYS}>
                    {conditionLabel(c) || ALWAYS}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  )
}
