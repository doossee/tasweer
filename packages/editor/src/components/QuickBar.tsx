import type { ReactNode } from "react"
import { useEffect, useLayoutEffect, useRef } from "react"
import { ChevronUp, ImageUp, Move, Paintbrush, Replace, SlidersHorizontal } from "lucide-react"

import { ClassControl } from "@/components/ClassFields"
import { IconFace, IconSwap, type IconDoing } from "@/components/IconSwap"
import type { Actions } from "@/components/Inspector"
import { OwnReach, type OwnDoing } from "@/components/OwnFields"
import { PaintQuick } from "@/components/PaintFields"
import { MOVE } from "@/components/PictureField"
import { ThingBar } from "@/components/ThingBar"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Tooltip } from "@/components/ui/tooltip"
import type { Changes, Model, Slot } from "@/lib/api"
import { isKept } from "@/lib/copies"
import { lookHome } from "@/lib/design"
import { useCut } from "@/lib/framing"
import { squareOf } from "@/lib/icons"
import { hasOwnLook, quickOf, quickOwn, slotOf, wearerOf } from "@/lib/kinds"
import { isLike, type Match } from "@/lib/match"
import { inCode, propName, propWords, valueName } from "@/lib/names"
import { outcomeEdit, reachOf, type Chosen } from "@/lib/outcomes"
import type { OwnLook } from "@/lib/own"
import type { Shown } from "@/lib/paints"
import { fewFor } from "@/lib/pieces"
import type { Look } from "@/lib/preview"
import { acting, chainTo, conditionFor, conditionLabel, paintNow, PROPERTIES, shownNow, themeFor } from "@/lib/properties"
import { shapeOf } from "@/lib/shapes"
import { decides, restated, sideChanges, sidesOf } from "@/lib/sides"
import { useStyle } from "@/lib/style"
import { nameOfThing, type Thing, type ThingDoing } from "@/lib/things"
import type { Rect, TreeNode } from "@/lib/tree"
import { ALONE } from "@/lib/twins"
import { cn } from "@/lib/utils"
import { choicesOf } from "@/lib/variants"
import { isElsewhere } from "@/lib/ways"
import { isComponent, labelOf, nameOf, REPEATS, timesOf, type Part } from "@/lib/words"

const SPACE = 8

const CONTENT = "a, button, input, select, textarea, img, svg, video, canvas, [role=button], [role=tab]"
export const STEP = 14

function showsAt(doc: Document, dom: Element | null, x: number, y: number, step: number) {
  if (dom?.closest(CONTENT)) return true
  const caret = doc.caretRangeFromPoint(x, y)
  if (!caret?.startContainer.nodeValue?.trim()) return false
  const at = caret.getBoundingClientRect()
  return Math.abs(at.left - x) < step && at.top <= y && at.bottom >= y
}

/** How much of what a page shows lies in a box of it: links, pictures and words, but not the empty room between them. What lies in one of the `dear` is worth more than all the rest. */
export function contentIn(doc: Document, { left, top, right, bottom }: Rect, step = STEP, dear: Element[] = []) {
  let found = 0
  for (let y = top + 2; y < bottom; y += step) {
    for (let x = left + 2; x < right; x += step) {
      const dom = doc.elementFromPoint(x, y)
      const isDear = dear.some((d) => d.contains(dom))
      if (showsAt(doc, dom, x, y, step)) found += isDear ? 1000 : 1
      else if (isDear) found++
    }
  }
  return found
}

/** How many things to press lie in a box. */
export const controlsIn = (blocks: Element[], { left, top, right, bottom }: Rect) =>
  blocks.flatMap((block) => [...block.querySelectorAll("a, button, input, select, textarea, [role=button], [role=tab]")]).filter((dom) => {
    const r = dom.getBoundingClientRect()
    return r.width > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top
  }).length

const SETTLE = 400
/** Room around the pointer: a hand is never quite still. */
const CLEAR = 6

/** Stands by the selected element on the side where it hides the least of the page, and stays inside the canvas when the element does not. */
export function Floating({ rect, around, height, within: own, press, hides, children }: { rect: Rect; /** The window of the site that it is in. */ around?: Rect | null; height: number; /** The screen cuts off what goes over its edge. */ within?: boolean; /** Where the pointer was pressed: a second press there is still for the page. */ press?: { x: number; y: number } | null; /** How much of the page is under a box. */ hides?(box: Rect): number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  /** The side is chosen once: a bar that jumps while the element changes is hard to use. */
  const side = useRef({ name: "", since: 0 })
  const place = () => {
    const bar = box.current
    if (!bar?.offsetParent) return
    const frame = bar.offsetParent.getBoundingClientRect()
    const area = bar.closest("[data-canvas]")!.getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h } = bar
    const least = (own ? 0 : area.left - frame.left) + SPACE
    const most = (own ? frame.width : area.right - frame.left) - SPACE - w
    const within = (left: number) => Math.max(least, Math.min(left, most))
    const above = rect.top - h - SPACE
    const below = rect.bottom + SPACE
    const middle = Math.max(0, Math.min((rect.top + rect.bottom - h) / 2, height - h))
    const at = press && { x: press.x - frame.left, y: press.y - frame.top }
    const clear = ({ left, top }: { left: number; top: number }) => !at || at.x < left - CLEAR || at.x > left + w + CLEAR || at.y < top - CLEAR || at.y > top + h + CLEAR
    const sides = [
      { name: "above", left: within(rect.left), top: above },
      { name: "below", left: within(rect.left), top: below },
      { name: "after", left: rect.right + SPACE, top: middle },
      { name: "before", left: rect.left - w - SPACE, top: middle },
      { name: "above-end", left: within(rect.right - w), top: above },
      { name: "below-end", left: within(rect.right - w), top: below },
      ...(around ? [{ name: "over", left: within(rect.left), top: around.top - h - SPACE }, { name: "under", left: within(rect.left), top: around.bottom + SPACE }] : []),
    ].filter((s) => s.top >= 0 && s.top + h <= height && s.left >= least && s.left <= Math.max(least, most))
    let chosen = sides.find((s) => s.name === side.current.name)
    if (!chosen || Date.now() - side.current.since < SETTLE) {
      let fewest = Infinity
      for (const s of sides.some(clear) ? sides.filter(clear) : sides) {
        const hidden = hides?.({ left: s.left, top: s.top, right: s.left + w, bottom: s.top + h }) ?? 0
        if (hidden < fewest) [chosen, fewest] = [s, hidden]
        if (!hidden) break
      }
      side.current = { name: chosen?.name ?? "", since: side.current.since || Date.now() }
    }
    // One that takes the whole window has the bar inside.
    const inside = [rect.left, rect.right - w].map((left) => ({ left: within(left), top: height - h - SPACE }))
    const { left, top } = chosen ?? inside.find(clear) ?? inside[0]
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

type FieldsProps = {
  properties: string[]
  slot: Slot
  style: CSSStyleDeclaration | null
  /** Width of the screen it is changed on. */
  width: number
  model: Pick<Model, "theme" | "colors">
  /** The corners of the whole app that it has: see `shapeOf`. */
  shape?: string | null
  resolveColor(token: string): string
  onPreview(look: Look | null): void
  onChange(changes: Changes): void
}
/** A few properties in a row, each with nothing but its value. */
export function QuickFields({ properties, slot, style, width, model, shape, resolveColor, onPreview, onChange }: FieldsProps) {
  const { classes } = slot
  return properties.map((property) => {
    const sides = sidesOf(property)
    const find = (properties: string[]) => acting(classes, properties, width, model.theme)
    const at = sides ? decides(sides, find) : find([property])
    const condition = conditionFor(classes, sides ? [...new Set(sides.codes.flatMap((code) => chainTo(sides.box + code)))] : property === "size" ? [property, "w"] : [property], width, model.theme)
    const when = (next: string | null) => next && (condition ? `${condition}:${next}` : next)
    const theme = themeFor(model.theme, property, at?.util, slot)
    return (
      <ClassControl
        key={property}
        property={property}
        note={conditionLabel(condition, model.theme) ?? ""}
        util={at ? (sides ? restated(property, at.util) : at.util) : ""}
        shown={shownNow(property, style, theme)}
        now={PROPERTIES[property].color && style ? paintNow(property, style) : undefined}
        kept={Boolean(at && at.condition !== condition)}
        inSkin={property === "radius" ? shape : null}
        theme={theme}
        colors={model.colors}
        resolveColor={resolveColor}
        look="bare"
        onPreview={onPreview}
        onChange={(next) => onChange(sides ? sideChanges(sides, classes, condition, next) : property === "size" ? squareOf(classes, condition, next, model.theme.pair) : { [`${condition}/${property}`]: when(next) })}
      />
    )
  })
}

type Props = {
  model: Model
  id: string
  dom: Element | undefined
  copies: number
  /** Width of the screen it is changed on. */
  width: number
  match: Match | null
  /** A library has made what is in it, and its look is changed part by part. */
  made: boolean
  /** Its look, where no classes say it but a stylesheet. */
  own: OwnLook | null
  onOwn: OwnDoing
  /** This copy of a component gets a look of its own beside what that one gives it. */
  free: boolean
  /** The component that it is a part of, when that is not only here. */
  part: Part | null
  /** On which other pages it is seen, when it is a part of no such component. */
  spread: string | null
  /** The thing of a list that is selected: a part of the element, all of it, or what it is the name of. */
  thing: Thing | null
  onThing: ThingDoing
  /** Not the thing is meant, but the whole element. */
  onWhole(): void
  full: boolean
  actions: Actions
  onFull(): void
  /** The blocks around this one, nearest first. */
  outside: TreeNode[]
  onSelect(node: TreeNode): void
  /** The picture that it is, or only frames. */
  picture: Element | null
  /** The icon that it is, or has. */
  icon: IconDoing | null
  /** Colours that its code gives it by themselves. */
  paints: Shown[]
  /** Settings that its code chooses by the data. */
  outcomes: Chosen[]
  onSwap(): void
  onMove(): void
}

/** The few properties an element of this kind is usually opened for. The rest is one press away. */
export function QuickBar({ model, id, dom, copies, width, match, made, own: worn, onOwn, free, part, spread, thing, onThing, onWhole, full, actions, onFull, outside, onSelect, picture, icon, paints, outcomes, onSwap, onMove }: Props) {
  const el = model.elements[id]
  const instance = isComponent(model, el) ? model.components[el.component!] : null
  const style = useStyle(dom, model)
  const cut = useCut(picture, model)
  const custom = model.custom.find((c) => c.id === id)
  const target = custom && model.components[custom.component]

  const own = slotOf(model, el, dom)
  const isOwn = free || hasOwnLook(model, el)
  /** Of a component this copy has only what it says itself. */
  const said = instance && !isOwn ? quickOwn(own?.classes ?? "", width, model.theme) : null
  const wearer = wearerOf(model, el, dom)
  const slot = said?.length === 0 || (!isOwn && wearer.component && !model.components[wearer.component].takesClass) ? null : own
  // One that the code decides, nobody knows where, cannot be chosen here, and one without words for it says nothing to who has not read the code. The panel has them all.
  const choices = [
    ...choicesOf(el, instance).filter(({ name }) => !el.dynamic.includes(name)).map((one) => ({ ...one, why: null })),
    ...outcomes.filter(({ from }) => from.length).map((one) => ({ ...one, why: reachOf(one), edit: (value: string) => outcomeEdit(one, value) })),
  ].filter(({ name }) => propWords(name)).slice(0, 2)
  /** What the look of it comes from is opened right here, on the page. */
  const home = instance && lookHome(model, id)
  const toLook = (home || made) && (
    <Tooltip label={!home ? "Цвета, форма и отступы готового блока меняются по частям" : isOwn ? "Открыть компонент: общее для всех копий меняется в нём" : `Цвета, форма и отступы меняются в самом ${home.name}, сразу везде, где он стоит`}>
      <Button variant="ghost" size="sm" className="px-2" aria-label={home ? `Изменить вид ${home.name}` : "Изменить вид"} onClick={() => (home ? actions.open(home.key, { look: home.look }) : actions.openBlock(id))}>
        <Paintbrush />
        {!isOwn && "Изменить вид"}
      </Button>
    </Tooltip>
  )
  const swap = icon && (
    <IconSwap model={model} doing={icon} by="bar">
      <Button variant="ghost" size="sm" className="px-2" aria-label="Сменить иконку">
        <IconFace face={icon.icon.face} />
        {icon.icon.by === id && "Сменить"}
      </Button>
    </IconSwap>
  )

  return (
    <Panel data-quick="" className="max-w-full flex-row items-center gap-0.5 rounded-xl p-1 shadow-lg">
      {thing?.inner ? (
        <>
          <ThingBar thing={thing} name={nameOfThing(thing, thing.index)} doing={onThing} />
          {swap}
          {toLook}
          <Tooltip label={`Выбрать ${nameOf(model, el)} целиком`} keys="⇧Enter">
            <Button variant="ghost" size="sm" className={cn("max-w-32 px-2", instance && "text-component", custom && "text-custom")} onClick={onWhole}>
              <span className="truncate">{nameOf(model, el)}</span>
            </Button>
          </Tooltip>
        </>
      ) : (
        <>
          {thing && (
            <>
              <ThingBar thing={thing} name={nameOfThing(thing, thing.index)} doing={onThing} />
              <span className="mx-1 h-5 w-px shrink-0 bg-border" />
            </>
          )}
          <Popover>
            <Tooltip label="Выбрать блок вокруг" keys="⇧Enter">
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" disabled={!outside.length} className={cn("max-w-44 gap-1 px-2 disabled:opacity-100", instance && "text-component", custom && "text-custom")}>
                  <span className="truncate">{nameOf(model, el)}</span>
                  {copies > 1 && (
                    <span className="text-muted-foreground tabular-nums" title={REPEATS}>
                      {timesOf(copies)}
                    </span>
                  )}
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

          {free && (
            <span className="shrink-0 px-1.5 text-xs text-component" title={ALONE}>
              только здесь
            </span>
          )}
          {part && !thing?.outer && !worn?.places && (
            <Tooltip label={`Часть ${part.name}: вид изменится ${part.reach}. Нажмите, чтобы выбрать ${part.name} целиком`}>
              <Button variant="ghost" size="sm" className="px-1.5 text-xs text-component" onClick={() => onSelect(part.place)}>
                {part.reach}
              </Button>
            </Tooltip>
          )}
          {spread && !part && !thing?.outer && !worn?.places && (
            <Tooltip label={`Вид изменится ${spread}: этот блок для них общий`}>
              <span className="px-1.5 text-xs whitespace-nowrap text-component">{spread}</span>
            </Tooltip>
          )}

          {picture && (
            <Tooltip label="Другая картинка с компьютера. Её можно и перетащить сюда">
              <Button variant="ghost" size="sm" className="px-2" onClick={onSwap}>
                <ImageUp />
                Заменить
              </Button>
            </Tooltip>
          )}
          {cut && (
            <Tooltip label={MOVE}>
              <Button variant="ghost" size="sm" className="px-2" onClick={onMove}>
                <Move />
                Сдвинуть
              </Button>
            </Tooltip>
          )}

          {swap}

          {custom && target && isLike(match) && (
            <Button variant="custom" size="sm" onClick={() => actions.swap(id, match)}>
              <Replace />
              Заменить на {target.name}
            </Button>
          )}

          {choices.map(({ name, values, now, why, edit }) => (
            <Select key={name} value={now} onValueChange={(v) => actions.stage(edit(v))}>
              <SelectTrigger look="bare" aria-label={propName(name)} title={why ?? [propName(name), inCode(propName(name), name)].filter(Boolean).join(": ")}>
                {propName(name)}
              </SelectTrigger>
              <SelectContent>
                {values.map((v) => (
                  <SelectItem key={v} value={v} title={inCode(valueName(v), v)}>
                    {valueName(v)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
          {toLook}
          <PaintQuick id={id} paints={paints} actions={actions} />

          {worn && (
            <>
              <OwnReach own={worn} />
              <QuickFields properties={worn.quick.filter((property) => !(thing?.outer && property === "align"))} slot={worn.slot} style={style} width={worn.width} model={{ theme: worn.theme, colors: model.colors }} resolveColor={onOwn.resolveColor} onPreview={onOwn.preview} onChange={onOwn.give} />
            </>
          )}
          {slot && (
            <QuickFields
              properties={(said ?? (free && dom ? fewFor(dom) : quickOf(wearer, dom))).filter((property) => !isElsewhere(slot, property) && !isKept(slot.own, property) && !(thing?.outer && property === "align"))}
              slot={slot}
              style={style}
              width={width}
              model={model}
              shape={model.elements[slot.target] && shapeOf(model.skin.shapes, model.elements[slot.target], slot.classes)}
              resolveColor={actions.resolveColor}
              onPreview={actions.preview}
              onChange={(changes) => actions.stage({ type: "class", target: slot.target, picked: slot.picked, changes })}
            />
          )}
        </>
      )}

      <Tooltip label="Все свойства" command="props">
        <Button variant="ghost" size="icon-sm" aria-label="Все свойства" aria-pressed={full} onClick={onFull}>
          <SlidersHorizontal />
        </Button>
      </Tooltip>
    </Panel>
  )
}
