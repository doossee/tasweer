import { useEffect, useState } from "react"
import { Check, ChevronRight, GitCommitHorizontal, LoaderCircle, Send as SendIcon, SplitSquareHorizontal, Trash2 } from "lucide-react"

import type { Say, Send } from "@/App"
import { DiffFile } from "@/components/DiffFile"
import { gistOf, SendPanel, SentNote } from "@/components/SendPanel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Tooltip } from "@/components/ui/tooltip"
import { getDiff, type CommitTarget, type Diff, type Model } from "@/lib/api"
import { cn } from "@/lib/utils"
import { describe, plural } from "@/lib/words"

type Props = {
  model: Model
  busy: boolean
  onDrop(uid: string): void
  onClear(): void
  onApply(): void
  onCommit(message: string, target: CommitTarget): void
  /** Starts everything that goes before a review. */
  onSend(): void
  /** Claude puts right what the checks have found. */
  onFix(): void
  /** Shows the page as it was, or brings the edits back. */
  onOriginal(): void
  send: Send
  say: Say
}

/** All that differs from the files on disk: the edits, the code they make, and the ways to keep it. */
export function ChangesPanel({ model, busy, onDrop, onClear, onApply, onCommit, onSend, onFix, onOriginal, send, say }: Props) {
  const session = model.sessions.find((s) => s.id === model.session)
  const { delivery } = model
  /** While the edits are checked one may look at the list again. */
  const [aside, setAside] = useState<string | null>(null)
  const [committing, setCommitting] = useState(false)
  const [diff, setDiff] = useState<Diff | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [target, setTarget] = useState<CommitTarget>("session")
  useEffect(() => {
    getDiff().then(setDiff, () => setDiff({ files: [], dirty: [] }))
  }, [model.edits, model.written])
  const live = model.edits.some((e) => !e.stale)
  const text = message ?? session?.name ?? ""
  const sent = session?.sent

  if (delivery && aside !== delivery.key) return <SendPanel key={delivery.id} delivery={delivery} busy={busy} send={send} onBack={() => setAside(delivery.key)} onFix={onFix} />
  const note = sent && <SentNote sent={sent} model={model} send={send} say={say} />
  if (!model.edits.length && !model.written.length) return note || <PanelNote className="p-4">Здесь появятся ваши правки и код, который из них получится.</PanelNote>
  return (
    <>
      {note}
      <div className="@container min-h-0 flex-1 overflow-y-auto">
        <div className="grid gap-3 p-2 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="min-w-0">
            <div hidden={!model.edits.length} className="flex items-center gap-1 pb-1 pl-2">
              <PanelNote className="flex-1">{plural(model.edits.length, "правка", "правки", "правок")}</PanelNote>
              <Tooltip label={model.showOriginal ? "Показать с правками" : "Показать, как было до правок"} command="original">
                <Button variant="ghost" size="icon-sm" aria-label="Показать без правок" aria-pressed={model.showOriginal} disabled={!model.edits.length} onClick={onOriginal}>
                  <SplitSquareHorizontal />
                </Button>
              </Tooltip>
              {model.edits.length > 1 && (
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onClear}>
                  Убрать все
                </Button>
              )}
            </div>
            {model.edits.map((e) => (
              <div key={e.uid} data-edit="" className="group flex items-start gap-1 rounded-lg py-1.5 pr-1 pl-2 hover:bg-accent">
                <div className="min-w-0 flex-1">
                  <p className="wrap-break-word">{describe(model, e)}</p>
                  <p className="truncate text-xs text-muted-foreground">{e.file}</p>
                  {e.stale && <Badge variant="destructive">Код уже другой, правка не применится</Badge>}
                </div>
                <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label="Убрать правку" onClick={() => onDrop(e.uid)}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            {model.written.length > 0 && <Written model={model} />}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            {diff?.files.map((f) => <DiffFile key={f.file} {...f} />)}
          </div>
        </div>
      </div>
      <footer className="flex shrink-0 flex-col gap-2 p-2.5">
        {model.git.repo ? (
          <>
            <Button variant="ghost" size="sm" className="self-start px-1.5 text-muted-foreground" aria-expanded={committing} onClick={() => setCommitting(!committing)}>
              <ChevronRight className={cn("transition-transform", committing && "rotate-90")} />
              Сделать коммит здесь
            </Button>
            {committing && (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (text.trim()) onCommit(text, target)
                }}
              >
                {diff && diff.dirty.length > 0 && <p className="rounded-lg bg-custom-muted px-3 py-2 text-xs text-custom">В этих файлах есть ваши незакоммиченные правки, они тоже попадут в коммит: {diff.dirty.join(", ")}</p>}
                <Segmented aria-label="Куда коммитить" value={target} onValueChange={(v) => setTarget(v as CommitTarget)}>
                  <SegmentedItem value="session" title={`Ветка ${session?.branch}. Ваши файлы не изменятся.`}>
                    <span className="truncate">Отдельная ветка</span>
                  </SegmentedItem>
                  <SegmentedItem value="current" title="Файлы будут записаны и закоммичены в текущую ветку.">
                    <span className="truncate">{model.git.branch || "Текущая"}</span>
                  </SegmentedItem>
                </Segmented>
                <div className="flex gap-2">
                  <Input className="flex-1" value={text} aria-label="Сообщение коммита" placeholder="Сообщение коммита" onChange={(e) => setMessage(e.target.value)} />
                  <Button type="submit" variant="secondary" disabled={!text.trim() || busy || (!live && !model.written.length)}>
                    <GitCommitHorizontal />
                    Коммит
                  </Button>
                </div>
              </form>
            )}
          </>
        ) : (
          <PanelNote>Папка не под git, коммит недоступен</PanelNote>
        )}
        <Button variant={model.git.server ? "secondary" : "default"} disabled={!live || busy} onClick={onApply}>
          <Check />
          Записать в файлы
        </Button>
        {delivery ? (
          <Button onClick={() => setAside(null)}>
            {delivery.status === "ready" ? <SendIcon /> : <LoaderCircle className={cn(delivery.status !== "failed" && "animate-spin")} />}
            {gistOf(delivery)}
          </Button>
        ) : (
          model.git.server &&
          session?.status !== "sent" && (
            <Button disabled={busy || (!live && !model.written.length)} onClick={onSend}>
              <SendIcon />
              {sent && !sent.merged ? "Отправить новые правки" : "Отправить на проверку"}
            </Button>
          )
        )}
      </footer>
    </>
  )
}

/** What is in the files already, and waits for a commit. */
function Written({ model: { written, told, git } }: { model: Model }) {
  const others = written.filter((file) => !told.some((e) => e.file === file))
  return (
    <section data-written="" className="flex flex-col pt-1">
      <PanelNote className="px-2 pb-1">Записано в файлы{git.repo && ", в коммите ещё нет"}</PanelNote>
      {told.map((e) => (
        <div key={e.uid} className="px-2 py-1.5">
          <p className="wrap-break-word">{e.text}</p>
          <p className="truncate text-xs text-muted-foreground">{e.about}</p>
        </div>
      ))}
      {others.length > 0 && <PanelNote className="px-2 py-1.5 wrap-break-word">{told.length > 0 && "А также "}{others.join(", ")}</PanelNote>}
    </section>
  )
}
