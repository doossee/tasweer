import { useState } from "react"
import { AlignCenter, AlignLeft, AlignRight, ChevronDown, MoveHorizontal } from "lucide-react"

import { Field } from "@/components/Field"
import { PropFields } from "@/components/PropFields"
import { StepField, StepList } from "@/components/StepField"
import { Button } from "@/components/ui/button"
import { PanelSection, PanelTitle } from "@/components/ui/panel"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import type { Prop, Setting } from "@/lib/api"
import { inCode, propName } from "@/lib/names"
import { alignIn, stepsWith, type Step } from "@/lib/properties"
import { itemOf, nameOfThing, settingsOf, type ThingDoing, type Things } from "@/lib/things"
import { cn } from "@/lib/utils"

const SIDES = { left: [AlignLeft, "Слева"], center: [AlignCenter, "По центру"], right: [AlignRight, "Справа"] } as const
const isSide = (p: Prop) => p.kind === "choice" && /align$/i.test(p.name) && p.values!.length > 1 && p.values!.every((v) => String(v) in SIDES)
/** How wide it is, in pixels or with a unit. */
const isWidth = (p: Prop) => (p.kind === "number" || Boolean(p.numbers)) && /width$/i.test(p.name)

const step = (value: number | string): Step => ({ util: String(value), name: String(value), ...(typeof value === "number" && { px: value }) })
const WIDTHS = Array.from({ length: 20 }, (_, i) => step(40 + i * 20))
/** What is typed: a number, or one with its unit where the code takes that too. */
const widthFrom = (typed: string, { numbers }: Prop) => {
  const text = typed.trim().replace(",", ".").replace(/px$/, "").trim()
  if (text && Number(text) >= 0) return step(Number(text))
  return numbers && /^[\d.]+(%|em|rem|vw|ch)$/.test(text) ? step(text) : null
}

type One = { p: Prop; things: Things; index: number; doing: ThingDoing; look: "field" | "bare" }
const givenIn = ({ list }: Things, index: number, { name }: Prop) => list.things[index].props![name] as string | number | undefined

function Side({ p, things, index, doing, look }: One) {
  const item = itemOf(things)
  const given = givenIn(things, index, p)
  const style = item && things.index === index ? getComputedStyle(item) : null
  const seen = style ? alignIn(style.textAlign, style.direction) : ""
  const faint = given ? undefined : (p.fallback as string | null) ?? seen
  return (
    <Segmented aria-label={propName(p.name)} value={given === undefined ? (faint ?? "") : String(given)} data-faint={faint || undefined} className="data-faint:*:data-[state=on]:bg-transparent" onValueChange={(side) => doing.set(index, p.name, side)}>
      {p.values!.map(String).map((side) => {
        const [Icon, name] = SIDES[side as keyof typeof SIDES]
        return (
          <SegmentedItem key={side} value={side} aria-label={name} title={name} className={look === "bare" ? "h-6 px-1.5" : "px-0"}>
            <Icon />
          </SegmentedItem>
        )
      })}
    </Segmented>
  )
}

function Width({ p, things, index, doing, look }: One) {
  const [open, setOpen] = useState(false)
  const item = itemOf(things)
  const label = propName(p.name)
  const given = givenIn(things, index, p)
  const now = given === undefined ? null : step(given)
  const shown = p.name === "width" && item && things.index === index ? String(Math.round(item.getBoundingClientRect().width)) : ""
  const set = (value: string | null) => doing.set(index, p.name, value === null ? null : Number.isNaN(Number(value)) ? value : Number(value))
  if (look === "field") return <StepField label={label} title={inCode(label, p.name, p.note)} step={now} steps={WIDTHS} shown={shown} kept={!p.optional} icon={MoveHorizontal} find={(typed) => widthFrom(typed, p)} onChange={set} />
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1 px-2" aria-label={label} title={label}>
          <MoveHorizontal className="size-3.5 text-muted-foreground" />
          <span className={cn("tabular-nums", !now && "text-muted-foreground")}>{now?.name ?? (shown || label)}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <StepList
        align="start"
        steps={stepsWith(WIDTHS, now)}
        now={now}
        near={Number(shown)}
        kept={!p.optional}
        onPick={(chosen) => {
          setOpen(false)
          set(chosen?.util ?? null)
        }}
      />
    </Popover>
  )
}

/** All that a thing of a list can be told, like a column of a table: the code says it once for the whole of it. */
export function ThingFields({ things, index, doing }: { things: Things; index: number; doing: ThingDoing }) {
  const settings = settingsOf(things, index)
  if (!settings.length) return null
  const one = { things, index, doing, look: "field" as const }
  const own = settings.filter((p) => isSide(p) || isWidth(p)).filter((p) => p.name === "align" || p.name === "width" || p.name in things.list.things[index].props!)
  return (
    <PanelSection data-section="thing">
      <PanelTitle>{nameOfThing(things, index)}</PanelTitle>
      {own.map((p) => (
        <Field key={p.name} label={propName(p.name)} title={inCode(propName(p.name), p.name, p.note)}>
          {isSide(p) ? <Side p={p} {...one} /> : <Width p={p} {...one} />}
        </Field>
      ))}
      <PropFields key={index} el={{ props: things.list.things[index].props! }} props={settings.filter((p) => !own.includes(p))} onChange={(name, value: Setting) => doing.set(index, name, value)} />
    </PanelSection>
  )
}

/** The two that are changed most often, with nothing but their values. */
export function ThingQuick({ things, index, doing }: { things: Things; index: number; doing: ThingDoing }) {
  const settings = settingsOf(things, index)
  const one = { things, index, doing, look: "bare" as const }
  const side = settings.find((p) => p.name === "align" && isSide(p))
  const width = settings.find((p) => p.name === "width" && isWidth(p))
  return (
    <>
      {side && <Side p={side} {...one} />}
      {width && <Width p={width} {...one} />}
    </>
  )
}
