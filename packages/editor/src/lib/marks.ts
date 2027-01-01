// A framework that keeps nothing of its page to read, such as Svelte or Astro, leaves marks on it instead: each element carries its id, and
// around what a component has drawn stand two comments. They are read into the same shape as the tree of React. In Angular a component stands in
// its own tag, and that one carries the mark.
import type { ElementInfo, Model } from './api'
import type { Fiber } from './tree'
import { vueRootIn } from './vue'

const [HOST, OTHER] = [5, 0]
const ID = 'data-tsv'
const [OPEN, CLOSE] = [/^tsv:(\S+)(?: (\S+))?$/, '/tsv']

/** The fibers of a page as it was read the last time, by its elements. */
const known = new WeakMap<Node, Fiber>()

const made = (parent: Fiber | null, type: unknown, tag: number, node: Node, props: Record<string, unknown>): Fiber =>
  ({ tag, key: null, type, elementType: type, memoizedProps: props, stateNode: node, return: parent, child: null, sibling: null, _debugOwner: null })
const idOf = (fiber: Fiber) => fiber.memoizedProps?.[ID] as string | undefined

/** Where a page of Astro has a component of another framework, and where that one has a piece of the page. They only hold what is in them. */
export const isDoorway = (node: unknown) => /^astro-(island|slot|static-slot)$/.test((node as Element | null)?.localName ?? '')
/** What stands on a page and is never seen there. A framework may put that beside what it draws. */
const UNSEEN = /^(script|style|link|meta|template|noscript)$/
/** What React has made in an element, or right in this document. */
export function reactIn(at: Node): Fiber | null {
  const key = Object.keys(at).find((k) => k.startsWith('__reactContainer$'))
  return key ? (at as unknown as Record<string, { stateNode: { current: Fiber } }>)[key].stateNode.current.child : null
}

/** Says which block of the code is the look of a component at its own tag, for the tag that stands on the page. */
type HostOf = (dom: Element, id: string | undefined) => string | undefined
type Known = Partial<Pick<Model, 'elements' | 'components'>>
type Component = { constructor: { ɵcmp?: { debugInfo?: { className: string; filePath?: string } } } }

/** A page of the router or a window has no tag in the code that would say what it is. Angular knows it by its class. */
function hostsOf({ elements = {}, components = {} }: Known): HostOf | undefined {
  const hosts = Object.values(components).flatMap(({ name, host }) => (host ? [[`${host.replace(/:\d+:\d+$/, '')}#${name}`, host] as const] : []))
  if (!hosts.length) return undefined
  const byClass = new Map(hosts)
  return (dom, id) => {
    if (id) return components[elements[id]?.component ?? '']?.host
    if (!dom.localName.includes('-')) return undefined
    const { ng } = dom.ownerDocument.defaultView as unknown as { ng?: { getComponent?(dom: Element): Component | null } }
    const said = ng?.getComponent?.(dom)?.constructor.ɵcmp?.debugInfo
    return said && byClass.get(`${said.filePath}#${said.className}`)
  }
}

/** All that stands in a node, with what a component has drawn under the component. */
function readIn(dom: Node, parent: Fiber | null, hostOf?: HostOf): Fiber[] {
  const top: Fiber[] = []
  const last = new Map<Fiber | null, Fiber>()
  const open: Fiber[] = []
  const add = (fiber: Fiber) => {
    const holder = open.at(-1) ?? null
    const before = last.get(holder)
    if (before) before.sibling = fiber
    else if (holder) holder.child = fiber
    if (!holder) top.push(fiber)
    last.set(holder, fiber)
    return fiber
  }
  for (const node of dom.childNodes) {
    const around = open.at(-1) ?? parent
    if (node.nodeType === Node.COMMENT_NODE) {
      const said = (node as Comment).data
      const [, id, name] = said.match(OPEN) ?? []
      if (id) open.push(add(made(around, { name }, OTHER, node, { [ID]: decodeURIComponent(id) })))
      else if (said === CLOSE) open.pop()
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const { localName, attributes } = node as Element
      if (UNSEEN.test(localName)) continue
      const props = Object.fromEntries([...attributes].map(({ name, value }) => [name, value]))
      // A component of Vue hands its id on to its root, under a name of its own. The nearest one comes first.
      const makers = Object.keys(props).filter((name) => name.startsWith(`${ID}-`)).reverse()
      let holder = around
      const hold = (fiber: Fiber) => {
        if (holder === around) add(fiber)
        else holder!.child = fiber
        return (holder = fiber)
      }
      for (const name of makers) hold(made(holder, {}, OTHER, node, { [ID]: props[name] }))
      const host = hostOf?.(node as Element, props[ID])
      if (host) {
        if (props[ID]) hold(made(holder, {}, OTHER, node, { [ID]: props[ID] }))
        props[ID] = host
      }
      const fiber = hold(made(holder, localName, isDoorway(node) ? OTHER : HOST, node, props))
      known.set(node, fiber)
      if (localName !== 'head' && !isDoorway(node)) fiber.child = readIn(node, fiber, hostOf)[0] ?? null
    }
  }
  return top
}

/** What stands behind such a doorway. The framework of a component knows that best, once it is there, and nothing of what the page has given to it. */
export function beyond(doorway: Fiber): Fiber | null {
  if (!isDoorway(doorway.stateNode)) return null
  const dom = doorway.stateNode as Element
  return (dom.localName === 'astro-island' ? (reactIn(dom) ?? vueRootIn(dom, doorway)) : null) ?? readIn(dom, doorway)[0] ?? null
}

function* siblingsOf(first: Fiber | null) {
  for (let fiber = first; fiber; fiber = fiber.sibling) yield fiber
}
function* all(first: Fiber | null): Generator<Fiber> {
  for (const fiber of siblingsOf(first)) {
    yield fiber
    yield* all(fiber.child)
  }
}
const isIn = (fiber: Fiber | null, outer: Fiber): boolean => fiber === outer || Boolean(fiber && isIn(fiber.return, outer))
const hasElements = (fiber: Fiber) => [...all(fiber.child)].some(({ tag }) => tag === HOST)
function* around(fiber: Fiber) {
  for (let at = fiber.return; at; at = at.return) yield at
}
/** Whether what opens a part of the page says that it is open. What stands the nearest to that part is its own. */
function isOpened(fiber: Fiber) {
  for (const outer of around(fiber)) {
    const said = [...all(outer.child)].flatMap(({ memoizedProps }) => memoizedProps?.['aria-expanded'] ?? [])
    if (said.length) return said.includes('true')
  }
  return false
}

/**
 * Windows and menus stand at the end of the page, away from the code that shows them. The code knows what each of their blocks stands in,
 * and that is where they go.
 */
function bringBack(first: Fiber, elements: Record<string, ElementInfo>) {
  const marked = [...all(first)].filter(idOf)
  const alone = marked.filter((fiber) => ![...around(fiber)].some(idOf))
  /** What may stand around a block, by what the code says of that. */
  const holders = new Map<string, Fiber[]>()
  for (const fiber of alone.length > 1 ? marked : []) {
    const id = idOf(fiber)!
    for (const key of [id, elements[id]?.component]) if (key) holders.set(key, [...(holders.get(key) ?? []), fiber])
  }
  for (const fiber of alone) {
    const el = elements[idOf(fiber)!]
    const own = holders.get(el?.parent ?? el?.owner ?? '')?.filter((one) => !isIn(one, fiber)) ?? []
    if (!own.length) continue
    // With several windows of a kind, what stands in this one says whose it is. Else it is one that is open, and has nothing in it yet.
    const outer = new Set(own.length > 1 ? [...all(fiber.child)].flatMap((one) => elements[idOf(one) ?? '']?.parent ?? []) : [])
    const fits = (one: Fiber) => [[...around(one)].some((at) => outer.has(idOf(at) ?? '')), isOpened(one), !hasElements(one)].reduce((sum, is) => sum * 2 + Number(is), 0)
    const [holder] = own.length > 1 ? own.toSorted((one, other) => fits(other) - fits(one)) : own
    const { return: from, sibling } = fiber
    const before = [...siblingsOf(from?.child ?? first)].find((one) => one.sibling === fiber)
    if (before) before.sibling = sibling
    else if (from) from.child = sibling
    else first = sibling!
    fiber.return = holder
    fiber.sibling = null
    const last = [...siblingsOf(holder.child)].at(-1)
    if (last) last.sibling = fiber
    else holder.child = fiber
  }
  return first
}

/** Whether a page that the server has sent still waits for its scripts to take it over. */
const isWaiting = (doc: Document) => !(doc.defaultView as unknown as { __svelte?: unknown } | null)?.__svelte && [...doc.scripts].some((script) => !script.src && /\.start\(/.test(script.text))

/**
 * What a page with such marks shows. Null for a page that has none, or is not awake yet.
 * @param model what the code says of the blocks
 */
export function markedRoot(doc: Document, model: Known = {}): Fiber | null {
  const marks = (doc.defaultView as unknown as { tasweerMarks?: boolean | 'page' } | null)?.tasweerMarks
  // A page of Astro is all there from the beginning, and its frame has marks too.
  const isPage = marks === 'page'
  if (!marks || !doc.body || (!isPage && isWaiting(doc))) return null
  const [first] = readIn(isPage ? doc : doc.body, null, hostsOf(model))
  return first ? bringBack(first, model.elements ?? {}) : null
}

/** What the marks tell of an element, as of the last time that the page was read. */
export const markedFiberOf = (dom: Node) => known.get(dom)
