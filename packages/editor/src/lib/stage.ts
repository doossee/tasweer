import { useEffect, useState, type RefObject } from "react"

import { STAGE } from "@/lib/api"
import type { Cell } from "@/lib/match"

export type Section = { title: string; cells: Cell[] }
type StageWindow = Window & { tasweerStage?: { ready?: boolean; shown?: string; render(spec: { sections: Section[] }): void } }

/** Keeps a frame with components showing what it should. The frame is the app itself, so it may start again at any time. */
export function useStage(frame: RefObject<HTMLIFrameElement | null>, sections: Section[], on = true): boolean {
  const [ready, setReady] = useState(false)
  const spec = JSON.stringify(sections)
  useEffect(() => {
    if (!on) return
    const look = () => {
      const at = frame.current?.contentWindow as StageWindow | null
      const stage = at?.tasweerStage
      setReady(!!stage?.ready)
      if (stage?.ready && stage.shown !== spec) {
        stage.shown = spec
        stage.render({ sections: JSON.parse(spec) })
      }
      // Its router has left for another address, and there it has started as the site.
      if (at && !stage && at.document.readyState === "complete" && at.location.href !== "about:blank" && at.location.pathname !== new URL(STAGE, location.href).pathname) at.location.replace(STAGE)
    }
    look()
    const timer = setInterval(look, 60)
    return () => clearInterval(timer)
  }, [spec, on])
  return ready
}
