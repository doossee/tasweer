import { useEffect, useState } from "react"
import { ImageUp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import type { Spot } from "@/lib/photos"

/** The picture that the selected block shows, with its name and size, and the way to put another one there. */
export function PictureField({ picture: { src }, onSwap }: { picture: Spot; onSwap(): void }) {
  const [size, setSize] = useState("")
  useEffect(() => setSize(""), [src])
  const name = src.startsWith("data:") ? "" : decodeURIComponent(src.split(/[?#]/)[0].split("/").at(-1)!)
  return (
    <div data-picture="" className="flex items-center gap-3">
      <img
        src={src}
        alt=""
        className="size-16 shrink-0 rounded-lg border bg-muted object-contain"
        // An SVG may have no size of its own.
        onLoad={({ currentTarget: { naturalWidth: w, naturalHeight: h } }) => setSize(w && h ? `${w} × ${h}` : "")}
      />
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
