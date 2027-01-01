// One place of a component that is to look different from all the others: what it takes to change only that one.
import type { ComponentInfo, ElementInfo, Model } from "@/lib/api"
import { capital } from "@/lib/called"
import { hasFrame } from "@/lib/colors"
import { isFlutter } from "@/lib/flutter"
import { slotOf } from "@/lib/kinds"
import { chainOf, isInFrame, lookOf, speaks, type Tree, type TreeNode } from "@/lib/tree"
import { places, timesSeen } from "@/lib/words"

export const HERE = "только в этом месте"
export const ALONE = "Меняется только это место, а остальные останутся как есть"
export const SHARED = "Открыть общий вид: он меняется сразу везде, где нет своего"

export const SITEWIDE = "вид меняется на всём сайте"
/** Some of the look comes from a rule or a theme that is there for all of the site, and the rest is only about what is open. */
export const PARTLY = "часть вида меняется на всём сайте"

/** The places that show a component as it is for all. Those with a look of their own are not among them, unless there are no others. */
export function sharing(model: Model, { usages }: Pick<ComponentInfo, "usages">): string[] {
  const all = usages.filter((id) => !model.elements[id]?.mark)
  return all.length ? all : usages
}

/** Where something is seen that is changed in the code of a component: in this place alone, or wherever the component stands. */
export function reachIn(model: Model, key: string | null, uses = timesSeen(model, key)): string {
  return uses > 1 ? `изменится в ${places(uses)}` : HERE
}
/** The same as a sentence of its own. `wide` is what of the look changes on all of the site. */
export function sayReach(reach: string, wide: string | null = null): string {
  const said = capital(reach === HERE ? `изменится ${HERE}` : reach)
  return wide && reach !== SITEWIDE ? `${said}, но ${wide} сразу у всех таких частей на сайте` : said
}

/**
 * Whether there is anything to tell apart: it stands in other places too. A copy is made beside it in its file, and only a file of React or of an app can hold both.
 * Where no classes of Tailwind say how a site looks, a copy would go by the same rules as before, and the panel tells its blocks apart by themselves.
 */
export function canDetach(model: Model, key: string | null | undefined): boolean {
  const component = model.components[key ?? ""]
  return Boolean(component) && component.usages.length > 1 && (isFlutter(model) || (/\.(jsx?|tsx)$/.test(component.file) && !model.theme.mute))
}

/** The same for a block of a library that stands on the page by itself: its tag can be given a class. */
export const canMark = (model: Model, { file, tag }: Pick<ElementInfo, "file" | "tag">) => /^[A-Z]/.test(tag) && /\.(jsx?|tsx)$/.test(file) && !isFlutter(model)

/** Whether a copy can look different with no component of its own: it wears what its place gives it, and that is on what is seen of it. */
export function isWorn(model: Model, id: string, dom: Element | undefined): boolean {
  const el = model.elements[id]
  return Boolean(dom && el?.component && model.components[el.component]?.takesClass && slotOf(model, el, dom) && (hasFrame(lookOf(dom)) || speaks(dom)))
}

/** So many components at most get a copy for the sake of one place. */
const DEEP = 4

/**
 * What leads to the component `key` that a part of the page belongs to: a block of the code, and then in each component that the one before shows, the next one.
 * It begins at a block that is seen nowhere else, in the component `within`, or in the frame that all pages have.
 */
export function wayTo(model: Model, tree: Tree, node: TreeNode, key: string, within: string | null = null): string[] {
  const chain = chainOf(node)
  const way: string[] = []
  let goal: string | null = key
  let from = 0
  for (let n = 0; goal && n < DEEP; n++) {
    const found = nearest(model, chain, goal, from)
    if (!found) break
    way.unshift(...found.ids)
    from = found.at + 1
    goal = model.elements[chain[found.at].id].owner
    if (goal === within || timesSeen(model, goal) < 2 || isInFrame(model, tree, chain[found.at])) break
  }
  return way
}

/** The nearest copy of a component around a part of the page. One that is all of another component, told all that that one knows, is on the page only as the copy of that. */
function nearest(model: Model, chain: TreeNode[], goal: string, from: number): { at: number; ids: string[] } | null {
  for (let at = from; at < chain.length; at++) {
    const ids = [chain[at].id]
    for (let key = model.elements[chain[at].id]?.component; key && ids.length <= DEEP; ) {
      if (key === goal) return { at, ids }
      const { hands } = model.components[key] ?? {}
      if (!hands || !model.elements[hands]) break
      ids.push(hands)
      key = model.elements[hands].component
    }
  }
  return null
}
