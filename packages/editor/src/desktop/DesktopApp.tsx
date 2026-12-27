import { useEffect, useMemo, useState } from "react"
import { Download, FolderPlus, LoaderCircle, Moon, PanelLeft, Sparkles, Sun } from "lucide-react"

import { Sidebar, type SidebarProject } from "@/components/Sidebar"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Choice, Notice, ProjectStatus, Welcome } from "@/desktop/Stage"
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

/** Tasks for Claude need Claude Code with an account in it. Once it is there, this has nothing to say. */
function ClaudeRow({ claude }: { claude: NonNullable<DesktopState["claude"]> }) {
  if (claude.signedIn) return null
  return (
    <RowButton className="gap-3 px-3 text-foreground" disabled={claude.busy} title="Нужен для задач Claude" onClick={() => desktop.call("claude")}>
      {claude.busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
      {claude.busy ? "Войдите в браузере" : claude.installed ? "Войти в Claude Code" : "Установить Claude Code"}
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

/**
 * The app's window. The editor of a running project is a separate page laid over everything beside
 * the list, so the width of the list (w-64) is repeated in packages/desktop/src/main.js.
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
            if (e.dataTransfer.files[0]) desktop.drop(e.dataTransfer.files[0])
          }}
        >
          {state.sidebar && (
            <Sidebar
              projects={projects}
              active={state.active}
              lights={state.mac}
              onOpen={(root, target) => desktop.call("open", { root, ...target })}
              onMenu={(root) => desktop.call("menu", { root })}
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
              {state.claude && <ClaudeRow claude={state.claude} />}
              <div className="flex items-center gap-1 pr-1">
                <PanelNote className="flex-1 pl-3">Tasweer {state.version}</PanelNote>
                <Button variant="ghost" size="icon-sm" aria-label={state.light ? "Тёмная тема" : "Светлая тема"} title={state.light ? "Тёмная тема" : "Светлая тема"} onClick={() => desktop.call("theme")}>
                  {state.light ? <Moon /> : <Sun />}
                </Button>
              </div>
            </Sidebar>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className={cn("app-drag flex h-11 shrink-0 items-center px-2", state.mac && !state.sidebar && "pl-20")}>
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
        </div>
      </TooltipProvider>
    </KeysContext>
  )
}
