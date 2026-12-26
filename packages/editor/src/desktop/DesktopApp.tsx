import { useEffect, useState } from "react"
import { ChevronsUpDown, Download, LayoutGrid } from "lucide-react"

import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ProjectList } from "@/desktop/ProjectList"
import { Choice, Notice, ProjectStatus, Welcome } from "@/desktop/Stage"
import { desktop, type DesktopState } from "@/lib/desktop"
import { cn } from "@/lib/utils"

const UPDATE = {
  ready: { label: "Обновить", hint: "Приложение перезапустится, правки сохранятся" },
  move: { label: "Обновить", hint: "Сначала приложение переедет в «Программы»: из «Загрузок» macOS не даёт ему обновляться" },
  manual: { label: "Скачать обновление", hint: "Приложение лежит в папке, которую ему нельзя менять" },
  failed: { label: "Скачать обновление", hint: "Сама новая версия не запустилась, поэтому работает прежняя" },
}

/** Restarts only when pressed, so that no edit is interrupted. */
function UpdateButton({ update }: { update: NonNullable<DesktopState["update"]> }) {
  const { label, hint } = UPDATE[update.status]
  const [pressed, setPressed] = useState(false)
  return (
    <Button
      variant="component"
      size="sm"
      className="app-no-drag"
      title={`Tasweer ${update.version}. ${hint}.`}
      disabled={pressed}
      onClick={async () => {
        setPressed(true)
        await desktop.call("update")
        // Still here: the person chose to wait, or a page was opened in the browser.
        setTimeout(() => setPressed(false), 3000)
      }}
    >
      <Download />
      {label}
    </Button>
  )
}

/**
 * The app's window. The editor of a running project is a separate page laid over everything below
 * the title bar, so its height (h-11) is repeated in packages/desktop/src/main.js.
 */
export function DesktopApp() {
  const [state, setState] = useState<DesktopState | null>(null)
  useEffect(() => {
    desktop.state().then(setState)
    return desktop.onState(setState)
  }, [])
  useEffect(() => {
    if (state) document.documentElement.classList.toggle("light", state.light)
  }, [state?.light])
  if (!state) return null

  const project = state.projects.find((p) => p.root === state.active)

  return (
    <TooltipProvider delayDuration={400}>
      <div
        className="flex h-full flex-col select-none"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (e.dataTransfer.files[0]) desktop.drop(e.dataTransfer.files[0])
        }}
      >
        <header className={cn("app-drag flex h-11 shrink-0 items-center gap-1 pr-3", state.mac ? "pl-20" : "pl-2")}>
          <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label="Все проекты" title="Все проекты" aria-pressed={state.home} disabled={!project} onClick={() => desktop.call("home")}>
            <LayoutGrid />
          </Button>
          {project && !state.home && (
            <Button variant="ghost" size="sm" className="app-no-drag min-w-0 shrink text-sm" title="Другой проект" onClick={() => desktop.call("switch")}>
              <span className="truncate">{project.name}</span>
              <ChevronsUpDown className="text-muted-foreground" />
            </Button>
          )}
          <span className="flex-1" />
          {state.update && <UpdateButton update={state.update} />}
        </header>
        <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto p-6">
          {state.choice ? (
            <Choice choice={state.choice} />
          ) : project && !state.home ? (
            <ProjectStatus project={project} />
          ) : (
            <>
              {state.notice && <Notice text={state.notice} />}
              {state.projects.length ? <ProjectList state={state} /> : <Welcome state={state} />}
            </>
          )}
        </main>
      </div>
    </TooltipProvider>
  )
}
