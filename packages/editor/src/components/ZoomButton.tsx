import { Button } from "@/components/ui/button"
import { Tooltip } from "@/components/ui/tooltip"
import { useZoom, zoomOut } from "@/lib/zoom"

/** How close the site is, while it is closer than usual. A press brings it back. */
export function ZoomButton({ name }: { name: string }) {
  const { by } = useZoom(name)
  if (by === 1) return null
  return (
    <Tooltip label="Обычный размер" command="whole">
      <Button variant="ghost" size="sm" className="px-2 text-xs tabular-nums" aria-label="Вернуть обычный размер" onClick={() => zoomOut(name)}>
        {Math.round(by * 100)}%
      </Button>
    </Tooltip>
  )
}
