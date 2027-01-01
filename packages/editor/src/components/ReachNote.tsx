import { Component, MapPin } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelSection } from "@/components/ui/panel"
import { ALONE, SHARED } from "@/lib/twins"

/** The ways from all the places to one of them, and back. Nothing where there is no other place. */
export type Reaching = { onAlone?(): void; onShared?(): void }

/** Where a change will be seen, and right there the way to have it in one place only, or in all of them again. */
export function ReachNote({ children, onAlone, onShared }: { children: string } & Reaching) {
  return (
    <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
      <p className="text-component">{children}</p>
      {onAlone && (
        <Button variant="secondary" size="sm" className="self-start" title={ALONE} onClick={onAlone}>
          <MapPin />
          Только здесь
        </Button>
      )}
      {onShared && (
        <Button variant="secondary" size="sm" className="self-start" title={SHARED} onClick={onShared}>
          <Component />
          Везде
        </Button>
      )}
    </PanelSection>
  )
}
