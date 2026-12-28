// Icons of the site: which one of its set stands somewhere, where the code says so, and what the others look like.
import { useEffect, useState } from "react"
import { splitClass, tokens } from "tasweer/classes"

import { findIcon, SITE, type Changes, type EditInput, type ElementInfo, type IconLook, type IconPlace, type Model } from "@/lib/api"
import { given, stepBy } from "@/lib/properties"
import { blockOf, chainOf, HOST_TAGS, isOpen, isOpenNode, line, lookOf, type Tree, type TreeNode } from "@/lib/tree"

/** A set as the page has it. An icon may go by several names, and the plainest is the first. */
export type IconSet = {
  all: string[][]
  namesOf(type: unknown): string[] | null
  draw(names: string[], look: IconLook): Promise<(string | null)[]>
}
export type Icon = {
  svg: Element
  /** Where it comes from, and what it is called there. Nothing for one that is drawn in the code itself. */
  source: string | null
  names: string[]
  look: IconLook
  /** Its markup for the editor, in the colour of the words around. */
  face: string
  /** The element whose tag draws it, when that can be changed here. */
  by: string | null
  /** Words that stand beside it. */
  about: string
  /** The code that says that it is this one. Several, when only the person can tell which is meant, and none when it is out of sight. */
  places: IconPlace[]
}
export type IconChoice = { source: string; name: string }

/** Which component of the page is which icon, and what an icon looks like, only the page itself can tell. */
const sets = new WeakMap<Document, Map<string, Promise<IconSet | null>>>()
export function setOn(doc: Document, source: string): Promise<IconSet | null> {
  if (!sets.has(doc)) sets.set(doc, new Map())
  const known = sets.get(doc)!
  if (!known.has(source))
    known.set(source, new Promise((done) => {
      const script = Object.assign(doc.createElement("script"), { type: "module", src: `${SITE}@id/__x00__virtual:tasweer-icons/${source}` })
      script.onload = script.onerror = () => done((doc.defaultView as unknown as { tasweerIcons?: Record<string, IconSet> } | null)?.tasweerIcons?.[source] ?? null)
      doc.head.append(script)
    }))
  return known.get(source)!
}

type Fiber = { tag: number; key: string | null; type: unknown; elementType: unknown; memoizedProps: Record<string, unknown> | null; return: Fiber | null }
const fiberOf = (dom: Element) => (dom as unknown as Record<string, Fiber | undefined>)[Object.keys(dom).find((key) => key.startsWith("__reactFiber$")) ?? ""]

/** The icon behind a drawing. A set may build its icons of a general one, so the farthest is meant. */
async function madeBy(svg: Element, sources: string[]) {
  const all = await Promise.all(sources.map(async (source) => ({ source, set: await setOn(svg.ownerDocument, source) })))
  let found: { source: string; set: IconSet; names: string[]; props: Record<string, unknown> | null } | null = null
  for (let fiber = fiberOf(svg)?.return; fiber && !HOST_TAGS.has(fiber.tag); fiber = fiber.return)
    for (const { source, set } of all) {
      const names = set?.namesOf(fiber.elementType) ?? set?.namesOf(fiber.type)
      if (names) found = { source, set: set!, names, props: fiber.memoizedProps }
    }
  return found
}

/** Settings that say where an icon stands, and not how it is drawn. */
const ELSEWHERE = /^(className|style|id|key|ref|role|title|slot|children|tabIndex|on[A-Z].*|aria-.*|data-.*)$/
const lookFrom = (props: Record<string, unknown> | null) =>
  Object.fromEntries(Object.entries(props ?? {}).filter(([name, value]) => /^(string|number|boolean)$/.test(typeof value) && !ELSEWHERE.test(name))) as IconLook
/** In the colour of the words around it. */
const plain = (look: IconLook): IconLook => ({ ...look, color: "currentColor" })

const SAID = ["href", "value", "id", "name", "title", "aria-label", "data-value", "data-key", "data-state"]
/** So far from an icon the words are about something else. */
const [BLOCKS, FIBERS] = [5, 14]
const [LONG, MANY] = [80, 200]
/** Words that stand with an icon on the page and in the data that it is drawn from. The code tells its icons apart by them. */
function wordsBy(svg: Element): string[] {
  const words = new Set<string>()
  const add = (word: unknown) => typeof word === "string" && word.trim() && word.length <= LONG && words.size < MANY && words.add(word.trim())
  let dom: Element | null = svg
  for (let n = 0; dom && n < BLOCKS; n++, dom = dom.parentElement) {
    for (const name of SAID) add(dom.getAttribute(name))
    add(line(dom.textContent))
  }
  let fiber: Fiber | null | undefined = fiberOf(svg)
  for (let n = 0; fiber && n < FIBERS; n++, fiber = fiber.return) {
    add(fiber.key)
    for (const [name, value] of Object.entries(fiber.memoizedProps ?? {})) {
      if (name === "className" || HOST_TAGS.has(fiber.tag)) continue
      if (value && typeof value === "object" && !Array.isArray(value) && !("$$typeof" in value)) Object.values(value).forEach(add)
      else add(value)
    }
  }
  return [...words]
}

/** What an icon is there for is said by the words next to it, or by its hint. */
function aboutOf(svg: Element): string {
  let dom = svg.parentElement
  for (let n = 0; dom && n < BLOCKS; n++, dom = dom.parentElement) {
    const said = line(dom.textContent) || dom.getAttribute("aria-label") || dom.getAttribute("title") || ""
    if (said) return said.length <= LONG ? said : ""
  }
  return ""
}

/** No icon is larger than that, and no line that has one is higher. */
const [LARGE, HIGH] = [96, 72]
const sizeOf = (dom: Element) => { const { width, height } = dom.getBoundingClientRect(); return Math.max(width, height) }
export const isLarge = (dom: Element) => sizeOf(dom) > LARGE
/** The icon that something on the page is, or the only one in it while it is a single line: a button, or a row of a menu. */
export function iconIn(doms: Element[]): Element | null {
  const outer = (dom: Element): Element => { const svg = dom.parentElement?.closest("svg"); return svg ? outer(svg) : dom }
  const all = new Set(doms.flatMap((dom) => (dom.closest("svg") ? [outer(dom.closest("svg")!)] : [...dom.querySelectorAll("svg")].map(outer))))
  const [svg] = all
  if (all.size !== 1) return null
  const whole = doms.some((dom) => svg.contains(dom))
  if (whole) return sizeOf(svg) && !isLarge(svg) ? svg : null
  const { width, height } = doms[0].getBoundingClientRect()
  return width && height && height <= HIGH ? svg : null
}

/** What is asked about an icon: the block that is selected, which it is or which it is in. */
type Asked = { svg: Element; node: TreeNode; model: Model; tree: Tree; entered: string | null }

/** The insides of a closed component are not changed through the block that only shows it. */
const isMine = ({ svg, node, model, entered }: Asked) => ({ id, by, file }: IconPlace) => {
  const el = model.elements[id ?? by ?? ""]
  if (node.doms.some((dom) => svg.contains(dom))) return true
  return el ? isOpen(model, el.owner, entered) : !Object.values(model.components).some((c) => c.file === file && c.system)
}

async function read(asked: Asked): Promise<Icon | null> {
  const { svg, node, model, tree, entered } = asked
  const chain = chainOf(blockOf(tree, svg)).filter((n) => model.elements[n.id])
  const own = chain.filter((n) => n.doms.length === 1 && n.doms[0] === svg)
  const by = (own.find((n) => isOpenNode(model, n, entered)) ?? own.find((n) => n.id === node.id))?.id ?? null
  const about = aboutOf(svg)
  const made = await madeBy(svg, model.icons)
  if (!made) {
    // A drawing of the project's own gives way as a whole.
    if (!by) return null
    const { file, line } = model.elements[by]
    return { svg, source: null, names: [], look: {}, face: svg.outerHTML, by, about, places: [{ file, line, was: null, id: by, words: [] }] }
  }
  const { source, names, set } = made
  const look = lookFrom(made.props)
  const [{ places }, [face]] = await Promise.all([findIcon({ ids: chain.map((n) => n.id), source, names, said: wordsBy(svg) }), set.draw([names[0]], plain(look))])
  const mine = places.filter(isMine(asked))
  return places.length && !mine.length ? null : { svg, source, names, look, face: face ?? svg.outerHTML, by, about, places: mine }
}

/** The icon of the selected block, or of the thing of a list that is meant in it. Null when there is none, or none that is its own. */
export function useIcon(node: TreeNode | null | undefined, item: Element | null, model: Model, tree: Tree | undefined, entered: string | null): Icon | null {
  const svg = node && model.icons.length ? iconIn(item ? [item] : node.doms) : null
  const [icon, setIcon] = useState<Icon | null>(null)
  useEffect(() => {
    if (!svg || !tree) return
    let on = true
    read({ svg, node: node!, model, tree, entered }).then((icon) => on && setIcon(icon), () => {})
    return () => void (on = false)
  }, [svg, node?.id, model.edits, tree, entered])
  return icon?.svg === svg ? icon : null
}

/** Settings that make all icons of a project look like one family. */
const FAMILY = ["size", "variant", "weight", "strokeWidth", "stroke", "color"]
/** What the icons of a set are usually told here, so that a new one looks like the others. */
export function usualLook(model: Model, source: string): IconLook {
  const looks = new Map<string, number>()
  for (const el of Object.values(model.elements)) {
    const look = el.icon === source ? FAMILY.flatMap((name) => (name in el.props ? [[name, el.props[name]]] : [])) : []
    if (look.length) looks.set(JSON.stringify(look), (looks.get(JSON.stringify(look)) ?? 0) + 1)
  }
  const [most] = [...looks].sort((a, b) => b[1] - a[1])
  return most ? Object.fromEntries(JSON.parse(most[0])) : {}
}

/** How the icons of the choice are drawn: like the one that is there, or as is usual here. */
export const lookIn = (model: Model, source: string, icon: Icon | null) => plain(icon?.source === source ? icon.look : usualLook(model, source))

/** The edits that put another icon in these places. */
export function swapsFor(model: Model, icon: Icon, { source, name }: IconChoice, places = icon.places): EditInput[] {
  const from = icon.source && icon.source !== source ? { from: icon.source } : {}
  return places.map(({ id, way, file, was }) => {
    const at = id ? { id } : { file, way: way! }
    if (was !== null) return { type: "icon", ...at, was, name, source, ...from }
    const { size, ...look } = usualLook(model, source)
    // A size that is said by a class stays with it.
    const classes: string[] = tokens(model.elements[id!].className?.classes ?? "")
    const sized = classes.some((cls) => /^(size|w|h)-/.test(splitClass(cls).util))
    return { type: "icon", ...at, was, name, source, props: { ...(!sized && { size: Math.round(icon.svg.getBoundingClientRect().width) || size || 24 }), ...look } }
  })
}

/** Of the names of an icon the one that is like the name of the old one: `HomeIcon` where that was `BellIcon`. */
export const nameLike = (names: string[], old: string | undefined) => names.find((name) => /Icon$/.test(name) === /Icon$/.test(old ?? "")) ?? names[0]

/** `ArrowCircleLeft2` in words. */
export const spaced = (name: string) => name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2")

/** Whether an icon has a place before the words of a block: in a button, a link or a tab that lays out what it holds in a row. */
export function hasWordsInRow(el: ElementInfo, dom: Element | undefined): boolean {
  if (!dom || !(el.texts.length || el.dynamicText) || !line(dom.textContent)) return false
  const { display, flexDirection } = lookOf(dom)
  return display.endsWith("flex") && flexDirection === "row"
}

/** Ways in which some sets draw each of their icons. */
const LOOKS: [set: RegExp, setting: string, usual: string, values: Record<string, string>][] = [
  [/iconsax/, "variant", "Linear", { Linear: "Линии", Outline: "Контур", Broken: "С разрывами", Bold: "Заливка", Bulk: "Два слоя", TwoTone: "Два тона" }],
  [/phosphor/, "weight", "regular", { thin: "Тонкие линии", light: "Лёгкие линии", regular: "Линии", bold: "Жирные линии", fill: "Заливка", duotone: "Два тона" }],
]
export function looksOf(source: string | null | undefined) {
  const [, setting, usual, values] = LOOKS.find(([set]) => source && set.test(source)) ?? []
  return setting ? { setting, usual: usual!, values: values! } : null
}

/** Settings of an icon that have places of their own in the panel: how it is drawn, and its size and colour among the rest of its look if that can be changed. */
export function settledIn(icon: Icon | null | undefined, el: ElementInfo, hasLook: boolean): string[] {
  if (!icon?.source || icon.by !== el.id) return []
  return [looksOf(icon.source)?.setting ?? [], hasLook ? "size" : [], hasLook && el.props.color === "currentColor" ? "color" : []].flat()
}

/** The size of an icon in classes: it is as wide as it is high. */
export function squareOf(classes: string, condition: string, util: string | null, pair: boolean): Changes {
  const when = (one: string | null) => one && (condition ? `${condition}:${one}` : one)
  const size = util?.replace(/^size-/, "") ?? null
  const apart = !pair || ["w", "h"].some((side) => given(classes, [side], condition))
  return { [`${condition}/size`]: apart ? null : when(util), [`${condition}/w`]: apart ? when(size && `w-${size}`) : null, [`${condition}/h`]: apart ? when(size && `h-${size}`) : null }
}

/** An icon that is told its size and its colour by settings gets new ones there: a class beside `size={18}` would say something else than the setting. */
export function told(model: Model, edit: EditInput, icon?: Icon | null): EditInput[] {
  const el: ElementInfo | undefined = edit.type === "class" ? model.elements[edit.target] : undefined
  // The code may choose the icon in another place, and then only the page knows that this is one.
  if (edit.type !== "class" || !el || !(el.icon || (icon?.source && icon.by === el.id))) return [edit]
  const { "/size": size, "/w": w, "/h": h, ...rest } = edit.changes
  const step = stepBy("size", (size ?? w ?? h)?.replace(/^[wh]-/, "size-") ?? "", model.theme)
  const sized = "size" in el.props && step?.px !== undefined
  const coloured = Boolean(edit.changes["/color"]) && "color" in el.props && el.props.color !== "currentColor"
  const changes = sized ? rest : edit.changes
  return [
    ...(sized ? [{ type: "prop" as const, id: el.id, name: "size", value: step.px! }] : []),
    ...(coloured ? [{ type: "prop" as const, id: el.id, name: "color", value: "currentColor" }] : []),
    ...(Object.keys(changes).length ? [{ ...edit, changes }] : []),
  ]
}

const TRIED = "data-tasweer-tried"
const DRAWN = "data-tasweer-drawn"
let trying: Element[] = []
/** Shows another drawing in the place of an icon. What React has put there stays, only out of sight, or the site would break on its next change. */
export function tryIcon(svg: Element | null, markup: string | null) {
  for (const dom of trying) {
    dom.removeAttribute(TRIED)
    dom.querySelector(`:scope > [${DRAWN}]`)?.remove()
  }
  trying = []
  if (!svg?.isConnected || !markup) return
  const doc = svg.ownerDocument
  if (!doc.querySelector(`style[${TRIED}]`)) {
    const style = doc.createElement("style")
    style.setAttribute(TRIED, "")
    style.textContent = `svg[${TRIED}] > :not([${DRAWN}]) { display: none !important }`
    doc.head.append(style)
  }
  const [drawn] = new DOMParser().parseFromString(markup, "text/html").body.children
  const { x = 0, y = 0 } = (svg as SVGSVGElement).viewBox?.baseVal ?? {}
  for (const [name, value] of Object.entries({ x, y, width: "100%", height: "100%", [DRAWN]: "" })) drawn.setAttribute(name, String(value))
  svg.append(doc.importNode(drawn, true))
  svg.setAttribute(TRIED, "")
  trying = [svg]
}
