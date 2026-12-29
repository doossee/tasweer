import { useState, type ReactNode } from "react"
import { Check, ChevronDown, ChevronRight, Ellipsis, GitBranch, GitPullRequestArrow, LoaderCircle, PanelLeft, Plus } from "lucide-react"

import { SessionRow } from "@/components/SessionRow"
import { Button } from "@/components/ui/button"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import type { Session } from "@/lib/api"
import { cn } from "@/lib/utils"
import { STATUS } from "@/lib/words"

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
  /** The active area of the window. */
  on: boolean
  onOpen(root: string, target?: { id?: string; fresh?: boolean }): void
  /** What is done to a set of edits. */
  onRename(root: string, id: string, name: string): Promise<unknown>
  onRemove(root: string, id: string): Promise<unknown>
  /** The system's menu of a project, or of a set of edits in it. */
  onMenu?(root: string, id?: string): Promise<unknown>
  /** Shown instead of the menu of a project where there is no system one. */
  menu?(project: SidebarProject): ReactNode
  onHide(): void
  /** The way to add a project. */
  add: ReactNode
  /** What stands at the bottom. */
  children?: ReactNode
}

const FEW = 6

/** Only what is worth a look: a set without edits says nothing. */
function SessionState({ session: { working, status, edits, sent } }: { session: Session }) {
  if (working) return <LoaderCircle data-end="" className="animate-spin text-component" />
  if (status === "empty") return null
  if (status === "applied" || status === "merged") return <Check data-end="" className="text-muted-foreground" />
  // The colour alone tells that it waits for the person.
  if (status === "sent") return <GitPullRequestArrow data-end="" className={sent?.needs ? "text-custom" : "text-component"} />
  return (
    <span data-end="" className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
      {status === "saved" ? <GitBranch className="text-component" /> : <i className="size-1.5 rounded-full bg-custom" />}
      {edits}
    </span>
  )
}

function ProjectGroup({ project, active, onOpen, onRename, onRemove, onMenu, menu }: { project: SidebarProject; active: boolean } & Pick<Props, "onOpen" | "onRename" | "onRemove" | "onMenu" | "menu">) {
  const { root, name, sessions } = project
  const [closed, setClosed] = useState(false)
  const [all, setAll] = useState(false)
  // The open one is always in sight.
  const shown = all ? sessions : sessions.filter((s, i) => i < FEW || s.id === project.session)
  return (
    <section data-project={name} className="flex flex-col gap-0.5">
      <div className="group flex h-8 items-center gap-0.5 rounded-lg pr-1 transition-colors hover:bg-accent" onContextMenu={onMenu && (() => onMenu(root))}>
        <RowButton size="text" className="h-full min-w-0 flex-1 gap-1.5 rounded-lg px-3 text-muted-foreground hover:bg-transparent" title={`${project.note} · ${root}`} onClick={() => (active || sessions.length ? setClosed(!closed) : onOpen(root))}>
          <span className="truncate">{name}</span>
          {project.tone === "busy" && <LoaderCircle className="animate-spin" />}
          {project.tone === "bad" && <i className="size-1.5 shrink-0 rounded-full bg-destructive" />}
          {(active || sessions.length > 0) && (closed ? <ChevronRight className="size-3.5! text-muted-foreground" /> : <ChevronDown className="size-3.5! text-muted-foreground" />)}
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
            <SessionRow key={s.id} session={s} onMenu={onMenu && (() => onMenu(root, s.id))} onRename={(name) => onRename(root, s.id, name)} onRemove={() => onRemove(root, s.id)}>
              <RowButton data-session={s.id} className="px-3 text-foreground" aria-selected={active && s.id === project.session} title={`${s.name} · ${STATUS[s.status].label}`} onClick={() => onOpen(root, { id: s.id })}>
                <span className="flex-1 truncate">{s.name}</span>
                <SessionState session={s} />
              </RowButton>
            </SessionRow>
          ))}
          {active && !project.session && (
            <RowButton className="px-3" aria-selected>
              Без правок
            </RowButton>
          )}
          {shown.length < sessions.length && (
            <RowButton className="px-3 text-muted-foreground" onClick={() => setAll(true)}>
              Ещё {sessions.length - shown.length}
            </RowButton>
          )}
        </>
      )}
    </section>
  )
}

/** The only column on the left: projects, and in each of them its sets of edits. */
export function Sidebar({ projects, active, lights, on, onHide, add, children, ...rest }: Props) {
  return (
    <aside data-sidebar="" data-on={on || undefined} className="relative flex w-64 shrink-0 flex-col text-row select-none">
      <div className={cn("app-drag flex h-11 shrink-0 items-center px-2.5", lights && "pl-20")}>
        <Tooltip label="Скрыть список" command="list">
          <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label="Скрыть список" onClick={onHide}>
            <PanelLeft />
          </Button>
        </Tooltip>
      </div>
      <div className="flex flex-col gap-0.5 px-2 pt-1 pb-3">
        <RowButton disabled={!active} className="gap-3 px-3 text-foreground disabled:opacity-40" onClick={() => active && rest.onOpen(active, { fresh: true })}>
          <Plus />
          Новый набор правок
        </RowButton>
        {add}
      </div>
      <nav aria-label="Проекты" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 py-1">
        {projects.map((p) => (
          <ProjectGroup key={p.root} project={p} active={p.root === active} {...rest} />
        ))}
      </nav>
      {children && <footer className="flex shrink-0 flex-col gap-1 p-2">{children}</footer>}
    </aside>
  )
}
