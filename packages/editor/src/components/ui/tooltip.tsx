import * as React from "react"
import { Tooltip as Primitive } from "radix-ui"

import { cn } from "@/lib/utils"

const TooltipProvider = Primitive.Provider

/** Names an icon button; `keys` shows its shortcut. */
function Tooltip({ label, keys, children }: { label: string; keys?: string; children: React.ReactNode }) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content data-slot="tooltip" sideOffset={6} className={cn("z-50 flex items-center gap-2 rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg")}>
          {label}
          {keys && <kbd className="font-sans text-muted-foreground">{keys}</kbd>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}

export { Tooltip, TooltipProvider }
