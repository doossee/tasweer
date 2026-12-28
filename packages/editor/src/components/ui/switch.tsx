import * as React from "react"
import { Switch as Primitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Switch({ className, ...props }: React.ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      data-slot="switch"
      className={cn("flex h-5 w-8 shrink-0 items-center rounded-full bg-secondary p-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 data-[state=checked]:bg-component", className)}
      {...props}
    >
      <Primitive.Thumb className="size-4 rounded-full bg-muted-foreground transition-transform data-[state=checked]:translate-x-3 data-[state=checked]:bg-background" />
    </Primitive.Root>
  )
}

export { Switch }
