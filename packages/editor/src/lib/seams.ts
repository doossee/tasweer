// A long text of the site, such as an article in Markdown, comes to the page as a whole: its pieces have no tags of their own in the code.
// Finds the places between them, and what the server knows them by.
import type { Model, Seam } from '@/lib/api'
import { besides, line, type Rect, type Tree } from '@/lib/tree'

const TEXTUAL = 'p, li, blockquote, h1, h2, h3, h4, h5, h6, td, th, dt, dd'
/** How far a line stays from the piece that it lies at, where the text ends. */
const NEAR = 4
const isWord = (text: string | null) => /[\p{L}\p{N}]/u.test(text ?? '')

/** What the server can know a piece by: the words at one of its ends, or its picture. */
function sideOf(dom: Element | null, isEnd: boolean, addressOf: (img: Element) => string | null): Seam['prev'] {
  if (!dom) return undefined
  const walker = dom.ownerDocument.createTreeWalker(dom, NodeFilter.SHOW_TEXT)
  const texts: string[] = []
  while (walker.nextNode()) if (isWord(walker.currentNode.nodeValue)) texts.push(line(walker.currentNode.nodeValue))
  if (texts.length) return { words: texts.at(isEnd ? -1 : 0) }
  const img = dom.matches('img') ? dom : dom.querySelector('img')
  const src = img && addressOf(img)
  return src ? { src } : {}
}

/** The first thing on the page that comes after an element, with all that is in it. */
function following(dom: Element): Node | null {
  for (let at: Node | null = dom; at; at = at.parentNode) if (at.nextSibling) return at.nextSibling
  return null
}

/** The code has put this tag on the page itself. */
const isTag = (model: Model, tree: Tree, dom: Element) => {
  const node = tree.byDom.get(dom)
  return Boolean(node?.doms.includes(dom)) && /^[a-z]/.test(model.elements[node!.id]?.tag ?? '')
}

/** The long text that something on the page belongs to: the box whose children are its pieces. */
export function textAround(model: Model, tree: Tree, inside: Element): Element | null {
  // What makes a page of a long text leaves its tags bare, while libraries of components give classes to theirs.
  const holds = (box: Element) => [...box.children].some((dom) => dom.matches(TEXTUAL) && !dom.hasAttribute('class') && !isTag(model, tree, dom))
  let box: Element | null = null
  // A list and a quote are pieces of the text around them.
  for (let dom: Element | null = inside; dom; dom = isTag(model, tree, dom) ? null : dom.parentElement) if (holds(dom)) box = dom
  return box
}

/** The place between two pieces of a long text that is the closest to a point, when there is such a text. `addressOf` tells how the site itself calls a picture. */
export function seamAt(model: Model, tree: Tree, doc: Document, { x, y }: { x: number; y: number }, addressOf: (img: Element) => string | null): { line: Rect; seam: Seam } | null {
  const hit = doc.elementFromPoint(x, y)
  const box = hit && textAround(model, tree, hit)
  if (!box) return null
  const pieces = [...box.children].map((dom) => ({ dom, rect: dom.getBoundingClientRect() })).filter(({ rect }) => rect.width && rect.height)
  const away = pieces.map(({ rect }) => Math.max(rect.top - y, 0, y - rect.bottom))
  const nearest = away.indexOf(Math.min(...away))
  const { top, bottom } = pieces[nearest].rect
  const index = nearest + Number(y > (top + bottom) / 2)
  const [prev, next] = [pieces[index - 1], pieces[index]].map((piece) => (piece && !isTag(model, tree, piece.dom) ? piece : undefined))
  if (!prev && !next) return null
  const sides = [prev, next].flatMap((piece) => piece?.rect ?? [])
  const middle = prev && next ? (prev.rect.bottom + next.rect.top) / 2 : prev ? prev.rect.bottom + NEAR : next!.rect.top - NEAR
  const after = next?.dom ?? following(prev!.dom)
  return {
    line: { left: Math.min(...sides.map((r) => r.left)), right: Math.max(...sides.map((r) => r.right)), top: middle - 1, bottom: middle + 1 },
    seam: { prev: sideOf(prev?.dom ?? null, true, addressOf), next: sideOf(next?.dom ?? null, false, addressOf), ...(after ? besides(after) : { before: [], after: [] }) },
  }
}
