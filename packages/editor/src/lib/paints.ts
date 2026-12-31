// Colours that the code gives to a block by themselves and not in its classes, like those of a chart: what the page shows of them, and what else may stand there.
import { useEffect, useReducer, useRef } from "react"
import { holdsPaint, isPaint } from "tasweer/hues"

import { findPaints, type EditInput, type ElementInfo, type Model, type NamedColors, type Paint, type PaintColor } from "@/lib/api"
import { paint as numbers } from "@/lib/colors"
import { paintName } from "@/lib/names"
import { without, type Look } from "@/lib/preview"
import { lookOf, type TreeNode } from "@/lib/tree"
import { isComponent } from "@/lib/words"

/** A colour of a block, the way the selected copy has it. */
export type Shown = {
  name: string
  /** What it is called there. */
  label: string
  color: PaintColor
  /** The names that the code has for such colours. */
  named: NamedColors | null
  /** The colour on the page. */
  css: string
  /** What of the page has it, and the parts of a copy that do. Nothing when only the component knows what it does with the colour. */
  properties: string[]
  parts(dom: Element): Element[]
  /** A part has it in another property than this. */
  keeps(part: Element, property: string): boolean
}

/** What such a setting is on the page. */
const PROPERTIES: Record<string, string> = { fill: "fill", stroke: "stroke", stopColor: "stopColor", color: "color", background: "backgroundColor", backgroundColor: "backgroundColor" }
const ATTRIBUTES: Record<string, string> = { fill: "fill", stroke: "stroke", stopColor: "stop-color" }

/** Words that are a colour, but not one of its own: an icon is as dark as the words beside it. */
const PASSED = /^(none|currentcolor|transparent|inherit)$/i
/** `var()` may stand for any of them. */
const isColor = (value: unknown) => typeof value === "string" && !PASSED.test(value) && (CSS.supports("color", value) || /^url\(/.test(value))

/** Settings of a tag that are a colour. Those a component has a few names for are no free colours. */
export function paintsIn(model: Model, el: ElementInfo): string[] {
  if (el.icon) return []
  const known = isComponent(model, el) ? model.components[el.component!].props.filter((p) => p.kind === "choice").map((p) => p.name) : []
  return Object.keys(el.props).filter((name) => isPaint(name) && !known.includes(name) && isColor(el.props[name]))
}
const mayHave = (model: Model, el: ElementInfo) => !el.icon && (paintsIn(model, el).length > 0 || el.dynamic.some((name) => isPaint(name) || holdsPaint(name)))

/** What a colour is on the page, when the code says it with a variable. */
const solved = (value: string, dom: Element) => {
  let text = value
  for (let i = 0; i < 4 && text.includes("var("); i++) text = text.replace(/var\((--[\w-]+)[^()]*\)/g, (_, name) => lookOf(dom).getPropertyValue(name).trim())
  return text
}

/** The gradient that a part is filled with, by its steps. */
const stepsOf = (part: Element) => [...(part.ownerDocument.getElementById(part.getAttribute("fill")?.match(/^url\(["']?#([^"')]+)/)?.[1] ?? "")?.querySelectorAll("stop") ?? [])]

/** Something on the page that has a colour, and the property that is it there. */
type Painted = { part: Element; property: string }
/** The parts of a copy that such a setting may be seen on. The words of an axis are filled with the colour of its line. */
function partsIn(dom: Element, property: string): Painted[] {
  const attribute = ATTRIBUTES[property]
  if (!attribute) return [{ part: dom, property }]
  const within = (which: string) => [dom, ...dom.querySelectorAll(which)].filter((part) => part.matches(which))
  const words = property === "stroke" ? within("text").map((part) => ({ part, property: "fill" })) : []
  return [...within(`[${attribute}]`).flatMap((part): Painted[] => {
    const steps = property === "fill" ? stepsOf(part) : []
    return steps.length ? steps.map((part) => ({ part, property: "stopColor" })) : [{ part, property }]
  }), ...words]
}
const colorOf = ({ part, property }: Painted) => lookOf(part)[property as "color"]

const placeOf = ({ places }: PaintColor) => JSON.stringify(places.map(({ file, id, way }) => [file, id, way]))
/** The only colour that a part of a chart has needs no other name. */
function labelOf(el: ElementInfo, { name, part }: Paint, all: Paint[]) {
  const isOnly = el.chart && !name.includes(".") && all.every((one) => one.name === name || one.name.includes("."))
  return (isOnly ? "Цвет" : paintName(name)) + (part ? ", второй цвет" : "")
}

/** The one of the colours that a copy has: by what the page shows, by the name that its data has there, or by its number among its neighbours. */
function pick(paint: Paint, copy: TreeNode, copies: TreeNode[], last: string | null): { color: PaintColor; css: string; properties: string[]; property: string | null } | null {
  const property = PROPERTIES[paint.name.split(".").at(-1)!] ?? null
  const parts = property ? copy.doms.flatMap((dom) => partsIn(dom, property)) : []
  const seen = without(() => parts.map((one) => ({ ...one, css: colorOf(one) })))
  const like = (color: PaintColor) => color.value !== null && seen.find((one) => numbers(one.css) === numbers(solved(color.value!, one.part)))
  const fits = paint.colors.filter(like)
  const names = parts.map(({ part }) => part.getAttribute("name"))
  const row = copies.filter((one) => one.parent === copy.parent)
  const numbered = paint.colors.filter(({ at }) => at !== undefined && !Number.isNaN(Number(at))).length
  const color =
    fits.find(({ at }) => at !== undefined && names.includes(at))
    ?? fits.find(({ at }) => at === String(row.indexOf(copy) % numbered))
    ?? fits[0]
    ?? paint.colors.find((one) => placeOf(one) === last)
    ?? (paint.colors.length === 1 ? paint.colors[0] : null)
  if (!color) return null
  const css = (like(color) || seen[0])?.css || color.value || ""
  return { color, css, properties: [...new Set(seen.filter((one) => numbers(one.css) === numbers(css)).map((one) => one.property))], property }
}

type Found = { paints: Paint[]; sets: NamedColors[] }
/** What the code has said of a block. It is asked anew only when some of the code is another one. */
const known = new WeakMap<Model, Map<string, Found>>()

type Asked = { model: Model; id: string | null; copies: TreeNode[]; copy: number }
/** Colours of the selected block that stand in its code by themselves. */
export function usePaints({ model, id, copies, copy }: Asked): Shown[] {
  const [, renew] = useReducer((n: number) => n + 1, 0)
  const last = useRef(new Map<string, string>())
  const el = id ? model.elements[id] : undefined
  const asks = Boolean(el && mayHave(model, el))
  useEffect(() => {
    if (!id || !asks || known.get(model)?.has(id)) return
    let over = false
    findPaints({ id }).then((found) => {
      known.set(model, (known.get(model) ?? new Map<string, Found>()).set(id, found))
      if (!over) renew()
    }).catch(() => {})
    return () => void (over = true)
  }, [id, asks, model])

  // Until the code after an edit is read, what was known before it still stands.
  const before = useRef<{ id: string | null; found?: Found }>({ id: null })
  if (before.current.id !== id) before.current = { id }
  const answer = (before.current.found = known.get(model)?.get(id ?? "") ?? before.current.found)
  const chosen = copies[copy]
  if (!el || !asks || !answer || !chosen?.doms[0]?.isConnected) return []
  const own = answer.paints.filter(({ name }) => !(name in el.props) || paintsIn(model, el).includes(name))
  return own.flatMap((paint) => {
    const key = `${id} ${copy} ${paint.name} ${paint.part ?? 0}`
    const found = pick(paint, chosen, copies, last.current.get(key) ?? null)
    // A colour that a component gets from the data is no more to be asked about than its other settings.
    if (!found || PASSED.test(found.color.value ?? "") || (found.color.value === null && el.component)) return []
    const { color, css, properties, property } = found
    last.current.set(key, placeOf(color))
    const held = new Map<Element, string>()
    const parts = (dom: Element) => (property ? without(() => partsIn(dom, property).filter((one) => numbers(colorOf(one)) === numbers(css)).map(({ part, property }) => (held.set(part, property), part))) : [])
    const keeps = (part: Element, name: string) => held.get(part) !== name
    return [{ name: paint.name, label: labelOf(el, paint, own), color, named: color.set === undefined ? null : answer.sets[color.set], css, properties, parts, keeps }]
  })
}

/** The look of the page with another colour there. */
export const triedOn = ({ properties }: Shown, css: string): Look | null => (properties.length ? Object.fromEntries(properties.map((property) => [property, css])) : null)

/** The edit that writes another colour: one that has a name there, or any other. */
export function paintEdit(id: string, { name, color, named }: Shown, value: { called: string } | { text: string }): EditInput {
  const [first, ...also] = color.places
  const one = "called" in value ? named!.colors.find((c) => c.name === value.called)! : null
  const next = one ? { said: one.name, ...(one.code === undefined ? { text: one.text } : { code: one.code }) } : { text: (value as { text: string }).text }
  return { type: "paint", name, by: id, ...first, ...(also.length && { also }), ...next }
}
