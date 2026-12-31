// A block that stands in something closed: the window is opened for the one who looks for it, by the press that the code has for that.
import { findOpeners, type Model, type Opener } from './api'
import { fiberOf, toldFrom, type Tree } from './tree'

/** So many components may stand between a block and what is there of the page. */
const DEEP = 8

const isSeen = (dom: Element) => dom.getClientRects().length > 0
export const isShown = (tree: Tree | undefined, id: string) => Boolean(tree?.byId.get(id)?.some(({ doms }) => doms.length))

/** Where to begin to look for some blocks that are not there: those that the page itself keeps back, as near to them as it can be. */
export function heldBack(model: Model, tree: Tree, ids: string[]): string[] {
  const there = new Set(tree.all.flatMap(({ id }) => [model.elements[id]?.owner, model.elements[id]?.component]))
  /** The component that a block is in. One that a function of the file makes, a cell of a table, may be in any that the file has. */
  const around = (id: string) => {
    const { owner, file } = model.elements[id] ?? {}
    return owner ? [owner] : Object.values(model.components).filter((c) => c.file === file).map((c) => c.key)
  }
  const met = new Set<string>()
  let next = ids
  for (let i = 0; i < DEEP && next.length; i++) {
    const held = next.filter((id) => around(id).some((key) => there.has(key)))
    if (held.length) return held
    for (const id of next) met.add(id)
    next = [...new Set(next.flatMap(around).flatMap((key) => model.components[key]?.usages ?? []))].filter((id) => !met.has(id))
  }
  return []
}

/** The blocks to begin with for a component: the copies of it, and what it starts with where it is there and shows nothing. */
export const startsOf = (model: Model, key: string) => [...Object.values(model.elements).filter((el) => el.owner === key && !el.parent).map((el) => el.id), ...model.components[key].usages]

/** The presses that bring one of these blocks to the page, those first that open the outermost thing. */
export async function openersFor(model: Model, tree: Tree, ids: string[]): Promise<{ openers: Opener[]; closed: boolean }> {
  const seen = [...tree.byId.keys()].filter((id) => isShown(tree, id) && model.elements[id]?.dynamic.some((name) => /^on[A-Z]/.test(name)))
  const held = heldBack(model, tree, ids).slice(0, DEEP)
  const found = await Promise.all(held.map((id) => findOpeners({ id, seen })))
  return { openers: found.flatMap(({ openers }) => openers), closed: !held.length || found.some(({ closed }) => closed) }
}

type Handler = (...args: unknown[]) => void
const eventOn = (dom: Element) => ({ target: dom, currentTarget: dom, nativeEvent: {}, preventDefault() {}, stopPropagation() {}, persist() {} })

/** A row of a list that can be pressed. A button in it is something else. */
function rowIn(dom: Element): [Element, Handler] | null {
  for (const row of [dom, ...dom.querySelectorAll('tbody tr, [role=row], [role=listitem], li, article')]) {
    const { onClick } = fiberOf(row)?.memoizedProps ?? {}
    if (row.matches('tr, [role=row], [role=listitem], li, article') && typeof onClick === 'function' && isSeen(row)) return [row, onClick as Handler]
  }
  return null
}

/** Makes such a press. False where there is nothing to press now. */
export function press(tree: Tree, { id, name, args = [{}], given }: Opener): boolean {
  for (const { doms } of tree.byId.get(id) ?? []) {
    const dom = doms.find(isSeen)
    if (!dom) continue
    const row = given ? rowIn(dom) : null
    if (row) row[1](eventOn(row[0]))
    if (row) return true
    for (const told of given ? [] : toldFrom(dom)) {
      if (told['data-tsv'] !== id || typeof told[name] !== 'function') continue
      if (told.disabled) break
      ;(told[name] as Handler)(...args.map((arg) => (arg && typeof arg === 'object' ? { ...eventOn(dom), ...arg } : arg)))
      return true
    }
  }
  return false
}
