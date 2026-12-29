import type { ReactNode, RefObject } from "react"
import { Ellipsis, Maximize2, Minimize2, Rows2, X, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import { close, isBoth, MAIN, MIN, show, type Dock, type Tab } from "@/lib/dock"
import { useKeyName, type CommandId } from "@/lib/keys"
import { cn } from "@/lib/utils"

export type TabInfo = { label: string; icon: LucideIcon; /** The site has nothing for it. */ hidden?: boolean }

type Props = { box: RefObject<HTMLDivElement | null>; dock: Dock; /** The active area of the window. */ on: boolean; onGrow(): void; tabs: Record<Tab, TabInfo>; onChange(change: (dock: Dock) => Dock): void; onOpen(tab: Tab): void; children(tab: Tab): ReactNode }

/** The least that is left for the site. */
const SITE_ROOM = 360

const TITLE = "rounded-md px-2 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"

export function SidePanel({ box, dock, on, onGrow, tabs, onChange, onOpen, children }: Props) {
  const nameOf = useKeyName()
  const both = isBoth(dock)
  const passing = MAIN.includes(dock.active) ? null : dock.active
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
    <div ref={box} data-dock="" className={cn("relative flex min-h-0 max-w-3/5 shrink-0 flex-col gap-2", dock.wide && "w-3/5")} style={dock.wide ? undefined : { width: dock.width }}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Ширина панели"
        className="absolute inset-y-3 -left-2 z-10 w-2 cursor-col-resize rounded-sm hover:bg-secondary"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
      />
      <Panel docked className="flex-1" data-on={on || undefined} data-pane={both ? "layers" : dock.active}>
        <header className="flex h-10 shrink-0 items-center gap-1 px-2">
          {both ? (
            <span className={TITLE}>{tabs.layers.label}</span>
          ) : passing ? (
            <>
              <span className={TITLE}>{tabs[passing].label}</span>
              <Tooltip label={dock.back ? `Назад к панели «${tabs[dock.back].label}»` : "Закрыть"}>
                <Button variant="ghost" size="icon-sm" aria-label={`Закрыть ${tabs[passing].label}`} onClick={() => onChange((d) => close(d, passing))}>
                  <X />
                </Button>
              </Tooltip>
            </>
          ) : (
            <div role="tablist" className="flex items-center gap-1">
              {MAIN.map((t) => (
                <button key={t} type="button" role="tab" aria-selected={t === dock.active} className={cn(TITLE, t === dock.active ? "text-foreground" : "text-muted-foreground/70 hover:text-foreground")} onClick={() => onChange((d) => show(d, t))}>
                  {tabs[t].label}
                </button>
              ))}
            </div>
          )}
          <span className="flex-1" />
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Ещё" title="Ещё">
                <Ellipsis />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60">
              {(Object.keys(tabs) as Tab[]).filter((t) => !MAIN.includes(t) && t !== passing && !tabs[t].hidden).map((t) => item(tabs[t].label, tabs[t].icon, t, () => onOpen(t)))}
              <div className="my-1.5 border-t" />
              {!passing && item(both ? "Слои и свойства по очереди" : "Слои и свойства вместе", Rows2, null, () => onChange((d) => ({ ...d, both: !d.both })))}
              {item(dock.wide ? "Уменьшить" : "Расширить", dock.wide ? Minimize2 : Maximize2, "grow", onGrow)}
            </PopoverContent>
          </Popover>
        </header>
        {children(both ? "layers" : dock.active)}
      </Panel>
      {both && (
        <Panel docked className="flex-1" data-on={on || undefined} data-pane="props">
          <header className="flex h-10 shrink-0 items-center px-2">
            <span className={TITLE}>{tabs.props.label}</span>
          </header>
          {children("props")}
        </Panel>
      )}
    </div>
  )
}
