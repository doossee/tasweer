import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-lg border bg-input px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring disabled:opacity-40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
