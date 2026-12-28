import { useEffect, useState } from "react"
import { Feather, ImageUp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { weighPicture } from "@/lib/api"
import { lighter } from "@/lib/lighter"
import { sourceOf, widthOn } from "@/lib/photos"
import { weightOf } from "@/lib/words"

type Size = { width: number; height: number }
type Weight = { bytes: number | null; /** The same picture in a file that does not hold the page back. */ light: File | null }
const UNKNOWN: Weight = { bytes: null, light: null }
/** The page takes one of several files for its screen, so the one that is seen says little of the others. */
const isOneOfMany = (dom: Element) => dom.hasAttribute("srcset") || dom.parentElement?.localName === "picture"
function fileName(src: string): string {
  const name = src.startsWith("data:") ? "" : src.split(/[?#]/)[0].split("/").at(-1)!
  try {
    return decodeURIComponent(name)
  } catch {
    return name // It has a sign of its own in it: `100%.jpg`.
  }
}

/** The file behind a picture of the page, also after the site has put another one there. */
function useSource(dom: Element) {
  const [src, setSrc] = useState(() => sourceOf(dom))
  useEffect(() => {
    const read = () => setSrc(sourceOf(dom))
    read()
    const watch = new MutationObserver(read)
    watch.observe(dom, { attributes: true })
    // A picture behind a block may stand in the styles of the site.
    watch.observe(dom.ownerDocument.head, { childList: true, subtree: true, characterData: true })
    return () => watch.disconnect()
  }, [dom])
  return src
}

/** How much a file of the project weighs. A lighter one is made only for those that need it, and takes a moment. */
function useWeight(dom: Element, src: string | null, size: Size | null): Weight {
  const [weight, setWeight] = useState(UNKNOWN)
  useEffect(() => {
    setWeight(UNKNOWN)
    if (!src?.startsWith("/") || !size) return
    let gone = false
    const weigh = async () => {
      const { bytes, heavy } = await weighPicture(src)
      if (gone || bytes === null) return
      setWeight({ bytes, light: null })
      if (!heavy || isOneOfMany(dom)) return
      const light = await lighter({ url: src, name: fileName(src), bytes }, widthOn(dom, size))
      if (!gone) setWeight({ bytes, light })
    }
    weigh().catch(() => {}) // Then it is only not told.
    return () => void (gone = true)
  }, [dom, src, size])
  return weight
}

type Props = {
  dom: Element
  onSwap(): void
  onLighten(src: string, file: File): void
}

/** The picture that the selected block shows, with what its file is like, and the ways to put another one there. */
export function PictureField({ dom, onSwap, onLighten }: Props) {
  const src = useSource(dom)
  const [size, setSize] = useState<Size | null>(null)
  useEffect(() => setSize(null), [src])
  const { bytes, light } = useWeight(dom, src, size)
  if (!src) return null
  const name = fileName(src)
  const about = [size?.width && size.height && `${size.width} × ${size.height}`, bytes !== null && weightOf(bytes)].filter(Boolean).join(" · ")
  return (
    <div data-picture="" className="flex items-start gap-3">
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
        <img
          src={src}
          alt=""
          className="see-through max-h-full max-w-full"
          // An SVG may have no size of its own.
          onLoad={({ currentTarget }) => setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <PanelNote className="w-full truncate" title={name}>
          {name}
        </PanelNote>
        {about && <PanelNote className="tabular-nums">{about}</PanelNote>}
        <Button variant="secondary" size="sm" onClick={onSwap}>
          <ImageUp />
          Заменить…
        </Button>
        {light && (
          <Button variant="secondary" size="sm" title="Страница с такой картинкой открывается дольше. На глаз она останется прежней." onClick={() => onLighten(src, light)}>
            <Feather />
            Уменьшить до {weightOf(light.size)}
          </Button>
        )}
      </div>
    </div>
  )
}
