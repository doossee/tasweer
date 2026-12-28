import { Fragment, useState, type ReactNode } from "react"
import { ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine, Maximize2, Minimize2, Plus, UnfoldHorizontal, UnfoldVertical, type LucideIcon } from "lucide-react"
import { propertyOf, splitClass, tokens } from "tasweer/classes"

import { ClassControl, OffScale, WhenSelect } from "@/components/ClassFields"
import { Field } from "@/components/Field"
import { StepField } from "@/components/StepField"
import { Button } from "@/components/ui/button"
import { PanelNote, PanelTitle } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { Changes, Slot, Theme } from "@/lib/api"
import type { Look } from "@/lib/preview"
import { acting, conditionFor, conditionLabel, given, GROUPS, limitOf, PROPERTIES, shownNow, stepBy, stepFor, stepsOf, worksOn, type Acting, type Group } from "@/lib/properties"

const SPACE = ["p", "m"] as const
type Box = (typeof SPACE)[number]
type Side = "t" | "r" | "b" | "l"
const ALL = ["t", "r", "b", "l"] as const
const NAMES = { p: "Отступ внутри", m: "Отступ снаружи" }
const EDGES = [
  ["t", "сверху", ArrowUpToLine],
  ["b", "снизу", ArrowDownToLine],
  ["l", "слева", ArrowLeftToLine],
  ["r", "справа", ArrowRightToLine],
] as const
const PAIRS: { codes: Side[]; label: string; Icon: LucideIcon }[] = [
  { codes: ["l", "r"], label: "по бокам", Icon: UnfoldHorizontal },
  { codes: ["t", "b"], label: "по высоте", Icon: UnfoldVertical },
]
const CSS = { t: "Top", b: "Bottom", l: "Left", r: "Right" }
/** Sides of a box have one field together instead of a line for each class. */
const isBox = (property: string): property is Box => property === "p" || property === "m"
const codesOf = (box: Box) => ["", "x", "y", ...ALL].map((code) => box + code)

/** What differs from one selected element to another. */
const MIXED = "разные"

/** Words inside a line have no size of their own. */
const sizeOf = ({ width, height }: CSSStyleDeclaration) => {
  const sides = [width, height].map(Number.parseFloat)
  return sides.some(Number.isNaN) ? null : sides.map(Math.round).join(" × ")
}

export type Given = { target: string; changes: Changes }

type Props = {
  title: string
  /** The classes of every selected element. All of them get what is chosen, and the first is the one that is shown. */
  slots: Slot[]
  theme: Theme
  colors: string[]
  resolveColor(token: string): string
  /** The screen it is changed on: what works on it is what is shown and changed. */
  width: number
  /** How the element looks now, with everything that it has taken from others. */
  style: CSSStyleDeclaration | null
  /** Properties that an element of this kind is opened for. They are there even when nothing is set. */
  usual: string[]
  /** Limits the list, e.g. to placement for a copy of a component. */
  only?: string[]
  onPreview(look: Look | null): void
  onChange(given: Given[]): void
}

const ICONS: Record<string, (style: CSSStyleDeclaration) => string> = {
  align: (s) => ({ start: "text-left", left: "text-left", center: "text-center", right: "text-right", end: "text-right" })[s.textAlign] ?? "",
  direction: (s) => (s.flexDirection.startsWith("column") ? "flex-col" : "flex-row"),
  items: (s) => ({ normal: "items-stretch", stretch: "items-stretch", "flex-start": "items-start", start: "items-start", center: "items-center", "flex-end": "items-end", end: "items-end" })[s.alignItems] ?? "",
  justify: (s) => ({ normal: "justify-start", "flex-start": "justify-start", start: "justify-start", center: "justify-center", "flex-end": "justify-end", end: "justify-end", "space-between": "justify-between" })[s.justifyContent] ?? "",
}

/** The look of an element, property by property, in groups. What is set stands there, and the rest is one press away. */
export function StyleFields({ title, slots, theme, colors, resolveColor, width, style, usual, only, onPreview, onChange }: Props) {
  /** Null is the usual view: what works on this screen. Otherwise only what is given for one condition. */
  const [when, setWhen] = useState<string | null>(null)
  const [adding, setAdding] = useState<string[]>([])
  const look = (condition: string | null) => {
    setWhen(condition)
    setAdding([])
  }
  const allowed = (property: string) => !only || (isBox(property) ? codesOf(property) : [property]).some((p) => only.includes(p))
  const find: Find = (classes, ...properties) => (when === null ? acting(classes, properties, width, theme) : given(classes, properties, when))
  const first = (...properties: string[]) => find(slots[0].classes, ...properties)
  const some = (...properties: string[]) => slots.some((slot) => find(slot.classes, ...properties))
  const mixed = (...properties: string[]) => slots.some((slot) => (find(slot.classes, ...properties)?.util ?? "") !== (first(...properties)?.util ?? ""))
  /** Where a change goes may be another place in each of them. */
  const give = (make: (classes: string) => Changes) => onChange(slots.map(({ target, classes }) => ({ target, changes: make(classes) })))
  const placeOf: PlaceOf = (classes, ...properties) => when ?? conditionFor(classes, properties, width, theme)
  const put = (property: string, classes: string, util: string | null): Changes => {
    const condition = placeOf(classes, property)
    return { [`${condition}/${property}`]: util && (condition ? `${condition}:${util}` : util) }
  }
  const limit = when === null && limitOf(width, theme)

  /** Conditions that change something here. */
  const others = new Map<string, number>()
  for (const cls of slots.flatMap((slot) => tokens(slot.classes) as string[])) {
    const { mod, util } = splitClass(cls)
    if (mod && propertyOf(util) && conditionLabel(mod, theme) !== null) others.set(mod, (others.get(mod) ?? 0) + 1)
  }

  const row = (property: string): ReactNode => {
    const def = PROPERTIES[property]
    const differ = mixed(property)
    const at = differ ? null : first(property)
    const note = differ && def.icons ? MIXED : when === null && at?.condition ? conditionLabel(at.condition, theme) : null
    const set = (util: string | null) => {
      setAdding((list) => list.filter((p) => p !== property))
      give((classes) => put(property, classes, util))
    }
    const faint = !at && !differ && style && def.icons ? ICONS[property]?.(style) : undefined
    return (
      <Fragment key={property}>
        <Field label={def.label} note={note}>
          <ClassControl
            property={property}
            util={at?.util ?? ""}
            fresh={adding.includes(property)}
            kept={slots.some(({ classes }) => (find(classes, property)?.condition ?? placeOf(classes, property)) !== placeOf(classes, property))}
            faint={faint}
            shown={differ ? MIXED : when === null ? shownNow(property, style, theme) : undefined}
            theme={theme}
            colors={colors}
            resolveColor={resolveColor}
            now={def.color && style && !differ ? style[def.css![0] as "color"] : undefined}
            onPreview={(look) => onPreview(look)}
            onChange={set}
          />
        </Field>
        <OffScale property={property} util={at?.util ?? ""} theme={theme} onPick={set} />
      </Fragment>
    )
  }

  const adder = (name: Group, missing: string[], trigger: ReactNode) => (
    <Popover key={name}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      {/* The new field opens its own list, and gets to keep the focus. */}
      <PopoverContent align="end" className="max-h-80 w-56 overflow-y-auto" onCloseAutoFocus={(e) => e.preventDefault()}>
        {missing.map((p) => (
          <PopoverClose asChild key={p}>
            <RowButton onClick={() => setAdding((list) => [...list, p])}>{isBox(p) ? NAMES[p] : PROPERTIES[p].label}</RowButton>
          </PopoverClose>
        ))}
      </PopoverContent>
    </Popover>
  )
  const parts = (Object.keys(GROUPS) as Group[]).map((name) => {
    const all = (name === "space" ? [...SPACE] : Object.keys(PROPERTIES).filter((p) => PROPERTIES[p].group === name)).filter(allowed)
    const visible = all.filter((p) => some(...(isBox(p) ? codesOf(p) : [p])) || (when === null && (isBox(p) || usual.includes(p))) || adding.includes(p))
    return { name, visible, missing: all.filter((p) => !visible.includes(p)) }
  })
  // The size of a block is worth knowing even when it is not set.
  const shows = (part: (typeof parts)[number]) => part.visible.length > 0 || (part.name === "size" && when === null && part.missing.length > 0)
  const rest = parts.filter((part) => !shows(part) && part.missing.length > 0)

  const group = ({ name, visible, missing }: (typeof parts)[number]) => (
    <section key={name} data-group={name} className="flex flex-col gap-1.5">
      <header className="flex h-7 items-center gap-2 text-xs">
        <h4 className="font-medium text-subtle">{GROUPS[name]}</h4>
        <span className="flex-1 text-muted-foreground tabular-nums">{name === "size" && slots.length === 1 && style && sizeOf(style)}</span>
        {missing.length > 0 &&
          adder(
            name,
            missing,
            <Button variant="ghost" size="icon-sm" className="-mr-1.5 text-muted-foreground" aria-label={`Добавить в «${GROUPS[name]}»`} title="Добавить свойство">
              <Plus />
            </Button>
          )}
      </header>
      {visible.map((p) => (isBox(p) ? <SpaceFields key={p} box={p} slots={slots} theme={theme} style={when === null ? style : null} fresh={adding.includes(p)} find={find} placeOf={placeOf} onPreview={onPreview} give={give} /> : row(p)))}
    </section>
  )

  /** What cannot be seen on this screen as it is, but is there. */
  const hidden = [...others].filter(([c]) => !worksOn(c, width, theme))
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <PanelTitle>{title}</PanelTitle>
        <WhenSelect theme={theme} value={when} others={others} onChange={look} />
      </div>
      {when === null && hidden.length > 0 && (
        <p className="-mt-1 text-xs text-pretty text-muted-foreground">
          Ещё задано:{" "}
          {hidden.map(([condition], i) => (
            <span key={condition}>
              {i > 0 && ", "}
              <button type="button" className="rounded-sm underline decoration-border underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={() => look(condition)}>
                {conditionLabel(condition, theme)}
              </button>
            </span>
          ))}
        </p>
      )}
      {limit && <PanelNote className="-mt-1">Правки коснутся только экранов до {limit[1]} px.</PanelNote>}
      <div className="flex flex-col gap-1.5">{parts.filter(shows).map(group)}</div>
      {rest.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {rest.map(({ name, missing }) =>
            adder(
              name,
              missing,
              <Button variant="ghost" size="sm" className="gap-1 border border-dashed px-2 text-muted-foreground" aria-label={`Добавить в «${GROUPS[name]}»`}>
                <Plus className="size-3.5" />
                {GROUPS[name]}
              </Button>
            )
          )}
        </div>
      )}
    </>
  )
}

type Find = (classes: string, ...properties: string[]) => Acting | null
/** The condition that a change is written for. */
type PlaceOf = (classes: string, ...properties: string[]) => string
type SpaceProps = {
  box: Box
  slots: Slot[]
  theme: Theme
  style: CSSStyleDeclaration | null
  /** It has just been asked for. */
  fresh: boolean
  find: Find
  placeOf: PlaceOf
  onPreview(look: Look | null): void
  give(make: (classes: string) => Changes): void
}

/** The classes for four sides, as few of them as it takes, in place of those that are there. */
function sideChanges(box: Box, classes: string, condition: string, sides: Record<Side, string | null>): Changes {
  const changes: Changes = Object.fromEntries(codesOf(box).filter((code) => given(classes, [code], condition)).map((code) => [`${condition}/${code}`, null]))
  const put = (code: string, value: string | null) => {
    if (value === null) return
    const util = `${value.startsWith("-") ? "-" : ""}${box}${code}-${value.replace(/^-/, "")}`
    changes[`${condition}/${box}${code}`] = condition ? `${condition}:${util}` : util
  }
  const { t, r, b, l } = sides
  if (t === b && l === r && t === l) put("", t)
  else {
    l === r ? put("x", l) : (put("l", l), put("r", r))
    t === b ? put("y", t) : (put("t", t), put("b", b))
  }
  return changes
}
/** What stands behind the name of a class for a side: "4", "auto" or "-2". */
const amount = (util: string) => util.replace(/^(-?)[pm][xytrbl]?-/, "$1")
const chain = (box: Box, code: Side) => [box, box + (code === "l" || code === "r" ? "x" : "y"), box + code]

/** Room inside or outside of a block: by pairs of sides, or each side by itself. */
function SpaceFields({ box, slots, theme, style, fresh, find, placeOf, onPreview, give }: SpaceProps) {
  const css = box === "p" ? "padding" : "margin"
  const sidesOf = (classes: string) => Object.fromEntries(ALL.map((code) => [code, find(classes, ...chain(box, code))])) as Record<Side, Acting | null>
  const stepOf = (at: Acting | null) => at && stepBy(at.property, at.util, theme)
  const all = slots.map((slot) => sidesOf(slot.classes))
  const mixed = (code: Side) => all.some((at) => stepOf(at[code])?.name !== stepOf(all[0][code])?.name)
  const step = (code: Side) => (mixed(code) ? null : stepOf(all[0][code]))
  const now = (code: Side) => (style ? String(Math.round(Number.parseFloat(style[`${css}${CSS[code]}` as "color"]) || 0)) : "")
  const uneven = step("l")?.name !== step("r")?.name || step("t")?.name !== step("b")?.name
  const [open, setOpen] = useState(false)
  const apart = open || uneven

  const pairs = apart ? EDGES.map(([code, label, Icon]) => ({ codes: [code] as Side[], label, Icon })) : PAIRS
  const propertyFor = (codes: Side[]) => box + (codes.length > 1 ? (codes[0] === "l" ? "x" : "y") : codes[0])
  const placed = (classes: string, codes: Side[]) => placeOf(classes, ...new Set(codes.flatMap((code) => chain(box, code))))
  const set = (codes: Side[], util: string | null) =>
    give((classes) => {
      // The other sides keep what the place gives them.
      const condition = placed(classes, codes)
      const sides = Object.fromEntries(ALL.map((code) => [code, given(classes, chain(box, code), condition)?.util ?? null]).map(([code, own]) => [code, own && amount(own)])) as Record<Side, string | null>
      for (const code of codes) sides[code] = util && amount(util)
      return sideChanges(box, classes, condition, sides)
    })

  return (
    <div data-field={NAMES[box]} className="grid grid-cols-5 items-start gap-2">
      <span className="col-span-2 flex h-8 items-center justify-between gap-1 text-xs text-subtle">
        {box === "p" ? "Внутри" : "Снаружи"}
        <Button variant="ghost" size="icon-sm" className="text-muted-foreground" disabled={uneven} aria-label={apart ? "Вместе по сторонам" : "Каждая сторона отдельно"} title={apart ? "Вместе по сторонам" : "Каждая сторона отдельно"} aria-pressed={apart} onClick={() => setOpen(!apart)}>
          {apart ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
        </Button>
      </span>
      <div className="col-span-3 grid min-w-0 grid-cols-2 gap-1.5">
        {pairs.map(({ codes, label, Icon }, i) => (
          <StepField
            key={propertyFor(codes)}
            label={`${NAMES[box]} ${label}`}
            icon={Icon}
            focus={fresh && i === 0}
            step={step(codes[0])}
            steps={stepsOf(propertyFor(codes), theme)}
            shown={mixed(codes[0]) ? MIXED : now(codes[0])}
            kept={slots.some(({ classes }) => codes.some((code) => (find(classes, ...chain(box, code))?.condition ?? placed(classes, codes)) !== placed(classes, codes)))}
            find={(typed) => stepFor(propertyFor(codes), typed, theme)}
            onPreview={(chosen) => onPreview(chosen?.css ? Object.fromEntries(codes.map((code) => [`${css}${CSS[code]}`, chosen.css!])) : null)}
            onChange={(util) => set(codes, util)}
          />
        ))}
      </div>
      <div className="col-span-5 empty:hidden">
        {(ALL.every((code) => step(code)?.util === step("t")?.util) ? [{ codes: [...ALL], label: "" }] : pairs).map(({ codes, label }) => (
          <OffScale key={label} property={propertyFor(codes)} util={step(codes[0])?.util ?? ""} side={label} theme={theme} onPick={(util) => set(codes, util)} />
        ))}
      </div>
    </div>
  )
}
