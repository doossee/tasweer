import { useState } from "react"
import { ArrowDown, Check, ChevronDown, EyeOff, Pencil, Plus, Trash2 } from "lucide-react"

import type { Send } from "@/App"
import { BranchHead } from "@/components/BranchHead"
import { StatusDot } from "@/components/StatusDot"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { Model, Session } from "@/lib/api"
import { useKeyName } from "@/lib/keys"
import { plural, STATUS } from "@/lib/words"

type RowProps = { session: Session; current: boolean; onOpen(): void; send: Send }

function SessionRow({ session: s, current, onOpen, send }: RowProps) {
  const [name, setName] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  if (name !== null) {
    return (
      <form
        className="flex items-center gap-1 py-0.5"
        onSubmit={async (e) => {
          e.preventDefault()
          if (name.trim() && (await send("session-rename", { id: s.id, name }))) setName(null)
        }}
      >
        <Input autoFocus aria-label="Название набора" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="ghost" size="icon-sm" aria-label="Сохранить название" disabled={!name.trim()}>
          <Check />
        </Button>
      </form>
    )
  }
  if (removing) {
    return (
      <div className="flex items-center gap-1 py-0.5 pl-2">
        <span className="min-w-0 flex-1 truncate">{s.edits ? `Удалить ${plural(s.edits, "правку", "правки", "правок")}?` : "Удалить набор?"}</span>
        <Button variant="destructive" size="sm" onClick={() => send("session-remove", { id: s.id })}>
          Удалить
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setRemoving(false)}>
          Нет
        </Button>
      </div>
    )
  }
  return (
    <div className="group flex items-center gap-0.5">
      <PopoverClose asChild>
        <RowButton data-session={s.id} aria-selected={current} title={STATUS[s.status].label} onClick={onOpen}>
          <StatusDot status={s.status} />
          <span className="flex-1 truncate">{s.name}</span>
          {s.edits > 0 && <span className="text-xs text-muted-foreground tabular-nums">{s.edits}</span>}
        </RowButton>
      </PopoverClose>
      <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Переименовать ${s.name}`} title="Переименовать" onClick={() => setName(s.name)}>
        <Pencil />
      </Button>
      <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Удалить ${s.name}`} title="Удалить" onClick={() => setRemoving(true)}>
        <Trash2 />
      </Button>
    </div>
  )
}

/** Sets of edits. One is made by itself with the first edit; the rest are for those who want several. */
export function SessionMenu({ model, send, say, onSwitch, onBare }: { model: Model; send: Send; say(text: string, bad?: boolean): void; onSwitch(): void; onBare(): void }) {
  const nameOf = useKeyName()
  const current = model.sessions.find((s) => s.id === model.session)
  const go = async (name: string, body?: object) => {
    onSwitch()
    await send(name, body)
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="max-w-72 min-w-16 shrink gap-1 px-2 text-sm" aria-label="Наборы правок" title={`${model.project.name}: ${current?.name ?? "без правок"}${model.git.behind ? `. Новых изменений в ${model.git.branch}: ${model.git.behind}` : ""}`}>
          <span className="truncate">{current?.name ?? model.project.name}</span>
          {model.git.branch && <span className="max-w-32 shrink-0 truncate font-normal text-muted-foreground @max-[1024px]:hidden">{model.git.branch}</span>}
          {model.git.behind > 0 && (
            <span className="flex shrink-0 items-center text-xs text-component tabular-nums">
              <ArrowDown className="size-3!" />
              {model.git.behind}
            </span>
          )}
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        {model.git.repo && <BranchHead model={model} send={send} say={say} />}
        {model.sessions.length > 0 ? (
          <div className="max-h-60 overflow-y-auto">
            {model.sessions.map((s) => (
              <SessionRow key={s.id} session={s} current={s.id === model.session} send={send} onOpen={() => s.id !== model.session && go("session-open", { id: s.id })} />
            ))}
          </div>
        ) : (
          <PanelNote className="px-2 py-1.5">Здесь появятся ваши правки. Просто меняйте сайт, они сохранятся сами.</PanelNote>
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
              <span className="flex-1">Оставить только сайт</span>
              <kbd className="font-sans text-xs text-muted-foreground">{nameOf("bare")}</kbd>
            </RowButton>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
}
