import { useEffect, useRef } from "react"

import type { Shown } from "@/components/PageSamples"
import { makeSamples, type ComponentInfo, type Model } from "@/lib/api"
import { brightnessOn, mirrorOf } from "@/lib/flutter"
import { rgba } from "@/lib/rgba"
import { paperUnder } from "@/lib/samples"
import { sectionsOf, STATE, type Look } from "@/lib/stage"
import { chainOf, type Tree } from "@/lib/tree"

/** How often the app is asked what has come of its samples. */
const OFTEN = 60
/** So long it may take to get there. One that has no pages to lay them over never does. */
const PATIENCE = 6000

/** `0xFFRRGGBB`, as the app says a colour. */
const numberOf = (color: string) => {
  const [r, g, b, a = 1] = rgba(color)
  return ((Math.round(a * 255) << 24) | (r << 16) | (g << 8) | b) >>> 0
}

type Props = { doc: Document; model: Model; component: ComponentInfo; look: Look; /** A part of the copy that they are made after. */ near: Element | null; /** The page as it was before they came. */ page: Tree | undefined; onChange(shown: Shown): void }
/** On how many screens samples are shown. All of them have the same code. */
let screens = 0
/** Has an app show the samples of a component over its page as long as it is here itself. The app makes them, and the server writes the code for that. */
export function AppSamples(props: Props) {
  const { doc, model, component, look } = props
  const latest = useRef(props)
  latest.current = props
  const sections = sectionsOf(component, look)
  const spec = JSON.stringify(sections)
  /** The copy of the component on the page that the samples are like, as it was before they lay over it. What is behind it goes with the theme that the app had then. */
  const copy = useRef<{ id: string; paper: number; width: number; theme: string } | null>(null)
  useEffect(() => {
    const { near, page, component: { key } } = latest.current
    const isCopy = ({ id }: { id: string }) => model.elements[id]?.component === key
    const own = near && page?.byDom.get(near)
    const node = (own && chainOf(own).find(isCopy)) ?? page?.all.find((n) => isCopy(n) && n.doms[0]?.isConnected)
    const dom = node?.doms[0]
    copy.current = node ? { id: node.id, paper: dom ? numberOf(paperUnder(dom, doc)) : 0, width: dom?.getBoundingClientRect().width ?? 0, theme: brightnessOn(doc) } : null
    screens++
    return () => {
      mirrorOf(doc)?.sample(null)
      if (!--screens) void makeSamples({ key: null }).catch(() => {})
      // The next ones have to come first too.
      latest.current.onChange({ state: "coming", lack: null, isOnPage: false })
    }
  }, [doc, component.key])
  useEffect(() => {
    let [isOver, timer, told] = [false, 0, ""]
    const isOnPage = Boolean(copy.current)
    const tell = (shown: Omit<Shown, "isOnPage">) => {
      if (told === JSON.stringify(shown)) return
      told = JSON.stringify(shown)
      latest.current.onChange({ ...shown, isOnPage })
    }
    const all = sections.flatMap(({ cells }) => cells)
    const start = async () => {
      const made = await makeSamples({ key: component.key, cells: all.map(({ id, props, way }) => ({ id, props, way })), id: copy.current?.id }).catch(() => null)
      if (isOver) return
      if (!mirrorOf(doc) || !made || made.number === null) return tell({ state: "none", lack: "data" })
      const { number, lacks = [], same = [] } = made
      // A switch that changes nothing in the code of a sample is not worth one, and of what there is to choose from all is shown.
      const rows = sections.map(({ title, cells }) => ({ title, cells: cells.filter(({ id }, i) => !i || !(lacks.includes(id) || (title === STATE && same.includes(id)))) }))
      const shown = rows.flatMap(({ cells }) => cells).map(({ id }) => id)
      let theme: string | null = null
      const lay = () => {
        if (theme === brightnessOn(doc)) return
        theme = brightnessOn(doc)
        mirrorOf(doc)?.sample({
          number, paper: (theme === copy.current?.theme && copy.current.paper) || null, width: copy.current?.width || null,
          rows: rows.map(({ title, cells }) => ({ title, cells: cells.map(({ id, label = "", look }) => ({ id, label, look: JSON.stringify(look) })) })),
        })
      }
      lay()
      const until = Date.now() + PATIENCE
      const look = () => {
        lay()
        const said = mirrorOf(doc)?.samples
        if (!said || said.version < number) return Date.now() > until && tell({ state: "none", lack: "data" })
        const isAmong = (ids: string[]) => shown.every((id) => ids.includes(id))
        tell({ state: "on", lack: isAmong(said.lacks) ? "data" : isAmong([...said.lacks, ...said.blanks]) ? "place" : null })
      }
      timer = window.setInterval(look, OFTEN)
    }
    void start()
    return () => {
      isOver = true
      clearInterval(timer)
    }
  }, [doc, component.key, spec])
  return null
}
