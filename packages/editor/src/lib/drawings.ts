// Drawings that are written in the code itself, as `<svg>`: which of them a file can take the place of, and how the old one is seen there.
import type { Model, Standing } from "@/lib/api"
import { isFlutter } from "@/lib/flutter"
import { isLarge, untried } from "@/lib/icons"
import { isLetter } from "@/lib/letters"
import { rgba } from "@/lib/rgba"
import { blockOf, chainOf, isOpenNode, lookOf, type Tree } from "@/lib/tree"

export const isDrawing = (dom: Element) => dom.localName === "svg"

/** Blocks of the page that show nothing but this drawing, the nearest first. */
const blocksOf = (tree: Tree, svg: Element) => chainOf(blockOf(tree, svg)).filter(({ doms }) => doms.length === 1 && doms[0] === svg)
export const waysTo = (tree: Tree, svg: Element) => blocksOf(tree, svg).map(({ id }) => id)

const known = new WeakMap<Model["elements"], Set<string>>()
/** Components that draw something themselves, or through another one. */
function drawers({ elements }: Model): Set<string> {
  if (!known.has(elements)) {
    const own = Object.values(elements).filter((el) => el.owner)
    const found = new Set(own.flatMap((el) => (el.drawing || el.icon ? [el.owner!] : [])))
    for (let was = 0; was !== found.size; ) {
      was = found.size
      for (const el of own) if (el.component && found.has(el.component)) found.add(el.owner!)
    }
    known.set(elements, found)
  }
  return known.get(elements)!
}

/**
 * Whether a file can take the place of a drawing. A chart is made by the code, and what a component keeps closed is no matter of the page, unless
 * it is as large as a picture.
 */
export function canReplace(model: Model, tree: Tree, svg: Element, entered: string | null): boolean {
  // The phones of an app on React Native know no tags of a page, and a file is shown there only by what shows pictures.
  if (isFlutter(model) || model.theme.native || isLetter(svg)) return false
  const blocks = blocksOf(tree, svg).filter(({ id }) => model.elements[id])
  const all = blocks.map(({ id }) => model.elements[id])
  const isDrawn = all[0]?.tag === "svg" ? all[0].drawing : all.some((el) => el.drawing || el.icon || drawers(model).has(el.component ?? ""))
  return Boolean(isDrawn) && (isLarge(svg) || blocks.some((node) => isOpenNode(model, node, entered)))
}

/** So much of what its lines say tells one drawing from another. */
const TOLD = 1000
/** What the lines of a drawing say. The server knows it by that among others of the same component. */
export const linesOf = (svg: Element) =>
  [...untried(svg).querySelectorAll("[d], [points]")].map((line) => line.getAttribute("d") ?? line.getAttribute("points")).join("|").replace(/\s+/g, "").slice(0, TOLD)
/** All that a drawing says of itself. It is the same on every screen. */
export const saidBy = (svg: Element) => untried(svg).outerHTML

/** Whether the styles of the site say something of a drawing, whatever its own tag says. */
function isTold(svg: Element, name: string, probe: string, read: () => string) {
  const own = svg.getAttribute(name)
  svg.setAttribute(name, probe)
  const isElse = read() !== probe
  if (own === null) svg.removeAttribute(name)
  else svg.setAttribute(name, own)
  return isElse
}

/** How a drawing is seen on the page, for the one that takes its place. */
export function standingOf(svg: Element): Standing {
  const look = lookOf(svg)
  const { style } = svg as SVGElement
  const { width, height } = svg.getBoundingClientRect()
  const [moving, around] = [style.transition, look.color]
  // On its way from one colour to the other it would have neither.
  style.transition = "none"
  const on: Standing["on"] = {}
  for (const name of ["fill", "stroke"] as const) if (isTold(svg, name, "rgb(1, 2, 3)", () => look[name])) on[name] = look[name] === around ? "currentColor" : look[name]
  if (isTold(svg, "stroke-width", "7px", () => look.strokeWidth)) on.strokeWidth = look.strokeWidth
  const loose = !svg.hasAttribute("width") && !isTold(svg, "width", "7px", () => look.width)
  style.transition = moving
  if (!svg.getAttribute("style")) svg.removeAttribute("style")
  return { size: [Math.round(width) || 24, Math.round(height) || 24], on, loose }
}

/** A drawing may have so many parts that its likeness is better without their classes. */
const MANY = 300
const LOOKS = ["fill", "stroke", "stroke-width", "opacity"]
/** The drawing as a picture of its own, in the colours that it has on the page. */
export function likenessOf(svg: Element): string {
  const copy = untried(svg)
  const { width, height } = svg.getBoundingClientRect()
  const [parts, copies] = [svg, copy].map((one) => [one, ...one.querySelectorAll("*")])
  for (const [i, part] of copies.entries()) {
    if (i && (copies.length > MANY || !part.hasAttribute("class"))) continue
    const look = lookOf(parts[i])
    part.setAttribute("style", [...(i ? [] : ["color"]), ...LOOKS].map((name) => `${name}: ${look.getPropertyValue(name)}`).join("; "))
  }
  copy.setAttribute("width", String(Math.round(width)))
  copy.setAttribute("height", String(Math.round(height)))
  return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
}

/** What tells a design program how a shape is painted. The usual of these need not be said. */
const PAINTED: Record<string, string> = { fill: "", stroke: "none", "stroke-width": "1", "stroke-linecap": "butt", "stroke-linejoin": "miter", opacity: "1" }
/** What a drawing says to the page, and to nobody else. */
const FOR_PAGE = /^(class|role|focusable|tabindex|(data|aria)-.*)$/
/** The code of a drawing for the clipboard, as large and in the same colours as it is on the page: other programs know nothing of its styles, and read only plain colours. */
export function codeOf(svg: Element): string {
  const copy = untried(svg) as SVGElement
  const { width, height } = svg.getBoundingClientRect()
  const [parts, copies] = [svg, copy].map((one) => [one, ...one.querySelectorAll<SVGElement>("*")])
  for (const [i, part] of (copies as SVGElement[]).entries()) {
    const look = lookOf(parts[i])
    const isDressed = !i || part.hasAttribute("class") || part.hasAttribute("style")
    for (const [name, usual] of Object.entries(PAINTED)) {
      const value = look.getPropertyValue(name).replace(/px$/, "")
      const said = part.getAttribute(name)
      if (value.startsWith("url(") || !(isDressed ? said !== null || value !== usual : said?.toLowerCase() === "currentcolor")) continue
      part.style.removeProperty(name)
      if (!/^(fill|stroke)$/.test(name) || value === "none") part.setAttribute(name, value)
      else {
        const [r, g, b, a] = rgba(value)
        part.setAttribute(name, `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`)
        if (a < 1) part.setAttribute(`${name}-opacity`, a.toFixed(2))
      }
    }
    for (const { name } of [...part.attributes]) if (FOR_PAGE.test(name)) part.removeAttribute(name)
    if (!part.getAttribute("style")) part.removeAttribute("style")
  }
  copy.setAttribute("width", String(Math.round(width)))
  copy.setAttribute("height", String(Math.round(height)))
  return new XMLSerializer().serializeToString(copy)
}

/** A picture as a drawing, to be tried in the place of another one. */
export const drawnFrom = (url: string, { width, height }: { width: number; height: number }) =>
  `<svg viewBox="0 0 ${width} ${height}"><image href="${url.replace(/"/g, "%22")}" width="${width}" height="${height}" /></svg>`
