import { useEffect, useState, type RefObject } from "react"

import { STAGE, type ComponentInfo, type Model } from "@/lib/api"
import { complaintIn } from "@/lib/complaints"
import { addressIn, useReturn } from "@/lib/frame"
import { isStaged } from "@/lib/kinds"
import type { Cell } from "@/lib/match"
import { propName, valueName } from "@/lib/names"
import { fillOf, given } from "@/lib/variants"

/** What a component is told to look like, by its variants. */
export type Look = Record<string, string>
type Sample = Cell & { look: Look }
export type Section<One = Sample> = { title: string; cells: One[] }

/** What tells a component of a state that it is in, and not of what it is. */
const STATES = ["disabled", "loading", "readOnly", "checked", "expanded"]
/** The order of what a component shows is none of its looks. */
const ORDER = /^(asc|desc)$/
/** What puts on the screen a thing that would wait there for a press. */
const OPENS = /^(is)?(open|opened|visible|shown|show)$/i
const cellOf = (c: ComponentInfo, group: string, value: string, look: Look, label = valueName(value), more: object = {}): Sample => ({
  id: `${group}|${value}`,
  component: c.key,
  label,
  look,
  props: { ...(c.empty && { placeholder: "Подсказка" }), ...given(c.cva, look), ...more },
  more: fillOf(c),
  children: c.empty ? null : c.name,
  icon: (look.size ?? "").startsWith("icon"),
})
/** One sample without a caption: a window lies over the page, and there is room for one there. */
export const loneCell = (c: ComponentInfo, look: Look) => cellOf(c, "Состояния", "обычное", look, "")
export const openingOf = ({ props }: ComponentInfo): Record<string, true> => {
  const names = props.flatMap(({ name, kind }) => (kind === "flag" && OPENS.test(name) ? [name] : []))
  return Object.fromEntries((names.length ? names : ["open"]).map((name) => [name, true]))
}
/** Everything the component can look like: each state, variant and size. */
export function sectionsOf(c: ComponentInfo, look: Look): Section[] {
  const groups = Object.entries(c.cva?.groups ?? {}).filter(([, values]) => !Object.keys(values).every((value) => ORDER.test(value)))
  const cell = (group: string, value: string, look: Look, label?: string, more?: object) => cellOf(c, group, value, look, label, more)
  const own = [c.cva?.base ?? c.slot, ...groups.map(([group, values]) => values[look[group]])].flatMap((slot) => (slot?.classes ?? "").split(/\s+/))
  // The hover look is shown without a mouse: the same classes, minus the "hover:" condition.
  const hover = own.flatMap((cls) => (cls.startsWith("hover:") ? cls.slice(6) : [])).join(" ")
  const states = [
    cell("Состояния", "обычное", look, "Обычное"),
    ...(hover ? [cell("Состояния", "наведение", look, "Под мышкой", { className: hover })] : []),
    ...STATES.filter((name) => c.props.some((prop) => prop.name === name && prop.kind === "flag") || (name === "disabled" && own.some((cls) => cls.startsWith("disabled:")))).map((name) => cell("Состояния", name, look, propName(name), { [name]: true })),
  ]
  // The usual look alone is among the variants already.
  return [...(states.length > 1 || !groups.length ? [{ title: "Состояния", cells: states }] : []), ...groups.map(([group, values]) => ({ title: propName(group), cells: Object.keys(values).map((value) => cell(group, value, { ...look, [group]: value })) }))]
}

/** Whether a component can be looked at apart from what is around it on a page. One that is put together of others in the project can where the page makes the samples itself, and where nothing else happens because of that. */
export const standsApart = (model: Model, key: string | null | undefined) => isStaged(model, key) || (model.platform === "vite" && Boolean(key && model.components[key]?.still))

/** Whether there is anything to compare. */
export const hasLooks = (c: ComponentInfo) => sectionsOf(c, c.cva?.defaults ?? {}).flatMap(({ cells }) => cells).length > 1

type StageWindow = Window & { tasweerStage?: { ready?: boolean; shown?: string; drawn?: number; components?: Record<string, unknown>; render(spec: { sections: Section<Cell>[] }): void } }
/** "none": the server has said in the frame why it cannot show any. */
export type Staged = "coming" | "ready" | "none"

/** Whether a frame that is ready has this component. One that works only on a server is left out. */
export const hasOnStage = (frame: HTMLIFrameElement | null, key: string) => {
  const all = (frame?.contentWindow as StageWindow | null | undefined)?.tasweerStage?.components
  return !all || key in all
}

/** Keeps a frame with components showing what it should. The frame is the app itself, so it may start again at any time. `fault` is what is wrong with the code when it does not. */
export function useStage(frame: RefObject<HTMLIFrameElement | null>, sections: Section<Cell>[], on = true): { staged: Staged; drawn: number; fault: string | null } {
  const [staged, setStaged] = useState<Staged>("coming")
  const [fault, setFault] = useState<string | null>(null)
  const [drawn, setDrawn] = useState(0)
  const spec = JSON.stringify(sections)
  useReturn(frame, () => STAGE)
  useEffect(() => {
    if (!on) return
    const look = () => {
      const at = frame.current && addressIn(frame.current) ? (frame.current.contentWindow as StageWindow) : null
      const stage = at?.tasweerStage
      setStaged(stage?.ready ? "ready" : at?.document.body?.dataset.tasweerNote === undefined ? "coming" : "none")
      setDrawn(stage?.drawn ?? 0)
      setFault((at && !stage?.ready && complaintIn(at.document)?.message) || null)
      if (stage?.ready && stage.shown !== spec) {
        stage.shown = spec
        stage.render({ sections: JSON.parse(spec) })
      }
      // Its router has left for another address, and there it has started as the site.
      if (at && !stage && at.document.readyState === "complete" && at.location.href !== "about:blank" && at.location.pathname !== new URL(STAGE, location.href).pathname) at.location.replace(STAGE)
    }
    look()
    const timer = setInterval(look, 60)
    return () => clearInterval(timer)
  }, [spec, on])
  return { staged, drawn, fault }
}
