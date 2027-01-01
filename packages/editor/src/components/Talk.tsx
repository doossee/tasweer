import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ChevronRight, ChevronUp, Eye, LoaderCircle, LogIn, RotateCw, Trash2, Undo2, X } from "lucide-react"

import type { Send } from "@/App"
import { DiffFile } from "@/components/DiffFile"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { getCode, pictureUrl, type FilePatch, type FilePicture, type Task } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { inDesktop, tell } from "@/lib/desktop"
import { useLive } from "@/lib/live"
import { isWorking, lastShown, stateOf } from "@/lib/talks"
import { cn } from "@/lib/utils"
import { plural } from "@/lib/words"

/** Claude's words. It marks names and what matters the way one does in a plain text. */
export function Answer({ children, className }: { children: string; className?: string }) {
  return (
    <p className={cn("wrap-break-word whitespace-pre-wrap select-text", className)}>
      {children.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((part, i) =>
        part.startsWith("`") && part.length > 2 ? (
          <code key={i} className="rounded-sm bg-secondary px-1 py-px font-mono text-xs">
            {part.slice(1, -1)}
          </code>
        ) : part.startsWith("**") ? (
          <strong key={i} className="font-medium text-foreground">
            {part.slice(2, -2)}
          </strong>
        ) : (
          part
        )
      )}
    </p>
  )
}

/** What Claude says as it goes, and what it is busy with. */
export function Working({ task }: { task: Task }) {
  const live = useLive(task.id)
  const step = task.status === "waiting" ? "Ждёт своей очереди" : live?.step || task.step || "Думает"
  return (
    <>
      {task.status === "running" && live?.words && <Answer className="text-subtle">{live.words}</Answer>}
      <p className="flex min-w-0 items-center gap-2 text-muted-foreground">
        <LoaderCircle className="size-4 shrink-0 animate-spin text-component" />
        <span className="truncate">{step}</span>
      </p>
    </>
  )
}

/** What came of a message and what can be done with it. */
function Outcome({ task, at, busy, send }: { task: Task; at: number; busy: boolean; send: Send }) {
  const { files, place } = task.turns[at]
  const [code, setCode] = useState<(FilePatch | FilePicture)[] | null>(null)
  if (!files.length) return null
  const body = { id: task.id, turn: at }
  const [added, removed] = [files.reduce((n, f) => n + f.added, 0), files.reduce((n, f) => n + f.removed, 0)]
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {place === "page" && lastShown(task) === at && (
          <Button variant="secondary" size="sm" disabled={busy} title={`Снять эту правку ${CALLED.from}. Её можно будет вернуть`} onClick={() => send("task-hide", body)}>
            <Undo2 />
            Вернуть как было
          </Button>
        )}
        {place === "off" && !task.group && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => send("task-show", body)}>
            <Eye />
            Показать {CALLED.at}
          </Button>
        )}
        <Button variant="ghost" size="sm" aria-expanded={Boolean(code)} className="tabular-nums" onClick={async () => setCode(code ? null : (await getCode(task.id, at).catch(() => ({ files: [] }))).files)}>
          <ChevronRight className={cn("transition-transform", code && "rotate-90")} />
          {plural(files.length, "файл", "файла", "файлов")}
          <span className="text-success">+{added}</span>
          <span className="text-destructive">−{removed}</span>
        </Button>
      </div>
      {code?.map((f) => <DiffFile key={f.file} folded={code.length > 1} {...f} />)}
    </>
  )
}

/** Why there is no answer, and the way on. */
function Problem({ task, send }: { task: Task; send: Send }) {
  const signedOut = inDesktop && task.problem.startsWith("Claude Code не вошёл")
  return (
    <>
      <p className={cn("wrap-break-word whitespace-pre-wrap select-text", stateOf(task).tone === "destructive" && "text-destructive")}>{task.problem}</p>
      <div className="flex gap-1.5">
        {signedOut && (
          <Button size="sm" onClick={() => tell("claude")}>
            <LogIn />
            Войти
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={() => send("task-more", { id: task.id })}>
          <RotateCw />
          Повторить
        </Button>
      </div>
    </>
  )
}

const Said = ({ pictures, children }: { pictures: string[]; children: ReactNode }) => (
  <div className="ml-8 flex flex-col items-end gap-1.5 self-end">
    {pictures.length > 0 && (
      <div className="flex flex-wrap justify-end gap-1.5">
        {pictures.map((name) => (
          <img key={name} src={pictureUrl(name)} alt="Картинка для Claude" className="see-through max-h-28 max-w-56 rounded-xl border object-contain" />
        ))}
      </div>
    )}
    <p className="rounded-xl bg-secondary px-3 py-2 wrap-break-word whitespace-pre-wrap">{children}</p>
  </div>
)

type TalkProps = { task: Task; busy: boolean; send: Send }

/** The whole talk: what was asked, what Claude did and said, what to do with it. */
export function Conversation({ task, busy, send, onBack, onRemoved, tools }: TalkProps & { /** The other talks are not in sight, so there is a way back to them. */ onBack?(): void; onRemoved(): void; tools?: ReactNode }) {
  const end = useRef<HTMLDivElement>(null)
  const live = useLive(task.id)
  useEffect(() => void end.current?.scrollIntoView({ block: "nearest" }), [task.status, task.turns.length, live])
  const { label, tone } = stateOf(task)
  return (
    <>
      <div className={cn("flex h-10 shrink-0 items-center gap-1 px-1.5", !onBack && "pl-3.5")}>
        {onBack && (
          <Button variant="ghost" size="icon-sm" aria-label="Все задачи" title="Все задачи" onClick={onBack}>
            <ArrowLeft />
          </Button>
        )}
        <span className="min-w-0 truncate font-medium" title={`${task.file}:${task.line}`}>
          {task.group ? `${task.label}: вариант ${task.variant}` : task.label}
        </span>
        <Badge variant={tone}>{label}</Badge>
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label="Удалить разговор"
          title={`Удалить разговор. Правки ${CALLED.at} останутся`}
          onClick={async () => {
            if (await send("task-remove", { id: task.id })) onRemoved()
          }}
        >
          <Trash2 />
        </Button>
        {tools}
      </div>
      <div data-conversation="" className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-2">
          {task.turns.map((turn, i) => (
            <div key={i} className="contents">
              {turn.isOwn ? <p className="text-center text-xs text-muted-foreground">{turn.text}</p> : <Said pictures={turn.pictures}>{turn.text}</Said>}
              {turn.answer && <Answer>{turn.answer}</Answer>}
              <Outcome task={task} at={i} busy={busy} send={send} />
            </div>
          ))}
          {isWorking(task) && <Working task={task} />}
          {task.status === "failed" && <Problem task={task} send={send} />}
          <div ref={end} />
        </div>
      </div>
    </>
  )
}

/** Over the line under the site: only the last answer, so that the site itself stays in sight. */
export function Brief({ task, busy, send, onWhole, onClose }: TalkProps & { onWhole(): void; onClose(): void }) {
  const at = task.turns.findLastIndex((t) => t.answer)
  const asked = task.turns.at(-1)!
  const working = isWorking(task)
  return (
    <Panel data-brief="" className="shadow-lg">
      <div className="flex items-center gap-1 pt-1.5 pr-1.5 pl-3.5">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {task.group ? `${task.label}: вариант ${task.variant}` : task.label} · {asked.text}
        </p>
        <Button variant="ghost" size="icon-sm" aria-label="Весь разговор" title="Весь разговор" onClick={onWhole}>
          <ChevronUp />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Убрать ответ" title="Убрать. Разговор останется в задачах" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="flex max-h-[40vh] flex-col gap-2.5 overflow-y-auto px-3.5 pb-3">
        {working ? (
          <Working key={task.turns.length} task={task} />
        ) : task.status === "failed" ? (
          <Problem task={task} send={send} />
        ) : (
          <>
            <Answer>{task.turns[at]?.answer ?? ""}</Answer>
            <Outcome key={at} task={task} at={at} busy={busy} send={send} />
          </>
        )}
      </div>
    </Panel>
  )
}
