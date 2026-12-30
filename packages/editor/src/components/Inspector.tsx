import { useState } from "react"
import { ArrowDown, ArrowUp, Columns2, Component, Copy, ExternalLink, Plus, Replace, Rows2, Square, Trash2 } from "lucide-react"

import type { Send } from "@/App"
import { ClassFields } from "@/components/ClassFields"
import { Field, TextField } from "@/components/Field"
import { IconField } from "@/components/IconField"
import type { IconDoing } from "@/components/IconSwap"
import { PictureField } from "@/components/PictureField"
import { PhraseFields } from "@/components/PhraseFields"
import { PropFields, propsOf } from "@/components/PropFields"
import type { Doing } from "@/components/Selection"
import { ThingRows } from "@/components/ThingRows"
import { StyleFields } from "@/components/StyleFields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { openInEditor, type ComponentInfo, type EditInput, type ElementInfo, type Model, type Slot } from "@/lib/api"
import type { Block } from "@/lib/blocks"
import { CALLED } from "@/lib/called"
import { isFlutter } from "@/lib/flutter"
import { useKeyName } from "@/lib/keys"
import { settledIn } from "@/lib/icons"
import { fixedLook, hasOwnLook, isAfloat, isDeaf, keysOf, MUTE, onlyIn, slotOf, usualOf } from "@/lib/kinds"
import type { Match } from "@/lib/match"
import { inCode, propName, valueName } from "@/lib/names"
import type { Within } from "@/lib/grips"
import type { Look } from "@/lib/preview"
import { useStyle } from "@/lib/style"
import { neighbours, type Tree, type TreeNode } from "@/lib/tree"
import type { ThingDoing, Things } from "@/lib/things"
import { cn } from "@/lib/utils"
import { variantEdit } from "@/lib/variants"
import { isComponent, nameOf, places, plural, REPEATS, timesOf, wordsOf, type Part } from "@/lib/words"

export type Actions = {
  /** Returns what came of it, or nothing when it was refused. */
  stage(edit: EditInput | EditInput[]): Promise<Model | null>
  /** `part`: what is meant inside of it. */
  open(key: string, look?: Record<string, string>, part?: TreeNode | null): void
  resolveColor(token: string): string
  /** Shows a look on the page while it is being chosen. `within`: not on the element itself, but on what it holds. */
  preview(look: Look | null, within?: Within): void
  /** Put the design system's component in place of hand-written markup. */
  swap(id: string, match: Match | null): void
  /** Shows a block on the site, on another page when it is not on this one. */
  show(id: string): void
  /** Opens the chat about what is selected, with these words to go on from. */
  ask(text: string): void
}

function SourceLink({ file, line }: { file: string; line: number }) {
  return (
    <RowButton size="text" title={`Открыть код: ${file}:${line}`} className="gap-1.5 text-xs text-muted-foreground" onClick={() => openInEditor(file, line)}>
      <span className="truncate">Открыть код</span>
      <ExternalLink className="size-3" />
    </RowButton>
  )
}

function InspectorHeader({ title, words, copies = 1, kind, file, line }: { title: string; words?: string; copies?: number; kind?: "component" | "custom"; file: string; line: number }) {
  return (
    <PanelSection className="gap-1">
      <div className="flex min-h-7 items-center gap-2">
        <h2 className={cn("text-base font-medium", words ? "max-w-3/5 shrink-0 truncate" : "truncate")}>{title}</h2>
        {words && <span className="truncate text-muted-foreground">{words}</span>}
        {copies > 1 && (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums" title={REPEATS}>
            {timesOf(copies)}
          </span>
        )}
        {kind === "component" && <Badge variant="component">Компонент</Badge>}
        {kind === "custom" && <Badge variant="custom">Самописное</Badge>}
      </div>
      <SourceLink file={file} line={line} />
    </PanelSection>
  )
}

/** What cannot be done by hand is said right away, together with who can do it. */
function FixedLook({ why, ask, actions }: { why: string; ask: string; actions: Actions }) {
  return (
    <>
      <PanelNote>{why}</PanelNote>
      <Button variant="secondary" onClick={() => actions.ask(ask)}>
        Поручить Claude
      </Button>
    </>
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
      <PanelNote>Копия варианта «{valueName(source)}», которую можно изменить внутри компонента.</PanelNote>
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
  /** The same with all that goes with it. */
  block: Block
  match: Match | null
  /** Itself on the page, how many of it are there, and the width of that screen. */
  dom: Element | undefined
  copies: number
  width: number
  /** Its texts as they are on screen, the files with the code around it, and words from all over the page. */
  shown: string[]
  files: string[]
  page: string[]
  /** The component that it is a part of, when that is not only here. */
  part: Part | null
  /** The picture that it is, or only frames, on this page. */
  picture: Element | null
  tree: Tree | undefined
  /** The icon that it is, or has. */
  icon: IconDoing | null
  /** The list of the code that it shows, or that it is in. */
  things: Things | null
  onThing: ThingDoing
  actions: Actions
  doing: Doing
  send: Send
  onSelect(node: TreeNode): void
  onSwap(): void
  onMove(): void
  onUnbend(): void
  onLighten(src: string, file: File): void
  onTake(): Promise<unknown>
  /** Selects the copy of a component that this is a part of. */
  onCopy?: (() => void) | null
}

export function ElementInspector({ model, id, block, match, dom, copies, width, shown, files, page, part, onCopy, picture, tree, icon, things, onThing, actions, doing, send, onSelect, onSwap, onMove, onUnbend, onLighten, onTake }: ElementProps) {
  const keyName = useKeyName()
  const el = model.elements[id]
  const { stage } = actions
  const instance = isComponent(model, el) ? model.components[el.component!] : null
  const custom = model.custom.find((c) => c.id === id)
  const target = custom && model.components[custom.component]
  const row = neighbours(model, block)
  const earlier = row.findLast((e) => e.unit < block.unit)
  const later = row.find((e) => e.unit > block.unit)
  const groups = Object.entries(instance?.cva?.groups ?? {})
  const look = Object.fromEntries(groups.map(([g]) => [g, String(el.props[g] ?? instance!.cva!.defaults[g])]))
  const slot = slotOf(model, el, dom)
  const settled = settledIn(icon?.icon, el, Boolean(slot))
  const props = propsOf(el, instance?.props).filter((p) => !(p.name in look) && !el.dynamic.includes(p.name) && !settled.includes(p.name))
  /** Words of a component stand with its content once there are any. Until then they are one more thing to add to its settings. */
  const words = props.filter((p) => p.kind === "text")
  const spoken = !instance || el.texts.length > 0 || words.some((p) => p.name in el.props)
  const content = !instance ? props : spoken ? words : []
  const settings = props.filter((p) => !content.includes(p))
  const setProp = (name: string, value: string | number | boolean | null) => void stage({ type: "prop", id, name, value })
  const style = useStyle(dom, model)
  const fixed = instance && fixedLook(model, instance)
  const deaf = isDeaf(model, el)
  const { mute } = model.theme
  const isOwn = !instance || hasOwnLook(model, el)
  const wraps = block.moves && !isAfloat(dom)

  return (
    <>
      <InspectorHeader title={nameOf(model, el)} words={wordsOf(model, id)} copies={copies} kind={custom ? "custom" : instance ? "component" : undefined} file={el.file} line={el.line} />

      {part && (
        <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
          <p className="text-component">
            Вид изменится {part.reach}: это часть{" "}
            <button type="button" title={`Выбрать ${part.name} целиком`} className="rounded-sm underline decoration-component/50 underline-offset-4 outline-none hover:decoration-component focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onSelect(part.place)}>
              {part.name}
            </button>
          </p>
        </PanelSection>
      )}

      {things && (
        <PanelSection data-section="things">
          <PanelTitle>{things.kind.all}</PanelTitle>
          <ThingRows things={things} doing={onThing} className="-mx-2 max-h-56" />
        </PanelSection>
      )}

      {custom && target && (
        <PanelSection data-section="swap">
          {match ? (
            <>
              <p>
                На {Math.round(match.score * 100)}% похож на {target.name}
                {Object.keys(match.props).length > 0 && ` (${Object.values(match.props).map(valueName).join(", ")})`}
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
            <Field key={group} label={propName(group)} title={inCode(propName(group), group)}>
              <Select
                disabled={el.dynamic.includes(group)}
                value={el.dynamic.includes(group) ? "" : look[group]}
                onValueChange={(v) => stage(variantEdit(instance.cva!, id, group, v))}
              >
                <SelectTrigger aria-label={propName(group)}>Задаётся в коде</SelectTrigger>
                <SelectContent>
                  {Object.keys(values).map((v) => (
                    <SelectItem key={v} value={v} title={inCode(valueName(v), v)}>
                      {valueName(v)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ))}
          <PropFields el={el} props={settings} onChange={setProp} />
          {fixed ? (
            <FixedLook {...fixed} actions={actions} />
          ) : (
            <>
              <Button variant="component" onClick={() => actions.open(instance.key, look)}>
                <Component />
                Открыть компонент
              </Button>
              <PanelNote>{isOwn ? "Ниже меняется вид этой копии. Общее для всех копий меняется внутри компонента." : "Цвет, скругление и форма меняются внутри компонента, сразу для всех его копий."}</PanelNote>
            </>
          )}
        </PanelSection>
      )}

      {(el.texts.length > 0 || content.length > 0 || picture || icon) && (
        <PanelSection>
          <PanelTitle>Содержимое</PanelTitle>
          {picture && <PictureField model={model} tree={tree} dom={picture} onSwap={onSwap} onMove={onMove} onUnbend={onUnbend} onLighten={onLighten} onTake={onTake} />}
          {icon && <IconField model={model} id={id} doing={icon} onStage={(edit) => void stage(edit)} />}
          {el.texts.map((t) => (
            <TextField key={t.index} label="Текст" value={t.value} required onCommit={(v) => stage({ type: "text", id, index: t.index, value: v.trim() })} />
          ))}
          <PropFields el={el} props={content} onChange={setProp} />
        </PanelSection>
      )}

      {(el.phrases.length > 0 || el.dynamicText || el.dynamic.length > 0) && (
        <PhraseFields model={model} el={el} keys={keysOf(model, el)} shown={shown} files={files} page={page} send={send} onStage={stage} />
      )}

      {!custom && slot && (
        <PanelSection>
          <StyleFields
            key={id}
            title={isOwn ? "Вид" : "Размещение"}
            slots={[slot]}
            theme={model.theme}
            colors={model.colors}
            resolveColor={actions.resolveColor}
            width={width}
            style={style}
            usual={instance && !slot.can ? [] : usualOf(el, dom, model.theme.pair)}
            only={onlyIn(slot, Boolean(instance))}
            onPreview={actions.preview}
            onChange={([given]) => stage({ type: "class", ...given })}
            onAsk={actions.ask}
            onCopy={onCopy}
          />
        </PanelSection>
      )}
      {!custom && !slot && (mute ? !instance : !deaf || wraps) && (
        <PanelSection>
          {isFlutter(model) ? (
            <PanelNote>У «{nameOf(model, el)}» нет своих отступов и фона. Оберните в блок, и их можно будет задать блоку.</PanelNote>
          ) : mute ? <FixedLook why={MUTE} ask={`Измени вид ${nameOf(model, el)}: `} actions={actions} /> : deaf ? <PanelNote>{nameOf(model, el)} сам решает, сколько места занять. Оберните его в ряд, и размер и отступы можно будет задать ряду.</PanelNote> : <FixedLook why="Вид этого блока приходит из другого места кода." ask="Измени вид этого блока: " actions={actions} />}
        </PanelSection>
      )}

      {block.moves && (
        <PanelSection>
          <PanelTitle>Блок</PanelTitle>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!earlier} onClick={() => doing.move({ before: earlier!.id })}>
              <ArrowUp />
              Раньше
            </Button>
            <Button variant="secondary" disabled={!later} onClick={() => doing.move({ after: later!.id })}>
              <ArrowDown />
              Позже
            </Button>
            {wraps && (
              <>
                <Button variant="secondary" title="Обернуть в ряд" onClick={() => doing.wrap("row")}>
                  <Columns2 />В ряд
                </Button>
                <Button variant="secondary" title="Обернуть в колонку" onClick={() => doing.wrap("column")}>
                  <Rows2 />В колонку
                </Button>
                {isFlutter(model) && (
                  <Button variant="secondary" title="Обернуть в блок со своими отступами и фоном" onClick={() => doing.wrap("box")}>
                    <Square />В блок
                  </Button>
                )}
              </>
            )}
            <Button variant="secondary" title={keyName("duplicate")} onClick={doing.duplicate}>
              <Copy />
              Копия
            </Button>
            <Button variant="destructive" title="Delete" onClick={doing.remove}>
              <Trash2 />
              Удалить
            </Button>
          </div>
        </PanelSection>
      )}

      {!mute && instance?.system && <NewVariant component={instance} from={look.variant} el={el} actions={actions} />}
    </>
  )
}

export function ComponentInspector({ model, component, look, actions }: { model: Model; component: ComponentInfo; look: Record<string, string>; actions: Actions }) {
  const { cva } = component
  const usages = component.usages.map((id) => model.elements[id])
  const files = new Set(usages.map((u) => u.file)).size
  const using = (group: string, value: string) => usages.filter((u) => String(u.props[group] ?? cva!.defaults[group]) === value).length
  const base = cva?.base ?? component.slot
  const fixed = fixedLook(model, component)
  const { mute } = model.theme
  const fields = (slot: Slot) => (
    <ClassFields key={slot.target} slot={slot} theme={model.theme} colors={model.colors} resolveColor={actions.resolveColor} always={slot === base ? ["radius"] : undefined} onChange={(changes) => actions.stage({ type: "class", target: slot.target, changes })} />
  )
  return (
    <>
      <InspectorHeader title={component.name} kind="component" file={component.file} line={component.line} />
      {fixed ? (
        <PanelSection>
          <FixedLook {...fixed} actions={actions} />
        </PanelSection>
      ) : (
        <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
          <p className="text-component">{usages.length ? `Изменится в ${places(usages.length)}, в ${plural(files, "файле", "файлах", "файлах")}` : "Пока нигде не используется"}</p>
        </PanelSection>
      )}
      {Object.entries(cva?.groups ?? {}).map(([group, values]) => {
        const value = values[look[group]] ? look[group] : cva!.defaults[group]
        const slot = values[value]
        return (
          !mute && slot && (
            <PanelSection key={group} data-section={group}>
              <PanelTitle title={`${group}: ${value}`}>
                {propName(group)}: {valueName(value).toLowerCase()}
              </PanelTitle>
              <PanelNote>Стоит в {places(using(group, value))}</PanelNote>
              {fields(slot)}
            </PanelSection>
          )
        )
      })}
      {cva?.typed && !fixed && Object.values(cva.groups).some((values) => Object.values(values).includes(null)) && (
        <PanelSection>
          <PanelNote>Чем варианты отличаются, задано в коде. Здесь меняется то, что у них общее.</PanelNote>
        </PanelSection>
      )}
      {!mute && base && (
        <PanelSection data-section="base">
          <PanelTitle>{cva ? "Общее для всех вариантов" : "Вид"}</PanelTitle>
          {fields(base)}
        </PanelSection>
      )}
      {!mute && <NewVariant component={component} from={look.variant} actions={actions} />}
      {usages.length > 0 && (
        <PanelSection>
          <PanelTitle>Где используется</PanelTitle>
          {usages.map((u) => (
            <div key={u.id} className="group flex items-center">
              <RowButton size="text" title={`Показать ${CALLED.at}`} className="min-w-0 flex-1 text-xs text-muted-foreground" onClick={() => actions.show(u.id)}>
                <span className="truncate">{[model.components[u.owner ?? ""]?.name, wordsOf(model, u.id)].filter(Boolean).join(": ")}</span>
              </RowButton>
              <Button variant="ghost" size="icon-xs" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Открыть код: ${u.file}:${u.line}`} title={`Открыть код: ${u.file}:${u.line}`} onClick={() => openInEditor(u.file, u.line)}>
                <ExternalLink />
              </Button>
            </div>
          ))}
        </PanelSection>
      )}
    </>
  )
}
