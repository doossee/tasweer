import { useEffect, useLayoutEffect, useMemo, useState } from "react"
import { ChevronsUpDown, Download, FolderPlus, PanelLeft } from "lucide-react"

import { Sidebar, type SidebarProject } from "@/components/Sidebar"
import { Button } from "@/components/ui/button"
import { RowButton } from "@/components/ui/row-button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Choice, Notice, ProjectStatus, Welcome } from "@/desktop/Stage"
import { useSlide } from "@/lib/slide"
import { desktop, type DesktopProject, type DesktopState } from "@/lib/desktop"
import { commandOf, isTyping, KeysContext, keysWith, pressOf } from "@/lib/keys"
import { cn } from "@/lib/utils"

const UPDATE = {
  loading: { label: "Скачиваю обновление", hint: "Можно работать дальше. Когда всё будет готово, здесь появится «Обновить»" },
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
      title={`${hint}.`}
      disabled={pressed || update.status === "loading"}
      onClick={async () => {
        setPressed(true)
        await desktop.call("update")
        // Still here: the person chose to wait, or a page was opened in the browser.
        setTimeout(() => setPressed(false), 3000)
      }}
    >
      <Download />
      {label}
      <span className="text-xs opacity-70 tabular-nums">{update.status === "loading" ? `${update.percent}%` : update.version}</span>
    </Button>
  )
}

/** The app's own line. Tasks for Claude need Claude Code with an account in it, so its state is always in sight. */
function AppRow({ claude }: { claude: DesktopState["claude"] }) {
  const state = !claude ? "" : claude.busy ? "войдите в браузере" : claude.signedIn ? "подключён" : claude.installed ? "войти" : "установить"
  return (
    <RowButton className="px-3 text-foreground" title="Claude Code, тема, клавиши и обновления" onClick={() => desktop.call("about")}>
      <span className="flex-1 truncate">Claude Code</span>
      <span className={cn("text-xs", claude && !claude.signedIn ? "text-component" : "text-muted-foreground")}>{state}</span>
      <ChevronsUpDown className="text-muted-foreground" />
    </RowButton>
  )
}

const TONE: Record<DesktopProject["status"], [SidebarProject["tone"], string]> = {
  running: ["on", "Запущен"],
  failed: ["bad", "Не запустился"],
  stopped: ["off", "Остановлен"],
  starting: ["busy", "Запускается"],
  installing: ["busy", "Ставятся зависимости"],
}

/** The app shows this page twice: under everything, and as the list alone, which lies over the editor. */
const part = new URLSearchParams(location.search).get("part")

/**
 * The app's window. The editor of a running project is a separate page laid over all of it, with the list on
 * top, so the width of the list (w-64) is repeated in packages/desktop/src/main.js and in App.tsx.
 */
export function DesktopApp() {
  useLayoutEffect(() => {
    // Where the list has already gone, the editor under it shows through.
    if (part === "list") document.body.style.background = "transparent"
  }, [])
  const [state, setState] = useState<DesktopState | null>(null)
  useEffect(() => {
    desktop.state().then(setState)
    return desktop.onState(setState)
  }, [])
  useEffect(() => {
    if (state) document.documentElement.classList.toggle("light", state.light)
  }, [state?.light])
  const keys = useMemo(() => keysWith(state?.keys ?? {}), [state?.keys])
  useEffect(() => {
    // The list is a page of its own: what it cannot do itself goes to the editor beside it.
    const onKey = (e: KeyboardEvent) => {
      const command = commandOf(e, keys)
      if (!command || !("anywhere" in command) || e.repeat || isTyping(e, pressOf(e))) return
      e.preventDefault()
      if (command.id === "list") desktop.call("sidebar")
      // The list itself has nothing to grow for, so the room goes to the site.
      else if (command.id === "grow") desktop.call("key", { id: "bare" })
      else if (command.id !== "go-list") desktop.call("key", { id: command.id })
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [keys])
  const [listDrawn, listBox] = useSlide<HTMLDivElement>(state && state.sidebar, "left")
  if (!state) return null

  const project = state.projects.find((p) => p.root === state.active)
  const projects = state.projects.map(({ root, name, status, sessions, session }): SidebarProject => ({ root, name, tone: TONE[status][0], note: TONE[status][1], sessions, session }))

  return (
    <KeysContext value={keys}>
      <TooltipProvider delayDuration={400}>
        <div
          className="flex h-full select-none"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (e.dataTransfer.files.length) desktop.drop(...e.dataTransfer.files)
          }}
        >
          {listDrawn && part === "window" && <div ref={listBox} className="w-64 shrink-0" />}
          {listDrawn && part !== "window" && (
            <div ref={listBox} className="flex shrink-0 bg-background">
              <Sidebar
                projects={projects}
                active={state.active}
                lights={state.lights}
                onOpen={(root, target) => desktop.call("open", { root, ...target })}
                onRename={(root, id, name) => desktop.call("renameSet", { root, id, name })}
                onRemove={(root, id) => desktop.call("removeSet", { root, id })}
                onMenu={(root, id) => desktop.call("menu", { root, id })}
                on={state.list && Boolean(state.active)}
                onHide={() => desktop.call("sidebar")}
                add={
                  <RowButton className="gap-3 px-3 text-foreground" onClick={() => desktop.call("pick")}>
                    <FolderPlus />
                    Открыть проект
                  </RowButton>
                }
              >
                {state.update && <UpdateButton update={state.update} />}
                <AppRow claude={state.claude} />
              </Sidebar>
            </div>
          )}
          {part !== "list" && (
            <div className="flex min-w-0 flex-1 flex-col">
              <header className={cn("app-drag flex h-11 shrink-0 items-center px-2", state.lights && !state.sidebar && "pl-20")}>
                {!state.sidebar && (
                  <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label="Показать список" title="Проекты и наборы правок" onClick={() => desktop.call("sidebar")}>
                    <PanelLeft />
                  </Button>
                )}
              </header>
              <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 pb-11">
                {state.choice ? (
                  <Choice choice={state.choice} />
                ) : project ? (
                  <ProjectStatus project={project} />
                ) : (
                  <>
                    {state.notice && <Notice text={state.notice} />}
                    <Welcome />
                  </>
                )}
              </main>
            </div>
          )}
        </div>
      </TooltipProvider>
    </KeysContext>
  )
}
