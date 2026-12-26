import { useEffect, useState } from "react"
import { PanelLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ProjectList } from "@/desktop/ProjectList"
import { Choice, ProjectStatus, Welcome } from "@/desktop/Stage"
import { desktop, type DesktopState } from "@/lib/desktop"
import { cn } from "@/lib/utils"

/**
 * The app's window. The editor of a running project is a separate page laid over the stage,
 * so the sizes of the title bar (h-11) and the sidebar (w-66) are repeated in packages/desktop/src/main.js.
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
  const session = project?.sessions.find((s) => s.id === project.session)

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
        <header className={cn("app-drag flex h-11 shrink-0 items-center gap-2 pr-3", state.mac ? "pl-20" : "pl-2")}>
          <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label="Боковая панель" title="Боковая панель" aria-pressed={state.sidebar} onClick={() => desktop.call("sidebar")}>
            <PanelLeft />
          </Button>
          {project && (
            <p className="min-w-0 truncate pl-1 text-muted-foreground">
              <span className="text-foreground">{project.name}</span>
              {session && ` / ${session.name}`}
            </p>
          )}
        </header>
        <div className="flex min-h-0 flex-1">
          {state.sidebar && <ProjectList state={state} />}
          <main className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto p-6">
            {state.choice ? <Choice choice={state.choice} /> : project && !state.notice ? <ProjectStatus project={project} /> : <Welcome notice={state.notice} />}
          </main>
        </div>
      </div>
    </TooltipProvider>
  )
}
