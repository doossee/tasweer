import { useState } from "react"
import { Database, Lock, LockOpen, Plus, Trash2 } from "lucide-react"

import type { Send } from "@/App"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { Model } from "@/lib/api"

const host = (url: string) => url.replace(/^https?:\/\//, "")

/** The code is always local. Its data may come from any server the project works with. */
export function DataMenu({ model, send }: { model: Model; send: Send }) {
  const { url, writes, sources } = model.data
  const [address, setAddress] = useState("")
  const [paths, setPaths] = useState("/api")
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant={url ? (writes ? "custom" : "component") : "ghost"} size="sm" aria-label="Откуда данные" title="Откуда данные">
          <Database />
          {url && <span className="max-w-32 truncate">{host(url)}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <PanelNote className="px-2 py-1.5">Откуда страница берёт данные</PanelNote>
        <RowButton aria-selected={!url} onClick={() => send("data", { url: null })}>
          Как настроено в проекте
        </RowButton>
        {sources.map((s) => (
          <div key={s.url} className="flex items-center gap-1">
            <RowButton aria-selected={url === s.url} onClick={() => send("data", { url: s.url })}>
              <span className="truncate">{host(s.url)}</span>
              <span className="truncate text-xs text-muted-foreground">{(s.paths ?? ["/api"]).join(", ")}</span>
            </RowButton>
            <Button variant="ghost" size="icon" aria-label={`Убрать ${host(s.url)}`} onClick={() => send("data", { url: url === s.url ? null : url, drop: s.url })}>
              <Trash2 />
            </Button>
          </div>
        ))}
        {url && (
          <div className="mt-1.5 flex items-center gap-2 border-t px-2 pt-3 pb-1.5">
            <PanelNote className="flex-1">{writes ? "Сохранение и удаление на сайте меняют данные на этом сервере." : "Только чтение: запросы, которые меняют данные, остановлены."}</PanelNote>
            <Button variant={writes ? "secondary" : "destructive"} size="sm" onClick={() => send("data", { url, writes: !writes })}>
              {writes ? <Lock /> : <LockOpen />}
              {writes ? "Только чтение" : "Разрешить запись"}
            </Button>
          </div>
        )}
        <form
          className="mt-1.5 flex flex-col gap-2 border-t px-1.5 pt-3 pb-1.5"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await send("data", { add: { url: address.trim(), paths } })) setAddress("")
          }}
        >
          <div className="flex gap-2">
            <Input aria-label="Адрес сервера" placeholder="app.example.com" value={address} onChange={(e) => setAddress(e.target.value)} />
            <Input aria-label="Пути запросов" title="Какие запросы отправлять на сервер, через запятую" className="w-24" value={paths} onChange={(e) => setPaths(e.target.value)} />
            <Button type="submit" variant="secondary" size="icon" aria-label="Добавить сервер" disabled={!address.trim()}>
              <Plus />
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
