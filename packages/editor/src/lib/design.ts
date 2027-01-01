// A component that is open right where it stands on the page: which of its parts is meant, how that one looks, and how it gets another look.
import { useEffect, useMemo, useReducer, useRef, useState } from "react"
import { changeClasses, tokens } from "tasweer/classes"

import { getSheets, type Changes, type EditInput, type ElementInfo, type Model, type Sheets, type Slot } from "@/lib/api"
import { isAbout, isKept, wornFrom } from "@/lib/copies"
import { slotFor, slotsFor, variantsOn, wearers, type Variants } from "@/lib/dress"
import { isFlutter } from "@/lib/flutter"
import { hasClasses, isWorded, ownLook, PLACING, propsIn } from "@/lib/kinds"
import { around, commonIn, fewFor, fullName, groundOf, hasFrame, inside, kindsIn, nameOf, PART, pathTo, pieceBy, readPiece, type Piece, type PieceLook } from "@/lib/pieces"
import { without } from "@/lib/preview"
import { describeChange } from "@/lib/properties"
import { blockOf, chainOf, lookOf, reachable, samplesAround, speaks, toldAt, typeOf, type Tree, type TreeNode } from "@/lib/tree"
import { nameOf as calledOf, nodeOn, places, pressedOn } from "@/lib/words"
import { writtenOn, type Reach, type Written } from "@/lib/written"

/** What is open: a component of the project by its key, or by its id a block of a library that stands on a page by itself. */
export type Open = { key: string | null; block: string | null; /** It is looked at in all its variants. */ stage: boolean }
export const CLOSED: Open = { key: null, block: null, stage: false }
/** What is meant in it: a part of what a library has made, by the way to it from its outermost element. Without a way it is all of the block. */
export type At = { id: string; copy: number; path: number[] | null }
/** A part to choose from. One without a `path` is a block of the code. */
export type PartOf = { id: string; copy: number; path?: number[]; name: string; state: string }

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
  if (!el || !root || el.chart || root.localName === "svg" || isFlutter(model)) return false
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
export function dresserOf(model: Model, node: TreeNode, hit: TreeNode | null = null): { key: string; node: TreeNode } {
  const own = model.elements[node.id].component!
  /** The components that it is made of on the way to the first thing that is seen, each with its copy and the component that has it. */
  const homes = new Map<string | null, { node: TreeNode; within: string | null }>([[own, { node, within: null }]])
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
      homes.set(told, { node: at, within: by })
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
      homes.set(el.component, { node: next, within: by })
      by = el.component
    } else if (el.icon || isForeign(el) || speaks(next.doms[0]) || hasFrame(lookOf(next.doms[0]))) break
    at = next
  }
  const chain = chainOf(hit)
  const inner = chain.slice(0, Math.max(0, chain.indexOf(node)))
  // A press goes on into whatever holds what was pressed. A part of the design system is a copy there, with settings of its own.
  for (const at of isFlutter(model) ? [] : inner.toReversed()) {
    const { component, owner } = model.elements[at.id] ?? {}
    if (component && owner && homes.has(owner) && !homes.has(component) && !model.components[component].system) homes.set(component, { node: at, within: owner })
  }
  // An icon goes with what it stands in.
  const pressed = lineOf(model, inner.find(({ id }) => !model.elements[id]?.icon && homes.has(model.elements[id]?.owner ?? null)) ?? null, hit, true)
  if (pressed) by = [...homes].find(([, home]) => home.node === pressed)?.[0] ?? model.elements[pressed.id].owner
  // One that stands in a single place is open together with what it stands in.
  while (by !== own && model.components[by!].kind === "single") by = homes.get(by)!.within
  return { key: by!, node: homes.get(by)!.node }
}
/** The same for a block of the page, with how this copy of it looks. */
export function lookHome(model: Model, id: string) {
  const node = nodeOn(id)
  const { key, node: copy } = node ? dresserOf(model, node, pressedOn()) : { key: model.elements[id].component!, node: null }
  return { key, name: model.components[key].name, look: propsIn(copy ? toldAt(model, copy) : model.elements[id]), node: copy }
}

/** The same for what is open. A copy of another component that stands in it is changed as one everywhere. */
export function isTaken(model: Model, tree: Tree, node: TreeNode, { key, block }: Omit<Open, "stage">, written: Parameters<typeof isMade>[3]): boolean {
  const el = model.elements[node.id]
  const isInside = block !== null ? node.id === block : key !== null && (el?.component === key || (el?.owner === key && !el.component))
  return isInside && isMade(model, tree, node, written)
}
/** What a press goes to in the component that is open: a block of its own, or its copy where none of them is on the page. */
export function ownAt(model: Model, hit: TreeNode | null, { key, block }: Open): TreeNode | null {
  const chain = chainOf(hit)
  if (block !== null) return hit?.id === block ? hit : null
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

/** What another look may be about while this is open: a component wherever it stands, or one block. */
export function reachFor(model: Model, { key, block }: Omit<Open, "stage">, scope: TreeNode, tree?: Tree): Reach {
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
  return { tops: scope.doms, isOwn, home, file: at?.file, isBlock: block !== null, isHost: block === null && model.elements[scope.id]?.component === key }
}
/** Where all that is seen which goes no further than what is open: a component stands in several places, a list makes many of one block, and with its component that one is in all places of it. */
export function placesOf(model: Model, tree: Tree, { key, block }: Omit<Open, "stage">): string {
  const component = model.components[(block === null ? key : model.elements[block]?.owner) ?? ""]
  const copies = block === null ? 0 : (tree.byId.get(block)?.length ?? 0)
  if (component?.usages.length > 1) return `в ${places(component.usages.length)}, где стоит ${component.name}`
  return copies > 1 ? `во всех ${copies} копиях этого блока` : "только здесь"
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
  const { key, block } = open
  const isOpen = (key !== null || block !== null) && !isAway && Boolean(frame) && !isFlutter(model)
  const { tree, doc } = frame ?? {}
  const copies = (at && tree?.byId.get(at.id)?.filter((n) => n.doms[0]?.isConnected)) || []
  const node = isOpen && at ? (copies[at.copy] ?? copies[0] ?? null) : null
  const component = key ? (model.components[key] ?? null) : null
  const scope = useMemo(() => {
    if (!isOpen || !tree) return null
    const inside = node ?? chosen
    return inside ? scopeOf(model, inside, open) : (tree.all.find((n) => model.elements[n.id]?.component === key && n.doms[0]?.isConnected) ?? null)
  }, [isOpen, tree, node, chosen, open, model])
  const written = useWritten(doc, scope ?? (model.theme.mute ? chosen : null) ?? null, model, (isOpen || soon) && Boolean(frame) && !isFlutter(model))
  const holds = (tree: Tree, node: TreeNode) => isOpen && isTaken(model, tree, node, open, written)

  const ground = node && tree && at?.path && written && holds(tree, node) ? groundOf(tree, node) : null
  const piece = ground && (pieceBy(at!.path!, ground) ?? pieceBy([0], ground))
  const reach = useMemo(() => (scope?.doms.length ? reachFor(model, open, scope, tree) : null), [scope, open, model, tree])
  const look: PieceLook | null = useMemo(
    () => (piece && written && reach ? without(() => readPiece(piece, written, { theme: model.theme, colorValues: model.colorValues, reach, copy: model.elements[scope!.id] })) : null),
    [piece?.[0], piece?.length, written, reach]
  )

  const { slot, hold } = useHeld(JSON.stringify(at), look)
  const called = piece && written ? nameOf(piece, written) : null
  const [root] = (block !== null && tree?.byId.get(block)?.[0]?.doms) || []
  /** What is open, in a word. */
  const said = root && written ? nameOf([root as HTMLElement], written).name : ""
  const title = component?.name ?? (said === PART ? calledOf(model, model.elements[block!]) : said)
  const [outer, inner]: Piece[][] = useMemo(() => (piece && ground ? [around(piece, ground), inside(piece, ground)] : [[], []]), [piece?.[0], tree])
  /** All copies of what is open: a change goes to them, as long as the project tells them from the rest of the site. */
  const spread = useMemo(() => tree?.all.filter((n) => (block !== null ? n.id === block : model.elements[n.id]?.component === key)).flatMap((n) => n.doms) ?? null, [tree, open, model])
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

  /** All that the component is made of, one of each kind, for those who do not see what there is to press. */
  const parts: PartOf[] = useMemo(() => {
    if (!isOpen || !tree || !written || !scope) return []
    const found = new Map<string, PartOf>()
    let left = MANY
    const add = (part: PartOf) => void (found.size < MOST && !found.has(fullName(part)) && found.set(fullName(part), part))
    const visit = (n: TreeNode) => {
      if (left-- < 0) return
      const el = model.elements[n.id]
      const copy = tree.byId.get(n.id)!.indexOf(n)
      if (holds(tree, n)) {
        const ground = groundOf(tree, n)
        for (const one of kindsIn(ground, written)) add({ id: n.id, copy, path: pathTo(one, ground) ?? [0], ...nameOf(one, written) })
      } else if (el && el.owner === key && n !== scope && n.doms.length && (el.component || el.texts.length || el.phrases.length || el.icon)) add({ id: n.id, copy, name: calledOf(model, el), state: "" })
      n.children.forEach(visit)
    }
    without(() => visit(scope))
    return [...found.values()]
  }, [isOpen, tree, written, scope, model])

  const label = called ? fullName(called) : ""
  return {
    isOpen, open, component, title, label, node, piece, look, parts, outer, inner, alike, written, scope, holds, dress, mine, decider, wearing, worn, keeps, width,
    /** It is known what is meant, but not yet how that looks. */
    isReading: Boolean(node && at?.path && !written),
    /** The look of the part, with what has just been chosen. */
    slot,
    nameOf: (piece: Piece) => (written ? fullName(nameOf(piece, written)) : ""),
    /** What the page calls the part, for whoever looks for it in the code. */
    selector: (piece && written && piece.flatMap((dom) => written.wordsFor(dom) ?? []).join(" > ")) || "",
    /** The way to a part, as the state keeps it. */
    pathOf: (piece: Piece) => (ground && pathTo(piece, ground)) ?? [0],
    /** How far a change goes: `here` tells the places of what is open, and `wide` what of it is seen in others too. All of it is, where nothing tells the part from those. */
    reach: look && tree && { here: placesOf(model, tree, open), wide: look.common.size ? commonIn(look) : null, isWhole: look.only.every((property) => look.common.has(property)) },
    tryOn: (shown: Record<string, string>) => look!.tryOn(shown, spread),
    /** The change as an edit, or null where the code has no place for it. */
    editOf: (changes: Changes): EditInput | null => look && without(() => look.editOf(changes, { name: title, piece: label, id: at!.id })),
    hold,
    /** The same change in words, for Claude. */
    inWords: (changes: Changes) => inWords(changes, model),
  }
}
