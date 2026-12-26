import * as React from "react"
import { Check, ChevronDown } from "lucide-react"
import { Select as Primitive } from "radix-ui"

import { cn } from "@/lib/utils"

const Select = Primitive.Root

function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      data-slot="select-trigger"
      className={cn(
        "flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg border bg-input px-2.5 text-sm outline-none hover:bg-accent focus-visible:border-ring data-placeholder:text-muted-foreground [&>span]:truncate",
        className
      )}
      {...props}
    >
      <Primitive.Value placeholder={children} />
      <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
    </Primitive.Trigger>
  )
}

function SelectContent({ className, children, ...props }: React.ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="select-content"
        position="popper"
        sideOffset={4}
        className={cn("z-50 max-h-80 min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg", className)}
        {...props}
      >
        <Primitive.Viewport>{children}</Primitive.Viewport>
      </Primitive.Content>
    </Primitive.Portal>
  )
}

function SelectItem({ className, children, ...props }: React.ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item
      data-slot="select-item"
      className={cn("flex h-7 cursor-default items-center justify-between gap-3 rounded-md px-2 text-sm outline-none data-highlighted:bg-accent", className)}
      {...props}
    >
      <Primitive.ItemText>{children}</Primitive.ItemText>
      <Primitive.ItemIndicator>
        <Check className="size-3.5" />
      </Primitive.ItemIndicator>
    </Primitive.Item>
  )
}

export { Select, SelectTrigger, SelectContent, SelectItem }
