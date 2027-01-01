import { Component, Eye, EyeOff, Square } from "lucide-react"

import { SourceLink } from "@/components/Inspector"
import { ReachNote, type Reaching } from "@/components/ReachNote"
import { StyleFields } from "@/components/StyleFields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Changes, Model, Slot } from "@/lib/api"
import type { Design, PartOf } from "@/lib/design"
import { fullName, WHENS, WIDE, type Piece } from "@/lib/pieces"
import type { Look } from "@/lib/preview"
import { cn } from "@/lib/utils"

export type DesignDoing = {
  /** Goes to another part of what is open. */
  pick(part: PartOf): void
  pickPiece(piece: Piece): void
  /** Takes a part off the page, or brings it back. */
  hide(part: PartOf): void
  show(part: PartOf): void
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

/** What the component is made of: not everything that can be pressed is seen on the page. */
export function PartList({ design, picked, doing }: { design: Design; /** The block that is selected as a whole. */ picked?: string | null; doing: Pick<DesignDoing, "pick" | "hide" | "show"> }) {
  const { parts, hidden, label, title } = design
  if (parts.length + hidden.length < 2) return null
  return (
    <PanelSection data-section="parts">
      <PanelTitle>Из чего состоит {title}</PanelTitle>
      <div className="-mx-2 flex max-h-56 flex-col overflow-y-auto">
        {parts.map((part) => (
          <div key={fullName(part)} className="group relative shrink-0">
            <RowButton variant="component" className={cn(part.isUnseen && "opacity-60")} title={part.isUnseen ? "Сейчас этого нет на экране" : undefined} aria-selected={part.path ? fullName(part) === label : part.id === picked} onClick={() => doing.pick(part)}>
              {part.path ? <Square /> : part.isUnseen ? <EyeOff /> : <Component />}
              <span className="truncate">
                {part.name}
                {part.state && <span className="text-muted-foreground"> {part.state}</span>}
              </span>
            </RowButton>
            {part.path && !part.isWhole && (
              <Button variant="ghost" size="icon-xs" className="absolute inset-y-0 right-1 my-auto text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Скрыть: ${fullName(part)}`} title="Скрыть" onClick={() => doing.hide(part)}>
                <Eye />
              </Button>
            )}
          </div>
        ))}
        {hidden.map((part) => (
          <RowButton key={`${fullName(part)} ${part.words} hidden`} data-hidden="" className="shrink-0 text-muted-foreground" title="Показать снова" onClick={() => doing.show(part)}>
            <EyeOff />
            <span className="flex-1 truncate">
              {fullName(part)}
              {part.words && <span className="opacity-70"> {part.words}</span>}
            </span>
            <span className="shrink-0 text-xs text-foreground">Показать</span>
          </RowButton>
        ))}
      </div>
    </PanelSection>
  )
}

/** A part of the component that is open, with all that can be changed in its look. */
export function PieceInspector({ design, model, doing, reach, ...ways }: { design: Design; model: Model; doing: DesignDoing; reach: string } & Reaching) {
  const { look, slot, component, title, open, label, at } = design
  if (!look || !slot) return null
  const [name, state = ""] = label.split(", ")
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
      <ReachNote {...ways}>{reach}</ReachNote>
      <PartList design={design} doing={doing} />
      {design.isHidden ? (
        <PanelSection>
          <PanelNote>Эта часть скрыта, на странице её не видно.</PanelNote>
          <Button variant="secondary" size="sm" className="self-start" onClick={() => doing.show({ ...at!, path: at!.path!, name, state })}>
            <Eye />
            Показать
          </Button>
        </PanelSection>
      ) : (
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
      )}
      {look.isEmpty && !design.isHidden && (
        <PanelSection>
          <PanelNote>Свой вид этой части в проекте ещё не задан, она выглядит так, как придумано в библиотеке.</PanelNote>
        </PanelSection>
      )}
    </>
  )
}
