import { useState, type ReactNode } from "react"
import { ArrowDown, ArrowUp, Columns2, Copy, ExternalLink, Eye, MapPin, Paintbrush, Plus, Replace, Rows2, Square, Trash2 } from "lucide-react"

import type { Send } from "@/App"
import { ClassFields, KEPT, OwnNote } from "@/components/ClassFields"
import { OwnFields, type OwnDoing } from "@/components/OwnFields"
import { Field, TextField } from "@/components/Field"
import { IconField } from "@/components/IconField"
import type { IconDoing } from "@/components/IconSwap"
import { PictureField } from "@/components/PictureField"
import { PhraseFields } from "@/components/PhraseFields"
import { OutcomeFields } from "@/components/OutcomeFields"
import { PaintFields } from "@/components/PaintFields"
import { PropFields, propsOf } from "@/components/PropFields"
import type { Doing } from "@/components/Selection"
import { ReachNote, type Reaching } from "@/components/ReachNote"
import { ThingFields } from "@/components/ThingFields"
import { ThingRows } from "@/components/ThingRows"
import { StyleFields } from "@/components/StyleFields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { openInEditor, type ComponentInfo, type EditInput, type ElementInfo, type Model, type Slot } from "@/lib/api"
import { canWrap, type Block } from "@/lib/blocks"
import { CALLED } from "@/lib/called"
import { toldFor } from "@/lib/charts"
import { isKept } from "@/lib/copies"
import { lookHome, type Design } from "@/lib/design"
import { isFlutter } from "@/lib/flutter"
import { fontsOn } from "@/lib/fonts"
import { useKeyName } from "@/lib/keys"
import { settledIn } from "@/lib/icons"
import { fixedLook, hasOwnLook, isAfloat, isDeaf, keysOf, onlyIn, slotOf, usualOf, wearerOf } from "@/lib/kinds"
import type { Match } from "@/lib/match"
import { inCode, propName, valueName } from "@/lib/names"
import type { Chosen } from "@/lib/outcomes"
import type { OwnLook } from "@/lib/own"
import { paintsIn, type Shown } from "@/lib/paints"
import type { Within } from "@/lib/grips"
import type { Look } from "@/lib/preview"
import { acting, laidAgain, splitKey, worksOn } from "@/lib/properties"
import { shapeOf } from "@/lib/shapes"
import { useStyle } from "@/lib/style"
import { ALONE, canDetach, sharing } from "@/lib/twins"
import { nextTo, type Tree, type TreeNode } from "@/lib/tree"
import type { ThingDoing, Things } from "@/lib/things"
import { cn } from "@/lib/utils"
import { variantEdit } from "@/lib/variants"
import { isComponent, nameOf, places, plural, REPEATS, timesOf, wordsOf, type Part } from "@/lib/words"

/** `look`: which of its variants is meant, and `part` and `dom`, what inside of it. With `shared` it is what all places show, and one with a look of its own is taken only where there is no other. */
export type Opening = { look?: Record<string, string>; part?: TreeNode | null; dom?: Element | null; /** In all its variants, apart from the page. */ stage?: boolean; /** The page to go back to, when it was found on another one. */ from?: string; /** Only the places with this class. */ mark?: string; shared?: boolean }
export type Actions = {
  /** Returns what came of it, or nothing when it was refused. */
  stage(edit: EditInput | EditInput[]): Promise<Model | null>
  /** Opens a component to have its look changed: where it stands on the page, or apart from it when it is not there. */
  open(key: string, how?: Opening): void
  /** The same for a block of a library that stands on the page by itself. */
  openBlock(id: string, dom?: Element | null): void
  /** Opens a page where the component stands, and the component on it. */
  find(key: string): void
  /** Has only this place look different, and not all that show the same component. */
  alone(id: string): void
  resolveColor(token: string): string
  /** Shows a look on the page while it is being chosen. `within`: not on the element itself, but on what it holds. `keeps`: some of it is not for this part. */
  preview(look: Look | null, within?: Within, keeps?: (part: Element, name: string) => boolean): void
  /** Put the design system's component in place of hand-written markup. */
  swap(id: string, match: Match | null): void
  /** Shows a block on the site, on another page when it is not on this one. */
  show(id: string): void
  /** Opens the chat about what is selected, with these words to go on from. */
  ask(text: string): void
  /** Has the copy that is looked at look like the others again, where it says a part of its look itself. */
  likeOthers(): void
}

export function SourceLink({ file, line }: { file: string; line: number }) {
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

/** What cannot be done right here is said together with where it can, and who can do it. */
function FixedLook({ why, ask, actions, onChange }: { why: string; ask: string; actions: Actions; onChange?: () => void }) {
  return (
    <>
      <PanelNote>{why}</PanelNote>
      {onChange && (
        <Button variant="component" onClick={onChange}>
          <Paintbrush />
          Изменить на странице
        </Button>
      )}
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
      actions.open(component.key, { look: { [group]: name }, stage: true })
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
  /** On which other pages it is seen, when it is a part of no such component. */
  spread: string | null
  /** The other parts of the component that is open. */
  parts?: ReactNode
  /** The picture that it is, or only frames, on this page. */
  picture: Element | null
  tree: Tree | undefined
  /** A library has made what is in it, and its look is changed part by part. */
  made: boolean
  /** Its look, where no classes say it but a stylesheet. `isReading`: that is not known yet. */
  own: OwnLook | null
  isReading: boolean
  onOwn: OwnDoing
  /** This copy of a component gets a look of its own beside what that one gives it. */
  free: boolean
  /** The icon that it is, or has. */
  icon: IconDoing | null
  /** Colours that its code gives it by themselves. */
  paints: Shown[]
  /** Settings that its code chooses by the data. */
  outcomes: Chosen[]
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

export function ElementInspector({ model, id, block, match, dom, copies, width, shown, files, page, part, spread, parts, onCopy, picture, tree, made, own, isReading, onOwn, free, icon, paints, outcomes, things, onThing, actions, doing, send, onSelect, onSwap, onMove, onUnbend, onLighten, onTake }: ElementProps) {
  const keyName = useKeyName()
  const el = model.elements[id]
  const { stage } = actions
  const instance = isComponent(model, el) ? model.components[el.component!] : null
  const custom = model.custom.find((c) => c.id === id)
  const target = custom && model.components[custom.component]
  const [earlier, later] = [true, false].map((isBack) => nextTo(model, [block], isBack))
  const groups = Object.entries(instance?.cva?.groups ?? {})
  const home = instance && lookHome(model, id)
  const look = Object.fromEntries(groups.map(([g]) => [g, String(el.props[g] ?? instance!.cva!.defaults[g])]))
  const wearer = wearerOf(model, el, dom)
  const slot = slotOf(model, el, dom)
  const settled = settledIn(icon?.icon, el, Boolean(slot))
  const painted = paintsIn(model, el)
  const told = toldFor(model, el)
  // What dresses a copy in an app may have settings too: a hint that comes up over it.
  const props = propsOf(told, instance?.props ? [...instance.props, ...(el.settings ?? [])] : el.settings).filter((p) => !(p.name in look) && !told.dynamic.includes(p.name) && !settled.includes(p.name) && !painted.includes(p.name))
  /** Words of a component stand with its content once there are any. Until then they are one more thing to add to its settings. */
  const words = props.filter((p) => p.kind === "text")
  const spoken = el.texts.length > 0 || words.some((p) => p.name in el.props)
  /** The kinds that a ready widget comes in stand where a component has its variants. */
  const content = el.chart ? [] : !instance ? props.filter((p) => p.kind !== "choice") : spoken ? words : []
  const settings = props.filter((p) => !content.includes(p))
  const setProp = (name: string, value: string | number | boolean | null) => void stage({ type: "prop", id: told.id, name, value })
  const style = useStyle(dom, model)
  const deaf = isDeaf(model, el)
  const { mute } = model.theme
  const worn = own ?? (slot && { slot, width, theme: model.theme })
  const shownBy = worn && acting(worn.slot.classes, ["display"], worn.width, worn.theme)
  const show = () => {
    const { condition } = shownBy!
    const changes = { [`${condition}/display`]: laidAgain(model.edits, own ? { id: own.el.id } : { target: slot!.target }, condition, style) }
    return own ? onOwn.give(changes) : void stage({ type: "class", target: slot!.target, changes })
  }
  /** The words of a button or a row in an app are blocks of their own, and are changed here too. */
  const texts = [el, ...Object.values(model.elements).filter((one) => one.grip === id)].flatMap((one) => one.texts.map((t) => ({ ...t, id: one.id })))
  const isOwn = !instance || free || hasOwnLook(model, el)
  const isAlone = !canDetach(model, home?.key)
  const wraps = block.moves && !isAfloat(dom) && canWrap(model, [block])

  return (
    <>
      <InspectorHeader title={nameOf(model, el)} words={wordsOf(model, id)} copies={copies} kind={custom ? "custom" : instance ? "component" : undefined} file={el.file} line={el.line} />

      {part && !own?.isAll && (
        <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
          <p className="text-component">
            Вид изменится {part.reach}: это часть{" "}
            <button type="button" title={`Выбрать ${part.name} целиком`} className="rounded-sm underline decoration-component/50 underline-offset-4 outline-none hover:decoration-component focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onSelect(part.place)}>
              {part.name}
            </button>
          </p>
        </PanelSection>
      )}
      {spread && !part && !own?.isAll && (
        <PanelSection className="mx-2 rounded-xl bg-component-muted px-2">
          <p className="text-component">Вид изменится {spread}: этот блок для них общий</p>
        </PanelSection>
      )}

      {parts}

      {things?.index != null && <ThingFields things={things} index={things.index} doing={onThing} />}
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
          {groups.filter(([group]) => !outcomes.some((one) => one.id === id && one.name === group)).map(([group, values]) => (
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
          <OutcomeFields outcomes={outcomes.filter(({ name, from }) => from.length || name in look)} onStage={stage} />
          <PropFields el={el} props={settings} onChange={setProp} />
          <div className="flex gap-2 *:flex-1">
            <Button variant="component" onClick={() => actions.open(home!.key, { look: home!.look })}>
              <Paintbrush />
              Изменить вид
            </Button>
            {!isAlone && !free && (
              <Button variant="secondary" title={ALONE} onClick={() => actions.alone(id)}>
                <MapPin />
                Только здесь
              </Button>
            )}
          </div>
          <PanelNote>{isOwn ? "Ниже меняется вид этой копии. Общее для всех копий меняется внутри компонента." : `Цвет, скругление и форма меняются в самом ${home!.name}, ${isAlone ? "сразу везде, где он стоит." : "сразу везде, а «Только здесь» меняет одно это место."}`}</PanelNote>
        </PanelSection>
      )}

      {made && !instance && (
        <PanelSection>
          <Button variant="component" onClick={() => actions.openBlock(id)}>
            <Paintbrush />
            Изменить вид
          </Button>
          <PanelNote>Это готовый блок из библиотеки. Его цвета, форма и отступы меняются по частям: нажмите на нужную часть.</PanelNote>
        </PanelSection>
      )}

      {!instance && !el.chart && settings.length > 0 && (
        <PanelSection>
          <PropFields el={el} props={settings} onChange={setProp} />
        </PanelSection>
      )}

      {(paints.length > 0 || (el.chart && settings.length > 0)) && (
        <PanelSection data-section="paint">
          <PaintFields id={id} paints={paints} actions={actions} />
          {el.chart && <PropFields el={told} props={settings} onChange={setProp} />}
        </PanelSection>
      )}

      {(texts.length > 0 || content.length > 0 || picture || icon) && (
        <PanelSection>
          <PanelTitle>Содержимое</PanelTitle>
          {picture && <PictureField model={model} tree={tree} dom={picture} onSwap={onSwap} onMove={onMove} onUnbend={onUnbend} onLighten={onLighten} onTake={onTake} />}
          {icon && <IconField model={model} id={id} doing={icon} onStage={(edit) => void stage(edit)} />}
          {texts.map((t) => (
            <TextField key={`${t.id} ${t.index}`} label="Текст" value={t.value} required onCommit={(v) => stage({ type: "text", id: t.id, index: t.index, value: v.trim() })} />
          ))}
          <PropFields el={el} props={content} onChange={setProp} />
        </PanelSection>
      )}

      {(el.phrases.length > 0 || el.dynamicText || el.dynamic.length > 0) && (
        <PhraseFields model={model} el={el} keys={keysOf(model, el)} shown={shown} files={files} page={page} send={send} onStage={stage} />
      )}

      {shownBy?.util === "hidden" && (
        <PanelSection>
          <PanelNote>{shownBy.condition ? "На экране такой ширины этот блок скрыт." : "Этот блок скрыт, на странице его не видно."}</PanelNote>
          <Button variant="secondary" size="sm" className="self-start" onClick={show}>
            <Eye />
            Показать
          </Button>
        </PanelSection>
      )}
      {slot && (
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
            usual={instance && !slot.can && !free ? [] : usualOf(wearer, dom, model.theme.pair)}
            only={onlyIn(slot, Boolean(instance) && !free)}
            shapeOf={(classes) => shapeOf(model.skin.shapes, el, classes)}
            font={style && model.skin.fonts ? [...fontsOn(model.skin.fonts, [style.fontFamily])][0] : undefined}
            onPreview={actions.preview}
            onChange={([given]) => stage({ type: "class", ...given })}
            onAsk={actions.ask}
            onCopy={onCopy}
            onReset={actions.likeOthers}
          />
        </PanelSection>
      )}
      {own && <OwnFields own={own} model={model} doing={onOwn} />}
      {!slot && !made && !own && (mute ? !instance && !isReading : !deaf || wraps) && el.chart !== "part" && (
        <PanelSection>
          {isFlutter(model) ? (
            <PanelNote>У «{nameOf(model, el)}» нет своих отступов и фона. Оберните в блок, и их можно будет задать блоку.</PanelNote>
          ) : deaf && !mute ? <PanelNote>{nameOf(model, el)} сам решает, сколько места занять. Оберните его в ряд, и размер и отступы можно будет задать ряду.</PanelNote> : <FixedLook why="Вид этого блока приходит из другого места кода." ask="Измени вид этого блока: " actions={actions} />}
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

/** So many places are told at first. */
const FIRST = 6
/** Where a component stands. Places that would be told by the same words are one line. */
function Usages({ model, usages, onShow }: { model: Model; usages: ElementInfo[]; onShow(id: string): void }) {
  const [all, setAll] = useState(false)
  const lines = new Map<string, ElementInfo[]>()
  for (const u of usages) {
    const said = [[model.components[u.owner ?? ""]?.name ?? u.file.split("/").at(-1), wordsOf(model, u.id)].filter(Boolean).join(": "), u.mark && "свой вид"].filter(Boolean).join(" · ")
    lines.set(said, [...(lines.get(said) ?? []), u])
  }
  const shown = [...lines].slice(0, all ? undefined : FIRST)
  return (
    <PanelSection data-section="usages">
      <PanelTitle>Где используется</PanelTitle>
      {shown.map(([said, [first, ...others]]) => (
        <div key={said} className="group flex items-center">
          <RowButton size="text" title={`Показать ${CALLED.at}`} className="min-w-0 flex-1 text-xs text-muted-foreground" onClick={() => onShow(first.id)}>
            <span className="truncate">{said}</span>
            {others.length > 0 && <span className="shrink-0 tabular-nums">{timesOf(others.length + 1)}</span>}
          </RowButton>
          <Button variant="ghost" size="icon-xs" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Открыть код: ${first.file}:${first.line}`} title={`Открыть код: ${first.file}:${first.line}`} onClick={() => openInEditor(first.file, first.line)}>
            <ExternalLink />
          </Button>
        </div>
      ))}
      {lines.size > shown.length && (
        <Button variant="ghost" size="sm" className="-ml-2 self-start px-2 text-muted-foreground" onClick={() => setAll(true)}>
          Показать все: {lines.size}
        </Button>
      )}
    </PanelSection>
  )
}

type ComponentProps = {
  model: Model
  component: ComponentInfo
  look: Record<string, string>
  actions: Actions
  /** It is seen where it stands, and its parts are pressed there. */
  onSite: Pick<Design, "dress" | "decider" | "width" | "mark"> | null
  /** Where a change of it will be seen there. */
  reach?: string
  /** Shows a line of one of its places on the page while it is being chosen. */
  onPreview?(slot: Slot, key: string, look: Look | null): void
  /** The list of what it is made of. */
  parts?: ReactNode
} & Reaching

export function ComponentInspector({ model, component, look, actions, onSite, reach, onAlone, onShared, onPreview, parts }: ComponentProps) {
  const { cva } = component
  const own = onSite?.dress?.own ?? {}
  const usages = component.usages.map((id) => model.elements[id])
  const shared = sharing(model, component).map((id) => model.elements[id])
  const files = new Set(shared.map((u) => u.file)).size
  const using = (group: string, value: string) => usages.filter((u) => String(u.props[group] ?? cva!.defaults[group]) === value).length
  const base = cva?.base ?? component.slot
  const fixed = fixedLook(model, component)
  const { mute } = model.theme
  /** The copy on the screen may have it from somewhere else, and then a change here is seen on others. */
  const whyNot = (slot: Slot, key: string) => {
    const { condition, property } = splitKey(key)
    if (!onSite?.dress || !worksOn(condition, onSite.width, model.theme)) return null
    if (isKept(own, property)) return KEPT
    const by = onSite.decider(property)?.target
    return by === slot.target || by === base?.target ? null : "задаёт вариант"
  }
  const fields = (slot: Slot) => (
    <ClassFields
      key={slot.target}
      slot={slot}
      theme={model.theme}
      colors={model.colors}
      resolveColor={actions.resolveColor}
      always={slot === base ? ["radius"] : undefined}
      whyNot={(key) => whyNot(slot, key)}
      onPreview={onPreview && ((key, look) => onPreview(slot, key, look))}
      onChange={(changes) => actions.stage({ type: "class", target: slot.target, changes })}
    />
  )
  const header = <InspectorHeader title={component.name} kind="component" file={component.file} line={component.line} />
  const toPress = (
    <PanelSection>
      <PanelNote>Нажмите на любую часть {component.name}, и здесь появятся её цвет, размер, отступы и скругление.</PanelNote>
    </PanelSection>
  )
  // What its code says of the look is for all places.
  if (onSite?.mark)
    return (
      <>
        {header}
        <ReachNote onAlone={onAlone} onShared={onShared}>{reach!}</ReachNote>
        {toPress}
        {parts}
      </>
    )
  return (
    <>
      {header}
      {fixed && !onSite ? (
        <PanelSection>
          <FixedLook {...fixed} actions={actions} onChange={usages.length ? () => actions.find(component.key) : undefined} />
        </PanelSection>
      ) : (
        <ReachNote onAlone={onAlone}>{shared.length ? `Изменится в ${places(shared.length)}, в ${plural(files, "файле", "файлах", "файлах")}` : "Пока нигде не используется"}</ReachNote>
      )}
      {fixed && onSite && toPress}
      {Object.keys(own).length > 0 && (
        <PanelSection>
          <OwnNote own={own} slot={base ?? {}} onReset={actions.likeOthers} />
        </PanelSection>
      )}
      {parts}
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
      {usages.length > 0 && <Usages model={model} usages={usages} onShow={actions.show} />}
    </>
  )
}
