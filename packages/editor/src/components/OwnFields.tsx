import { OwnNote } from "@/components/ClassFields"
import { StyleFields } from "@/components/StyleFields"
import { Button } from "@/components/ui/button"
import { PanelSection } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Tooltip } from "@/components/ui/tooltip"
import type { Changes, Model } from "@/lib/api"
import type { Within } from "@/lib/grips"
import type { OwnLook } from "@/lib/own"
import { WHENS } from "@/lib/pieces"
import type { Look } from "@/lib/preview"
import { useStyle } from "@/lib/style"
import { lowered, places } from "@/lib/words"

export type OwnDoing = {
  /** Shows a look on the page while it is being chosen. `within`: not on the block itself, but on what it holds. */
  preview(look: Look | null, within?: Within): void
  give(changes: Changes): void
  /** Has the block look like all others that go by the same rule. */
  likeOthers(properties: string[]): void
  ask(text: string): void
  resolveColor(token: string): string
}

type Props = { own: OwnLook; model: Model; doing: OwnDoing }
/** All that can be changed in the look of a block that a stylesheet dresses. Where the same rule dresses others, the person says who is meant. */
export function OwnFields({ own, model, doing }: Props) {
  const style = useStyle(own.dom, model)
  return (
    <PanelSection data-section="own">
      {own.places > 0 && (
        <Segmented aria-label="Где меняется вид" value={own.isAll ? "all" : "here"} onValueChange={(value) => own.setAll(value === "all")}>
          <SegmentedItem value="all" title="Так же выглядят и другие блоки, и изменятся они вместе">
            В {places(own.places)}
          </SegmentedItem>
          <SegmentedItem value="here" title="Изменится только этот блок">
            <span className="truncate">{own.here}</span>
          </SegmentedItem>
        </Segmented>
      )}
      <OwnNote own={own.said} slot={own.slot} isBlock isHere onReset={() => doing.likeOthers(Object.keys(own.said))} />
      <StyleFields
        key={`${own.el.id} ${own.isAll}`}
        title="Вид"
        slots={[own.slot]}
        theme={own.theme}
        colors={own.colors}
        resolveColor={doing.resolveColor}
        width={own.width}
        whens={WHENS}
        style={style}
        usual={own.usual}
        only={own.only}
        isBlock={!own.isCopied}
        isIcon={own.isIcon}
        onPreview={doing.preview}
        onChange={([{ changes }]) => doing.give(changes)}
        onAsk={doing.ask}
        onReset={() => doing.likeOthers(Object.keys(own.slot.own ?? {}))}
      />
    </PanelSection>
  )
}

/** The same in the bar by the block: who is meant, in a word or two. */
export function OwnReach({ own }: { own: OwnLook }) {
  if (!own.places) return null
  return (
    <Tooltip label={own.isAll ? "Так же выглядят и другие блоки, и меняются они вместе. Нажмите, чтобы менять только этот" : "Меняется только этот блок. Нажмите, чтобы менять все, что выглядят так же"}>
      <Button variant="ghost" size="sm" className="max-w-40 px-1.5 text-xs text-component" onClick={() => own.setAll(!own.isAll)}>
        <span className="truncate">{own.isAll ? `в ${places(own.places)}` : lowered(own.here)}</span>
      </Button>
    </Tooltip>
  )
}
