import { cva } from "class-variance-authority"
import { Ellipsis, FolderPlus, LoaderCircle, Moon, Plus, Sparkles, Sun } from "lucide-react"

import { StatusDot } from "@/components/StatusDot"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { desktop, type DesktopProject, type DesktopState } from "@/lib/desktop"
import { STATUS } from "@/lib/words"

const lampVariants = cva("size-2 shrink-0 rounded-full", {
  variants: { status: { running: "bg-success", failed: "bg-destructive", stopped: "bg-secondary", starting: "", installing: "" } },
})
const LAMP: Record<DesktopProject["status"], string> = { running: "Запущен", failed: "Не запустился", stopped: "Остановлен", starting: "Запускается", installing: "Ставятся зависимости" }

function Lamp({ status }: { status: DesktopProject["status"] }) {
  if (status === "starting" || status === "installing") return <LoaderCircle className="animate-spin" />
  return (
    <span className="flex size-4 shrink-0 items-center justify-center">
      <i className={lampVariants({ status })} />
    </span>
  )
}

function ProjectItem({ project, active }: { project: DesktopProject; active: boolean }) {
  const { root } = project
  return (
    <section data-project={project.name}>
      <div className="group flex items-center gap-0.5" onContextMenu={() => desktop.call("menu", { root })}>
        <RowButton title={`${LAMP[project.status]} · ${root}`} aria-selected={active && !project.session} onClick={() => desktop.call("open", { root })}>
          <Lamp status={project.status} />
          <span className="truncate font-medium text-foreground">{project.name}</span>
        </RowButton>
        <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Действия с ${project.name}`} title="Действия" onClick={() => desktop.call("menu", { root })}>
          <Ellipsis />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Новая сессия в ${project.name}`} title="Новая сессия" onClick={() => desktop.call("open", { root, home: true })}>
          <Plus />
        </Button>
      </div>
      {project.sessions.map((s) => (
        <RowButton key={s.id} data-session={s.id} className="pl-8" title={STATUS[s.status].label} aria-selected={active && s.id === project.session} onClick={() => desktop.call("open", { root, id: s.id })}>
          <span className="min-w-0 flex-1 truncate">{s.name}</span>
          {s.tasks > 0 && <span className="text-xs text-component tabular-nums">{s.tasks}</span>}
          <StatusDot status={s.status} />
        </RowButton>
      ))}
    </section>
  )
}

/** Tasks need Claude Code, and signing in must not take a terminal. */
function ClaudeRow({ claude }: { claude: NonNullable<DesktopState["claude"]> }) {
  if (claude.signedIn) return null
  const text = claude.busy ? "Войдите в браузере" : claude.installed ? "Войти в Claude Code" : "Установить Claude Code"
  return (
    <RowButton variant="component" disabled={claude.busy} title="Нужен для задач Claude" onClick={() => desktop.call("claude")}>
      {claude.busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
      <span className="truncate">{text}</span>
    </RowButton>
  )
}

export function ProjectList({ state }: { state: DesktopState }) {
  return (
    <aside className="flex w-66 shrink-0 flex-col">
      <div className="px-2 pb-2">
        <RowButton onClick={() => desktop.call("pick")}>
          <FolderPlus />
          Открыть проект
        </RowButton>
      </div>
      <nav className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pb-3">
        {state.projects.length > 0 && <PanelNote className="px-2 pt-1">Проекты</PanelNote>}
        {state.projects.map((p) => (
          <ProjectItem key={p.root} project={p} active={p.root === state.active} />
        ))}
      </nav>
      <footer className="flex flex-col gap-1 p-2">
        {state.claude && <ClaudeRow claude={state.claude} />}
        <div className="flex items-center">
          <PanelNote className="flex-1 px-2">Tasweer {state.version}</PanelNote>
          <Button variant="ghost" size="icon" aria-label={state.light ? "Тёмная тема" : "Светлая тема"} title={state.light ? "Тёмная тема" : "Светлая тема"} onClick={() => desktop.call("theme")}>
            {state.light ? <Moon /> : <Sun />}
          </Button>
        </div>
      </footer>
    </aside>
  )
}
