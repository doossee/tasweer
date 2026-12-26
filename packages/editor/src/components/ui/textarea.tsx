import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content max-h-48 min-h-16 w-full min-w-0 resize-none rounded-lg border bg-input px-2.5 py-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring disabled:opacity-40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
