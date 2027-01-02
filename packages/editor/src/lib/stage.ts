import { useEffect, useState, type RefObject } from "react"

import { STAGE, type ComponentInfo, type Model } from "@/lib/api"
import { complaintIn } from "@/lib/complaints"
import { addressIn, useReturn } from "@/lib/frame"
import { isFlutter } from "@/lib/flutter"
import { isStaged } from "@/lib/kinds"
import type { Cell } from "@/lib/match"
import { propName, valueName } from "@/lib/names"
import type { Lack } from "@/lib/samples"
import { fillOf, given } from "@/lib/variants"

/** What a component is told to look like, by its variants. */
export type Look = Record<string, string>
type Sample = Cell & { look: Look }
export type Section<One = Sample> = { title: string; cells: One[] }

/** What a component is at different times, and not what it has been chosen to be. */
export const STATE = "Состояния"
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
export const loneCell = (c: ComponentInfo, look: Look) => cellOf(c, STATE, "обычное", look, "")
export const openingOf = ({ props }: ComponentInfo): Record<string, true> => {
  const names = props.flatMap(({ name, kind }) => (kind === "flag" && OPENS.test(name) ? [name] : []))
  return Object.fromEntries((names.length ? names : ["open"]).map((name) => [name, true]))
}
/** So many switches are worth a sample each. */
const MANY = 8
/** What a widget looks like is told by its settings alone: by each switch that is turned, by each of its choices, and by the ways to make it. */
function looksOfWidget(c: ComponentInfo, look: Look): Section[] {
  const flags = c.props.filter(({ kind, name }) => kind === "flag" && name !== "key").slice(0, MANY)
  /** Nobody has turned any of them: a copy that the samples are like may be the one that is chosen just now. */
  const rest = Object.fromEntries(flags.flatMap(({ name, fallback }) => (typeof fallback === "boolean" ? [[name, fallback]] : [])))
  const cell = (group: string, value: string, label: string, more: { look?: Look; props?: object; way?: string } = {}): Sample => {
    const now = more.look ?? look
    return { id: `${group}|${value}`, component: c.key, label, look: now, props: { ...rest, ...now, ...more.props }, ...(more.way !== undefined && { way: more.way }), children: null }
  }
  const states = [
    cell(STATE, "обычное", "Обычное"),
    ...(c.off ? [cell(STATE, "disabled", propName("disabled"), { props: { [c.off]: null } })] : []),
    ...flags.map(({ name, fallback }) => cell(STATE, name, fallback === true ? `${propName(name)}: нет` : propName(name), { props: { [name]: fallback !== true } })),
  ]
  const choices = Object.entries(c.cva?.groups ?? {}).map(([group, values]) => ({ title: propName(group), cells: Object.keys(values).map((value) => cell(group, value, valueName(value), { look: { ...look, [group]: value } })) }))
  const ways = c.ways ? [{ title: "Готовые варианты", cells: c.ways.map((way) => cell("way", way, way ? valueName(way) : "Обычный", { way })) }] : []
  return [...(states.length > 1 || !(choices.length || ways.length) ? [{ title: STATE, cells: states }] : []), ...ways, ...choices]
}
const isWidget = ({ file }: ComponentInfo) => file.endsWith(".dart")

/** Everything the component can look like: each state, variant and size. */
export function sectionsOf(c: ComponentInfo, look: Look): Section[] {
  if (isWidget(c)) return looksOfWidget(c, look)
  const groups = Object.entries(c.cva?.groups ?? {}).filter(([, values]) => !Object.keys(values).every((value) => ORDER.test(value)))
  const cell = (group: string, value: string, look: Look, label?: string, more?: object) => cellOf(c, group, value, look, label, more)
  const own = [c.cva?.base ?? c.slot, ...groups.map(([group, values]) => values[look[group]])].flatMap((slot) => (slot?.classes ?? "").split(/\s+/))
  // The hover look is shown without a mouse: the same classes, minus the "hover:" condition.
  const hover = own.flatMap((cls) => (cls.startsWith("hover:") ? cls.slice(6) : [])).join(" ")
  const states = [
    cell(STATE, "обычное", look, "Обычное"),
    ...(hover ? [cell(STATE, "наведение", look, "Под мышкой", { className: hover })] : []),
    ...STATES.filter((name) => c.props.some((prop) => prop.name === name && prop.kind === "flag") || (name === "disabled" && own.some((cls) => cls.startsWith("disabled:")))).map((name) => cell(STATE, name, look, propName(name), { [name]: true })),
  ]
  // The usual look alone is among the variants already.
  return [...(states.length > 1 || !groups.length ? [{ title: STATE, cells: states }] : []), ...groups.map(([group, values]) => ({ title: propName(group), cells: Object.keys(values).map((value) => cell(group, value, { ...look, [group]: value })) }))]
}

/** Whether the page makes the samples of a component itself. */
export const makesSamples = (model: Model) => model.platform === "vite" || isFlutter(model)
/** Whether a component can be looked at apart from what is around it on a page. One that is put together of others in the project can where the page makes the samples itself, and where nothing else happens because of that. */
export const standsApart = (model: Model, key: string | null | undefined) => isStaged(model, key) || (makesSamples(model) && Boolean(key && model.components[key]?.still))

/** What to do about a component of an app that is not on the screen, and is not shown by itself either. One that does something as soon as it is there would do it with data that nobody has. */
export const whereToSee = ({ name, exported, page, kind, usages }: ComponentInfo) =>
  exported && !page && kind !== "single" ? `${name} сам загружает данные или открывает другие экраны, поэтому отдельно не показан${usages.length ? ". Откройте в приложении экран, на котором он стоит" : ""}` : `Откройте в приложении экран, на котором стоит ${name}`
/** The same for one that has been tried, with nothing to be seen of it. */
export const lackOnScreen = ({ name, usages }: ComponentInfo, lack: Lack) =>
  `${lack === "data" ? `Отдельно ${name} не показать: ему нужны данные экрана или блок, внутри которого он стоит.` : `Сам по себе ${name} ничего не показывает: он открывается поверх экрана или ждёт его данных.`}${usages.length ? " Откройте в приложении экран с ним." : ""}`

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
