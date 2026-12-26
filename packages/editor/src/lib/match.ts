// Compares a hand-written element with every look of a system component, by computed style.
import type { ComponentInfo } from './api'

export type Cell = { id: string; component: string; props: Record<string, unknown>; children: string | null; icon?: boolean; label?: string }
export type StageWindow = Window & { tasweerStage?: { ready?: boolean; render(spec: { sections: { title: string; cells: Cell[] }[] }): void } }
export type Match = { props: Record<string, string>; score: number; differs: string[] }

type Look = { bg: number[]; backdrop: number[]; color: number[]; border: number[] | null; radius: number; height: number; padding: number; font: number; weight: number }

const canvas = document.createElement('canvas')
canvas.width = canvas.height = 1
const ctx = canvas.getContext('2d', { willReadFrequently: true })!

function rgba(color: string): number[] {
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b, a / 255]
}

/** What shows through an element without a background of its own. */
function backdrop(el: Element): number[] {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const color = rgba(e.ownerDocument.defaultView!.getComputedStyle(e).backgroundColor)
    if (color[3] > 0.95) return color
  }
  return [255, 255, 255, 1]
}

function look(el: Element): Look {
  const s = el.ownerDocument.defaultView!.getComputedStyle(el)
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

/** Every combination of variants, without icon-only sizes. */
export function samples(c: ComponentInfo): Cell[] {
  let combos: Record<string, string>[] = [{}]
  for (const [group, values] of Object.entries(c.cva?.groups ?? {})) {
    const names = Object.keys(values).filter((v) => !v.startsWith('icon'))
    combos = combos.flatMap((combo) => names.map((v) => ({ ...combo, [group]: v })))
  }
  return combos.map((props) => ({ id: `${c.key} ${JSON.stringify(props)}`, component: c.key, props, children: c.empty ? null : 'Текст' }))
}

/** Best look of `component` for this element, measured against samples rendered in the lab frame. */
export function bestMatch(el: Element, component: ComponentInfo, lab: Document): Match | null {
  const mine = look(el)
  const all = samples(component).flatMap((cell) => {
    const dom = lab.querySelector(`[data-cell="${CSS.escape(cell.id)}"]`)?.firstElementChild
    return dom ? [{ props: cell.props as Record<string, string>, ...compare(mine, look(dom)) }] : []
  })
  const top = (list: typeof all) => list.reduce<(typeof all)[number] | null>((a, b) => (a && a.score >= b.score ? a : b), null)
  const best = top(all)
  if (!best || best.sameFill || !component.cva?.defaults.variant) return best
  // No variant has this colour: a chance likeness to "destructive" would mislead, so offer the default.
  return top(all.filter((m) => m.props.variant === component.cva!.defaults.variant))
}
