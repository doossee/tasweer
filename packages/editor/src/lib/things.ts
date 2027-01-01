// Lists that are written in the code and not in the markup: columns of a table, tabs, lines of a menu, cards. On the page
// their things stand side by side, and by their words the server finds which list of the code it is.
import { useEffect, useRef, useState } from "react"

import { findLists, type EditInput, type Model, type Prop, type ThingList, type Setting } from "@/lib/api"
import { isLetter } from "@/lib/letters"
import { seenOf } from "@/lib/photos"
import { chainOf, line, wordsOn, type Rect, type Tree, type TreeNode } from "@/lib/tree"
import { isComponent } from "@/lib/words"

/** Things of the page that stand side by side, and the one that is meant. A `closed` list to choose from shows at most what is chosen. */
type Row = { items: Element[]; at: number | null; closed?: boolean }
/** A list of the code on the page. */
export type Things = {
  items: Element[]
  list: ThingList
  /** What one of them is called, and all together. */
  kind: { one: string; all: string }
  closed: boolean
  /** The one that is meant: its place on the page, where it may not be now, and in the code. */
  at: number | null
  index: number | null
  /** It is what the person works on, and not only what holds the block that they work on. */
  own: boolean
  /** It is a part of the block that is selected. */
  inner: boolean
  /** It is more than that block: a line of a menu around the words that it is called by. */
  outer: boolean
}
export type Thing = Things & { index: number }
/** Things of a list on the page, without what else stands between them. */
export type Among = Pick<Things, "items" | "list">
/** What can be done with the things of a list. */
export type ThingDoing = {
  /** Selects one of them. */
  pick(index: number): void
  /** Back to the whole block. */
  leave(): void
  /** All of the thing is meant from now on, and not only the part of it that was pressed. */
  take(): void
  /** `into` is another list that it goes to. */
  move(index: number, to: number, into?: Among): void
  /** Other lists on the page that its things may go to as well, like the other sections of a menu. */
  beside(): Promise<Among[]>
  /** Right after it, or in another place, also `into` another list. */
  copy(index: number, to?: number, into?: Among): void
  remove(index: number): void
  /** It is told something else, like how wide it is. */
  set(index: number, key: string, value: Setting): void
  rename(index: number, words: string): Promise<unknown>
}
/** What a thing is called, with dots for what the page puts into its name. */
export const calledOf = ({ name }: { name: string }) => name.replace(/\{\{[^}]*\}\}/g, "…")
export const nameOfThing = ({ kind, list }: Things, index: number) => `${kind.one} «${calledOf(list.things[index])}»`
/** What is done with one of them in the code, for the block `id` that shows it. */
export function listEdit(things: Things, id: string, act: "move" | "copy" | "remove" | "set", index: number, more: { to?: number; into?: string; key?: string; value?: Setting } = {}): EditInput {
  const { file, path, things: all } = things.list
  const { name, was } = all[index]
  return { type: "list", file, path, index, was, act, ...more, said: name, name: nameOfThing(things, index), id }
}
/** What one of them can be told here: some of it other code decides. */
export const settingsOf = ({ list }: Pick<Things, "list">, index: number): Prop[] => {
  const { props, codes } = list.things[index]
  return props ? (list.settings ?? []).filter(({ name }) => !codes!.includes(name)) : []
}
/** What there is of it on the page. */
export const itemOf = (thing: Things | null) => (thing && thing.at !== null ? thing.items[thing.at] : null)

/** The first words of a thing say what it is. */
const WORDS = 12
/** A row that is longer holds data. */
const MOST = 60
const LEVELS = 10

const HEAD = "th, [role=columnheader]"
const CELL = "td, [role=cell], [role=gridcell]"
const TABLE = "table, [role=table], [role=grid]"
/** What opens a list to choose from. */
const CHOICE = "select, [aria-haspopup=listbox], [aria-haspopup=menu], [role=combobox]"

/** Words of an element as they are read: React writes "5 мест" as two pieces. One that shows only an icon is called by its label. */
export function wordsIn(el: Element, most = WORDS): string[] {
  const words: string[] = []
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let last: Node | null = null
  for (let node = walker.nextNode(); node && words.length <= most; node = walker.nextNode()) {
    if (/^(script|style|noscript)$/i.test(node.parentElement!.localName) || isLetter(node.parentElement)) continue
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
  for (let el: Element | null = from, n = 0; el && el !== el.ownerDocument.body && n < LEVELS; el = el.parentElement, n++) {
    const place: Element = headOf(el) ?? el
    if (place.parentElement) add([...place.parentElement.children], place)
  }
  return rows
}

/** What a block lets choose from, when that is all it is there for. */
function choicesOf(block: Element): Row[] {
  const [choice, another] = block.matches(CHOICE) ? [block] : block.querySelectorAll(CHOICE)
  if (!choice || another) return []
  if (choice.localName === "select") return [{ items: [...(choice as HTMLSelectElement).options], at: null, closed: true }]
  return wordsIn(block, 2).length === 1 ? [{ items: [block], at: null, closed: true }] : []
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

/** What stands in other places that are made the same way: the lines of the other sections of a menu, `nav > section > ul > li`. */
export function rowsBeside([{ localName, parentElement }]: Element[]): Element[][] {
  const rows: Element[][] = []
  const way: string[] = []
  for (let el = parentElement; el?.parentElement && el !== el.ownerDocument.body && way.length < LEVELS && rows.length < LEVELS; el = el.parentElement) {
    way.unshift(el.localName)
    const level = [...el.parentElement.children].filter((other) => other !== el && other.localName === el!.localName)
    const holders = way.slice(1).reduce((above, tag) => above.flatMap((one) => [...one.children].filter((child) => child.localName === tag)), level)
    for (const holder of holders) rows.push([...holder.children].filter((child) => child.localName === localName))
  }
  return rows.filter((row) => row.length && row.length <= MOST)
}

/** Only those of a row that the list has. */
const among = (items: Element[], list: ThingList): Among => {
  const own = list.items.flatMap((thing, i) => (thing < 0 ? [] : i))
  return { items: own.map((i) => items[i]), list: { ...list, items: own.map((i) => list.items[i]) } }
}

/** What is seen of an element, or null when nothing of it is. @param all what it takes when that is more than itself */
export function areaOf(dom: Element, all?: Rect): Rect | null {
  const seen = seenOf(dom, all)
  return seen.right > seen.left && seen.bottom > seen.top ? seen : null
}

/** What a thing takes on the page. A column goes down to the end of its table, and may be scrolled out of sight there. */
export function rectOfThing(item: Element): Rect | null {
  const { left, top, right, bottom } = item.getBoundingClientRect()
  const table = item.matches(HEAD) && item.closest(TABLE)
  return areaOf(item, { left, top, right, bottom: table ? table.getBoundingClientRect().bottom : bottom })
}

/** They stand in a line, and not one under another. */
export function isAcross({ items }: Pick<Things, "items">) {
  const [a, b] = items.map((item) => item.getBoundingClientRect())
  return Boolean(b) && Math.abs(b.left - a.left) >= Math.abs(b.top - a.top)
}

/** One of them and all of them, as a person calls them. */
const KINDS = {
  column: { one: "Колонка", all: "Колонки" },
  tab: { one: "Вкладка", all: "Вкладки" },
  option: { one: "Вариант", all: "Варианты" },
  line: { one: "Пункт", all: "Пункты" },
  row: { one: "Строка", all: "Строки" },
  thing: { one: "Элемент", all: "Элементы списка" },
}
/** @param of the name of the component that shows them */
function kindOf([item]: Element[], of: string) {
  if (item.matches(HEAD)) return KINDS.column
  if (item.closest("[role=tab], [role=tablist]") || /tabs?$/i.test(of)) return KINDS.tab
  if (item.matches("[role=option], [role=radio]")) return KINDS.option
  if (item.matches("li, [role^=menuitem]") || item.closest("nav, aside, header, footer, [role=menu], [role=navigation]")) return KINDS.line
  if (item.matches("tr, [role=row]")) return KINDS.row
  return KINDS.thing
}

/** The next things before this one and after it, and whether they stand in a line with it. Those that are not on the page count only for one that is not there either. */
export function stepsOf({ items, list, at, index }: Thing) {
  if (at === null) return { across: false, back: index > 0 ? index - 1 : null, on: index < list.things.length - 1 ? index + 1 : null }
  const [back = null] = list.items.slice(0, at).toReversed().filter((i) => i >= 0)
  const [on = null] = list.items.slice(at + 1).filter((i) => i >= 0)
  return { across: isAcross({ items }), back, on }
}

/** Where a thing goes in the code when it is let go between others of the page: before the one at `gap`. One that comes from another list has no `index` there. */
export function placeAt({ items }: Pick<ThingList, "items">, index: number | null, gap: number): number {
  const isBefore = (place: number) => index !== null && index < place
  const before = items.slice(0, gap).findLast((i) => i >= 0 && i !== index)
  if (before !== undefined) return isBefore(before) ? before : before + 1
  const after = items.slice(gap).find((i) => i >= 0 && i !== index)
  return after === undefined ? (index ?? 0) : isBefore(after) ? after - 1 : after
}

/** Between which of these things a point is, the line that shows it, and how far away they are. They may go on in the next line. */
export function gapAt(items: (Element | null)[], { x, y }: Point, across = isAcross({ items: items.filter((item) => item !== null) })): { gap: number; line: Rect; far: number } | null {
  const rects = items.map((item) => item && rectOfThing(item))
  const away = (r: Rect) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
  const near = rects.reduce<number | null>((best, r, i) => (r && (best === null || away(r) < away(rects[best]!)) ? i : best), null)
  if (near === null || away(rects[near]!) > FAR) return null
  const at = rects[near]!
  const far = away(at)
  const isAfter = across ? x > (at.left + at.right) / 2 : y > (at.top + at.bottom) / 2
  const gap = near + (isAfter ? 1 : 0)
  const beside = rects[isAfter ? near + 1 : near - 1]
  /** In the middle of what is between the two, if they stand in one line. */
  const edge = (own: number, other: number | undefined) => (other !== undefined && Math.abs(other - own) < FAR ? (own + other) / 2 : own)
  if (across) {
    const left = isAfter ? edge(at.right, beside?.left) : edge(at.left, beside?.right)
    return { gap, line: { left: left - 1, right: left + 1, top: at.top, bottom: at.bottom }, far }
  }
  const top = isAfter ? edge(at.bottom, beside?.top) : edge(at.top, beside?.bottom)
  return { gap, line: { left: at.left, right: at.right, top: top - 1, bottom: top + 1 }, far }
}
/** The same for a thing that may go to several lists, its own first. What stands between their things and is not of the list, like a column of another one, has no place beside it. */
export function gapAmong(all: Among[], at: Point) {
  const across = isAcross(all[0])
  const found = all.flatMap(({ items, list }, i) => {
    const own = items.map((item, i) => (list.items[i] < 0 ? null : item))
    const to = all[i]
    const gap = gapAt(own.some(Boolean) ? own : items, at, across)
    return gap ? { ...gap, to } : []
  })
  return found.sort((a, b) => a.far - b.far)[0] ?? null
}
/** So far from a list it is not aimed at any more. */
const FAR = 48

type Point = { x: number; y: number }
const isIn = (r: Rect, { x, y }: Point) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
/** Whether a point is at one of these things, or between them. */
export function isAt(items: Element[], at: Point) {
  const all = items.map(rectOfThing).filter((r) => r !== null)
  const [left, top, right, bottom] = [Math.min(...all.map((r) => r.left)), Math.min(...all.map((r) => r.top)), Math.max(...all.map((r) => r.right)), Math.max(...all.map((r) => r.bottom))]
  return all.length > 0 && isIn({ left, top, right, bottom }, at)
}
/** Whether a point is at one of the others in a line of things. */
export function isAtOthers([own, ...others]: Element[], at: Point) {
  const mine = rectOfThing(own)
  return others.length > 0 && !(mine && isIn(mine, at)) && isAt([own, ...others], at)
}

/** So long a change of the code is on its way to the page. */
const PATIENCE = 10_000
/** And so long its new words, while nothing there is like the list. */
const WORDS_LATE = 1500
/**
 * Which thing is meant, whatever the page shows by then: the one at a place, or the one that the code says the same of.
 * One that is `unseen` was chosen in the list, and stays chosen where the page has nothing to show for it.
 */
type Goal = { file: string; path: string; index: number; was?: string; count: number; unseen: boolean; /** It goes to another list. */ away?: boolean; /** The edits that it was before. */ from: Model["edits"]; until: number }

type Asked = {
  model: Model
  /** The page as it is now: another object whenever its blocks or words are others. */
  frame: { doc: Document; tree: Tree } | undefined
  chosen: TreeNode | undefined
  /** What was pressed inside of it. */
  touched: Element | null
  /** Lists can be changed now. */
  open: boolean
  /** `by` is another block that is selected with it. */
  onTouch(item: Element | null, by?: TreeNode): void
  /** The thing that was selected has gone. */
  onGone(thing: Things): void
  onStage(edit: EditInput): Promise<unknown>
  /** What a copy needs is written in other places too. */
  onStuck(): void
}

/** The list that the selected block is in, or that is shown inside of it, and what can be done with its things. */
export function useThings({ model, frame, chosen, touched, open, onTouch, onGone, onStage, onStuck }: Asked) {
  const [found, setFound] = useState<{ thing: Thing | null; shown: Things | null }>(NOTHING)
  /** What was asked last, and from where: the same page and the same code have the same lists. */
  const last = useRef<{ from: Element | null; question: string; edits: Model["edits"]; asking: boolean }>({ from: null, question: "", edits: model.edits, asking: false })
  const goal = useRef<Goal | null>(null)
  const changed = useRef(0)
  /** What was pressed or selected last, by the person or from here. */
  const meant = useRef<{ id?: string; touched: Element | null; mine?: Element | null }>({ touched: null })
  const [dom] = chosen?.doms ?? []
  const isWithin = touched?.isConnected && dom && (dom.contains(touched) || touched.contains(dom))
  const from = open && dom ? (isWithin ? touched : dom) : null
  const touch = (item: Element | null) => {
    meant.current.mine = item
    onTouch(item)
  }
  const aim = (next: Omit<Goal, "from" | "until">, from = model.edits) => {
    goal.current = { ...next, from, until: next.unseen ? Infinity : Date.now() + PATIENCE }
  }

  /** The files whose code stands around a place, the closest first. */
  const filesOf = (at: Element) => [...new Set(chainOf(nearest(frame!.tree, at)).flatMap((n) => model.elements[n.id]?.file ?? []))]
  /** Lists on the page that the things of this one may go to as well. */
  const besideOf = async ({ items, list }: Among): Promise<Among[]> => {
    const own = items.filter((_, i) => list.items[i] >= 0)
    // Several lists may stand in one row, with titles between them.
    const rows = [...(own.length < items.length ? [items] : []), ...rowsBeside(items)]
    if (!rows.length) return []
    const { lists } = await findLists({ groups: rows.map((row) => ({ items: row.map((item) => wordsIn(item)), at: null })), files: filesOf(items[0]), page: wordsOn(frame!.doc), beside: { file: list.file, path: list.path } }).catch(() => ({ lists: [] }))
    return lists.map((other) => among(rows[other.group], other)).filter((other) => !other.items.some((item) => own.includes(item)))
  }

  useEffect(() => {
    let late = 0
    const was = meant.current
    // While the page loads anew, nothing is selected for a moment.
    if ((chosen && was.id !== chosen.id) || (was.touched !== touched && was.mine !== touched)) goal.current = null
    meant.current = { id: chosen?.id ?? was.id, touched }
    if (!from || !frame || !chosen) {
      last.current = { from: null, question: "", edits: model.edits, asking: false }
      return setFound(NOTHING)
    }
    if (last.current.edits !== model.edits) {
      changed.current = Date.now()
      if (goal.current?.from !== last.current.edits && found.thing) {
        const { list, index, at } = found.thing
        aim({ file: list.file, path: list.path, index, was: list.things[index].was, count: list.things.length, unseen: at === null }, last.current.edits)
      }
    }
    last.current.edits = model.edits
    const of = isComponent(model, model.elements[chosen.id]) ? model.components[model.elements[chosen.id].component!].name : ""
    const rows = [...rowsAround(frame.tree, from), ...choicesOf(dom), ...(of ? rowsIn(frame.tree, dom) : [])]
    const groups = rows.map(({ items, at }) => ({ items: items.map((item) => wordsIn(item)), at }))
    const files = filesOf(from)
    const question = JSON.stringify([groups, files, model.edits.map((e) => [e.uid, e.v])])
    // Until the answer is here the old one stays, unless another place is meant.
    const isSame = last.current.from === from
    setFound(({ thing, shown }) => {
      const item = itemOf(thing)
      return {
        thing: thing && (isSame || item?.contains(from)) ? { ...thing, ...(item && relation(item, chosen)) } : null,
        shown: shown && dom.contains(shown.items[0]) ? shown : null,
      }
    })
    if (isSame && last.current.question === question) return
    let over = false
    last.current.asking = true
    const answer = groups.length ? findLists({ groups, files, page: wordsOn(frame.doc) }).catch(() => ({ lists: [] })) : Promise.resolve({ lists: [] })
    answer.then(async ({ lists }) => {
      if (over) return
      const to = goal.current && Date.now() < goal.current.until ? goal.current : null
      const own = to && lists.find((l) => l.file === to.file && l.path === to.path)
      if (to?.away && !own) {
        const left = lists.find((l) => rows[l.group].at !== null)
        const there = left && (await besideOf({ items: rows[left.group].items, list: left })).find(({ list }) => list.path === to.path)
        if (over) return
        // While the page does not have it there, the same is asked again with the next change of it.
        last.current.asking = false
        const item = there?.items[there.list.items.indexOf(to.index)]
        return void (item && touch(item))
      }
      last.current = { ...last.current, from, question, asking: false }
      const index = own ? indexOf(to, own) : null
      // It went away with the edit that had made it.
      if (own && index === null) {
        goal.current = null
        touch(null)
      }
      const wanted = own && index !== null && (to!.unseen || own.items.includes(index)) ? own : null
      const list = wanted ?? lists.find((l) => rows[l.group].at !== null)
      const known = ({ items }: ThingList) => items.filter((i) => i >= 0).length
      const held = lists.filter((l) => rows[l.group].at === null).sort((a, b) => known(b) - known(a))[0]
      const thingsOf = (list: ThingList) => {
        const { items, closed = false } = rows[list.group]
        return { items, list, closed, kind: closed ? KINDS.option : kindOf(items, of) }
      }
      let thing: Thing | null = null
      if (list) {
        const { items, at, closed } = rows[list.group]
        const place = !wanted ? at! : closed ? -1 : list.items.indexOf(index!)
        if (place >= 0 && place !== at) touch(items[place])
        thing = { ...thingsOf(list), index: wanted ? index! : list.index, ...(place < 0 ? { at: null, own: true, inner: at === null, outer: false } : { at: place, ...relation(items[place], chosen) }) }
      }
      const next = { thing, shown: held ? { ...thingsOf(held), at: null, index: null, own: false, inner: true, outer: false } : null }
      if (list || held || Date.now() - changed.current > WORDS_LATE) setFound(next)
      else late = window.setTimeout(() => setFound(next), WORDS_LATE)
    })
    return () => {
      over = true
      clearTimeout(late)
    }
  }, [from, frame, chosen, model.edits])

  /** The list that is worked with: one that the block only stands in gives way to one of its own. */
  const things: Things | null = found.thing?.own || !found.shown ? found.thing : found.shown
  const leave = () => {
    goal.current = null
    setFound(({ thing, shown }) => ({ thing: thing?.at === null ? null : thing, shown }))
    onTouch(null)
  }
  const doingOf = (things: Things | null): ThingDoing => {
    const shownAt = (index: number) => (things!.closed ? undefined : things!.items[things!.list.items.indexOf(index)])
    const change = async (act: "move" | "copy" | "remove", index: number, to?: number, into?: Among) => {
      const { file, path, things: all } = things!.list
      const { named } = all[index]
      if (act === "copy" && named) return onStuck()
      const isGone = act === "remove" && index === things!.index
      if (into) aim({ file, path: into.list.path, index: to!, count: into.list.things.length + 1, unseen: false, away: true })
      else if (act !== "remove") aim({ file, path, index: to ?? index + 1, count: all.length, unseen: !shownAt(index) })
      const done = await onStage(listEdit(things!, chosen!.id, act, index, { to, into: into?.list.path }))
      if (!done) goal.current = null
      else if (isGone) things!.at === null ? leave() : onGone(things!)
    }
    return {
      pick(index) {
        const item = shownAt(index)
        if (item) return onTouch(item)
        const { file, path, things: all } = things!.list
        aim({ file, path, index, count: all.length, unseen: true })
        setFound((found) => ({ ...found, thing: { ...things!, at: null, index, own: true, outer: false } }))
        touch(null)
      },
      leave,
      take() {
        const item = itemOf(things as Thing | null)
        const by = item && blockNaming(frame!.tree, item)
        if (!by) return
        Object.assign(meant.current, { id: by.id, mine: item })
        onTouch(item, by)
      },
      move: (index, to, into) => void change("move", index, to, into),
      beside: async () => (things?.list.ordered ? besideOf(things) : []),
      copy: (index, to, into) => void change("copy", index, to, into),
      remove: (index) => void change("remove", index),
      set: (index, key, value) => void onStage(listEdit(things!, chosen!.id, "set", index, { key, value })),
      async rename(index, value) {
        const { words } = things!.list.things[index]
        return words && onStage(words.type === "locale" ? { ...words, value, ids: [chosen!.id] } : { ...words, value, id: chosen!.id })
      },
    }
  }
  return {
    ...found,
    things,
    /** For the thing that is meant, and for the list that is shown in the panel. */
    onThing: doingOf(found.thing),
    onThings: doingOf(things),
    /** Nobody knows yet what is under the pointer. */
    isAsking: () => last.current.asking,
  }
}
const NOTHING = { thing: null, shown: null }

/** The place of the thing that is meant in the list as it is now. */
function indexOf({ index, was, count }: Goal, { things }: ThingList): number | null {
  if (was === undefined) return index
  const same = things.flatMap((t, i) => (t.was === was ? [i] : [])).sort((a, b) => Math.abs(a - index) - Math.abs(b - index))
  // Only its words are others when nothing has come or gone.
  return same[0] ?? (things.length === count ? index : null)
}

/** The thing that an element of the page shows, or stands in, with the edit that takes it out of its list in the code. `block` is what shows the list. Null where no code has one. */
export async function thingAt(model: Model, { doc, tree }: { doc: Document; tree: Tree }, block: TreeNode, dom: Element): Promise<{ item: Element; name: string; edit: EditInput } | null> {
  const rows = rowsAround(tree, dom)
  if (!rows.length) return null
  const files = [...new Set(chainOf(nearest(tree, dom)).flatMap((n) => model.elements[n.id]?.file ?? []))]
  const { lists } = await findLists({ groups: rows.map(({ items, at }) => ({ items: items.map((item) => wordsIn(item)), at })), files, page: wordsOn(doc) }).catch(() => ({ lists: [] as ThingList[] }))
  const list = lists.find((one) => rows[one.group].at !== null)
  if (!list) return null
  const { items, at, closed = false } = rows[list.group]
  const things: Things = { items, list, closed, kind: kindOf(items, model.components[model.elements[block.id].component ?? ""]?.name ?? ""), at, index: list.index, own: true, inner: true, outer: false }
  return { item: items[at!], name: nameOfThing(things, list.index), edit: listEdit(things, block.id, "remove", list.index) }
}

const nearest = (tree: Tree, dom: Element | null): TreeNode | null => (dom ? (tree.byDom.get(dom) ?? nearest(tree, dom.parentElement)) : null)

/** What a person sees in an element, and what they read in it. */
const SEEN = "svg, img, picture, video, canvas, input, select, textarea"
function contentOf(item: Element) {
  const walker = item.ownerDocument.createTreeWalker(item, NodeFilter.SHOW_TEXT)
  const words: Element[] = []
  const signs: Element[] = [...item.querySelectorAll(SEEN)]
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.nodeValue!.trim() && node.parentElement!.getClientRects().length) (/\p{L}/u.test(node.nodeValue!) ? words : signs).push(node.parentElement!)
  return { words, signs }
}

/** How a thing stands to the block that is selected. */
export function relation(item: Element, { doms, parent }: Pick<TreeNode, "doms"> & { parent?: { doms: Element[] } | null }) {
  const inner = doms.some((dom) => dom !== item && dom.contains(item))
  if (inner || !doms.length || !doms.every((dom) => item.contains(dom))) return { own: inner, inner, outer: false }
  // The block may be all that there is of the thing.
  if (!parent?.doms.every((dom) => item.contains(dom))) return { own: true, inner, outer: false }
  const isIn = (el: Element) => doms.some((dom) => dom.contains(el))
  const { words, signs } = contentOf(item)
  const isName = words.length > 0 && words.every(isIn)
  // Whoever takes a line of a menu by its words means the line. A card says more than one thing, and each is a block of its own.
  return { own: isName || (!words.length && signs.length > 0 && signs.every(isIn)), inner, outer: isName && !signs.every(isIn) }
}
/** The block that a thing is called by, or that is all there is of it. */
export const blockNaming = (tree: Tree, item: Element) => chainOf(nearest(tree, contentOf(item).words[0] ?? null)).find((node) => relation(item, node).own) ?? null
