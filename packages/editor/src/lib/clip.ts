import { useEffect, useRef, useState } from "react"

import type { Say } from "@/App"
import { copyBlocks, type ElementInfo, type Model } from "@/lib/api"
import { nameAll, nthIn, type Block } from "@/lib/blocks"
import { codeOf, isDrawing } from "@/lib/drawings"
import type { SeenBlock } from "@/lib/asis"
import { firstWords, type Tree } from "@/lib/tree"

/** Blocks that were copied. Their code is kept by the server, and the clipboard only says which they are: whatever is copied after them takes their place. */
export type Clip = { key: string; root: string; ids: string[]; /** Which element of the last one was picked. */ nth: number; name: string; /** The boxes they stood in, and what they are: a copy of a card goes next to a card, not into it. */ parents: string[]; kinds: string[] }

const kindOf = (el: ElementInfo) => el.component ?? (el.tag === "div" ? null : el.tag)
export const isBeside = (clip: Clip, model: Model, el: Block) => Boolean(el.list && (clip.ids.includes(el.id) || clip.parents.includes(el.parent ?? "") || clip.kinds.includes(kindOf(model.elements[el.called]) ?? "")))

/** Under this name the clipboard has them. */
export const TYPE = "application/x-tasweer"
/** A thing of a list in the code, a tab or a column of a table: it stands only among others like it. */
export type ThingClip = { root: string; /** Which list of which file. */ list: string; index: number; /** What the code says of it. */ was: string; name: string; isCut?: boolean }

type Options = {
  model: Model
  tree: Tree | undefined
  /** What is copied: nothing while the site is in use. */
  blocks: Block[]
  /** The tab or the like that is selected instead of a block. */
  thing: Omit<ThingClip, "root"> | null
  /** Blocks can be put on the page now. */
  open: boolean
  say: Say
  /** What the page shows of these blocks. */
  seen(blocks: Block[]): SeenBlock[]
  onCut(): void
  onPaste(clip: Clip): void
  onThing(clip: ThingClip): void
}

/** ⌘C, ⌘X and ⌘V for blocks. Text that is selected or being typed keeps its own. */
export function useClip({ model, tree, blocks, thing, open, say, seen, onCut, onPaste, onThing }: Options) {
  const [clip, setClip] = useState<Clip | null>(null)
  const onEvent = (e: ClipboardEvent) => {
    const { clipboardData: data } = e
    if (e.defaultPrevented || !data || !open || (e.target as HTMLElement).closest?.("input, textarea, [contenteditable], [role=dialog]")) return
    if (e.type === "paste") {
      const found = data.getData(TYPE)
      if (!found) return
      e.preventDefault()
      const taken: Clip | ThingClip = JSON.parse(found)
      if (taken.root !== model.project.root) return say("Этот блок скопирован в другом проекте. Сюда его может перенести Claude: приложите снимок и попросите сделать так же", true)
      return "list" in taken ? onThing(taken) : onPaste(taken)
    }
    if (!blocks.length || !getSelection()?.isCollapsed) return
    e.preventDefault()
    if (thing) {
      const isCut = e.type === "cut"
      data.setData(TYPE, JSON.stringify({ ...thing, root: model.project.root, isCut } satisfies ThingClip))
      data.setData("text/plain", thing.name)
      setClip(null)
      return say(`${isCut ? "Вырезано" : "Скопировано"}: ${thing.name}. Выберите соседа в том же ряду и вставьте`)
    }
    const ids = blocks.map((el) => el.id)
    const next: Clip = { key: crypto.randomUUID(), root: model.project.root, ids, nth: nthIn(model, blocks.at(-1)!), name: nameAll(model, blocks), parents: blocks.flatMap((el) => el.parent ?? []), kinds: blocks.flatMap((el) => kindOf(model.elements[el.called]) ?? []) }
    data.setData(TYPE, JSON.stringify(next))
    const nodes = ids.flatMap((id) => tree?.byId.get(id)?.[0] ?? [])
    const [dom] = nodes.length === 1 ? nodes[0].doms : []
    // Figma and the like make a drawing of its code again.
    const drawing = dom && isDrawing(dom) ? codeOf(dom) : null
    data.setData("text/plain", drawing ?? nodes.map((node) => (node.doms[0] as HTMLElement | undefined)?.innerText?.trim() || firstWords(node)).join("\n"))
    const cut = e.type === "cut"
    copyBlocks(ids, next.key, seen(blocks)).then(
      () => {
        setClip(next)
        if (cut) onCut()
        else say(`Скопировано: ${next.name}${drawing ? ". Вставить можно и в Figma" : ""}`)
      },
      (error) => say(error.message, true)
    )
  }
  const latest = useRef(onEvent)
  latest.current = onEvent
  useEffect(() => {
    const listener = (e: ClipboardEvent) => latest.current(e)
    const names = ["copy", "cut", "paste"] as const
    for (const name of names) window.addEventListener(name, listener)
    return () => names.forEach((name) => window.removeEventListener(name, listener))
  }, [])
  /** From a menu the same event is asked for, so that the clipboard gets the blocks too. */
  return { clip, copy: () => void document.execCommand("copy"), cut: () => void document.execCommand("cut") }
}
