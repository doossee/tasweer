import { useEffect, useRef, useState } from "react"
import { ArrowUp, Camera, ImagePlus, Layers2, Square, SquareDashedMousePointer, X } from "lucide-react"

import { VoiceButton, type VoiceButtonProps } from "@/components/VoiceButton"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip } from "@/components/ui/tooltip"
import { CALLED } from "@/lib/called"
import type { Picture, Pictures } from "@/lib/pictures"
import { cn } from "@/lib/utils"
import { REPEATS, timesOf, weightOf } from "@/lib/words"

export type VoiceProps = Pick<VoiceButtonProps, "speech" | "words" | "call" | "say">

type Props = {
  label: string
  placeholder: string
  text: string
  onText(change: (text: string) => string): void
  /** What the words are about, shown beside them, and how many times it is on the page. */
  about?: string
  copies?: number
  focus?: number
  /** Nothing where speech cannot be recognised. */
  voice?: VoiceProps | null
  /** Shown to Claude together with the words. */
  pictures: Pictures
  /** Takes a picture of the page as it is on screen, where that is possible. */
  onShoot?(): void
  /** They go on the site instead. Nothing where the site cannot take them. */
  onSite?(files: File[]): void
  /** Claude is at work: with nothing written, the round button stops it. */
  onStop?(): void
  onSubmit(text: string): Promise<boolean>
  onVariants?(text: string): Promise<boolean>
  /** Everything in one row, where there is width for it. */
  row?: boolean
  className?: string
}

/** The field where Claude is told what to do. Enter sends, Shift+Enter starts a new line. */
export function Composer({ label, placeholder, text, onText, about, copies = 1, focus, voice, pictures, onShoot, onSite, onStop, onSubmit, onVariants, row, className }: Props) {
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (focus) field.current?.focus()
  }, [focus])
  /** What was said joins what is written, and can be corrected before it is sent. */
  const onSpoken = (said: string) => {
    onText((t) => (t.trim() ? `${t.trimEnd()} ${said}` : said))
    field.current?.focus()
  }
  const { list, held } = pictures
  const hint = held === "claude" ? "Отпустите картинку, и Claude её увидит" : list.some((p) => p.photo) ? `Сделать похоже или поставить ${list.length > 1 ? "их" : "её"}?` : placeholder
  const ready = Boolean(text.trim() || list.length)
  /** Nothing has been written since the last words were sent. */
  const [given, setGiven] = useState(true)
  const sending = useRef(false)
  const send = async (how: (text: string) => Promise<boolean>) => {
    if (sending.current) return
    sending.current = true
    setGiven(true)
    const sent = await how(text.trim()).finally(() => (sending.current = false))
    if (!sent) return
    // What has been added meanwhile is for the next time.
    onText((t) => (t.startsWith(text) ? t.slice(text.length) : t))
    for (const { id } of list) pictures.remove(id)
  }
  const submit = () => void (ready && send(onSubmit))
  return (
    <form
      className={cn("flex flex-col rounded-xl border bg-input focus-within:border-ring", className, held === "claude" && "ring-2 ring-ring")}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {list.length > 0 && (
        <ul aria-label="Картинки для Claude" className="flex flex-wrap gap-2 px-3 pt-2.5">
          {list.map((p) => (
            <Attached key={p.id} picture={p} onSite={p.photo ? onSite : undefined} onMove={pictures.move} onRemove={() => pictures.remove(p.id)} />
          ))}
        </ul>
      )}
      <div className={cn("flex min-w-0", row ? "items-end" : "flex-col")}>
        <Textarea
          ref={field}
          value={text}
          aria-label={label}
          data-given={(given && !text) || undefined}
          data-message=""
          placeholder={hint}
          className={cn("border-0 bg-transparent px-3 pt-2.5", row ? "min-h-10" : "min-h-14")}
          onChange={(e) => {
            setGiven(false)
            onText(() => e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
            // From an empty field the keyboard goes back to the page.
            if (e.key === "Escape" && !e.shiftKey && !text) e.currentTarget.blur()
          }}
        />
        <div className={cn("flex items-center gap-1 p-1.5", row && "max-w-3/5 shrink-0")}>
          {about && (
            <span className="flex h-7 min-w-0 items-center gap-1.5 px-1.5 text-xs text-muted-foreground" title={about}>
              <SquareDashedMousePointer className="size-3.5 shrink-0" />
              <span className="truncate">{about}</span>
              {copies > 1 && (
                <span className="shrink-0 tabular-nums" title={REPEATS}>
                  {timesOf(copies)}
                </span>
              )}
            </span>
          )}
          {!row && <span className="flex-1" />}
          {onVariants && (
            <Button variant="ghost" size="sm" aria-label="Три варианта" title="Три отдельные задачи. Можно без слов: Claude сам предложит, как сделать лучше" onClick={(e) => e.detail < 2 && send(onVariants)}>
              <Layers2 />
              <span className={about ? "@max-[900px]:hidden" : "@max-[640px]:hidden"}>Три варианта</span>
            </Button>
          )}
          <PictureButton onFiles={pictures.add} onShoot={onShoot} />
          {voice && <VoiceButton {...voice} onText={onSpoken} />}
          {onStop && !ready ? (
            <Button size="icon-sm" aria-label="Остановить" title="Остановить" onClick={onStop}>
              <Square />
            </Button>
          ) : (
            <Button type="submit" size="icon-sm" aria-label="Поручить" title="Поручить (Enter)" disabled={!ready}>
              <ArrowUp />
            </Button>
          )}
        </div>
      </div>
    </form>
  )
}

type AttachedProps = { picture: Picture; onSite?(files: File[]): void; onMove(picture: Picture | null): void; onRemove(): void }

/** A picture that goes with the words. A press shows it larger. It can also go on the site itself: from there, or dragged out of the chat. */
function Attached({ picture, onSite, onMove, onRemove }: AttachedProps) {
  const { name, url, photo, file } = picture
  const about = photo && `${photo.width} × ${photo.height} · ${weightOf(photo.bytes)}`
  return (
    <li className="relative">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={name}
            title={onSite ? `${name}. Её можно перетащить ${CALLED.to}` : name}
            className="flex h-14 max-w-32 min-w-10 items-center justify-center overflow-hidden rounded-lg border outline-none focus-visible:ring-2 focus-visible:ring-ring"
            draggable={Boolean(onSite)}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "copy"
              e.dataTransfer.setData("application/x-tasweer", name)
              // The browser gives the dragging up when the page changes in the same moment.
              setTimeout(() => onMove(picture))
            }}
            onDragEnd={() => onMove(null)}
          >
            <img src={url} alt="" draggable={false} className="see-through max-h-full max-w-full" />
          </button>
        </PopoverTrigger>
        <PopoverContent side="top" data-attached="" className="flex w-72 flex-col gap-1.5">
          <img src={url} alt={name} draggable={false} className="see-through max-h-64 w-full rounded-lg object-contain" />
          <PanelNote className="flex gap-3 px-2">
            <span className="min-w-0 flex-1 truncate" title={name}>
              {name}
            </span>
            {about && <span className="shrink-0 tabular-nums">{about}</span>}
          </PanelNote>
          {onSite && (
            <PopoverClose asChild>
              <RowButton onClick={() => onSite([file])}>
                <ImagePlus />
                Поставить {CALLED.to}
              </RowButton>
            </PopoverClose>
          )}
        </PopoverContent>
      </Popover>
      <Button variant="secondary" size="icon-xs" className="absolute -top-1.5 -right-1.5 rounded-full" aria-label={`Убрать ${name}`} title="Убрать" onClick={onRemove}>
        <X />
      </Button>
    </li>
  )
}

/** A picture from the computer, or in the app also one of the page as it is now. */
function PictureButton({ onFiles, onShoot }: { onFiles(files: Iterable<File>): void; onShoot?(): void }) {
  const picker = useRef<HTMLInputElement>(null)
  const pick = () => picker.current?.click()
  const button = (
    <Button variant="ghost" size="icon-sm" aria-label="Приложить картинку" onClick={onShoot ? undefined : pick}>
      <ImagePlus />
    </Button>
  )
  return (
    <>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          onFiles([...e.target.files!])
          // The same file can be picked again.
          e.target.value = ""
        }}
      />
      {onShoot ? (
        <Popover>
          <Tooltip label="Показать картинку. Её можно и вставить, и перетащить">
            <PopoverTrigger asChild>{button}</PopoverTrigger>
          </Tooltip>
          <PopoverContent side="top" align="end" className="w-60">
            <PopoverClose asChild>
              <RowButton onClick={onShoot}>
                <Camera />
                Снимок этой страницы
              </RowButton>
            </PopoverClose>
            <PopoverClose asChild>
              <RowButton onClick={pick}>
                <ImagePlus />
                Картинка с компьютера…
              </RowButton>
            </PopoverClose>
          </PopoverContent>
        </Popover>
      ) : (
        <Tooltip label="Показать картинку. Её можно и вставить, и перетащить">{button}</Tooltip>
      )}
    </>
  )
}
