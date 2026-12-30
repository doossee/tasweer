import { useEffect, type DragEvent } from "react"
import { ImagePlus, MessageSquare, type LucideIcon } from "lucide-react"

import { Panel } from "@/components/ui/panel"
import { CALLED } from "@/lib/called"
import type { Pictures, Use } from "@/lib/pictures"
import { cn } from "@/lib/utils"

type Props = {
  pictures: Pictures
  /** The site is in use: a picture that is let go over it is for Claude. */
  viewing: boolean
  /** Nothing where the site cannot take a picture. */
  onSite?(files: Promise<File[]>): void
  /** The picture has been held long enough over the half for the site to go on to a place there. */
  onStay(): void
}

/** So long a picture is held over the sign before the page opens for it. */
const STAY = 500

/** Tells what becomes of a picture that is held over the window: it goes on the site, or Claude looks at it. The other way is one move aside. */
export function HeldSign({ pictures, viewing, onSite, onStay }: Props) {
  const { held, moved, hold, take, add } = pictures
  useEffect(() => {
    if (!viewing || held !== "site") return
    const timer = setTimeout(onStay, STAY)
    return () => clearTimeout(timer)
  }, [viewing, held])
  if (!held || (moved && !onSite)) return null
  const half = (use: Use, Icon: LucideIcon, words: string, onFiles: (files: Promise<File[]>) => void) => (
    <div
      data-use={use}
      data-on={held === use || undefined}
      className={cn("flex h-14 items-center gap-2.5 rounded-lg px-5 text-muted-foreground transition-colors", held === use && "bg-secondary text-foreground")}
      onDragOver={(e: DragEvent) => hold(e.nativeEvent, use)}
      onDrop={(e: DragEvent) => onFiles(take(e.nativeEvent))}
    >
      <Icon className={cn("size-4", held === use && "text-component")} />
      {words}
    </div>
  )
  return (
    <>
      {viewing && held === "claude" && <div className="pointer-events-none absolute inset-0 z-30 rounded-xl bg-background/70 ring-2 ring-ring ring-inset" />}
      <Panel data-dropping="" className="absolute bottom-[calc(1rem+var(--lift,0px))] left-1/2 z-30 w-max -translate-x-1/2 flex-row gap-1 p-1 whitespace-nowrap shadow-lg">
        {onSite && half("site", ImagePlus, `Поставить ${CALLED.to}`, onSite)}
        {!moved && half("claude", MessageSquare, "Показать Claude", add)}
      </Panel>
    </>
  )
}
