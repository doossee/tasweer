import * as React from "react"
import { ToggleGroup } from "radix-ui"

import { cn } from "@/lib/utils"

function Segmented({ className, onValueChange, ...props }: Omit<React.ComponentProps<typeof ToggleGroup.Root>, "type" | "value" | "defaultValue" | "onValueChange"> & { value: string; onValueChange(value: string): void }) {
  return (
    <ToggleGroup.Root
      data-slot="segmented"
      className={cn("flex rounded-full bg-input p-0.5", className)}
      {...props}
      type="single"
      // Clicking the active item would clear it: one item is always on.
      onValueChange={(value: string) => value && onValueChange(value)}
    />
  )
}

function SegmentedItem({ className, ...props }: React.ComponentProps<typeof ToggleGroup.Item>) {
  return (
    <ToggleGroup.Item
      data-slot="segmented-item"
      className={cn(
        "flex h-7 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:bg-secondary data-[state=on]:text-foreground [&_svg]:size-4 [&_svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

export { Segmented, SegmentedItem }
