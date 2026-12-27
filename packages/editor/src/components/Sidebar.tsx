import { useState, type ReactNode } from "react"
import { ChevronDown, ChevronRight, Ellipsis, LoaderCircle, Maximize2, Minimize2, PanelLeft, Plus } from "lucide-react"

import { StatusDot } from "@/components/StatusDot"
import { Button } from "@/components/ui/button"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import type { Session } from "@/lib/api"
import { cn } from "@/lib/utils"
import { plural, STATUS, when } from "@/lib/words"

export type SidebarProject = {
  root: string
  name: string
  /** What the project is doing, in words for a tooltip. */
  note: string
  tone: "on" | "busy" | "bad" | "off"
  sessions: Session[]
  /** The set of edits that is open in it. */
  session: string | null
}

type Props = {
  projects: SidebarProject[]
  /** Root of the project on screen. */
  active: string | null
  /** Window buttons of the Mac stand in the corner. */
  lights?: boolean
  /** Takes about half of the window and says more about each set of edits. */
  grown: boolean
  /** The active area of the window. */
  on: boolean
  onOpen(root: string, target?: { id?: string; fresh?: boolean }): void
  onMenu?(root: string): void
  /** Shown instead of the menu where there is no system one. */
  menu?(project: SidebarProject): ReactNode
  onHide(): void
  onGrow(): void
  /** The way to add a project. */
  add: ReactNode
  /** What stands at the bottom. */
  children?: ReactNode
}

const FEW = 6
const MANY = 20

function SessionLine({ session: s, current, grown, onOpen }: { session: Session; current: boolean; grown: boolean; onOpen(): void }) {
  return (
    <RowButton data-session={s.id} className="pr-2 pl-2.5" aria-selected={current} title={`${s.name} · ${STATUS[s.status].label}`} onClick={onOpen}>
      <span className="flex size-4 shrink-0 items-center justify-center">{s.working ? <LoaderCircle className="animate-spin text-component" /> : <StatusDot status={s.status} />}</span>
      <span className="flex-1 truncate">{s.name}</span>
      {grown ? (
        <>
          <span className="w-24 truncate text-xs text-muted-foreground">{s.working ? "Claude работает" : STATUS[s.status].label}</span>
          <span className="w-18 truncate text-xs text-muted-foreground tabular-nums">{s.edits > 0 && plural(s.edits, "правка", "правки", "правок")}</span>
          <span className="w-32 truncate text-right text-xs text-muted-foreground tabular-nums">{when(s.updated)}</span>
        </>
      ) : (
        s.edits > 0 && <span className="text-xs text-muted-foreground tabular-nums">{s.edits}</span>
      )}
    </RowButton>
  )
}

function ProjectGroup({ project, active, grown, onOpen, onMenu, menu }: { project: SidebarProject; active: boolean; grown: boolean } & Pick<Props, "onOpen" | "onMenu" | "menu">) {
  const { root, name, sessions } = project
  const [closed, setClosed] = useState(false)
  const [all, setAll] = useState(false)
  // The open one is always in sight.
  const shown = all ? sessions : sessions.filter((s, i) => i < (grown ? MANY : FEW) || s.id === project.session)
  return (
    <section data-project={name}>
      <div className="group flex h-8 items-center gap-0.5 pr-0.5" onContextMenu={onMenu && (() => onMenu(root))}>
        <RowButton size="text" className={cn("h-7 min-w-0 flex-1 gap-1.5 px-1.5 text-xs font-medium", active ? "text-foreground" : "text-muted-foreground")} title={`${project.note} · ${root}`} onClick={() => (active || sessions.length ? setClosed(!closed) : onOpen(root))}>
          <span className="truncate">{name}</span>
          {project.tone === "busy" && <LoaderCircle className="animate-spin" />}
          {project.tone === "bad" && <i className="size-1.5 shrink-0 rounded-full bg-destructive" />}
          {(active || sessions.length > 0) && (closed ? <ChevronRight className="opacity-60" /> : <ChevronDown className="opacity-0 group-hover:opacity-60" />)}
        </RowButton>
        {onMenu && (
          <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Действия с ${name}`} title="Действия" onClick={() => onMenu(root)}>
            <Ellipsis />
          </Button>
        )}
        {menu?.(project)}
        <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Новый набор в ${name}`} title="Новый набор правок" onClick={() => onOpen(root, { fresh: true })}>
          <Plus />
        </Button>
      </div>
      {!closed && (
        <>
          {shown.map((s) => (
            <SessionLine key={s.id} session={s} current={active && s.id === project.session} grown={grown} onOpen={() => onOpen(root, { id: s.id })} />
          ))}
          {active && !project.session && (
            <RowButton className="pr-2 pl-2.5" aria-selected>
              <span className="flex size-4 shrink-0 items-center justify-center">
                <StatusDot status="empty" />
              </span>
              Без правок
            </RowButton>
          )}
          {shown.length < sessions.length && (
            <RowButton className="h-7 pl-8.5 text-xs text-muted-foreground" onClick={() => setAll(true)}>
              Ещё {sessions.length - shown.length}
            </RowButton>
          )}
        </>
      )}
    </section>
  )
}

/** The only column on the left: projects, and in each of them its sets of edits. */
export function Sidebar({ projects, active, lights, grown, on, onHide, onGrow, add, children, ...rest }: Props) {
  return (
    <aside data-sidebar="" className={cn("relative flex shrink-0 flex-col select-none", grown ? "w-grown" : "w-60")}>
      <span data-on={on || undefined} className="pointer-events-none absolute inset-1 rounded-xl" />
      <div className={cn("app-drag flex h-11 shrink-0 items-center justify-end gap-0.5 px-2", lights && "pl-20")}>
        <Tooltip label={grown ? "Уменьшить" : "Расширить"} command="grow">
          <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label={grown ? "Уменьшить список" : "Расширить список"} onClick={onGrow}>
            {grown ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </Tooltip>
        <Tooltip label="Скрыть список" command="list">
          <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label="Скрыть список" onClick={onHide}>
            <PanelLeft />
          </Button>
        </Tooltip>
      </div>
      <div className="px-2 pb-2">
        <RowButton disabled={!active} className="disabled:opacity-40" onClick={() => active && rest.onOpen(active, { fresh: true })}>
          <Plus />
          Новый набор правок
        </RowButton>
        {add}
      </div>
      <nav aria-label="Проекты" className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-2 py-1">
        {projects.map((p) => (
          <ProjectGroup key={p.root} project={p} active={p.root === active} grown={grown} {...rest} />
        ))}
      </nav>
      {children && <footer className="flex shrink-0 flex-col gap-1 p-2">{children}</footer>}
    </aside>
  )
}
