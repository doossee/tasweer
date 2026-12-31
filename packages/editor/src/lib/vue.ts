// The tree that Vue keeps of a page, in the shape of React's one: everything else reads both alike.
import type { Fiber } from './tree'

type Children = string | VNode[] | Record<string, unknown> | null
type VNode = {
  __v_isVNode?: boolean
  type: unknown
  key: unknown
  props: Record<string, unknown> | null
  el: Node | null
  anchor: Node | null
  children: Children
  component: { subTree: VNode | null } | null
  suspense: { activeBranch: VNode | null } | null
  shapeFlag: number
}

/** Kinds of nodes, as Vue marks them, and the tags that stand for them in a tree of React. */
const [IS_ELEMENT, IS_TELEPORT] = [1, 64]
const [HOST, PORTAL, OTHER] = [5, 4, 0]
const ID = 'data-tsv'

/**
 * A component has its id under a name of its own, because Vue hands all that it is told on to its root. What came first is its own,
 * and what came later is that of the components around it. An element knows its id by the plain name, unless a library has made it.
 */
function idIn(props: Record<string, unknown> | null) {
  if (!props) return undefined
  return props[ID] ?? props[Object.keys(props).find((name) => name.startsWith(`${ID}-`)) ?? '']
}

const nodesOf = ({ children, component, suspense }: VNode): VNode[] => {
  if (component) return component.subTree ? [component.subTree] : []
  if (suspense) return suspense.activeBranch ? [suspense.activeBranch] : []
  return Array.isArray(children) ? children.filter((c) => c?.__v_isVNode) : []
}

/** The fibers of a page as it was read the last time, by its elements. */
const known = new WeakMap<Node, Fiber>()

function link(parent: Fiber, all: Fiber[]) {
  parent.child = all[0] ?? null
  all.forEach((one, i) => (one.sibling = all[i + 1] ?? null))
}

/** Markup that never changes Vue puts on the page as one piece, and knows nothing of what is in it. */
function fromDom(dom: Element, parent: Fiber | null, owner: Fiber | null): Fiber {
  const props = Object.fromEntries([...dom.attributes].map(({ name, value }) => [name, value]))
  const fiber: Fiber = { tag: HOST, key: null, type: dom.localName, elementType: dom.localName, memoizedProps: { ...props, [ID]: idIn(props) }, stateNode: dom, return: parent, child: null, sibling: null, _debugOwner: owner }
  known.set(dom, fiber)
  link(fiber, [...dom.children].map((child) => fromDom(child, fiber, owner)))
  return fiber
}
function* between(from: Node | null, to: Node | null) {
  for (let node = from; node; node = node.nextSibling) {
    if (node.nodeType === Node.ELEMENT_NODE) yield node as Element
    if (node === to) return
  }
}

function fromNode(node: VNode, parent: Fiber | null, owner: Fiber | null): Fiber {
  const isHost = Boolean(node.shapeFlag & IS_ELEMENT)
  const isStatic = typeof node.type === 'symbol' && node.type.description === 'v-stc'
  const { props } = node
  const fiber: Fiber = {
    tag: isHost ? HOST : node.shapeFlag & IS_TELEPORT ? PORTAL : OTHER,
    key: typeof node.key === 'string' ? node.key : null,
    type: node.type, elementType: node.type,
    memoizedProps: props && { ...props, [ID]: idIn(props) },
    stateNode: node.el, return: parent, child: null, sibling: null, _debugOwner: owner,
  }
  if (isHost && node.el) known.set(node.el, fiber)
  const inner = node.component ? fiber : owner
  link(fiber, isStatic ? [...between(node.el, node.anchor)].map((dom) => fromDom(dom, fiber, owner)) : nodesOf(node).map((child) => fromNode(child, fiber, inner)))
  return fiber
}

/** What an app of Vue shows in this element. Null when there is none. */
export function vueRootIn(el: Node, parent: Fiber | null): Fiber | null {
  const root = (el as unknown as { _vnode?: VNode | null })._vnode
  return root ? fromNode(root, parent, null) : null
}
/** What each app of Vue on the page shows. One that has come from the server in full has no mark, and is known by its place. Those of a page of Astro belong to that. */
export const vueRoots = (doc: Document): Fiber[] => [...doc.querySelectorAll('[data-v-app], body > *')].flatMap((el) => (el.localName === 'astro-island' ? [] : (vueRootIn(el, null) ?? [])))

/** What Vue knows of an element, as of the last time that the page was read. */
export const vueFiberOf = (dom: Node) => known.get(dom)
