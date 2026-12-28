import { useEffect, useState } from "react"
import { ImageUp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { sourceOf } from "@/lib/photos"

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

/** The picture that the selected block shows, with its name and size, and the way to put another one there. */
export function PictureField({ dom, onSwap }: { dom: Element; onSwap(): void }) {
  const src = useSource(dom)
  const [size, setSize] = useState("")
  useEffect(() => setSize(""), [src])
  if (!src) return null
  const name = src.startsWith("data:") ? "" : decodeURIComponent(src.split(/[?#]/)[0].split("/").at(-1)!)
  return (
    <div data-picture="" className="flex items-center gap-3">
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
        <img
          src={src}
          alt=""
          className="see-through max-h-full max-w-full"
          // An SVG may have no size of its own.
          onLoad={({ currentTarget: { naturalWidth: w, naturalHeight: h } }) => setSize(w && h ? `${w} × ${h}` : "")}
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <PanelNote className="w-full truncate" title={name}>
          {[name, size].filter(Boolean).join(" · ")}
        </PanelNote>
        <Button variant="secondary" size="sm" onClick={onSwap}>
          <ImageUp />
          Заменить…
        </Button>
      </div>
    </div>
  )
}
