// A component that is open right where it stands on the page: which of its parts is meant, how that one looks, and how it gets another look.
import { useEffect, useMemo, useReducer, useRef, useState } from "react"
import { changeClasses, tokens } from "tasweer/classes"

import { getSheets, type Changes, type EditInput, type ElementInfo, type Model, type Sheets, type Slot } from "@/lib/api"
import { isAbout, isKept, wornFrom } from "@/lib/copies"
import { slotFor, slotsFor, variantsOn, wearers, type Variants } from "@/lib/dress"
import { isFlutter } from "@/lib/flutter"
import { hasClasses, isWorded, ownLook, PLACING, propsIn } from "@/lib/kinds"
import { allIn, around, commonIn, fewFor, fullName, groundOf, hasFrame, hiddenIn, inside, kindsIn, NAMELESS, nameOf, pathTo, pieceBy, pieceOf, readPiece, seenOf, type Ground, type Piece, type PieceLook } from "@/lib/pieces"
import { without } from "@/lib/preview"
import { describeChange } from "@/lib/properties"
import { blockOf, chainOf, firstWords, isOpen as isOpenIn, isThere, lookOf, reachable, samplesAround, speaks, toldAt, typeOf, type Tree, type TreeNode } from "@/lib/tree"
import { HERE } from "@/lib/twins"
import { nameOf as calledOf, nodeOn, places, pressedOn, timesSeen } from "@/lib/words"
import { writtenOn, type Reach, type Written } from "@/lib/written"

/** What is open: a component of the project by its key, or by its id a block of a library that stands on a page by itself. */
export type Open = {
  key: string | null
  block: string | null
  /** It is looked at in all its variants. */
  stage: boolean
  /** Only the places with this class are meant, and not all that show the component. */
  mark?: string
}
export const CLOSED: Open = { key: null, block: null, stage: false }
/** What is meant in it: a part of what a library has made, by the way to it from its outermost element. Without a way it is all of the block. */
export type At = { id: string; copy: number; path: number[] | null }
/** A part to choose from. One without a `path` is a block of the code. */
export type PartOf = { id: string; copy: number; path?: number[]; name: string; state: string; /** All of what is open, and not only a part of it. */ isWhole?: boolean; /** The first words in it. Nobody sees what is hidden, and several may be called the same. */ words?: string; /** A block of the code that is there, but not seen. */ isUnseen?: boolean }
/** What hiding a part comes to, or showing it again. `doms` is all that goes with it, and `here` what is seen of that in the copy that is looked at. */
export type Turn = { name: string; edit: EditInput; doms: HTMLElement[]; here: HTMLElement[]; isCommon: boolean; /** How it is shown then. */ display: string }

/** A package draws it, and nothing of what is in it stands in the code. `motion.div` is a tag of the page like any other. */
export const isForeign = ({ component, icon, tag }: Pick<ElementInfo, "component" | "icon" | "tag">) => !component && !icon && /^[A-Z]|-/.test(tag.replace(/^[a-z]\w*\./, ""))

/** A directive may dress a plain tag of Angular, `td mat-cell`: the code has no classes for it then, and the page has some. */
const mayBeDressed = ({ platform }: Model, el: ElementInfo) => platform === "angular" && !el.component && !el.icon && !el.className && !el.hasClassName
/** Whether it is worth to look at the page for what a library has made of a block. */
export const mayBeMade = (model: Model, el: ElementInfo | undefined) => Boolean(el && (el.component || isForeign(el) || mayBeDressed(model, el)))
/** Whether a library has made what is in a block, so that its parts can be taken one by one: a component gives its only tag all that it is told, and then the page knows that one only as the copy itself. */
export function isMade(model: Model, tree: Tree, node: TreeNode, written: Pick<Written, "nameOf" | "theirName"> | null): boolean {
  const el = model.elements[node.id]
  const [root] = node.doms
  // A chart has its look from what its code says, not from a stylesheet.
  if (!el || !root || el.chart || root.localName === "svg" || isFlutter(model) || model.theme.native) return false
  if (el.component ? tree.byDom.get(root) !== node : !isForeign(el) && !mayBeDressed(model, el)) return false
  // One with classes of its own is changed by those, as long as no library has dressed it before: a link of a router has no look but these.
  if (el.component ? hasClasses(model.components[el.component]) : isWorded(el.className) || !isForeign(el)) return Boolean(written?.theirName(root))
  return !written || written.nameOf(root) !== null
}
/**
 * The component that a copy on the page has its look from, and the copy of it that is seen there. Many a component does no more than put another one
 * into its place, an `OrderStatus` a `Badge`: nothing of its own is seen, and whoever wants it to look different means that one. With a press on it, `hit`,
 * it is whichever of them has put there what was pressed: a window, or the form that stands in it.
 */
export function dresserOf(model: Model, node: TreeNode, hit: TreeNode | null = null): { key: string; node: TreeNode; /** The blocks that lead to it from there, each in the code of the one before. */ way: string[] } {
  const own = model.elements[node.id].component!
  /** The components that it is made of on the way to the first thing that is seen, each with its copy and the component that has it. */
  const homes = new Map<string | null, { node: TreeNode; within: string | null; id: string }>([[own, { node, within: null, id: node.id }]])
  /** Whose code that thing stands in. */
  let by: string | null = own
  for (let at = node; !isFlutter(model); ) {
    // What it has handed all on to stands there as the copy itself first.
    const inside = at.children.flatMap((n) => (n.of ? n.children : [n])).filter(({ doms }) => doms.length)
    const owners = inside.map(({ id }) => model.elements[id]?.owner ?? null)
    // What is put into it from outside is none of it.
    const mine = [...homes.keys()].find((key) => key !== null && owners.includes(key))
    // Nothing of its own is there where it has told another component of all that it knows, to be shown around the page.
    const told: string | null | undefined = mine ? null : model.elements[model.components[by!].hands ?? ""]?.component
    if (told && !homes.has(told)) {
      homes.set(told, { node: at, within: by, id: model.components[by!].hands! })
      by = told
      continue
    }
    if (!mine) break
    by = mine
    if (inside.length > 1) break
    const [next] = inside
    const el = model.elements[next.id]
    if (el.component) {
      // It is given a look right there.
      if (ownLook(el.className?.classes ?? "").some((property) => !PLACING.includes(property.replace(/^m\w$/, "m")))) break
      homes.set(el.component, { node: next, within: by, id: next.id })
      by = el.component
    } else if (el.icon || isForeign(el) || speaks(next.doms[0]) || hasFrame(lookOf(next.doms[0]))) break
    at = next
  }
  const chain = chainOf(hit)
  const inner = chain.slice(0, Math.max(0, chain.indexOf(node)))
  // A press goes on into whatever holds what was pressed. A part of the design system is a copy there, with settings of its own.
  for (const at of isFlutter(model) ? [] : inner.toReversed()) {
    const { component, owner } = model.elements[at.id] ?? {}
    if (component && owner && homes.has(owner) && !homes.has(component) && !model.components[component].system) homes.set(component, { node: at, within: owner, id: at.id })
  }
  // An icon goes with what it stands in.
  const pressed = lineOf(model, inner.find(({ id }) => !model.elements[id]?.icon && homes.has(model.elements[id]?.owner ?? null)) ?? null, hit, true)
  if (pressed) by = [...homes].find(([, home]) => home.node === pressed)?.[0] ?? model.elements[pressed.id].owner
  // One that stands in a single place is open together with what it stands in.
  while (by !== own && model.components[by!].kind === "single") by = homes.get(by)!.within
  const way: string[] = []
  for (let key = by; key !== own && homes.has(key); key = homes.get(key)!.within) way.unshift(homes.get(key)!.id)
  return { key: by!, node: homes.get(by)!.node, way }
}
/** The same for a block of the page, with how this copy of it looks. */
export function lookHome(model: Model, id: string) {
  const node = nodeOn(id)
  const { key, node: copy, way } = node ? dresserOf(model, node, pressedOn()) : { key: model.elements[id].component!, node: null, way: [] }
  return { key, name: model.components[key].name, look: propsIn(copy ? toldAt(model, copy) : model.elements[id]), node: copy, way }
}

/** Whether a copy stands in a place that has a class: it is on the copy, in it where a window hangs somewhere else, or on what is around it. */
export const wears = ({ doms }: TreeNode, mark: string | undefined) => !mark || doms.some((dom) => dom.closest(`.${CSS.escape(mark)}`) ?? dom.querySelector(`.${CSS.escape(mark)}`))
/** Whether a copy of what is open is one of those that change: where all of them are meant, one that has a look of its own is not. */
const isMeant = (model: Model, copy: TreeNode, mark: string | undefined) => (mark ? wears(copy, mark) : !model.elements[copy.id]?.mark)

/**
 * The same for what is open. A copy of another component that stands in it is changed as one everywhere. Where only some places are meant, what the code says
 * of a block or of such a copy is for all of them, and both are taken like a part of a library.
 */
export function isTaken(model: Model, tree: Tree, node: TreeNode, { key, block, mark }: Omit<Open, "stage">, written: Parameters<typeof isMade>[3]): boolean {
  const el = model.elements[node.id]
  const isMine = () => (mark ? isOpenIn(model, el?.owner ?? null, key) : el?.owner === key && !el.component)
  const isInside = block !== null ? node.id === block : key !== null && (el?.component === key || isMine())
  return isInside && (mark ? wears(node, mark) : !standsOut(model, node, { key }) && isMade(model, tree, node, written))
}
/** Whether the code of a component has made a block, itself or through others that it shows, and nobody has put it there from outside. */
function isMadeFor(model: Model, node: TreeNode, key: string): boolean {
  let by = model.elements[node.id]?.owner ?? null
  for (let n = node.parent; n && by !== null && by !== key; n = n.parent) if (model.elements[n.id]?.component === by) by = model.elements[n.id].owner
  return by === key
}
/** Where in a block its parts are looked for. Where only some places are meant, what other components have made there is among them. */
export function groundIn(model: Model, tree: Tree, node: TreeNode, { key, mark }: Pick<Open, "key" | "mark">): Ground {
  const ground = groundOf(tree, node)
  if (!mark || key === null) return ground
  const isMine = (one: TreeNode | undefined) => Boolean(one && chainOf(one).includes(node) && isMadeFor(model, one, key))
  return { ...ground, isIn: (dom) => ground.isIn(dom) || isMine(tree.byDom.get(dom)) }
}
/** Whether something stands in a copy of what is open that does not change together with it. */
export function standsOut(model: Model, hit: TreeNode | null, { key, mark }: Pick<Open, "key" | "mark">): boolean {
  const copy = key === null ? undefined : chainOf(hit).find((n) => model.elements[n.id]?.component === key)
  return Boolean(copy && !isMeant(model, copy, mark))
}
/** What a press goes to in the component that is open: a block of its own, or its copy where none of them is on the page. Nothing where it is a place that does not change together with what is open. */
export function ownAt(model: Model, hit: TreeNode | null, { key, block, mark }: Open): TreeNode | null {
  const chain = chainOf(hit)
  if (block !== null) return hit?.id === block ? hit : null
  if (standsOut(model, hit, { key, mark })) return null
  const copy = key === null ? undefined : chain.find((n) => model.elements[n.id]?.component === key)
  const part = copy && reachable(model, hit, key)
  return copy ? (part && chain.indexOf(part) < chain.indexOf(copy) ? part : copy) : null
}

/**
 * What is meant by words that a component only puts into a line, `<p className="text-sm"><Money value={sum} /></p>`: that line. It says how they look, and in
 * the component, which is the same wherever it stands, nothing is said of that. Where it `isOpen`, the line may be a part of what a library has made, like a tab.
 */
export function lineOf(model: Model, node: TreeNode | null, hit: TreeNode | null, isOpen = false): TreeNode | null {
  const line = node?.parent
  if (!node || !line || isFlutter(model)) return node
  const [el, around] = [node, line].map(({ id }) => model.elements[id])
  const isTheirs = isForeign(around)
  if (!el.component || around.component || around.owner !== el.owner || (isTheirs && !isOpen)) return node
  const [dom] = node.doms
  const box = isTheirs ? dom?.parentElement : line.doms[0]
  const words = hit?.doms[0]
  // There is nothing in it but what the component has put there.
  if (!box?.parentElement || !words || !speaks(words) || speaks(box) || [...box.children].some((one) => !node.doms.includes(one))) return node
  const [look, outer] = [lookOf(dom), lookOf(box)]
  // What can be pressed, or has an edge, is a thing of its own.
  if (hasFrame(look) || look.cursor !== outer.cursor || typeOf(words) !== typeOf(box)) return node
  return isTheirs || typeOf(box) !== typeOf(box.parentElement) ? line : node
}

/** Where on the page the component stands that a block is a part of. */
const scopeOf = (model: Model, node: TreeNode, { key, block }: Open): TreeNode => {
  const chain = chainOf(node)
  return block !== null ? node : (chain.find((n) => !n.of && model.elements[n.id]?.component === key) ?? chain.findLast((n) => model.elements[n.id]?.owner === key) ?? node)
}

/** Whoever has a class: a block of the code, or a component by one of its looks. */
type User = { id: string | null; owner: string | null }
const users = new WeakMap<Model["elements"], Map<string, User[]>>()
/** All classes that code may put there, also those that depend on something. */
export const wordsIn = (slot: Slot | null | undefined): string[] => (slot ? [slot.classes, ...(slot.parts ?? []).flat()].flatMap((classes) => tokens(classes ?? "")) : [])
function usersOf({ elements, components }: Model, name: string): User[] {
  if (!users.has(elements)) {
    const all = new Map<string, User[]>()
    const add = (user: User, words: string[]) => { for (const word of new Set(words)) all.set(word, [...(all.get(word) ?? []), user]) }
    // A part of a library is told its classes by other names too: `popupClassName`.
    for (const el of Object.values(elements)) add(el, [...wordsIn(el.className), ...Object.entries(el.props).flatMap(([prop, value]) => (/class/i.test(prop) ? tokens(String(value)) : []))])
    for (const { key, cva } of Object.values(components)) add({ id: null, owner: key }, [cva?.base, ...Object.values(cva?.groups ?? {}).flatMap((values) => Object.values(values))].flatMap(wordsIn))
    users.set(elements, all)
  }
  return users.get(elements)!.get(name) ?? []
}

/** What another look may be about while this is open: a component wherever it stands, one block, or only the places that have a class of their own. */
export function reachFor(model: Model, { key, block, mark }: Omit<Open, "stage">, scope: TreeNode, tree?: Tree): Reach {
  const at = block === null ? model.components[key ?? ""] : model.elements[block]
  const home = block === null ? key : model.elements[block]?.owner
  const isIts = ({ id }: TreeNode) => (block !== null ? id === block : model.elements[id]?.owner === key || model.elements[id]?.component === key)
  /** A library may give a class on that is only a setting in the code: `columns: [{ className: "price" }]`. The page shows where it is then. */
  const isBeyond = (name: string) => Boolean(tree) && [...scope.doms[0].ownerDocument.getElementsByClassName(name)].some((dom) => { const node = blockOf(tree, dom); return node && !chainOf(node).some(isIts) })
  const known = new Map<string, boolean>()
  const isOwn = (name: string, isMarked = false) => {
    const word = `${name} ${isMarked}`
    if (!known.has(word)) {
      const all = usersOf(model, name).filter((el) => !isMarked || el.owner === home)
      known.set(word, all.length > 0 && all.every((el) => (block !== null ? el.id === block : el.owner === key)) && (isMarked || !isBeyond(name)))
    }
    return known.get(word)!
  }
  return { tops: scope.doms, isOwn, home, file: at?.file, isBlock: block !== null, isHost: block === null && model.elements[scope.id]?.component === key, only: mark }
}
/** Where a change of one block is seen: a list makes many of it, and with its component it is in all places of that. */
export function placesOf(model: Model, tree: Tree, id: string): string {
  const owner = model.elements[id]?.owner ?? null
  const [times, copies] = [timesSeen(model, owner), tree.byId.get(id)?.length ?? 0]
  if (times > 1) return `изменится в ${places(times)}, где стоит ${model.components[owner!].name}`
  return copies > 1 ? `изменится во всех ${copies} копиях этого блока` : HERE
}

/** The page has mostly changed in several places at once. */
const SOON = 120
/** So much of its time at most goes into reading it again. */
const SHARE = 6

/** Reads the page together with its stylesheets while something is open, and again when either of them has changed. */
function useWritten(doc: Document | undefined, scope: TreeNode | null, model: Model, on: boolean): Written | null {
  const [sheets, setSheets] = useState<Sheets | null>(null)
  const [beat, again] = useReducer((n: number) => n + 1, 0)
  /** On a screen of another width other rules are on. */
  const [turn, turned] = useReducer((n: number) => n + 1, 0)
  const told = useRef("")
  const took = useRef(0)
  // The server goes through all stylesheets for an answer. So it is asked again once it has given the one before, and that one is used too: a page that moves all the time would never get any.
  const asked = useRef<Promise<void>>(Promise.resolve())
  useEffect(() => {
    if (!on) return
    let isLate = false
    const ask = () =>
      getSheets().then(
        (next) => {
          const text = JSON.stringify(next)
          if (text === told.current) return
          told.current = text
          setSheets(next)
        },
        () => {}
      )
    const timer = setTimeout(() => (asked.current = asked.current.then(() => (isLate ? undefined : ask()))), told.current ? SOON : 0)
    return () => {
      isLate = true
      clearTimeout(timer)
    }
  }, [on, model, beat])
  const [first] = scope?.doms ?? []
  // The samples change all together: each of them shows the look of the one that was pressed.
  const top = (first && samplesAround(first)) ?? first
  useEffect(() => {
    if (!on || !doc) return
    let [timer, turning] = [0, 0]
    const watch = new MutationObserver(() => (timer ||= window.setTimeout(() => ((timer = 0), again()), Math.max(SOON, took.current * SHARE))))
    watch.observe(doc.head, { subtree: true, childList: true, characterData: true })
    // The page may dress its parts by other classes.
    if (top) watch.observe(top, { subtree: true, attributes: true, attributeFilter: ["class"] })
    const win = doc.defaultView
    const onResize = () => void (turning ||= window.setTimeout(() => ((turning = 0), turned()), took.current * SHARE))
    win?.addEventListener("resize", onResize)
    return () => {
      watch.disconnect()
      win?.removeEventListener("resize", onResize)
      clearTimeout(timer)
      clearTimeout(turning)
    }
  }, [on, doc, top])
  return useMemo(() => {
    if (!on || !doc?.defaultView || !sheets) return null
    const from = performance.now()
    const written = without(() => writtenOn(doc, sheets))
    took.current = performance.now() - from
    return written
  }, [on, doc, sheets, beat, turn])
}

/** So many blocks of a component are looked through for its parts. */
const MANY = 400
/** So many of them are offered. */
const MOST = 14
/** So long the page may take to get a new look from the code. */
const PENDING = 4000

/** What has been chosen and is not on the page yet, and the looks with that, one for each thing that it is about. `of` tells which those are. */
export function useHeldAll(of: string, looks: PieceLook[]) {
  const [pending, setPending] = useState<{ of: string; changes: Changes[] } | null>(null)
  const held = pending?.of === of ? pending.changes : null
  const classes = looks.map(({ slot }, i): string => (held?.[i] ? changeClasses(slot.classes, held[i]) : slot.classes))
  useEffect(() => {
    if (held && classes.every((one, i) => one === looks[i].slot.classes)) setPending(null)
  }, [looks])
  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => setPending(null), PENDING)
    return () => clearTimeout(timer)
  }, [pending])
  return {
    slots: looks.map(({ slot }, i) => ({ ...slot, classes: classes[i] })),
    hold: (changes: Changes[] | null) => setPending(changes && { of, changes: changes.map((one, i) => ({ ...held?.[i], ...one })) }),
  }
}
export function useHeld(of: string, look: PieceLook | null) {
  const looks = useMemo(() => (look ? [look] : []), [look])
  const { slots, hold } = useHeldAll(of, looks)
  return { slot: slots[0] ?? null, hold: (changes: Changes | null) => hold(changes && [changes]) }
}

export const inWords = (changes: Changes, { theme }: Pick<Model, "theme">) => Object.entries(changes).map(([key, util]) => describeChange(key, util, theme)).join(", ")

type Asked = {
  model: Model
  frame: { doc: Document; tree: Tree } | undefined
  open: Open
  at: At | null
  /** The block that is selected, where that is one of the code. */
  chosen: TreeNode | undefined
  /** Another block may be opened next, and then it is good to know how the page is dressed. */
  soon: boolean
  /** What is open is not on the page now. */
  isAway: boolean
}
export type Design = ReturnType<typeof useDesign>
export function useDesign({ model, frame, open, at, chosen, soon, isAway }: Asked) {
  const { key, block, mark } = open
  const isOpen = (key !== null || block !== null) && !isAway && Boolean(frame) && !isFlutter(model)
  const { tree, doc } = frame ?? {}
  const copies = (at && tree?.byId.get(at.id)?.filter((n) => n.doms[0]?.isConnected)) || []
  const node = isOpen && at ? (copies[at.copy] ?? copies[0] ?? null) : null
  const component = key ? (model.components[key] ?? null) : null
  const scope = useMemo(() => {
    if (!isOpen || !tree) return null
    const inside = node ?? chosen
    return inside ? scopeOf(model, inside, open) : (tree.all.find((n) => model.elements[n.id]?.component === key && n.doms[0]?.isConnected && isMeant(model, n, mark)) ?? null)
  }, [isOpen, tree, node, chosen, open, model])
  const written = useWritten(doc, scope ?? (model.theme.mute ? chosen : null) ?? null, model, (isOpen || soon) && Boolean(frame) && !isFlutter(model))
  const holds = (tree: Tree, node: TreeNode) => isOpen && isTaken(model, tree, node, open, written)

  const ground = node && tree && at?.path && written && holds(tree, node) ? groundIn(model, tree, node, open) : null
  const piece = ground && (pieceBy(at!.path!, ground) ?? pieceBy([0], ground))
  const reach = useMemo(() => (scope?.doms.length ? reachFor(model, open, scope, tree) : null), [scope, open, model, tree])
  const read = (piece: Piece) => without(() => readPiece(piece, written!, { theme: model.theme, colorValues: model.colorValues, reach: reach!, copy: model.elements[scope!.id] }))
  const look: PieceLook | null = useMemo(() => (piece && written && reach ? read(piece) : null), [piece?.[0], piece?.length, written, reach])

  const { slot, hold } = useHeld(JSON.stringify(at), look)
  /** What a part is called: by its look, and where that tells nothing, as the block of the code that it is. */
  const wordsFor = (piece: Piece, { id }: TreeNode, path: number[]) => {
    const told = nameOf(piece, written!)
    const el = model.elements[id]
    return told.name === NAMELESS && el && path.length === 1 && !path[0] ? { ...told, name: calledOf(model, el) } : told
  }
  const called = piece && written && node ? wordsFor(piece, node, pathTo(piece, ground!) ?? at!.path!) : null
  const [root] = (block !== null && tree?.byId.get(block)?.[0]?.doms) || []
  /** What is open, in a word. */
  const said = root && written ? nameOf([root as HTMLElement], written).name : ""
  const title = component?.name ?? (said === NAMELESS ? calledOf(model, model.elements[block!]) : said)
  const [outer, inner]: Piece[][] = useMemo(() => (piece && ground ? [around(piece, ground), inside(piece, ground)] : [[], []]), [piece?.[0], tree])
  /** All copies of what is open that change together: a change goes to them, as long as the project tells them from the rest of the site. */
  const spread = useMemo(() => tree?.all.filter((n) => (block !== null ? n.id === block : model.elements[n.id]?.component === key) && isMeant(model, n, mark)).flatMap((n) => n.doms) ?? null, [tree, open, model])
  /** It dresses itself by classes: which of them this copy has, and the few things that are changed in it most often. */
  const dress = useMemo(() => {
    const [dom] = node?.doms ?? []
    const el = node && model.elements[node.id]
    if (!dom || !component || el?.component !== key || !written || piece || model.theme.mute) return null
    const variants: Variants = variantsOn(component, toldAt(model, node!), dom)
    const slots = slotsFor(component, variants)
    const own = wornFrom(el, dom, model.theme)
    // What it says itself is changed at the copy.
    return { dom, copy: el, variants, slots, own, quick: slots.length ? without(() => fewFor(dom)).filter((property) => !isKept(own, property)) : [] }
  }, [node, component, Boolean(piece), Boolean(written), model])
  const about = scope && model.elements[scope.id]
  /** The copy that is looked at, what it says itself of the look of the component, and the element that shows it. */
  const mine = dress ?? (look?.slot.own && about ? { copy: about, own: look.slot.own, dom: piece!.find((dom) => Object.keys(wornFrom(about, dom, model.theme)).length) ?? piece![0] } : null)
  const width = doc?.defaultView?.innerWidth ?? 0
  const decider = (property: string) => (dress ? slotFor(dress.slots, property, width, model.theme) : undefined)
  /** Where on the page a change of a slot is seen. */
  const wearing = (slot: Slot, property: string) => (tree && component ? wearers(model, tree, component, slot, property, width) : [])
  /** Where on the page a thing of its look comes from the same place. */
  const worn = (property: string) => {
    const slot = decider(property)
    return slot ? wearing(slot, property) : []
  }
  /** Whether a copy of the component says a line of CSS itself. */
  const keeps = (dom: Element, name: string) => {
    const el = model.elements[tree?.byDom.get(dom)?.id ?? ""]
    return Boolean(el) && isAbout(Object.keys(wornFrom(el, dom, model.theme)), name)
  }
  const alike = useMemo(() => {
    // What stands on the page behind the samples cannot be seen.
    if (look && piece) return without(() => look.alikeBy(look.quick[0] ?? "bg", spread)).filter((dom) => !piece.includes(dom) && (!tree?.samples || samplesAround(dom)))
    return dress?.quick.length ? worn(dress.quick[0]).filter((dom) => dom !== dress.dom) : []
  }, [look, spread, dress])

  const isWhole = (piece: Piece) => Boolean(scope && allIn(scope.doms).some((dom) => piece.includes(dom as HTMLElement)))
  /** All that the component is made of, one of each kind, for those who do not see what there is to press. And what of it has been hidden, which nobody sees. */
  const [parts, hidden]: PartOf[][] = useMemo(() => {
    if (!isOpen || !tree || !written || !scope) return [[], []]
    const found = new Map<string, PartOf>()
    const gone = new Map<string, PartOf>()
    let left = MANY
    const add = (part: PartOf, all = found) => {
      const called = [fullName(part), part.words].join(" ")
      if (all.size < MOST && !all.has(called)) all.set(called, part)
    }
    // What stands by itself in the code, like the arrow of all lists, is the same for all places.
    const isForOne = Boolean(mark) && key === null
    const visit = (n: TreeNode) => {
      if (left-- < 0) return
      const el = model.elements[n.id]
      const copy = tree.byId.get(n.id)!.indexOf(n)
      if (holds(tree, n)) {
        const ground = groundIn(model, tree, n, open)
        for (const one of kindsIn(ground, written)) {
          const path = pathTo(one, ground) ?? [0]
          add({ id: n.id, copy, path, ...wordsFor(one, n, path), isWhole: isWhole(one) })
        }
        for (const dom of hiddenIn(ground, written)) {
          const path = pathTo([dom], ground)!
          add({ id: n.id, copy, path, ...written.asShown(dom, () => wordsFor(pieceOf(dom, ground), n, path)), words: firstWords({ doms: [dom] }) }, gone)
        }
      } else if (el && el.owner === key && !isForOne && n !== scope && n.doms.length && (el.component || el.texts.length || el.phrases.length || el.icon)) add({ id: n.id, copy, name: calledOf(model, el), state: "", isUnseen: !n.doms.some(isThere) })
      n.children.forEach(visit)
    }
    without(() => visit(scope))
    return [[...found.values()], [...gone.values()]]
  }, [isOpen, tree, written, scope, model])

  /** The edit that hides a part, or shows one that is hidden. With `isAlone` it is about this one only, as far as one place has a class of its own. Null where the code has no place for it. */
  const turn = ({ id, copy, path }: Omit<At, "path"> & { path?: number[] | null }, isHiding: boolean, isAlone = false): Turn | null => {
    if (isAlone && !mark) return null
    const n = tree?.byId.get(id)?.[copy]
    const ground = n && path && groundIn(model, tree!, n, open)
    const part = ground && written && reach && pieceBy(path, ground)
    if (!part) return null
    return without(() => {
      const how = written.asShown(part[0], () => ({ name: fullName(wordsFor(isHiding ? part : pieceOf(part[0], ground), n, path)), display: lookOf(part[0]).display }))
      const about = { name: title, piece: how.name, id }
      // What hides it in all places is no part of this one. It is told here how it was before.
      const done = isHiding ? read(part).turn("none", about, isAlone) : (read(part).turn(null, about) ?? read(part).turn(how.display, about))
      return done && { ...how, ...done, here: seenOf(done.doms.filter((dom) => scope!.doms.some((top) => top.contains(dom)))) }
    })
  }

  const label = called ? fullName(called) : ""
  return {
    isOpen, open, component, title, label, node, piece, look, parts, hidden, outer, inner, alike, written, scope, holds, dress, mine, decider, wearing, worn, keeps, width, turn,
    at, isWhole: Boolean(node && isWhole(piece ?? (node.doms as HTMLElement[]))),
    isHidden: Boolean(piece && written?.hiderOf(piece[0])),
    /** It is known what is meant, but not yet how that looks. */
    isReading: Boolean(node && at?.path && !written),
    /** The look of the part, with what has just been chosen. */
    slot,
    nameOf: (piece: Piece) => (written ? fullName(nameOf(piece, written)) : ""),
    /** What the page calls the part, for whoever looks for it in the code. */
    selector: (piece && written && [...(mark ? [`.${mark}`] : []), piece.flatMap((dom) => written.wordsFor(dom) ?? []).join(" > ")].join(" ")) || "",
    /** The way to a part, as the state keeps it. */
    pathOf: (piece: Piece) => (ground && pathTo(piece, ground)) ?? [0],
    /** What of a change is seen beside what is open too: `wide` tells it in words, and all of it is where nothing tells the part from those of its kind. */
    reach: look && { wide: look.common.size ? commonIn(look) : null, isWhole: look.only.every((property) => look.common.has(property)) }, mark,
    tryOn: (shown: Record<string, string>) => look!.tryOn(shown, spread),
    /** The change as an edit, or null where the code has no place for it. */
    editOf: (changes: Changes): EditInput | null => look && without(() => look.editOf(changes, { name: title, piece: label, id: at!.id })),
    hold,
    /** The same change in words, for Claude. */
    inWords: (changes: Changes) => inWords(changes, model),
  }
}
