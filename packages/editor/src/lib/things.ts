// Lists that are written in the code and not in the markup: columns of a table, tabs, lines of a menu, cards. On the page
// their things stand side by side, and by their words the server finds which list of the code it is.
import { useEffect, useRef, useState } from "react"

import { findLists, type Model, type ThingList } from "@/lib/api"
import { chainOf, line, wordsOn, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { isComponent } from "@/lib/words"

/** Things of the page that stand side by side, and the one that is meant. */
type Row = { items: Element[]; at: number | null }
export type Thing = {
  items: Element[]
  at: number
  list: ThingList
  /** Which one it is in the code. */
  index: number
  /** It is what the person works on, and not only what holds the block that they work on. */
  own: boolean
  /** It is a part of the block that is selected. */
  inner: boolean
}
/** A list that is shown in the selected block, with none of its things meant. */
export type Shown = Omit<Thing, "at" | "index" | "own" | "inner">
/** What can be done with a thing. */
export type ThingDoing = {
  /** Selects another one of the same list. */
  pick(index: number): void
  move(to: number): void
  copy(): void
  remove(): void
  /** Selects the block that the thing is a part of. */
  leave(): void
}

/** The first words of a thing say what it is. */
const WORDS = 12
/** A row that is longer holds data. */
const MOST = 60
const LEVELS = 10

const HEAD = "th, [role=columnheader]"
const CELL = "td, [role=cell], [role=gridcell]"
const TABLE = "table, [role=table], [role=grid]"
/** What opens a list to choose from. Closed, it shows only the chosen one. */
const CHOICE = "[aria-haspopup=listbox], [aria-haspopup=menu], [role=combobox]"

/** Words of an element as they are read: React writes "5 мест" as two pieces. One that shows only an icon is called by its label. */
export function wordsIn(el: Element, most = WORDS): string[] {
  const words: string[] = []
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let last: Node | null = null
  for (let node = walker.nextNode(); node && words.length <= most; node = walker.nextNode()) {
    if (/^(script|style|noscript)$/i.test(node.parentElement!.localName)) continue
    if (last && node.previousSibling === last) words[words.length - 1] += node.nodeValue
    else words.push(node.nodeValue!)
    last = node
  }
  const said = words.map(line).filter(Boolean).slice(0, most)
  if (said.length) return said
  const named = el.matches("[aria-label], [title]") ? el : el.querySelector("[aria-label], [title], img[alt]")
  return [line(named?.getAttribute("aria-label") ?? named?.getAttribute("title") ?? named?.getAttribute("alt") ?? null)].filter(Boolean)
}

/** A cell of a table is a part of its column, and that is called by its head. */
function headOf(cell: Element): Element | null {
  const table = cell.matches(CELL) && cell.closest(TABLE)
  if (!table) return null
  const heads = [...([...table.querySelectorAll(HEAD)].at(-1)?.parentElement?.children ?? [])]
  const cells = [...cell.parentElement!.children]
  return heads.length === cells.length ? heads[cells.indexOf(cell)] : null
}

/** The element of the code that has made a thing of the page: the outermost one that is there only for it. */
function madeBy(tree: Tree, item: Element): string | null {
  let node = tree.byDom.get(item)
  const isInside = (n: TreeNode) => n.doms.length > 0 && n.doms.every((dom) => item.contains(dom))
  if (!node || !isInside(node)) return null
  while (node.parent && isInside(node.parent)) node = node.parent
  return node.id
}
/** Each has a tag of its own in the code, so there they are blocks like any other. */
const areWritten = (tree: Tree, items: Element[]) => {
  const ids = items.map((item) => madeBy(tree, item))
  return !ids.includes(null) && new Set(ids).size === items.length
}

/** Those of these elements that may be things of one list. */
function thingsOf(tree: Tree, all: Element[]): Element[] {
  const items = all.length > MOST ? [] : all.filter((item) => wordsIn(item, 1).length)
  return items.length > 1 && !areWritten(tree, items) ? items : []
}

/** What stands side by side around a place, the closest first. */
export function rowsAround(tree: Tree, from: Element): Row[] {
  const rows: Row[] = []
  const add = (all: Element[], of: Element) => {
    const items = thingsOf(tree, all)
    if (items.includes(of)) rows.push({ items, at: items.indexOf(of) })
  }
  const select = from.closest("select")
  if (select?.selectedOptions[0]) add([...select.options], select.selectedOptions[0])
  for (let el: Element | null = from, n = 0; el && el !== el.ownerDocument.body && n < LEVELS; el = el.parentElement, n++) {
    const place: Element = headOf(el) ?? el
    if (place.parentElement) add([...place.parentElement.children], place)
  }
  const closed = from.closest(CHOICE)
  if (closed && wordsIn(closed, 1).length) rows.push({ items: [closed], at: 0 })
  return rows
}

/** What stands side by side inside of a block, the outermost first. */
export function rowsIn(tree: Tree, block: Element): Row[] {
  const rows: Row[] = []
  for (let level = [block]; level.length && rows.length < LEVELS; level = level.flatMap((el) => [...el.children]))
    for (const el of level) {
      const items = rows.length < LEVELS ? thingsOf(tree, [...el.children]) : []
      if (items.length) rows.push({ items, at: null })
    }
  return rows
}

/** What a thing takes on the page. A column goes down to the end of its table. */
export function rectOfThing({ items, at }: Thing): Rect | null {
  const { left, top, right, bottom } = items[at].getBoundingClientRect()
  const table = items[at].matches(HEAD) && items[at].closest(TABLE)
  return right > left ? { left, top, right, bottom: table ? table.getBoundingClientRect().bottom : bottom } : null
}

/** They stand in a line, and not one under another. */
export function isAcross({ items }: Shown) {
  const [a, b] = items.map((item) => item.getBoundingClientRect())
  return Boolean(b) && Math.abs(b.left - a.left) >= Math.abs(b.top - a.top)
}

/** One of them and all of them, as a person calls them. */
const KINDS = {
  column: ["Колонка", "Колонки"],
  tab: ["Вкладка", "Вкладки"],
  option: ["Вариант", "Варианты"],
  line: ["Пункт", "Пункты"],
  row: ["Строка", "Строки"],
  thing: ["Элемент", "Элементы списка"],
}
/** @param of the name of the component that shows them */
export function kindOf({ items: [item] }: Shown, of = "") {
  const is = (kind: keyof typeof KINDS) => ({ one: KINDS[kind][0], all: KINDS[kind][1] })
  if (item.matches(HEAD)) return is("column")
  if (item.closest("[role=tab], [role=tablist]") || /tabs?$/i.test(of)) return is("tab")
  if (item.matches("option, [role=option], [role=radio]") || item.matches(CHOICE)) return is("option")
  if (item.matches("li, [role^=menuitem]") || item.closest("nav, [role=menu], [role=navigation]")) return is("line")
  if (item.matches("tr, [role=row]")) return is("row")
  return is("thing")
}

/** The place of the next thing that is on the page, before this one or after it. */
export function besideOf({ list, at }: Thing, back: boolean): number | null {
  const others = (back ? list.items.slice(0, at).toReversed() : list.items.slice(at + 1)).filter((i) => i >= 0)
  return others[0] ?? null
}

/** So long a change of the code is on its way to the page. */
const PATIENCE = 10_000

type Asked = {
  model: Model
  /** The page as it is now: another object whenever its blocks or words are others. */
  frame: { doc: Document; tree: Tree } | undefined
  chosen: TreeNode | undefined
  /** What was pressed inside of it. */
  touched: Element | null
  /** Lists can be changed now. */
  open: boolean
  onTouch(item: Element | null): void
}

/** The thing of a list that is selected, or that the selected block is in, and the list that is shown inside of the block. */
export function useThing({ model, frame, chosen, touched, open, onTouch }: Asked) {
  const [found, setFound] = useState<{ thing: Thing | null; shown: Shown | null }>(NOTHING)
  /** What was asked last, and from where: the same page and the same code have the same lists. */
  const last = useRef<{ from: Element | null; question: string }>({ from: null, question: "" })
  /** Where the thing goes that has just been changed. The page shows it a moment later, and may load anew for that. */
  const goal = useRef<{ file: string; path: string; index: number; until: number } | null>(null)
  const [dom] = chosen?.doms ?? []
  const from = open && dom ? (touched?.isConnected && (dom.contains(touched) || touched.contains(dom)) ? touched : dom) : null

  useEffect(() => {
    if (!from || !frame || !chosen) {
      last.current = { from: null, question: "" }
      return setFound(NOTHING)
    }
    const inside = isComponent(model, model.elements[chosen.id]) ? rowsIn(frame.tree, dom) : []
    const rows = [...rowsAround(frame.tree, from), ...inside]
    const groups = rows.map(({ items, at }) => ({ items: items.map((item) => wordsIn(item)), at }))
    const files = [...new Set(chainOf(nearest(frame.tree, from)).flatMap((n) => model.elements[n.id]?.file ?? []))]
    const question = JSON.stringify([groups, files, model.edits.map((e) => [e.uid, e.v])])
    // Until the answer is here the old one stays, unless another place is meant.
    const isSame = last.current.from === from
    setFound(({ thing, shown }) => ({
      thing: thing && (isSame || thing.items[thing.at].contains(from)) ? { ...thing, ...relation(thing, chosen) } : null,
      shown: shown && dom.contains(shown.items[0]) ? shown : null,
    }))
    if (isSame && last.current.question === question) return
    const isExpected = ({ file, path, items }: ThingList) => {
      const to = goal.current
      return Boolean(to && Date.now() < to.until && file === to.file && path === to.path && items.includes(to.index))
    }
    let over = false
    const answer = groups.length ? findLists({ groups, files, page: wordsOn(frame.doc) }).catch(() => ({ lists: [] })) : Promise.resolve({ lists: [] })
    answer.then(({ lists }) => {
      if (over) return
      last.current = { from, question }
      const list = lists.find(isExpected) ?? lists.find((l) => rows[l.group].at !== null)
      const held = lists.filter((l) => rows[l.group].at === null).sort((a, b) => b.items.length - a.items.length)[0]
      let thing: Thing | null = null
      if (list) {
        const { items, at } = rows[list.group]
        const index = isExpected(list) ? goal.current!.index : list.index
        const place = isExpected(list) ? list.items.indexOf(index) : at!
        if (place !== at) onTouch(items[place])
        thing = { items, at: place, list, index, ...relation({ items, at: place }, chosen) }
      }
      setFound({ thing, shown: held ? { items: rows[held.group].items, list: held } : null })
    })
    return () => void (over = true)
  }, [from, frame, chosen, model.edits])

  return {
    ...found,
    /** The code has it at another place now, and the page will soon. */
    expect(index: number) {
      if (found.thing) goal.current = { file: found.thing.list.file, path: found.thing.list.path, index, until: Date.now() + PATIENCE }
    },
  }
}
const NOTHING = { thing: null, shown: null }

const nearest = (tree: Tree, dom: Element | null): TreeNode | null => (dom ? (tree.byDom.get(dom) ?? nearest(tree, dom.parentElement)) : null)

/** How a thing stands to the block that is selected. */
function relation({ items, at }: Pick<Thing, "items" | "at">, { doms, parent }: TreeNode) {
  const item = items[at]
  const isPart = doms.some((dom) => dom !== item && dom.contains(item))
  // The block may be all that there is of the thing.
  const isAll = doms.every((dom) => item.contains(dom)) && !parent?.doms.every((dom) => item.contains(dom))
  return { own: isPart || isAll, inner: isPart }
}
