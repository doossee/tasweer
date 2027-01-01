// The look of a block without its place on the page: taken from one, given to others.
import { classKey, propertyOf, splitClass, tokens } from "tasweer/classes"

import type { Changes, EditInput, ElementInfo, Model } from "@/lib/api"
import { slotOf } from "@/lib/kinds"
import type { Lines } from "@/lib/lines"
import { blockAt, domsIn, lookAt, togetherOf } from "@/lib/own"
import { without } from "@/lib/preview"
import { conditionLabel, listOf, PROPERTIES } from "@/lib/properties"
import type { Tree } from "@/lib/tree"
import { variantEdit } from "@/lib/variants"
import { isComponent, nameOf } from "@/lib/words"
import type { Written } from "@/lib/written"

export type Taken = { name: string; component: string | null; classes: string; /** Variants of a component. */ props: Record<string, string>; /** What stylesheets say, on a site where no classes do. */ lines?: Lines }

const inGroups = (...groups: string[]) => Object.keys(PROPERTIES).filter((p) => groups.includes(PROPERTIES[p].group))
/** Given as a whole: what the first one does not have, the others lose. Which part of a picture is seen is up to the picture. */
const OWN = [...inGroups("text", "look").filter((p) => p !== "fitAt" && p !== "bgAt"), "p", "px", "py", "pt", "pr", "pb", "pl"]
/** How the blocks in a box stand. It only suits a box of the same kind. */
const INSIDE = inGroups("inside")

const boxOf = (classes: string) => (tokens(classes) as string[]).find((cls) => /^(inline-)?(flex|grid)$/.test(cls))?.replace("inline-", "")

function changesTo(classes: string, from: string): Changes {
  const list = boxOf(from) && boxOf(from) === boxOf(classes) ? [...OWN, ...INSIDE] : OWN
  const kept = (all: string) => new Map((tokens(all) as string[]).filter((cls) => list.includes(propertyOf(splitClass(cls).util) ?? "")).map((cls) => [classKey(cls)!, cls]))
  const [was, next] = [kept(classes), kept(from)]
  return Object.fromEntries([...[...was.keys()].filter((key) => !next.has(key)).map((key) => [key, null]), ...[...next].filter(([key, cls]) => was.get(key) !== cls)])
}

const variantsOf = (model: Model, el: ElementInfo) => {
  const cva = isComponent(model, el) ? model.components[el.component!].cva : null
  return Object.fromEntries(Object.keys(cva?.groups ?? {}).filter((g) => !el.dynamic.includes(g)).map((g) => [g, String(el.props[g] ?? cva!.defaults[g])]))
}

/** Where the page has its look from, on a site that no classes stand for it on. */
type Site = { tree: Tree | undefined; written: Written | null }
/** Null for a block that the code dresses in some way of its own. */
export function takeLook(model: Model, el: ElementInfo, dom: Element | undefined, { tree, written }: Site): Taken | null {
  const component = isComponent(model, el) ? el.component : null
  const taken = { name: nameOf(model, el), component, classes: slotOf(model, el, dom)?.classes ?? "", props: variantsOf(model, el) }
  if (!model.theme.mute || component) return taken
  const block = written && blockAt(model, tree, written, el.id, dom)
  return block ? without(() => { const own = lookAt(written, model, block, domsIn(tree)); return { ...taken, classes: own.words(), lines: own.lines() } }) : null
}

/** The edits that make an element look like the one the look was taken from, or the reason why it cannot be done. */
function giveLook(model: Model, taken: Taken, el: ElementInfo, dom: Element | undefined): EditInput[] | string {
  const component = isComponent(model, el) ? el.component : null
  if (component !== taken.component) return component ? `Вид ${nameOf(model, el)} задан внутри него, чужой вид ему не дать` : `Вид ${taken.name} можно дать только другому ${taken.name}`
  const slot = slotOf(model, el, dom)
  if (!slot && !component) return `Вид «${nameOf(model, el)}» собирается в коде, здесь его не изменить`
  const cva = component ? model.components[component].cva : null
  const now = variantsOf(model, el)
  const props = Object.entries(taken.props).filter(([name, value]) => name in now && now[name] !== value)
  const changes = slot ? changesTo(slot.classes, taken.classes) : {}
  return [
    ...props.map(([name, value]) => variantEdit(cva!, el.id, name, value)),
    ...(slot && Object.keys(changes).length ? [{ type: "class", target: slot.target, picked: slot.picked, changes } satisfies EditInput] : []),
  ]
}

/** The same for all that is selected. `refused` is what the person has to know when it does not do for all of it. */
export function giveLooks(model: Model, taken: Taken, picks: { id: string; dom: Element | undefined }[], { tree, written }: Site): { edits: EditInput[]; refused: string | null } {
  const { lines } = taken
  const given = picks.map(({ id, dom }) => {
    const el = model.elements[id]
    const block = lines && !isComponent(model, el) ? blockAt(model, tree, written, id, dom) : null
    return block ?? giveLook(model, taken, el, dom)
  })
  const edits = given.flatMap((one) => (Array.isArray(one) ? one : []))
  const blocks = [...new Map(given.flatMap((one) => (typeof one === "object" && "doms" in one ? [[one.el.id, one] as const] : []))).values()]
  const told = lines && written ? without(() => blocks.map((block) => ({ el: block.el, ...lookAt(written, model, block, domsIn(tree), blocks).takeOn(lines, taken.classes) }))) : []
  const edit = togetherOf(told.map(({ el, changes }) => ({ type: "piece", name: nameOf(model, el), piece: "", id: el.id, changes })))
  const left = told.flatMap(({ missed }) => missed)
  const missed = [...new Set(left.map(({ state }) => state))].map((state) => `${listOf(left.flatMap((one) => (one.state === state ? [one.property] : [])), {})} ${conditionLabel(state, model.theme)}`.trim())
  const why = given.find((one) => typeof one === "string")
  return { edits: [...edits, ...(edit ? [edit] : [])], refused: why ?? (missed.length ? `Не перенеслось: ${missed.join(", ")}. Это задаёт код самого блока` : null) }
}
