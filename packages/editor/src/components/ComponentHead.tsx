import type { ReactNode } from "react"
import { AppWindow, ArrowLeft, Component, LayoutGrid, MapPin, Plus } from "lucide-react"

import type { Reaching } from "@/components/ReachNote"
import { Button } from "@/components/ui/button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { CALLED, capital } from "@/lib/called"
import { ALONE, SHARED } from "@/lib/twins"

type Props = {
  name: string
  /** Where a change of it is seen. Null as long as nobody knows. */
  reach: string | null
  /** It is looked at apart from the page. Null where there is no such view of it. */
  stage: boolean | null
  onStage(on: boolean): void
  /** The component that this one was opened in. */
  back: string | null
  onBack(): void
  /** Puts one more of it on the page. Nothing for one that is no block by itself. */
  onInsert?(): void
  children?: ReactNode
} & Reaching

/** Stands in the middle of the top line while a component is open: what it is, where to see it, and the way back. Where there is little room the buttons lose their words before the name does. */
export function ComponentHead({ name, reach, stage, back, onStage, onBack, onAlone, onShared, onInsert, children }: Props) {
  return (
    <div data-head="" className="app-no-drag flex min-w-0 items-center gap-2">
      <Button variant="component" size="sm" onClick={onBack}>
        <ArrowLeft />
        <span className="max-w-40 truncate">{back ?? capital(CALLED.to)}</span>
      </Button>
      <span className="min-w-0 truncate" title={[name, reach].filter(Boolean).join(" · ")}>
        {name}
        {reach && <span className="text-muted-foreground"> · {reach}</span>}
      </span>
      {onAlone && (
        <Button variant="component" size="sm" aria-label="Изменить только здесь" title={ALONE} onClick={onAlone}>
          <MapPin />
          <span className="@max-[1000px]:hidden">Только здесь</span>
        </Button>
      )}
      {onShared && (
        <Button variant="component" size="sm" aria-label="Изменить везде" title={SHARED} onClick={onShared}>
          <Component />
          <span className="@max-[1000px]:hidden">Везде</span>
        </Button>
      )}
      {stage !== null && (
        <Segmented aria-label="Как показать компонент" value={stage ? "all" : "site"} onValueChange={(v) => onStage(v === "all")}>
          <SegmentedItem value="site" aria-label="На странице" title="На странице: там, где он стоит, с настоящими данными">
            <AppWindow />
            <span className="@max-[1180px]:hidden">На странице</span>
          </SegmentedItem>
          <SegmentedItem value="all" aria-label="Все варианты" title="Все варианты рядом: на любой можно нажать и изменить его">
            <LayoutGrid />
            <span className="@max-[1180px]:hidden">Все варианты</span>
          </SegmentedItem>
        </Segmented>
      )}
      {onInsert && (
        <Button variant="component" size="sm" aria-label="Вставить на страницу" title={`Вставить ещё один ${name}: место покажете сами`} onClick={onInsert}>
          <Plus />
          <span className="@max-[1100px]:hidden">Вставить</span>
        </Button>
      )}
      {children}
    </div>
  )
}
