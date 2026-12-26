import { useState } from "react"
import { ChevronsUpDown, House, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { Model } from "@/lib/api"
import { STATUS } from "@/lib/words"
import { StatusDot } from "@/components/StatusDot"

export function NewSession({ onCreate, autoFocus }: { onCreate(name: string): void; autoFocus?: boolean }) {
  const [name, setName] = useState("")
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onCreate(name.trim())
        setName("")
      }}
    >
      <Input autoFocus={autoFocus} value={name} placeholder="Например, новая шапка" aria-label="Название новой сессии" onChange={(e) => setName(e.target.value)} />
      <Button type="submit" disabled={!name.trim()}>
        <Plus />
        Начать
      </Button>
    </form>
  )
}

/** Switches between sessions without leaving the site. */
export function SessionMenu({ model, onHome, onOpen, onCreate }: { model: Model; onHome(): void; onOpen(id: string): void; onCreate(name: string): void }) {
  const [open, setOpen] = useState(false)
  const current = model.sessions.find((s) => s.id === model.session)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <RowButton size="lg" className="min-h-11 px-2 py-1">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium text-foreground">{current?.name ?? "Без сессии"}</span>
            <span className="truncate text-xs text-muted-foreground">{model.project.name}</span>
          </span>
          <ChevronsUpDown className="text-muted-foreground" />
        </RowButton>
      </PopoverTrigger>
      <PopoverContent>
        <div className="max-h-60 overflow-y-auto">
          {model.sessions.map((s) => (
            <PopoverClose asChild key={s.id}>
              <RowButton aria-selected={s.id === model.session} onClick={() => onOpen(s.id)}>
                <StatusDot status={s.status} />
                <span className="flex-1 truncate">{s.name}</span>
                <span className="text-xs text-muted-foreground">{STATUS[s.status].label}</span>
              </RowButton>
            </PopoverClose>
          ))}
        </div>
        <div className="border-y px-1.5 py-2.5">
          <NewSession
            onCreate={(name) => {
              setOpen(false)
              onCreate(name)
            }}
          />
        </div>
        <RowButton className="mt-1.5" onClick={onHome}>
          <House />
          Все проекты и сессии
        </RowButton>
      </PopoverContent>
    </Popover>
  )
}
