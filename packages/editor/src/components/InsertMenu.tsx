import { useState, type Ref } from "react"
import {
  CircleDot, CircleUserRound, Columns2, Component, GitCommitHorizontal, Heading, ImagePlus, LayoutList, ListCollapse, LoaderCircle, Minus, PanelTop, Plus, RectangleEllipsis, Rows2, Smile, SquareCheck, Tag, TextCursorInput, ToggleRight, Type, type LucideIcon,
} from "lucide-react"

import { IconPicker } from "@/components/IconPicker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { Block, EditInput, Model, Shapes } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { pullOut } from "@/lib/drag"
import { readyName } from "@/lib/flutter"
import { usualLook } from "@/lib/icons"
import { useOffers, type Offer } from "@/lib/offers"
import { takesPasted } from "@/lib/pasted"
import { fits } from "@/lib/search"
import { cn } from "@/lib/utils"
import { calledOf, nounOf } from "@/lib/words"

type Insert = Extract<EditInput, { type: "insert" }>
export type Piece = { block: Block } | Pick<Extract<Insert, { componentKey: string }>, "componentKey" | "told" | "inside"> | Pick<Extract<Insert, { icon: unknown }>, "icon">

/** What it is, its name, and other words that it is looked for by. */
const BLOCKS: [Block, string, string, LucideIcon][] = [
  ["heading", "Заголовок", "текст название title heading", Heading],
  ["text", "Абзац", "текст подпись описание text paragraph", Type],
  ["row", "Ряд", "рядом строка row", Columns2],
  ["column", "Колонка", "столбец стопка column stack", Rows2],
]
/** What Flutter has ready: other words that it is looked for by. That it is for an iPhone makes no difference. */
const READY: Record<string, [string, LucideIcon]> = {
  Button: ["button", RectangleEllipsis], IconButton: ["button", CircleDot], TextField: ["ввод инпут input", TextCursorInput], Card: ["", PanelTop], ListTile: ["пункт", LayoutList], ExpansionTile: ["раскрывающийся accordion", ListCollapse],
  Checkbox: ["флажок чекбокс", SquareCheck], Switch: ["тумблер toggle", ToggleRight], Slider: ["слайдер бегунок", GitCommitHorizontal], Chip: ["чип тег бейдж tag badge", Tag], CircleAvatar: ["фото круг", CircleUserRound], Divider: ["разделитель separator", Minus],
  LinearProgressIndicator: ["прогресс", LoaderCircle],
}

type Props = {
  model: Model
  /** The page that new blocks go to. */
  doc: Document | undefined
  /** The component being edited: it cannot hold itself. */
  owner: string | null
  /** Where the piece will go, in words. Null when nothing is selected: then the place is asked for afterwards. */
  where: string | null
  /** Where an icon and other small things will go instead. */
  small?: string
  open: boolean
  onOpenChange(open: boolean): void
  /** With `isPulled` the person holds it, and will let it go in its place. */
  onInsert(piece: Piece, isPulled?: boolean): void
  /** A component that cannot do without data, and what it has to be told. */
  onInsertMade(key: string, shapes: Shapes, isPulled?: boolean): void
  /** To a place where a component stands that nothing can be made up for. */
  onFind(key: string): void
  /** A picture, of the project or from the computer. Nothing where they cannot be put yet. */
  onPicture?(): void
  /** One that they have copied elsewhere. */
  onPaste(file: File): void
  /** The button itself. */
  ref?: Ref<HTMLButtonElement>
}

/** A list that is longer than this is looked through by typing. */
const LONG = 6

/** New blocks for the page: the plain ones, which any page is made of, then the components of the project, those of its system first, and what the platform has ready. */
export function InsertMenu({ model, doc, owner, where, small, open, onOpenChange, onInsert, onInsertMade, onFind, onPicture, onPaste, ref }: Props) {
  const [typed, setTyped] = useState("")
  /** An icon is being chosen. */
  const [icons, setIcons] = useState(false)
  const all = useOffers(model, open).filter((c) => c.key !== owner).sort((a, b) => Number(b.system) - Number(a.system) || b.uses - a.uses)
  const isMeant = (c: { name: string }) => fits(c.name, `${calledOf(c.name)} ${nounOf(c.name) ?? ""}`, typed)
  const fitting = all.filter(isMeant)
  const components = fitting.filter((c) => c.shapes !== null).map((c) => ({ ...c, run: (isPulled?: boolean) => (c.shapes ? onInsertMade(c.key, c.shapes, isPulled) : onInsert({ componentKey: c.key }, isPulled)) }))
  /** Whoever looks for one of these is told what it takes. */
  const others = typed.trim() ? fitting.filter((c) => c.shapes === null).map((c) => ({ ...c, run: () => onFind(c.key) })) : []
  /** The project may have it all the same: a window, or a frame for others. */
  const bound = typed.trim() ? Object.values(model.components).filter((c) => c.kind !== "single" && isMeant(c)).sort((a, b) => b.usages.length - a.usages.length)[0] : undefined
  /** `on`: the menu goes on with it. */
  const blocks: { name: string; icon: LucideIcon; on?: boolean; still?: boolean; run(isPulled?: boolean): void }[] = [
    ...BLOCKS.map(([block, name, words, icon]) => ({ name, words, icon, run: (isPulled?: boolean) => onInsert({ block }, isPulled) })),
    ...(onPicture ? [{ name: "Картинка…", words: "фото изображение логотип файл с компьютера", icon: ImagePlus, still: true, run: () => onPicture() }] : []),
    ...(doc && model.icons.length ? [{ name: "Иконка…", words: "значок знак символ пиктограмма icon", icon: Smile, on: true, run: () => setIcons(true) }] : []),
  ].filter(({ name, words }) => fits(name, words, typed))
  const ready = (model.ready ?? []).flatMap((block) => {
    const [words, icon] = READY[block.replace(/^(Cupertino|Filled)/, "")]
    const name = readyName(block)
    return fits(name, `${block} ${calledOf(block)} ${words}`, typed) ? [{ name, icon, run: (isPulled?: boolean) => onInsert({ block }, isPulled) }] : []
  })
  const change = (open: boolean) => {
    setTyped("")
    setIcons(false)
    onOpenChange(open)
  }
  /** It can be pressed, or pulled to its place at once. */
  const taken = (run: (isPulled?: boolean) => void) => ({
    onClick: () => run(),
    onPointerDown: (e: React.PointerEvent) => pullOut(e, () => (change(false), run(true))),
  })
  const row = ({ key, name, shapes, run }: Offer & { run(isPulled?: boolean): void }) => (
    <PopoverClose asChild key={key}>
      <RowButton variant="component" {...(shapes === null ? { onClick: () => run() } : taken(run))}>
        <Component />
        <span className="truncate">{name}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{nounOf(name)}</span>
      </RowButton>
    </PopoverClose>
  )
  const pasted = takesPasted((file) => (change(false), onPaste(file)))
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button ref={ref} variant="ghost" size="icon" aria-label="Вставить" title="Вставить (I)">
          <Plus />
        </Button>
      </PopoverTrigger>
      {icons ? (
        <PopoverContent className="w-80" onPaste={pasted}>
          <IconPicker
            model={model}
            doc={doc!}
            onPick={({ source, name }) => {
              change(false)
              onInsert({ icon: { name, source, props: usualLook(model, source) } })
            }}
          />
        </PopoverContent>
      ) : (
        <PopoverContent className={cn("max-h-112 overflow-y-auto", model.ready ? "w-84" : "w-64")} onPaste={pasted}>
          {all.length + (model.ready?.length ?? 0) > LONG && (
            <form
              className="sticky -top-1.5 -m-1.5 mb-0 bg-popover p-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                const [first] = [...blocks, ...components, ...ready, ...others]
                if (!typed.trim() || !first) return
                if (!("on" in first && first.on)) change(false)
                first.run()
              }}
            >
              <Input autoFocus aria-label="Что вставить" placeholder="Кнопка, таблица, Card" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </form>
          )}
          <PanelNote className="px-2 py-1.5">
            {where ?? `Выберите, что вставить, потом покажите место ${CALLED.at}.`}
            {small && <span className="mt-1 block">{small}</span>}
          </PanelNote>
          <div className="grid grid-cols-2">
            {blocks.map(({ name, icon: Icon, on, still, run }) => {
              const cell = (
                <RowButton key={name} {...(on || still ? { onClick: () => run() } : taken(run))}>
                  <Icon />
                  {name}
                </RowButton>
              )
              return on ? cell : <PopoverClose asChild key={name}>{cell}</PopoverClose>
            })}
          </div>
          {components.length > 0 && blocks.length > 0 && <div className="my-1.5 h-px bg-border" />}
          {!components.length && !blocks.length && !ready.length && !others.length && (
            <PanelNote className="px-2 py-1.5">
              {bound ? `${bound.name} не ставится сам по себе: он открывается поверх страницы или держит в себе другое. Напишите Claude внизу, что должно получиться.` : "Такого компонента в проекте нет."}
            </PanelNote>
          )}
          {components.map(row)}
          {ready.length > 0 && components.length + blocks.length > 0 && <div className="my-1.5 h-px bg-border" />}
          <div className="grid grid-cols-2">
            {ready.map(({ name, icon: Icon, run }) => (
              <PopoverClose asChild key={name}>
                <RowButton {...taken(run)}>
                  <Icon />
                  <span className="truncate">{name}</span>
                </RowButton>
              </PopoverClose>
            ))}
          </div>
          {others.length > 0 && <PanelNote className="px-2 py-1.5">Сами по себе ничего не покажут: им нужны настоящие данные или блок вокруг. Нажмите, чтобы увидеть, где компонент стоит, и скопируйте его оттуда:</PanelNote>}
          {others.map(row)}
        </PopoverContent>
      )}
    </Popover>
  )
}

/** What it is called while a place is looked for. */
export const nameOfPiece = (model: Model, piece: Piece) =>
  "icon" in piece ? "Иконка" : "componentKey" in piece ? model.components[piece.componentKey]?.name : (BLOCKS.find(([block]) => block === piece.block)?.[1] ?? readyName(piece.block))
