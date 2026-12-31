// A component that dresses itself by classes: what all of its copies have, and what each of its variants adds to that.
import { tokens } from "tasweer/classes"

import type { ComponentInfo, ElementInfo, Model, Slot, Theme } from "@/lib/api"
import { isKept, wornFrom } from "@/lib/copies"
import { acting } from "@/lib/properties"
import { decides, sidesOf } from "@/lib/sides"
import { toldAt, type Tree } from "@/lib/tree"

export type Variants = Record<string, string>

/** How much of what a slot says is on an element. */
function shareOf(slot: Slot | null, dom: Element) {
  const all: string[] = tokens(slot?.classes ?? "")
  return all.length ? all.filter((cls) => dom.classList.contains(cls)).length / all.length : 0
}

/** The look of the sample that something is in, where it is in one. */
export function lookIn(dom: Element | null | undefined): Variants | null {
  const cell = dom?.closest?.<HTMLElement>("[data-samples] [data-look]")
  return cell ? JSON.parse(cell.dataset.look!) : null
}

/** The variants that a copy is in. Where its tag has code instead of a name, the page tells which one it is. */
export function variantsOn({ cva }: ComponentInfo, el: ElementInfo | undefined, dom: Element | undefined): Variants {
  const sample = lookIn(dom)
  return Object.fromEntries(
    Object.entries(cva?.groups ?? {}).map(([group, values]) => {
      const told = sample ? sample[group] : el?.props[group]
      const usual = cva!.defaults[group]
      if (told !== undefined && told !== null) return [group, String(told)]
      if (!dom || sample || !el?.dynamic.includes(group)) return [group, usual]
      const names = Object.keys(values)
      const best = Math.max(...names.map((name) => shareOf(values[name], dom)))
      return [group, [usual, ...names].find((name) => shareOf(values[name] ?? null, dom) === best) ?? usual]
    })
  )
}

/** All that dresses a copy, and the first one wins: a later variant over an earlier, and any of them over what is common. */
export const slotsFor = ({ cva, slot }: ComponentInfo, look: Variants): Slot[] =>
  [...Object.entries(cva?.groups ?? {}).map(([group, values]) => values[look[group]] ?? null).reverse(), cva?.base ?? slot].filter((one): one is Slot => one !== null)

function says({ classes }: Slot, property: string, width: number, theme: Theme) {
  const sides = sidesOf(property)
  const find = (properties: string[]) => acting(classes, properties, width, theme)
  return Boolean(sides ? decides(sides, find) : find([property]))
}
/** The one that decides a property. What none of them says anything about is common to all copies. */
export const slotFor = (slots: Slot[], property: string, width: number, theme: Theme): Slot | undefined => slots.find((slot) => says(slot, property, width, theme)) ?? slots.at(-1)

/** The elements on the page that a property of a slot is seen on: a copy may say it itself, or be in another variant that does. */
export function wearers(model: Model, tree: Tree, component: ComponentInfo, slot: Slot, property: string, width: number): Element[] {
  return tree.all.flatMap((node) => {
    const el = model.elements[node.id]
    if (el?.component !== component.key || node.of) return []
    const [dom] = node.doms
    if (dom && isKept(wornFrom(el, dom, model.theme), property)) return []
    const all = slotsFor(component, variantsOn(component, toldAt(model, node), dom))
    const at = all.findIndex((one) => one.target === slot.target)
    return at >= 0 && !all.slice(0, at).some((one) => says(one, property, width, model.theme)) ? node.doms : []
  })
}
