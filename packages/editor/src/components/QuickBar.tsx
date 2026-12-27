import type { ReactNode } from "react"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { classKey, propertyOf, splitClass, tokens } from "tasweer/classes"
import { ChevronUp, Component, Replace, SlidersHorizontal, Sparkles } from "lucide-react"

import type { Send } from "@/App"
import { ClassControl } from "@/components/ClassFields"
import type { Actions } from "@/components/Inspector"
import { NewTask } from "@/components/TaskPanel"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Tooltip } from "@/components/ui/tooltip"
import type { ElementInfo, Model } from "@/lib/api"
import type { Match } from "@/lib/match"
import { conditionLabel, PROPERTIES, splitKey } from "@/lib/properties"
import type { Rect } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { isComponent, labelOf, nameOf, usagesOf } from "@/lib/words"

const WIDTHS: Record<string, number> = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 }
const SPACE = 8

/** What is changed most often in an element of this kind. */
function quick(el: ElementInfo): string[] {
  const classes: string[] = tokens(el.className?.classes ?? "")
  if (el.texts.length || el.dynamicText || el.phrases.length) return ["fontSize", "weight", "color", "align"]
  if (classes.includes("grid")) return ["cols", "gap", "p"]
  if (classes.includes("flex") || classes.includes("inline-flex")) return ["direction", "gap", "items"]
  if (["img", "svg", "video"].includes(el.tag)) return ["w", "radius"]
  return ["bg", "p", classes.some((cls) => propertyOf(cls) === "maxW") ? "maxW" : "radius"]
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

/** Stands by the selected element, and stays inside the canvas when the element does not. */
export function Floating({ rect, height, children }: { rect: Rect; height: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const place = () => {
    const bar = box.current
    if (!bar?.offsetParent) return
    const frame = bar.offsetParent.getBoundingClientRect()
    const area = bar.closest("[data-canvas]")!.getBoundingClientRect()
    const left = Math.max(area.left, Math.min(frame.left + rect.left, area.right - bar.offsetWidth))
    const above = rect.top - bar.offsetHeight - SPACE
    const below = rect.bottom + SPACE
    const top = above >= 0 ? above : below + bar.offsetHeight <= height ? below : height - bar.offsetHeight - SPACE
    bar.style.transform = `translate(${Math.round(left - frame.left)}px, ${Math.round(top)}px)`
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
  /** Grows each time the comment shortcut is pressed. */
  asking: number
  full: boolean
  actions: Actions
  send: Send
  onFull(): void
  /** Ids of the blocks around this one, nearest first. */
  outside: string[]
  onSelect(id: string): void
}

/** The few properties an element of this kind is usually opened for. The rest is one press away. */
export function QuickBar({ model, id, width, match, asking, full, actions, send, onFull, outside, onSelect }: Props) {
  const el = model.elements[id]
  const instance = isComponent(model, el) ? model.components[el.component!] : null
  const custom = model.custom.find((c) => c.id === id)
  const target = custom && model.components[custom.component]
  const [task, setTask] = useState(false)
  const asked = useRef(asking)
  useEffect(() => {
    if (asking !== asked.current) setTask(true)
    asked.current = asking
  }, [asking])

  const slot = instance || (el.component && !model.components[el.component].takesClass) ? null : (el.className ?? (el.hasClassName ? null : { target: el.id, classes: "" }))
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
          {outside.map((id) => (
            <PopoverClose asChild key={id}>
              <RowButton variant={isComponent(model, model.elements[id]) ? "component" : undefined} onClick={() => onSelect(id)}>
                <span className="truncate">{labelOf(model, id)}</span>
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
        <Tooltip label="Открыть компонент: цвет и форма меняются сразу у всех копий">
          <Button variant="ghost" size="icon-sm" aria-label={`Открыть ${instance.name}`} onClick={() => actions.open(instance.key, Object.fromEntries(Object.entries(el.props).map(([k, v]) => [k, String(v)])))}>
            <Component />
          </Button>
        </Tooltip>
      )}

      {!custom &&
        slot &&
        quick(el).map((property) => {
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

      <Popover open={task} onOpenChange={setTask}>
        <Tooltip label="Задача для Claude" command="claude">
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Задача для Claude">
              <Sparkles />
            </Button>
          </PopoverTrigger>
        </Tooltip>
        <PopoverContent className="w-80 p-0">
          <NewTask className="border-0" subject={{ id, name: labelOf(model, id), usages: usagesOf(model, id) }} focus={0} send={send} onSent={() => setTask(false)} />
        </PopoverContent>
      </Popover>
      <Tooltip label="Все свойства" command="props">
        <Button variant="ghost" size="icon-sm" aria-label="Все свойства" aria-pressed={full} onClick={onFull}>
          <SlidersHorizontal />
        </Button>
      </Tooltip>
    </Panel>
  )
}
