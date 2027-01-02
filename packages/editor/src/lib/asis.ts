// What a block shows right now, as data: what each of its elements is told and what stands between their tags. Written into the code, it can stand where nobody knows its data.
import { mirrorOf, type SeenWidget } from '@/lib/flutter'
import { toldFrom, type TreeNode } from '@/lib/tree'

/** A value of the page. A function is an `act`, or a `read` when it only takes something out of a thing, and of `other` nothing can be said. */
export type Told = string | number | boolean | null | Told[] | { is: 'thing'; of: Record<string, Told> } | { is: 'date' | 'read'; of: string } | { is: 'act' | 'other' } | Seen
/** An element as it is drawn. `id` is null for a fragment. */
export type Seen = { is: 'block'; id: string | null; told: Record<string, Told>; kids?: Told }
/** What a page tells of a block, in the way of React or in that of an app. Null for one that shows nothing. */
export type SeenBlock = Seen | SeenWidget | null

/** Of one thing that a block is told, and of all together: a list of data is not written into the code by anybody. */
const MOST = 300
const ALL = 6000
const DEEP = 6

type Element = { $$typeof: symbol; type: unknown; props: Record<string, unknown> }
const isElement = (value: object): value is Element => '$$typeof' in value && 'props' in value
const FRAGMENT = Symbol.for('react.fragment')
const kindOf = (value: object) => Object.prototype.toString.call(value).slice(8, -1)
/** The page has its own `Object`. */
const isPlain = (value: object) => {
  const by = Object.getPrototypeOf(value)
  return by === null || Object.getPrototypeOf(by) === null
}

const READS = Symbol('reads')
/** A function that takes one thing out of another, and says so. */
export const reads = (name: string) => Object.assign((one: Record<string, unknown>) => one[name], { [READS]: name })

/** Reads values of a page, all of them together up to a limit. */
function readerOf() {
  let all = ALL
  const valueOf = (value: unknown, room: { left: number }, deep: number): Told | undefined => {
    if (value === undefined) return undefined
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
    if (typeof value === 'number') return Number.isFinite(value) ? value : { is: 'other' }
    if (typeof value === 'function') return READS in value ? { is: 'read', of: String(value[READS]) } : { is: 'act' }
    if (typeof value !== 'object' || deep > DEEP || room.left-- <= 0 || all-- <= 0) return { is: 'other' }
    if (Array.isArray(value)) return value.map((one) => valueOf(one, room, deep + 1) ?? null)
    if (isElement(value)) return value.type === FRAGMENT || value.props['data-tsv'] ? blockOf(value.props) : { is: 'other' }
    if (kindOf(value) === 'Date') return Number.isNaN(Number(value)) ? { is: 'other' } : { is: 'date', of: (value as Date).toISOString() }
    if (!isPlain(value)) return { is: 'other' }
    const of: Record<string, Told> = {}
    for (const [name, one] of Object.entries(value)) {
      const told = valueOf(one, room, deep + 1)
      if (told !== undefined) of[name] = told
    }
    return { is: 'thing', of }
  }
  const allOf = (props: Record<string, unknown>) => {
    const told: Record<string, Told> = {}
    for (const [name, value] of Object.entries(props)) {
      const one = valueOf(value, { left: MOST }, 0)
      if (one !== undefined) told[name] = one
    }
    return told
  }
  const blockOf = ({ children, 'data-tsv': id, ...props }: Record<string, unknown>): Seen => {
    // Between the tags blocks stand in one another as deep as they like.
    const kids = valueOf(children, { left: ALL }, 0)
    return { is: 'block', id: typeof id === 'string' ? id : null, told: allOf(props), ...(kids !== undefined && { kids }) }
  }
  return { allOf, blockOf }
}
/** What a component is told, as data. */
export const toldOf = (props: Record<string, unknown>) => readerOf().allOf(props)

const known = new WeakMap<TreeNode, SeenBlock>()
/** A block as it is drawn. While it is dragged it is asked about again and again. */
export function seenOf(node: TreeNode | undefined): SeenBlock {
  const [, kind] = node?.id.match(/\.([jt]sx?|dart):/) ?? []
  if (!node || !kind) return null
  if (!known.has(node)) known.set(node, kind === 'dart' ? readWidget(node) : readSeen(node))
  return known.get(node)!
}

const readWidget = ({ id, doms: [dom] }: TreeNode) => (dom ? (mirrorOf(dom.ownerDocument)?.told(dom, id) ?? null) : null)

function readSeen(node: TreeNode): Seen | null {
  const [dom] = node.doms
  if (!dom) return null
  let props: Record<string, unknown> | null = null
  for (const told of toldFrom(dom)) {
    // A component may hand its id on to what it starts with: it is told by the outermost of them.
    if (told['data-tsv'] === node.id) props = told
    else if (props && told['data-tsv'] === node.parent?.id) break
  }
  return props && readerOf().blockOf(props)
}
