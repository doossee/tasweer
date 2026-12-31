// Finding by typing: what fits the words that are typed, and where the site itself says them.
import type { LucideIcon } from "lucide-react"
import { piecesOf } from "tasweer/slots"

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

/** What the site calls its pages: by the links of its menus, then by the heading of a page that has been open, then by any link. */
const names = { menu: new Map<string, string>(), own: new Map<string, string>(), link: new Map<string, string>() }
const MENU = "nav, aside, header, [role=navigation], [role=menu]"
/** A plus before a name or an arrow after it is not a part of it. */
const named = (text: string | null) => {
  const name = line(text ?? "").replace(/^[^\p{L}\p{N}«"(]+|[\s→›»←‹…]+$/gu, "")
  return /\p{L}/u.test(name) && name.length <= 40 ? name : null
}
/** What each element inside says. One phrase of the code may be several texts in a row. */
const phrasesOf = (node: Node): string[] =>
  [...node.childNodes].reduce<string[]>((texts, child) => {
    if (child.nodeType !== 3) return [...texts, ...phrasesOf(child)]
    return child.previousSibling?.nodeType === 3 ? [...texts.slice(0, -1), texts.at(-1) + child.nodeValue!] : [...texts, child.nodeValue!]
  }, [])
const solid = (text: string) => text.replace(/\s/g, "").length
/** The first line of a heading, its parts a space apart. What stands beside it, such as a badge, is on another line here. */
function headOf(heading: HTMLElement) {
  const most = solid(heading.innerText.trim().split("\n")[0])
  let head = ""
  for (const text of phrasesOf(heading)) if (solid(head) < most) head += ` ${text}`
  return head
}
const onSite = ({ pathname }: { pathname: string }) => `/${pathname.slice(SITE.length)}`
/** The home page of a site that stands in a folder may have no slash at its end. */
const isOnSite = ({ pathname }: { pathname: string }) => `${pathname}/`.startsWith(SITE)
export function learnPages(doc: Document) {
  for (const a of doc.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (a.origin !== location.origin || !isOnSite(a) || a.pathname.startsWith(`${SITE}__tasweer`) || a.hasAttribute("download")) continue
    const [seen, name] = [names[a.closest(MENU) ? "menu" : "link"], named(a.textContent) ?? named(a.ariaLabel) ?? named(a.title)]
    if (name && !seen.has(onSite(a))) seen.set(onSite(a), name)
  }
  const heading = doc.querySelector("h1")
  const own = heading && named(headOf(heading))
  // Its words may still have been on their way when the page was looked at first. One that is being loaded anew has left its window, and its address with it.
  if (own && doc.location && isOnSite(doc.location)) names.own.set(onSite(doc.location), own)
}
/** Addresses that have been seen on the site, the ones of its menus first. */
const seen = () => [...new Set(Object.values(names).flatMap((found) => [...found.keys()]))]

const isOpenPart = (part: string) => /^[:$]/.test(part)
/** ":slug*" at the end of a route stands for as many parts as there are, and ":slug+" for one at least. */
const OPEN_END = /\/:[\w-]+([*+])$/
const partsOf = (path: string) => path.replace(/[?#].*$/, "").split("/").filter(Boolean)
/** "/tenants/:id" is the address of "/tenants/42". */
function isAt(route: string, path: string) {
  const [, end] = route.match(OPEN_END) ?? []
  const [asked, given] = [partsOf(route.replace(OPEN_END, "")), partsOf(path)]
  const isLong = end ? given.length >= asked.length + Number(end === "+") : given.length === asked.length
  return isLong && asked.every((part, i) => isOpenPart(part) || part === given[i])
}
/** Every route of the site, once they have been asked for. */
let all: string[] = []
export const learnRoutes = (routes: string[]) => void (all = routes)
/** What each part of a route leaves open. Of two that fit an address a router takes the one that says more of it, and an open end is the last. */
const openness = (route: string) => partsOf(route).map((part) => (!isOpenPart(part) ? 0 : OPEN_END.test(`/${part}`) ? 2 : 1)).join("")
/** Whether what is open at this address is a page of one of these routes. */
export const isAmong = (routes: string[], path: string) =>
  routes.some((route) => isAt(route, path) && !all.some((other) => !routes.includes(other) && isAt(other, path) && openness(other) < openness(route)))
/** Where a page of the router can be opened. One of many like it needs an address that has been seen. */
function addressOfPage(route: string): string | null {
  const least = route.endsWith("*") ? route.replace(OPEN_END, "") || "/" : route
  if (!partsOf(least).some(isOpenPart) && isAmong([route], least)) return least
  return seen().find((path) => isAmong([route], path)) ?? null
}
/** The page that leads to one of many: "/tenants" for "/tenants/:id". */
const wayTo = (route: string) => {
  const parts = partsOf(route)
  return `/${parts.slice(0, parts.findIndex(isOpenPart)).join("/")}`
}
/** Which of these to open: the page that is open already, one whose address is known, or the page that leads to them. */
export const pageOf = (routes: string[], current: string) => (isAmong(routes, current) ? current : (routes.flatMap((route) => addressOfPage(route) ?? [])[0] ?? wayTo(routes[0])))
export const pageName = (path: string) => {
  const at = path.replace(/[?#].*$/, "")
  return names.menu.get(at) ?? names.own.get(at) ?? names.link.get(at)
}
/** A part of an address that only a machine reads. */
const isKey = (part: string) => /^([\da-f]{8}-[\da-f-]{27}|(?=.*\d)[\da-z]{16,}|\d{5,})$/i.test(part)
/** What a page is called where there is little room, also when nobody has given it a name. */
export const placeName = (path: string) => pageName(path) ?? path.replace(/[?#].*$/, "").split("/").map((part) => (isKey(part) ? "…" : part)).join("/")

/** Pages that can be opened: first as they stand in the menus of the site, then the others that the router knows. */
export function pagesOf(routes: string[], current: string): string[] {
  const open = seen().filter((path) => !routes.length || isAmong(routes, path))
  return [...new Set([...open, ...routes.flatMap((route) => addressOfPage(route) ?? []), ...(routes.length ? [] : [current])])]
}

const cleared = (text: string) => line(text.replace(/<\/?[\w-]+\s*\/?>/g, ""))
/** A phrase as a person sees it: what the code puts in is not known here. "@tasweer" may be just that. */
export const asShown = (text: string) => piecesOf(cleared(text)).map((piece, i) => (i % 2 && !piece.startsWith("@") ? "…" : piece)).join("")
/** Whether words on a page are this phrase, whatever the code has put into it. */
export function likeness(text: string) {
  const parts = piecesOf(cleared(text)).map((part, i) => (i % 2 ? ".*" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  const pattern = new RegExp(`^${parts.join("")}$`, "iu")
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
