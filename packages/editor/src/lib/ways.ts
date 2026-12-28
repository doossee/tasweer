// An element that its code dresses one way or another, like a tab that is on or off: which of the ways the page shows now.
import { classKey, tokens } from "tasweer/classes"

import type { Changes, Slot } from "@/lib/api"

type Ways = (string | null)[]
const isWays = (part: string | Ways): part is Ways => typeof part !== "string"
const wordsOf = (way: string | null | undefined): string[] => tokens(way ?? "")

/** A class or two of a look may be lost on the way to the page, where others win over them. */
const MOST = 0.5

function pickFrom(ways: Ways, there: Set<string>, sure: boolean): number | null {
  let best = { at: null as number | null, share: MOST, size: 0 }
  ways.forEach((way, at) => {
    const all = wordsOf(way)
    const share = all.filter((cls) => there.has(cls)).length / all.length
    if (share > best.share || (share === best.share && all.length > best.size)) best = { at, share, size: all.length }
  })
  // With none of them there it is the one without words, unless something else may be there that only the code knows.
  return best.at ?? (sure && !ways.includes(null) && ways.includes("") ? ways.indexOf("") : null)
}

/** What was read from an element, by the classes on the page and those `of` the code. `rest` are classes on the page that the code does not tell of. */
type Seen = { by: string; of: string; picked: (number | null)[]; rest: string[] }
const seen = new WeakMap<Element, Map<string, Seen>>()

/** The slot with the classes that the element wears on the page, wherever its code has them. `alien`: the page may have others too, or none of these. */
export function wornBy(slot: Slot, dom: Element | undefined, alien: boolean): Slot {
  const { parts, target } = slot
  if (!parts) return slot
  const choices = parts.filter(isWays)
  if (!dom) return { ...slot, picked: choices.map(() => null) }
  const wear = (picked: (number | null)[]) => {
    let nth = 0
    return parts.flatMap((part) => wordsOf(isWays(part) ? part[picked[nth++] ?? -1] : part))
  }
  const [by, of] = [dom.getAttribute("class") ?? "", JSON.stringify(parts)]
  const all = seen.get(dom) ?? new Map<string, Seen>()
  const before = all.get(target)
  if (before?.by !== by || before.of !== of) {
    const there = new Set<string>(tokens(by))
    const always = wordsOf(slot.classes)
    const sure = always.length ? always.filter((cls) => there.has(cls)).length >= always.length * MOST : !alien
    const picked = choices.map((ways) => pickFrom(ways, there, sure))
    const worn = wear(picked)
    const rest = [...there].filter((cls) => !worn.includes(cls))
    // The code has a change a moment before the page does. Until then the element is in the state that it was in.
    const early = before?.by === by && before.picked.length === picked.length && (worn.some((cls) => !there.has(cls)) || rest.some((cls) => !before.rest.includes(cls)))
    seen.set(dom, all.set(target, early ? { ...before, of } : { by, of, picked, rest }))
  }
  const { picked, rest } = all.get(target)!
  return { ...slot, classes: wear(picked).join(" "), picked, ...(!alien && rest.length > 0 && { coded: rest.join(" ") }) }
}

const says = (classes: string, property: string) => wordsOf(classes).some((cls) => classKey(cls) === `/${property}`)
/** The page has it from somewhere else in the code, so a class in this slot may not be seen. */
export const isElsewhere = ({ classes, coded = "" }: Slot, property: string) => says(coded, property) && !says(classes, property)

/** Properties that are not the same in all the ways. */
export function variesIn({ parts }: Slot): string[] {
  const keys = (parts ?? []).filter(isWays).flatMap((ways) => {
    const all = ways.filter((way) => way !== null).map((way) => new Map(wordsOf(way).map((cls): [string | null, string] => [classKey(cls), cls])))
    return all.flatMap((one) => [...one].flatMap(([key, cls]) => (key && all.some((other) => other.get(key) !== cls) ? key : [])))
  })
  return [...new Set(keys.map((key) => key.split("/").at(-1)!))]
}

/** A change that goes to all the states, while the one on the page could have it alone. */
export function isForAll(slot: Slot, changes: Changes) {
  const isKnown = (slot.parts ?? []).filter(isWays).some((ways, i) => !ways.includes(null) && (slot.picked?.[i] ?? null) !== null)
  const varied = variesIn(slot)
  return isKnown && !Object.keys(changes).some((key) => varied.includes(key.split("/").at(-1)!))
}
