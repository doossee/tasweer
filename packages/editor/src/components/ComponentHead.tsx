import type { ReactNode } from "react"
import { AppWindow, ArrowLeft, LayoutGrid, MapPin, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { CALLED, capital } from "@/lib/called"
import { ALONE } from "@/lib/twins"

type Props = {
  name: string
  /** In how many places it stands. */
  reach: string
  /** It is looked at apart from the page. Null where there is no such view of it. */
  stage: boolean | null
  onStage(on: boolean): void
  /** The component that this one was opened in. */
  back: string | null
  onBack(): void
  /** Has only the place that is looked at change, and not all of them. Nothing where there is no other. */
  onAlone?(): void
  /** Puts one more of it on the page. Nothing for one that is no block by itself. */
  onInsert?(): void
  children?: ReactNode
}

/** Stands in the middle of the top line while a component is open: what it is, where to see it, and the way back. */
export function ComponentHead({ name, reach, stage, back, onStage, onBack, onAlone, onInsert, children }: Props) {
  return (
    <div data-head="" className="app-no-drag flex min-w-0 items-center gap-2">
      <Button variant="component" size="sm" onClick={onBack}>
        <ArrowLeft />
        <span className="max-w-40 truncate">{back ?? capital(CALLED.to)}</span>
      </Button>
      <span className="min-w-0 truncate" title={`${name} · ${reach}`}>
        {name}
        <span className="text-muted-foreground"> · {reach}</span>
      </span>
      {onAlone && (
        <Button variant="component" size="sm" aria-label="Изменить только здесь" title={ALONE} onClick={onAlone}>
          <MapPin />
          <span className="@max-[860px]:hidden">Только здесь</span>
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
          <span className="@max-[860px]:hidden">Вставить</span>
        </Button>
      )}
      {children}
    </div>
  )
}
