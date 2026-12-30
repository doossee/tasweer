import { useState } from "react"
import { ArrowDown, ChevronDown, EyeOff, Plus } from "lucide-react"

import type { Say, Send } from "@/App"
import { BranchHead } from "@/components/BranchHead"
import { SessionRow } from "@/components/SessionRow"
import { StatusDot } from "@/components/StatusDot"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { Model } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { useKeyName } from "@/lib/keys"
import { STATUS } from "@/lib/words"

/** Sets of edits. One is made by itself with the first edit; the rest are for those who want several. */
export function SessionMenu({ model, send, say, onSwitch, onBare, onChanges }: { model: Model; send: Send; say: Say; onSwitch(): void; onBare(): void; onChanges(): void }) {
  const nameOf = useKeyName()
  const [open, setOpen] = useState(false)
  const current = model.sessions.find((s) => s.id === model.session)
  const go = async (name: string, body?: object) => {
    onSwitch()
    await send(name, body)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="max-w-72 min-w-16 shrink gap-1 px-2 text-sm" aria-label="Наборы правок" title={`${model.project.name}: ${current?.name ?? "без правок"}${model.git.fresh ? `. Новых изменений в ${model.git.branch}: ${model.git.fresh}` : ""}`}>
          <span className="truncate">{current?.name ?? model.project.name}</span>
          {model.git.branch && <span className="max-w-32 shrink-0 truncate font-normal text-muted-foreground @max-[1024px]:hidden">{model.git.branch}</span>}
          {model.git.fresh > 0 && (
            <span className="flex shrink-0 items-center text-xs text-component tabular-nums">
              <ArrowDown className="size-3!" />
              {model.git.fresh}
            </span>
          )}
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        {model.git.repo && (
          <BranchHead
            model={model}
            send={send}
            say={say}
            onChanges={() => {
              setOpen(false)
              onChanges()
            }}
          />
        )}
        {model.sessions.length > 0 ? (
          <div className="max-h-60 overflow-y-auto">
            {model.sessions.map((s) => (
              <SessionRow key={s.id} session={s} onRename={(name) => send("session-rename", { id: s.id, name })} onRemove={() => send("session-remove", { id: s.id })}>
                <PopoverClose asChild>
                  <RowButton data-session={s.id} aria-selected={s.id === model.session} title={STATUS[s.status].label} onClick={() => s.id !== model.session && go("session-open", { id: s.id })}>
                    <StatusDot status={s.status} />
                    <span className="flex-1 truncate">{s.name}</span>
                    {s.edits > 0 && (
                      <span data-end="" className="text-xs text-muted-foreground tabular-nums">
                        {s.edits}
                      </span>
                    )}
                  </RowButton>
                </PopoverClose>
              </SessionRow>
            ))}
          </div>
        ) : (
          <PanelNote className="px-2 py-1.5">Здесь появятся ваши правки. Просто меняйте {CALLED.it}, они сохранятся сами.</PanelNote>
        )}
        <div className="mt-1.5 border-t pt-1.5">
          <PopoverClose asChild>
            <RowButton title="Нынешние правки останутся в своём наборе" onClick={() => go("session-new")}>
              <Plus />
              Начать новый набор
            </RowButton>
          </PopoverClose>
          <PopoverClose asChild>
            <RowButton onClick={onBare}>
              <EyeOff />
              <span className="flex-1">Оставить только {CALLED.it}</span>
              <kbd className="font-sans text-xs text-muted-foreground">{nameOf("bare")}</kbd>
            </RowButton>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
}
