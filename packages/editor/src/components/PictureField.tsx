import { useEffect, useState } from "react"
import { Crop, Download, Feather, ImageOff, ImageUp, Move } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { findNamed, weighPictures, type Model } from "@/lib/api"
import { isDrawing, likenessOf } from "@/lib/drawings"
import { useCut } from "@/lib/framing"
import { lighter } from "@/lib/lighter"
import { bentTo, fileName, hostOf, isOneOfMany, seenUrl, sourceOf, spotOf, tooWide, widthOn } from "@/lib/photos"
import type { Tree } from "@/lib/tree"
import { weightOf } from "@/lib/words"

/** What the button that moves a picture is for. */
export const MOVE = "Картинка не помещается в рамку целиком. Выберите, что в ней видно"
/** And the one that gives it its shape back. */
export const UNBEND = "Картинка заполнит своё место, а лишнее обрежется"

/** And the one that brings it from another site. */
export const TAKE = "Файл будет в вашем проекте и не пропадёт, если другой сайт его уберёт"

type Size = { width: number; height: number }
type Weight = { bytes: number | null; /** The same picture in a file that does not hold the page back. */ light: File | null }
const UNKNOWN: Weight = { bytes: null, light: null }

const lookAt = (dom: Element) => (isDrawing(dom) ? likenessOf(dom) : sourceOf(dom))
/** The file behind a picture of the page, also after the site has put another one there. A drawing of the code is a picture without one. */
function useSource(dom: Element) {
  const [src, setSrc] = useState(() => lookAt(dom))
  useEffect(() => {
    const read = () => setSrc(lookAt(dom))
    read()
    const watch = new MutationObserver(read)
    watch.observe(dom, isDrawing(dom) ? { attributes: true, childList: true, subtree: true } : { attributes: true })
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
      const [{ bytes, heavy, itself }] = await weighPictures([src])
      if (gone || bytes === null) return
      setWeight({ bytes, light: null })
      if (!heavy || isOneOfMany(dom)) return
      const light = await lighter({ url: src, name: fileName(src), bytes, itself }, widthOn(dom, size))
      if (!gone) setWeight({ bytes, light })
    }
    weigh().catch(() => {}) // Then it is only not told.
    return () => void (gone = true)
  }, [dom, src, size])
  return weight
}

/** The other site that the code takes the picture from. What a server sends has its place there. */
function useHost(dom: Element, src: string | null, tree: Tree | undefined): string | null {
  const [host, setHost] = useState<string | null>(null)
  useEffect(() => {
    setHost(null)
    const spot = hostOf(src) && !isOneOfMany(dom) && tree && spotOf(dom, tree)
    if (!spot) return
    let gone = false
    findNamed([spot]).then(([named]) => gone || setHost(named ? hostOf(src) : null), () => {}) // Then it is only not told.
    return () => void (gone = true)
  }, [dom, src])
  return host
}

type Props = {
  model: Model
  tree: Tree | undefined
  dom: Element
  onSwap(): void
  onMove(): void
  /** Gives it its own shape back. */
  onUnbend(): void
  onLighten(src: string, file: File): void
  /** Makes it a file of the project. */
  onTake(): Promise<unknown>
}

/** The picture that the selected block shows, with what its file is like, and the ways to put another one there. */
export function PictureField({ model, tree, dom, onSwap, onMove, onUnbend, onLighten, onTake }: Props) {
  const src = useSource(dom)
  const url = src && seenUrl(model, src)
  /** One that the browser has already may be here before anything else is done about it. */
  const [seen, setSeen] = useState<{ url: string; size: Size | null } | null>(null)
  const { size = null } = (seen?.url === url && seen) || {}
  const closed = seen?.url === url && !size
  const { bytes, light } = useWeight(dom, src, size)
  const cut = useCut(dom, model)
  const host = useHost(dom, src, tree)
  const [taking, setTaking] = useState(false)
  if (!src || !url) return null
  const name = isDrawing(dom) ? "Рисунок в коде" : fileName(src)
  const wide = size && tooWide(dom, src, size)
  const bent = size && !isOneOfMany(dom) && bentTo(dom, src, size)
  const about = [size?.width && size.height && `${size.width} × ${size.height}`, bytes !== null && weightOf(bytes)].filter(Boolean).join(" · ")
  return (
    <div data-picture="" className="flex items-start gap-3">
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {closed ? (
          <ImageOff className="size-5 text-muted-foreground" />
        ) : (
          <img
            src={url}
            alt=""
            className="see-through max-h-full max-w-full"
            // An SVG may have no size of its own.
            onLoad={({ currentTarget }) => setSeen({ url, size: { width: currentTarget.naturalWidth, height: currentTarget.naturalHeight } })}
            onError={() => setSeen({ url, size: null })}
          />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <PanelNote className="w-full truncate" title={name}>
          {name}
        </PanelNote>
        {about && <PanelNote className="tabular-nums">{about}</PanelNote>}
        {host && (
          <PanelNote className="w-full truncate" title={src}>
            С сайта {host}
          </PanelNote>
        )}
        {closed && <PanelNote>Этот файл не открывается</PanelNote>}
        {wide && <PanelNote>На странице она шире, {wide}, и поэтому выглядит размыто</PanelNote>}
        {bent && <PanelNote>На странице она {bent.width} × {bent.height}, и пропорции искажены</PanelNote>}
        <div className="flex flex-wrap gap-1.5">
          <Button variant="secondary" size="sm" onClick={onSwap}>
            <ImageUp />
            Заменить…
          </Button>
          {cut && (
            <Button variant="secondary" size="sm" title={MOVE} onClick={onMove}>
              <Move />
              Сдвинуть
            </Button>
          )}
        </div>
        {bent && (
          <Button variant="secondary" size="sm" title={UNBEND} onClick={onUnbend}>
            <Crop />
            Вернуть пропорции
          </Button>
        )}
        {host && !closed && (
          <Button variant="secondary" size="sm" title={TAKE} disabled={taking} onClick={() => (setTaking(true), void onTake().finally(() => setTaking(false)))}>
            <Download />
            {taking ? "Скачиваю" : "Забрать в проект"}
          </Button>
        )}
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
