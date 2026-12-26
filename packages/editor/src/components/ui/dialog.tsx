import * as React from "react"
import { X } from "lucide-react"
import { Dialog as Primitive } from "radix-ui"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const Dialog = Primitive.Root

function DialogContent({ className, title, children, ...props }: React.ComponentProps<typeof Primitive.Content> & { title: string }) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay data-slot="dialog-overlay" className="fixed inset-0 z-40 bg-background/70" />
      <Primitive.Content
        data-slot="dialog-content"
        aria-describedby={undefined}
        className={cn("fixed top-1/2 left-1/2 z-40 flex max-h-11/12 w-11/12 max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-card shadow-lg outline-none", className)}
        {...props}
      >
        <header className="flex items-center justify-between border-b py-2.5 pr-2.5 pl-5">
          <Primitive.Title className="text-base font-medium">{title}</Primitive.Title>
          <Primitive.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Закрыть">
              <X />
            </Button>
          </Primitive.Close>
        </header>
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  )
}

export { Dialog, DialogContent }
