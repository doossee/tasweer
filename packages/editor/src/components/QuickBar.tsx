import type { ReactNode } from "react"
import { useEffect, useLayoutEffect, useRef } from "react"
import { classKey, propertyOf, splitClass, tokens } from "tasweer/classes"
import { ChevronUp, Component, Replace, SlidersHorizontal } from "lucide-react"

import { ClassControl } from "@/components/ClassFields"
import type { Actions } from "@/components/Inspector"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Tooltip } from "@/components/ui/tooltip"
import type { ElementInfo, Model } from "@/lib/api"
import type { Match } from "@/lib/match"
import { conditionLabel, PROPERTIES, splitKey } from "@/lib/properties"
import type { Rect, TreeNode } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { isComponent, labelOf, nameOf } from "@/lib/words"

const WIDTHS: Record<string, number> = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 }
const SPACE = 8

/** What is changed most often in an element of this kind. */
function quick(el: ElementInfo): string[] {
  const classes: string[] = tokens(el.className?.classes ?? "")
  const has = (...properties: string[]) => classes.some((cls) => properties.includes(propertyOf(cls) ?? ""))
  const grid = classes.includes("grid")
  const flex = classes.includes("flex") || classes.includes("inline-flex")
  // What a row takes from code is more often another block than words.
  if (el.texts.length || el.phrases.length || (el.dynamicText && !flex && !grid)) {
    const box = ["button", "a", "input"].includes(el.tag) || has("bg", "borderWidth", "shadow", "radius")
    return ["fontSize", "weight", "color", "align", ...(box ? ["radius"] : [])]
  }
  if (grid) return ["cols", "gap", "p", "radius"]
  if (flex) return ["direction", "gap", "items", "radius"]
  if (["img", "svg", "video"].includes(el.tag)) return ["w", "radius"]
  return ["bg", "p", ...(has("maxW") ? ["maxW"] : []), "radius"]
}

/** The class that decides how a property looks on a screen of this width. */
function acting(classes: string, property: string, width: number) {
  let found = { key: `/${property}`, util: "", from: -1 }
  for (const cls of tokens(classes)) {
    const { mod, util } = splitClass(cls)
    const from = mod ? WIDTHS[mod] : 0
    if (propertyOf(util) === property && from !== undefined && from <= width && from >= found.from) found = { key: classKey(cls)!, util, from }
  }
  return found
}

const CONTENT = "a, button, input, select, textarea, img, svg, video, canvas, [role=button], [role=tab]"
export const STEP = 14

/** How much of what a page shows lies in a box of it: links, pictures and words, but not the empty room between them. */
export function contentIn(doc: Document, { left, top, right, bottom }: Rect, step = STEP) {
  let found = 0
  for (let y = top + 2; y < bottom; y += step) {
    for (let x = left + 2; x < right; x += step) {
      if (doc.elementFromPoint(x, y)?.closest(CONTENT)) found++
      else {
        const caret = doc.caretRangeFromPoint(x, y)
        if (!caret?.startContainer.nodeValue?.trim()) continue
        const at = caret.getBoundingClientRect()
        if (Math.abs(at.left - x) < step && at.top <= y && at.bottom >= y) found++
      }
    }
  }
  return found
}

const SETTLE = 400

/** Stands by the selected element on the side where it hides the least of the page, and stays inside the canvas when the element does not. */
export function Floating({ rect, height, hides, children }: { rect: Rect; height: number; /** How much of the page is under a box. */ hides?(box: Rect): number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  /** The side is chosen once: a bar that jumps while the element changes is hard to use. */
  const side = useRef({ name: "", since: 0 })
  const place = () => {
    const bar = box.current
    if (!bar?.offsetParent) return
    const frame = bar.offsetParent.getBoundingClientRect()
    const area = bar.closest("[data-canvas]")!.getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h } = bar
    const least = area.left - frame.left
    const most = area.right - frame.left - w
    const within = (left: number) => Math.max(least, Math.min(left, most))
    const above = rect.top - h - SPACE
    const below = rect.bottom + SPACE
    const middle = Math.max(0, Math.min((rect.top + rect.bottom - h) / 2, height - h))
    const sides = [
      { name: "above", left: within(rect.left), top: above },
      { name: "below", left: within(rect.left), top: below },
      { name: "after", left: rect.right + SPACE, top: middle },
      { name: "before", left: rect.left - w - SPACE, top: middle },
      { name: "above-end", left: within(rect.right - w), top: above },
      { name: "below-end", left: within(rect.right - w), top: below },
    ].filter((s) => s.top >= 0 && s.top + h <= height && s.left >= least && s.left <= Math.max(least, most))
    let at = sides.find((s) => s.name === side.current.name)
    if (!at || Date.now() - side.current.since < SETTLE) {
      let fewest = Infinity
      for (const s of sides) {
        const hidden = hides?.({ left: s.left, top: s.top, right: s.left + w, bottom: s.top + h }) ?? 0
        if (hidden < fewest) [at, fewest] = [s, hidden]
        if (!hidden) break
      }
      side.current = { name: at?.name ?? "", since: side.current.since || Date.now() }
    }
    const { left, top } = at ?? { left: within(rect.left), top: height - h - SPACE }
    bar.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  }
  const latest = useRef(place)
  useLayoutEffect(() => {
    latest.current = place
    place()
  })
  // The bar gets its width late: fonts load, a value appears in a list.
  useEffect(() => {
    const watch = new ResizeObserver(() => latest.current())
    watch.observe(box.current!)
    watch.observe(box.current!.closest("[data-canvas]")!)
    return () => watch.disconnect()
  }, [])
  return (
    <div ref={box} className="absolute top-0 left-0 z-10 w-max">
      {children}
    </div>
  )
}

type Props = {
  model: Model
  id: string
  /** Width of the screen it is changed on. */
  width: number
  match: Match | null
  full: boolean
  actions: Actions
  onFull(): void
  /** The blocks around this one, nearest first. */
  outside: TreeNode[]
  onSelect(node: TreeNode): void
}

/** The few properties an element of this kind is usually opened for. The rest is one press away. */
export function QuickBar({ model, id, width, match, full, actions, onFull, outside, onSelect }: Props) {
  const el = model.elements[id]
  const instance = isComponent(model, el) ? model.components[el.component!] : null
  const custom = model.custom.find((c) => c.id === id)
  const target = custom && model.components[custom.component]

  /** Corners that this copy has of its own win over those of the component. */
  const ownCorners = instance && el.className && tokens(el.className.classes).some((cls: string) => propertyOf(splitClass(cls).util) === "radius")
  const slot = (instance && !ownCorners) || (el.component && !model.components[el.component].takesClass) ? null : (el.className ?? (el.hasClassName ? null : { target: el.id, classes: "" }))
  const groups = Object.entries(instance?.cva?.groups ?? {}).slice(0, 2)

  return (
    <Panel data-quick="" className="max-w-full flex-row items-center gap-0.5 rounded-xl p-1 shadow-lg">
      <Popover>
        <Tooltip label="Выбрать блок вокруг" keys="⇧Enter">
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" disabled={!outside.length} className={cn("max-w-44 gap-1 px-2 disabled:opacity-100", instance && "text-component", custom && "text-custom")}>
              <span className="truncate">{nameOf(model, el)}</span>
              {outside.length > 0 && <ChevronUp className="text-muted-foreground" />}
            </Button>
          </PopoverTrigger>
        </Tooltip>
        <PopoverContent side="top" className="max-h-80 w-60 overflow-y-auto">
          {outside.map((node) => (
            <PopoverClose asChild key={node.id}>
              <RowButton variant={isComponent(model, model.elements[node.id]) ? "component" : undefined} onClick={() => onSelect(node)}>
                <span className="truncate">{labelOf(model, node.id)}</span>
              </RowButton>
            </PopoverClose>
          ))}
        </PopoverContent>
      </Popover>

      {custom && target && (
        <Button variant="custom" size="sm" onClick={() => actions.swap(id, match)}>
          <Replace />
          Заменить на {target.name}
        </Button>
      )}

      {instance &&
        groups.map(([group, values]) => {
          const fallback = instance.cva!.defaults[group]
          return (
            <Select
              key={group}
              disabled={el.dynamic.includes(group)}
              value={el.dynamic.includes(group) ? "" : String(el.props[group] ?? fallback)}
              onValueChange={(v) => actions.stage({ type: "prop", id, name: group, value: v === fallback && !instance.cva!.required?.includes(group) ? null : v })}
            >
              <SelectTrigger look="bare" aria-label={group} title={group}>
                {group}
              </SelectTrigger>
              <SelectContent>
                {Object.keys(values).map((v) => (
                  <SelectItem key={v} value={v}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        })}
      {instance && (
        <Tooltip label="Цвет, скругление и форма меняются в компоненте, сразу у всех копий">
          <Button variant="ghost" size="sm" className="px-2" aria-label={`Открыть ${instance.name}`} onClick={() => actions.open(instance.key, Object.fromEntries(Object.entries(el.props).map(([k, v]) => [k, String(v)])))}>
            <Component />
            Вид
          </Button>
        </Tooltip>
      )}

      {!custom &&
        slot &&
        (instance ? ["radius"] : quick(el)).map((property) => {
          const { key, util } = acting(slot.classes, property, width)
          const { condition } = splitKey(key)
          return (
            <ClassControl
              key={property}
              def={PROPERTIES[property]}
              note={conditionLabel(condition) ?? ""}
              util={util}
              colors={model.colors}
              resolveColor={actions.resolveColor}
              look="bare"
              onChange={(next) => actions.stage({ type: "class", target: slot.target, changes: { [key]: next && (condition ? `${condition}:${next}` : next) } })}
            />
          )
        })}

      <Tooltip label="Все свойства" command="props">
        <Button variant="ghost" size="icon-sm" aria-label="Все свойства" aria-pressed={full} onClick={onFull}>
          <SlidersHorizontal />
        </Button>
      </Tooltip>
    </Panel>
  )
}
