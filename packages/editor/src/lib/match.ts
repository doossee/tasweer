// Compares a hand-written element with every look of a system component, by computed style.
import type { ComponentInfo } from './api'
import { rgba } from './rgba'
import { lookOf } from './tree'
import { everyLook, fillOf, given } from './variants'

/** `more` is what it is told in the place of what it would get from a page. Without that it may do better. */
export type Cell = { id: string; component: string; /** The constructor that makes it, where it is a widget. */ way?: string; props: Record<string, unknown>; more?: Record<string, unknown>; children: string | null; icon?: boolean; label?: string }
export type Match = { props: Record<string, string>; score: number; differs: string[] }
/** One that is less like it would look another way there, and is not offered at every press. */
export const isLike = (match: Match | null) => !match || match.score >= 0.6

type Look = { bg: number[]; backdrop: number[]; color: number[]; border: number[] | null; radius: number; height: number; padding: number; font: number; weight: number }

/** What shows through an element without a background of its own. */
function backdrop(el: Element): number[] {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const color = rgba(lookOf(e).backgroundColor)
    if (color[3] > 0.95) return color
  }
  return [255, 255, 255, 1]
}

function look(el: Element): Look {
  const s = lookOf(el)
  const height = el.getBoundingClientRect().height
  const width = parseFloat(s.borderTopWidth)
  const border = rgba(s.borderTopColor)
  return {
    bg: rgba(s.backgroundColor), backdrop: backdrop(el), color: rgba(s.color),
    border: width > 0 && border[3] > 0 ? border : null,
    radius: Math.min(parseFloat(s.borderTopLeftRadius) || 0, height / 2),
    height, padding: parseFloat(s.paddingLeft), font: parseFloat(s.fontSize), weight: Number(s.fontWeight),
  }
}

const sameColor = (a: number[], b: number[]) => {
  const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  return Math.max(0, 1 - d / 160)
}
const sameSize = (a: number, b: number, range: number) => Math.max(0, 1 - Math.abs(a - b) / range)

function compare(a: Look, b: Look) {
  const border = !a.border && !b.border ? 1 : a.border && b.border ? sameColor(a.border, b.border) : 0
  // A transparent sample would show the page behind this very element.
  const seen = (l: Look) => (l.bg[3] < 0.05 ? a.backdrop : l.bg)
  const parts: [string, number, number][] = [
    ['фон', 3, sameColor(seen(a), seen(b))],
    ['цвет текста', 2, sameColor(a.color, b.color)],
    ['рамка', 1.5, border],
    ['скругление', 1, sameSize(a.radius, b.radius, 12)],
    ['высота', 1.5, sameSize(a.height, b.height, 16)],
    ['отступы', 1, sameSize(a.padding, b.padding, 16)],
    ['размер текста', 1, sameSize(a.font, b.font, 6)],
    ['насыщенность', 0.5, sameSize(a.weight, b.weight, 300)],
  ]
  const total = parts.reduce((sum, [, w]) => sum + w, 0)
  return {
    sameFill: sameColor(seen(a), seen(b)) > 0.5,
    score: parts.reduce((sum, [, w, v]) => sum + w * v, 0) / total,
    differs: parts.filter(([, , v]) => v < 0.97).map(([name]) => name),
  }
}

/** The component in everything that it can look like. */
export const samples = (c: ComponentInfo): Cell[] => everyLook(c).map((look) => ({ id: `${c.key} ${JSON.stringify(look)}`, component: c.key, props: given(c.cva, look), more: fillOf(c), children: c.empty ? null : 'Текст' }))

/** An island of Astro is only around its component. One that only a browser could make says so itself when that has failed too. */
const isAround = (el: Element) => /^astro-(island|slot)$/.test(el.localName) && (el.childElementCount > 0 || el.getAttribute('client') !== 'only')
/** The tag of a component of Angular has nothing of its own as a rule: all that is seen is the one block in it. */
function isBare(el: Element) {
  if (!el.localName.includes('-') || el.childElementCount !== 1 || [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue!.trim())) return false
  const { backgroundColor, borderTopWidth, paddingLeft } = lookOf(el)
  return rgba(backgroundColor)[3] < 0.05 && !parseFloat(borderTopWidth) && !parseFloat(paddingLeft)
}
/** What can be seen of a sample: its component and then the caption, if it has one. */
export const drawnIn = (cell: Element): Element[] => [...cell.children].flatMap((one) => (/^(script|style|link|template)$/.test(one.localName) ? [] : isAround(one) || isBare(one) ? drawnIn(one) : [one]))

/** Best look of `component` for this element, measured against samples rendered in the lab frame. */
export function bestMatch(el: Element, component: ComponentInfo, lab: Document): Match | null {
  const mine = look(el)
  const all = samples(component).flatMap((cell) => {
    const sample = lab.querySelector(`[data-cell="${CSS.escape(cell.id)}"]`)
    const [dom] = sample ? drawnIn(sample) : []
    return dom ? [{ props: Object.fromEntries(Object.entries(cell.props).map(([group, value]) => [group, String(value)])), ...compare(mine, look(dom)) }] : []
  })
  const top = (list: typeof all) => list.reduce<(typeof all)[number] | null>((a, b) => (a && a.score >= b.score ? a : b), null)
  const best = top(all)
  if (!best || best.sameFill || !component.cva?.defaults.variant) return best
  // No variant has this colour: a chance likeness to "destructive" would mislead, so offer the default.
  return top(all.filter((m) => m.props.variant === component.cva!.defaults.variant))
}
