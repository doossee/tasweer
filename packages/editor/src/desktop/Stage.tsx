import { Download, ExternalLink, Folder, FolderOpen, Hammer, LoaderCircle, PackageOpen, Play, RotateCw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { desktop, type DesktopProject, type DesktopState } from "@/lib/desktop"

export function Notice({ text }: { text: string }) {
  return (
    <p role="alert" className="mb-4 max-w-md rounded-xl bg-removed px-4 py-2.5 text-center text-pretty text-destructive">
      {text}
    </p>
  )
}

export function Welcome() {
  return (
    <div className="my-auto flex max-w-md flex-col items-center gap-5 text-center">
      <h1 className="text-4xl font-light tracking-tight">Что меняем?</h1>
      <p className="text-pretty text-muted-foreground">Выберите папку проекта или перетащите её сюда. Tasweer сам запустит его и откроет для правки.</p>
      <Button size="lg" onClick={() => desktop.call("pick")}>
        <FolderOpen />
        Открыть проект
      </Button>
      <PanelNote>Сайт на React, Vue, Svelte, Angular, Astro, Next.js или Nuxt либо приложение на Flutter</PanelNote>
    </div>
  )
}

export function Choice({ choice }: { choice: NonNullable<DesktopState["choice"]> }) {
  return (
    <div className="my-auto flex w-full max-w-md flex-col gap-3">
      <h1 className="px-3 text-xl font-medium">Здесь несколько проектов</h1>
      <div>
        {choice.apps.map((app) => (
          <RowButton key={app} size="lg" onClick={() => desktop.call("add", { folder: app })}>
            <Folder />
            <span className="truncate text-foreground">{app.slice(choice.folder.length + 1)}</span>
          </RowButton>
        ))}
      </div>
      <Button variant="secondary" className="self-start" onClick={() => desktop.call("cancel")}>
        Отмена
      </Button>
    </div>
  )
}

const Log = ({ text }: { text: string }) => (text ? <pre className="max-h-64 w-full overflow-auto rounded-xl border bg-card p-3 text-left font-mono text-xs whitespace-pre-wrap text-muted-foreground select-text">{text}</pre> : null)

/** What the app can do itself for a project that does not start. */
const HELP = {
  install: { icon: <Download />, label: "Установить зависимости" },
  upgrade: { icon: <PackageOpen />, label: "Обновить пакеты" },
  generate: { icon: <Hammer />, label: "Сделать недостающий код" },
}

/** What is seen until the site itself appears. */
export function ProjectStatus({ project }: { project: DesktopProject }) {
  const { root, name, status, step, error, needs, log } = project
  // The editor is about to cover this. Anything moving under it would keep the computer busy for nothing.
  if (status === "running") return <p className="my-auto text-muted-foreground">Открывается {name}</p>
  if (status === "starting" || status === "installing") {
    return (
      <div className="my-auto flex w-full max-w-lg flex-col items-center gap-4">
        <LoaderCircle className="size-6 animate-spin text-muted-foreground" />
        <p>{step || `Запускается ${name}`}</p>
        {status === "installing" && <Log text={log} />}
      </div>
    )
  }
  return (
    <div className="my-auto flex w-full max-w-lg flex-col items-center gap-4 text-center">
      <h1 className="text-xl font-medium">{status === "failed" ? `${name} не запустился` : name}</h1>
      {error ? <p className="max-h-64 max-w-full overflow-y-auto wrap-break-word whitespace-pre-wrap text-subtle select-text">{error}</p> : <p className="text-muted-foreground">Проект остановлен</p>}
      {needs === "install" || needs === "upgrade" || needs === "generate" ? (
        <Button onClick={() => desktop.call(needs, { root })}>
          {HELP[needs].icon}
          {HELP[needs].label}
        </Button>
      ) : needs ? (
        <Button onClick={() => desktop.call(needs)}>
          <ExternalLink />
          {needs === "node" ? "Скачать Node.js" : "Как установить Flutter"}
        </Button>
      ) : null}
      <Button variant={needs ? "secondary" : "default"} onClick={() => desktop.call("open", { root })}>
        {status === "failed" ? <RotateCw /> : <Play />}
        {status === "failed" ? "Запустить снова" : "Запустить"}
      </Button>
      {status === "failed" && !log.toLowerCase().includes(error.toLowerCase()) && <Log text={log} />}
    </div>
  )
}
