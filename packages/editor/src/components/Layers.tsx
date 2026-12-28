import { memo, useEffect, useMemo, useRef, useState, type PointerEvent } from "react"
import { Box, ChevronDown, ChevronRight, Component, Layers as LayersIcon, Type } from "lucide-react"

import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Model, Place } from "@/lib/api"
import { dropAt, layerRows, openTo, type LayerDrop, type LayerRow } from "@/lib/layers"
import { point } from "@/lib/pointed"
import { canMove, firstWords, rectOf, whyFixed, wholeOf, type Tree, type TreeNode } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { isComponent, nameOf } from "@/lib/words"

/** Pixels before a press becomes dragging, and those at the ends of the list where it goes on by itself. */
const PULL = 5
const EDGE = 24

type Props = {
  model: Model
  tree?: Tree
  entered: string | null
  selected: TreeNode | null
  /** What is selected together with it. */
  more: string[]
  /** `copy` is the place among the copies of a repeated block. `add`: together with what is selected already. */
  onSelect(id: string, copy: number, add?: boolean): void
  onOpen(id: string): void
  onMove(id: string, place: Place): void
  onLocked(message: string): void
}

const inSight = (node: TreeNode) => {
  const rect = rectOf([node])
  return Boolean(rect && rect.bottom > 0 && rect.top < node.doms[0].ownerDocument.documentElement.clientHeight)
}

/** Long lists: nothing here is worked out again unless the page or its blocks have changed. */
export const Layers = memo(function Layers({ model, tree, entered, selected, more, onSelect, onOpen, onMove, onLocked }: Props) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const rows = useMemo(() => layerRows(model, tree, entered, closed), [model, tree, entered, closed])
  const list = useRef<HTMLUListElement>(null)
  const toggle = (key: string) =>
    setClosed((old) => {
      const next = new Set(old)
      if (!next.delete(key)) next.add(key)
      return next
    })

  // What was picked on the site is found here by itself.
  const found = selected && `${selected.id} ${tree?.byId.get(selected.id)?.indexOf(selected)}`
  useEffect(() => {
    if (!selected || !tree) return
    if (!rows.some((row) => row.nodes.includes(selected))) setClosed((old) => openTo(model, tree, entered, old, selected))
    const frame = requestAnimationFrame(() => {
      const line = list.current?.querySelector("[aria-selected=true]")
      const box = list.current?.parentElement?.getBoundingClientRect()
      const at = line?.getBoundingClientRect()
      if (box && at && (at.top < box.top || at.bottom > box.bottom)) line!.scrollIntoView({ block: "center" })
    })
    return () => cancelAnimationFrame(frame)
  }, [found])
  useEffect(() => () => point(null), [])

  const drag = useRef<{ id: string; whole: string; x: number; y: number; active: boolean } | null>(null)
  const [drop, setDrop] = useState<LayerDrop | null>(null)
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < PULL) return
      if (!canMove(model.elements[d.whole])) {
        drag.current = null
        return onLocked(whyFixed(model.elements[d.whole]))
      }
      d.active = true
      point(null)
      list.current!.setPointerCapture(e.pointerId)
    }
    const box = list.current!.parentElement!
    const { top, bottom, left } = box.getBoundingClientRect()
    if (e.clientY < top + EDGE) box.scrollBy(0, -EDGE / 2)
    if (e.clientY > bottom - EDGE) box.scrollBy(0, EDGE / 2)
    const line = document.elementFromPoint(left + 30, Math.min(bottom - 1, Math.max(top, e.clientY)))?.closest("li")
    const index = line ? [...list.current!.children].indexOf(line) : -1
    const at = line?.getBoundingClientRect()
    setDrop(at && rows[index] ? dropAt(model, tree!, entered, rows, index, (e.clientY - at.top) / at.height, d.whole, closed.has(rows[index].key)) : null)
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.active && drop) onMove(d.id, drop.place)
    setDrop(null)
  }
  const onPointerCancel = () => {
    drag.current = null
    setDrop(null)
  }

  const line = ({ nodes, key, depth, parent }: LayerRow) => {
    const node = selected && nodes.includes(selected) ? selected : nodes[0]
    const el = model.elements[node.id]
    const component = isComponent(model, el)
    const Icon = component ? Component : el.texts.length || (el.dynamicText && !parent) ? Type : parent ? LayersIcon : Box
    const text = el.texts[0]?.value
    const hint = component && text ? text : text || parent ? "" : firstWords(node)
    const picked = node === selected || more.includes(node.id)
    // Of several copies the one in sight, so that the site does not jump.
    const pick = (add?: boolean) => onSelect(node.id, tree!.byId.get(node.id)!.indexOf(node === selected ? node : (nodes.find(inSight) ?? node)), add)
    const at = drop?.key === key ? drop.at : null
    // A window that is closed now, say: it can be changed all the same.
    const unseen = nodes.every(({ doms }) => !doms.length)
    return (
      <li key={key} data-layer={node.id} data-drop={at ?? undefined} className="relative flex items-center [contain-intrinsic-height:--spacing(7)] [content-visibility:auto]" style={{ paddingLeft: depth * 10 }}>
        {parent ? (
          <RowButton size="text" className="p-1 text-muted-foreground" aria-label={closed.has(key) ? "Развернуть" : "Свернуть"} onClick={() => toggle(key)}>
            {closed.has(key) ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
          </RowButton>
        ) : (
          <span className="w-5 shrink-0" />
        )}
        <RowButton
          size="layer"
          variant={component ? "component" : "default"}
          className={cn("px-1.5", unseen && "opacity-60", at === "into" && "bg-mark/20 ring-1 ring-mark ring-inset")}
          aria-selected={picked}
          title={unseen ? "Сейчас этого нет на экране" : undefined}
          onClick={(e) => pick(e.shiftKey || e.metaKey)}
          onContextMenu={() => picked || pick()}
          onDoubleClick={() => component && model.components[el.component!].kind !== "single" && onOpen(node.id)}
          onPointerDown={(e) => {
            if (e.button === 0 && !e.shiftKey && !e.metaKey && !e.ctrlKey) drag.current = { id: node.id, whole: wholeOf(model, tree, node.id, entered), x: e.clientX, y: e.clientY, active: false }
          }}
          onPointerEnter={() => drag.current?.active || point(node.id)}
          onPointerLeave={() => point(null)}
        >
          <Icon className="size-3.5 opacity-70" />
          <span className={hint ? "max-w-32 shrink-0 truncate" : "truncate"}>{text && !component ? text : nameOf(model, el)}</span>
          {hint && <span className="truncate text-muted-foreground">{hint}</span>}
          {nodes.length > 1 && (
            <span className="ml-auto shrink-0 pl-1 text-xs text-muted-foreground tabular-nums" title="Повторяется на странице. В коде это один блок">
              ×{nodes.length}
            </span>
          )}
        </RowButton>
        {at && at !== "into" && <span className={cn("pointer-events-none absolute right-1 h-0.5 rounded-full bg-mark", at === "before" ? "-top-px" : "-bottom-px")} style={{ left: depth * 10 + 20 }} />}
      </li>
    )
  }

  if (!rows.length) return <PanelNote className="p-3">Загружаю слои</PanelNote>
  return (
    <ul ref={list} className={cn("select-none", drag.current?.active && "cursor-grabbing")} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
      {rows.map(line)}
    </ul>
  )
})
