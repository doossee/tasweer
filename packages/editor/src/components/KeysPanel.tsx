import { useEffect, useState } from "react"
import { RotateCcw } from "lucide-react"

import type { Send } from "@/App"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { COMMANDS, FIXED, GROUPS, keysWith, nameKeys, pressOf, refusal, type CommandId, type OwnKeys } from "@/lib/keys"

type Asked = { id: CommandId; press: string; note: string; from?: CommandId }

/** All shortcuts in one place. Press one to give the command other keys. */
export function KeysPanel({ own, voice, send }: { own: OwnKeys; /** Speech can be recognised here. */ voice: boolean; send: Send }) {
  const keys = keysWith(own)
  const [waiting, setWaiting] = useState<CommandId | null>(null)
  /** Keys that are taken: the person decides who gets them. */
  const [asked, setAsked] = useState<Asked | null>(null)

  const save = (changes: OwnKeys) => {
    const next: OwnKeys = { ...own, ...changes }
    for (const { id, key } of COMMANDS) if (next[id] === key) delete next[id]
    setWaiting(null)
    setAsked(null)
    send("keys", { keys: next })
  }

  useEffect(() => {
    if (!waiting) return
    // Before anyone else, so that the keys being chosen do nothing yet.
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      const press = pressOf(e)
      if (!press) return
      if (press === "Escape") return setWaiting(null)
      const note = refusal(press)
      const from = COMMANDS.find((c) => c.id !== waiting && keys[c.id] === press)
      if (!note && !from) return save({ [waiting]: press })
      setAsked({ id: waiting, press, note: note ?? `сейчас это «${from!.label}»`, from: note ? undefined : from!.id })
      setWaiting(null)
    }
    const stop = () => setWaiting(null)
    // Another press on the same button stops it by itself.
    const onPress = (e: PointerEvent) => (e.target as Element).closest("[data-keys] [aria-pressed=true]") || stop()
    window.addEventListener("keydown", onKey, true)
    window.addEventListener("pointerdown", onPress, true)
    window.addEventListener("blur", stop)
    return () => {
      window.removeEventListener("keydown", onKey, true)
      window.removeEventListener("pointerdown", onPress, true)
      window.removeEventListener("blur", stop)
    }
  }, [waiting, own])

  return (
    <div data-keys="" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
      <PanelNote className="px-1">Нажмите на сочетание, чтобы поменять его. Настройка общая для всех проектов.</PanelNote>
      {GROUPS.map((group) => (
        <section key={group}>
          <h3 className="px-1 pb-1 text-xs font-medium text-muted-foreground">{group}</h3>
          {COMMANDS.filter((c) => c.group === group && (voice || c.id !== "voice")).map(({ id, label, key }) => (
            <div key={id} data-command={id}>
              <div className="group flex h-8 items-center gap-1 pl-1">
                <span className="min-w-0 flex-1 truncate" title={label}>
                  {label}
                </span>
                {keys[id] !== key && (
                  <Button variant="ghost" size="icon-sm" aria-label={`Вернуть обычную клавишу: ${label}`} title={`Вернуть ${nameKeys(key) || "без клавиши"}`} onClick={() => {
                    const from = COMMANDS.find((c) => c.id !== id && key && keys[c.id] === key)
                    from ? setAsked({ id, press: key, note: `сейчас это «${from.label}»`, from: from.id }) : save({ [id]: key })
                  }}>
                    <RotateCcw className="size-3.5" />
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-w-14 font-sans tabular-nums aria-pressed:ring-2 aria-pressed:ring-ring"
                  aria-label={`Клавиша: ${label}`}
                  aria-pressed={waiting === id}
                  onClick={() => {
                    setAsked(null)
                    setWaiting(waiting === id ? null : id)
                  }}
                >
                  {waiting === id ? "Нажмите клавиши" : nameKeys(keys[id]) || <span className="text-muted-foreground">Нет</span>}
                </Button>
              </div>
              {asked?.id === id && (
                <div role="alert" className="mb-1.5 flex flex-col gap-2 rounded-lg bg-muted p-2.5 text-xs">
                  <span>
                    {nameKeys(asked.press)}: {asked.note}
                  </span>
                  <div className="flex gap-1.5">
                    {asked.from && (
                      <Button size="sm" onClick={() => save({ [asked.from!]: "", [id]: asked.press })}>
                        Отдать сюда
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setAsked(null)}>
                      {asked.from ? "Оставить" : "Понятно"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </section>
      ))}
      <section>
        <h3 className="px-1 pb-1 text-xs font-medium text-muted-foreground">На странице, не меняются</h3>
        {FIXED.map(([key, label]) => (
          <div key={key} className="flex h-8 items-center gap-2 px-1">
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <kbd className="font-sans text-xs text-muted-foreground">{key}</kbd>
          </div>
        ))}
      </section>
      <Button variant="secondary" disabled={!COMMANDS.some((c) => keys[c.id] !== c.key)} onClick={() => { setWaiting(null); setAsked(null); send("keys", { keys: {} }) }}>
        Вернуть все обычные клавиши
      </Button>
    </div>
  )
}
