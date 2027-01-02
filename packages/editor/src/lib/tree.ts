// Maps what is on screen to source ids by walking the tree of React inside a frame, or that of another framework in the same shape, or what stands for the widgets of Flutter.
import { addressOf, type ElementInfo, type Model, type Place } from './api'
import { CALLED } from './called'
import { hasFrame } from './colors'
import { isFlutter, isPiece, isText, isTile, mirrorRoot, placedLook, smallName, widgetsAt } from './flutter'
import { beyond, isDoorway, markedFiberOf, markedRoot, reactIn } from './marks'
import { vueFiberOf, vueRoots } from './vue'

export type TreeNode = { id: string; parent: TreeNode | null; children: TreeNode[]; doms: Element[]; /** The block itself, when this is only the part of it that its component has handed the id on to. */ of?: TreeNode; /** The id that it has on the page, where that is the one of the copy around it. */ as?: string }
export type Tree = { roots: TreeNode[]; all: TreeNode[]; byDom: Map<Element, TreeNode>; byId: Map<string, TreeNode[]>; /** It is that of the samples over the page. */ samples: boolean }
export type Rect = { left: number; top: number; right: number; bottom: number }

export type Fiber = {
  tag: number
  key: string | null
  type: unknown
  elementType: unknown
  memoizedProps: Record<string, unknown> | null
  stateNode: unknown
  return: Fiber | null
  child: Fiber | null
  sibling: Fiber | null
  alternate?: Fiber | null
  /** The component that has made it. */
  _debugOwner?: Fiber | Remote | null
  /** The components that have worked on the server and have left only this, the farthest first. */
  _debugInfo?: Remote[] | null
}
/** What React tells the browser of a component that has worked on the server. */
export type Remote = { name?: string; props?: Record<string, unknown> | null; owner?: Remote | null; tag?: undefined }
/** What React knows of a piece of the page. */
export const fiberOf = (dom: Node) => (dom as unknown as Record<string, Fiber | undefined>)[Object.keys(dom).find((key) => key.startsWith('__reactFiber$')) ?? ''] ?? vueFiberOf(dom) ?? markedFiberOf(dom)

/** Kinds of fibers that are elements of the page. */
export const HOST_TAGS = new Set([5, 26, 27])
/** What stands in one place of the code and is shown in another place of the page. */
export const PORTAL = 4

/** The samples of a component, while they lie over the page. Then nothing else of it can be reached. */
export const samplesIn = (doc: Document) => doc.querySelector('[data-samples]')
export const samplesAround = (dom: Element) => dom.closest('[data-samples]')

/** The blocks that some words come from, the nearest first, when a library shows them somewhere else: the option that is chosen stands in the field too. */
export function sentFrom(words: Node): string[] {
  const ids: string[] = []
  let isSent = false
  for (let fiber = fiberOf(words); fiber; fiber = fiber.return ?? undefined) {
    if (!isSent && HOST_TAGS.has(fiber.tag)) break
    isSent ||= fiber.tag === PORTAL
    const id = isSent && fiber.memoizedProps?.['data-tsv']
    if (typeof id === 'string') ids.push(id)
  }
  return ids
}

/** The blocks that something on the page has come from, the nearest first: itself, and all that it stands in, whether that shows anything or not. */
export function* comesFrom(dom: Element): Generator<string> {
  for (let fiber = fiberOf(dom); fiber; fiber = fiber.return ?? undefined)
    for (const maker of makersOf(fiber).toReversed()) {
      const id = isRemote(maker) ? maker.props?.['data-tsv'] : maker.memoizedProps?.['data-tsv']
      if (typeof id === 'string') yield id
    }
}

/** What a block of the page is told there, and what all that it stands in is told, the nearest first. */
export function* toldFrom(dom: Element): Generator<Record<string, unknown>> {
  for (let fiber = fiberOf(dom); fiber; fiber = fiber.return ?? undefined)
    for (const maker of makersOf(fiber).toReversed()) {
      const props = isRemote(maker) ? maker.props : maker.memoizedProps
      if (props) yield props
    }
}

const isWithin = (node: TreeNode | null, outer: TreeNode): boolean => node === outer || Boolean(node && isWithin(node.parent, outer))
const isRemote = (maker: Fiber | Remote): maker is Remote => maker.tag === undefined
/** The component that has made it. */
const ownerOf = (maker: Fiber | Remote) => (isRemote(maker) ? maker.owner : maker._debugOwner)
/** What tells one kind of components from another. */
const kindOf = (maker: Fiber | Remote) => (isRemote(maker) ? maker.name : maker.type)
/** `memo(Card)` and the card in it are one component. */
const isKept = ({ type, return: outer }: Fiber) => (outer?.type as { type?: unknown } | null)?.type === type
/** What stands behind a fiber, the farthest first: components that have worked on the server, and the fiber itself. */
const makersOf = (fiber: Fiber): (Fiber | Remote)[] => [...(fiber._debugInfo ?? []).filter(({ name, props }) => name && props), fiber]

/** The blocks of a drawing that show a part of themselves in another layer of it, the way a chart keeps the words of its axes over everything else. */
function drawnApart(portal: Fiber, node: TreeNode | null): TreeNode[] {
  const to = (portal.stateNode as { containerInfo?: SVGElement } | null)?.containerInfo
  const drawing = to && (to.ownerSVGElement ?? to)
  return drawing ? chainOf(node).filter(({ doms }) => doms.some((dom) => (dom as SVGElement).ownerSVGElement === drawing)) : []
}

/** A copy of a component may show nothing. Those that are seen come first, so the number of one is the same wherever the others are left out. */
function seenFirst(tree: Tree): Tree {
  const isBlank = ({ doms }: TreeNode) => Number(!doms.length)
  for (const nodes of tree.byId.values()) if (nodes.some(isBlank)) nodes.sort((one, other) => isBlank(one) - isBlank(other))
  return tree
}

/** @param model what the code says of the blocks, for a page that tells little of itself */
export function readTree(doc: Document, model?: Model): Tree {
  const samples = samplesIn(doc)
  const tree: Tree = { roots: [], all: [], byDom: new Map(), byId: new Map(), samples: Boolean(samples) }
  const add = (node: TreeNode) => {
    ;(node.parent ? node.parent.children : tree.roots).push(node)
    tree.all.push(node)
    const same = tree.byId.get(node.id)
    if (same) same.push(node)
    else tree.byId.set(node.id, [node])
    return node
  }
  /** The block that a component starts with, when it hands all that it is told on to that one and that one is a component too. */
  const startOf = (id: string) => {
    const start = model?.elements[model.components[model.elements[id]?.component ?? '']?.hands ?? '']
    return start?.component ? start.id : undefined
  }
  const standing = new Map<Fiber | Remote, TreeNode>()
  /**
   * A component may give all that it has been told to a part of it, `<h3><button {...props}>`, and then that part has the same id. One of the same kind is
   * not that but another copy: a component can stand in itself. Whatever a library makes anew on the way stands between the part and its maker.
   */
  const handed = (id: string, maker: Fiber | Remote) => {
    for (let by = tree.byId.has(id) ? ownerOf(maker) : null; by; by = ownerOf(by)) {
      const outer = standing.get(by) ?? (isRemote(by) ? undefined : standing.get(by.alternate!))
      if (outer && (outer.as ?? outer.id) === id) return kindOf(by) !== kindOf(maker) ? outer : null
    }
    return null
  }
  /** Which block of the component that part is. Where it gives all to several, the tag tells them apart. */
  const partOf = (id: string, maker: Fiber | Remote) => {
    const kind = kindOf(maker)
    const fits = (model?.components[model.elements[id]?.component ?? '']?.passes ?? []).filter((one) => (typeof kind === 'string' && !isRemote(maker) ? model!.elements[one]?.tag === kind : /^[A-Z]|\./.test(model!.elements[one]?.tag ?? '')))
    return fits.length === 1 ? fits[0] : undefined
  }

  const walk = (first: Fiber | null, parent: TreeNode | null, pending: TreeNode[]) => {
    for (let fiber = first; fiber; fiber = fiber.sibling) {
      let node = parent
      let waiting = pending
      for (const maker of makersOf(fiber)) {
        const id = isRemote(maker) ? maker.props?.['data-tsv'] : maker.memoizedProps?.['data-tsv']
        if (typeof id !== 'string') continue
        // What has worked on the server may have left several things that stand side by side, and each of them tells of it.
        const own = isRemote(maker) ? standing.get(maker) : undefined
        if (own && isWithin(node, own)) continue
        // A component hands its id down to its own root element: that is still the same node. Where that is a component too, the code says which block it is.
        const isHanded = !own && node !== null && (node.as ?? node.id) === id
        const inner = isHanded && typeof kindOf(maker) !== 'string' && !isKept(fiber) ? startOf(node!.id) : undefined
        if (!isHanded || inner) {
          const whole = own || inner ? null : handed(id, maker)
          node = own ?? add({ ...(inner ? { id: inner, as: id } : whole ? { id: whole.id, as: whole.as, of: whole.of ?? whole } : { id }), parent: node, children: [], doms: [] })
          waiting = [...waiting, node]
          // It is a block of its own as well, with a look that the component gives it.
          const part = whole && partOf(whole.id, maker)
          if (part) waiting = [...waiting, (node = add({ id: part, as: id, parent: node, children: [], doms: [] }))]
        }
        standing.set(maker, node!)
      }
      if (fiber.tag === PORTAL) waiting = [...waiting, ...drawnApart(fiber, node).filter((n) => !waiting.includes(n))]
      if (HOST_TAGS.has(fiber.tag) && !isDoorway(fiber.stateNode)) {
        const dom = fiber.stateNode as Element
        for (const n of waiting) n.doms.push(dom)
        if (node) tree.byDom.set(dom, node)
        waiting = []
      }
      walk(fiber.child ?? beyond(fiber), node, waiting)
    }
  }

  const plant = (holder: Element, parent: TreeNode | null) => {
    for (const dom of holder.children) {
      let node = parent
      for (const id of widgetsAt(dom)) node = add({ id, parent: node, children: [], doms: [dom] })
      if (node !== parent) tree.byDom.set(dom, node!)
      plant(dom, node)
    }
  }
  const mirror = mirrorRoot(doc)
  if (samples) {
    mirror ? plant(samples, null) : walk(reactIn(samples), null, [])
    return seenFirst(tree)
  }
  // An app may be the whole page.
  for (const at of [doc, ...doc.querySelectorAll('body, body > :not(astro-island)')]) walk(reactIn(at), null, [])
  for (const root of vueRoots(doc)) walk(root, null, [])
  walk(markedRoot(doc, model), null, [])
  if (mirror) plant(mirror, null)
  return seenFirst(tree)
}

/** Whether some of the page has come from the server and still waits for its app to take it over: until then nothing is known of its blocks but how they look. */
export const isAsleep = (doc: Document, tree: Tree) => !tree.samples && [...doc.querySelectorAll('[data-tsv]')].some((dom) => !tree.byDom.has(dom))

/** Whether the page still consists of the same blocks, whatever happened to their looks and texts. */
export const sameTree = (a: Tree, b: Tree) =>
  a.samples === b.samples &&
  a.all.length === b.all.length &&
  a.all.every((n, i) => {
    const m = b.all[i]
    return n.id === m.id && n.parent?.id === m.parent?.id && n.doms.length === m.doms.length && n.doms.every((d, j) => d === m.doms[j])
  })

export const chainOf = (node: TreeNode | null) => {
  const chain: TreeNode[] = []
  for (let n = node; n; n = n.parent) chain.push(n)
  return chain
}

/** The block that something on the page belongs to. What a library has made has none of its own. */
export function blockOf(tree: Tree | undefined, dom: Node | null): TreeNode | null {
  while (dom && !tree?.byDom.has(dom as Element)) dom = dom.parentElement
  return dom && tree!.byDom.get(dom as Element)!
}

/** How an element looks. A page that is being loaded anew has left its window, and in this one nothing of it has any look. */
export const lookOf = (dom: Element) => placedLook(dom, (dom.ownerDocument.defaultView ?? window).getComputedStyle(dom))
/** It takes a place on the page. What only holds others, with `display: contents`, has none of its own. */
export const isThere = (dom: Element) => dom.getClientRects().length > 0 || lookOf(dom).display === 'contents'
/** Words straight in the element, not in the blocks that it holds. */
export const speaks = (dom: Element) => [...dom.childNodes].some((node) => node.nodeType === 3 && Boolean(node.nodeValue!.trim()))
/** How words look there. */
export function typeOf(dom: Element) {
  const { fontSize, fontWeight, color } = lookOf(dom)
  return [fontSize, fontWeight, color].join()
}

/** A veil over the whole window, or a box as large as it that only holds another one. */
const isVeil = (dom: Element, r: DOMRect) => {
  const view = dom.ownerDocument.defaultView!
  return r.left <= 0 && r.top <= 0 && r.right >= view.innerWidth && r.bottom >= view.innerHeight && view.getComputedStyle(dom).position === 'fixed'
}
/** What is seen of an element. One that takes no room, or all of the window, stands for what is inside it. */
export function seenBy(dom: Element): Element[] {
  const r = dom.getBoundingClientRect()
  return r.width && r.height && !isVeil(dom, r) ? [dom] : [...dom.children].flatMap(seenBy)
}

export function rectOf(nodes: TreeNode[]): Rect | null {
  const doms = nodes.flatMap((n) => n.doms)
  const seen = doms.flatMap(seenBy)
  const rects = (seen.length ? seen : doms).map((d) => d.getBoundingClientRect()).filter((r) => r.width || r.height)
  if (!rects.length) return null
  return {
    left: Math.min(...rects.map((r) => r.left)),
    top: Math.min(...rects.map((r) => r.top)),
    right: Math.max(...rects.map((r) => r.right)),
    bottom: Math.max(...rects.map((r) => r.bottom)),
  }
}

/** The lines of a text that a piece of it stands on, from its first word to its last one. The rest of its box belongs to its neighbours. See `inLines` in packages/tasweer/src/flutter/app/mirror.js. */
export function linesIn(dom: Element): Rect[] {
  const { left, top, right, bottom } = dom.getBoundingClientRect()
  // Down along the ends of the lines, and up again along their beginnings.
  const around = [...lookOf(dom).clipPath.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(([, x, y]) => ({ x: left + Number(x), y: top + Number(y) }))
  if (!around.length) return [{ left, top, right, bottom }]
  return Array.from({ length: around.length / 4 }, (_, i) => ({ left: around.at(-1 - 2 * i)!.x, top: around[2 * i].y, right: around[2 * i].x, bottom: around[2 * i + 1].y }))
}

/**
 * The Figma rule. On a page you reach what the page itself lays out; the insides of a reused
 * component are closed until that component is entered.
 */
export function isOpen(model: Model, owner: string | null, entered: string | null): boolean {
  if (owner === entered) return true
  if (!owner) return false
  const c = model.components[owner]
  if (!c || c.kind !== 'single') return false
  if (!c.usages.length || c.page) return entered === null
  return isOpen(model, model.elements[c.usages[0]]?.owner ?? null, entered)
}

const isIcon = ({ doms }: TreeNode) =>
  doms.length > 0 && doms.every((d) => d.localName === 'svg' || (d.childElementCount === 1 && d.firstElementChild!.localName === 'svg' && !d.textContent!.trim()))

/** Whether nothing in the code says where this component stands: neither it nor the one it is the inside of is ever written as a tag. */
function passedAsValue(model: Model, owner: string | null): boolean {
  if (!owner) return true
  const seen = new Set<string>()
  for (let key: string | null = owner; key && !seen.has(key); ) {
    seen.add(key)
    const usages: string[] = model.components[key]?.usages ?? []
    if (!usages.length) return true
    if (usages.length > 1) return false
    key = model.elements[usages[0]]?.owner ?? null
  }
  return false
}

/**
 * An icon handed over as a value, `icon: CarIcon`, has no usages in the code, just like a page of a router.
 * Its insides belong to whoever shows it, or a menu would spill its icons onto the page.
 */
function insideIcon(model: Model, node: TreeNode): boolean {
  if (!node.parent || !isIcon(node)) return false
  const owner = model.elements[node.id]?.owner ?? null
  return (passedAsValue(model, owner) && model.elements[node.parent.id]?.owner !== owner) || insideIcon(model, node.parent)
}

/** The same rule for a block on screen. */
export function isOpenNode(model: Model, node: TreeNode, entered: string | null): boolean {
  const el = model.elements[node.id]
  if (!el || !isOpen(model, el.owner, entered)) return false
  return Boolean(entered && el.owner === entered) || !insideIcon(model, node)
}

/** `<Button asChild><a/></Button>` is one thing on screen, the button. In a trigger the thing is what stands there. */
export function isDressed(model: Model, node: TreeNode): boolean {
  const { parent } = model.elements[node.id]
  const around = node.parent?.of && node.as !== undefined ? node.parent.parent : node.parent
  const outer = parent !== null && around?.id === parent ? model.elements[parent] : null
  return Boolean(outer?.props.asChild && !outer.bare)
}

/** What a click on this node selects. */
export function reachable(model: Model, node: TreeNode | null, entered: string | null): TreeNode | null {
  for (let n = node; n; n = n.parent) {
    const isAround = model.elements[n.id]?.bare && n.children.length > 0
    if (isOpenNode(model, n, entered) && !isDressed(model, n) && !isAround) return n
  }
  return null
}

/** What a block is told where it stands on the page. One that its component hands all on to has been told that as well. */
export function toldAt(model: Model, node: TreeNode): ElementInfo {
  let told = model.elements[node.id]
  for (let n = node, from = node.of ?? node.parent; n.as !== undefined && from; n = from, from = n.of ?? n.parent) {
    if (from.id === n.id) continue
    const el = model.elements[from.id]
    const isPassed = (name: string) => !model.components[el.component ?? '']?.takes?.includes(name)
    const [props, dynamic] = [Object.fromEntries(Object.entries(el.props).filter(([name]) => isPassed(name))), el.dynamic.filter(isPassed)]
    const kept = Object.entries(told.props).filter(([name]) => !dynamic.includes(name))
    told = { ...told, props: { ...Object.fromEntries(kept), ...props }, dynamic: [...new Set([...told.dynamic.filter((name) => !(name in props)), ...dynamic])] }
  }
  return told
}

/** The component that has to be open for this block to be worked with: the one that is, or else the one it is a part of. */
export function homeOf(model: Model, id: string, entered: string | null): string | null {
  let { owner } = model.elements[id]
  if (isOpen(model, owner, entered)) return entered
  // One that stands in a single place is open together with what is around it.
  for (const seen = new Set<string>(); owner && !seen.has(owner); ) {
    seen.add(owner)
    const c: Model['components'][string] | undefined = model.components[owner]
    if (c?.kind !== 'single' || !c.usages.length || c.page) break
    owner = model.elements[c.usages[0]]?.owner ?? null
  }
  return owner
}

/** Where the component stands that this block is a part of. */
function placeOf(model: Model, node: TreeNode, home: string): TreeNode | null {
  const chain = chainOf(node.parent).filter((n) => model.elements[n.id])
  // One that hands its props on to another component is the place of both.
  return chain.find((n) => model.elements[n.id].component === home) ?? chain[chain.findLastIndex((n) => isOpen(model, model.elements[n.id].owner, home)) + 1] ?? null
}

/** The components that a block lies in as their part, nearest first: where each of them stands, and which one it is. */
export function homesOf(model: Model, node: TreeNode | null, entered: string | null): { home: string; place: TreeNode }[] {
  const homes: { home: string; place: TreeNode }[] = []
  for (let at = node; at && model.elements[at.id]; at = homes.at(-1)!.place) {
    const home = homeOf(model, at.id, entered)
    const place: TreeNode | null = home === null || home === entered ? null : placeOf(model, at, home)
    if (!place) break
    homes.push({ home: home!, place })
  }
  return homes
}

const shareOf = (r: Rect, { left, top, right, bottom }: Rect) =>
  (Math.max(0, Math.min(r.right, right) - Math.max(r.left, left)) * Math.max(0, Math.min(r.bottom, bottom) - Math.max(r.top, top))) / ((right - left) * (bottom - top))

/** The frame of a site is no block of a page: it holds all that is there, or most of the window while it cannot be taken from its place. */
export function isFrame(model: Model, tree: Tree, node: TreeNode): boolean {
  const rect = rectOf([node])
  const all = rectOf(tree.roots)
  if (!rect || !all) return false
  const { clientWidth, clientHeight } = node.doms[0].ownerDocument.documentElement
  return shareOf(rect, all) > 0.95 || (shareOf(rect, { left: 0, top: 0, right: clientWidth, bottom: clientHeight }) > 0.6 && !model.elements[wholeOf(model, tree, node.id, null)].moves)
}

/** Whether a block is a part of the frame that stands around every page of the site. */
export function isInFrame(model: Model, tree: Tree, node: TreeNode): boolean {
  const last = homesOf(model, node, null).at(-1)
  return Boolean(last) && isFrame(model, tree, last!.place)
}

/** A router shows it, or what it stands in. */
const isRouted = (model: Model, id: string | null): boolean => id !== null && (Boolean(model.elements[id].page) || isRouted(model, model.elements[id].parent))
/** Whether a page is open in the place for pages: a site may have a place for them, and all that it shows beside that place. */
const hasPage = (model: Model, tree: Tree) =>
  tree.all.some(({ id }) => {
    const el = model.elements[id]
    const home = model.components[el?.owner ?? '']
    return Boolean(el?.page || (home && !home.usages.length && !home.frame))
  })
const depthOf = (file: string) => file.split('/').length
/** On which other pages a block is seen that stands beside the place for pages: on all of them, or on some. Null for what the page brings itself. */
export function spreadOf(model: Model, tree: Tree, node: TreeNode): 'all' | 'some' | null {
  if (isInFrame(model, tree, node)) return 'all'
  if (tree.samples || !hasPage(model, tree)) return null
  const chain = chainOf(node)
  // One that is there by the page that is open does not tell which others have it.
  const around = chain.findIndex(({ id }) => model.elements[id]?.pages)
  const byPage = chain.findIndex(({ id }) => model.elements[id]?.byPage)
  if (byPage >= 0 && (around < 0 || byPage < around)) return null
  // The way up goes through the tags that have put its component on the page.
  for (let at = 0; at >= 0 && model.elements[chain[at].id] && !isRouted(model, chain[at].id); ) {
    const { owner, pages } = model.elements[chain[at].id]
    const home = model.components[owner ?? '']
    if (!home) return null
    const tag = chain.findIndex((n, i) => i > at && model.elements[n.id]?.component === owner)
    if (home.frame) {
      // The tag of a router has the look of the page in it.
      if (!at && pages && isSeeThrough(model, node)) return null
      const isShown = tag >= 0 && isRouted(model, chain[tag].id)
      // A page that puts a layout around itself does not tell which others do.
      if (tag >= 0 && home.takesChildren && !isShown) return null
      // The root of a site lies above its layouts. It may put something else around some of the pages.
      const isRoot = !isShown && byPage < 0 && !home.page && Object.values(model.components).every((other) => !other.frame || other === home || depthOf(other.file) > depthOf(home.file))
      return isRoot ? 'all' : 'some'
    }
    at = tag
  }
  return null
}

/**
 * What a press on this node is about. The insides of a component are closed, but not those of one whose part is selected already, while the pointer
 * stays in it. A frame gives way to its own parts, and what lies beside the component that is open is the page again.
 * A button of an app is pressed as a whole, and its words once it is selected, or something in it.
 */
export function meant(model: Model, tree: Tree, hit: TreeNode | null, entered: string | null, selected: TreeNode | null = null): TreeNode | null {
  const chain = chainOf(hit)
  const nearer = (a: TreeNode | null, b: TreeNode | null) => (a && b ? (chain.indexOf(b) < chain.indexOf(a) ? b : a) : (a ?? b))
  // A page in Markdown only names its layout, and no block says where that one stands. Then it is what the page lays out.
  const top = chain.length ? (model.elements[chain.at(-1)!.id]?.owner ?? null) : null
  let node = reachable(model, hit, entered) ?? (entered ? reachable(model, hit, null) : null) ?? (top ? reachable(model, hit, top) : null)
  const around = homesOf(model, selected, entered).find(({ place }) => chain.includes(place))
  if (around) node = nearer(node, reachable(model, hit, around.home))
  while (node && node !== hit && isFrame(model, tree, node)) {
    const part = model.elements[chain[chain.indexOf(node) - 1].id]
    const inside: TreeNode | null = part ? reachable(model, hit, part.owner) : null
    if (nearer(node, inside) === node) break
    node = inside
  }
  const button = node && buttonAround(model, node)
  return button && !chainOf(selected).includes(button) ? button : node
}
/** The button of an app that these words are in, whatever stands between them. A row of a list is mostly read, and its words are chosen at once, and so are the pieces of a text. */
export function buttonAround(model: Model, words: TreeNode): TreeNode | null {
  const { grip } = model.elements[words.id]
  const button = grip ? chainOf(words).find((n) => n.id === bearerOf(model, grip)) : null
  return button && !isTile(model.elements[button.id]) && !isText(model.elements[button.id]) ? button : null
}

/** One level deeper than a component: the part of it that this node lies in. */
export function partAt(model: Model, node: TreeNode, hit: TreeNode | null): TreeNode | null {
  const { component } = model.elements[node.id]
  const part = component && model.components[component].kind !== 'single' ? reachable(model, hit, component) : null
  return part && part !== node && chainOf(part).includes(node) ? part : null
}

/** The block that holds this one on screen, whatever components are in between. */
const holderOf = (model: Model, node: TreeNode) => {
  const { parent } = model.elements[node.id]
  return parent ? (chainOf(node).find((p) => p.id === parent) ?? null) : node.parent
}

/** What stands around a node, of what can be selected at all: nearest first. */
export function around(model: Model, node: TreeNode, entered: string | null): TreeNode[] {
  const found: TreeNode[] = []
  for (let n = reachable(model, node.parent, entered); n; n = reachable(model, n.parent, entered)) if (n.id !== node.id) found.push(n)
  return found
}

/** The same through all the components that the node is a part of, up to the page. */
export function aroundAll(model: Model, node: TreeNode, entered: string | null): TreeNode[] {
  const found: TreeNode[] = []
  const add = (nodes: TreeNode[]) => nodes.forEach((n) => [node, ...found].some((o) => o.id === n.id) || found.push(n))
  let at = node
  while (at.parent && insideIcon(model, at)) at = at.parent
  if (at !== node) add([at])
  for (const { home, place } of homesOf(model, at, entered)) {
    const within = chainOf(at).slice(0, chainOf(at).indexOf(place))
    add(around(model, at, home).filter((n) => within.includes(n)))
    at = reachable(model, place, homeOf(model, place.id, entered)) ?? place
    add([at])
  }
  add(around(model, at, entered))
  return found
}

/** An empty box between two blocks of an app. It is the gap of their row, and the row itself says how large that is. A line between them is there to be seen, and room before the first or behind the last is no gap. */
export function isGap(model: Model, node: TreeNode): boolean {
  const el = model.elements[node.id]
  if (!el?.gap || /Divider$/.test(el.tag) || /(^| )bg-/.test(el.className?.classes ?? "")) return false
  const beside = (node.parent?.children ?? []).flatMap(({ id }) => (model.elements[id]?.list === el.list && !model.elements[id].gap ? [model.elements[id].unit] : []))
  return beside.some((unit) => unit < el.unit) && beside.some((unit) => unit > el.unit)
}

/** One step through the page from the keyboard: into the block, or along its row. */
export function step(model: Model, tree: Tree, node: TreeNode, entered: string | null, way: 'in' | 'next' | 'previous'): TreeNode | null {
  const parent = around(model, node, entered)[0] ?? null
  const holder = way === 'in' ? node : parent
  const row = tree.all.filter((n) => (n === node || !isGap(model, n)) && reachable(model, n, entered) === n && (around(model, n, entered)[0] ?? null) === holder && rectOf([n]))
  if (way === 'in') return row[0] ?? null
  return row[row.indexOf(node) + (way === 'next' ? 1 : -1)] ?? null
}

type Sibling = { id: string; unit: number; rect: Rect; /** Those of a piece of a text. */ lines?: Rect[]; dom: Element; node: TreeNode }

/** What a list shows, in one rendered copy of its holder. */
function blocksOf(model: Model, tree: Tree, list: string, holder: TreeNode | null): Sibling[] {
  const units = new Map<number, TreeNode[]>()
  for (const n of tree.all) {
    const info = model.elements[n.id]
    if (info?.list === list && holderOf(model, n) === holder) units.set(info.unit, [...(units.get(info.unit) ?? []), n])
  }
  return [...units].flatMap(([unit, nodes]) => {
    const rect = rectOf(nodes)
    const [{ id, doms: [dom] }] = nodes
    return rect ? [{ id, unit, rect, ...(isPiece(model, model.elements[id]) && { lines: nodes.flatMap((n) => n.doms.flatMap(linesIn)) }), dom, node: nodes[0] }] : []
  })
}

type Lists = Map<string, ElementInfo[]>
const known = new WeakMap<Model['elements'], Lists>()

/** Thousands of elements are sorted into their lists once for each model, not on each click. */
function listsOf({ elements }: Model): Lists {
  const hit = known.get(elements)
  if (hit) return hit
  const lists: Lists = new Map()
  for (const e of Object.values(elements)) {
    if (!e.list) continue
    const same = lists.get(e.list)
    if (same) same.push(e)
    else lists.set(e.list, [e])
  }
  for (const list of lists.values()) list.sort((a, b) => a.unit - b.unit)
  known.set(elements, lists)
  return lists
}

/** Neighbours in the code, in order. */
export const neighbours = (model: Model, el: ElementInfo) => (el.list ? (listsOf(model).get(el.list) ?? []) : [])
/** Whether one stands right before the other. What only keeps them apart does not count, unless it is one of them. */
export const isBefore = (one: ElementInfo, other: ElementInfo) =>
  one.list === other.list && (one.gap || other.gap ? other.unit === one.unit + 1 : (other.nth ?? other.unit) === (one.nth ?? one.unit) + 1)
/** The next one behind some blocks in the code, or before them: a block steps over what only keeps it apart from the others. */
export function nextTo(model: Model, blocks: ElementInfo[], isBack: boolean): ElementInfo | undefined {
  const row = neighbours(model, blocks[0]).filter((el) => !el.gap || blocks.some((one) => one.gap))
  return isBack ? row.findLast((el) => el.unit < blocks[0].unit) : row.find((el) => el.unit > blocks.at(-1)!.unit)
}

/** What cannot be done by hand can be asked of Claude, and the request begins so. */
export const ASK = { move: 'Перенеси этот блок ', copy: 'Сделай рядом копию этого блока', remove: 'Убери этот блок', text: 'Измени текст' }
/** What stands in line with a block that the code has once for a whole list: its own line first, and then the others. */
export function linesOf(node: TreeNode): TreeNode[] {
  for (const line of chainOf(node)) {
    const all = line.parent?.children.filter((n) => n.id === line.id && !n.of) ?? []
    if (all.length > 1) return [line, ...all.filter((n) => n !== line)]
  }
  return []
}
export const FROM_DATA = 'Эти строки повторяются из списка данных: в каком порядке они стоят, решают данные. А вид меняется сразу у всех.'
/** The first reason why these cannot be taken from their places. */
export function whyFixed(els: ElementInfo[]): string | null {
  const el = els.find((e) => !e.moves)
  if (!el) return null
  if (el.loop) return 'Этот блок повторяется из списка данных: сколько их и в каком порядке, решают данные. А вид меняется сразу у всех.'
  return el.list && !el.page ? 'Этот блок код собирает вместе с соседними, и отдельно его не взять. А вид у него меняется как обычно.' : 'Это основа страницы или компонента, на ней держится всё внутри. Выберите блок внутри неё.'
}

export const HOLDS_PAGES = `В этом блоке открываются страницы ${CALLED.of}, и без него их не будет. Удалить можно то, что стоит на самой странице.`
/** Whether all pages of the site would be gone with this block, also when a component in it shows them. */
export const holdsPages = (model: Model, node: TreeNode | undefined): boolean =>
  Boolean(node) && (Boolean(model.elements[node!.id]?.pages) || node!.children.some((n) => holdsPages(model, n)))

const fills = (n: TreeNode, { doms }: TreeNode) => {
  // What a menu has opened over the page hangs elsewhere in the document and is not a part of the place.
  const own = n.doms.filter((d) => d.parentNode === doms[0]?.parentNode)
  return own.length > 0 && own.length === doms.length && own.every((d, i) => d === doms[i])
}
/** The tag of a component that shows nothing but this block, and can be taken from its place. Whoever looks at the page sees one thing in the two, and of all places it is this one that is meant. */
export function tagOf(model: Model, node: TreeNode): TreeNode | null {
  const { owner } = model.elements[node.id]
  const tag = owner && chainOf(node.parent).find((n) => model.elements[n.id]?.component === owner)
  if (!tag || !fills(tag, node) || model.elements[tag.id].page) return null
  return model.elements[tag.id].moves ? tag : tagOf(model, tag)
}
/** A block that cannot be moved stands by itself in the code, in a variable or a setting, and something else puts it on the page. What a component begins with is no such thing. */
export function isHeld(model: Model, node: TreeNode): boolean {
  const { owner, list } = model.elements[node.id]
  if (list || !owner) return true
  for (let n = node.parent; n && model.elements[n.id]?.component !== owner; n = n.parent) if (model.elements[n.id]?.owner === owner) return true
  return false
}
/** What nobody would leave without this block: the words of a button in an app are a block of their own, and all that is done to its place is about the button. */
export function bearerOf(model: Model, id: string): string {
  const el = model.elements[id]
  return el?.core ? bearerOf(model, el.grip!) : id
}
/** What is pulled when a person takes this block on the page: by any of its words a button or a row of an app is taken, as long as it can leave its place. */
export function pulledBy(model: Model, node: TreeNode): TreeNode {
  const { core, grip } = model.elements[node.id]
  const held = chainOf(node).find((n) => n.id === (core ? bearerOf(model, node.id) : grip))
  const el = held && model.elements[held.id]
  return el && (core || el.moves || el.loop) ? held : node
}
/**
 * What goes when this block is moved, copied or removed. A hint, a menu or a check of rights around a button takes no room of
 * its own, and a component used once stands where its root does: without them only a piece of the block would go.
 */
export function wholeOf(model: Model, tree: Tree | undefined, id: string, entered: string | null): string {
  let whole = bearerOf(model, id)
  const node = tree?.byId.get(whole)?.[0]
  if (!node?.doms.length) return whole
  for (let n = node.parent; n && fills(n, node) && !model.elements[whole].page; n = n.parent) {
    const el = model.elements[n.id]
    if (!el?.list || !isOpenNode(model, n, entered)) continue
    const { owner } = model.elements[whole]
    // What shows a page shows all the others as well: with one of them they would all be gone.
    if (el.owner !== owner && (el.page || isPlaceOfPage(model, n))) break
    const isAmong = neighbours(model, el).length > 1 || (el.parent !== null && model.elements[el.parent].units > 1)
    if (el.owner === owner || isAmong || (el.alone && el.component === owner && !isFlutter(model))) whole = el.id
  }
  return whole
}

/** It only passes on what is in it, and has room for one block: a hint, or a check of rights. */
function isShell(model: Model, node: TreeNode): boolean {
  const inside = (n: TreeNode): boolean => n.children.some((c) => (model.elements[c.id]?.parent === node.id ? fills(node, c) : inside(c)))
  return node.doms.length > 0 && inside(node)
}

const HOLDERS = new Set(['div', 'section', 'main', 'header', 'footer', 'nav', 'aside', 'article', 'form', 'ul', 'ol', 'li', 'fieldset'])
/** What is pressed or read as one thing, whatever it is made of. */
const SINGLE = 'button, a, label, p, h1, h2, h3, h4, h5, h6, select, summary, svg'
/** A box made to hold other blocks. Texts, buttons and the like are not. */
export function isBox(model: Model, node: TreeNode): boolean {
  const el = model.elements[node.id]
  if (el.chart) return false
  if (el.takes !== undefined) return el.takes && !isShell(model, node)
  const holds = !el.texts.length && (el.component ? el.hasElements && !el.dynamicText : HOLDERS.has(el.tag))
  return holds && !node.doms[0]?.matches(SINGLE) && !isShell(model, node)
}

/** Whether a widget of an app has a place for something small, by `smallName`. What takes any block takes such a thing too. */
export const hasSpot = (model: Model, node: TreeNode, what: string | null) => Boolean(what && model.elements[node.id].spots?.includes(what))

/** The first words a block shows, to tell it from others with the same name. */
export function* textsOf({ doms }: Pick<TreeNode, 'doms'>) {
  for (const dom of doms) {
    const walker = dom.ownerDocument.createTreeWalker(dom, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) yield walker.currentNode as Text
  }
}
export function firstWords(node: Pick<TreeNode, 'doms'>): string {
  for (const { nodeValue } of textsOf(node)) if (nodeValue?.trim()) return nodeValue.trim().slice(0, 60)
  return ''
}

export const line = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim()
const SPOKEN = ['placeholder', 'title', 'alt', 'aria-label']

const TEXTUAL = 'p, li, blockquote, h1, h2, h3, h4, h5, h6, td, th, dt, dd'
/** Whether words are a piece of a long text that has come as one string, Markdown for example. What makes a page of it leaves its tags bare, while libraries of components give classes to theirs. */
export function isProse(model: Model, tree: Tree, words: Node): boolean {
  const node = blockOf(tree, words.parentElement)
  const tag = node && model.elements[node.id]?.tag
  for (let dom = words.parentElement; dom; dom = dom.parentElement) {
    const isRoot = node?.doms.includes(dom)
    // The code has put this tag here itself, or what puts nothing but these words into one only hands them on.
    if (isRoot && (/^[a-z]/.test(tag ?? '') || (node!.doms.length === 1 && line(dom.textContent) === line(words.nodeValue)))) return false
    if (dom.matches(TEXTUAL) && !dom.hasAttribute('class')) return true
    if (isRoot) return false
  }
  return false
}

/** What is read right before and after some words, the nearest first. Tells which of the same words of a long text they are. */
export function besides(words: Node, count = 4) {
  const walker = words.ownerDocument!.createTreeWalker(words.ownerDocument!.body, NodeFilter.SHOW_TEXT)
  const read = (step: () => Node | null) => {
    const found: string[] = []
    walker.currentNode = words
    for (let node = step(); node && found.length < count; node = step()) if (/[\p{L}\p{N}]/u.test(node.nodeValue!) && !node.parentElement!.closest('script, style, noscript')) found.push(line(node.nodeValue))
    return found
  }
  return { before: read(() => walker.previousNode()), after: read(() => walker.nextNode()) }
}

/** Texts this block puts on screen, together with what is closed inside it, but without those of the blocks that can be reached on their own. */
export function shownBy(model: Model, tree: Tree, node: TreeNode, entered: string | null): string[] {
  const own = (dom: Node | null): TreeNode | null => (dom ? (tree.byDom.get(dom as Element) ?? own(dom.parentNode)) : null)
  const mine = (dom: Node | null) => reachable(model, own(dom), entered) === node
  const found = node.doms.flatMap((dom) => {
    const walker = dom.ownerDocument.createTreeWalker(dom, NodeFilter.SHOW_TEXT)
    const texts: Node[] = []
    while (walker.nextNode()) if (mine(walker.currentNode.parentNode)) texts.push(walker.currentNode)
    const say = (texts: Node[]) => texts.map((text) => text.nodeValue ?? '')
    const spoken = [dom, ...dom.querySelectorAll(SPOKEN.map((a) => `[${a}]`).join())].filter((d) => d === dom || mine(d))
    return [...say(texts.filter((text) => !isProse(model, tree, text))), say(texts).join(''), ...spoken.flatMap((d) => SPOKEN.map((a) => d.getAttribute(a) ?? ''))]
  })
  return [...new Set(found.map(line).filter(Boolean))].slice(0, 40)
}

/** Words from all over a page, enough to tell its language by. */
export function wordsOn(doc: Document): string[] {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  const words = new Set<string>()
  while (words.size < 120 && walker.nextNode()) {
    const text = line(walker.currentNode.nodeValue)
    if (/\p{L}{3}/u.test(text)) words.add(text)
  }
  return [...words]
}

/** `own`: among the blocks it stands with already. */
export type Drop = { place: Place | null; line: Rect; into: boolean; own?: boolean }

/** Whether a block stands in a line with one of the others, and not over or under them. */
const isBeside = (r: Rect, others: Rect[]) => others.some((s) => s !== r && Math.min(s.bottom, r.bottom) - Math.max(s.top, r.top) > Math.min(s.bottom - s.top, r.bottom - r.top) / 2)
/** In the first or the last quarter of it. */
const isAtEnd = (r: Rect, x: number, y: number, inRow: boolean) => (inRow ? Math.min(x - r.left, r.right - x) < (r.right - r.left) / 4 : Math.min(y - r.top, r.bottom - y) < (r.bottom - r.top) / 4)

const EDGE = 10
/** At an edge of a box. One at the end of the window is not an edge: there is nowhere to point at behind it. */
function near(r: Rect, x: number, y: number, { clientWidth, clientHeight }: Element) {
  const at = (from: number, to: number, end: number, p: number) => Math.min(from > EDGE ? p - from : EDGE, to < end - EDGE ? to - p : EDGE) < Math.min(EDGE, (to - from) / 5)
  return at(r.left, r.right, clientWidth, x) || at(r.top, r.bottom, clientHeight, y)
}

const isSeeThrough = (model: Model, node: TreeNode) => /^[A-Z]/.test(model.elements[node.id].tag) && node.children.length > 0 && node.doms.every((dom) => node.children.some((c) => c.doms.includes(dom)))
/** A provider, a router or a trigger: it shows what is inside it, and nothing of its own. */
export function isPassage(model: Model, node: TreeNode): boolean {
  const el = model.elements[node.id]
  return (!el.component || Boolean(el.bare)) && isSeeThrough(model, node)
}
const isWrittenIn = (model: Model, id: string, box: string): boolean => {
  const { parent } = model.elements[id]
  return parent !== null && (parent === box || isWrittenIn(model, parent, box))
}
/** It shows something that is written elsewhere: the frame of a site has a place for its pages, and a guard of the project lets one be seen there. */
function isPlaceOfPage(model: Model, node: TreeNode): boolean {
  const { component } = model.elements[node.id]
  const shown = (n: TreeNode): TreeNode[] => n.children.flatMap((c) => (model.elements[c.id] && !isPassage(model, c) && !isPlaceOfPage(model, c) ? [c] : shown(c)))
  return isSeeThrough(model, node) && shown(node).every(({ id }) => !isWrittenIn(model, id, node.id) && (!component || model.elements[id].owner !== component))
}

/** What a box shows: rows of blocks, its own or those that come to it through a component, and pages, which stand alone. */
function insideOf(model: Model, tree: Tree, box: TreeNode, entered: string | null) {
  const lists = new Map<string, TreeNode | null>()
  const pages: TreeNode[] = []
  // A component may be several blocks without a box of their own: they stand in this one, beside what is around the component.
  const list = (n: TreeNode) => {
    lists.set(model.elements[n.id].list!, holderOf(model, n))
    for (const c of n.children) {
      const el = model.elements[c.id]
      if (el?.list && !el.parent && el.owner === model.elements[n.id].component && isOpenNode(model, c, entered)) list(c)
    }
  }
  const walk = (node: TreeNode) => {
    for (const n of node.children) {
      const { list: row, alone, spots } = model.elements[n.id] ?? {}
      // What fills its place alone, and takes blocks itself, is where they go: nothing has to be made to hold it and another one.
      if (!isOpenNode(model, n, entered) || isPlaceOfPage(model, n) || (alone && isShell(model, n))) walk(n)
      // The bar over a page has room for something small, and is not what is meant by the page.
      else if (alone && spots) continue
      else if (alone && isBox(model, n)) pages.push(n)
      // A cell of a table is no place to stop at on the way over it: what is put there would be in all of its rows.
      else if (row && !(alone && node.children.some((c) => c !== n && c.id === n.id))) list(n)
      else if (isBox(model, n)) pages.push(n)
      // A page may begin with a component that shows only what is written in it.
      else if (isSeeThrough(model, n)) walk(n)
    }
  }
  walk(box)
  return { rows: [...lists].map(([list, holder]) => blocksOf(model, tree, list, holder)).filter((row) => row.length), pages }
}

/** Where a new block goes when a box is pressed: the frame of a site gives way to the page in it. */
export function homeIn(model: Model, tree: Tree, box: TreeNode, entered: string | null): TreeNode {
  const { rows, pages } = insideOf(model, tree, box, entered)
  // The header of a page is handed over to it, and is not one of the blocks that it holds.
  const own = rows.flat().filter(({ id }) => !model.elements[id].alone || model.elements[id].parent)
  return !own.length && pages.length === 1 ? homeIn(model, tree, pages[0], entered) : box
}

/** Which way the row goes that a single block stands in: only its box can tell. */
function goesSideways(dom: Element | undefined) {
  if (!dom?.parentElement) return false
  const box = lookOf(dom.parentElement)
  return box.display.includes('flex') ? box.flexDirection.startsWith('row') : lookOf(dom).display.startsWith('inline')
}

/** How far a point is from a rectangle. */
const gapTo = (r: Rect, x: number, y: number) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
/** Whether whoever reads these lines up to a point has more than half of them behind. */
function isLate(lines: Rect[], x: number, y: number) {
  const wide = ({ left, right }: Rect) => right - left
  const all = (some: Rect[]) => some.reduce((sum, r) => sum + wide(r), 0)
  const at = lines.reduce((a, b) => (gapTo(b, x, y) < gapTo(a, x, y) ? b : a))
  return all(lines.slice(0, lines.indexOf(at))) + Math.min(Math.max(x - at.left, 0), wide(at)) > all(lines) / 2
}
/** The frame and the page have their ends this near to each other: nothing is between them. */
const MEETS = 24
const covers = (a: Rect, b: Rect) => a.left <= b.left && a.top <= b.top && a.right >= b.right && a.bottom >= b.bottom
const isLying = ({ left, top, right, bottom }: Rect) => right - left > bottom - top
const meets = (a: Rect, b: Rect) => isLying(a) && isLying(b) && Math.abs(a.top - b.top) < MEETS && Math.min(a.right, b.right) > Math.max(a.left, b.left)
/**
 * The same for something that may go into the frame of the site, when that is the `home` of what is under the pointer. What is put where the frame ends and
 * the page begins, or under the last block, is meant for that page, and not for all of them.
 */
export function findDropsFrom(model: Model, tree: Tree, entered: string | null, home: string | null, node: TreeNode | null, over: TreeNode | null, x: number, y: number, fresh: object | null = null): Drop[] {
  const found = findDrops(model, tree, home, node, over, x, y, fresh)
  if (home === entered) return found
  const page = findDrops(model, tree, entered, node, over, x, y, fresh)
  const [inFrame, onPage] = [found[0]?.line, page[0]?.line]
  if (!inFrame || !onPage) return found.length ? found : page
  // What holds the frame itself is no page.
  if (page[0].into && covers(onPage, inFrame)) return found
  // In a menu beside the page nobody means the page, however near it is.
  const isAround = page[0].place && chainOf(tree.byId.get(addressOf(page[0].place))![0]).includes(over!)
  return meets(inFrame, onPage) || (isAround && gapTo(onPage, x, y) < gapTo(inFrame, x, y)) ? [...page, ...found] : found
}

/** Where a carried block would land, the likeliest place first: the box under the pointer and the closest gap in it. A new block has no `node` yet, and `fresh` is what it is. */
export function findDrops(model: Model, tree: Tree, entered: string | null, node: TreeNode | null, over: TreeNode | null, x: number, y: number, fresh: object | null = null): Drop[] {
  const el = node && model.elements[node.id]
  const own = node && chainOf(over).find((n) => n.id === node.id)
  const around = chainOf(own ?? over).filter((n) => model.elements[n.id] && isOpen(model, model.elements[n.id].owner, entered))
  // Blocks of one row change places more often than one goes into another, so each gives way to the row long before its edge.
  const row = el?.list ? blocksOf(model, tree, el.list, holderOf(model, node!)) : []
  const peer = row.find(({ id, rect }) => id !== node!.id && around.some((n) => n.id === id) && isAtEnd(rect, x, y, isBeside(rect, row.map((s) => s.rect))))
  const path = peer ? around.slice(around.findIndex((n) => n.id === peer.id) + 1) : around
  const what = smallName(el ?? fresh ?? {})
  const size = node && rectOf([node])
  // A bar over a page is a box for what is not taller than it.
  const isTooTall = (n: TreeNode) => {
    const bar = size && model.elements[n.id].spots && rectOf([n])
    return Boolean(bar) && size!.bottom - size!.top > bar!.bottom - bar!.top
  }
  // One that is the whole of a text, `isNew ? TextSpan(…) : TextSpan(…)`, has no room beside it.
  const hasPieces = (n: TreeNode) => n.children.some(({ id }) => model.elements[id]?.list && !model.elements[id].alone && isPiece(model, model.elements[id]))
  const isWords = isPiece(model, el ?? fresh ?? {})
  // A piece of a text goes among those of any text, and nowhere else. An icon still finds another place in its own button.
  const boxes = path.filter((n) => n !== own && (isWords ? hasPieces(n) : n.id === el?.parent || hasSpot(model, n, what) || (isBox(model, n) && !isTooTall(n))))
  const gap = ({ rect, lines = [rect] }: { rect: Rect; lines?: Rect[] }) => Math.min(...lines.map((r) => gapTo(r, x, y)))
  // An empty box between two blocks is no block to stand beside, only the room there.
  const seen = (row: Sibling[]) => (el?.gap ? row : row.filter(({ id }) => !model.elements[id].gap))
  const inside = (n: TreeNode) => {
    const { rows: all, pages } = insideOf(model, tree, n, entered)
    const rows = all.map(seen).filter((row) => row.length)
    // Its words are nothing to stand beside for what has a place of its own there.
    return { rows: hasSpot(model, n, what) ? rows.filter(([one, ...more]) => more.length || !model.elements[one.id].alone) : rows, pages }
  }
  // At its edge a box gives way to the one around it, but not where the edge is that of a block in its row: there the row has its end.
  let holder = boxes.find((n, i) => {
    const rect = rectOf([n])
    return i === boxes.length - 1 || (rect && (!near(rect, x, y, n.doms[0].ownerDocument.documentElement) || inside(n).rows.some((row) => row.length > 1 && row.some((s) => !gap(s)))))
  })
  let { rows, pages } = holder ? inside(holder) : { rows: el?.list ? [seen(blocksOf(model, tree, el.list, holderOf(model, node!)))] : [], pages: [] }
  // Under the last block of a page the frame of the site begins, but it is the end of the page that is meant, not a place on all of them.
  for (;;) {
    const [page] = pages.flatMap((n) => ({ n, rect: rectOf([n]) })).flatMap(({ n, rect }) => (rect ? { n, away: gap({ rect }) } : [])).sort((a, b) => a.away - b.away)
    if (!page || rows.flat().some((s) => gap(s) < page.away) || (page.away > 0 && holder && hasSpot(model, holder, what))) break
    holder = page.n
    ;({ rows, pages } = inside(holder))
  }
  const least = Math.min(...rows.flat().map(gap))
  const closest = rows.flat().filter((s) => gap(s) === least)
  // One that is empty takes the block, unless the pointer is at something in its header.
  if (!closest.length || (holder && least > 0 && !isWords && !rows.flat().some((s) => model.elements[s.id].parent))) {
    const rect = holder && rectOf([holder])
    return holder && rect ? [{ place: { into: holder.id, ...(hasSpot(model, holder, what) && { first: true }) }, line: rect, into: true }] : []
  }
  const found = closest.map((aimed) => {
    let target = aimed
    let blocks = rows.find((row) => row.includes(target))!
    const { list, apart } = model.elements[target.id]
    const own = Boolean(el?.list) && list === el!.list
    const inRow = target.lines ? true : apart && !own ? false : blocks.length === 1 ? goesSideways(target.dom) : isBeside(target.rect, blocks.map((s) => s.rect))
    const after = target.lines ? isLate(target.lines, x, y) : inRow ? x > (target.rect.left + target.rect.right) / 2 : y > (target.rect.top + target.rect.bottom) / 2
    // A plain wrapper that is all there is has the place at its end in itself: there the blocks keep the same distance from each other.
    while (!inRow && !own && blocks.length === 1 && isBox(model, target.node) && !model.elements[target.id].loop && !hasFrame(lookOf(target.dom))) {
      const [stack = [], ...more] = inside(target.node).rows
      const next = more.length || stack.length < 2 ? null : stack.reduce((a, b) => ((after ? b.rect.bottom > a.rect.bottom : b.rect.top < a.rect.top) ? b : a))
      if (!next || isBeside(next.rect, stack.map((s) => s.rect)) || Math.abs(after ? next.rect.bottom - target.rect.bottom : next.rect.top - target.rect.top) > 0.5) break
      ;[target, blocks] = [next, stack]
    }
    const r = target.lines?.at(after ? -1 : 0) ?? target.rect
    const line = inRow
      ? { left: after ? r.right + 2 : r.left - 4, right: after ? r.right + 4 : r.left - 2, top: r.top, bottom: r.bottom }
      : { left: r.left, right: r.right, top: after ? r.bottom + 2 : r.top - 4, bottom: after ? r.bottom + 4 : r.top - 2 }
    return { line, into: false, own, place: own && target.unit === el!.unit ? null : after ? { after: target.id } : { before: target.id }, whole: wholeOf(model, tree, target.id, entered) === target.id }
  })
  // A component and what fills it are in the same place: its own neighbours come first, and then the one that has neighbours here.
  return found.sort((a, b) => gap({ rect: a.line }) - gap({ rect: b.line }) || Number(b.own) - Number(a.own) || Number(b.whole) - Number(a.whole))
}
