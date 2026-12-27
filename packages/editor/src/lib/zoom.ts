// A closer look at the site. Its frame keeps its size and layout, only the picture of it grows, as on Figma's canvas.
import { useSyncExternalStore } from "react"

import type { Rect } from "@/lib/tree"

/** How much closer, and where the frame's corner has moved to, in pixels of the canvas. */
export type Zoom = { by: number; x: number; y: number }
type Point = { x: number; y: number }
type Frame = { width: number; height: number; /** What is selected there, at usual size. */ target(): Rect | null }

const WHOLE: Zoom = { by: 1, x: 0, y: 0 }
const CLOSEST = 8
const STEP = 1.5

const zooms = new Map<string, Zoom>()
const frames = new Map<string, Frame>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const zoomOf = (name: string) => zooms.get(name) ?? WHOLE
export const useZoom = (name: string) => useSyncExternalStore(subscribe, () => zoomOf(name))

/** The site always fills its frame: there is nothing to see past its edges. */
function set(name: string, { by, x, y }: Zoom) {
  const frame = frames.get(name)
  if (!frame) return
  const within = (at: number, size: number) => Math.min(0, Math.max(size * (1 - by), at))
  const next = by <= 1.01 ? WHOLE : { by, x: within(x, frame.width), y: within(y, frame.height) }
  const now = zoomOf(name)
  if (now.by === next.by && now.x === next.x && now.y === next.y) return
  zooms.set(name, next)
  listeners.forEach((listener) => listener())
}

/** Called on every draw, since the frame changes its size together with the window. */
export function keepFrame(name: string, frame: Frame) {
  const was = frames.get(name)
  frames.set(name, frame)
  if (was && (was.width !== frame.width || was.height !== frame.height)) set(name, zoomOf(name))
}
export function dropFrame(name: string) {
  frames.delete(name)
  zooms.delete(name)
}

/** What is at the point stays there. */
function zoomAt(name: string, times: number, at: Point) {
  const { by, x, y } = zoomOf(name)
  const next = Math.min(CLOSEST, Math.max(1, by * times))
  set(name, { by: next, x: at.x - ((at.x - x) / by) * next, y: at.y - ((at.y - y) / by) * next })
}

/** Puts a part of the site in the middle. */
function centre(name: string, rect: Rect, by: number) {
  const { width, height } = frames.get(name)!
  set(name, { by, x: width / 2 - ((rect.left + rect.right) / 2) * by, y: height / 2 - ((rect.top + rect.bottom) / 2) * by })
}

/** Brings a selected part into sight when it is outside of what can be seen. */
export function showIn(name: string, rect: Rect) {
  const frame = frames.get(name)
  const { by, x, y } = zoomOf(name)
  if (!frame || by === 1) return
  if (rect.right * by + x < 0 || rect.left * by + x > frame.width || rect.bottom * by + y < 0 || rect.top * by + y > frame.height) centre(name, rect, by)
}

export const zoomOut = (name: string) => set(name, WHOLE)
export function zoomStep(name: string, closer: boolean) {
  const frame = frames.get(name)
  if (!frame) return
  const { by, x, y } = zoomOf(name)
  const rect = frame.target()
  const at = rect && { x: ((rect.left + rect.right) / 2) * by + x, y: ((rect.top + rect.bottom) / 2) * by + y }
  const seen = at && at.x >= 0 && at.x <= frame.width && at.y >= 0 && at.y <= frame.height
  zoomAt(name, closer ? STEP : 1 / STEP, seen ? at : { x: frame.width / 2, y: frame.height / 2 })
}
/** As close to the selected element as it still fits with some room around. */
export function zoomToSelected(name: string) {
  const frame = frames.get(name)
  const rect = frame?.target()
  if (!frame || !rect) return false
  const fits = Math.min(frame.width / Math.max(1, rect.right - rect.left), frame.height / Math.max(1, rect.bottom - rect.top)) * 0.6
  centre(name, rect, Math.min(CLOSEST / 2, Math.max(1, fits)))
}

/** A pinch or ⌘ with the wheel brings closer, a plain wheel moves over what has been brought closer. Returns what is left of the movement for the site itself. */
export function onZoomWheel(name: string, e: WheelEvent, at: Point): { dx: number; dy: number } {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault()
    // A mouse wheel moves by a hundred at once, a pinch by a few.
    zoomAt(name, Math.exp(-Math.max(-20, Math.min(20, e.deltaY)) / 100), at)
    return { dx: 0, dy: 0 }
  }
  const was = zoomOf(name)
  if (was.by === 1) return { dx: e.deltaX, dy: e.deltaY }
  set(name, { ...was, x: was.x - e.deltaX, y: was.y - e.deltaY })
  const now = zoomOf(name)
  return { dx: e.deltaX - (was.x - now.x), dy: e.deltaY - (was.y - now.y) }
}
