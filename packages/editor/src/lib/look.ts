// The look of a block without its place on the page: taken from one, given to others.
import { classKey, propertyOf, splitClass, tokens } from "tasweer/classes"

import type { Changes, EditInput, ElementInfo, Model } from "@/lib/api"
import { slotOf } from "@/lib/kinds"
import { PROPERTIES } from "@/lib/properties"
import { isComponent, nameOf } from "@/lib/words"

export type Taken = { name: string; component: string | null; classes: string; /** Variants of a component. */ props: Record<string, string> }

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

export const takeLook = (model: Model, el: ElementInfo, dom: Element | undefined): Taken => ({
  name: nameOf(model, el),
  component: isComponent(model, el) ? el.component : null,
  classes: slotOf(model, el, dom)?.classes ?? "",
  props: variantsOf(model, el),
})

/** The edits that make an element look like the one the look was taken from, or the reason why it cannot be done. */
export function giveLook(model: Model, taken: Taken, el: ElementInfo, dom: Element | undefined): EditInput[] | string {
  const component = isComponent(model, el) ? el.component : null
  if (component !== taken.component) return component ? `Вид ${nameOf(model, el)} задан внутри него, чужой вид ему не дать` : `Вид ${taken.name} можно дать только другому ${taken.name}`
  const slot = slotOf(model, el, dom)
  if (!slot && !component) return `Вид «${nameOf(model, el)}» собирается в коде, здесь его не изменить`
  const cva = component ? model.components[component].cva : null
  const now = variantsOf(model, el)
  const props = Object.entries(taken.props).filter(([name, value]) => name in now && now[name] !== value)
  const changes = slot ? changesTo(slot.classes, taken.classes) : {}
  return [
    ...props.map(([name, value]): EditInput => ({ type: "prop", id: el.id, name, value: value === cva?.defaults[name] && !cva.required?.includes(name) ? null : value })),
    ...(slot && Object.keys(changes).length ? [{ type: "class", target: slot.target, picked: slot.picked, changes } satisfies EditInput] : []),
  ]
}
