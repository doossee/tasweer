import { useState, type Ref } from "react"
import { Columns2, Component, Heading, ImagePlus, Plus, Rows2, Smile, Type, type LucideIcon } from "lucide-react"

import { IconPicker } from "@/components/IconPicker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import type { EditInput, Model } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { usualLook } from "@/lib/icons"
import { takesPasted } from "@/lib/pasted"
import { fits } from "@/lib/search"
import { calledOf } from "@/lib/words"

type Insert = Extract<EditInput, { type: "insert" }>
export type Piece = { block: NonNullable<Insert["block"]> } | { componentKey: string } | Pick<Extract<Insert, { icon: unknown }>, "icon">

/** What it is, its name, and other words that it is looked for by. */
const BLOCKS: [NonNullable<Insert["block"]>, string, string, LucideIcon][] = [
  ["heading", "Заголовок", "текст название title heading", Heading],
  ["text", "Абзац", "текст подпись описание text paragraph", Type],
  ["row", "Ряд", "рядом строка row", Columns2],
  ["column", "Колонка", "столбец стопка column stack", Rows2],
]

type Props = {
  model: Model
  /** The page that new blocks go to. */
  doc: Document | undefined
  /** The component being edited: it cannot hold itself. */
  owner: string | null
  /** Where the piece will go, in words. Null when nothing is selected: then the place is asked for afterwards. */
  where: string | null
  open: boolean
  onOpenChange(open: boolean): void
  onInsert(piece: Piece): void
  /** A picture, of the project or from the computer. Nothing where they cannot be put yet. */
  onPicture?(): void
  /** One that they have copied elsewhere. */
  onPaste(file: File): void
  /** The button itself. */
  ref?: Ref<HTMLButtonElement>
}

/** A list that is longer than this is looked through by typing. */
const LONG = 6

/** New blocks for the page: the plain ones, which any page is made of, and then the components of the project, those of its system first. */
export function InsertMenu({ model, doc, owner, where, open, onOpenChange, onInsert, onPicture, onPaste, ref }: Props) {
  const [typed, setTyped] = useState("")
  /** An icon is being chosen. */
  const [icons, setIcons] = useState(false)
  const all = model.insertable.filter((c) => c.key !== owner).sort((a, b) => Number(b.system) - Number(a.system) || b.uses - a.uses)
  const components = all.filter((c) => fits(c.name, calledOf(c.name), typed))
  /** `on`: the menu goes on with it. */
  const blocks: { name: string; icon: LucideIcon; on?: boolean; run(): void }[] = [
    ...BLOCKS.map(([block, name, words, icon]) => ({ name, words, icon, run: () => onInsert({ block }) })),
    ...(onPicture ? [{ name: "Картинка…", words: "фото изображение логотип файл с компьютера", icon: ImagePlus, run: onPicture }] : []),
    ...(doc && model.icons.length ? [{ name: "Иконка…", words: "значок знак символ пиктограмма icon", icon: Smile, on: true, run: () => setIcons(true) }] : []),
  ].filter(({ name, words }) => fits(name, words, typed))
  const change = (open: boolean) => {
    setTyped("")
    setIcons(false)
    onOpenChange(open)
  }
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
        <PopoverContent className="max-h-112 w-64 overflow-y-auto" onPaste={pasted}>
          {all.length > LONG && (
            <form
              className="sticky -top-1.5 -m-1.5 mb-0 bg-popover p-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                const [component] = components
                const [block] = blocks
                if (!typed.trim() || !(component || block)) return
                if (!block?.on) change(false)
                block ? block.run() : onInsert({ componentKey: component.key })
              }}
            >
              <Input autoFocus aria-label="Что вставить" placeholder="Кнопка, таблица, Card" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </form>
          )}
          <PanelNote className="px-2 py-1.5">{where ?? `Выберите, что вставить, потом покажите место ${CALLED.at}.`}</PanelNote>
          <div className="grid grid-cols-2">
            {blocks.map(({ name, icon: Icon, on, run }) => {
              const cell = (
                <RowButton key={name} onClick={run}>
                  <Icon />
                  {name}
                </RowButton>
              )
              return on ? cell : <PopoverClose asChild key={name}>{cell}</PopoverClose>
            })}
          </div>
          {components.length > 0 && blocks.length > 0 && <div className="my-1.5 h-px bg-border" />}
          {!components.length && !blocks.length && <PanelNote className="px-2 py-1.5">Такого компонента в проекте нет.</PanelNote>}
          {components.map((c) => (
            <PopoverClose asChild key={c.key}>
              <RowButton variant="component" onClick={() => onInsert({ componentKey: c.key })}>
                <Component />
                <span className="truncate">{c.name}</span>
              </RowButton>
            </PopoverClose>
          ))}
        </PopoverContent>
      )}
    </Popover>
  )
}

/** What it is called while a place is looked for. */
export const nameOfPiece = (model: Model, piece: Piece) =>
  "icon" in piece ? "Иконка" : "componentKey" in piece ? model.components[piece.componentKey]?.name : BLOCKS.find(([block]) => block === piece.block)![1]
