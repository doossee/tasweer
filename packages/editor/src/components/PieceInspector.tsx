import { Component, Square } from "lucide-react"

import { SourceLink } from "@/components/Inspector"
import { StyleFields } from "@/components/StyleFields"
import { Badge } from "@/components/ui/badge"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Changes, Model, Slot } from "@/lib/api"
import type { Design, PartOf } from "@/lib/design"
import { fullName, WHENS, WIDE, type Piece } from "@/lib/pieces"
import type { Look } from "@/lib/preview"
import { places } from "@/lib/words"

export type DesignDoing = {
  /** Goes to another part of what is open. */
  pick(part: PartOf): void
  pickPiece(piece: Piece): void
  /** Shows a look on the page while it is being chosen. */
  preview(look: Look | null): void
  give(changes: Changes): void
  /** The same for one thing of a component that dresses itself by classes. */
  previewWorn(property: string, look: Look | null): void
  wear(property: string, changes: Changes): void
  /** Shows one line of the classes that such a component has in one place. */
  previewIn(slot: Slot, key: string, look: Look | null): void
  ask(text: string): void
  /** Has the copy that is looked at look like the others again. */
  likeOthers(): void
  resolveColor(token: string): string
}

/** Where else a change will be seen. */
export function reachIn({ component, isAnchored }: Design) {
  if (!isAnchored) return "Изменится на всём сайте, везде, где есть такая же часть"
  return component ? `Изменится ${component.usages.length > 1 ? `в ${places(component.usages.length)}, где стоит ${component.name}` : "только здесь"}` : "Изменится только здесь"
}

/** What the component is made of: not everything that can be pressed is seen on the page. */
export function PartList({ design, picked, onPick }: { design: Design; /** The block that is selected as a whole. */ picked?: string | null; onPick(part: PartOf): void }) {
  const { parts, label, title } = design
  if (parts.length < 2) return null
  return (
    <PanelSection data-section="parts">
      <PanelTitle>Из чего состоит {title}</PanelTitle>
      <div className="-mx-2 flex max-h-56 flex-col overflow-y-auto">
        {parts.map((part) => (
          <RowButton key={fullName(part)} variant="component" aria-selected={part.path ? fullName(part) === label : part.id === picked} onClick={() => onPick(part)}>
            {part.path ? <Square /> : <Component />}
            <span className="truncate">
              {part.name}
              {part.state && <span className="text-muted-foreground"> {part.state}</span>}
            </span>
          </RowButton>
        ))}
      </div>
    </PanelSection>
  )
}

/** A part of the component that is open, with all that can be changed in its look. */
export function PieceInspector({ design, model, doing }: { design: Design; model: Model; doing: DesignDoing }) {
  const { look, slot, component, title, open, label } = design
  if (!look || !slot) return null
  const [name, state] = label.split(", ")
  const code = component ?? model.elements[open.block ?? ""]
  return (
    <>
      <PanelSection className="gap-1">
        <div className="flex min-h-7 items-center gap-2">
          <h2 className="truncate text-base font-medium">{name}</h2>
          {state && <span className="truncate text-muted-foreground">{state}</span>}
          {title !== name && <Badge variant="component">{title}</Badge>}
        </div>
        {code && <SourceLink file={code.file} line={code.line} />}
      </PanelSection>
      <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
        <p className="text-component">{reachIn(design)}</p>
      </PanelSection>
      <PartList design={design} onPick={doing.pick} />
      <PanelSection>
        <StyleFields
          key={label}
          title="Вид"
          slots={[slot]}
          theme={model.theme}
          colors={model.colors}
          resolveColor={doing.resolveColor}
          width={WIDE}
          whens={WHENS}
          style={look.style}
          usual={look.usual}
          only={look.only}
          onPreview={doing.preview}
          onChange={([{ changes }]) => doing.give(changes)}
          onAsk={doing.ask}
          onReset={doing.likeOthers}
        />
      </PanelSection>
      {look.isEmpty && (
        <PanelSection>
          <PanelNote>Свой вид этой части в проекте ещё не задан, она выглядит так, как придумано в библиотеке.</PanelNote>
        </PanelSection>
      )}
    </>
  )
}
