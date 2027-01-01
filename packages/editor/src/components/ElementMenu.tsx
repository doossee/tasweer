import { Fragment, type ReactNode } from "react"

import type { Actions } from "@/components/Inspector"
import type { Doing } from "@/components/Selection"
import { MenuItem, MenuLine, MenuSub, MenuSubContent, MenuSubTrigger } from "@/components/ui/menu"
import { openInEditor, type Model } from "@/lib/api"
import { canWrap, type Block } from "@/lib/blocks"
import { isForeign, lookHome } from "@/lib/design"
import { isFlutter } from "@/lib/flutter"
import { nameKeys } from "@/lib/keys"
import { nameOfThing, stepsOf, type Thing, type ThingDoing } from "@/lib/things"
import type { TreeNode } from "@/lib/tree"
import { ALONE, canDetach, canMark } from "@/lib/twins"
import { isComponent, labelOf, nameOf } from "@/lib/words"

const AWAY = { whole: "Убрать со страницы", block: "Удалить", hide: "Скрыть" }

type Props = {
  model: Model
  /** What is selected, without what lies in others of them. Nothing when the page itself was pressed. */
  blocks: Block[]
  /** The blocks around it, nearest first. */
  outside: TreeNode[]
  /** Everything on the page that is made the same way, itself included. */
  alike: string[]
  /** The thing of a list that is meant, or that the block stands in. */
  thing: Thing | null
  onThing: ThingDoing
  /** There may be something to paste, a block or a picture, and there is a copied look. */
  clip: boolean
  look: boolean
  /** A part of what is open, where that is no block of the code by itself. */
  part?: { /** What is around it, the nearest first. */ around: { name: string; pick(): void }[]; /** The file and the line of what has made it. */ code: [string, number] | null; onAlone?(): void; /** What becomes of it when it is taken away. Only what has a line of its own in the code can be there twice. */ away: keyof typeof AWAY } | null
  actions: Actions
  doing: Doing & { ask(): void; whole(): void; copy(): void; cut(): void; paste(): void; copyLook(): void; pasteLook(): void; reload(): void; /** An app forgets all that it has kept. */ startOver?(): void }
  onSelect(node: TreeNode): void
  onSelectAll(ids: string[]): void
}

/** Everything that can be done with what is under the pointer, with the keys that do the same. */
export function ElementMenu({ model, blocks, outside, alike, thing, onThing, clip, look, part, actions, doing, onSelect, onSelectAll }: Props) {
  const el = blocks.length ? model.elements[blocks[0].picked] : null
  const one = blocks.length === 1
  const paste = (
    <MenuItem key="paste" keys={nameKeys("Mod+KeyV")} disabled={!clip} onSelect={doing.paste}>
      Вставить
    </MenuItem>
  )
  const ask = (
    <MenuItem key="ask" command="claude" onSelect={doing.ask}>
      Спросить Claude
    </MenuItem>
  )
  const duplicate = (run: () => void) => (
    <MenuItem key="duplicate" command="duplicate" onSelect={run}>
      Сделать копию
    </MenuItem>
  )
  if (!el && part)
    return inParts([
      [ask],
      [
        part.around.length > 0 && (
          <MenuSub key="around">
            <MenuSubTrigger>Выбрать то, что вокруг</MenuSubTrigger>
            <MenuSubContent>
              {part.around.map(({ name, pick }, i) => (
                <MenuItem key={i} keys={i ? undefined : nameKeys("Shift+Enter")} className="text-component" onSelect={pick}>
                  {name}
                </MenuItem>
              ))}
            </MenuSubContent>
          </MenuSub>
        ),
        part.onAlone && (
          <MenuItem key="alone" title={ALONE} onSelect={part.onAlone}>
            Изменить только здесь
          </MenuItem>
        ),
        part.code && (
          <MenuItem key="code" onSelect={() => openInEditor(...part.code!)}>
            Открыть код
          </MenuItem>
        ),
      ],
      [
        part.away !== "hide" && duplicate(doing.duplicate),
        <MenuItem key="remove" command="remove" onSelect={doing.remove}>
          {AWAY[part.away]}
        </MenuItem>,
      ],
    ])
  if (!el)
    return (
      <>
        <MenuItem command="claude" onSelect={doing.ask}>
          Спросить Claude о странице
        </MenuItem>
        {paste}
        <MenuItem onSelect={doing.reload}>Обновить страницу</MenuItem>
        {doing.startOver && <MenuItem onSelect={doing.startOver}>Очистить данные приложения</MenuItem>}
      </>
    )
  const instance = one && isComponent(model, el) ? model.components[el.component!] : null
  const home = instance && lookHome(model, el.id)
  const order = (of: Thing) => {
    const { across, back, on } = stepsOf(of)
    return of.list.ordered && [
      <MenuItem key="back" keys={across ? "←" : "↑"} disabled={back === null} onSelect={() => onThing.move(of.index, back!)}>
        {across ? "Передвинуть левее" : "Передвинуть выше"}
      </MenuItem>,
      <MenuItem key="on" keys={across ? "→" : "↓"} disabled={on === null} onSelect={() => onThing.move(of.index, on!)}>
        {across ? "Передвинуть правее" : "Передвинуть ниже"}
      </MenuItem>,
    ]
  }
  const remove = (run: () => void) => (
    <MenuItem key="remove" command="remove" className="text-destructive" onSelect={run}>
      Удалить
    </MenuItem>
  )
  const own = thing?.own ? thing : null
  if (own?.inner)
    return inParts([
      [ask],
      [order(own), duplicate(() => onThing.copy(own.index))],
      [
        <MenuItem key="whole" keys={nameKeys("Shift+Enter")} className={instance ? "text-component" : undefined} onSelect={doing.whole}>
          Выбрать целиком: {nameOf(model, el)}
        </MenuItem>,
        <MenuItem key="code" onSelect={() => openInEditor(own.list.file, own.list.things[own.index].line)}>
          Открыть код
        </MenuItem>,
      ],
      [remove(() => onThing.remove(own.index))],
    ])
  return inParts([
    [ask],
    [
      own && order(own),
      thing && !own && (
        <MenuSub key="thing">
          <MenuSubTrigger>{nameOfThing(thing, thing.index)}</MenuSubTrigger>
          <MenuSubContent>
            {order(thing)}
            <MenuItem onSelect={() => onThing.copy(thing.index)}>Сделать копию</MenuItem>
            <MenuItem className="text-destructive" onSelect={() => onThing.remove(thing.index)}>
              Удалить
            </MenuItem>
          </MenuSubContent>
        </MenuSub>
      ),
    ],
    [
      !own?.outer && (
        <MenuItem key="copy" keys={nameKeys("Mod+KeyC")} onSelect={doing.copy}>
          Копировать
        </MenuItem>
      ),
      !own?.outer && (
        <MenuItem key="cut" keys={nameKeys("Mod+KeyX")} onSelect={doing.cut}>
          Вырезать
        </MenuItem>
      ),
      paste,
      duplicate(own ? () => onThing.copy(own.index) : doing.duplicate),
    ],
    [
      one && (
        <MenuItem key="copy-look" command="copy-look" onSelect={doing.copyLook}>
          Копировать вид
        </MenuItem>
      ),
      <MenuItem key="paste-look" command="paste-look" disabled={!look} onSelect={doing.pasteLook}>
        Вставить вид
      </MenuItem>,
    ],
    [
      one && outside.length > 0 && (
        <MenuSub key="outside">
          <MenuSubTrigger>Выбрать блок вокруг</MenuSubTrigger>
          <MenuSubContent>
            {outside.map((node, i) => (
              <MenuItem key={node.id} keys={i ? undefined : nameKeys("Shift+Enter")} className={isComponent(model, model.elements[node.id]) ? "text-component" : undefined} onSelect={() => onSelect(node)}>
                {labelOf(model, node.id)}
              </MenuItem>
            ))}
          </MenuSubContent>
        </MenuSub>
      ),
      one && alike.length > 1 && (
        <MenuItem key="alike" onSelect={() => onSelectAll(alike)}>
          Выбрать все такие же: {alike.length}
        </MenuItem>
      ),
      canWrap(model, blocks) && (
        <MenuSub key="wrap">
          <MenuSubTrigger>Обернуть</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem onSelect={() => doing.wrap("row")}>В ряд</MenuItem>
            <MenuItem onSelect={() => doing.wrap("column")}>В колонку</MenuItem>
            {one && isFlutter(model) && <MenuItem onSelect={() => doing.wrap("box")}>В блок с отступами</MenuItem>}
          </MenuSubContent>
        </MenuSub>
      ),
      instance && (
        <MenuItem key="open" onSelect={() => actions.open(home!.key, { look: home!.look })}>
          Изменить вид {home!.name}
        </MenuItem>
      ),
      (instance ? canDetach(model, home!.key) : one && isForeign(el) && canMark(model, el)) && (
        <MenuItem key="alone" title={ALONE} onSelect={() => actions.alone(el.id)}>
          Изменить только здесь
        </MenuItem>
      ),
      one && (
        <MenuItem key="code" onSelect={() => openInEditor(el.file, el.line)}>
          Открыть код
        </MenuItem>
      ),
    ],
    [remove(own ? () => onThing.remove(own.index) : doing.remove)],
  ])
}

const inParts = (parts: ReactNode[][]) =>
  parts.map((items) => items.flat().filter(Boolean)).filter((items) => items.length).map((items, i) => (
    <Fragment key={i}>
      {i > 0 && <MenuLine />}
      {items}
    </Fragment>
  ))
