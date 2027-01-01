import { Fragment, useContext, useState, type ReactNode } from "react"
import { ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine, Maximize2, Minimize2, Plus, SwatchBook, UnfoldHorizontal, UnfoldVertical, type LucideIcon } from "lucide-react"
import { propertyOf, splitClass, tokens } from "tasweer/classes"

import { ClassControl, KEPT, OffScale, OWN, OwnNote, WhenSelect } from "@/components/ClassFields"
import { Field } from "@/components/Field"
import { StepField } from "@/components/StepField"
import { Button } from "@/components/ui/button"
import { PanelNote, PanelTitle } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { Changes, Slot, Theme } from "@/lib/api"
import { isKept, type Own } from "@/lib/copies"
import { OF_PHONE } from "@/lib/fonts"
import type { Look } from "@/lib/preview"
import { acting, chainTo, conditionFor, conditionLabel, given, GROUPS, iconNow, limitOf, listOf, paintNow, PROPERTIES, propertiesOf, shownNow, stepBy, stepFor, stepsOf, themeFor, unitIn, variesNow, worksOn, type Acting, type Group } from "@/lib/properties"
import { ALL, codesOf, decidesOn, isBox, sideChanges, type Box, type Side } from "@/lib/sides"
import { FONT, SkinContext } from "@/lib/skin"
import { cn } from "@/lib/utils"
import { isElsewhere, variesIn } from "@/lib/ways"

const SPACE = ["p", "m"] as const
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

/** What differs from one selected element to another. */
const MIXED = "разные"

/** Words inside a line have no size of their own. */
const sizeOf = ({ width, height }: CSSStyleDeclaration) => {
  const sides = [width, height].map(Number.parseFloat)
  return sides.some(Number.isNaN) ? null : sides.map(Math.round).join(" × ")
}

export type Given = Pick<Slot, "target" | "picked"> & { changes: Changes }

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
  /** The same for each of several blocks: where nobody sets a thing, they may still differ in it. */
  styles?: CSSStyleDeclaration[]
  /** Properties that an element of this kind is opened for. They are there even when nothing is set. */
  usual: string[]
  /** Limits the list, e.g. to placement for a copy of a component. */
  only?: string[]
  /** The states that it can have another look in, where that is all to choose from. */
  whens?: string[]
  /** Which corners of the whole app an element with these classes has: see `shapeOf`. */
  shapeOf?(classes: string): string | null
  /** The font of its words, where they are those of an app. One without a name is that of the phone. */
  font?: string
  /** What it has of its own is that of a block among others like it, and not of a copy of a component. */
  isBlock?: boolean
  onPreview(look: Look | null): void
  onChange(given: Given[]): void
  /** Claude is asked for what comes from somewhere else in the code. */
  onAsk(text: string): void
  /** Goes to the copy of the component, where it is told what the code of the component only asks for. */
  onCopy?: (() => void) | null
  /** Has the copy of the component look like the others again, where it says a part of this look itself. */
  onReset?(): void
}

/** The look of an element, property by property, in groups. What is set stands there, and the rest is one press away. */
export function StyleFields({ title, slots, theme, colors, resolveColor, width, style, styles = [], usual, only, whens, shapeOf, font, isBlock, onPreview, onChange, onAsk, onCopy, onReset }: Props) {
  /** Null is the usual view: what works on this screen. Otherwise only what is given for one condition. */
  const [when, setWhen] = useState<string | null>(null)
  const [adding, setAdding] = useState<string[]>([])
  const look = (condition: string | null) => {
    setWhen(condition)
    setAdding([])
  }
  const allowed = (property: string) => decidesOn(only, property)
  const find: Find = (classes, ...properties) => (when === null ? acting(classes, properties, width, theme) : given(classes, properties, when))
  const first = (...properties: string[]) => find(slots[0].classes, ...properties)
  const some = (...properties: string[]) => slots.some((slot) => find(slot.classes, ...properties))
  const mixed = (...properties: string[]) => slots.some((slot) => (find(slot.classes, ...properties)?.util ?? "") !== (first(...properties)?.util ?? ""))
  /** Where a change goes may be another place in each of them. */
  const give = (make: (classes: string) => Changes) => onChange(slots.map(({ target, picked, classes }) => ({ target, picked, changes: make(classes) })))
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
    if (mod && propertyOf(util) && (whens ? whens.includes(mod) : conditionLabel(mod, theme) !== null)) others.set(mod, (others.get(mod) ?? 0) + 1)
  }

  const isBusy = (property: string) => slots.some((slot) => slot.busy?.includes(property))
  // The code may decide about one side of a box, and leave the others to the person.
  const elsewhere = (property: string) => when === null && (slots.some((slot) => isElsewhere(slot, property)) || (isBox(property) ? ALL.every((side) => isBusy(property + side)) : isBusy(property)))
  /** One line says of a whole frame that the code decides about it. */
  const isSaid = (property: string) => /^border([TRBL]|Color)$/.test(property) && elsewhere(property) && elsewhere("borderWidth")
  const varied = listOf(slots.flatMap(variesIn), slots[0])
  const own: Own = Object.assign({}, ...slots.map((slot) => slot.own))
  const kept = isBlock ? OWN : KEPT
  const isAsked = (property: string) => slots.every((slot) => slot.busy?.includes(property) && slot.asks?.[property])

  const row = (property: string): ReactNode => {
    const def = PROPERTIES[property]
    if (elsewhere(property))
      return (
        <Field key={property} label={def.label}>
          <Elsewhere isAsked={isAsked(property)} about={listOf([property], slots[0])} onAsk={onAsk} onCopy={onCopy} />
        </Field>
      )
    const differ = mixed(property) || (when === null && !some(property) && variesNow(property, styles, themeFor(theme, property, undefined, slots[0])))
    const at = differ ? null : first(property)
    const note = differ && def.icons ? MIXED : when === null && at?.condition ? conditionLabel(at.condition, theme) : null
    const set = (util: string | null) => {
      setAdding((list) => list.filter((p) => p !== property))
      give((classes) => put(property, classes, util))
    }
    const faint = !at && !differ ? iconNow(property, style) : undefined
    const own = themeFor(theme, property, at?.util, slots[0])
    /** The page shows here what the copy says itself, and not what the component has. */
    const keeps = slots.some((slot) => isKept(slot.own, property))
    return (
      <Fragment key={property}>
        <Field label={def.label} note={note}>
          <ClassControl
            property={property}
            util={at?.util ?? ""}
            fresh={adding.includes(property)}
            kept={slots.some(({ classes }) => (find(classes, property)?.condition ?? placeOf(classes, property)) !== placeOf(classes, property))}
            faint={faint}
            shown={differ ? MIXED : keeps ? kept : when === null ? shownNow(property, style, own) : undefined}
            theme={own}
            inSkin={property === "radius" && !differ ? shapeOf?.(slots[0].classes) : null}
            letters={stepBy("fontSize", first("fontSize")?.util ?? "", theme)?.px ?? (Number.parseFloat(style?.fontSize ?? "") || undefined)}
            colors={colors}
            resolveColor={resolveColor}
            now={def.color && style && !differ && !keeps && (when === null || !at) ? paintNow(property, style) : undefined}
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
  /** What has a colour but no letters is a drawing. */
  const groupOf = (property: string) => (property === "color" && only && !only.includes("fontSize") ? "look" : PROPERTIES[property].group)
  const parts = (Object.keys(GROUPS) as Group[]).map((name) => {
    const all = (name === "space" ? [...SPACE] : propertiesOf(theme).filter((p) => groupOf(p) === name)).filter((p) => allowed(p) && !isSaid(p))
    const visible = all.filter((p) => some(...(isBox(p) ? codesOf(p) : [p])) || (when === null && (isBox(p) || usual.includes(p))) || adding.includes(p) || (!isBox(p) && elsewhere(p)))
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
      {name === "text" && font !== undefined && <FontField name={font} />}
      {visible.map((p) => (isBox(p) && !elsewhere(p) ? <SpaceFields key={p} box={p} slots={slots} theme={theme} style={when === null ? style : null} styles={when === null ? styles : []} fresh={adding.includes(p)} saidOwn={kept} find={find} placeOf={placeOf} onPreview={onPreview} give={give} onAsk={onAsk} onCopy={onCopy} /> : row(p)))}
    </section>
  )

  /** What cannot be seen on this screen as it is, but is there. */
  const hidden = [...others].filter(([c]) => !worksOn(c, width, theme))
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <PanelTitle>{title}</PanelTitle>
        {!theme.plain && <WhenSelect theme={theme} value={when} whens={whens} usual={whens && !limitOf(width, theme) ? "обычный вид" : undefined} others={others} onChange={look} />}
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
      {varied && (
        <PanelNote data-varied="" className="-mt-1">
          От состояния зависит: {varied}. Изменится то, что сейчас на экране.
        </PanelNote>
      )}
      <OwnNote own={own} slot={slots[0]} isBlock={isBlock} className="-mt-1" onReset={onReset} />
      {limit && <PanelNote className="-mt-1">Правки коснутся только экранов до {Math.round(limit[1])} px.</PanelNote>}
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

/** The font of some words belongs to many others too, and is chosen for all of them at once. */
function FontField({ name }: { name: string }) {
  const openSkin = useContext(SkinContext)
  return (
    <Field label="Название">
      <button type="button" title="Этот шрифт меняется сразу во всём приложении" className="flex h-8 w-full min-w-0 items-center gap-2 rounded-lg border bg-input px-2.5 text-left text-sm outline-none hover:bg-accent focus-visible:border-ring" onClick={() => openSkin?.(FONT + name)}>
        <span className="min-w-0 flex-1 truncate">{name || OF_PHONE}</span>
        <SwatchBook className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
    </Field>
  )
}

/** Stands in the place of a field when there is nothing to change here: the code decides it, or each copy of the component. `Icon` is for one that has no room for more. */
function Elsewhere({ isAsked, about, Icon, onAsk, onCopy }: { isAsked: boolean; about: string; Icon?: LucideIcon } & Pick<Props, "onAsk" | "onCopy">) {
  const toCopy = isAsked && onCopy
  const [who, title] = toCopy ? ["копия", "Это задаётся у каждой копии отдельно. Нажмите, чтобы выбрать эту копию и поменять у неё"] : ["код", "Это приходит из другого места кода. Нажмите, чтобы поручить Claude"]
  return (
    <Button variant="ghost" size="sm" className={cn("px-2", Icon ? "h-8 justify-start gap-1.5" : "-ml-2", toCopy ? "text-component" : "text-muted-foreground")} aria-label={Icon && `${about}: задаёт ${who}`} title={title} onClick={toCopy || (() => onAsk(`Измени ${about}: `))}>
      {Icon && <Icon className="size-3.5" />}
      {Icon ? who : `Задаёт ${who}`}
    </Button>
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
  styles: CSSStyleDeclaration[]
  /** It has just been asked for. */
  fresh: boolean
  /** What stands there for a size that is only that of this one. */
  saidOwn: string
  find: Find
  placeOf: PlaceOf
  onPreview(look: Look | null): void
  give(make: (classes: string) => Changes): void
} & Pick<Props, "onAsk" | "onCopy">

/** Room inside or outside of a block: by pairs of sides, or each side by itself. */
function SpaceFields({ box, slots, theme, style, styles, fresh, saidOwn, find, placeOf, onPreview, give, onAsk, onCopy }: SpaceProps) {
  const css = box === "p" ? "padding" : "margin"
  const sidesOf = (classes: string) => Object.fromEntries(ALL.map((code) => [code, find(classes, ...chainTo(box + code))])) as Record<Side, Acting | null>
  const stepOf = (at: Acting | null) => at && stepBy(at.property, at.util, theme)
  const all = slots.map((slot) => sidesOf(slot.classes))
  const mixed = (code: Side) => all.some((at) => stepOf(at[code])?.name !== stepOf(all[0][code])?.name) || (!stepOf(all[0][code]) && new Set(styles.map((one) => now(code, one))).size > 1)
  const step = (code: Side) => (mixed(code) ? null : stepOf(all[0][code]))
  const themeOf = (code: Side, property = box + code) => themeFor(theme, property, all[0][code]?.util, slots[0])
  const now = (code: Side, its = style) => (its ? String(Math.round((Number.parseFloat(its[`${css}${CSS[code]}` as "color"]) || 0) / unitIn(themeOf(code), its))) : "")
  const isTaken = (code: Side) => slots.some((slot) => slot.taken?.includes(box + code))
  /** The code decides about this side, or each copy of the component. */
  const isBusy = (code: Side) => slots.some((slot) => slot.busy?.includes(box + code))
  const isAsked = (code: Side) => slots.every((slot) => slot.busy?.includes(box + code) && slot.asks?.[box + code])
  const keeps = (code: Side) => slots.some((slot) => isKept(slot.own, box + code))
  /** Why there is no size to show. These fields are too narrow for words. */
  const whyNot = (code: Side) => (mixed(code) ? MIXED : !step(code) && keeps(code) ? saidOwn : null)
  /** Two sides that nothing here sets may differ by themselves. */
  const differ = (one: Side, other: Side) => !isTaken(one) && !isTaken(other) && (isBusy(one) !== isBusy(other) || mixed(one) !== mixed(other) || step(one)?.name !== step(other)?.name || (!step(one) && !mixed(one) && !mixed(other) && now(one) !== now(other)))
  const uneven = differ("l", "r") || differ("t", "b")
  const [open, setOpen] = useState(false)
  const apart = open || uneven

  /** The sides that a field is about, those first that can be seen. */
  const pairs = (apart ? EDGES.map(([code, label, Icon]) => ({ codes: [code] as Side[], label, Icon })) : PAIRS).flatMap(({ codes, ...pair }) => (codes.every(isTaken) ? [] : { ...pair, codes: codes.toSorted((a, b) => Number(isTaken(a)) - Number(isTaken(b))) }))
  const propertyFor = (codes: Side[]) => box + (codes.length > 1 ? (codes[0] === "l" || codes[0] === "r" ? "x" : "y") : codes[0])
  const placed = (classes: string, codes: Side[]) => placeOf(classes, ...new Set(codes.flatMap((code) => chainTo(box + code))))
  const set = (codes: Side[], util: string | null) => give((classes) => sideChanges({ box, codes }, classes, placed(classes, codes), util))

  return (
    <div data-field={NAMES[box]} className="grid grid-cols-5 items-start gap-2">
      <span className="col-span-2 flex h-8 items-center justify-between gap-1 text-xs text-subtle">
        {box === "p" ? "Внутри" : "Снаружи"}
        <Button variant="ghost" size="icon-sm" className="text-muted-foreground" disabled={uneven} aria-label={apart ? "Вместе по сторонам" : "Каждая сторона отдельно"} title={apart ? "Вместе по сторонам" : "Каждая сторона отдельно"} aria-pressed={apart} onClick={() => setOpen(!apart)}>
          {apart ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
        </Button>
      </span>
      <div className="col-span-3 grid min-w-0 grid-cols-2 gap-1.5">
        {pairs.map(({ codes, label, Icon }, i) => isBusy(codes[0]) ? (
          <Elsewhere key={propertyFor(codes)} isAsked={isAsked(codes[0])} about={`${NAMES[box].toLowerCase()} ${label}`} Icon={Icon} onAsk={onAsk} onCopy={onCopy} />
        ) : (
          <StepField
            key={propertyFor(codes)}
            label={`${NAMES[box]} ${label}`}
            title={[`${NAMES[box]} ${label}`, whyNot(codes[0])].filter(Boolean).join(": ")}
            icon={Icon}
            focus={fresh && i === 0}
            step={step(codes[0])}
            steps={stepsOf(propertyFor(codes), themeOf(codes[0], propertyFor(codes)))}
            shown={whyNot(codes[0]) ? "" : now(codes[0])}
            kept={slots.some(({ classes }) => codes.some((code) => (find(classes, ...chainTo(box + code))?.condition ?? placed(classes, codes)) !== placed(classes, codes)))}
            find={(typed) => stepFor(propertyFor(codes), typed, themeOf(codes[0], propertyFor(codes)))}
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
