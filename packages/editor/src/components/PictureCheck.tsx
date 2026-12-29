import { useEffect, useRef, useState, type ReactNode } from "react"
import { Crop, Download, Feather, ImageOff } from "lucide-react"

import { TAKE, UNBEND } from "@/components/PictureField"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import type { Model } from "@/lib/api"
import { FLAWS, lightenAll, useAudit, type Flaw, type Flawed, type Light } from "@/lib/audit"
import { isApp } from "@/lib/flutter"
import { fileName, hostOf, seenUrl } from "@/lib/photos"
import type { Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"
import { plural, weightOf } from "@/lib/words"

const TITLES: Record<Flaw, string> = {
  closed: "Картинки не открываются",
  heavy: "Тяжёлые картинки",
  blurred: "Размытые картинки",
  bent: "Искажены пропорции",
  far: "Картинки с других сайтов",
  silent: "Картинки без описания",
}

type Size = { width: number; height: number }
const spell = ({ width, height }: Size) => `${width} × ${height}`
/** An address may be a drawing that is written in it. */
const called = (src: string) => fileName(src) || "Картинка в коде"

/** What there is to know about one of them, beside what the title says. */
function aboutOf(flaw: Flaw, { src, doms, size, bytes, moves, shown }: Flawed): string {
  if (flaw === "closed") return src.startsWith("data:") ? "" : src
  if (flaw === "heavy") return [moves && "Анимация", size?.width && size.height && spell(size), weightOf(bytes!)].filter(Boolean).join(" · ")
  if (flaw === "blurred") return `В файле ${size!.width} в ширину, на странице ${shown!.width}`
  if (flaw === "bent") return `Файл ${spell(size!)}, на странице ${spell(shown!)}`
  if (flaw === "far") return hostOf(src)!
  return doms.length > 1 ? `И ещё ${plural(doms.length - 1, "картинка", "картинки", "картинок")} из этого списка` : ""
}

/** One that is longer than this is seen whole, and others fill their place. */
const LONG = 2
function Picture({ src }: { src: string }) {
  const [closed, setClosed] = useState(false)
  useEffect(() => setClosed(false), [src])
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md", closed ? "bg-muted text-muted-foreground" : "see-through")}>
      {closed ? (
        <ImageOff />
      ) : (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="max-h-full max-w-full data-fills:size-full data-fills:object-cover"
          onLoad={({ currentTarget: image }) => {
            const { naturalWidth: w, naturalHeight: h } = image
            image.toggleAttribute("data-fills", Math.max(w / h, h / w) < LONG)
          }}
          onError={() => setClosed(true)}
        />
      )}
    </span>
  )
}

type Props = {
  model: Model
  /** The page that is open. */
  page?: { doc: Document; tree: Tree }
  /** The picture that is selected. */
  picture: Element | null
  onReveal(dom: Element): void
  onLighten(all: Light[]): Promise<unknown>
  /** Gives pictures their own shape back. */
  onUnbend(doms: Element[]): void
  /** Makes them files of the project, and tells how many are still to come. */
  onTake(doms: Element[], onStep: (left: number) => void): Promise<unknown>
  onAsk(text: string): void
}

/** So many of them are named to Claude. */
const NAMED = 12

/** What is wrong with the pictures of the page that is open, and what can be done about it at once. */
export function PictureCheck({ model, page, picture, onReveal, onLighten, onUnbend, onTake, onAsk }: Props) {
  const found = useAudit(model, page)
  const heavy = found?.flaws.heavy.filter((one) => one.light) ?? []
  const coming = useRef<Promise<Light[]>>(null)
  const [light, setLight] = useState<Light[] | null>(null)
  /** What is being done takes a while, and is done once. */
  const [busy, setBusy] = useState<Flaw | null>(null)
  const [left, setLeft] = useState(0)
  const work = (flaw: Flaw, run: () => Promise<unknown>) => () => {
    setBusy(flaw)
    void run().finally(() => setBusy(null))
  }
  useEffect(() => {
    let gone = false
    setLight(null)
    coming.current = lightenAll(heavy)
    coming.current.then((all) => gone || setLight(all))
    return () => void (gone = true)
  }, [heavy.map(({ src, bytes, size }) => `${src} ${bytes} ${size?.width}`).join()])
  if (!found?.total) return null

  const describe = (silent: Flawed[]) => {
    const names = silent.map((one) => [called(one.src), aboutOf("silent", one).toLowerCase()].filter(Boolean).join(" "))
    const rest = names.length - NAMED
    onAsk(`Добавь описание (alt) картинкам, у которых его нет: ${names.slice(0, NAMED).join(", ")}${rest > 0 ? ` и ещё ${rest} на этой странице` : ""}. Посмотри на каждую и напиши коротко, что на ней, на языке сайта.`)
  }
  const many = light?.length ?? heavy.length
  const doing: Partial<Record<Flaw, ReactNode>> = {
    heavy: many > 0 && (
      <Button
        variant="secondary"
        size="sm"
        disabled={busy !== null}
        title={`На глаз они останутся прежними, а ${isApp ? "приложение будет весить меньше" : "страница откроется быстрее"}`}
        onClick={work("heavy", async () => onLighten(await coming.current!))}
      >
        <Feather />
        {busy === "heavy" ? "Уменьшаю" : `Уменьшить${many > 1 ? ` ${plural(many, "картинку", "картинки", "картинок")}` : ""}${light ? ` до ${weightOf(light.reduce((sum, { file }) => sum + file.size, 0))}` : ""}`}
      </Button>
    ),
    bent: (
      <Button variant="secondary" size="sm" title={UNBEND} onClick={() => onUnbend(found.flaws.bent.flatMap(({ doms }) => doms))}>
        <Crop />
        Вернуть пропорции
      </Button>
    ),
    far: (
      <Button
        variant="secondary"
        size="sm"
        disabled={busy !== null}
        title={TAKE}
        onClick={work("far", () => onTake(found.flaws.far.flatMap(({ doms }) => doms), setLeft))}
      >
        <Download />
        {busy !== "far" ? "Забрать в проект" : left > 1 ? `Скачиваю, осталось ${left}` : "Скачиваю"}
      </Button>
    ),
    silent: (
      <Button variant="secondary" size="sm" title="Описание читают вслух тем, кто не видит экран, и по нему картинку находит поиск" onClick={() => describe(found.flaws.silent)}>
        Поручить Claude
      </Button>
    ),
  }
  const any = FLAWS.filter((flaw) => found.flaws[flaw].length)
  if (!any.length) return found.waits ? null : <PanelNote className="px-2 py-1.5">Картинки этой страницы в порядке.</PanelNote>
  return any.map((flaw) => (
    <section key={flaw} data-flaw={flaw} className="mb-3">
      <PanelNote className="px-2 py-1.5">{TITLES[flaw]}</PanelNote>
      {found.flaws[flaw].map((one) => {
        const about = aboutOf(flaw, one)
        return (
          <RowButton key={one.key} size="lg" className="px-2" aria-selected={picture !== null && one.doms.includes(picture)} onClick={() => onReveal(one.doms[0])}>
            <Picture src={seenUrl(model, one.src)} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-foreground" title={called(one.src)}>
                {called(one.src)}
              </span>
              {about && (
                <span className="truncate text-xs text-muted-foreground tabular-nums" title={about}>
                  {about}
                </span>
              )}
            </span>
          </RowButton>
        )
      })}
      {doing[flaw] && <div className="px-2 pt-1.5">{doing[flaw]}</div>}
    </section>
  ))
}
