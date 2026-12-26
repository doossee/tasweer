import { useEffect, useRef, useState } from "react"
import { Check, LoaderCircle, MessageSquare, RotateCw, Sparkles, Square, Trash2 } from "lucide-react"

import type { Send } from "@/App"
import { DiffFile } from "@/components/DiffFile"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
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

function TaskForm({ label, placeholder, button, focus, onSubmit }: { label: string; placeholder: string; button: string; focus?: number; onSubmit(text: string): Promise<boolean> }) {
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
      <Button type="submit" variant="component" disabled={!text.trim()}>
        <Sparkles />
        {button}
      </Button>
    </form>
  )
}

/** A comment on the selected element that Claude Code turns into code. */
export function NewTask({ id, name, usages, focus, send, onSent }: { id: string; name: string; usages: number; focus: number; send: Send; onSent?(): void }) {
  return (
    <PanelSection data-section="task">
      <PanelTitle>Задача для Claude</PanelTitle>
      <TaskForm
        label="Задача для Claude"
        placeholder="Что изменить в этом элементе?"
        button="Поручить"
        focus={focus}
        onSubmit={async (text) => {
          const sent = Boolean(await send("task-new", { id, text, label: name }))
          if (sent) onSent?.()
          return sent
        }}
      />
      <PanelNote>
        Claude Code работает с копией проекта. Сначала вы увидите изменения, потом решите.
        {usages > 1 && ` Элемент стоит в ${places(usages)}.`}
      </PanelNote>
    </PanelSection>
  )
}

export function TaskList({ model, onOpen }: { model: Model; onOpen(task: Task): void }) {
  if (!model.tasks.length) return <PanelNote className="p-3">Выберите элемент на сайте, нажмите C и напишите, что изменить. Задачу выполнит Claude Code.</PanelNote>
  return model.tasks.map((t) => (
    <RowButton key={t.id} data-task={t.status} size="lg" className="items-start px-2" onClick={() => onOpen(t)}>
      {t.status === "running" ? <LoaderCircle className="mt-0.5 animate-spin" /> : <MessageSquare className="mt-0.5" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-foreground">{t.text}</span>
        <span className="truncate text-xs text-muted-foreground">{t.step || t.label}</span>
      </span>
      <Badge variant={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
    </RowButton>
  ))
}

export function TaskDialog({ task, busy, send, onClose }: { task: Task; busy: boolean; send: Send; onClose(): void }) {
  const working = task.status === "running" || task.status === "waiting"
  const act = async (name: string) => {
    if (await send(name, { id: task.id })) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={task.label}>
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
            <Button disabled={busy} onClick={() => act("task-accept")}>
              <Check />
              Показать на сайте
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  )
}
