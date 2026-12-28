import { Component } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Model } from "@/lib/api"
import type { Match } from "@/lib/match"
import { describeChange } from "@/lib/properties"
import { nameOf } from "@/lib/words"
import { classKey } from "tasweer/classes"

export function ComponentList({ model, entered, onOpen }: { model: Model; entered: string | null; onOpen(key: string): void }) {
  const all = Object.values(model.components)
    .filter((c) => c.kind !== "single" && c.exported)
    .sort((a, b) => b.usages.length - a.usages.length)
  const groups = [
    { title: "Дизайн-система", list: all.filter((c) => c.system) },
    { title: "Собраны в проекте", list: all.filter((c) => !c.system) },
  ].filter((g) => g.list.length)
  return groups.map((g) => (
    <section key={g.title} className="mb-3">
      <PanelNote className="px-2 py-1.5">{g.title}</PanelNote>
      {g.list.map((c) => (
        <RowButton key={c.key} data-component={c.name} variant="component" aria-selected={entered === c.key} onClick={() => onOpen(c.key)}>
          <Component />
          <span className="flex-1 truncate">{c.name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{c.usages.length}</span>
        </RowButton>
      ))}
    </section>
  ))
}

export function Findings({ model, matches, selected, onReveal }: { model: Model; matches: Record<string, Match>; selected: string | null; onReveal(id: string): void }) {
  const custom = model.custom
  const strays = model.strays.filter((s) => !custom.some((c) => c.id === s.id))
  const where = (id: string) => model.components[model.elements[id].owner ?? ""]?.name
  const title = (id: string) => {
    const el = model.elements[id]
    return el.texts[0]?.value ?? String(el.props.placeholder ?? nameOf(model, el))
  }
  if (!custom.length && !strays.length) return <PanelNote className="p-3">Всё собрано из компонентов и цветов дизайн-системы.</PanelNote>
  return (
    <>
      {custom.length > 0 && <PanelNote className="px-2 py-1.5">Самописное вместо компонента</PanelNote>}
      {custom.map((c) => (
        <RowButton key={c.id} data-finding="" size="lg" className="px-2" aria-selected={selected === c.id} onClick={() => onReveal(c.id)}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-foreground">{title(c.id)}</span>
            <span className="truncate text-xs text-muted-foreground">{where(c.id)}</span>
          </span>
          <Badge variant="custom">
            {model.components[c.component].name}
            {matches[c.id] && ` ${Math.round(matches[c.id].score * 100)}%`}
          </Badge>
        </RowButton>
      ))}
      {strays.length > 0 && <PanelNote className="px-2 pt-4 pb-1.5">Цвета не из дизайн-системы</PanelNote>}
      {strays.map((s) => (
        <RowButton key={s.id} size="lg" className="px-2" aria-selected={selected === s.id} onClick={() => onReveal(s.id)}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-foreground">{title(s.id)}</span>
            <span className="truncate text-xs text-muted-foreground" title={s.classes.join(" ")}>{s.classes.map((cls) => (classKey(cls) ? describeChange(classKey(cls)!, cls, model.theme) : cls)).join(", ")}</span>
          </span>
        </RowButton>
      ))}
    </>
  )
}
