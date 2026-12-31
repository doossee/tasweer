import type { ReactNode, RefObject } from "react"
import { Maximize2, Minimize2, PanelRight, Plus, Rows2, X, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import { close, inSight, isBoth, isMain, MAIN, MIN, moreOf, show, type Dock, type Tab } from "@/lib/dock"
import { useKeyName, type CommandId } from "@/lib/keys"
import { cn } from "@/lib/utils"

export type TabInfo = { label: string; /** What the tab itself says when there is no room for all of that. */ short?: string; icon: LucideIcon; /** The site has nothing for it. */ hidden?: boolean }

type Props = {
  box: RefObject<HTMLDivElement | null>
  dock: Dock
  /** The active area of the window. */
  on: boolean
  onGrow(): void
  onHide(): void
  tabs: Record<Tab, TabInfo>
  onChange(change: (dock: Dock) => Dock): void
  onOpen(tab: Tab): void
  children(tab: Tab): ReactNode
}

/** The least that is left for the site. */
const SITE_ROOM = 360

export function SidePanel({ box, dock, on, onGrow, onHide, tabs, onChange, onOpen, children }: Props) {
  const nameOf = useKeyName()
  const both = isBoth(dock)
  const more = moreOf(dock).filter((t) => !tabs[t].hidden)
  const shown = [...MAIN, ...more]
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const room = box.current!.parentElement!.getBoundingClientRect()
    const width = Math.round(Math.max(MIN, Math.min(room.right - e.clientX, room.width - SITE_ROOM)))
    onChange((d) => ({ ...d, width, wide: false }))
  }
  const item = (label: string, Icon: LucideIcon, command: CommandId | null, act: () => void) => (
    <PopoverClose asChild key={label}>
      <RowButton onClick={act}>
        <Icon />
        <span className="flex-1">{label}</span>
        {command && <kbd className="font-sans text-xs text-muted-foreground">{nameOf(command)}</kbd>}
      </RowButton>
    </PopoverClose>
  )
  return (
    <div ref={box} data-dock="" className={cn("relative inset-y-0 z-30 flex min-h-0 max-w-3/5 shrink-0 flex-col border-l bg-background", dock.wide && "w-3/5")} style={dock.wide ? undefined : { width: dock.width }}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Ширина панели"
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-ring/50"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
      />
      {/* A part of the window's top line, so the window is dragged by it too. */}
      <header className="app-drag @container flex h-11 shrink-0 items-center gap-0.5 border-b px-2">
        <div role="tablist" className="app-no-drag flex min-w-0 items-center gap-0.5 overflow-hidden">
          {shown.map((t) => {
            const { label, short = label, icon: Icon } = tabs[t]
            const here = inSight(dock, t)
            return (
              <div key={t} className={cn("group flex h-7 min-w-0 items-center rounded-lg text-xs font-medium", here ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
                <button type="button" role="tab" aria-selected={here} aria-label={label} title={label} className="flex h-full min-w-0 items-center gap-1.5 rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" onClick={() => onChange((d) => show(d, t))}>
                  <Icon className="size-4 shrink-0" />
                  {/* With more of them than there is room for, only the open one is called by its name. */}
                  <span className={cn("truncate", !here && more.length > 0 && "@max-[480px]:hidden")}>{short}</span>
                </button>
                {!isMain(t) && here && (
                  <Button variant="ghost" size="icon-xs" className="mr-1" aria-label={`Закрыть ${label}`} title="Закрыть вкладку" onClick={() => onChange((d) => close(d, t))}>
                    <X />
                  </Button>
                )}
              </div>
            )
          })}
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label="Ещё" title="Открыть вкладку">
              <Plus />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-60">
            {(Object.keys(tabs) as Tab[]).filter((t) => !shown.includes(t) && !tabs[t].hidden).map((t) => item(tabs[t].label, tabs[t].icon, t, () => onOpen(t)))}
            <div className="my-1.5 border-t" />
            {item(dock.both ? "Слои и свойства по очереди" : "Слои и свойства вместе", Rows2, null, () => onChange((d) => ({ ...(isMain(d.active) ? d : show(d, "props")), both: !d.both })))}
          </PopoverContent>
        </Popover>
        <span className="flex-1" />
        <Tooltip label={dock.wide ? "Уменьшить" : "Расширить"} command="grow">
          <Button variant="ghost" size="icon-sm" className="app-no-drag" aria-label={dock.wide ? "Уменьшить" : "Расширить"} onClick={onGrow}>
            {dock.wide ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </Tooltip>
        <Tooltip label="Скрыть панель" command="panel">
          <Button variant="ghost" size="icon-sm" className="app-no-drag aria-pressed:bg-transparent aria-pressed:hover:bg-accent" aria-label="Панель справа" aria-pressed onClick={onHide}>
            <PanelRight />
          </Button>
        </Tooltip>
      </header>
      <Panel docked className="flex-1" data-on={on || undefined} data-pane={both ? "layers" : dock.active}>
        {children(both ? "layers" : dock.active)}
      </Panel>
      {both && (
        <Panel docked className="flex-1 border-t" data-on={on || undefined} data-pane="props">
          {children("props")}
        </Panel>
      )}
    </div>
  )
}
