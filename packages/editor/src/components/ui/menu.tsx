import * as React from "react"
import { ChevronRight } from "lucide-react"
import { ContextMenu as Primitive } from "radix-ui"

import { menuRoom } from "@/lib/desktop"
import { useKeyName, type CommandId } from "@/lib/keys"
import { cn } from "@/lib/utils"

/** The menu of the right button. */
const Menu = Primitive.Root
const MenuTrigger = Primitive.Trigger
const MenuSub = Primitive.Sub

/** What is chosen runs once the menu is gone and has let go of the keyboard: it may want to give it to someone else. */
const Choose = React.createContext<(run: () => void) => void>(() => {})

const box = "z-50 min-w-52 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg outline-none"
const row = "flex h-7 cursor-default items-center gap-6 rounded-md px-2 text-sm outline-none data-disabled:opacity-40 data-highlighted:bg-accent data-[state=open]:bg-accent"

function MenuContent({ className, children, ...props }: React.ComponentProps<typeof Primitive.Content>) {
  const chosen = React.useRef<(() => void) | null>(null)
  const choose = React.useCallback((run: () => void) => void (chosen.current = run), [])
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="menu-content"
        collisionPadding={menuRoom()}
        className={cn(box, "max-h-(--radix-context-menu-content-available-height)", className)}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          const run = chosen.current
          chosen.current = null
          run?.()
        }}
        {...props}
      >
        <Choose value={choose}>{children}</Choose>
      </Primitive.Content>
    </Primitive.Portal>
  )
}

/** Its keys are those of a command, or some that never change. */
function MenuItem({ command, keys, className, onSelect, children, ...props }: Omit<React.ComponentProps<typeof Primitive.Item>, "onSelect"> & { command?: CommandId; keys?: string; onSelect(): void }) {
  const nameOf = useKeyName()
  const choose = React.useContext(Choose)
  const shown = command ? nameOf(command) : keys
  return (
    <Primitive.Item data-slot="menu-item" className={cn(row, className)} onSelect={() => choose(onSelect)} {...props}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {shown && <kbd className="font-sans text-xs text-muted-foreground">{shown}</kbd>}
    </Primitive.Item>
  )
}

const MenuLine = () => <Primitive.Separator className="mx-2 my-1 h-px bg-border" />

function MenuSubTrigger({ className, children, ...props }: React.ComponentProps<typeof Primitive.SubTrigger>) {
  return (
    <Primitive.SubTrigger data-slot="menu-sub-trigger" className={cn(row, className)} {...props}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ChevronRight className="size-3.5 text-muted-foreground" />
    </Primitive.SubTrigger>
  )
}

function MenuSubContent({ className, ...props }: React.ComponentProps<typeof Primitive.SubContent>) {
  return (
    <Primitive.Portal>
      <Primitive.SubContent data-slot="menu-sub-content" collisionPadding={menuRoom()} className={cn(box, "max-h-(--radix-context-menu-content-available-height) max-w-72", className)} {...props} />
    </Primitive.Portal>
  )
}

export { Menu, MenuTrigger, MenuContent, MenuItem, MenuLine, MenuSub, MenuSubTrigger, MenuSubContent }
