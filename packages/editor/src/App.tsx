import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { cva } from "class-variance-authority"

import { Button } from "@/components/ui/button"
import { ProjectsSidebar } from "@/components/ProjectsSidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { BACK, inDesktop } from "@/lib/desktop"
import { freeKeyboard } from "@/lib/focus"
import { KeysContext, keysWith } from "@/lib/keys"
import { useList } from "@/lib/list"
import { useGlide } from "@/lib/glide"
import { getModel, lookAtGit, post, watch, type Model } from "@/lib/api"
import { hear } from "@/lib/live"
import { drop } from "@/lib/preview"
import { refuse } from "@/lib/refused"
import { EditorScreen } from "@/screens/EditorScreen"

/** `act` is offered together with the reason when it cannot be done. */
export type Send = (name: string, body?: object, act?: ToastAct) => Promise<Model | null>
type Toast = { text: string; bad?: boolean; reload?: boolean; /** What can be done about it right away. */ act?: ToastAct | ToastAct[] }
export type ToastAct = { label: string; run(): void }
/** No words take back what was said last. */
export type Say = (text: string, bad?: boolean, act?: ToastAct | ToastAct[]) => void

/** Milliseconds for each letter of a message, with some time to notice it. */
const READING = 60
/** At the top: the chat, its answers and the choice of variants stand below. */
const toastVariants = cva("fixed top-13 flex items-center gap-3 left-1/2 z-50 w-max max-w-xl -translate-x-1/2 rounded-xl border px-4 py-2.5 shadow-lg", {
  variants: { bad: { true: "bg-removed text-destructive", false: "bg-popover text-popover-foreground" } },
})

/** The button on the site itself opens the editor on the page it was pressed on. */
const params = new URLSearchParams(location.search)
const from = params.get("path")
/** The app opens the editor on a certain set of edits, or on a new one. */
const wanted = params.get("session")
const fresh = params.has("new")

export function App() {
  const [model, setModel] = useState<Model | null>(null)
  const list = useList()
  const [listDrawn, listBox] = useGlide<HTMLDivElement>(list.shown, "left")
  const keys = useMemo(() => keysWith(model?.keys ?? {}), [model?.keys])
  const [busy, setBusy] = useState(false)
  /** Why there is nothing to show yet. */
  const [failed, setFailed] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)

  const say: Say = useCallback((text, bad = false, act) => setToast(text ? { text, bad, act } : null), [])
  useEffect(() => {
    if (!toast || toast.reload) return
    const timer = setTimeout(() => setToast(null), Math.max(toast.bad || toast.act ? 8000 : 4000, toast.text.length * READING))
    return () => clearTimeout(timer)
  }, [toast])

  const send: Send = useCallback(async (name, body, act) => {
    setBusy(true)
    // A look that is still waited for is not wanted after a step back, and what was said of the last step is not true any more.
    if (name === "undo" || name === "redo") {
      drop()
      setToast((now) => (now?.reload ? now : null))
    }
    try {
      const next = await post(name, body)
      setModel(next)
      return next
    } catch (error) {
      say((error as Error).message, true, act)
      refuse()
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (model) setFailed(null)
  }, [model])

  useEffect(() => {
    const load = () => getModel().then(setModel, (e) => say(e.message, true))
    const begin = wanted ? post("session-open", { id: wanted }).catch(getModel) : fresh ? post("session-new") : getModel()
    begin.then(
      (first) => {
        // Reloading the page must not switch sessions once more.
        if (wanted || fresh) history.replaceState(null, "", location.pathname)
        setModel(first)
      },
      (e) => setFailed(e.message)
    )
    let timer = 0
    const stop = watch({
      onChange() {
        clearTimeout(timer)
        timer = window.setTimeout(load, 120)
      },
      onInterface: () => setToast({ text: "Интерфейс Tasweer изменился", reload: true }),
      onBlocked: ({ method, path }) => setToast({ text: `Остановлен запрос ${method} ${path}: данные открыты только для чтения` }),
      onSpeech({ error, ...speech }) {
        setModel((m) => m && { ...m, speech })
        if (error) say(error, true)
      },
      onTalk: hear,
    })
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [])

  // Whoever comes back to the window may have merged a request meanwhile.
  const hasServer = Boolean(model?.git.server)
  useEffect(() => {
    if (!hasServer) return
    const look = () => void lookAtGit().catch(() => {})
    if (inDesktop) {
      window.addEventListener(BACK, look)
      return () => window.removeEventListener(BACK, look)
    }
    // In a browser a press on the site takes the focus into its frame, and no event tells that from leaving.
    let away = false
    const timer = setInterval(() => {
      const isHere = document.hasFocus()
      if (away && isHere) look()
      away = !isHere
    }, 1000)
    return () => clearInterval(timer)
  }, [hasServer])

  useEffect(freeKeyboard, [])

  // The app's window has its own list of projects and says here which set of edits was picked in it, or what to do with one.
  useEffect(() => {
    const onSession = async (e: Event) => {
      const { id, act, name, done } = (e as CustomEvent<{ id?: string; act?: "rename" | "remove"; name?: string; done?(): void }>).detail
      await send(`session-${act ?? (id ? "open" : "new")}`, { id, name })
      done?.()
    }
    // Shortcuts are shared by all projects, and may have been changed in another one.
    const onKeys = () => void getModel().then(setModel, () => {})
    window.addEventListener("tasweer-session", onSession)
    window.addEventListener("tasweer-keys", onKeys)
    return () => {
      window.removeEventListener("tasweer-session", onSession)
      window.removeEventListener("tasweer-keys", onKeys)
    }
  }, [])

  return (
    <KeysContext value={keys}>
      <TooltipProvider delayDuration={400}>
        <div className="relative flex h-full overflow-clip">
          {/* In the app the list is a page of its own, laid over this place. */}
          {model && inDesktop && list.shown && <div className="w-64 shrink-0" />}
          {model && !inDesktop && listDrawn && (
            <div ref={listBox} className="relative inset-y-0 z-30 flex w-64 shrink-0 bg-side">
              <ProjectsSidebar model={model} list={list} send={send} say={say} />
            </div>
          )}
          {model && (
            <EditorScreen
              key={model.project.root}
              model={model}
              busy={busy}
              start={from}
              send={send}
              say={say}
              list={list}
              keys={keys}
            />
          )}
        </div>
        {!model && failed && <Stopped title="Проект не открылся" text={failed} act="Попробовать снова" />}
        {toast && (
          // It may cover what the person wants to press next, so a press puts it away.
          <div role="status" className={toastVariants({ bad: Boolean(toast.bad) })} onClick={() => !toast.reload && setToast(null)}>
            {toast.text}
            {[toast.act ?? []].flat().map(({ label, run }) => (
              <Button
                key={label}
                size="sm"
                variant="secondary"
                onClick={() => {
                  setToast(null)
                  run()
                }}
              >
                {label}
              </Button>
            ))}
            {toast.reload && (
              <Button size="sm" onClick={() => location.reload()}>
                Обновить
              </Button>
            )}
          </div>
        )}
      </TooltipProvider>
    </KeysContext>
  )
}

/** What there is to read in place of the editor. */
function Stopped({ title, text, act }: { title: string; text: string; act: string }) {
  return (
    <main className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-background p-6 text-center *:max-w-md">
      <h1 className="text-base font-medium">{title}</h1>
      <p className="text-pretty wrap-break-word text-muted-foreground">{text}</p>
      <Button variant="secondary" onClick={() => location.reload()}>
        {act}
      </Button>
    </main>
  )
}

/** An error of the editor itself would leave an empty window. */
export class Rescue extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (!this.state.failed) return this.props.children
    return <Stopped title="В редакторе произошла ошибка" text="Ваши правки сохранены. Откройте редактор заново, и можно продолжать." act="Открыть заново" />
  }
}
