import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const rowButtonVariants = cva(
  "flex w-full min-w-0 items-center gap-2 rounded-lg text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-secondary aria-selected:text-foreground [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "text-subtle",
        component: "text-component",
        custom: "text-custom",
      },
      size: {
        default: "h-8 px-2",
        layer: "h-7 pr-2 focus-visible:ring-inset",
        lg: "min-h-14 gap-3 px-3 py-2",
        text: "h-auto w-auto rounded-sm",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)

/** A clickable line of a list: a layer, a component, a session. */
function RowButton({ className, variant, size, ...props }: React.ComponentProps<"button"> & VariantProps<typeof rowButtonVariants>) {
  return <button type="button" data-slot="row-button" className={cn(rowButtonVariants({ variant, size, className }))} {...props} />
}

export { RowButton, rowButtonVariants }
