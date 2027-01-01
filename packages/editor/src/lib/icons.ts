// Icons of the site: which one of its set stands somewhere, where the code says so, and what the others look like.
import { useEffect, useState } from "react"
import { splitClass, tokens } from "tasweer/classes"
import { familyOf, isLetters } from "tasweer/iconnames"

import { drawIcons, findIcon, openIcons, SITE, whichIcon, type Changes, type EditInput, type ElementInfo, type IconLook, type IconPlace, type Model } from "@/lib/api"
import { isButton, isFlutter, isMirrored } from "@/lib/flutter"
import { hasStyles, isOfDart, learnFonts, ownFace, stylesOf, titleOf, type Styles } from "@/lib/glyphs"
import { slotOf } from "@/lib/kinds"
import { DRAWN, isLetter, lettersIn, readable } from "@/lib/letters"
import { given, stepBy, stepFor } from "@/lib/properties"
import { blockOf, chainOf, fiberOf, HOST_TAGS, isOpen, isOpenNode, line, lookOf, type Fiber, type Tree, type TreeNode } from "@/lib/tree"

/** A set as the page has it. An icon may go by several names, and the plainest is the first. */
export type IconSet = {
  all: string[][]
  namesOf(type: unknown): string[] | null
  draw(names: string[], look: IconLook): Promise<(string | null)[]>
  /** Its icons know `size`. Without that they are as large as the place lets them be, until a class says otherwise. */
  sized: boolean
  /** Those that the project has already, each as many times as it is there. Only an app tells them. */
  used?: string[]
}
export type Icon = {
  svg: Element
  /** Where it comes from, and what it is called there. Nothing for one that is drawn in the code itself. */
  source: string | null
  /** The one that the code has is the first. */
  names: string[]
  called: string
  look: IconLook
  /** Its markup for the editor, in the colour of the words around. */
  face: string
  /** The element whose tag draws it, when that can be changed here. */
  by: string | null
  /** Words that stand beside it. */
  about: string
  /** The code that says that it is this one. Several, when only the person can tell which is meant, and none when it is out of sight. */
  places: IconPlace[]
  /** Sets that another one can be taken from, its own first. */
  sources: string[]
  /** The same icon in the other styles of its set, where each has a name of its own. */
  kin?: ReturnType<Styles["kin"]>
}
export type IconChoice = { source: string; name: string }

/** Such a size no icon has by itself. */
const PROBE = 17
/** The first of a set may be no icon at all. */
const PROBED = 5
async function known(set: Omit<IconSet, "sized"> | undefined): Promise<IconSet | null> {
  if (!set) return null
  const middle = Math.floor(set.all.length / 2)
  const drawn = await set.draw(set.all.slice(middle, middle + PROBED).map(([name]) => name), { size: PROBE })
  return { ...set, sized: drawn.some((face) => face?.includes(` width="${PROBE}"`)) }
}

/** Which component of the page is which icon, and what an icon looks like, the page itself can tell, or else the server. */
const sets = new WeakMap<object, Map<string, Promise<IconSet | null>>>()
const SERVER = {}
export function setOn(model: Model, doc: Document, source: string): Promise<IconSet | null> {
  const owner = model.drawsIcons ? SERVER : doc
  if (!sets.has(owner)) sets.set(owner, new Map())
  const open = sets.get(owner)!
  if (isFlutter(model)) void learnFonts()
  if (!open.has(source) && model.drawsIcons)
    open.set(source, openIcons(source).then(({ all, used }) => known(all ? { all, used, namesOf: () => null, draw: async (names, look) => (await drawIcons(source, names, look)).drawn ?? names.map(() => null) } : undefined)))
  if (!open.has(source))
    open.set(source, new Promise((done) => {
      const script = Object.assign(doc.createElement("script"), { type: "module", src: `${SITE}@id/__x00__virtual:tasweer-icons/${source}` })
      script.onload = script.onerror = () => done(known((doc.defaultView as unknown as { tasweerIcons?: Record<string, IconSet> } | null)?.tasweerIcons?.[source]))
      doc.head.append(script)
    }))
  return open.get(source)!
}

/** The components between a drawing and the element that it stands in, the nearest first. Those of the server have left their names only, and those of Svelte the place of their tags. */
export function makersOf(model: Model, svg: Element) {
  const makers: { called: string[]; look: IconLook; id?: string }[] = []
  const add = (called: unknown[], props: Record<string, unknown> | null | undefined) => {
    const names = called.filter((name): name is string => typeof name === "string" && name !== "")
    const id = props?.["data-tsv"]
    makers.push({ called: [...new Set(names)], look: lookFrom({ ...(typeof id === "string" && model.elements[id]?.props), ...props }), ...(typeof id === "string" && { id }) })
  }
  const own = fiberOf(svg)
  // In Angular an icon stands in its own tag: `<svg lucideHome>`.
  const id = own?.memoizedProps?.["data-tsv"]
  if (typeof id === "string" && model.elements[id]?.icon) add([], { "data-tsv": id })
  for (let fiber = own; fiber && (fiber === own || !HOST_TAGS.has(fiber.tag)); fiber = fiber.return ?? undefined) {
    if (fiber !== own) add(callsItself(fiber.type), fiber.memoizedProps)
    for (const { name, props } of [...(fiber._debugInfo ?? [])].reverse()) if (name !== undefined) add([name], props)
  }
  return makers
}
type Named = { displayName?: unknown; name?: unknown; render?: Named; type?: Named }
/** What a component says that it is: a function, or one in the wrappings of React. */
const callsItself = (type: unknown) => {
  const one = type as Named | null | undefined
  return [one, one?.render, one?.type, one?.type?.render].flatMap((part) => (part && typeof part !== "string" ? [part.displayName, part.name] : []))
}

type Made = { source: string; set: IconSet; names: string[]; props: Record<string, unknown> | null }
/** The icon behind a drawing: the same one of several sets where only the code tells which it is. A set may build its icons of a general one, so the farthest is meant. */
async function madeBy(model: Model, svg: Element): Promise<Made[]> {
  const sources = model.icons
  if (model.drawsIcons) {
    const { made } = await whichIcon({ sources, svg: untried(svg).outerHTML, makers: makersOf(model, svg) })
    return Promise.all(made.map(async ({ source, names, look }) => ({ source, set: (await setOn(model, svg.ownerDocument, source))!, names, props: look })))
  }
  const all = await Promise.all(sources.map(async (source) => ({ source, set: await setOn(model, svg.ownerDocument, source) })))
  let found: Made | null = null
  for (let fiber = fiberOf(svg)?.return; fiber && !HOST_TAGS.has(fiber.tag); fiber = fiber.return)
    for (const { source, set } of all) {
      const names = set?.namesOf(fiber.elementType) ?? set?.namesOf(fiber.type)
      if (names) found = { source, set: set!, names, props: fiber.memoizedProps }
    }
  return found ? [found] : []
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
    add(line(readable(dom.textContent)))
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
    const said = line(readable(dom.textContent)) || dom.getAttribute("aria-label") || dom.getAttribute("title") || ""
    if (said) return said.length <= LONG ? said : ""
  }
  return ""
}

/** No icon is larger than that, and no line that has one is higher. */
const [LARGE, HIGH] = [96, 72]
const sizeOf = (dom: Element) => { const { width, height } = dom.getBoundingClientRect(); return Math.max(width, height) }
export const isLarge = (dom: Element) => sizeOf(dom) > LARGE
/** The whole drawing that something is a part of, or the letter that stands for one. */
export function drawingAround(dom: Element): Element | null {
  if (isLetter(dom)) return dom
  const svg = dom.closest("svg")
  return svg && ((svg.parentElement && drawingAround(svg.parentElement)) ?? svg)
}
/** The icon that something on the page is, or the only one in it while it is a single line: a button, or a row of a menu. */
export function iconIn(doms: Element[]): Element | null {
  const all = new Set(doms.flatMap((dom) => drawingAround(dom) ?? [...[...dom.querySelectorAll("svg")].map((svg) => drawingAround(svg)!), ...lettersIn(dom)]))
  const [svg] = all
  if (all.size !== 1) return null
  const whole = doms.some((dom) => svg.contains(dom))
  // A letter of a font is an icon however large it is written.
  if (whole) return sizeOf(svg) && (isMirrored(svg) || isLetter(svg) || !isLarge(svg)) ? svg : null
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
  const all = await madeBy(model, svg)
  if (!all.length) {
    const letter = ownFace(svg)
    if (letter) return { svg, source: null, names: [], called: "", look: {}, face: letter, by, about, places: [], sources: model.icons }
    // A drawing of the project's own gives way as a whole.
    if (!by || isLetter(svg)) return null
    const { file, line } = model.elements[by]
    return { svg, source: null, names: [], called: "", look: {}, face: svg.outerHTML, by, about, places: [{ file, line, was: null, id: by, words: [] }], sources: model.icons }
  }
  const said = wordsBy(svg)
  const found = await Promise.all(all.map(({ source, names }) => findIcon({ ids: chain.map((n) => n.id), source, names, said })))
  const at = Math.max(0, found.findIndex(({ places }) => places.length))
  const [{ source, names, set, props }, { places }] = [all[at], found[at]]
  const look = lookFrom(props)
  const [face] = await set.draw([names[0]], plain(look))
  const mine = places.filter(isMine(asked))
  if (places.length && !mine.length) return null
  const was = mine[0]?.was
  // What is only named in the code is drawn by a tag that is not in sight, and that tag tells every icon the same.
  const fits = async (one: string) => (mine.some(({ sources }) => sources) ? mine.every(({ sources }) => sources?.includes(one)) : mine.every(({ id }) => id) || (!isLetters(one) && understands(await setOn(model, svg.ownerDocument, one), one, look, svg)))
  const others = await Promise.all(model.icons.map(async (one) => (one === source || (await fits(one)) ? [one] : [])))
  const styles = hasStyles(source) ? stylesOf(set.all) : null
  return {
    svg, source, look, by, about, places: mine,
    sources: [...new Set([source, ...others.flat()])],
    names: was ? [was, ...names.filter((name) => name !== was)] : names,
    called: calledIn(set, styles?.read(names[0]).base ?? names[0]),
    face: face ?? ownFace(svg) ?? svg.outerHTML,
    kin: styles?.kin(was ?? names[0]),
  }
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
const isSize = (cls: string) => /^(size|w|h)-/.test(splitClass(cls).util)
/** Settings that the sets of an app on React Native have in common. No icon there takes the colour of the words around it. */
const COMMON = ["size", "color"]
/** A letter that is told nothing is half as large as an icon of any other set. */
const LETTER = 24
/** What the icons of a set are usually told here, so that a new one looks like the others. */
export function usualLook(model: Model, source: string): IconLook {
  // The server knows it by the code of the app.
  if (isFlutter(model)) return {}
  const usual = (isOne: (icon: string) => boolean, family: string[]): IconLook | null => {
    const looks = new Map<string, number>()
    for (const el of Object.values(model.elements)) {
      if (!el.icon || !isOne(el.icon)) continue
      const look = family.flatMap((name) => (name in el.props ? [[name, el.props[name]]] : []))
      const sizes = tokens(el.className?.classes ?? "").filter((cls: string) => isSize(cls) && !splitClass(cls).mod)
      if (sizes.length) look.push(["className", sizes.join(" ")])
      if (look.length) looks.set(JSON.stringify(look), (looks.get(JSON.stringify(look)) ?? 0) + 1)
    }
    const [most] = [...looks].sort((a, b) => b[1] - a[1])
    return most ? Object.fromEntries(JSON.parse(most[0])) : null
  }
  const own = usual((icon) => icon === source, FAMILY)
  if (!model.theme.native) return own ?? {}
  const look = own ?? usual(() => true, COMMON) ?? {}
  return isLetters(source) && look.size === undefined ? { size: LETTER, ...look } : look
}
/** The part of it that a drawing shows wherever it is. */
const drawing = ({ className: _, ...look }: IconLook): IconLook => look
/** For a new icon where the styles of the place say how large it is. */
export const unsized = ({ size: _, ...look }: IconLook): IconLook => drawing(look)
const uncoloured = ({ color: _, ...look }: IconLook): IconLook => look

/** How the icons of the choice are drawn: like the one that is there, or as is usual here. */
export const lookIn = (model: Model, source: string, icon: Icon | null) => plain(icon?.source === source ? icon.look : drawing(usualLook(model, source)))

/** What an icon of the project's sets looks like on this page, for the editor. */
export async function faceOf(model: Model, doc: Document, { source, name }: IconChoice): Promise<string | null> {
  const set = model.icons.includes(source) ? await setOn(model, doc, source) : null
  const [face] = (await set?.draw([name], lookIn(model, source, null))) ?? []
  return face ?? null
}

/** How a new one looks in the place of an old one. */
export async function drawnAs(model: Model, icon: Icon, { source, name }: IconChoice): Promise<string | null> {
  const set = await setOn(model, icon.svg.ownerDocument, source)
  const look = source === icon.source ? icon.look : drawing(usualLook(model, source))
  // In an app it is as large as the old one, and of the same colour.
  const [face] = (await set?.draw([name], model.theme.native ? { ...look, size: sideOf(icon), color: inkOf(icon) } : look)) ?? []
  return face ?? null
}

/** A set that is nothing but files, `@tabler/icons/outline/*.svg`: whatever its tags are told goes into the drawing as it is. */
const isFiles = (source: string) => source.endsWith("/*.svg")
/** Settings that only some sets know. The others hand them on to the page, where `stroke="1.5"` is a colour that does not exist. */
const ONLY: Record<string, RegExp> = { variant: /iconsax/, weight: /phosphor/, mirrored: /phosphor/, stroke: /tabler/, absoluteStrokeWidth: /lucide/ }
const knows = (set: IconSet | null, source: string, name: string) => (name === "size" ? Boolean(set?.sized) : !ONLY[name] || (ONLY[name].test(source) && !isFiles(source)))

/** How large an icon of the page is. A letter is as large as it is written, however wide it is. */
const sideOf = ({ svg }: Pick<Icon, "svg">) => Math.round(isLetter(svg) ? parseFloat(lookOf(svg).fontSize) : svg.getBoundingClientRect().width) || LETTER
/** What colour an icon in an app has. A drawing says that in its lines. */
const inkOf = ({ svg, look }: Icon) => (isLetter(svg) ? lookOf(svg).color : (look.color ?? "currentColor"))

/** Whether something else than its own attribute says how large a drawing is: a class, or the styles of the place. */
function isSizedOutside(svg: Element) {
  if (isLetter(svg)) return false
  const said = svg.getAttribute("width") ?? ""
  const own = parseFloat(said) * (said.endsWith("em") ? parseFloat(lookOf(svg).fontSize) : 1)
  return !said || Math.abs(own - svg.getBoundingClientRect().width) > 1
}
/** Whether an icon of a set does with what the code tells this one, where that cannot be changed. */
const understands = (set: IconSet | null, source: string, look: IconLook, svg: Element) => (Boolean(set?.sized) || isSizedOutside(svg)) && (typeof look.stroke !== "number" || knows(set, source, "stroke"))

/** Whether the styles of a place say how large the icons in it are. In most buttons they do. */
export function sizesIcons(dom: Element): boolean {
  const probe = dom.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "svg")
  probe.setAttribute("width", String(PROBE))
  dom.append(probe)
  const { width } = lookOf(probe)
  probe.remove()
  return width !== `${PROBE}px`
}

/** The edits that put another icon in these places. One of another set, or in the place of a drawing, is told how to look in the way of its set, and is as large as the old one. */
export async function swapsFor(model: Model, icon: Icon, { source, name }: IconChoice, places = icon.places): Promise<EditInput[]> {
  const isOther = icon.source !== source
  // A letter of a font has nothing to be told but which one it is, and its size and colour are those of any other text.
  if (isFlutter(model)) return places.map(({ id, way, file, was }) => ({ type: "icon", ...(id ? { id } : { file }), way: way!, was, name, source, ...(icon.source && isOther && { from: icon.source }) }))
  const set = isOther ? await setOn(model, icon.svg.ownerDocument, source) : null
  const [face] = isOther ? ((await set?.draw([name], {})) ?? []) : []
  return places.flatMap(({ id, way, file, was }): EditInput[] => {
    const edit = { type: "icon" as const, ...(id ? { id, ...(way && { way }) } : { file, way: way! }), was, name, source, ...(icon.source && isOther && { from: icon.source }) }
    const el = id && isOther ? model.elements[id] : null
    if (!el) return [edit]
    const usual = unsized(usualLook(model, source))
    // In an app the tag says the colour for itself, or it is black, and so is the new one.
    const look = model.theme.native && was !== null ? uncoloured(usual) : usual
    const tells = (name: string) => was !== null && (name in el.props || el.dynamic.includes(name))
    const tell = (name: string, value: IconLook[string] | null): EditInput => ({ type: "prop", id: el.id, name, value })
    const strange = ["size", ...Object.keys(ONLY)].filter((name) => tells(name) && !knows(set, source, name))
    const added = Object.entries(look).filter(([name]) => !tells(name) || strange.includes(name))
    const slot = slotOf(model, el, icon.svg)
    const classes = slot?.classes ?? ""
    const width = sideOf(icon)
    const isSized = tokens(classes).some(isSize) || isSizedOutside(icon.svg) || (tells("size") && knows(set, source, "size")) || face?.includes(` width="${width}"`)
    const step = !isSized && !set?.sized && slot ? stepFor("size", String(width), model.theme) : null
    if (!isSized && !step) added.unshift(...(set?.sized ? ["size"] : ["width", "height"]).map((name): [string, number] => [name, width]))
    return [
      was === null ? { ...edit, props: Object.fromEntries(added) } : edit,
      ...(was === null ? [] : [...strange.filter((name) => !added.some(([other]) => other === name)).map((name) => tell(name, null)), ...added.map(([name, value]) => tell(name, value))]),
      ...(slot && step ? [{ type: "class" as const, target: slot.target, picked: slot.picked, changes: squareOf(classes, "", step.util, model.theme.pair) }] : []),
    ]
  })
}

/** Of the names of an icon the one that the code has already, or one like the others there: `HomeIcon` beside `BellIcon`. */
export function nameIn(model: Model, source: string, names: string[], icon: Icon | null): string {
  const used = [...(icon?.source === source ? icon.names.slice(0, 1) : []), ...Object.values(model.elements).flatMap((el) => (el.icon === source ? [String(isLetters(source) ? el.props.name : el.tag)] : []))]
  return names.find((name) => used.includes(name)) ?? names.find((name) => /Icon$/.test(name) === /Icon$/.test(used[0] ?? "")) ?? names[0]
}

/** What nearly all names of a set have says nothing of any of them: `Fa` in `FaHeart`, `Icon` in `HeartIcon`. */
const SHARED = 0.9
const shared = new WeakMap<IconSet, RegExp | null>()
function sharedIn(set: IconSet): RegExp | null {
  if (!shared.has(set)) {
    const [first = ""] = set.all[Math.floor(set.all.length / 2)] ?? []
    const found = [/^[A-Z][a-z]+\d?(?=[A-Z\d])/, /[A-Z][a-z]+$/].flatMap((end) => {
      const [word] = first.match(end) ?? []
      const all = word && new RegExp(end.source.startsWith("^") ? `^${word}(?=[A-Z\\d])` : `(?<=.)${word}$`)
      return all && set.all.filter(([name]) => all.test(name)).length > SHARED * set.all.length ? [all] : []
    })
    shared.set(set, found[0] ?? null)
  }
  return shared.get(set)!
}

/** The name of an icon in words: "Arrow Circle Left 2" for `ArrowCircleLeft2`, `arrow_circle_left_2` and `arrow-circle-left-2`. */
export const calledIn = (set: IconSet, name: string) =>
  name.replace(sharedIn(set) ?? "", "").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2").replace(/[_-]/g, " ").replace(/(^| )[a-z]/g, (letter) => letter.toUpperCase())

/** Sets that come in one package, by its folders. */
const FOLDERS: Record<string, string> = { ai: "Ant Design", bi: "Boxicons", bs: "Bootstrap", fa: "Font Awesome", fa6: "Font Awesome 6", fi: "Feather", hi: "Heroicons", hi2: "Heroicons 2", io: "Ionicons", io5: "Ionicons 5", lu: "Lucide", md: "Material", pi: "Phosphor", ri: "Remix", tb: "Tabler" }
/** "Material Community" for `MaterialCommunityIcons`, but "Evil Icons" and "Ionicons" as these are. */
const wordsOf = (family: string) => family.replace(/([a-z])(?=[A-Z\d])/g, "$1 ").replace(/^(Material.*) Icons$/, "$1")
/** What sets are called: "Lucide" for `lucide-react`, and "Heroicons" for `@heroicons/react/24/outline` when there is no other of that family. */
export function titlesOf(sources: string[]): Map<string, string> {
  const words = sources.map((source): string[] => {
    if (isOfDart(source)) return titleOf(source)
    if (isLetters(source)) return [wordsOf(familyOf(source).tag), familyOf(source).home]
    const folder = source.match(/^react-icons\/(.+)/)?.[1]
    if (folder) return [FOLDERS[folder] ?? folder]
    const parts = source.replace(/^@/, "").replace(/^react-native-/, "").split("/").filter((part, i) => !/^(react|icons-react)(-native)?$/.test(part) && !(isFiles(source) && i && /^(icons|svg|dist|assets|\*\.svg)$/.test(part))).map((part) => part.replace(/-(react(js|-native)?|icons|static)\b/g, ""))
    return [parts[0][0].toUpperCase() + parts[0].slice(1), ...parts.slice(1)]
  })
  return new Map(sources.map((source, i) => [source, words.filter(([name]) => name === words[i][0]).length > 1 ? words[i].join(" ") : words[i][0]]))
}

/** How high an icon looks right beside words: a little higher than their letters, in steps of four pixels as icons are drawn. */
export const sideBeside = (dom: Element) => Math.max(12, Math.round((parseFloat(lookOf(dom).fontSize) * 1.2) / 4) * 4)

/** Whether an icon has a place before the words of a block: in a button, a link or a tab that lays out what it holds in a row. */
export function hasWordsInRow(el: ElementInfo, dom: Element | undefined): boolean {
  if (!dom || !(el.texts.length || el.dynamicText) || !line(dom.textContent)) return false
  const { display, flexDirection } = lookOf(dom)
  return display.endsWith("flex") && flexDirection === "row"
}
/**
 * The element of the code that an icon goes into then. A button may be drawn by the link inside of it, which has the words: `<Button asChild><Link>`.
 * @param what the name of something else that is as small, `smallName`: a row of a list in an app has places for several such things
 */
export function rowOf(model: Model, node: TreeNode | undefined, what: string | null = "icon"): string | null {
  const el = node && model.elements[node.id]
  // The words in such a widget are pressed first, and stand for it.
  const isWords = el?.texts.length || el?.dynamicText
  const place = [node, el?.alone && isWords ? node!.parent : null, el?.grip ? chainOf(node!).find((one) => one.id === el.grip) : null].find((one) => one && what && model.elements[one.id]?.spots?.includes(what))
  if (place || what !== "icon") return place?.id ?? null
  // The words of a button are a widget of their own in an app, and what holds only them gets a row for both.
  if (isFlutter(model)) {
    const holder = el?.parent ? model.elements[el.parent] : undefined
    return [el, el?.texts.length ? holder : undefined].find((one) => one && isButton(one))?.id ?? null
  }
  for (let at = node; at && model.elements[at.id]; at = at.children[0]) {
    const el = model.elements[at.id]
    if (hasWordsInRow(el, at.doms[0])) return el.id
    if (!el.props.asChild) break
  }
  return null
}

/** Ways in which some sets draw each of their icons. */
const LOOKS: [set: RegExp, setting: string, usual: string, values: Record<string, string>][] = [
  [/iconsax/, "variant", "Linear", { Linear: "Линии", Outline: "Контур", Broken: "С разрывами", Bold: "Заливка", Bulk: "Два слоя", TwoTone: "Два тона" }],
  [/phosphor/, "weight", "regular", { thin: "Тонкие линии", light: "Лёгкие линии", regular: "Линии", bold: "Жирные линии", fill: "Заливка", duotone: "Два тона" }],
]
export function looksOf(source: string | null | undefined) {
  const [, setting, usual, values] = LOOKS.find(([set]) => source && !isOfDart(source) && set.test(source) && !isFiles(source)) ?? []
  return setting ? { setting, usual: usual!, values: values! } : null
}

/** Settings of an icon that have places of their own in the panel: how it is drawn, and its size and colour among the rest of its look if that can be changed. In an app they are its look themselves, with `isSaid`, and a word says which one it is. */
export function settledIn(icon: Icon | null | undefined, el: ElementInfo, hasLook: boolean, isSaid = false): string[] {
  if (!icon?.source || icon.by !== el.id) return []
  return [looksOf(icon.source)?.setting ?? [], isLetters(icon.source) ? "name" : [], hasLook || isSaid ? "size" : [], isSaid ? ["width", "height"] : [], isSaid || (hasLook && el.props.color === "currentColor") ? "color" : []].flat()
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
  if (isFlutter(model)) return [edit]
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
let trying: Element[] = []
/** Reads what a drawing of the page says, without the one that is tried in its place. */
export function untried(svg: Element): Element {
  const copy = svg.cloneNode(true) as Element
  copy.removeAttribute(TRIED)
  copy.querySelector(`:scope > [${DRAWN}]`)?.remove()
  return copy
}
/** Shows another drawing in the place of an icon, or of the same one on several screens. What React has put there stays, only out of sight, or the site would break on its next change. */
export function tryIcon(svg: Element | Element[] | null, markup: string | null) {
  for (const dom of trying) {
    dom.removeAttribute(TRIED)
    dom.querySelector(`:scope > [${DRAWN}]`)?.remove()
  }
  trying = markup ? [svg ?? []].flat().filter((dom) => dom.isConnected) : []
  for (const dom of trying) {
    const doc = dom.ownerDocument
    if (!doc.querySelector(`style[${TRIED}]`)) {
      const style = doc.createElement("style")
      style.setAttribute(TRIED, "")
      // A letter is left where it is, unseen, and keeps the place as wide as it was.
      style.textContent = `svg[${TRIED}] > :not([${DRAWN}]) { display: none !important } :not(svg)[${TRIED}] { position: relative !important; -webkit-text-fill-color: transparent !important }`
      doc.head.append(style)
    }
    const [drawn] = new DOMParser().parseFromString(markup!, "text/html").body.children
    // An app is only told which letter it is to write. The letter itself would be read as words of the page.
    if (isMirrored(dom)) drawn.replaceChildren()
    const { x = 0, y = 0 } = (dom as SVGSVGElement).viewBox?.baseVal ?? {}
    const { fontSize } = lookOf(dom)
    const place = isLetter(dom) ? { style: `position: absolute; left: 50%; top: 50%; width: ${fontSize}; height: ${fontSize}; transform: translate(-50%, -50%); overflow: visible` } : { x, y, width: "100%", height: "100%" }
    for (const [name, value] of Object.entries({ ...place, [DRAWN]: "" })) drawn.setAttribute(name, String(value))
    dom.append(doc.importNode(drawn, true))
    dom.setAttribute(TRIED, "")
  }
}
