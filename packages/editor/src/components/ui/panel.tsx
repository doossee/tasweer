import * as React from "react"

import { cn } from "@/lib/utils"

/** A docked panel is a part of the window: nothing sets it apart but its place. The others stand over the site. */
function Panel({ docked, className, ...props }: React.ComponentProps<"section"> & { docked?: boolean }) {
  return <section data-slot="panel" className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden", !docked && "rounded-xl border bg-card text-card-foreground", className)} {...props} />
}

function PanelSection({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="panel-section" className={cn("flex flex-col gap-2.5 px-4 py-3", className)} {...props} />
}

function PanelTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 data-slot="panel-title" className={cn("text-sm font-medium", className)} {...props} />
}

function PanelNote({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="panel-note" className={cn("text-xs text-pretty text-muted-foreground", className)} {...props} />
}

/** A line over the bottom of the site. The site stays in use under it, only its buttons take the pointer. */
function CanvasNote({ className, ...props }: React.ComponentProps<"section">) {
  return <Panel data-slot="canvas-note" className={cn("pointer-events-none absolute bottom-[calc(1rem+var(--lift,0px))] left-1/2 z-20 max-w-[calc(100%-2rem)] -translate-x-1/2 flex-row items-center gap-2 rounded-xl py-1 pr-1 pl-3.5 whitespace-nowrap shadow-lg *:data-[slot=button]:pointer-events-auto", className)} {...props} />
}

export { CanvasNote, Panel, PanelSection, PanelTitle, PanelNote }
