import { useEffect, useRef, useState } from "react"

import { STAGE, type ComponentInfo } from "@/lib/api"
import { PRESS } from "@/lib/keys"
import { drawnIn, type Cell } from "@/lib/match"
import { propName, valueName } from "@/lib/names"
import { hasOnStage, useStage, type Section } from "@/lib/stage"
import { given } from "@/lib/variants"

export type Look = Record<string, string>

/** Everything the component can look like: each state, variant and size. */
function sections(c: ComponentInfo, look: Look): Section[] {
  const groups = Object.entries(c.cva?.groups ?? {})
  const cell = (group: string, look: Look, value: string, label = value, more = {}): Cell => ({
    id: `${group}|${value}`,
    component: c.key,
    label,
    props: { ...(c.empty && { placeholder: "Подсказка" }), ...given(c.cva, look), ...more },
    children: c.empty ? null : c.name,
    icon: (look.size ?? "").startsWith("icon"),
  })
  // The hover look is shown without a mouse: the same classes, minus the "hover:" condition.
  const hover = [c.cva?.base ?? c.slot, ...groups.map(([g, values]) => values[look[g]])]
    .flatMap((slot) => (slot?.classes ?? "").split(/\s+/))
    .filter((cls) => cls.startsWith("hover:"))
    .map((cls) => cls.slice(6))
    .join(" ")
  const states = [cell("Состояния", look, "обычное")]
  if (hover) states.push(cell("Состояния", look, "наведение", undefined, { className: hover }))
  if (/disabled:/.test((c.cva?.base ?? c.slot)?.classes ?? "")) states.push(cell("Состояния", look, "недоступно", undefined, { disabled: true }))
  return [{ title: "Состояния", cells: states }, ...groups.map(([group, values]) => ({ title: propName(group), cells: Object.keys(values).map((v) => cell(group, { ...look, [group]: v }, v, valueName(v))) }))]
}

/** It gets its look a little after its props. */
const SETTLED = 400
/** Whether every sample has nothing but its caption: a window that is closed, say. */
const isBlank = (doc: Document | null | undefined) => {
  const cells = [...(doc?.querySelectorAll("[data-cell]") ?? [])]
  return cells.length > 0 && cells.every((cell) => drawnIn(cell).length < 2)
}

/** Said in the place of samples that cannot be seen. */
const StageNote = ({ children }: { children: React.ReactNode }) => (
  <p className="absolute inset-0 grid place-items-center bg-card p-8 text-center text-sm text-pretty text-muted-foreground">
    <span className="max-w-sm">{children}</span>
  </p>
)

/** Why a component is not among the samples: its file keeps it to itself, or Next runs it only on a server. */
const missing = ({ name, exported }: ComponentInfo, platform: string) => (!exported ? `${name} нужен только внутри своего файла, ` : platform === "next" ? `${name} работает только на сервере, ` : `${name}: `)

export function ComponentStage({ component, platform, look, onPick, onReady }: { component: ComponentInfo; platform: string; look: Look; onPick(look: Look): void; onReady(): void }) {
  const iframe = useRef<HTMLIFrameElement>(null)
  const { staged, drawn, fault } = useStage(iframe, sections(component, look))
  const ready = staged === "ready"
  useEffect(() => void (ready && onReady()), [ready])
  const [blank, setBlank] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setBlank(ready && isBlank(iframe.current?.contentDocument)), SETTLED)
    return () => clearTimeout(timer)
  }, [ready, drawn, component, look])

  const pick = (e: React.MouseEvent) => {
    const box = iframe.current!.getBoundingClientRect()
    const hit = iframe.current!.contentDocument!.elementsFromPoint(e.clientX - box.left, e.clientY - box.top)
    const [group, value] = hit.find((d) => d.closest("[data-cell]"))?.closest("[data-cell]")?.getAttribute("data-cell")?.split("|") ?? []
    if (group && component.cva?.groups[group]) onPick({ ...look, [group]: value })
  }
  return (
    <div className="absolute inset-0 overflow-hidden rounded-2xl border bg-card">
      <iframe ref={iframe} src={STAGE} data-stage="" title={`Компонент ${component.name}`} className="size-full border-0" />
      <div className="absolute inset-0 mr-4 cursor-pointer" onClick={pick} onWheel={(e) => iframe.current?.contentDocument?.querySelector("[data-scroll]")?.scrollBy(e.deltaX, e.deltaY)} />
      {staged === "coming" && !fault && <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Готовлю компонент…</p>}
      {staged === "coming" && fault && (
        <StageNote>
          {component.name} не открывается: в коде ошибка.
          <span className="mt-2 line-clamp-6 text-xs break-words" title={fault}>
            {fault}
          </span>
        </StageNote>
      )}
      {blank && <StageNote>{component.name} открывается поверх страницы, отдельно от неё его не видно. Откройте его на сайте: {PRESS} по кнопке, которая его показывает.</StageNote>}
      {ready && !hasOnStage(iframe.current, component.key) && <StageNote>{missing(component, platform)}отдельно от страницы его не показать. Откройте страницу, на которой он стоит.</StageNote>}
    </div>
  )
}
