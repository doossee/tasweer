import * as React from "react"
import { Popover as Primitive } from "radix-ui"

import { menuRoom } from "@/lib/desktop"
import { cn } from "@/lib/utils"

const Popover = Primitive.Root
const PopoverTrigger = Primitive.Trigger
const PopoverAnchor = Primitive.Anchor
const PopoverClose = Primitive.Close

function PopoverContent({ className, align = "start", sideOffset = 6, ...props }: React.ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="popover-content"
        collisionPadding={menuRoom()}
        align={align}
        sideOffset={sideOffset}
        className={cn("z-50 w-72 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none", className)}
        {...props}
      />
    </Primitive.Portal>
  )
}

export { Popover, PopoverTrigger, PopoverAnchor, PopoverContent, PopoverClose }
