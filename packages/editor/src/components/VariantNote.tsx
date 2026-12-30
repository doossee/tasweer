import { Check, CircleAlert, Code, LoaderCircle, Trash2, X } from "lucide-react"

import type { Send } from "@/App"
import { Button } from "@/components/ui/button"
import { CanvasNote } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import type { Model, Task } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { useLive } from "@/lib/live"
import { gist, isWorking } from "@/lib/talks"

const USUAL = "usual"

type Props = { model: Model; group: string; busy: boolean; send: Send; onCode(task: Task): void; /** The chosen one, when the choice is over. */ onKept(id: string): void; onClose(): void }

/** Several answers to one request, tried on right on the site. The first one that is ready shows itself, and the one on the page when the choice ends stays. */
export function VariantNote({ model, group, busy, send, onCode, onKept, onClose }: Props) {
  const variants = model.tasks.filter((t) => t.group === group)
  const shown = variants.find((t) => model.edits.some((e) => e.pair?.split("/")[0] === t.id))
  const at = variants.find((t) => t.status === "running")
  const live = useLive(at?.id)
  const answer = shown?.turns.findLast((t) => t.answer)?.answer
  const failed = variants.every((t) => t.status === "failed" || t.status === "answered")
  const words = shown
    ? `Вариант ${shown.variant} из ${variants.length}. ${gist(answer ?? "")}`
    : failed
      ? variants[0].problem || variants[0].turns.at(-1)!.answer
      : variants.some(isWorking)
        ? `Claude готовит варианты. ${live?.step ?? ""}`
        : `Выберите вариант, чтобы увидеть его ${CALLED.at}`
  return (
    <CanvasNote data-variants="">
      {!shown && variants.some(isWorking) && <LoaderCircle className="size-4 shrink-0 animate-spin text-component" />}
      <span className="max-w-96 min-w-0 truncate" title={answer ?? words}>
        {words}
      </span>
      <Segmented aria-label="Варианты" disabled={busy} className="pointer-events-auto" value={shown?.id ?? USUAL} onValueChange={(id) => send("variant-try", { group, id: id === USUAL ? null : id })}>
        <SegmentedItem value={USUAL} title="Без вариантов (0)">
          Как было
        </SegmentedItem>
        {variants.map((t) => (
          <SegmentedItem key={t.id} value={t.id} disabled={t.status !== "review"} aria-label={`Вариант ${t.variant}`} title={t.status === "review" ? `Вариант ${t.variant} (${t.variant})` : t.problem || t.step || "Ждёт своей очереди"}>
            {isWorking(t) ? <LoaderCircle className="animate-spin" /> : t.status !== "review" && <CircleAlert />}
            {t.variant}
          </SegmentedItem>
        ))}
      </Segmented>
      {shown && (
        <Button
          size="sm"
          disabled={busy || shown.status !== "review"}
          onClick={async () => {
            const next = await send("variant-keep", { group })
            if (next) onKept(next.kept!)
          }}
        >
          <Check />
          Оставить этот
        </Button>
      )}
      {shown && (
        <Button variant="ghost" size="icon-sm" aria-label="Код варианта" title="Ответ целиком и код" onClick={() => onCode(shown)}>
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
