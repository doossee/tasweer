import { useRef, type ReactNode } from "react"
import { ArrowUpToLine, Maximize2, Minimize2, Plus, SquareSplitVertical, X, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import { close, lower, MIN, raise, show, type Dock, type Tab } from "@/lib/dock"
import { useKeyName } from "@/lib/keys"
import { cn } from "@/lib/utils"

export type TabInfo = { label: string; icon: LucideIcon; command: Tab; /** Something in it is waiting. */ count?: number }

type Props = { dock: Dock; /** The active area of the window. */ on: boolean; onGrow(): void; tabs: Record<Tab, TabInfo>; onChange(change: (dock: Dock) => Dock): void; children(tab: Tab): ReactNode }

/** The least that is left for the site. */
const SITE_ROOM = 360

export function SidePanel({ dock, on, onGrow, tabs, onChange, children }: Props) {
  const nameOf = useKeyName()
  const panel = useRef<HTMLDivElement>(null)
  const others = (Object.keys(tabs) as Tab[]).filter((t) => !dock.tabs.includes(t) && t !== dock.below)
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = panel.current!
    const room = box.parentElement!.getBoundingClientRect()
    const width = Math.round(Math.max(MIN, Math.min(room.right - e.clientX, room.width - SITE_ROOM)))
    onChange((d) => ({ ...d, width, wide: false }))
  }
  return (
    <div ref={panel} data-dock="" className={cn("relative flex min-h-0 max-w-3/5 shrink-0 flex-col gap-2", dock.wide && "w-3/5")} style={dock.wide ? undefined : { width: dock.width }}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Ширина панели"
        className="absolute inset-y-3 -left-2 z-10 w-2 cursor-col-resize rounded-sm hover:bg-secondary"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
      />
      <Panel className="flex-1" data-on={on || undefined} data-pane={dock.active}>
        <header className="flex h-10 shrink-0 items-center gap-0.5 border-b px-1.5">
          <div role="tablist" className="flex min-w-0 items-center gap-0.5 overflow-hidden">
            {dock.tabs.map((t) => {
              const { label, icon: Icon } = tabs[t]
              const on = t === dock.active
              // With many tabs only the open one keeps its name.
              const named = on || dock.wide || dock.tabs.length < 3
              return (
                <div key={t} className={cn("flex h-7 items-center rounded-lg text-xs font-medium", on ? "shrink-0 bg-secondary text-foreground" : "min-w-7 shrink text-muted-foreground hover:bg-accent hover:text-foreground")}>
                  <button type="button" role="tab" aria-selected={on} aria-label={label} title={label} className="flex h-full min-w-0 items-center gap-1.5 rounded-lg pl-2 outline-none last:pr-2 focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onChange((d) => show(d, t))}>
                    <Icon className="size-3.5 shrink-0" />
                    {named && <span className="truncate">{label}</span>}
                  </button>
                  {on && (
                    <button type="button" aria-label={`Закрыть вкладку ${label}`} className="mx-1 rounded-sm p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onChange((d) => close(d, t))}>
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {others.length > 0 && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Открыть ещё панель" title="Открыть ещё панель">
                  <Plus />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-52">
                {others.map((t) => {
                  const { label, icon: Icon, command } = tabs[t]
                  return (
                    <PopoverClose asChild key={t}>
                      <RowButton onClick={() => onChange((d) => show(d, t))}>
                        <Icon />
                        <span className="flex-1">{label}</span>
                        <kbd className="font-sans text-xs text-muted-foreground">{nameOf(command)}</kbd>
                      </RowButton>
                    </PopoverClose>
                  )
                })}
              </PopoverContent>
            </Popover>
          )}
          <span className="flex-1" />
          <Tooltip label="Поставить вниз, под другую панель">
            <Button variant="ghost" size="icon-sm" aria-label="Поставить вниз" onClick={() => onChange(lower)}>
              <SquareSplitVertical />
            </Button>
          </Tooltip>
          <Tooltip label={dock.wide ? "Уменьшить" : "Расширить"} command="grow">
            <Button variant="ghost" size="icon-sm" aria-label={dock.wide ? "Уменьшить панель" : "Расширить панель"} onClick={onGrow}>
              {dock.wide ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </Tooltip>
          <Tooltip label="Закрыть панель" command="panel">
            <Button variant="ghost" size="icon-sm" aria-label="Закрыть панель" onClick={() => onChange((d) => ({ ...d, open: false, wide: false }))}>
              <X />
            </Button>
          </Tooltip>
        </header>
        {children(dock.active)}
      </Panel>
      {dock.below && (
        <Panel className="flex-1" data-on={on || undefined} data-pane={dock.below}>
          <header className="flex h-10 shrink-0 items-center gap-1 border-b pr-1.5 pl-3.5 text-xs font-medium">
            <span className="flex-1">{tabs[dock.below].label}</span>
            <Tooltip label="Вернуть во вкладки">
              <Button variant="ghost" size="icon-sm" aria-label="Вернуть во вкладки" onClick={() => onChange(raise)}>
                <ArrowUpToLine />
              </Button>
            </Tooltip>
            <Tooltip label="Закрыть">
              <Button variant="ghost" size="icon-sm" aria-label={`Закрыть ${tabs[dock.below].label}`} onClick={() => onChange((d) => close(d, d.below!))}>
                <X />
              </Button>
            </Tooltip>
          </header>
          {children(dock.below)}
        </Panel>
      )}
    </div>
  )
}
