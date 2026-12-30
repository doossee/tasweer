import { useEffect, useState } from "react"
import { FolderPlus, LoaderCircle, X } from "lucide-react"

import type { Send } from "@/App"
import { Sidebar, type SidebarProject } from "@/components/Sidebar"
import { ThemeButton } from "@/components/ThemeButton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { forgetProject, getProjects, openProject, type Model, type OtherProject } from "@/lib/api"
import type { List } from "@/lib/list"

/** The list of projects when Tasweer is open in a browser: each project is a site of its own there. */
export function ProjectsSidebar({ model, list, send, say }: { model: Model; list: List; send: Send; say(text: string, bad?: boolean): void }) {
  const [others, setOthers] = useState<OtherProject[]>([])
  const [folder, setFolder] = useState("")
  const [starting, setStarting] = useState<string | null>(null)
  useEffect(() => {
    getProjects().then((r) => setOthers(r.projects), () => {})
  }, [])
  const start = async (root: string) => {
    setStarting(root)
    try {
      const { url } = await openProject(root)
      location.assign(new URL("__tasweer/", url))
    } catch (error) {
      say((error as Error).message, true)
    } finally {
      setStarting(null)
    }
  }
  const { root, name } = model.project
  const projects: SidebarProject[] = [
    { root, name, note: "Открыт", tone: "on", sessions: model.sessions, session: model.session },
    ...others.map((p): SidebarProject => ({ root: p.root, name: p.name, note: p.running ? "Запущен" : "Остановлен", tone: starting === p.root ? "busy" : p.running ? "on" : "off", sessions: [], session: null })),
  ]
  return (
    <Sidebar
      projects={projects}
      active={root}
      on={list.active}
      onHide={list.toggle}
      onOpen={(at, { id, fresh } = {}) => {
        if (at === root) {
          if (fresh) send("session-new")
          else if (id && id !== model.session) send("session-open", { id })
          return
        }
        const other = others.find((p) => p.root === at)
        if (other?.running) location.assign(new URL(`__tasweer/${fresh ? "?new" : ""}`, other.url))
        else if (!starting) start(at)
      }}
      // Only the open project tells of its sets here.
      onRename={(_, id, name) => send("session-rename", { id, name })}
      onRemove={(_, id) => send("session-remove", { id })}
      menu={(p) =>
        p.root !== root && (
          <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Убрать ${p.name} из списка`} title="Убрать из списка" onClick={() => forgetProject(p.root).then((r) => setOthers(r.projects), () => {})}>
            <X />
          </Button>
        )
      }
      add={
        <Popover>
          <PopoverTrigger asChild>
            <RowButton className="gap-3 px-3 text-foreground">
              <FolderPlus />
              Открыть проект
            </RowButton>
          </PopoverTrigger>
          <PopoverContent className="w-80">
            <form
              className="flex flex-col gap-2 p-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                if (folder.trim()) start(folder.trim())
              }}
            >
              <div className="flex gap-2">
                <Input autoFocus aria-label="Папка проекта" placeholder="~/Projects/my-app" className="font-mono text-xs" value={folder} disabled={Boolean(starting)} onChange={(e) => setFolder(e.target.value)} />
                <Button type="submit" disabled={!folder.trim() || Boolean(starting)}>
                  {starting && <LoaderCircle className="animate-spin" />}
                  Открыть
                </Button>
              </div>
              <PanelNote>Сайт на React, Vue, Svelte, Angular, Astro, Next.js или Nuxt либо приложение на Flutter, зависимости установлены. Компоненты, стили и порт найдутся сами.</PanelNote>
            </form>
          </PopoverContent>
        </Popover>
      }
    >
      <ThemeButton />
    </Sidebar>
  )
}
