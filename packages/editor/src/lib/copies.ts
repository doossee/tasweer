// A copy of a component may say a part of its look itself, `AppButton(radius: 10)`. A change inside of the component is then seen on all the other copies only.
import type { ElementInfo, Model } from "@/lib/api"
import { widgetsAt } from "@/lib/flutter"
import { PROPERTIES } from "@/lib/properties"

/** The copy of its component that a widget stands in on the page. */
export function copyAround({ elements }: Pick<Model, "elements">, { id, owner }: Pick<ElementInfo, "id" | "owner">, dom: Element | undefined): ElementInfo | null {
  let ids = dom ? widgetsAt(dom) : []
  ids = ids.slice(0, Math.max(0, ids.lastIndexOf(id)))
  for (let at = dom ?? null; at; at = at.parentElement, ids = at ? widgetsAt(at) : []) {
    const copy = ids.findLast((one) => owner !== null && elements[one]?.component === owner)
    if (copy) return elements[copy]
  }
  return null
}

/** What the copy says itself of the look of a widget in it: the names of its settings by the properties that go by them. */
export function saidBy(copy: Pick<ElementInfo, "props" | "dynamic"> | null, el: Pick<ElementInfo, "className">): Record<string, string[]> {
  const { asks = {}, busy = [] } = el.className ?? {}
  const isSaid = (name: string) => copy !== null && (name in copy.props || copy.dynamic.includes(name))
  // Where every copy has to say it, there is no other look that it could have.
  return Object.fromEntries(Object.entries(asks).flatMap(([property, names]) => (busy.includes(property) || !names.some(isSaid) ? [] : [[property, names.filter(isSaid)]])))
}

/** The names of all that a frame or its corners have in CSS. */
const PARTS: Record<string, RegExp> = { radius: /^border\w*Radius$/, borderWidth: /^border\w*Width$/, borderColor: /^border\w*Color$/ }
/** Whether a line of CSS shows one of these properties. */
export const isAbout = (properties: string[], name: string) => properties.some((property) => PARTS[property]?.test(name) ?? PROPERTIES[property]?.css?.includes(name) ?? false)
