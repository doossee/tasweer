import * as React from "react"
import { Check, ChevronDown } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"
import { Select as Primitive } from "radix-ui"

import { menuRoom } from "@/lib/desktop"
import { cn } from "@/lib/utils"

const Select = Primitive.Root

const triggerVariants = cva("flex min-w-0 items-center gap-2 outline-none data-placeholder:text-muted-foreground disabled:opacity-40 [&>span]:truncate", {
  variants: {
    look: {
      field: "h-8 w-full justify-between rounded-lg border bg-input px-2.5 text-sm hover:bg-accent focus-visible:border-ring",
      bare: "h-7 max-w-40 gap-1 rounded-full px-2 text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
    },
  },
  defaultVariants: { look: "field" },
})

function SelectTrigger({ className, look, children, ...props }: React.ComponentProps<typeof Primitive.Trigger> & VariantProps<typeof triggerVariants>) {
  return (
    <Primitive.Trigger
      data-slot="select-trigger"
      className={cn(triggerVariants({ look, className }))}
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
        collisionPadding={menuRoom()}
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
