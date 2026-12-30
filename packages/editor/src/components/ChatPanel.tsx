import { useEffect, useRef, useState } from "react"
import { ChevronDown, Ellipsis, Layers2, LoaderCircle, Maximize2, MessageSquare, Minimize2, Plus } from "lucide-react"

import type { Send } from "@/App"
import { Composer } from "@/components/Composer"
import { Brief, Conversation } from "@/components/Talk"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Panel, PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import type { Model, Task, Where } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { MIN_HEIGHT, MIN_WIDTH, MODELS, PLACES, useModel, type Chat } from "@/lib/chat"
import { useKeyName } from "@/lib/keys"
import { useLive } from "@/lib/live"
import { sentOf, type Pictures } from "@/lib/pictures"
import { isOver, isWorking, newsOf, requestsOf, stateOf } from "@/lib/talks"
import { cn } from "@/lib/utils"

export type Subject = {
  id: string
  name: string
  /** Where else a change of it is seen. */
  reach: string | null
  where: Where
}

function TaskLine({ task: t, model, on, onOpen }: { task: Task; model: Model; on: boolean; onOpen(): void }) {
  // Variants of one request are one line.
  const variants = t.group ? model.tasks.filter((o) => o.group === t.group) : []
  const ready = variants.filter((o) => o.status === "review").length
  const running = variants.some(isWorking) || t.status === "running"
  const live = useLive(t.id)
  const { label, tone } = stateOf(t)
  return (
    <RowButton data-task={t.status} aria-selected={on} size="lg" className="items-start px-2" onClick={onOpen}>
      {running ? <LoaderCircle className="mt-0.5 animate-spin" /> : t.group ? <Layers2 className="mt-0.5" /> : <MessageSquare className="mt-0.5" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-foreground">{t.text}</span>
        <span className="truncate text-xs text-muted-foreground">
          {t.status === "running" && live ? live.step : t.label}
        </span>
      </span>
      {t.group ? <Badge variant={ready ? "custom" : "component"}>{ready ? `Готово ${ready} из ${variants.length}` : "Варианты"}</Badge> : <Badge variant={tone}>{label}</Badge>}
    </RowButton>
  )
}

type Props = {
  chat: Chat
  onChange(change: (chat: Chat) => Chat): void
  onGrow(): void
  /** The active area of the window. */
  on: boolean
  model: Model
  busy: boolean
  /** The selected element, or the page when nothing is selected. */
  subject: Subject | null
  opened: string | null
  focus: number
  /** Words that were typed somewhere else, to go on with here. */
  asked: string | null
  onAsked(): void
  talking: number
  pictures: Pictures
  onShoot?(): void
  onSite?(files: File[]): void
  /** What has been read of each talk. */
  read: string[]
  onRead(news: string): void
  /** How much of the site the answer over the line hides from below. */
  onLift(height: number): void
  send: Send
  say(text: string, bad?: boolean): void
  onOpen(task: Task | null): void
}

/** Everything said to Claude about this site, next to the site itself. */
export function ChatPanel({ chat, onChange, onGrow, on, model, busy, subject, opened, focus, asked, onAsked, talking, pictures, onShoot, onSite, read, onRead, onLift, send, say, onOpen }: Props) {
  const { place, wide } = chat
  const nameOf = useKeyName()
  const [claude, setClaude] = useModel()
  const [text, setText] = useState("")
  const begun = useRef("")
  useEffect(() => {
    if (!asked) return
    const last = begun.current
    // What the person has typed here already stays.
    setText((t) => (t.trim() && t !== last ? `${t.trimEnd()}\n${asked}` : asked))
    begun.current = asked
    onAsked()
  }, [asked])
  const voice = model.speech && { speech: model.speech, words: [...new Set(model.insertable.map((c) => c.name))], call: talking, say }
  const box = useRef<HTMLDivElement>(null)
  const stack = useRef<HTMLDivElement>(null)
  const task = model.tasks.find((t) => t.id === opened)
  const requests = requestsOf(model.tasks)
  /** Over the line under the site stands only the last answer, until more is asked for. */
  const [sheet, setSheet] = useState<"list" | "whole" | null>(null)
  /** The call to the field that ended with folding. A field that appears after it leaves the keyboard to the page. */
  const [answered, setAnswered] = useState(0)
  const call = focus === answered ? 0 : focus
  // Back to the site: it is seen again, with no more than the last answer over it.
  useEffect(() => {
    if (on) return
    setSheet(null)
    setAnswered(focus)
  }, [on])
  const news = task && isOver(task) && !(place === "line" && sheet === "list") ? newsOf(task) : ""
  useEffect(() => {
    if (news) onRead(news)
  }, [news])
  useEffect(() => {
    const at = stack.current
    if (place !== "line" || !at) return onLift(0)
    // What is higher than the strip stands over the site: an answer, or a field with a picture and several lines.
    const observer = new ResizeObserver(() => onLift(Math.max(0, at.offsetHeight - at.parentElement!.offsetHeight)))
    observer.observe(at)
    return () => {
      observer.disconnect()
      onLift(0)
    }
  }, [place])
  /** The keyboard goes back to the page together with the look. */
  const fold = () => {
    setSheet(null)
    setAnswered(focus)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  const unread = requests.filter((t) => isOver(t) && !read.includes(newsOf(t)))
  const pickModel = (id: string) => setClaude(id)

  const menu = (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Настройки чата" title="Настройки чата">
          <Ellipsis />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60">
        <PanelNote className="px-2 py-1">Модель</PanelNote>
        {MODELS.map(({ id, label, about }) => (
          <PopoverClose asChild key={id}>
            <RowButton aria-selected={id === claude} onClick={() => pickModel(id)}>
              <span className="flex-1">{label}</span>
              <span className="text-xs text-muted-foreground">{about}</span>
            </RowButton>
          </PopoverClose>
        ))}
        <PanelNote className="mt-1.5 border-t px-2 pt-2.5 pb-1">Место чата</PanelNote>
        {PLACES.map(({ id, label }) => (
          <PopoverClose asChild key={id}>
            <RowButton aria-selected={id === place} onClick={() => onChange((c) => ({ ...c, place: id, wide: false }))}>
              {label}
            </RowButton>
          </PopoverClose>
        ))}
        <div className="mt-1.5 border-t pt-1.5">
          <PopoverClose asChild>
            <RowButton onClick={() => onChange((c) => ({ ...c, hidden: true, wide: false }))}>
              <span className="flex-1">Скрыть чат</span>
              <span className="text-xs text-muted-foreground">вернёт {nameOf("claude") || "кнопка наверху"}</span>
            </RowButton>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
  const tools = (
    <>
      {menu}
      {place !== "line" && (
        <Tooltip label={wide ? "Уменьшить" : "Расширить"} command="grow">
          <Button variant="ghost" size="icon-sm" aria-label={wide ? "Уменьшить чат" : "Расширить чат"} onClick={onGrow}>
            {wide ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </Tooltip>
      )}
      <Tooltip label={place === "line" ? "Свернуть" : "Свернуть в строку"}>
        <Button variant="ghost" size="icon-sm" aria-label="Свернуть чат" onClick={() => (place === "line" ? setSheet(null) : onChange((c) => ({ ...c, place: "line", wide: false })))}>
          <ChevronDown />
        </Button>
      </Tooltip>
    </>
  )
  const list = requests.map((t) => (
    <TaskLine
      key={t.id}
      task={t}
      model={model}
      on={Boolean(task) && (t === task || (Boolean(t.group) && t.group === task!.group))}
      onOpen={() => {
        onOpen(t)
        // Variants are chosen on the site, which the list would cover.
        t.group ? fold() : setSheet("whole")
      }}
    />
  ))
  const start = (
    <div className="m-auto flex max-w-sm flex-col items-center gap-1.5 p-4 text-center">
      <p className="font-medium">Что поручить Claude?</p>
      <PanelNote>Выберите элемент {CALLED.at} или пишите сразу про всю страницу. Результат сразу появится {CALLED.at}, и его можно вернуть одной кнопкой.</PanelNote>
    </div>
  )
  const whole = task && <Conversation key={task.id} task={task} busy={busy} send={send} onBack={place === "bottom" ? undefined : () => (onOpen(null), setSheet("list"))} onRemoved={() => onOpen(null)} tools={tools} />
  const working = Boolean(task && isWorking(task))
  const ask = async (about: Subject, words: string, variants: boolean) => {
    const next = await send("task-new", { id: about.id, text: words, label: about.name, where: about.where, variants, pictures: pictures.list.map(sentOf), model: claude })
    const added = next?.tasks.find((t) => !model.tasks.some((o) => o.id === t.id))
    if (added) {
      setSheet(null)
      // Variants are tried on the site itself.
      if (!added.group) onOpen(added)
    }
    return Boolean(next)
  }
  const field = (className: string) => {
    const common = { className, row: place !== "left", text, onText: setText, focus: call, voice, pictures, onShoot, onSite }
    // An open talk goes on. Selecting something else closes it, and then the words are about that.
    if (task)
      return (
        <Composer
          {...common}
          label="Уточнение"
          placeholder={working ? "Claude работает, но можно дописать" : task.status === "answered" ? "Ответить Claude" : "Что сделать иначе?"}
          about={task.label}
          onStop={working ? () => send("task-stop", { id: task.id }) : undefined}
          onSubmit={async (words) => Boolean(await send("task-more", { id: task.id, text: words, pictures: pictures.list.map(sentOf), model: claude }))}
        />
      )
    return (
      subject && (
        <Composer
          {...common}
          label="Задача для Claude"
          placeholder="Что изменить?"
          about={subject.name + (subject.reach ? ` · ${subject.reach}` : "")}
          copies={subject.reach ? 1 : subject.where.nth?.[1]}
          onSubmit={(words) => ask(subject, words, false)}
          onVariants={(words) => ask(subject, words, true)}
        />
      )
    )
  }

  if (place === "line") {
    const others = requests.filter((t) => t !== task)
    const busyNow = model.tasks.some((t) => t !== task && isWorking(t))
    return (
      // A strip of its own under the site, so nothing of the site is ever behind the field. What there is to read stands over it only while it is being read.
      <div data-chat="line" className="relative z-20 h-12 shrink-0">
        <div ref={stack} className="absolute bottom-0 left-1/2 flex w-full max-w-2xl -translate-x-1/2 flex-col">
          <div data-above="">
            {(sheet === "list" && requests.length > 0) || task ? (
              <div className="pb-2">
                {sheet === "list" ? (
                  <Panel className="max-h-[55vh] shadow-lg">
                    <header className="flex h-10 shrink-0 items-center gap-1 pr-1.5 pl-3.5">
                      <span className="flex-1 font-medium">Задачи</span>
                      {tools}
                    </header>
                    <div className="min-h-0 overflow-y-auto p-1.5 pt-0">{list}</div>
                  </Panel>
                ) : sheet === "whole" ? (
                  <Panel className="max-h-[55vh] shadow-lg">{whole}</Panel>
                ) : (
                  <Brief task={task!} busy={busy} send={send} onWhole={() => setSheet("whole")} onClose={() => (onOpen(null), fold())} />
                )}
              </div>
            ) : null}
          </div>
          <div className="relative">
            {/* An edge for as long as the field is higher than its strip: over a site of its own colour it would be lost. */}
            <div aria-hidden className="pointer-events-none absolute inset-0 [container-type:size]">
              <div className="size-full rounded-xl [@container_(height>3rem)]:shadow-lg [@container_(height>3rem)]:ring-1 [@container_(height>3rem)]:ring-border" />
            </div>
            <Panel docked data-on={on || undefined} className="flex-row items-end rounded-xl bg-input p-0.5">
              {requests.length > 0 ? (
                <Tooltip label={sheet ? "Свернуть" : unread.length ? "Claude ответил" : "Задачи"}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mb-1.5 gap-1 px-1.5"
                    aria-label={sheet ? "Свернуть задачи" : "Показать задачи"}
                    onClick={() => {
                      if (sheet) return fold()
                      if (unread.length !== 1) return setSheet("list")
                      onOpen(unread[0])
                    }}
                  >
                    {busyNow ? <LoaderCircle className="animate-spin text-component" /> : <MessageSquare />}
                    <span className={cn("text-xs tabular-nums", unread.length > 0 && "text-custom")}>{unread.length ? "Ответ" : others.length || requests.length}</span>
                  </Button>
                </Tooltip>
              ) : (
                <span className="mb-1.5 flex">{menu}</span>
              )}
              {field("min-w-0 flex-1 border-0 bg-transparent")}
            </Panel>
          </div>
        </div>
      </div>
    )
  }

  const bottom = place === "bottom"
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const own = box.current!.getBoundingClientRect()
    const size = bottom ? own.bottom - e.clientY : e.clientX - own.left
    const most = bottom ? window.innerHeight * 0.7 : box.current!.parentElement!.offsetWidth * 0.6
    const next = Math.round(Math.max(bottom ? MIN_HEIGHT : MIN_WIDTH, Math.min(size, most)))
    onChange((c) => ({ ...c, wide: false, [bottom ? "height" : "width"]: next }))
  }
  const header = (
    <header className="flex h-10 shrink-0 items-center gap-1 pr-1.5 pl-3.5">
      <span className="flex-1 font-medium">{bottom && requests.length ? "Новая задача" : "Claude"}</span>
      {tools}
    </header>
  )
  return (
    <div
      ref={box}
      data-chat={place}
      className={cn("relative flex min-h-0 shrink-0", bottom ? "max-h-7/10 px-2 pb-2" : "max-w-3/5", wide && (bottom ? "h-3/5" : "w-1/2"))}
      style={wide ? undefined : bottom ? { height: chat.height } : { width: chat.width }}
    >
      <div
        role="separator"
        aria-orientation={bottom ? "horizontal" : "vertical"}
        aria-label={bottom ? "Высота чата" : "Ширина чата"}
        className={cn("absolute z-10 rounded-sm hover:bg-secondary", bottom ? "inset-x-5 -top-2 h-2 cursor-row-resize" : "inset-y-3 -right-2 w-2 cursor-col-resize")}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
      />
      <Panel docked data-on={on || undefined} className={cn("flex-1", bottom && "flex-row")}>
        {bottom && requests.length > 0 && (
          <div className="flex w-72 shrink-0 flex-col">
            <header className="flex h-10 shrink-0 items-center gap-1 pr-1.5 pl-3.5">
              <span className="flex-1 font-medium">Задачи</span>
              <Button variant="ghost" size="icon-sm" aria-label="Новая задача" title="Новая задача" disabled={!task} onClick={() => onOpen(null)}>
                <Plus />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5 pt-0">{list}</div>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {whole ?? (
            <>
              {header}
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1.5 pt-0">{!bottom && requests.length ? list : start}</div>
            </>
          )}
          <div className="mx-auto w-full max-w-3xl shrink-0 px-2 pb-2">{field("")}</div>
        </div>
      </Panel>
    </div>
  )
}
