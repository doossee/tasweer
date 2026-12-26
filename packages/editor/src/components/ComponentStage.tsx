import { useEffect, useRef, useState } from "react"

import { STAGE, type ComponentInfo } from "@/lib/api"
import type { Cell, StageWindow } from "@/lib/match"

export type Look = Record<string, string>

/** Everything the component can look like: each state, variant and size. */
function sections(c: ComponentInfo, look: Look): { title: string; cells: Cell[] }[] {
  const groups = Object.entries(c.cva?.groups ?? {})
  const cell = (title: string, props: Record<string, unknown>, label: string): Cell => ({
    id: `${title}|${label}`,
    component: c.key,
    label,
    props: c.empty ? { placeholder: "Подсказка", ...props } : props,
    children: c.empty ? null : c.name,
    icon: String(props.size ?? "").startsWith("icon"),
  })
  // The hover look is shown without a mouse: the same classes, minus the "hover:" condition.
  const hover = [c.cva?.base ?? c.slot, ...groups.map(([g, values]) => values[look[g]])]
    .flatMap((slot) => (slot?.classes ?? "").split(/\s+/))
    .filter((cls) => cls.startsWith("hover:"))
    .map((cls) => cls.slice(6))
    .join(" ")
  const states = [cell("Состояния", look, "обычное")]
  if (hover) states.push(cell("Состояния", { ...look, className: hover }, "наведение"))
  if (/disabled:/.test((c.cva?.base ?? c.slot)?.classes ?? "")) states.push(cell("Состояния", { ...look, disabled: true }, "недоступно"))
  return [{ title: "Состояния", cells: states }, ...groups.map(([group, values]) => ({ title: group, cells: Object.keys(values).map((v) => cell(group, { ...look, [group]: v }, v)) }))]
}

export function ComponentStage({ component, look, onPick }: { component: ComponentInfo; look: Look; onPick(look: Look): void }) {
  const iframe = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const spec = JSON.stringify(sections(component, look))

  useEffect(() => {
    const timer = setInterval(() => {
      if (!(iframe.current?.contentWindow as StageWindow | null)?.tasweerStage?.ready) return
      clearInterval(timer)
      setReady(true)
    }, 50)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (ready) (iframe.current!.contentWindow as StageWindow).tasweerStage!.render({ sections: JSON.parse(spec) })
  }, [ready, spec])

  const pick = (e: React.MouseEvent) => {
    const box = iframe.current!.getBoundingClientRect()
    const hit = iframe.current!.contentDocument!.elementsFromPoint(e.clientX - box.left, e.clientY - box.top)
    const [group, value] = hit.find((d) => d.closest("[data-cell]"))?.closest("[data-cell]")?.getAttribute("data-cell")?.split("|") ?? []
    if (group && component.cva?.groups[group]) onPick({ ...look, [group]: value })
  }
  return (
    <div className="absolute inset-0 overflow-hidden rounded-2xl border bg-card">
      <iframe ref={iframe} src={STAGE} data-stage="" title={`Компонент ${component.name}`} className="size-full border-0" />
      <div className="absolute inset-0 mr-4 cursor-pointer" onClick={pick} />
    </div>
  )
}
