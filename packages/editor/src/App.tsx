import { useCallback, useEffect, useState } from "react"
import { cva } from "class-variance-authority"

import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { getModel, post, watch, type Model } from "@/lib/api"
import { EditorScreen } from "@/screens/EditorScreen"
import { HomeScreen } from "@/screens/HomeScreen"

export type Send = (name: string, body?: object) => Promise<Model | null>
type Toast = { text: string; bad?: boolean; reload?: boolean }

const toastVariants = cva("fixed bottom-20 flex items-center gap-3 left-1/2 z-50 max-w-xl -translate-x-1/2 rounded-xl border px-4 py-2.5 shadow-lg", {
  variants: { bad: { true: "bg-removed text-destructive", false: "bg-popover text-popover-foreground" } },
})

/** The button on the site itself opens the editor on the page it was pressed on. */
const params = new URLSearchParams(location.search)
const from = params.get("path")
/** The app's sidebar opens the editor on a certain session, or where a new one starts. */
const wanted = params.get("session")
const atHome = params.has("home")

export function App() {
  const [model, setModel] = useState<Model | null>(null)
  const [home, setHome] = useState<boolean | null>(null)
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
    const begin = wanted ? post("session-open", { id: wanted }).catch(getModel) : getModel()
    begin.then(
      (first) => {
        // Reloading the page must not switch sessions once more.
        if (wanted || atHome) history.replaceState(null, "", location.pathname)
        setModel(first)
        setHome(atHome || (!first.session && !from))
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

  const enter = async (name: string, body: object) => {
    if (await send(name, body)) setHome(false)
  }

  return (
    <TooltipProvider delayDuration={400}>
      {model && home === true && (
        <HomeScreen model={model} onOpen={(id) => enter("session-open", { id })} onCreate={(name) => enter("session-new", { name })} onRemove={(id) => send("session-remove", { id })} say={say} />
      )}
      {model && home === false && <EditorScreen key={model.session} model={model} busy={busy} start={from} send={send} say={say} onHome={() => setHome(true)} />}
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
