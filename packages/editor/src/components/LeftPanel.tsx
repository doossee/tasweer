import { memo, useMemo, useState } from "react"
import { Box, ChevronDown, ChevronRight, Component, Layers as LayersIcon, Type } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Model } from "@/lib/api"
import type { Match } from "@/lib/match"
import { firstWords, isOpenNode, type Tree, type TreeNode } from "@/lib/tree"
import { isComponent, nameOf } from "@/lib/words"

type LayerRow = { node: TreeNode; key: string; depth: number; parent: boolean }

function layerRows(model: Model, tree: Tree | undefined, entered: string | null, closed: ReadonlySet<string>) {
  const rows: LayerRow[] = []
  const shown = (node: TreeNode) => {
    const el = model.elements[node.id]
    // Routers and providers from packages only wrap what is inside.
    if (el && !el.component && /^[A-Z]/.test(el.tag) && !el.hasClassName && node.children.length) return false
    return Boolean(el && isOpenNode(model, node, entered) && !(el.component && !isComponent(model, el)) && !(el.parent && model.elements[el.parent].props.asChild))
  }
  const walk = (nodes: TreeNode[], depth: number, prefix: string) =>
    nodes.forEach((node, i) => {
      const key = `${prefix}/${i}`
      if (!shown(node)) return walk(node.children, depth, key)
      const row = { node, key, depth, parent: false }
      rows.push(row)
      const before = rows.length
      walk(node.children, depth + 1, key)
      row.parent = rows.length > before
      if (closed.has(key)) rows.length = before
    })
  walk(tree?.roots ?? [], 0, "")
  return rows
}

type LayersProps = {
  model: Model
  tree?: Tree
  entered: string | null
  selected: TreeNode | null
  /** What is selected together with it. */
  more: string[]
  /** `copy` is the place among the copies of a repeated block. `add`: together with what is selected already. */
  onSelect(id: string, copy: number, add?: boolean): void
  onOpen(id: string): void
}

/** Long lists: nothing here is worked out again unless the page or its blocks have changed. */
export const Layers = memo(function Layers({ model, tree, entered, selected, more, onSelect, onOpen }: LayersProps) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const rows = useMemo(() => layerRows(model, tree, entered, closed), [model, tree, entered, closed])
  const toggle = (key: string) =>
    setClosed((old) => {
      const next = new Set(old)
      if (!next.delete(key)) next.add(key)
      return next
    })

  if (!rows.length) return <PanelNote className="p-3">Загружаю слои</PanelNote>
  return (
    <ul>
      {rows.map(({ node, key, depth, parent }) => {
        const el = model.elements[node.id]
        const component = isComponent(model, el)
        const Icon = component ? Component : el.texts.length || (el.dynamicText && !parent) ? Type : parent ? LayersIcon : Box
        const text = el.texts[0]?.value
        const hint = component && text ? text : text || parent ? "" : firstWords(node)
        const picked = selected === node || more.includes(node.id)
        const pick = (add?: boolean) => onSelect(node.id, tree!.byId.get(node.id)!.indexOf(node), add)
        return (
          <li key={key} className="flex items-center [contain-intrinsic-height:--spacing(7)] [content-visibility:auto]" style={{ paddingLeft: depth * 10 }}>
            {parent ? (
              <RowButton size="text" className="p-1 text-muted-foreground" aria-label={closed.has(key) ? "Развернуть" : "Свернуть"} onClick={() => toggle(key)}>
                {closed.has(key) ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
              </RowButton>
            ) : (
              <span className="w-5 shrink-0" />
            )}
            <RowButton size="layer" variant={component ? "component" : "default"} className="px-1.5" aria-selected={picked} onClick={(e) => pick(e.shiftKey || e.metaKey)} onContextMenu={() => picked || pick()} onDoubleClick={() => component && model.components[el.component!].kind !== "single" && onOpen(node.id)}>
              <Icon className="size-3.5 opacity-70" />
              <span className={hint ? "max-w-32 shrink-0 truncate" : "truncate"}>{text && !component ? text : nameOf(model, el)}</span>
              {hint && <span className="truncate text-muted-foreground">{hint}</span>}
            </RowButton>
          </li>
        )
      })}
    </ul>
  )
})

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
  const where = (id: string) => `${model.elements[id].file.split("/").at(-1)}:${model.elements[id].line}`
  const title = (id: string) => {
    const el = model.elements[id]
    return el.texts[0]?.value ?? String(el.props.placeholder ?? nameOf(model, el))
  }
  if (!custom.length && !strays.length) return <PanelNote className="p-3">Всё собрано из компонентов и токенов системы.</PanelNote>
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
      {strays.length > 0 && <PanelNote className="px-2 pt-4 pb-1.5">Цвета мимо токенов</PanelNote>}
      {strays.map((s) => (
        <RowButton key={s.id} size="lg" className="px-2" aria-selected={selected === s.id} onClick={() => onReveal(s.id)}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-foreground">{title(s.id)}</span>
            <span className="truncate font-mono text-xs text-muted-foreground">{s.classes.join(" ")}</span>
          </span>
        </RowButton>
      ))}
    </>
  )
}
