import { useEffect, useState } from "react"
import { GitCommitHorizontal, Trash2 } from "lucide-react"

import { DiffFile } from "@/components/DiffFile"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { getDiff, type CommitTarget, type Diff, type Model } from "@/lib/api"
import { describe } from "@/lib/words"

type Props = {
  model: Model
  busy: boolean
  onClose(): void
  onDrop(uid: string): void
  onClear(): void
  onApply(): void
  onCommit(message: string, target: CommitTarget): void
}

export function ReviewDialog({ model, busy, onClose, onDrop, onClear, onApply, onCommit }: Props) {
  const session = model.sessions.find((s) => s.id === model.session)
  const [diff, setDiff] = useState<Diff | null>(null)
  const [message, setMessage] = useState(session?.name ?? "")
  const [target, setTarget] = useState<CommitTarget>("session")
  useEffect(() => {
    getDiff().then(setDiff, () => setDiff({ files: [], dirty: [] }))
  }, [model])
  const live = model.edits.some((e) => !e.stale)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="Изменения сессии">
        <div className="grid min-h-0 flex-1 grid-cols-3">
          <div className="flex min-h-0 flex-col gap-0.5 overflow-y-auto border-r p-2">
            {model.edits.map((e) => (
              <div key={e.uid} data-edit="" className="flex items-start gap-1 rounded-lg p-2 hover:bg-accent">
                <div className="min-w-0 flex-1">
                  <p className="wrap-break-word">{describe(model, e)}</p>
                  <p className="truncate text-xs text-muted-foreground">{e.file}</p>
                  {e.stale && <Badge variant="destructive">Код уже другой, правка не применится</Badge>}
                </div>
                <Button variant="ghost" size="icon-sm" aria-label="Убрать правку" onClick={() => onDrop(e.uid)}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            {model.edits.length > 1 && (
              <Button variant="destructive" size="sm" className="self-start" onClick={onClear}>
                Убрать все
              </Button>
            )}
            {model.written.length > 0 && <PanelNote className="p-2">Записано в файлы, но не в коммите: {model.written.join(", ")}</PanelNote>}
          </div>
          <div className="col-span-2 flex min-h-60 min-w-0 flex-col gap-3 overflow-y-auto p-3">
            {diff?.files.map((f) => <DiffFile key={f.file} {...f} />)}
            {diff && !diff.files.length && <PanelNote className="m-auto">Новых изменений в коде нет</PanelNote>}
          </div>
        </div>
        {diff && diff.dirty.length > 0 && (
          <p className="border-t bg-custom-muted px-5 py-2.5 text-xs text-custom">В этих файлах есть ваши незакоммиченные правки, они тоже попадут в коммит: {diff.dirty.join(", ")}</p>
        )}
        <footer className="flex items-center gap-3 border-t p-3">
          <Button variant="secondary" disabled={!live || busy} onClick={onApply}>
            Записать в файлы
          </Button>
          <span className="flex-1" />
          {model.git.repo ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (message.trim()) onCommit(message, target)
              }}
            >
              <Segmented aria-label="Куда коммитить" value={target} onValueChange={(v) => setTarget(v as CommitTarget)}>
                <SegmentedItem value="session" title={`Ветка ${session?.branch}. Ваши файлы не изменятся.`}>
                  В ветку сессии
                </SegmentedItem>
                <SegmentedItem value="current" title="Файлы будут записаны и закоммичены в текущую ветку.">
                  В {model.git.branch || "текущую"}
                </SegmentedItem>
              </Segmented>
              <Input className="w-56" value={message} aria-label="Сообщение коммита" placeholder="Сообщение коммита" onChange={(e) => setMessage(e.target.value)} />
              <Button type="submit" disabled={!message.trim() || busy || (!live && !model.written.length)}>
                <GitCommitHorizontal />
                Коммит
              </Button>
            </form>
          ) : (
            <PanelNote>Папка не под git, коммит недоступен</PanelNote>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  )
}
