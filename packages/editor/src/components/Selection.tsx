import type { ReactNode } from "react"
import { Columns2, Copy, Rows2, SlidersHorizontal, Trash2 } from "lucide-react"

import { Field } from "@/components/Field"
import type { Actions } from "@/components/Inspector"
import { StyleFields } from "@/components/StyleFields"
import { Button } from "@/components/ui/button"
import { Panel, PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Tooltip } from "@/components/ui/tooltip"
import type { Around, Changes, Model, Place } from "@/lib/api"
import { canWrap, inOneBox, type Block } from "@/lib/blocks"
import type { CommandId } from "@/lib/keys"
import { hasOwnLook, onlyInAll, slotOf, usualOf } from "@/lib/kinds"
import { inCode, propName, valueName } from "@/lib/names"
import type { OwnLooks } from "@/lib/own"
import { WHENS } from "@/lib/pieces"
import type { Look } from "@/lib/preview"
import { useStyle } from "@/lib/style"
import { lookOf } from "@/lib/tree"
import { variantEdit } from "@/lib/variants"
import { domOf, isComponent, nameOf, wordsOf } from "@/lib/words"

/** What can be done with everything that is selected. */
export type Doing = { move(place: Place): void; wrap(direction: Around): void; duplicate(): void; remove(): void }

type Common = { model: Model; /** Without those that lie in others. */ blocks: Block[]; count: number; doing: Doing }

/** Stands by the element that was selected first. */
export function SelectionBar({ model, blocks, count, doing, full, onFull }: Common & { full: boolean; onFull(): void }) {
  const button = (label: string, icon: ReactNode, run: () => void, command?: CommandId, on?: boolean) => (
    <Tooltip label={label} command={command}>
      <Button variant="ghost" size="icon-sm" aria-label={label} aria-pressed={on} onClick={run}>
        {icon}
      </Button>
    </Tooltip>
  )
  return (
    <Panel data-quick="" className="flex-row items-center gap-0.5 rounded-xl p-1 shadow-lg">
      <span className="px-2 text-xs font-medium whitespace-nowrap tabular-nums">Выбрано: {count}</span>
      {canWrap(model, blocks) && (
        <>
          {button("Обернуть в ряд", <Columns2 />, () => doing.wrap("row"))}
          {button("Обернуть в колонку", <Rows2 />, () => doing.wrap("column"))}
        </>
      )}
      {button("Сделать копию", <Copy />, doing.duplicate, "duplicate")}
      {button("Удалить", <Trash2 />, doing.remove, "remove")}
      {button("Общие свойства", <SlidersHorizontal />, onFull, "props", full)}
    </Panel>
  )
}

type Props = Common & {
  picks: string[]
  /** The first of them on the page, and the width of that screen. */
  dom: Element | undefined
  width: number
  /** Their looks, where no classes say them but stylesheets. `isReading`: that is not known yet. */
  own: OwnLooks | null
  isReading: boolean
  onOwn: { preview(look: Look | null): void; give(given: Changes[]): void; ask(text: string): void }
  actions: Actions
  onSelect(id: string): void
}

/** What several elements have in common. A change goes to all of them, as one step. */
export function SelectionInspector({ model, picks, blocks, count, dom, width, own, isReading, onOwn, actions, doing, onSelect }: Props) {
  const all = picks.map((id) => model.elements[id])
  const [first] = all
  const style = useStyle(dom, model)
  const component = isComponent(model, first) && all.every((el) => el.component === first.component) ? model.components[first.component!] : null
  const instances = all.some((el) => isComponent(model, el))
  const slots = own?.slots ?? all.flatMap((el) => slotOf(model, el, domOf(el.id)) ?? [])
  const doms = own?.doms ?? all.flatMap((el) => { const its = domOf(el.id); return its && slotOf(model, el, its) ? its : [] })
  const common = { slots, theme: model.theme, colors: own?.colors ?? model.colors, resolveColor: actions.resolveColor, style, styles: style ? doms.filter((one) => one.isConnected).map(lookOf) : [] }
  const { cva } = component ?? {}

  const pickVariant = (group: string, value: string) =>
    actions.stage(all.filter((el) => !el.dynamic.includes(group)).map((el) => variantEdit(cva!, el.id, group, value)))

  return (
    <>
      <PanelSection className="gap-1">
        <h2 className="flex min-h-7 items-center text-base font-medium">Выбрано: {count}</h2>
        <div className="-mx-2 max-h-40 overflow-y-auto">
          {all.map((el) => (
            <RowButton key={el.id} size="layer" className="pl-2" variant={isComponent(model, el) ? "component" : "default"} title="Выбрать только его" onClick={() => onSelect(el.id)}>
              <span className="shrink-0">{nameOf(model, el)}</span>
              <span className="truncate text-muted-foreground">{wordsOf(model, el.id)}</span>
            </RowButton>
          ))}
        </div>
      </PanelSection>

      {cva && Object.keys(cva.groups).length > 0 && (
        <PanelSection>
          {Object.entries(cva.groups).map(([group, values]) => {
            const now = new Set(all.map((el) => (el.dynamic.includes(group) ? "" : String(el.props[group] ?? cva.defaults[group]))))
            return (
              <Field key={group} label={propName(group)} title={inCode(propName(group), group)}>
                <Select value={now.size === 1 ? [...now][0] : ""} onValueChange={(v) => pickVariant(group, v)}>
                  <SelectTrigger aria-label={propName(group)}>разные</SelectTrigger>
                  <SelectContent>
                    {Object.keys(values).map((v) => (
                      <SelectItem key={v} value={v} title={inCode(valueName(v), v)}>
                        {valueName(v)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )
          })}
        </PanelSection>
      )}

      {slots.length > 0 && (
        <PanelSection>
          {own ? (
            <StyleFields {...common} key={own.ids.join()} title="Вид" theme={own.theme} width={own.width} whens={WHENS} usual={own.usual} only={own.only} isBlock isIcon={own.isIcon} onPreview={onOwn.preview} onChange={(given) => onOwn.give(given.map(({ changes }) => changes))} onAsk={onOwn.ask} />
          ) : (
            <StyleFields
              {...common}
              key={picks.join()}
              title={all.some((el) => isComponent(model, el) && !hasOwnLook(model, el)) ? "Размещение" : "Вид"}
              width={width}
              usual={instances && !slots.every((slot) => slot.can) ? [] : usualOf(first, dom, model.theme.pair)}
              only={onlyInAll(slots, instances, Boolean(component))}
              onPreview={actions.preview}
              onChange={(given) => actions.stage(given.map((one) => ({ type: "class", ...one })))}
              onAsk={actions.ask}
            />
          )}
          {slots.length < all.length && <PanelNote>{all.length - slots.length} из выбранных вид снаружи не принимают, их это не изменит.</PanelNote>}
        </PanelSection>
      )}
      {!slots.length && model.theme.mute && !isReading && (
        <PanelSection>
          <PanelNote>Вид этих блоков приходит из другого места кода.</PanelNote>
        </PanelSection>
      )}

      <PanelSection>
        <PanelTitle>Вместе</PanelTitle>
        {!inOneBox(blocks) && <PanelNote>Эти блоки стоят в разных местах кода, поэтому обернуть их вместе нельзя.</PanelNote>}
        <div className="grid grid-cols-2 gap-2">
          {canWrap(model, blocks) && (
            <>
              <Button variant="secondary" title="Обернуть в ряд" onClick={() => doing.wrap("row")}>
                <Columns2 />В ряд
              </Button>
              <Button variant="secondary" title="Обернуть в колонку" onClick={() => doing.wrap("column")}>
                <Rows2 />В колонку
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={doing.duplicate}>
            <Copy />
            Копия
          </Button>
          <Button variant="destructive" onClick={doing.remove}>
            <Trash2 />
            Удалить
          </Button>
        </div>
      </PanelSection>
    </>
  )
}
