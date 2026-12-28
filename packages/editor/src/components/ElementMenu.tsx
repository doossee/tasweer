import { Fragment } from "react"

import type { Actions } from "@/components/Inspector"
import type { Doing } from "@/components/Selection"
import { MenuItem, MenuLine, MenuSub, MenuSubContent, MenuSubTrigger } from "@/components/ui/menu"
import { openInEditor, type Model } from "@/lib/api"
import { inOneBox, type Block } from "@/lib/blocks"
import { nameKeys } from "@/lib/keys"
import type { TreeNode } from "@/lib/tree"
import { isComponent, labelOf } from "@/lib/words"

type Props = {
  model: Model
  /** What is selected, without what lies in others of them. Nothing when the page itself was pressed. */
  blocks: Block[]
  /** The blocks around it, nearest first. */
  outside: TreeNode[]
  /** Everything on the page that is made the same way, itself included. */
  alike: string[]
  /** There is a copied block, or a copied look. */
  clip: boolean
  look: boolean
  actions: Actions
  doing: Doing & { ask(): void; copy(): void; cut(): void; paste(): void; copyLook(): void; pasteLook(): void; reload(): void }
  onSelect(node: TreeNode): void
  onSelectAll(ids: string[]): void
}

/** Everything that can be done with what is under the pointer, with the keys that do the same. */
export function ElementMenu({ model, blocks, outside, alike, clip, look, actions, doing, onSelect, onSelectAll }: Props) {
  const el = blocks.length ? model.elements[blocks[0].picked] : null
  const one = blocks.length === 1
  const paste = (
    <MenuItem key="paste" keys={nameKeys("Mod+KeyV")} disabled={!clip} onSelect={doing.paste}>
      Вставить
    </MenuItem>
  )
  if (!el)
    return (
      <>
        <MenuItem command="claude" onSelect={doing.ask}>
          Спросить Claude о странице
        </MenuItem>
        {paste}
        <MenuItem onSelect={doing.reload}>Обновить страницу</MenuItem>
      </>
    )
  const instance = one && isComponent(model, el) ? model.components[el.component!] : null
  const parts = [
    [
      <MenuItem key="ask" command="claude" onSelect={doing.ask}>
        Спросить Claude
      </MenuItem>,
    ],
    [
      <MenuItem key="copy" keys={nameKeys("Mod+KeyC")} onSelect={doing.copy}>
        Копировать
      </MenuItem>,
      <MenuItem key="cut" keys={nameKeys("Mod+KeyX")} onSelect={doing.cut}>
        Вырезать
      </MenuItem>,
      paste,
      <MenuItem key="duplicate" command="duplicate" onSelect={doing.duplicate}>
        Сделать копию
      </MenuItem>,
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
      inOneBox(blocks) && (
        <MenuSub key="wrap">
          <MenuSubTrigger>Обернуть</MenuSubTrigger>
          <MenuSubContent>
            <MenuItem onSelect={() => doing.wrap("row")}>В ряд</MenuItem>
            <MenuItem onSelect={() => doing.wrap("column")}>В колонку</MenuItem>
          </MenuSubContent>
        </MenuSub>
      ),
      instance && (
        <MenuItem key="open" onSelect={() => actions.open(instance.key, Object.fromEntries(Object.entries(el.props).map(([k, v]) => [k, String(v)])))}>
          Открыть {instance.name}
        </MenuItem>
      ),
      one && (
        <MenuItem key="code" onSelect={() => openInEditor(el.file, el.line)}>
          Открыть код
        </MenuItem>
      ),
    ],
    [
      <MenuItem key="remove" command="remove" className="text-destructive" onSelect={doing.remove}>
        Удалить
      </MenuItem>,
    ],
  ]
  return parts.map((items) => items.filter(Boolean)).filter((items) => items.length).map((items, i) => (
    <Fragment key={i}>
      {i > 0 && <MenuLine />}
      {items}
    </Fragment>
  ))
}
