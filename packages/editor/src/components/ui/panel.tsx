import * as React from "react"

import { cn } from "@/lib/utils"

function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="panel" className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground", className)} {...props} />
}

function PanelSection({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="panel-section" className={cn("flex flex-col gap-2.5 border-b p-4 last:border-b-0", className)} {...props} />
}

function PanelTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 data-slot="panel-title" className={cn("text-sm font-medium", className)} {...props} />
}

function PanelNote({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="panel-note" className={cn("text-xs text-pretty text-muted-foreground", className)} {...props} />
}

export { Panel, PanelSection, PanelTitle, PanelNote }
