import { useCallback, useEffect, useState } from "react"
import { cva } from "class-variance-authority"

import { Button } from "@/components/ui/button"
import { ProjectsSidebar } from "@/components/ProjectsSidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { inDesktop, tell, useFrame } from "@/lib/desktop"
import { getModel, post, watch, type Model } from "@/lib/api"
import { EditorScreen } from "@/screens/EditorScreen"

export type Send = (name: string, body?: object) => Promise<Model | null>
type Toast = { text: string; bad?: boolean; reload?: boolean }

const toastVariants = cva("fixed bottom-20 flex items-center gap-3 left-1/2 z-50 max-w-xl -translate-x-1/2 rounded-xl border px-4 py-2.5 shadow-lg", {
  variants: { bad: { true: "bg-removed text-destructive", false: "bg-popover text-popover-foreground" } },
})

/** The button on the site itself opens the editor on the page it was pressed on. */
const params = new URLSearchParams(location.search)
const from = params.get("path")
/** The app opens the editor on a certain set of edits, or on a new one. */
const wanted = params.get("session")
const fresh = params.has("new")

/** Same as in the app's window (packages/desktop/src/main.js). */
const TIGHT = 1560

/** The list of projects steps aside while panels need the room, unless it was asked back. */
function useSidebar() {
  const [wanted, setWanted] = useState(() => localStorage.getItem("tasweer-sidebar") !== "off")
  const [bare, setBare] = useState(false)
  const [aside, setAside] = useState(false)
  const setRoom = useCallback((taken: boolean) => setAside(taken && window.innerWidth < TIGHT), [])
  const shown = wanted && !bare && !aside
  const toggle = () => {
    setAside(false)
    setWanted(!shown)
    localStorage.setItem("tasweer-sidebar", shown ? "off" : "on")
  }
  return { shown, toggle, setRoom, setBare }
}

export function App() {
  const [model, setModel] = useState<Model | null>(null)
  const frame = useFrame()
  const sidebar = useSidebar()
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)

  const say = useCallback((text: string, bad = false) => setToast({ text, bad }), [])
  useEffect(() => {
    if (!toast || toast.reload) return
    const timer = setTimeout(() => setToast(null), toast.bad ? 8000 : 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const send: Send = useCallback(async (name, body) => {
    setBusy(true)
    try {
      const next = await post(name, body)
      setModel(next)
      return next
    } catch (error) {
      say((error as Error).message, true)
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const load = () => getModel().then(setModel, (e) => say(e.message, true))
    const begin = wanted ? post("session-open", { id: wanted }).catch(getModel) : fresh ? post("session-new") : getModel()
    begin.then(
      (first) => {
        // Reloading the page must not switch sessions once more.
        if (wanted || fresh) history.replaceState(null, "", location.pathname)
        setModel(first)
      },
      (e) => say(e.message, true)
    )
    let timer = 0
    const stop = watch(() => {
      clearTimeout(timer)
      timer = window.setTimeout(load, 120)
    }, () => setToast({ text: "Интерфейс Tasweer изменился", reload: true }), ({ method, path }) => setToast({ text: `Остановлен запрос ${method} ${path}: данные открыты только для чтения` }))
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [])

  // The app's window has its own list of projects and says here which set of edits was picked in it.
  useEffect(() => {
    const onSession = (e: Event) => {
      const { id } = (e as CustomEvent<{ id?: string }>).detail
      id ? send("session-open", { id }) : send("session-new")
    }
    window.addEventListener("tasweer-session", onSession)
    return () => window.removeEventListener("tasweer-session", onSession)
  }, [])

  const hidden = inDesktop ? !frame.sidebar : !sidebar.shown
  return (
    <TooltipProvider delayDuration={400}>
      <div className="flex h-full">
        {model && !inDesktop && sidebar.shown && <ProjectsSidebar model={model} send={send} say={say} onHide={sidebar.toggle} />}
        {model && (
          <EditorScreen
            key={model.project.root}
            model={model}
            busy={busy}
            start={from}
            send={send}
            say={say}
            onSidebar={hidden ? (inDesktop ? () => tell("sidebar") : sidebar.toggle) : undefined}
            onRoom={(taken) => (inDesktop ? tell(taken ? "room/on" : "room/off") : sidebar.setRoom(taken))}
            onBare={(bare) => (inDesktop ? tell(bare ? "bare/on" : "bare/off") : sidebar.setBare(bare))}
          />
        )}
      </div>
      {toast && (
        <div role="status" className={toastVariants({ bad: Boolean(toast.bad) })}>
          {toast.text}
          {toast.reload && (
            <Button size="sm" onClick={() => location.reload()}>
              Обновить
            </Button>
          )}
        </div>
      )}
    </TooltipProvider>
  )
}
