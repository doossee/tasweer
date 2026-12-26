import { cva } from "class-variance-authority"
import { Ellipsis, FolderPlus, LoaderCircle, Moon, Sparkles, Sun } from "lucide-react"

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
        <RowButton size="lg" title={`${LAMP[project.status]} · ${root}`} aria-selected={active} onClick={() => desktop.call("open", { root })}>
          <Lamp status={project.status} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium text-foreground">{project.name}</span>
            <span className="truncate text-xs text-muted-foreground">{root}</span>
          </span>
        </RowButton>
        <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Действия с ${project.name}`} title="Действия" onClick={() => desktop.call("menu", { root })}>
          <Ellipsis />
        </Button>
      </div>
      {/* A single set needs no line of its own: the project opens on it anyway. */}
      {project.sessions.length > 1 && project.sessions.map((s) => (
        <RowButton key={s.id} data-session={s.id} className="pl-10" title={STATUS[s.status].label} onClick={() => desktop.call("open", { root, id: s.id })}>
          <span className="min-w-0 flex-1 truncate">{s.name}</span>
          {s.tasks > 0 && <span className="text-xs text-component tabular-nums">{s.tasks}</span>}
          <StatusDot status={s.status} />
        </RowButton>
      ))}
    </section>
  )
}

/** Tasks need Claude Code, and signing in must not take a terminal. */
function ClaudeButton({ claude }: { claude: NonNullable<DesktopState["claude"]> }) {
  if (claude.signedIn) return null
  const text = claude.busy ? "Войдите в браузере" : claude.installed ? "Войти в Claude Code" : "Установить Claude Code"
  return (
    <Button variant="component" size="sm" disabled={claude.busy} title="Нужен для задач Claude" onClick={() => desktop.call("claude")}>
      {claude.busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
      {text}
    </Button>
  )
}

export function Settings({ state }: { state: DesktopState }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {state.claude && <ClaudeButton claude={state.claude} />}
      <Button variant="ghost" size="sm" onClick={() => desktop.call("theme")}>
        {state.light ? <Moon /> : <Sun />}
        {state.light ? "Тёмная тема" : "Светлая тема"}
      </Button>
      <PanelNote className="px-2">Tasweer {state.version}</PanelNote>
    </div>
  )
}

export function ProjectList({ state }: { state: DesktopState }) {
  return (
    <div className="my-auto flex w-full max-w-xl flex-col gap-6 py-6">
      <div className="flex items-center gap-3 px-3">
        <h1 className="flex-1 text-xl font-medium">Проекты</h1>
        <Button variant="secondary" onClick={() => desktop.call("pick")}>
          <FolderPlus />
          Открыть проект
        </Button>
      </div>
      <nav className="flex flex-col gap-1">
        {state.projects.map((p) => (
          <ProjectItem key={p.root} project={p} active={p.root === state.active} />
        ))}
      </nav>
      <Settings state={state} />
    </div>
  )
}
