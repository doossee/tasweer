import { useEffect, useState } from "react"
import { CircleDashed } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CanvasNote, PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { caught, ORDER, STATES, type PageState } from "@/lib/states"

/** Lists without records, a failed request and a wait are parts of the design too, and rarely seen on live data. */
export function StateMenu({ state, onPick }: { state: PageState; onPick(state: PageState): void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant={state === "usual" ? "ghost" : "component"} size="sm" aria-label="Состояние страницы" title="Состояние страницы (S)">
          <CircleDashed />
          {state !== "usual" && STATES[state].label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <PanelNote className="px-2 py-1.5">Какой показать страницу. S переключает по кругу.</PanelNote>
        {ORDER.map((s) => (
          <PopoverClose asChild key={s}>
            <RowButton size="lg" aria-selected={s === state} onClick={() => onPick(s)}>
              <span className="flex min-w-0 flex-col">
                <span className="text-foreground">{STATES[s].label}</span>
                <span className="truncate text-xs text-muted-foreground">{STATES[s].note}</span>
              </span>
            </RowButton>
          </PopoverClose>
        ))}
      </PopoverContent>
    </Popover>
  )
}

const PATIENCE = 2500

/** Says which state is on screen, and when the page has nothing to show it with. */
export function StateNote({ state, doc, problem, onBack }: { state: PageState; doc: Document | undefined; problem: string | null; onBack(): void }) {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    setIdle(false)
    const timer = setTimeout(() => setIdle(caught(doc, state) === 0), PATIENCE)
    return () => clearTimeout(timer)
  }, [doc, state])
  return (
    <CanvasNote data-state-note="">
      <span title={problem ?? undefined}>
        {problem ? "Для этого состояния у страницы нет своего вида, она ломается" : idle ? "Эта страница не запрашивает данные по сети, поэтому другого её состояния здесь не показать" : `Состояние: ${STATES[state].label.toLowerCase()}`}
      </span>
      <Button size="sm" variant="secondary" onClick={onBack}>
        Как есть
      </Button>
    </CanvasNote>
  )
}
