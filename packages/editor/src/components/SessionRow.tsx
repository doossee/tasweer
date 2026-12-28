import { useState, type ReactNode } from "react"
import { Pencil, Trash2, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu"
import type { Session } from "@/lib/api"
import { plural } from "@/lib/words"

type Props = {
  session: Session
  onRename(name: string): Promise<unknown>
  onRemove(): Promise<unknown>
  /** The system's menu, where there is one. Tells what was chosen. */
  onMenu?(): Promise<unknown>
  /** The button that opens the set. What is marked with "data-end" in it gives its place to the tools. */
  children: ReactNode
}

/** A set of edits in a list: it is renamed and removed right in its line. */
export function SessionRow({ session: s, onRename, onRemove, onMenu, children }: Props) {
  const [name, setName] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const rename = () => setName(s.name)
  const remove = () => setRemoving(true)
  const save = async () => {
    if (name?.trim() && name !== s.name) await onRename(name)
    setName(null)
  }
  if (name !== null)
    return (
      <Input
        autoFocus
        aria-label="Название набора"
        value={name}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save()
          if (e.key === "Escape") setName(null)
        }}
      />
    )
  if (removing)
    return (
      <div className="flex h-8 items-center gap-1 pl-3">
        <span className="min-w-0 flex-1 truncate">{s.edits ? `Удалить ${plural(s.edits, "правку", "правки", "правок")}?` : "Удалить набор?"}</span>
        <Button variant="destructive" size="sm" onClick={() => onRemove().finally(() => setRemoving(false))}>
          Да
        </Button>
        <Button autoFocus variant="ghost" size="sm" onClick={() => setRemoving(false)}>
          Нет
        </Button>
      </div>
    )
  const tool = (label: string, Icon: LucideIcon, run: () => void) => (
    <Button variant="ghost" size="icon-sm" aria-label={`${label} ${s.name}`} title={label} onClick={run}>
      <Icon />
    </Button>
  )
  const line = (
    <div
      className="group relative rounded-lg data-[state=open]:bg-accent hover:*:data-[slot=row-button]:pr-16 hover:**:data-end:hidden has-focus-visible:*:data-[slot=row-button]:pr-16 has-focus-visible:**:data-end:hidden"
      onDoubleClick={rename}
      onContextMenu={onMenu && (() => onMenu().then((chosen) => (chosen === "rename" ? rename() : chosen === "remove" && remove())))}
    >
      {children}
      <div className="absolute inset-y-0 right-0.5 flex items-center opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100">
        {tool("Переименовать", Pencil, rename)}
        {tool("Удалить", Trash2, remove)}
      </div>
    </div>
  )
  if (onMenu) return line
  return (
    <Menu>
      <MenuTrigger asChild>{line}</MenuTrigger>
      <MenuContent>
        <MenuItem onSelect={rename}>Переименовать</MenuItem>
        <MenuItem onSelect={remove}>Удалить</MenuItem>
      </MenuContent>
    </Menu>
  )
}
