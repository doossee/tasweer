// The look of a block without its place on the page: taken from one, given to others.
import { classKey, propertyOf, splitClass, tokens } from "tasweer/classes"

import type { Changes, EditInput, ElementInfo, Model, Slot } from "@/lib/api"
import { slotOf } from "@/lib/kinds"
import type { Lines } from "@/lib/lines"
import { propName } from "@/lib/names"
import { nativeMade } from "@/lib/native"
import { blockAt, domsIn, lookAt, togetherOf, type Block, type Own, type ToldHere } from "@/lib/own"
import { without } from "@/lib/preview"
import { conditionLabel, listOf, PROPERTIES } from "@/lib/properties"
import type { Tree } from "@/lib/tree"
import { variantEdit } from "@/lib/variants"
import { isComponent, lowered, nameOf } from "@/lib/words"
import type { Written } from "@/lib/written"

export type Taken = {
  name: string
  component: string | null
  classes: string
  /** It is a box that lays out what is in it, in an app on React Native. */
  lays?: true
  /** Variants of a component. */
  props: Record<string, string | number | null>
  /** What stylesheets say, on a site where no classes do. */
  lines?: Lines
  /** What the tag of a component says itself in an app on React Native, next to its settings. `worked` are those of them that only the code knows. */
  own?: ToldHere & { worked: string[] }
}

const inGroups = (...groups: string[]) => Object.keys(PROPERTIES).filter((p) => groups.includes(PROPERTIES[p].group))
/** Given as a whole: what the first one does not have, the others lose. Which part of a picture is seen is up to the picture. */
const OWN = [...inGroups("text", "look").filter((p) => p !== "fitAt" && p !== "bgAt"), "p", "px", "py", "pt", "pr", "pb", "pl"]
/** How the blocks in a box stand. It only suits a box of the same kind. */
const INSIDE = inGroups("inside")

const boxOf = (classes: string) => (tokens(classes) as string[]).find((cls) => /^(inline-)?(flex|grid)$/.test(cls))?.replace("inline-", "")

function changesTo({ classes, never = [] }: Slot, from: string, isAlike: boolean): Changes {
  const list = isAlike || (boxOf(from) && boxOf(from) === boxOf(classes)) ? [...OWN, ...INSIDE.filter((property) => !never.includes(property))] : OWN
  const kept = (all: string) => new Map((tokens(all) as string[]).filter((cls) => list.includes(propertyOf(splitClass(cls).util) ?? "")).map((cls) => [classKey(cls)!, cls]))
  const [was, next] = [kept(classes), kept(from)]
  return Object.fromEntries([...[...was.keys()].filter((key) => !next.has(key)).map((key) => [key, null]), ...[...next].filter(([key, cls]) => was.get(key) !== cls)])
}

const variantsOf = (model: Model, el: ElementInfo) => {
  const cva = isComponent(model, el) ? model.components[el.component!].cva : null
  return Object.fromEntries(Object.keys(cva?.groups ?? {}).filter((g) => !el.dynamic.includes(g)).map((g) => [g, String(el.props[g] ?? cva!.defaults[g])]))
}

/** In an app on React Native the looks of a component are settings that its type names, `type="title"`, and every tag may have a style besides. */
const choicesOf = (model: Model, el: ElementInfo) => (model.components[el.component ?? ""]?.props ?? []).filter(({ kind }) => kind === "choice")
const settingsIn = (model: Model, el: ElementInfo): Taken["props"] =>
  Object.fromEntries(choicesOf(model, el).filter(({ name }) => !el.dynamic.includes(name)).map(({ name, fallback }) => [name, (el.props[name] as string) ?? fallback ?? null]))
/** Those of them that the code works out, and nobody can tell here what they are. */
const workedIn = (model: Model, el: ElementInfo) => choicesOf(model, el).flatMap(({ name }) => (el.dynamic.includes(name) ? [name] : []))

/** Where the page has its look from, on a site that no classes stand for it on. */
type Site = { tree: Tree | undefined; written: Written | null }
/** Null for a block that the code dresses in some way of its own. */
export function takeLook(model: Model, el: ElementInfo, dom: Element | undefined, { tree, written }: Site): Taken | null {
  const component = isComponent(model, el) ? el.component : null
  const taken = { name: nameOf(model, el), component, classes: slotOf(model, el, dom)?.classes ?? "", ...(el.lays && { lays: el.lays }), props: variantsOf(model, el) }
  const isNative = Boolean(model.theme.native)
  if (!model.theme.mute || (component && !isNative)) return taken
  const its = written && blockAt(model, tree, written, el.id, dom)
  const inside = !its && written?.native && component ? nativeMade(model, written.native, el, dom) : null
  const block = inside ? blockAt(model, tree, written, inside.id, dom) : its
  return block && without(() => {
    const own = lookAt(written!, model, block, domsIn(tree))
    return { ...taken, classes: own.words(), lines: own.lines(), ...(isNative && component && (!its || its.el === el) && { props: settingsIn(model, el), own: { ...(its ? own.toldHere!() : { lines: {}, isApart: false }), worked: workedIn(model, el) } }) }
  })
}

/** The edits that make an element look like the one the look was taken from, or the reason why it cannot be done. */
function giveLook(model: Model, taken: Taken, el: ElementInfo, dom: Element | undefined): EditInput[] | string {
  const component = isComponent(model, el) ? el.component : null
  if (component !== taken.component) return component ? `Вид ${nameOf(model, el)} задан внутри него, чужой вид ему не дать` : `Вид ${taken.name} можно дать только другому ${taken.name}`
  if (component && taken.own) return settingEdits(model, taken, el)
  const slot = slotOf(model, el, dom)
  if (!slot && !component) return `Вид «${nameOf(model, el)}» собирается в коде, здесь его не изменить`
  const cva = component ? model.components[component].cva : null
  const now = variantsOf(model, el)
  const props = Object.entries(taken.props).filter(([name, value]) => name in now && now[name] !== value)
  const changes = slot ? changesTo(slot, taken.classes, Boolean(taken.lays && el.lays)) : {}
  return [
    ...props.map(([name, value]) => variantEdit(cva!, el.id, name, String(value))),
    ...(slot && Object.keys(changes).length ? [{ type: "class", target: slot.target, picked: slot.picked, changes } satisfies EditInput] : []),
  ]
}

/** The settings that a copy of a component on React Native gets from another one. */
function settingEdits(model: Model, taken: Taken, el: ElementInfo): EditInput[] {
  const now = settingsIn(model, el)
  const usual = new Map(model.components[el.component!].props.map(({ name, fallback }) => [name, fallback]))
  return Object.entries(taken.props).flatMap(([name, value]) => (name in now && now[name] !== value ? [{ type: "prop", id: el.id, name, value: value === usual.get(name) ? null : value }] : []))
}

/** All that it gets: its settings, and what its tag says. */
function giveSame(model: Model, taken: Taken, { el }: Block, own: Own): { edits: EditInput[]; missed: string[] } {
  const settings = settingEdits(model, taken, el)
  const { changes, missed } = own.likeCopy!(taken.own!, taken.lines!, taken.classes, settings.length > 0)
  return {
    edits: [...settings, ...(Object.keys(changes).length ? [{ type: "piece" as const, name: nameOf(model, el), piece: "", id: el.id, changes }] : [])],
    missed: missed.map(({ property }) => property),
  }
}

/** The same for all that is selected. `refused` is what the person has to know when it does not do for all of it. */
export function giveLooks(model: Model, taken: Taken, picks: { id: string; dom: Element | undefined }[], { tree, written }: Site): { edits: EditInput[]; refused: string | null } {
  const { lines } = taken
  const isSame = (el: ElementInfo) => taken.own !== undefined && el.component === taken.component
  const given = picks.map(({ id, dom }) => {
    const el = model.elements[id]
    const block = lines && (model.theme.native || !isComponent(model, el)) ? (blockAt(model, tree, written, id, dom) ?? (isSame(el) && taken.own!.isApart && dom ? { el, dom: dom as HTMLElement, doms: tree?.byId.get(id)?.flatMap(({ doms }) => doms) ?? [dom] } : null)) : null
    return block ?? giveLook(model, taken, el, dom)
  })
  const edits = given.flatMap((one) => (Array.isArray(one) ? one : []))
  const all = [...new Map(given.flatMap((one) => (typeof one === "object" && "doms" in one ? [[one.el.id, one] as const] : []))).values()]
  const same = written ? without(() => all.filter(({ el }) => isSame(el)).map((block) => giveSame(model, taken, block, lookAt(written, model, block, domsIn(tree))))) : []
  const blocks = all.filter(({ el }) => !isSame(el))
  const told = lines && written ? without(() => blocks.map((block) => ({ el: block.el, ...lookAt(written, model, block, domsIn(tree), blocks).takeOn(lines, taken.classes) }))) : []
  const edit = togetherOf([...same.flatMap(({ edits }) => edits.flatMap((one) => (one.type === "piece" ? [one] : []))), ...told.map(({ el, changes }) => ({ type: "piece" as const, name: nameOf(model, el), piece: "", id: el.id, changes }))])
  edits.push(...same.flatMap(({ edits }) => edits.filter(({ type }) => type !== "piece")))
  const left = [...same.flatMap(({ missed }) => missed.map((property) => ({ state: "", property }))), ...told.flatMap(({ missed }) => missed)]
  // A setting that the code works out for one of two copies stays what it is.
  const stuck = [...new Set(picks.map(({ id }) => model.elements[id]).filter(isSame).flatMap((el) => [...taken.own!.worked, ...workedIn(model, el)]))].map((name) => lowered(propName(name)))
  const missed = [...stuck, ...[...new Set(left.map(({ state }) => state))].map((state) => `${listOf(left.flatMap((one) => (one.state === state ? [one.property] : [])), {})} ${conditionLabel(state, model.theme)}`.trim())]
  const why = given.find((one) => typeof one === "string")
  return { edits: [...edits, ...(edit ? [edit] : [])], refused: why ?? (missed.length ? `Не перенеслось: ${missed.join(", ")}. Это задаёт код самого блока` : null) }
}
