import { useEffect, useRef, useState } from "react"
import { Check, CircleAlert, Code, Layers2, LoaderCircle, MessageSquare, RotateCw, Sparkles, Square, Trash2, X } from "lucide-react"

import type { Send } from "@/App"
import { DiffFile } from "@/components/DiffFile"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { CanvasNote, PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Textarea } from "@/components/ui/textarea"
import type { Model, Task } from "@/lib/api"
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

function TaskForm({ label, placeholder, button, focus, onSubmit, onVariants }: { label: string; placeholder: string; button: string; focus?: number; onSubmit(text: string): Promise<boolean>; onVariants?(text: string): Promise<boolean> }) {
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
      className="flex flex-col gap-2"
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
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
      />
      <div className="flex gap-2">
        <Button type="submit" variant="component" className="flex-1" disabled={!text.trim()}>
          <Sparkles />
          {button}
        </Button>
        {onVariants && (
          <Button variant="secondary" title="Можно без слов: Claude сам предложит, как сделать лучше" onClick={async () => (await onVariants(text.trim())) && setText("")}>
            <Layers2 />
            Три варианта
          </Button>
        )}
      </div>
    </form>
  )
}

/** A comment on the selected element that Claude Code turns into code. */
export function NewTask({ id, name, usages, focus, send, onSent }: { id: string; name: string; usages: number; focus: number; send: Send; onSent?(): void }) {
  const ask = async (text: string, variants: boolean) => {
    const sent = Boolean(await send("task-new", { id, text, label: name, variants }))
    if (sent) onSent?.()
    return sent
  }
  return (
    <PanelSection data-section="task">
      <PanelTitle>Задача для Claude</PanelTitle>
      <TaskForm
        label="Задача для Claude"
        placeholder="Что изменить в этом элементе?"
        button="Поручить"
        focus={focus}
        onSubmit={(text) => ask(text, false)}
        onVariants={(text) => ask(text, true)}
      />
      <PanelNote>
        Claude Code работает с копией проекта. Сначала вы увидите изменения, потом решите. Три варианта – это три отдельные задачи.
        {usages > 1 && ` Элемент стоит в ${places(usages)}.`}
      </PanelNote>
    </PanelSection>
  )
}

export function TaskList({ model, onOpen }: { model: Model; onOpen(task: Task): void }) {
  if (!model.tasks.length) return <PanelNote className="p-3">Выберите элемент на сайте, нажмите C и напишите, что изменить. Задачу выполнит Claude Code.</PanelNote>
  // Variants of one request are one line.
  return requestsOf(model.tasks).map((t) => {
    const variants = t.group ? model.tasks.filter((o) => o.group === t.group) : []
    const ready = variants.filter((o) => o.status === "review").length
    const running = variants.some(isWorking) || t.status === "running"
    return (
      <RowButton key={t.id} data-task={t.status} size="lg" className="items-start px-2" onClick={() => onOpen(t)}>
        {running ? <LoaderCircle className="mt-0.5 animate-spin" /> : t.group ? <Layers2 className="mt-0.5" /> : <MessageSquare className="mt-0.5" />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-foreground">{t.text}</span>
          <span className="truncate text-xs text-muted-foreground">{t.step || t.label}</span>
        </span>
        {t.group ? <Badge variant={ready ? "custom" : "component"}>{ready ? `Готово ${ready} из ${variants.length}` : "Варианты"}</Badge> : <Badge variant={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>}
      </RowButton>
    )
  })
}

export function TaskDialog({ task, busy, send, onClose }: { task: Task; busy: boolean; send: Send; onClose(): void }) {
  const working = isWorking(task)
  const act = async (name: string) => {
    if (await send(name, { id: task.id, group: task.group })) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={task.variant ? `${task.label}: вариант ${task.variant}` : task.label}>
        <div className="grid min-h-0 flex-1 grid-cols-3">
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto border-r p-4">
            <Badge variant={STATUS[task.status].tone}>{STATUS[task.status].label}</Badge>
            {[task.text, ...task.more].map((text, i) => (
              <p key={i} className="wrap-break-word whitespace-pre-wrap">
                {text}
              </p>
            ))}
            <PanelNote className="font-mono break-all">
              {task.file}:{task.line}
            </PanelNote>
            {task.answer && (
              <div className="flex flex-col gap-1 border-t pt-4">
                <PanelNote>{task.status === "failed" ? "Причина" : "Ответ Claude"}</PanelNote>
                <p className="wrap-break-word whitespace-pre-wrap">{task.answer}</p>
              </div>
            )}
            {!working && (
              <TaskForm
                label="Уточнение"
                placeholder="Что сделать иначе?"
                button={task.status === "done" ? "Поручить ещё" : "Уточнить и повторить"}
                onSubmit={async (text) => Boolean(await send("task-more", { id: task.id, text }))}
              />
            )}
          </div>
          <div className="col-span-2 flex min-h-60 min-w-0 flex-col gap-3 overflow-y-auto p-3">
            {task.files.map((f) => (
              <DiffFile key={f.file} {...f} />
            ))}
            {!task.files.length && (
              <PanelNote className="m-auto">
                {working ? task.step || "Ждёт своей очереди" : task.status === "done" ? "Изменения приняты и лежат в списке изменений" : "Изменений в коде нет"}
              </PanelNote>
            )}
          </div>
        </div>
        <footer className="flex items-center gap-2 border-t p-3">
          <Button variant="destructive" disabled={busy} onClick={() => act("task-remove")}>
            <Trash2 />
            {task.status === "review" ? "Отклонить" : "Удалить"}
          </Button>
          <span className="flex-1" />
          {working && (
            <Button variant="secondary" onClick={() => send("task-stop", { id: task.id })}>
              <Square />
              Остановить
            </Button>
          )}
          {task.status === "failed" && (
            <Button variant="secondary" onClick={() => send("task-more", { id: task.id })}>
              <RotateCw />
              Повторить
            </Button>
          )}
          {task.status === "review" && (
            <Button disabled={busy} onClick={() => act(task.group ? "variant-try" : "task-accept")}>
              <Check />
              Показать на сайте
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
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
