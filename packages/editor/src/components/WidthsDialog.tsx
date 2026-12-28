import { ArrowRight, Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Problem } from "@/lib/widths"

type Props = {
  problems: Problem[]
  onClose(): void
  onShow(problem: Problem): void
  /** What was about to be done, and doing it all the same. */
  then: "apply" | "send"
  onGo(): void
}

/** What breaks at other widths, before it gets into the files. */
export function WidthsDialog({ problems, onClose, onShow, then, onGo }: Props) {
  const widths = [...new Set(problems.map((p) => p.width))]
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="На других экранах страница ломается" className="max-w-lg">
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-3">
          {widths.map((width) => (
            <section key={width}>
              <PanelNote className="px-2 py-1.5">Ширина {width}</PanelNote>
              {problems
                .filter((p) => p.width === width)
                .map((p, i) => (
                  <RowButton key={i} data-problem="" size="lg" className="px-2" onClick={() => onShow(p)}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-foreground">{p.kind === "wide" ? "Шире экрана" : "Текст обрезан"}</span>
                      <span className="truncate text-xs text-muted-foreground">{p.text || "Блок без текста"}</span>
                    </span>
                    <ArrowRight />
                  </RowButton>
                ))}
            </section>
          ))}
        </div>
        <footer className="flex justify-end gap-2 border-t p-3">
          <Button variant="secondary" onClick={onClose}>
            Вернуться к правкам
          </Button>
          <Button onClick={onGo}>
            <Check />
            {then === "send" ? "Всё равно отправить" : "Всё равно применить"}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
