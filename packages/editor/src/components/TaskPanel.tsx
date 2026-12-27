import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ArrowUp, Check, CircleAlert, Code, Layers2, LoaderCircle, MessageSquare, RotateCw, Sparkles, Square, SquareDashedMousePointer, Trash2, X } from "lucide-react"

import type { Send } from "@/App"
import { DiffFile } from "@/components/DiffFile"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CanvasNote, PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Textarea } from "@/components/ui/textarea"
import type { Model, Task } from "@/lib/api"
import { cn } from "@/lib/utils"
import { places } from "@/lib/words"

const STATUS: Record<Task["status"], { label: string; tone: "default" | "component" | "custom" | "success" | "destructive" }> = {
  waiting: { label: "Ждёт", tone: "default" },
  running: { label: "В работе", tone: "component" },
  review: { label: "Проверьте", tone: "custom" },
  answered: { label: "Ответ", tone: "custom" },
  done: { label: "Принята", tone: "success" },
  failed: { label: "Не вышло", tone: "destructive" },
}

const isWorking = (t: Task) => t.status === "running" || t.status === "waiting"

/** One task for each request: of several variants only the first. */
export const requestsOf = (tasks: Task[]) => tasks.filter((t, i) => !t.group || tasks.findIndex((o) => o.group === t.group) === i)

type ComposerProps = {
  label: string
  placeholder: string
  /** What the words are about, shown under them. */
  about?: string
  focus?: number
  /** Claude is at work: the round button stops it. */
  onStop?(): void
  onSubmit(text: string): Promise<boolean>
  onVariants?(text: string): Promise<boolean>
  className?: string
}

/** The field where Claude is told what to do. Enter sends, Shift+Enter starts a new line. */
export function Composer({ label, placeholder, about, focus, onStop, onSubmit, onVariants, className }: ComposerProps) {
  const [text, setText] = useState("")
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (focus) field.current?.focus()
  }, [focus])
  const submit = async () => {
    if (text.trim() && (await onSubmit(text.trim()))) setText("")
  }
  return (
    <form
      className={cn("flex flex-col rounded-xl border bg-input focus-within:border-ring", className)}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <Textarea
        ref={field}
        value={text}
        aria-label={label}
        placeholder={placeholder}
        className="min-h-14 border-0 bg-transparent px-3 pt-2.5"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
      />
      <div className="flex items-center gap-1 p-1.5">
        {about && (
          <span className="flex h-7 min-w-0 items-center gap-1.5 px-1.5 text-xs text-muted-foreground" title={about}>
            <SquareDashedMousePointer className="size-3.5 shrink-0" />
            <span className="truncate">{about}</span>
          </span>
        )}
        <span className="flex-1" />
        {onVariants && (
          <Button variant="ghost" size="sm" title="Три отдельные задачи. Можно без слов: Claude сам предложит, как сделать лучше" onClick={async () => (await onVariants(text.trim())) && setText("")}>
            <Layers2 />
            Три варианта
          </Button>
        )}
        {onStop ? (
          <Button size="icon-sm" aria-label="Остановить" title="Остановить" onClick={onStop}>
            <Square />
          </Button>
        ) : (
          <Button type="submit" size="icon-sm" aria-label="Поручить" title="Поручить (Enter)" disabled={!text.trim()}>
            <ArrowUp />
          </Button>
        )}
      </div>
    </form>
  )
}

type Subject = { id: string; name: string; usages: number }

/** A request about an element of the page that Claude Code turns into code. */
export function NewTask({ subject, focus, send, onSent, className }: { subject: Subject; focus: number; send: Send; onSent?(model: Model): void; className?: string }) {
  const { id, name, usages } = subject
  const ask = async (text: string, variants: boolean) => {
    const next = await send("task-new", { id, text, label: name, variants })
    if (next) onSent?.(next)
    return Boolean(next)
  }
  return (
    <Composer
      className={className}
      label="Задача для Claude"
      placeholder="Что изменить?"
      about={name + (usages > 1 ? ` · в ${places(usages)}` : "")}
      focus={focus}
      onSubmit={(text) => ask(text, false)}
      onVariants={(text) => ask(text, true)}
    />
  )
}

function TaskLine({ task: t, model, onOpen }: { task: Task; model: Model; onOpen(): void }) {
  // Variants of one request are one line.
  const variants = t.group ? model.tasks.filter((o) => o.group === t.group) : []
  const ready = variants.filter((o) => o.status === "review").length
  const running = variants.some(isWorking) || t.status === "running"
  return (
    <RowButton data-task={t.status} size="lg" className="items-start px-2" onClick={onOpen}>
      {running ? <LoaderCircle className="mt-0.5 animate-spin" /> : t.group ? <Layers2 className="mt-0.5" /> : <MessageSquare className="mt-0.5" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-foreground">{t.text}</span>
        <span className="truncate text-xs text-muted-foreground">{t.step || t.label}</span>
      </span>
      {t.group ? <Badge variant={ready ? "custom" : "component"}>{ready ? `Готово ${ready} из ${variants.length}` : "Варианты"}</Badge> : <Badge variant={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>}
    </RowButton>
  )
}

const Said = ({ children }: { children: ReactNode }) => <p className="ml-8 self-end rounded-xl bg-secondary px-3 py-2 wrap-break-word whitespace-pre-wrap">{children}</p>

/** One request as a conversation: what was asked, what Claude did and said, what to do with it. */
function Conversation({ task, busy, focus, send, onBack }: { task: Task; busy: boolean; focus: number; send: Send; onBack(): void }) {
  const working = isWorking(task)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => void end.current?.scrollIntoView({ block: "nearest" }), [task.status, task.more.length, task.step])
  const act = async (name: string) => {
    if (await send(name, { id: task.id, group: task.group })) onBack()
  }
  return (
    <>
      <div className="flex shrink-0 items-center gap-1 px-1.5 pt-1.5">
        <Button variant="ghost" size="icon-sm" aria-label="Все задачи" title="Все задачи" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <span className="min-w-0 flex-1 truncate font-medium" title={`${task.file}:${task.line}`}>
          {task.variant ? `${task.label}: вариант ${task.variant}` : task.label}
        </span>
        <Badge variant={STATUS[task.status].tone}>{STATUS[task.status].label}</Badge>
        <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={task.status === "review" ? "Отклонить" : "Удалить"} title={task.status === "review" ? "Отклонить" : "Удалить"} onClick={() => act("task-remove")}>
          <Trash2 />
        </Button>
      </div>
      <div data-conversation="" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {[task.text, ...task.more].map((text, i) => (
          <Said key={i}>{text}</Said>
        ))}
        {working && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <LoaderCircle className="size-4 shrink-0 animate-spin text-component" />
            <span className="truncate">{task.step || "Ждёт своей очереди"}</span>
          </p>
        )}
        {task.answer && <p className={cn("wrap-break-word whitespace-pre-wrap select-text", task.status === "failed" && "text-destructive")}>{task.answer}</p>}
        {task.files.map((f) => (
          <DiffFile key={f.file} folded {...f} />
        ))}
        {task.status === "done" && <PanelNote>Изменения приняты и лежат в списке правок.</PanelNote>}
        {task.status === "review" && (
          <Button className="self-start" disabled={busy} onClick={() => act(task.group ? "variant-try" : "task-accept")}>
            <Check />
            Показать на сайте
          </Button>
        )}
        {task.status === "failed" && (
          <Button variant="secondary" className="self-start" onClick={() => send("task-more", { id: task.id })}>
            <RotateCw />
            Повторить
          </Button>
        )}
        <div ref={end} />
      </div>
      <Composer
        className="m-2 shrink-0"
        label="Уточнение"
        placeholder={working ? "Claude работает" : "Что сделать иначе?"}
        focus={focus}
        onStop={working ? () => send("task-stop", { id: task.id }) : undefined}
        onSubmit={async (text) => !working && Boolean(await send("task-more", { id: task.id, text }))}
      />
    </>
  )
}

type ClaudeProps = {
  model: Model
  busy: boolean
  /** The selected element, or the page when nothing is selected. */
  subject: Subject | null
  opened: string | null
  focus: number
  send: Send
  onOpen(task: Task | null): void
}

/** Everything said to Claude about this site, next to the site itself. */
export function ClaudePanel({ model, busy, subject, opened, focus, send, onOpen }: ClaudeProps) {
  const task = model.tasks.find((t) => t.id === opened)
  if (task) return <Conversation key={task.id} task={task} busy={busy} focus={focus} send={send} onBack={() => onOpen(null)} />
  const requests = requestsOf(model.tasks)
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1.5">
        {requests.map((t) => (
          <TaskLine key={t.id} task={t} model={model} onOpen={() => onOpen(t)} />
        ))}
        {!requests.length && (
          <div className="m-auto flex max-w-60 flex-col items-center gap-2 p-4 text-center">
            <Sparkles className="size-5 text-component" />
            <p className="font-medium">Что поручить Claude?</p>
            <PanelNote>Выберите элемент на сайте или пишите сразу про всю страницу. Claude работает с копией проекта: сначала вы увидите результат, потом решите.</PanelNote>
          </div>
        )}
      </div>
      {subject && (
        <NewTask
          className="m-2 shrink-0"
          subject={subject}
          focus={focus}
          send={send}
          onSent={(next) => {
            const added = next.tasks.find((t) => !model.tasks.some((o) => o.id === t.id))
            // Variants are tried on the site itself.
            if (added && !added.group) onOpen(added)
          }}
        />
      )}
    </>
  )
}

const USUAL = "usual"

/** Several answers to one request, tried on right on the site. The one that is on the page when the choice ends stays. */
export function VariantNote({ model, group, busy, send, onCode, onClose }: { model: Model; group: string; busy: boolean; send: Send; onCode(task: Task): void; onClose(): void }) {
  const variants = model.tasks.filter((t) => t.group === group)
  const shown = variants.find((t) => model.edits.some((e) => e.pair === t.id))
  const working = variants.some(isWorking)
  return (
    <CanvasNote data-variants="">
      <span className="max-w-64 truncate" title={shown?.answer || variants[0].text}>
        {shown?.answer || (working ? "Claude готовит варианты" : variants[0].text)}
      </span>
      <Segmented aria-label="Варианты" disabled={busy} className="pointer-events-auto" value={shown?.id ?? USUAL} onValueChange={(id) => send("variant-try", { group, id: id === USUAL ? null : id })}>
        <SegmentedItem value={USUAL} title="Без вариантов (0)">
          Как было
        </SegmentedItem>
        {variants.map((t) => (
          <SegmentedItem key={t.id} value={t.id} disabled={t.status !== "review"} aria-label={`Вариант ${t.variant}`} title={t.status === "review" ? `Вариант ${t.variant} (${t.variant})` : t.step || t.answer || "Ждёт своей очереди"}>
            {isWorking(t) ? <LoaderCircle className="animate-spin" /> : t.status !== "review" && <CircleAlert />}
            {t.variant}
          </SegmentedItem>
        ))}
      </Segmented>
      <Button
        size="sm"
        disabled={!shown || busy}
        onClick={async () => {
          if (await send("variant-keep", { group })) onClose()
        }}
      >
        <Check />
        Оставить
      </Button>
      {shown && (
        <Button variant="ghost" size="icon-sm" aria-label="Код варианта" title="Код варианта" onClick={() => onCode(shown)}>
          <Code />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Убрать все варианты"
        title="Убрать все варианты"
        disabled={busy}
        onClick={async () => {
          if (await send("variant-drop", { group })) onClose()
        }}
      >
        <Trash2 />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Свернуть" title="Свернуть: варианты останутся в задачах" onClick={onClose}>
        <X />
      </Button>
    </CanvasNote>
  )
}
