import * as React from "react"
import { Tooltip as Primitive } from "radix-ui"

import { menuRoom } from "@/lib/desktop"
import { useKeyName, type CommandId } from "@/lib/keys"
import { cn } from "@/lib/utils"

const TooltipProvider = Primitive.Provider

/** Names an icon button and shows its shortcut: of a command, or keys that never change. */
function Tooltip({ label, command, keys, children }: { label: string; command?: CommandId; keys?: string; children: React.ReactNode }) {
  const nameOf = useKeyName()
  const shown = command ? nameOf(command) : keys
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content data-slot="tooltip" sideOffset={6} collisionPadding={menuRoom()} className={cn("z-50 flex items-center gap-2 rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg")}>
          {label}
          {shown && <kbd className="font-sans text-muted-foreground">{shown}</kbd>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}

export { Tooltip, TooltipProvider }
