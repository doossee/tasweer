import { ChevronUp, SlidersHorizontal } from "lucide-react"
import type { ReactNode } from "react"

import type { DesignDoing } from "@/components/PieceInspector"
import { QuickFields } from "@/components/QuickBar"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Tooltip } from "@/components/ui/tooltip"
import type { Model } from "@/lib/api"
import type { Design } from "@/lib/design"
import { WIDE, type Piece } from "@/lib/pieces"
import { useStyle } from "@/lib/style"

type BarProps = { label: string; /** What is around it, the nearest first. */ outer: Piece[]; nameOf(piece: Piece): string; onPick(piece: Piece): void; full: boolean; onFull(): void; children: ReactNode }
function Bar({ label, outer, nameOf, onPick, full, onFull, children }: BarProps) {
  return (
    <Panel data-quick="" data-piece="" className="max-w-full flex-row items-center gap-0.5 rounded-xl p-1 shadow-lg">
      <Popover>
        <Tooltip label="Выбрать то, что вокруг" keys="⇧Enter">
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" disabled={!outer.length} className="max-w-52 gap-1 px-2 text-component disabled:opacity-100">
              <span className="truncate">{label}</span>
              {outer.length > 0 && <ChevronUp className="text-muted-foreground" />}
            </Button>
          </PopoverTrigger>
        </Tooltip>
        <PopoverContent side="top" className="max-h-80 w-60 overflow-y-auto">
          {outer.map((piece, i) => (
            <PopoverClose asChild key={i}>
              <RowButton variant="component" onClick={() => onPick(piece)}>
                <span className="truncate">{nameOf(piece)}</span>
              </RowButton>
            </PopoverClose>
          ))}
        </PopoverContent>
      </Popover>
      {children}
      <Tooltip label="Все свойства" command="props">
        <Button variant="ghost" size="icon-sm" aria-label="Все свойства" aria-pressed={full} onClick={onFull}>
          <SlidersHorizontal />
        </Button>
      </Tooltip>
    </Panel>
  )
}

type Props = { design: Design; model: Model; full: boolean; doing: DesignDoing; onFull(): void }
/** Stands by a part of the component that is open: what it is called, what is around it, and the few things that are changed in it most often. */
export function PieceBar({ design, model, full, doing, onFull }: Props) {
  const { look, slot, label, outer } = design
  if (!look || !slot) return null
  return (
    <Bar label={label} outer={outer} nameOf={design.nameOf} onPick={doing.pickPiece} full={full} onFull={onFull}>
      <QuickFields properties={look.quick} slot={slot} style={look.style} width={WIDE} model={model} resolveColor={doing.resolveColor} onPreview={doing.preview} onChange={doing.give} />
    </Bar>
  )
}

/** The same for a component that dresses itself. Each thing of its look is said in one place: in what is common to all copies, or in the variant that this one is in. */
export function DressBar({ design, model, full, doing, onFull }: Props) {
  const { dress, component, width } = design
  const style = useStyle(dress?.dom, model)
  if (!dress || !component) return null
  return (
    <Bar label={component.name} outer={[]} nameOf={design.nameOf} onPick={doing.pickPiece} full={full} onFull={onFull}>
      {dress.quick.map((property) => (
        <QuickFields key={property} properties={[property]} slot={design.decider(property)!} style={style} width={width} model={model} resolveColor={doing.resolveColor} onPreview={(look) => doing.previewWorn(property, look)} onChange={(changes) => doing.wear(property, changes)} />
      ))}
    </Bar>
  )
}
