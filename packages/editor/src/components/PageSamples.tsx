import { useEffect, useRef } from "react"

import { findShapes, type ComponentInfo, type Model } from "@/lib/api"
import { copyOn, kitOf, samplesOver, sayerOf, type Lack } from "@/lib/samples"
import type { Look } from "@/lib/stage"

/** `isOnPage` tells whether a copy of the component stands behind the samples. "none": the page cannot make any. */
export type Shown = { state: "coming" | "on" | "none"; lack: Lack; isOnPage: boolean }
export const COMING: Shown = { state: "coming", lack: null, isOnPage: false }

/** The page has mostly changed in several places at once. */
const SOON = 150
/** So much of its time at most goes into looking for the copy again. */
const SHARE = 10
/** A component gets its look a little after it is told what to look like. */
const SETTLED = 400

type Props = { doc: Document; model: Model; component: ComponentInfo; look: Look; /** A part of the copy that they are made after. */ near: Element | null; onChange(shown: Shown): void }
/** Keeps the samples of a component over a page as long as it is here itself. */
export function PageSamples(props: Props) {
  const { doc, model, component: { key }, look } = props
  const latest = useRef(props)
  latest.current = props
  const draw = useRef<(() => void) | null>(null)
  useEffect(() => {
    const { near } = latest.current
    const tell = (shown: Shown) => latest.current.onChange(shown)
    let [isOver, timer, checking, took, stop] = [false, 0, 0, 0, () => {}]
    const start = async () => {
      let before: string | undefined
      const find = () => copyOn(doc, (id) => latest.current.model.elements[id]?.component === key, near, before)
      const [kit, shapes] = await Promise.all([kitOf(doc), findShapes([key]).then(({ shapes }) => shapes[key] ?? undefined, () => undefined)])
      const type = kit && (find()?.type ?? (await kit.components[key]?.().catch(() => null)))
      const say = kit && (await sayerOf(kit))
      const id = latest.current.component.usages[0]
      if (isOver) return
      if (!type) return tell({ ...COMING, state: "none" })
      const samples = samplesOver(doc, kit, say!)
      draw.current = () => {
        const from = performance.now()
        const { component, look } = latest.current
        const copy = find()
        before = copy?.id ?? before
        samples.show(component, look, copy, { type, id, shapes })
        took = performance.now() - from
        clearTimeout(checking)
        checking = window.setTimeout(() => tell({ state: "on", lack: samples.lack(), isOnPage: Boolean(copy) }), SETTLED)
        return tell({ state: "on", lack: null, isOnPage: Boolean(copy) })
      }
      draw.current()
      const watch = new MutationObserver((records) => {
        if (!timer && records.some(({ target }) => !samples.holder.contains(target))) timer = window.setTimeout(() => ((timer = 0), draw.current?.()), Math.max(SOON, took * SHARE))
      })
      watch.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, characterData: true })
      stop = () => {
        watch.disconnect()
        samples.stop()
      }
    }
    void start()
    return () => {
      isOver = true
      draw.current = null
      clearTimeout(timer)
      clearTimeout(checking)
      stop()
      // The next ones have to come first too.
      tell(COMING)
    }
  }, [doc, key])
  useEffect(() => draw.current?.(), [model, look])
  return null
}
