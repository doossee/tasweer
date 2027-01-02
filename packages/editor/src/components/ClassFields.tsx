import { Fragment, useContext, useState } from "react"
import { ChevronDown } from "lucide-react"
import { classKey, isToken, propertyOf, splitClass, tokens } from "tasweer/classes"

import { ColorField } from "@/components/ColorField"
import { Field } from "@/components/Field"
import { SpotPad, SpotSign } from "@/components/SpotPad"
import { ListFoot, StepField, StepList } from "@/components/StepField"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import type { Changes, Slot, Theme } from "@/lib/api"
import type { Own } from "@/lib/copies"
import { isApp } from "@/lib/flutter"
import { shapeWords, typeWords } from "@/lib/names"
import type { Look } from "@/lib/preview"
import { addable, conditionLabel, isOfLetters, isTyped, letterStep, listOf, nearestTo, PROPERTIES, propertiesOf, splitKey, stepBy, stepFor, stepsOf, stepsWith, themeFor, type Step } from "@/lib/properties"
import { SHAPE, SkinContext, TYPE } from "@/lib/skin"
import { cn } from "@/lib/utils"

/** The component says one thing of it, and the copy that is looked at another. */
export const KEPT = "своё у копии"
/** The same for a block that goes by a rule with others. */
export const OWN = "своё"
const HERE = "на этом экране"
const ALWAYS = "всегда"

type ControlProps = {
  property: string
  /** The class as it is, without its condition. Empty when there is none. */
  util: string
  /** What the page has while there is no class. */
  shown?: string
  /** The same for a row of icons. */
  faint?: string
  /** The colour on the page now. */
  now?: string
  /** It has just been asked for, so its list is open at once. */
  fresh?: boolean
  /** It is set for wider screens too, so it cannot be taken away for this one alone. */
  kept?: boolean
  /** When it applies, for controls without a label of their own. */
  note?: string
  /** What has it, where there are several such fields: "Карточки". */
  about?: string
  /** What of the whole app stands behind it: the corners of all cards, or a size that has a name. */
  inSkin?: string | null
  theme: Theme
  /** How large the letters are there, for what a design may tell as a share of them. */
  letters?: number
  colors: string[]
  resolveColor(token: string): string
  look?: "field" | "bare"
  onPreview?(look: Look | null): void
  onChange(util: string | null): void
}

/** Picks one step of the design system for one property. */
export function ClassControl({ property, util, shown, faint, now, fresh, kept, note, about, inSkin, theme, letters, colors, resolveColor, look = "field", onPreview, onChange }: ControlProps) {
  const def = PROPERTIES[property]
  const [open, setOpen] = useState(false)
  const openSkin = useContext(SkinContext)
  const label = about ? `${def.label}: ${about}` : def.label
  const title = label + (note ? ` ${note}` : "")
  const paint = (css?: string) => onPreview?.(css && def.css ? Object.fromEntries(def.css.map((name) => [name, css])) : null)
  const show = onPreview && ((step: Step | null) => paint(step?.css))
  /** The page shows it at once, and not only when the code has it. */
  const choose = (util: string) => {
    paint(def.icons?.[util]?.[2])
    onChange(util)
  }
  if (def.color)
    return (
      <ColorField label={def.label} fresh={fresh} title={look === "bare" ? title : undefined} look={look} ink={property === "color"} value={util.replace(/^[a-z]+-/, "")} now={now} shown={shown} kept={kept} colors={colors} isFree={theme.mute} resolveColor={resolveColor} onPreview={onPreview && ((c) => paint(c ? resolveColor(c) : undefined))} onChange={(c) => onChange(c && `${def.color}-${c}`)} />
    )
  if (def.icons)
    return (
      <Segmented aria-label={def.label} value={util || faint || ""} data-faint={(!util && faint) || undefined} className="data-faint:*:data-[state=on]:bg-transparent" onValueChange={choose}>
        {Object.entries(def.icons).map(([value, [Icon, name]]) => (
          <SegmentedItem key={value} value={value} aria-label={name} title={name} className={look === "bare" ? "h-6 px-1.5" : "px-0"}>
            <Icon />
          </SegmentedItem>
        ))}
      </Segmented>
    )
  const steps = stepsOf(property, theme)
  const step = stepBy(property, util, theme)
  if (def.isPad) {
    const faint = step ? null : (steps.find((one) => one.name === shown) ?? null)
    const pick = (chosen: Step | null) => {
      setOpen(false)
      onChange(chosen?.util ?? null)
    }
    const pad = <SpotPad label={title} steps={steps} step={step} faint={faint} kept={kept} onPreview={show} onChange={pick} />
    if (look === "field")
      return (
        <div className="flex items-center gap-2.5">
          {pad}
          <span className={cn("min-w-0 text-xs text-pretty", !step && "text-muted-foreground")}>{step?.name ?? (shown || "—")}</span>
        </div>
      )
    return (
      <Popover
        open={open}
        onOpenChange={(on) => {
          setOpen(on)
          if (!on) paint()
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="gap-1 px-2" aria-label={def.label} title={[title, step?.name ?? shown].filter(Boolean).join(": ")}>
            <SpotSign step={step ?? faint} />
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto">{pad}</PopoverContent>
      </Popover>
    )
  }
  // What a style looks like is changed for the whole app at once, as a colour is.
  const style = util.replace(/^textstyle-/, "")
  const foot =
    isApp && openSkin && property === "typo" ? (
      <ListFoot title={style && `Изменить «${typeWords(style)}» сразу везде`} onLook={() => show?.(null)} onClick={() => openSkin(TYPE + style)}>
        {style ? "Изменить во всём приложении" : "Стили всего приложения"}
      </ListFoot>
    ) : isApp && openSkin && inSkin ? (
      <ListFoot title={`Изменить «${shapeWords(inSkin)}» сразу везде`} onLook={() => show?.(null)} onClick={() => openSkin(SHAPE + inSkin)}>
        Изменить во всём приложении
      </ListFoot>
    ) : undefined
  if (look === "bare")
    return (
      <Popover
        open={open}
        onOpenChange={(on) => {
          setOpen(on)
          if (!on) paint()
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="gap-1 px-2" aria-label={def.label} title={title}>
            {def.icon && <def.icon className="size-3.5 text-muted-foreground" />}
            <span className={cn("max-w-28 truncate", !step && "text-muted-foreground")}>{step?.name ?? (shown || def.label)}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <StepList
          align="start"
          steps={stepsWith(steps, step)}
          now={step}
          kept={kept}
          foot={foot}
          onPreview={show}
          onPick={(chosen) => {
            setOpen(false)
            onChange(chosen?.util ?? null)
          }}
        />
      </Popover>
    )
  return <StepField label={label} title={title} fresh={fresh} step={step} steps={steps} shown={shown} kept={kept} find={isTyped(property, theme) ? (typed) => stepFor(property, typed, theme, step, letters) : isOfLetters(property) ? (typed) => letterStep(property, typed, theme) : undefined} foot={foot} onPreview={show} onChange={onChange} />
}

/** Said under a size that the design system does not have, where the site has one. A press takes the closest one of those it has. */
export function OffScale({ property, util, theme, side, onPick }: { property: string; util: string; theme: Theme; /** Which of several fields it is about. */ side?: string; onPick(util: string): void }) {
  const near = theme.mute ? null : nearestTo(property, stepBy(property, util, theme), theme)
  if (!near) return null
  return (
    <PanelNote data-off="">
      {side ? `${side[0].toUpperCase()}${side.slice(1)}: не из дизайн-системы, ` : "Не из дизайн-системы, "}
      <button type="button" className="rounded-sm underline decoration-border underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onPick(near.util)}>
        ближе всего {near.name}
      </button>
    </PanelNote>
  )
}

type OwnNoteProps = { own: Own; slot: Pick<Slot, "can" | "busy">; /** It is a block of its own, and no copy of a component. */ isBlock?: boolean; /** It is what is changed now, and not what others have. */ isHere?: boolean; className?: string; onReset?(): void }
/** Said where a component is changed that the copy on the screen looks different from: some of the changes are seen on the others only. */
export function OwnNote({ own, slot, isBlock, isHere, className, onReset }: OwnNoteProps) {
  const properties = Object.keys(own)
  if (!properties.length) return null
  return (
    <PanelNote data-own="" className={className}>
      У {isBlock ? "этого блока" : "этой копии"} своё: {listOf(properties, slot)}.{!isHere && " Здесь меняется общее, оно видно на остальных."}{" "}
      {onReset && (
        <button type="button" className="rounded-sm underline decoration-border underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={onReset}>
          {isBlock ? "Сделать как у всех" : "Сделать как в компоненте"}
        </button>
      )}
    </PanelNote>
  )
}

/** For which screens and states of the element its classes are looked at. */
export function WhenSelect({ theme, value, whens = addable(theme), others, usual = HERE, onChange }: { theme: Theme; value: string | null; /** Those that can be chosen, where not all of them can. */ whens?: string[]; /** Conditions that have classes already, with the number of them. */ others?: Map<string, number>; usual?: string; onChange(value: string | null): void }) {
  const list = [...new Set([...whens, ...(others?.keys() ?? [])])]
  return (
    <Select value={value === null ? usual : value || ALWAYS} onValueChange={(v) => onChange(v === usual ? null : v === ALWAYS ? "" : v)}>
      <SelectTrigger look="bare" aria-label="Когда действует" className="shrink-0" />
      <SelectContent>
        <SelectItem value={usual}>{usual}</SelectItem>
        {list
          .filter((c) => c || usual !== ALWAYS)
          .map((c) => (
            <SelectItem key={c} value={c || ALWAYS}>
              {conditionLabel(c, theme) || ALWAYS}
              {others?.has(c) && <span className="text-component"> · {others.get(c)}</span>}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  )
}

type Props = {
  slot: Slot
  theme: Theme
  colors: string[]
  resolveColor(token: string): string
  /** Shown even when there is no class for them yet. */
  always?: string[]
  /** Why a change of one line would not be seen on what is looked at. */
  whyNot?(key: string): string | null
  onPreview?(key: string, look: Look | null): void
  onChange(changes: Changes): void
}

/** The classes of a component's part, one line for each of them with its condition. */
export function ClassFields({ slot, theme, colors, resolveColor, always = [], whyNot, onPreview, onChange }: Props) {
  const [adding, setAdding] = useState<string | null>(null)
  const [when, setWhen] = useState("")

  const rows = new Map<string, string>()
  for (const cls of tokens(slot.classes) as string[]) {
    const { mod, util } = splitClass(cls)
    if (PROPERTIES[propertyOf(util) ?? ""] && conditionLabel(mod, theme) !== null) rows.set(classKey(cls)!, cls)
  }
  for (const property of always) if (!rows.has(`/${property}`)) rows.set(`/${property}`, "")
  if (adding && !rows.has(adding)) rows.set(adding, "")
  const missing = propertiesOf(theme).filter((p) => !rows.has(`${when}/${p}`))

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
          <Fragment key={key}>
            <Field label={def.label} note={stray ? <span className="text-custom">не из дизайн-системы</span> : (whyNot?.(key) ?? conditionLabel(condition, theme))}>
              <ClassControl property={property} util={util} fresh={key === adding} theme={themeFor(theme, property, util, slot)} colors={colors} resolveColor={resolveColor} onPreview={onPreview && ((look) => onPreview(key, look))} onChange={set} />
            </Field>
            <OffScale property={property} util={util} theme={theme} onPick={set} />
          </Fragment>
        )
      })}
      {missing.length > 0 && (
        <div className="flex items-center gap-1">
          <Select key={`${when}${rows.size}`} onValueChange={(p) => setAdding(`${when}/${p}`)}>
            <SelectTrigger aria-label="Добавить свойство" className="flex-1 border-dashed bg-transparent">
              Добавить свойство
            </SelectTrigger>
            <SelectContent>
              {missing.map((p) => (
                <SelectItem key={p} value={p}>
                  {PROPERTIES[p].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <WhenSelect theme={theme} value={when || null} usual={ALWAYS} onChange={(v) => setWhen(v ?? "")} />
        </div>
      )}
    </div>
  )
}
