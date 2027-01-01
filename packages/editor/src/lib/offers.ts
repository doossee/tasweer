// Components of the project that a page can get though they cannot do without data: those are made up, and stand in the code until somebody gives them real ones.
import { useEffect, useState } from "react"

import { findShapes, type ComponentInfo, type Insertable, type Model, type Shapes } from "@/lib/api"
import { toldApp, toldOf, type Seen } from "@/lib/asis"
import { canWrite, madeUpAll } from "@/lib/madeup"
import { firstSeen } from "@/lib/samples"

/** `shapes` are what it has to be told, null when only real data can do that, or when it is a part that is nothing by itself. */
export type Offer = Insertable & { shapes?: Shapes | null }

/** They show themselves over the page, or only hold others. */
const APART = /(Modal|Dialog|Drawer|Sheet|Popover|HoverCard|Tooltip|Toast|Toaster|Provider|Guard|Gate|Layout|Shell|Boundary|Route|Portal|Page|Screen)$/
const isReady = (model: Model, { key }: { key: string }) => model.insertable.some((one) => one.key === key)
/** Whether a component is a block that a page can get one more of, if there are data for it. */
export const canOffer = (model: Model, c: ComponentInfo) => isReady(model, c) || (c.exported && c.kind !== "single" && !APART.test(c.name))

/** What those components need that cannot stand on a page without data: all of them, or only this one. */
export async function findOffers(model: Model, only?: string): Promise<Offer[]> {
  const all = Object.values(model.components).filter((c) => (only ? c.key === only : canOffer(model, c)) && !isReady(model, c))
  if (!all.length) return []
  const { shapes, parts } = await findShapes(all.map(({ key }) => key))
  return all.map(({ key, name, system, still, usages }) => {
    const told = shapes[key]
    // One that gets data by itself would ask for something that is not there, or needs what is only around its own place.
    return { key, name, system, uses: usages.length, shapes: (system || still) && told && canWrite(told) && !parts.includes(key) ? told : null }
  })
}

/** All that can be put on a page. What needs data comes a moment later: it is looked for each time that somebody is about to choose. */
export function useOffers(model: Model, isOn: boolean): Offer[] {
  const [made, setMade] = useState<Offer[]>([])
  useEffect(() => {
    if (!isOn) return
    let isOver = false
    findOffers(model).then((offers) => isOver || setMade(offers), () => {})
    return () => void (isOver = true)
  }, [isOn])
  return [...model.insertable, ...made.filter((one) => model.components[one.key] && !isReady(model, one))]
}

const NOTHING = { icon: null, Icon: null, say: null }
/** Made-up data that a component shows something with. Null when it needs real ones. `isNative` for an app on React Native. */
export async function madeFor(doc: Document, { key, name, takesChildren }: ComponentInfo, shapes: Shapes, isNative: boolean): Promise<{ told: Seen["told"]; inside?: string } | null> {
  const means = { ...NOTHING, win: doc.defaultView as unknown as typeof globalThis, now: Date.now() }
  const needed = madeUpAll(shapes, means)
  const full = madeUpAll(Object.fromEntries(Object.entries(shapes).filter(([name, { optional: _, ...shape }]) => canWrite({ [name]: shape }))), { ...means, isFull: true })
  const words = name === "Button" ? "Кнопка" : "Текст"
  // What it can do without is given only when nothing is seen of it otherwise.
  const insides = !takesChildren ? [undefined] : shapes.children?.optional ? [undefined, words] : [words, undefined]
  const trials = [needed, full].flatMap((told) => insides.map((inside) => ({ told, inside })))
  const found = await firstSeen(doc, key, trials)
  if (found === null) return null
  const { told, inside } = found ?? trials[0]
  return { told: isNative ? toldApp(told, shapes) : toldOf(told), inside }
}
