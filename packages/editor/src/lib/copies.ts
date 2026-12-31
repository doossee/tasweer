// A copy of a component may say a part of its look itself, `AppButton(radius: 10)` or `<AppButton className="px-3">`. A change inside of the component is then seen on all the other copies only.
import { classKey, propertyOf, splitClass, tokens } from "tasweer/classes"

import type { Changes, EditInput, ElementInfo, Model, Slot, Theme } from "@/lib/api"
import { isFlutter, widgetsAt } from "@/lib/flutter"
import { acting, chainTo, changedBy, endsOf, PROPERTIES, splitKey, worksOn } from "@/lib/properties"
import { comesFrom, samplesAround } from "@/lib/tree"
import { wornBy } from "@/lib/ways"

/** What a copy says itself: by each property what has to go from its tag for it to look like the others, settings or classes. */
export type Own = Record<string, string[]>

/** The copy of its component that a block stands in on the page. */
export function copyAround({ platform, elements }: Pick<Model, "platform" | "elements">, { id, owner }: Pick<ElementInfo, "id" | "owner">, dom: Element | undefined): ElementInfo | null {
  const isCopy = (one: string) => owner !== null && one !== id && elements[one]?.component === owner
  if (!isFlutter({ platform })) {
    if (dom) for (const one of comesFrom(dom)) if (isCopy(one)) return elements[one]
    return null
  }
  let ids = dom ? widgetsAt(dom) : []
  ids = ids.slice(0, Math.max(0, ids.lastIndexOf(id)))
  for (let at = dom ?? null; at; at = at.parentElement, ids = at ? widgetsAt(at) : []) {
    const copy = ids.findLast(isCopy)
    if (copy) return elements[copy]
  }
  return null
}

/** What the copy says itself of the look of a widget in it: the names of its settings by the properties that go by them. */
export function saidBy(copy: Pick<ElementInfo, "props" | "dynamic"> | null, el: Pick<ElementInfo, "className">): Own {
  const { asks = {}, busy = [] } = el.className ?? {}
  const isSaid = (name: string) => copy !== null && (name in copy.props || copy.dynamic.includes(name))
  // Where every copy has to say it, there is no other look that it could have.
  return Object.fromEntries(Object.entries(asks).flatMap(([property, names]) => (busy.includes(property) || !names.some(isSaid) ? [] : [[property, names.filter(isSaid)]])))
}

/** The same on a site: of the classes that a copy gives to its component those that decide how the element looks now, where `there` is all that it wears. */
export function saidIn(classes: string, there: string, width: number, theme: Theme): Own {
  const all: string[] = tokens(there)
  return Object.fromEntries(
    (tokens(classes) as string[]).flatMap((cls) => {
      const { mod, util, strong } = splitClass(cls)
      const [property, key] = [propertyOf(util) as string | null, classKey(cls) as string]
      if (!property || !worksOn(mod, width, theme)) return []
      // Where the component keeps a class of its own for the same, only the page knows which of the two wins.
      if (all.some((one) => one !== cls && classKey(one) === key && splitClass(one).strong === strong)) return []
      const decides = (one: string) => {
        const at = acting(there, chainTo(one), width, theme)
        return at !== null && at.condition === mod && at.util === util
      }
      return (/^[pm][xy]?$/.test(property) ? endsOf(property) : [property]).filter(decides).map((one) => [one, [key]])
    })
  )
}
const widthAround = (dom: Element) => dom.ownerDocument?.defaultView?.innerWidth ?? 0
/** What a copy says itself of the element that it gives its classes to. A sample has nothing of that. */
export const wornFrom = (copy: ElementInfo | null, dom: Element, theme: Theme): Own =>
  !copy?.className || !theme.on || samplesAround(dom) ? {} : saidIn(wornBy(copy.className, dom, true).classes, dom.getAttribute("class") ?? "", widthAround(dom), theme)

/** Its classes are put together with some that only the code knows, and those of a copy come to it that way. */
const isOpenTo = ({ parts }: Slot) => Boolean(parts?.some((part) => typeof part !== "string" && part.includes(null)))
/** What the copy around a block says itself of how that block looks. */
export function ownOf(model: Model, el: ElementInfo, dom: Element | undefined): Own {
  if (!el.className || !dom) return {}
  if (isFlutter(model)) return el.className.asks ? saidBy(copyAround(model, el, dom), el) : {}
  return el.owner && model.components[el.owner]?.takesClass && isOpenTo(el.className) ? wornFrom(copyAround(model, el, dom), dom, model.theme) : {}
}

/** Whether the component decides nothing about a property of this copy: it is said there, all of it. */
export const isKept = (own: Own | undefined, property: string) => Boolean(own && (chainTo(property).some((one) => own[one]) || endsOf(property).every((end) => own[end])))
/** What of some changes in the component a copy does not show, because it says that itself. `was` are the classes before them. */
export function missedBy(own: Own, was: string, changes: Changes, width: number, theme: Theme): string[] {
  const about = changedBy(was, changes, theme).map(({ key }) => splitKey(key)).filter(({ condition }) => worksOn(condition, width, theme)).flatMap(({ property }) => endsOf(property).flatMap(chainTo).concat(property))
  return Object.keys(own).filter((property) => [property, ...endsOf(property)].some((one) => about.includes(one)))
}
/** Has a copy look like the others again, as far as these properties go. */
export function likeOthers(model: Pick<Model, "platform">, copy: ElementInfo, own: Own, properties: string[], dom: Element | undefined): EditInput[] {
  const said = [...new Set(properties.flatMap((property) => own[property] ?? []))]
  if (isFlutter(model)) return said.map((name) => ({ type: "prop", id: copy.id, name, value: null }))
  const { target, picked } = wornBy(copy.className!, dom, true)
  return [{ type: "class", target, picked, changes: Object.fromEntries(said.map((key) => [key, null])) }]
}

/** The names of all that a frame or its corners have in CSS. */
const PARTS: Record<string, RegExp> = { radius: /^border\w*Radius$/, borderWidth: /^border\w*Width$/, borderColor: /^border\w*Color$/ }
/** Whether a line of CSS shows one of these properties. */
export const isAbout = (properties: string[], name: string) => properties.some((property) => PARTS[property]?.test(name) ?? PROPERTIES[property]?.css?.includes(name) ?? false)
