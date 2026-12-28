import { useState } from "react"
import { classKey, isToken, propertyOf, splitClass, tokens } from "tasweer/classes"

import { ColorField } from "@/components/ColorField"
import { Field } from "@/components/Field"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import type { Changes, Slot } from "@/lib/api"
import { ADDABLE, conditionLabel, PROPERTIES, splitKey, type Property } from "@/lib/properties"

const REMOVE = "—"
const ALWAYS = "всегда"

type Props = {
  slot: Slot
  colors: string[]
  resolveColor(token: string): string
  /** Limit the list, e.g. to placement for instances of a component. */
  only?: string[]
  /** Shown even when there is no class for them yet. */
  always?: string[]
  onChange(changes: Changes): void
}

type ControlProps = {
  def: Property
  /** The class as it is, without its condition. Empty when there is none. */
  util: string
  /** When it applies, for controls without a label of their own. */
  note?: string
  colors: string[]
  resolveColor(token: string): string
  look?: "field" | "bare"
  onChange(util: string | null): void
}

/** Picks one step of the design system for one property. */
export function ClassControl({ def, util, note, colors, resolveColor, look = "field", onChange }: ControlProps) {
  const title = look === "bare" ? def.label + (note && ` ${note}`) : undefined
  if (def.color)
    return <ColorField label={def.label} title={title} look={look} value={util.replace(/^[a-z]+-/, "")} colors={colors} resolveColor={resolveColor} onChange={(c) => onChange(c && `${def.color}-${c}`)} />
  if (def.icons)
    return (
      <Segmented aria-label={def.label} value={util} onValueChange={onChange}>
        {Object.entries(def.icons).map(([value, [Icon, name]]) => (
          <SegmentedItem key={value} value={value} aria-label={name} title={name} className={look === "bare" ? "h-6 px-1.5" : "px-0"}>
            <Icon />
          </SegmentedItem>
        ))}
      </Segmented>
    )
  const options = def.options!
  return (
    <Select value={util} onValueChange={(v) => onChange(v === REMOVE ? null : v)}>
      <SelectTrigger look={look} title={title} aria-label={def.label}>
        {look === "bare" ? def.label : "Выберите"}
      </SelectTrigger>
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
  )
}

/** Edits a class string property by property. */
export function ClassFields({ slot, colors, resolveColor, only, always = [], onChange }: Props) {
  const [adding, setAdding] = useState<string | null>(null)
  const [when, setWhen] = useState("")
  const allowed = (property: string | null): property is string => Boolean(property && PROPERTIES[property] && (!only || only.includes(property)))

  const rows = new Map<string, string>()
  for (const cls of tokens(slot.classes)) {
    const { mod, util } = splitClass(cls)
    if (allowed(propertyOf(util)) && conditionLabel(mod) !== null) rows.set(classKey(cls)!, cls)
  }
  for (const property of always) if (!rows.has(`/${property}`)) rows.set(`/${property}`, "")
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
        const stray = def.color && util && !isToken(util.replace(/^[a-z]+-/, ""), colors)
        return (
          <Field key={key} label={def.label} note={stray ? <span className="text-custom">не из токенов</span> : conditionLabel(condition)}>
            <ClassControl def={def} util={util} colors={colors} resolveColor={resolveColor} onChange={set} />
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
