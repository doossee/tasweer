import { MapPin } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelSection } from "@/components/ui/panel"
import { ALONE } from "@/lib/twins"

/** Where a change will be seen, and right there the way to have it in one place only. */
export function ReachNote({ children, onAlone }: { children: string; /** Nothing where there is no other place. */ onAlone?(): void }) {
  return (
    <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
      <p className="text-component">{children}</p>
      {onAlone && (
        <Button variant="secondary" size="sm" className="self-start" title={ALONE} onClick={onAlone}>
          <MapPin />
          Только здесь
        </Button>
      )}
    </PanelSection>
  )
}
