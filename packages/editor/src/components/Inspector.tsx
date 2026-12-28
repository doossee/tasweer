import { useState } from "react"
import { ArrowDown, ArrowUp, Columns2, Component, Copy, ExternalLink, Plus, Replace, Rows2, Trash2 } from "lucide-react"

import { propertyOf, splitClass, tokens } from "tasweer/classes"

import type { Send } from "@/App"
import { ClassFields } from "@/components/ClassFields"
import { Field, TextField } from "@/components/Field"
import { PhraseFields } from "@/components/PhraseFields"
import { PropFields, propsOf } from "@/components/PropFields"
import { StyleFields } from "@/components/StyleFields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { openInEditor, type Changes, type ComponentInfo, type EditInput, type ElementInfo, type Model, type Slot } from "@/lib/api"
import { useKeyName } from "@/lib/keys"
import { usualOf } from "@/lib/kinds"
import type { Match } from "@/lib/match"
import type { Look } from "@/lib/preview"
import { useStyle } from "@/lib/style"
import { canMove, neighbours } from "@/lib/tree"
import { isComponent, labelOf, nameOf, places, plural } from "@/lib/words"

/** What a place decides for a component that stands in it. */
const PLACING = ["display", "m", "w", "maxW", "minW", "h", "stretch", "grow", "shrink", "span", "self", "position", "top", "right", "bottom", "left", "z", "items", "justify"]
/** What this copy has already been given of its own. It wins over the component, so it can only be changed here. */
const ownLook = (classes: string) => tokens(classes).flatMap((cls: string) => propertyOf(splitClass(cls).util) ?? [])

export type Actions = {
  stage(edit: EditInput | EditInput[]): Promise<boolean>
  open(key: string, look?: Record<string, string>): void
  resolveColor(token: string): string
  /** Shows a look on the page while it is being chosen. */
  preview(look: Look | null): void
  /** Put the design system's component in place of hand-written markup. */
  swap(id: string, match: Match | null): void
}

function SourceLink({ file, line }: { file: string; line: number }) {
  return (
    <RowButton size="text" title="Открыть в редакторе кода" className="gap-1.5 text-muted-foreground" onClick={() => openInEditor(file, line)}>
      <span className="truncate font-mono text-xs">
        {file.replace(/^src\//, "")}:{line}
      </span>
      <ExternalLink className="size-3" />
    </RowButton>
  )
}

function InspectorHeader({ title, kind, file, line }: { title: string; kind?: "component" | "custom"; file: string; line: number }) {
  return (
    <PanelSection className="gap-1">
      <div className="flex min-h-7 items-center gap-2">
        <h2 className="truncate text-base font-medium">{title}</h2>
        {kind === "component" && <Badge variant="component">Компонент</Badge>}
        {kind === "custom" && <Badge variant="custom">Самописное</Badge>}
      </div>
      <SourceLink file={file} line={line} />
    </PanelSection>
  )
}

function NewVariant({ component, from, el, actions }: { component: ComponentInfo; from?: string; el?: ElementInfo; actions: Actions }) {
  const [name, setName] = useState("")
  const cva = component.cva
  const group = cva && ("variant" in cva.groups ? "variant" : Object.keys(cva.groups)[0])
  if (!cva || !group || cva.typed) return null
  const source = from ?? cva.defaults[group]
  const create = async () => {
    const edits: EditInput[] = [{ type: "variant", cva: cva.id, group, name, classes: cva.groups[group][source]?.classes ?? "" }]
    if (el) edits.push({ type: "prop", id: el.id, name: group, value: name })
    if (await actions.stage(edits)) {
      setName("")
      actions.open(component.key, { [group]: name })
    }
  }
  return (
    <PanelSection>
      <PanelTitle>Новый вариант</PanelTitle>
      <PanelNote>Копия «{source}», которую можно изменить внутри компонента.</PanelNote>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (name) create()
        }}
      >
        <Input value={name} placeholder="promo" aria-label="Имя нового варианта" onChange={(e) => setName(e.target.value.trim())} />
        <Button type="submit" variant="secondary" size="icon" aria-label="Создать вариант" disabled={!name}>
          <Plus />
        </Button>
      </form>
    </PanelSection>
  )
}

type ElementProps = {
  model: Model
  id: string
  match: Match | null
  /** Itself on the page, and the width of that screen. */
  dom: Element | undefined
  width: number
  /** Its texts as they are on screen, the files with the code around it, and words from all over the page. */
  shown: string[]
  files: string[]
  page: string[]
  actions: Actions
  send: Send
}

export function ElementInspector({ model, id, match, dom, width, shown, files, page, actions, send }: ElementProps) {
  const keyName = useKeyName()
  const el = model.elements[id]
  const { stage } = actions
  const instance = isComponent(model, el) ? model.components[el.component!] : null
  const custom = model.custom.find((c) => c.id === id)
  const target = custom && model.components[custom.component]
  const name = labelOf(model, id)
  const row = neighbours(model, el)
  const earlier = row.findLast((e) => e.unit < el.unit)
  const later = row.find((e) => e.unit > el.unit)
  const groups = Object.entries(instance?.cva?.groups ?? {})
  const look = Object.fromEntries(groups.map(([g]) => [g, String(el.props[g] ?? instance!.cva!.defaults[g])]))
  const required = (group: string) => Boolean(instance?.cva?.required?.includes(group))
  const props = propsOf(el, instance?.props).filter((p) => !(p.name in look) && !el.dynamic.includes(p.name))
  /** Words of a component stand with its content once there are any. Until then they are one more thing to add to its settings. */
  const words = props.filter((p) => p.kind === "text")
  const spoken = !instance || el.texts.length > 0 || words.some((p) => p.name in el.props)
  const content = !instance ? props : spoken ? words : []
  const settings = props.filter((p) => !content.includes(p))
  const setProp = (name: string, value: string | number | boolean | null) => void stage({ type: "prop", id, name, value })
  const deaf = !el.hasClassName && el.component !== null && !model.components[el.component].takesClass
  const slot: Slot | null = el.className ?? (el.hasClassName || deaf ? null : { target: el.id, classes: "" })
  const style = useStyle(dom, model)

  return (
    <>
      <InspectorHeader title={nameOf(model, el)} kind={custom ? "custom" : instance ? "component" : undefined} file={el.file} line={el.line} />

      {custom && target && (
        <PanelSection data-section="swap">
          {match ? (
            <>
              <p>
                На {Math.round(match.score * 100)}% похож на {target.name}
                {Object.keys(match.props).length > 0 && ` (${Object.values(match.props).join(", ")})`}
              </p>
              {match.differs.length > 0 && <PanelNote>После замены изменится: {match.differs.join(", ")}.</PanelNote>}
            </>
          ) : (
            <p>Делает то же, что {target.name}. Чтобы сравнить вид, откройте страницу с этим элементом.</p>
          )}
          <Button
            variant="custom"
            onClick={() => actions.swap(id, match)}
          >
            <Replace />
            Заменить на {target.name}
          </Button>
        </PanelSection>
      )}

      {instance && (
        <PanelSection>
          {groups.map(([group, values]) => (
            <Field key={group} label={group}>
              <Select
                disabled={el.dynamic.includes(group)}
                value={el.dynamic.includes(group) ? "" : look[group]}
                onValueChange={(v) => stage({ type: "prop", id, name: group, value: v === instance.cva!.defaults[group] && !required(group) ? null : v })}
              >
                <SelectTrigger aria-label={group}>Задаётся в коде</SelectTrigger>
                <SelectContent>
                  {Object.keys(values).map((v) => (
                    <SelectItem key={v} value={v}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ))}
          <PropFields el={el} props={settings} onChange={setProp} />
          <Button variant="component" onClick={() => actions.open(instance.key, look)}>
            <Component />
            Открыть компонент
          </Button>
          <PanelNote>Цвет, скругление и форма меняются внутри компонента, сразу для всех его копий.</PanelNote>
        </PanelSection>
      )}

      {(el.texts.length > 0 || content.length > 0) && (
        <PanelSection>
          <PanelTitle>Содержимое</PanelTitle>
          {el.texts.map((t) => (
            <TextField key={t.index} label="Текст" value={t.value} onCommit={(v) => v.trim() && stage({ type: "text", id, index: t.index, value: v.trim() })} />
          ))}
          <PropFields el={el} props={content} onChange={setProp} />
        </PanelSection>
      )}

      {(el.phrases.length > 0 || el.dynamicText || el.dynamic.length > 0) && (
        <PhraseFields el={el} shown={shown} files={files} page={page} version={model.edits.map((e) => e.uid + (e.type === "locale" ? e.value : "")).join()} onStage={stage} />
      )}

      {!custom && slot && (
        <PanelSection>
          <StyleFields
            key={id}
            title={instance ? "Размещение" : "Вид"}
            slot={slot}
            theme={model.theme}
            colors={model.colors}
            resolveColor={actions.resolveColor}
            width={width}
            style={style}
            usual={instance ? [] : usualOf(el, dom)}
            only={instance ? [...PLACING, ...ownLook(slot.classes)] : undefined}
            onPreview={actions.preview}
            onChange={(changes: Changes) => stage({ type: "class", target: slot.target, changes })}
          />
        </PanelSection>
      )}
      {!custom && !slot && (
        <PanelSection>
          <PanelNote>{deaf ? `${nameOf(model, el)} не принимает размещение снаружи. Измените его внутри компонента или оберните в ряд.` : "Вид этого элемента собирается в коде, здесь его не изменить."}</PanelNote>
        </PanelSection>
      )}

      {canMove(el) && (
        <PanelSection>
          <PanelTitle>Блок</PanelTitle>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!earlier} onClick={() => stage({ type: "move", id, name, place: { before: earlier!.id } })}>
              <ArrowUp />
              Раньше
            </Button>
            <Button variant="secondary" disabled={!later} onClick={() => stage({ type: "move", id, name, place: { after: later!.id } })}>
              <ArrowDown />
              Позже
            </Button>
            <Button variant="secondary" title="Обернуть в ряд" onClick={() => stage({ type: "wrap", id, name, direction: "row" })}>
              <Columns2 />В ряд
            </Button>
            <Button variant="secondary" title="Обернуть в колонку" onClick={() => stage({ type: "wrap", id, name, direction: "column" })}>
              <Rows2 />В колонку
            </Button>
            <Button variant="secondary" title={keyName("duplicate")} onClick={() => stage({ type: "duplicate", id, name })}>
              <Copy />
              Копия
            </Button>
            <Button variant="destructive" title="Delete" onClick={() => stage({ type: "remove", id, name })}>
              <Trash2 />
              Удалить
            </Button>
          </div>
        </PanelSection>
      )}

      {instance?.system && <NewVariant component={instance} from={look.variant} el={el} actions={actions} />}
    </>
  )
}

export function ComponentInspector({ model, component, look, actions }: { model: Model; component: ComponentInfo; look: Record<string, string>; actions: Actions }) {
  const { cva } = component
  const usages = component.usages.map((id) => model.elements[id])
  const files = new Set(usages.map((u) => u.file)).size
  const using = (group: string, value: string) => usages.filter((u) => (u.props[group] ?? cva!.defaults[group]) === value).length
  const base = cva?.base ?? component.slot
  const fields = (slot: Slot) => (
    <ClassFields key={slot.target} slot={slot} theme={model.theme} colors={model.colors} resolveColor={actions.resolveColor} always={slot === base ? ["radius"] : undefined} onChange={(changes) => actions.stage({ type: "class", target: slot.target, changes })} />
  )
  return (
    <>
      <InspectorHeader title={component.name} kind="component" file={component.file} line={component.line} />
      <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
        <p className="text-component">{usages.length ? `Изменится в ${places(usages.length)}, в ${plural(files, "файле", "файлах", "файлах")}` : "Пока нигде не используется"}</p>
      </PanelSection>
      {Object.entries(cva?.groups ?? {}).map(([group, values]) => {
        const value = values[look[group]] ? look[group] : cva!.defaults[group]
        const slot = values[value]
        return (
          slot && (
            <PanelSection key={group} data-section={group}>
              <PanelTitle>
                {group}: {value}
              </PanelTitle>
              <PanelNote>Стоит в {places(using(group, value))}</PanelNote>
              {fields(slot)}
            </PanelSection>
          )
        )
      })}
      {cva?.typed && (
        <PanelSection>
          <PanelNote>Вид вариантов задан темой библиотеки, а не классами в этом файле. Здесь его можно только посмотреть.</PanelNote>
        </PanelSection>
      )}
      {base && (
        <PanelSection data-section="base">
          <PanelTitle>{cva ? "Общее для всех вариантов" : "Вид"}</PanelTitle>
          {fields(base)}
        </PanelSection>
      )}
      <NewVariant component={component} from={look.variant} actions={actions} />
      {usages.length > 0 && (
        <PanelSection>
          <PanelTitle>Где используется</PanelTitle>
          {usages.map((u) => (
            <SourceLink key={u.id} file={u.file} line={u.line} />
          ))}
        </PanelSection>
      )}
    </>
  )
}
