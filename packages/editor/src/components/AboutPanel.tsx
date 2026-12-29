import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react"
import { Camera, Globe, ImageUp, LoaderCircle, Trash2, Undo2 } from "lucide-react"

import type { Say } from "@/App"
import { TextInput } from "@/components/Field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { flawOf, hostOf, iconOf, linkOf, topOf, touchOf, useSaid, type Flaw } from "@/lib/about"
import { ownUrl, type AboutPicture, type EditInput, type Model } from "@/lib/api"
import { keep, type Pictures } from "@/lib/pictures"
import { fileName } from "@/lib/photos"
import { misnamed, TONGUES } from "@/lib/tongues"
import { cn } from "@/lib/utils"

type Head = Extract<EditInput, { type: "head" }>
/** The two pictures that a site has outside of its pages. */
type Sign = "icon" | "image"
type Props = {
  model: Model
  /** The page that is open. */
  doc?: Document
  pictures: Pictures
  /** Asks for a picture beside the button that was pressed. `src` is the one that is there now, and with `drawn` a drawing is what suits best. */
  onPick(asked: { near: Element; src?: string; drawn?: boolean }): Promise<File | null>
  /** Takes the site as it is on the screen. */
  onShoot?(): Promise<File | null>
  onChange(edit: Head): Promise<unknown>
  onDrop(uid: string): void
  onAsk(text: string): void
  say: Say
}

const FLAWS: Record<Flaw, string> = {
  wide: "Картинка широкая, поэтому во вкладке она мелкая. Лучше подойдёт квадратная",
  dark: "Значок тёмный, на тёмной вкладке его почти не видно. Лучше подойдёт цветной или на светлом фоне",
  light: "Значок светлый, на светлой вкладке его почти не видно. Лучше подойдёт цветной или на тёмном фоне",
}

/** In a message a picture is about half as wide as this, and screens are twice as sharp. */
const ENOUGH = 600

const srcOf = (picture: AboutPicture | null) => (!picture ? undefined : picture.file !== null ? ownUrl(picture) : picture.address)
const Title = ({ children }: { children: ReactNode }) => <h3 className="text-xs font-medium text-muted-foreground">{children}</h3>

/** A thing with its name over it, and the way back when it has been changed. */
function Row({ label, onBack, children }: { label: string; onBack?: () => void; children: ReactNode }) {
  return (
    <div data-field={label} className="flex flex-col gap-1.5">
      <div className="flex h-5 items-center justify-between text-xs text-subtle">
        {label}
        {onBack && (
          <Button variant="ghost" size="icon-xs" aria-label={`${label}: вернуть как было`} title="Вернуть как было" onClick={onBack}>
            <Undo2 />
          </Button>
        )}
      </div>
      {children}
    </div>
  )
}

/** The icon the way a browser shows it: a globe where there is none, or none that can be shown. */
function Icon({ src, className, onSeen }: { src?: string; className?: string; onSeen?(image: HTMLImageElement): void }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  if (!src || broken) return <Globe className={cn("text-muted-foreground", className)} />
  return <img src={src} alt="" draggable={false} className={cn("object-contain", className)} onLoad={(e) => onSeen?.(e.currentTarget)} onError={() => setBroken(true)} />
}

/** The address of the site. Saves on Enter or when the field loses focus, and what is no address gives way to what was there. */
function Address({ value, onCommit }: { value: string; onCommit(value: string): Promise<unknown> }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const commit = async () => {
    if (draft.trim() !== value && !(await onCommit(draft.trim()))) setDraft(value)
  }
  return (
    <Input
      aria-label="Адрес сайта"
      placeholder="https://example.uz"
      spellCheck={false}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") void commit()
        if (e.key === "Escape") draft === value ? e.currentTarget.blur() : setDraft(value)
      }}
    />
  )
}

/** What the site is called and looks like outside of its own pages: in a tab of the browser, and in a message with a link to it. */
export function AboutPanel({ model, doc, pictures, onPick, onShoot, onChange, onDrop, onAsk, say }: Props) {
  const about = model.about
  const here = useSaid(doc)
  /** The one that is on its way, and the one that a picture is held over. */
  const [busy, setBusy] = useState<Sign | null>(null)
  const [over, setOver] = useState<Sign | null>(null)
  const [flaw, setFlaw] = useState<Flaw | null>(null)
  const [small, setSmall] = useState(false)
  const tongue = useMemo(() => about && misnamed(doc, about), [doc, about, here?.lang])
  if (!about) return <PanelNote className="p-4">У этого сайта нет файла index.html, где записаны его название и значок. Попросите об этом Claude в чате.</PanelNote>

  const { title, description, lang, link, icon, image, site, fixed, spare } = about
  /** The code of the page says something else there. */
  const other = here && here.title !== title && !fixed.includes("title") ? here.title : null
  const tab = (fixed.includes("title") && here?.title) || (other ?? title)
  const edited = (name: Head["name"]) => model.edits.find((e) => e.type === "head" && e.name === name)
  const back = (name: Head["name"]) => {
    const edit = edited(name)
    return edit && (() => onDrop(edit.uid))
  }
  const text = (name: "title" | "description" | "linkTitle" | "linkDescription") => (value: string) => void onChange({ type: "head", name, value: value.trim() })

  const put = async (sign: Sign, find: () => Promise<File | null | undefined>) => {
    try {
      const file = await find()
      if (!file) return
      setBusy(sign)
      if (sign === "image") return await onChange({ type: "head", name: "image", photo: await keep(await linkOf(file)) })
      const [photo, touch] = await Promise.all([iconOf(file).then(keep), about.phone ? touchOf(file).then(keep) : null])
      await onChange({ type: "head", name: "icon", photo, ...(touch && { touch: touch.kept }) })
    } catch (error) {
      say((error as Error).message, true)
    } finally {
      setBusy(null)
    }
  }
  const pick = (sign: Sign, near: Element) => void put(sign, () => onPick({ near, src: about[sign]?.address, drawn: sign === "icon" }))
  const shoot = async () => {
    const shot = await onShoot!()
    return shot && topOf(shot)
  }
  /** A picture may be let go right over the one that it is to take the place of. */
  const takes = (sign: Sign) => ({
    "data-over": over === sign || undefined,
    onDragOver(e: DragEvent) {
      pictures.hold(e.nativeEvent, "about")
      if (e.nativeEvent.defaultPrevented) setOver(sign)
    },
    onDragLeave: () => setOver(null),
    onDrop(e: DragEvent) {
      if (!over) return
      setOver(null)
      void put(sign, async () => (await pictures.take(e.nativeEvent))[0])
    },
  })
  const isHeld = Boolean(pictures.held || pictures.moved)
  const frame = cn("rounded-lg outline-offset-2 data-over:outline-2 data-over:outline-ring", isHeld && "outline-1 outline-dashed outline-ring")
  const host = site ? hostOf(site) : "ваш сайт"

  return (
    <div data-about="" className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-1 pb-6">
      <section className="flex flex-col gap-3">
        <Title>Вкладка браузера</Title>
        <div className={frame} {...takes("icon")}>
          <div className="flex rounded-lg bg-input px-2 pt-1.5 select-none">
            <div data-tab="" className="flex h-8 max-w-56 min-w-32 items-center gap-2 rounded-t-lg bg-accent px-2.5" title={tab}>
              {busy === "icon" ? <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" /> : <Icon src={srcOf(icon)} className="size-4 shrink-0" onSeen={(image) => setFlaw(flawOf(image))} />}
              <span className="min-w-0 truncate">{tab || "Без названия"}</span>
            </div>
          </div>
        </div>
        {fixed.includes("title") ? (
          <Asked words="Название подставляет сборка сайта" onAct={() => onAsk("Поменяй название сайта во вкладке браузера на ")} />
        ) : (
          <Row label="Название" onBack={back("title")}>
            <TextInput label="Название" value={title} required onCommit={text("title")} />
            {other !== null ? (
              <Asked words={`На этой странице вкладка называется «${other}»: так решает её код`} onAct={() => onAsk(`Поменяй название этой страницы во вкладке браузера с «${other}» на `)} />
            ) : (
              spare.includes("title") && <PanelNote>Это название из заготовки проекта</PanelNote>
            )}
          </Row>
        )}
        <Row label="Значок" onBack={back("icon")}>
          <div className="flex items-center gap-3">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", icon ? "see-through" : "bg-muted")}>
              <Icon src={srcOf(icon)} className="size-7" />
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={icon?.file ?? undefined}>
              {!icon ? "Значка нет" : spare.includes("icon") ? "Из заготовки" : icon.address.startsWith("data:") ? "Рисунок в коде" : fileName(icon.address)}
            </span>
            <Button variant="secondary" size="sm" disabled={busy !== null} onClick={(e) => pick("icon", e.currentTarget)}>
              <ImageUp />
              {icon ? "Заменить…" : "Выбрать…"}
            </Button>
          </div>
          {icon && flaw && !spare.includes("icon") && <PanelNote>{FLAWS[flaw]}</PanelNote>}
        </Row>
      </section>

      <section className="flex flex-col gap-3">
        <Title>Ссылка в сообщении</Title>
        <div className={frame} {...takes("image")}>
          <div data-link="" className="flex flex-col gap-0.5 rounded-lg border-l-2 border-component bg-accent p-2.5 pl-3 text-sm select-none">
            <span className="truncate text-xs font-medium text-component">{host}</span>
            <span className="line-clamp-2 font-medium">{(link.title ?? (fixed.includes("title") ? tab : title)) || host}</span>
            {(link.description ?? description) && <span className="line-clamp-3 text-xs text-subtle">{link.description ?? description}</span>}
            {(image || busy === "image") && (
              <span className="mt-1.5 flex aspect-[1.91] items-center justify-center overflow-hidden rounded-md bg-muted">
                {busy === "image" ? <LoaderCircle className="size-5 animate-spin text-muted-foreground" /> : <Icon src={srcOf(image)} className="size-full object-cover" onSeen={(seen) => setSmall(seen.naturalWidth < ENOUGH)} />}
              </span>
            )}
          </div>
        </div>
        {link.title !== null && (
          <Row label="Название в ссылке" onBack={back("linkTitle")}>
            <TextInput label="Название в ссылке" value={link.title} onCommit={text("linkTitle")} />
          </Row>
        )}
        {fixed.includes("description") ? (
          <Asked words="Описание подставляет сборка сайта" onAct={() => onAsk("Поменяй описание сайта для ссылок и поиска на ")} />
        ) : (
          <Row label="Описание" onBack={back("description")}>
            <TextInput label="Описание" value={description} onCommit={text("description")} />
            {!description && <PanelNote>Одно-два предложения о сайте. Их показывают Telegram и поиск</PanelNote>}
          </Row>
        )}
        {link.description !== null && (
          <Row label="Описание в ссылке" onBack={back("linkDescription")}>
            <TextInput label="Описание в ссылке" value={link.description} onCommit={text("linkDescription")} />
          </Row>
        )}
        <Row label="Картинка" onBack={back("image")}>
          <div className="flex flex-wrap gap-1.5">
            <Button variant="secondary" size="sm" disabled={busy !== null} onClick={(e) => pick("image", e.currentTarget)}>
              <ImageUp />
              {image ? "Заменить…" : "Выбрать…"}
            </Button>
            {onShoot && (
              <Button variant="secondary" size="sm" disabled={busy !== null} title="Возьмёт верх сайта, как он виден сейчас" onClick={() => void put("image", shoot)}>
                <Camera />
                Снять с сайта
              </Button>
            )}
            {image && (
              <Button variant="ghost" size="icon-sm" disabled={busy !== null} aria-label="Убрать картинку" title="Убрать картинку" onClick={() => void onChange({ type: "head", name: "image", photo: null })}>
                <Trash2 />
              </Button>
            )}
          </div>
          {image && small && <PanelNote>Картинка маленькая, в ссылке она будет размытой. Лучше от 1200 в ширину</PanelNote>}
        </Row>
        {image?.file && (
          <Row label="Адрес сайта">
            <Address value={image.whole ? (site ?? "") : ""} onCommit={(value) => onChange({ type: "head", name: "image", site: value })} />
            {!image.whole && <PanelNote>Без адреса мессенджеры не найдут картинку. Впишите его, когда он будет</PanelNote>}
          </Row>
        )}
      </section>

      {(tongue || edited("lang")) && (
        <Row label="Язык сайта" onBack={back("lang")}>
          {tongue ? (
            <Asked
              words={`${lang ? "В коде записан английский" : "В коде он не записан"}. Из-за этого ошибаются переводчики в браузере и чтение вслух`}
              act={`Записать ${TONGUES[tongue]}`}
              onAct={() => void onChange({ type: "head", name: "lang", value: tongue })}
            />
          ) : (
            <PanelNote>В коде записан {TONGUES[lang] ?? lang}</PanelNote>
          )}
        </Row>
      )}
    </div>
  )
}

/** Something to know, and what can be done about it. What cannot be changed here, Claude can change in the code. */
function Asked({ words, act = "Поручить Claude", onAct }: { words: string; act?: string; onAct(): void }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <PanelNote>{words}</PanelNote>
      <Button variant="secondary" size="sm" onClick={onAct}>
        {act}
      </Button>
    </div>
  )
}
