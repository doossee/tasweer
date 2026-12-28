// Finding by typing: what fits the words that are typed, and where the site itself says them.
import type { LucideIcon } from "lucide-react"

import { SITE, type Model } from "@/lib/api"
import { line, reachable, type Tree, type TreeNode } from "@/lib/tree"

export type Item = {
  id: string
  label: string
  /** What tells it from others, or says more of it. */
  note?: string
  icon: LucideIcon
  /** Other words it is looked for by. */
  words?: string
  keys?: string
  /** It is open now. */
  on?: boolean
  run(): void
}
export type Group = { name: string; items: Item[] }

const plain = (text: string) => text.toLowerCase().replaceAll("ё", "е")
const wordsIn = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

const LATIN = "`qwertyuiop[]asdfghjkl;'zxcvbnm,."
const RUSSIAN = "ёйцукенгшщзхъфывапролджэячсмитьбю"
/** The same keys in the other layout: "ckjb" is "слои". */
export const retyped = (text: string) =>
  [...text.toLowerCase()].map((c) => (LATIN.includes(c) ? RUSSIAN[LATIN.indexOf(c)] : RUSSIAN.includes(c) ? LATIN[RUSSIAN.indexOf(c)] : c)).join("")

/** How well an item fits what is typed: 5 when its name begins with it, down to 1, and 0 when it does not. */
function fit({ label, words = "" }: Pick<Item, "label" | "words">, typed: string) {
  const asked = wordsIn(typed)
  if (!asked.length) return 0
  // An address is typed from its beginning too.
  if ([label, words].some((name) => plain(name).startsWith(plain(typed).trim()))) return 5
  const own = wordsIn(label)
  const all = [...own, ...wordsIn(words)]
  return Math.min(
    ...asked.map((one) =>
      own.some((w) => w.startsWith(one)) ? 4
      : all.some((w) => w.startsWith(one)) ? 3
      : one.length > 2 && all.some((w) => w.includes(one)) ? 2
      // "правка" is close enough to "правки".
      : one.length > 3 && all.some((w) => w.startsWith(one.slice(0, -1))) ? 1
      : 0
    )
  )
}

/** Whether a name fits what is typed, in either layout. With nothing typed everything does. */
export const fits = (label: string, words: string, typed: string) => !typed.trim() || [typed, retyped(typed)].some((t) => fit({ label, words }, t) > 0)

const MANY = 6
/** What fits of each group, best first, together with how good the best is. */
export function pickFrom(groups: Group[], typed: string): (Group & { best: number })[] {
  const other = retyped(typed)
  return groups.flatMap(({ name, items }) => {
    const fits = items.map((item) => ({ item, how: Math.max(fit(item, typed), fit(item, other) - 0.5) })).filter((f) => f.how > 0)
    fits.sort((a, b) => b.how - a.how)
    return fits.length ? [{ name, items: fits.slice(0, MANY).map((f) => f.item), best: fits[0].how }] : []
  })
}

/** A long text around the words that were looked for. */
export function excerpt(text: string, typed: string, most = 80) {
  if (text.length <= most) return text
  const at = Math.max(0, plain(text).indexOf(plain(typed).trim()) - most / 3)
  const from = at ? text.lastIndexOf(" ", at) + 1 : 0
  return `${from ? "…" : ""}${text.slice(from, from + most)}${from + most < text.length ? "…" : ""}`
}

/** What links of the site call its pages. A menu comes before the rest of a page, so its names win. */
const names = new Map<string, string>()
export function learnPages(doc: Document) {
  for (const a of doc.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (a.origin !== location.origin || !a.pathname.startsWith(SITE) || a.pathname.startsWith(`${SITE}__tasweer`) || a.hasAttribute("download")) continue
    const path = `/${a.pathname.slice(SITE.length)}`
    const name = line(a.textContent)
    if (/\p{L}/u.test(name) && name.length <= 40 && !names.has(path)) names.set(path, name)
  }
}

const isOpenPart = (part: string) => /^[:$]/.test(part)
const partsOf = (path: string) => path.replace(/[?#].*$/, "").split("/").filter(Boolean)
/** "/tenants/:id" is the address of "/tenants/42". */
function isAt(route: string, path: string) {
  const [asked, given] = [partsOf(route), partsOf(path)]
  return asked.length === given.length && asked.every((part, i) => isOpenPart(part) || part === given[i])
}
/** Where a page of the router can be opened. One of many like it needs an address that has been seen. */
function addressOfPage(route: string): string | null {
  if (!partsOf(route).some(isOpenPart)) return route
  return [...names.keys()].find((path) => isAt(route, path)) ?? null
}
/** The page that leads to one of many: "/tenants" for "/tenants/:id". */
const wayTo = (route: string) => {
  const parts = partsOf(route)
  return `/${parts.slice(0, parts.findIndex(isOpenPart)).join("/")}`
}
export const isAmong = (routes: string[], path: string) => routes.some((route) => isAt(route, path))
/** Which of these to open: the page that is open already, one whose address is known, or the page that leads to them. */
export const pageOf = (routes: string[], current: string) => (isAmong(routes, current) ? current : (routes.flatMap((route) => addressOfPage(route) ?? [])[0] ?? wayTo(routes[0])))
export const pageName = (path: string) => names.get(path.replace(/[?#].*$/, ""))

/** Pages that can be opened: first as they stand in the menus of the site, then the others that the router knows. */
export function pagesOf(routes: string[], current: string): string[] {
  const seen = [...names.keys()].filter((path) => !routes.length || isAmong(routes, path))
  return [...new Set([...seen, ...routes.flatMap((route) => addressOfPage(route) ?? []), ...(routes.length ? [] : [current])])]
}

const SLOT = /\{\{?[^}]+\}\}?/
const cleared = (text: string) => line(text.replace(/<\/?[\w-]+\s*\/?>/g, ""))
/** A phrase as a person sees it: what the code puts in is not known here. */
export const asShown = (text: string) => cleared(text).split(SLOT).join("…")
/** Whether words on a page are this phrase, whatever the code has put into it. */
export function likeness(text: string) {
  const parts = cleared(text).split(SLOT).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  const pattern = new RegExp(`^${parts.join(".*")}$`, "iu")
  return (shown: string) => pattern.test(shown)
}

export type Said = { text: string; node: TreeNode }
const SPOKEN = ["placeholder", "aria-label", "title", "alt"]
/** Blocks of the page that say something like this, as a click would select them. Those that are not seen now are left out. */
export function saidOn(model: Model, { doc, tree }: { doc: Document; tree: Tree }, test: (shown: string) => boolean, most: number): Said[] {
  const found: Said[] = []
  const take = (el: Element, text: string) => {
    if (!text || !test(text) || !el.getClientRects().length) return
    let dom: Element | null = el
    while (dom && !tree.byDom.has(dom)) dom = dom.parentElement
    const own = dom && tree.byDom.get(dom)!
    const node = own && (reachable(model, own, null) ?? (model.elements[own.id] ? own : null))
    if (node && !found.some((f) => f.node === node && f.text === text)) found.push({ text, node })
  }
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  while (found.length < most && walker.nextNode()) {
    const el = walker.currentNode.parentElement!
    if (/^(script|style)$/.test(el.localName) || walker.currentNode !== [...el.childNodes].find((n) => n.nodeType === 3)) continue
    // A sentence with a number in it is several pieces of text.
    take(el, line(el.childElementCount ? walker.currentNode.nodeValue : el.textContent))
  }
  for (const el of doc.body.querySelectorAll(SPOKEN.map((a) => `[${a}]`).join())) {
    if (found.length >= most) break
    for (const a of SPOKEN) take(el, line(el.getAttribute(a)))
  }
  return found
}
/** A test for words that hold what is typed, in either layout. */
export function holding(typed: string) {
  const [one, other] = [typed, retyped(typed)].map((t) => plain(t).trim())
  return (shown: string) => plain(shown).includes(one) || (other.length > 2 && plain(shown).includes(other))
}
