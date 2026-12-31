import { useEffect, useState, type RefObject } from "react"

import { STAGE } from "@/lib/api"
import { complaintIn } from "@/lib/complaints"
import { addressIn, useReturn } from "@/lib/frame"
import type { Cell } from "@/lib/match"

export type Section = { title: string; cells: Cell[] }
/** `drawn` counts how often the stage has become another one, where that takes it some time. */
type StageWindow = Window & { tasweerStage?: { ready?: boolean; shown?: string; drawn?: number; components?: Record<string, unknown>; render(spec: { sections: Section[] }): void } }
/** "none": the server has said in the frame why it cannot show any. */
export type Staged = "coming" | "ready" | "none"

/** Whether a frame that is ready has this component. One that works only on a server is left out. */
export const hasOnStage = (frame: HTMLIFrameElement | null, key: string) => {
  const all = (frame?.contentWindow as StageWindow | null | undefined)?.tasweerStage?.components
  return !all || key in all
}

/** Keeps a frame with components showing what it should. The frame is the app itself, so it may start again at any time. `fault` is what is wrong with the code when it does not. */
export function useStage(frame: RefObject<HTMLIFrameElement | null>, sections: Section[], on = true): { staged: Staged; drawn: number; fault: string | null } {
  const [staged, setStaged] = useState<Staged>("coming")
  const [fault, setFault] = useState<string | null>(null)
  const [drawn, setDrawn] = useState(0)
  const spec = JSON.stringify(sections)
  useReturn(frame, () => STAGE)
  useEffect(() => {
    if (!on) return
    const look = () => {
      const at = frame.current && addressIn(frame.current) ? (frame.current.contentWindow as StageWindow) : null
      const stage = at?.tasweerStage
      setStaged(stage?.ready ? "ready" : at?.document.body?.dataset.tasweerNote === undefined ? "coming" : "none")
      setDrawn(stage?.drawn ?? 0)
      setFault((at && !stage?.ready && complaintIn(at.document)?.message) || null)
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
  return { staged, drawn, fault }
}
