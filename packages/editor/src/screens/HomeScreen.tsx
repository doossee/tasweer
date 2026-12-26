import { useEffect, useState } from "react"
import { ArrowUpRight, ChevronRight, Component, Folder, FolderPlus, GitBranch, LoaderCircle, Palette, Play, ScanSearch, Trash2 } from "lucide-react"

import { StatusDot } from "@/components/StatusDot"
import { ThemeButton } from "@/components/ThemeButton"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Panel, PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import { inDesktop } from "@/lib/desktop"
import { forgetProject, getProjects, openProject, type Model, type OtherProject } from "@/lib/api"
import { plural, STATUS, when } from "@/lib/words"

type Props = { model: Model; /** Without an id: go on where the site was left. */
  onOpen(id?: string): void; onRemove(id: string): void; say(text: string, bad?: boolean): void }

export function HomeScreen({ model, onOpen, onRemove, say }: Props) {
  const [projects, setProjects] = useState<OtherProject[]>([])
  useEffect(() => {
    getProjects().then((r) => setProjects(r.projects), () => {})
  }, [])
  const [folder, setFolder] = useState("")
  const [starting, setStarting] = useState<string | null>(null)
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
  const findings = new Set([...model.custom, ...model.strays].map((c) => c.id)).size
  const system = Object.values(model.components).filter((c) => c.system && c.exported).length

  return (
    <div className="h-full overflow-y-auto">
      <div className="fixed top-3 right-3">
        <ThemeButton />
      </div>
      <main className="mx-auto flex max-w-2xl flex-col gap-10 px-6 py-24">
        <h1 className="text-center text-4xl font-light tracking-tight">Что меняем?</h1>

        <Panel className="gap-5 p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-secondary">
              <Folder className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-medium">{model.project.name}</h2>
              <p className="truncate text-xs text-muted-foreground">{model.project.root}</p>
            </div>
            <Badge variant="success">{model.project.url?.replace(/^https?:\/\/|\/$/g, "") ?? "запущен"}</Badge>
          </div>
          <Button size="lg" onClick={() => onOpen()}>
            Открыть сайт
          </Button>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Component className="size-3.5" />
              {plural(system, "компонент", "компонента", "компонентов")}
            </span>
            <span className="flex items-center gap-1.5">
              <Palette className="size-3.5" />
              {plural(model.colors.length, "цвет", "цвета", "цветов")} в токенах
            </span>
            <span className="flex items-center gap-1.5">
              <ScanSearch className="size-3.5" />
              {findings ? `${plural(findings, "место", "места", "мест")} мимо системы` : "всё по системе"}
            </span>
            {model.git.branch && (
              <span className="flex items-center gap-1.5">
                <GitBranch className="size-3.5" />
                {model.git.branch}
              </span>
            )}
          </div>
        </Panel>

        {model.sessions.length > 0 && (
          <section className="flex flex-col gap-1">
            <PanelNote className="px-3 pb-1">Наборы правок</PanelNote>
            {model.sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-1">
                <RowButton data-session={s.id} size="lg" onClick={() => onOpen(s.id)}>
                  <StatusDot status={s.status} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-foreground">{s.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {STATUS[s.status].label}
                      {s.edits > 0 && ` · ${plural(s.edits, "правка", "правки", "правок")}`}
                      {s.commit && ` · ${s.branch}`}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">{when(s.updated)}</span>
                  <ChevronRight className="text-muted-foreground" />
                </RowButton>
                <Tooltip label={s.edits ? "Удалить вместе с правками" : "Удалить"}>
                  <Button variant="ghost" size="icon" aria-label={`Удалить ${s.name}`} onClick={() => onRemove(s.id)}>
                    <Trash2 />
                  </Button>
                </Tooltip>
              </div>
            ))}
          </section>
        )}

        {!inDesktop && <section className="flex flex-col gap-1">
          <PanelNote className="px-3 pb-1">Другие проекты</PanelNote>
          {projects.map((p) => (
            <div key={p.root} className="flex items-center gap-1">
              <RowButton data-project={p.name} size="lg" disabled={Boolean(starting)} onClick={() => (p.running ? location.assign(new URL("__tasweer/", p.url)) : start(p.root))}>
                <Folder />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-foreground">{p.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{p.root}</span>
                </span>
                <span className="text-xs text-muted-foreground">{starting === p.root ? "Запускается" : p.running ? "Открыть" : "Запустить"}</span>
                {starting === p.root ? <LoaderCircle className="animate-spin" /> : p.running ? <ArrowUpRight /> : <Play />}
              </RowButton>
              <Tooltip label="Убрать из списка">
                <Button variant="ghost" size="icon" aria-label={`Убрать ${p.name} из списка`} onClick={() => forgetProject(p.root).then((r) => setProjects(r.projects), () => {})}>
                  <Trash2 />
                </Button>
              </Tooltip>
            </div>
          ))}
          <form
            className="flex gap-2 px-3 pt-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (folder.trim()) start(folder.trim())
            }}
          >
            <Input aria-label="Папка проекта" placeholder="~/Projects/my-app" className="font-mono text-xs" value={folder} disabled={Boolean(starting)} onChange={(e) => setFolder(e.target.value)} />
            <Button type="submit" variant="secondary" disabled={!folder.trim() || Boolean(starting)}>
              {starting === folder.trim() ? <LoaderCircle className="animate-spin" /> : <FolderPlus />}
              Добавить проект
            </Button>
          </form>
          <PanelNote className="px-3 pt-1">React и Vite 5 или новее, зависимости установлены. Компоненты, стили и порт найдутся сами.</PanelNote>
        </section>}
      </main>
    </div>
  )
}
