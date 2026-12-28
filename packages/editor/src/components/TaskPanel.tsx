import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ArrowUp, Check, ChevronDown, CircleAlert, Code, Ellipsis, ImagePlus, Layers2, LoaderCircle, Maximize2, MessageSquare, Minimize2, Plus, RotateCw, Square, SquareDashedMousePointer, Trash2, X } from "lucide-react"

import type { Send } from "@/App"
import { DiffFile } from "@/components/DiffFile"
import { VoiceButton, type VoiceButtonProps } from "@/components/VoiceButton"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CanvasNote, Panel, PanelNote } from "@/components/ui/panel"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip } from "@/components/ui/tooltip"
import { pictureUrl, type Model, type Task } from "@/lib/api"
import { useKeyName } from "@/lib/keys"
import { MIN_HEIGHT, MIN_WIDTH, PLACES, type Chat } from "@/lib/chat"
import { bytesOf, type Pictures } from "@/lib/pictures"
import { cn } from "@/lib/utils"
import { places } from "@/lib/words"

const STATUS: Record<Task["status"], { label: string; tone: "default" | "component" | "custom" | "success" | "destructive" }> = {
  waiting: { label: "Ждёт", tone: "default" },
  running: { label: "В работе", tone: "component" },
  review: { label: "Проверьте", tone: "custom" },
  answered: { label: "Ответ", tone: "custom" },
  done: { label: "Принята", tone: "success" },
  failed: { label: "Не вышло", tone: "destructive" },
}

const isWorking = (t: Task) => t.status === "running" || t.status === "waiting"

/** One task for each request: of several variants only the first. */
export const requestsOf = (tasks: Task[]) => tasks.filter((t, i) => !t.group || tasks.findIndex((o) => o.group === t.group) === i)

type VoiceProps = Pick<VoiceButtonProps, "speech" | "words" | "call" | "say">

type ComposerProps = {
  label: string
  placeholder: string
  /** What the words are about, shown under them. */
  about?: string
  focus?: number
  /** Nothing where speech cannot be recognised. */
  voice?: VoiceProps | null
  /** Shown to Claude together with the words. */
  pictures: Pictures
  /** Claude is at work: the round button stops it. */
  onStop?(): void
  onSubmit(text: string): Promise<boolean>
  onVariants?(text: string): Promise<boolean>
  /** Everything in one row, where there is width for it. */
  row?: boolean
  className?: string
}

/** The field where Claude is told what to do. Enter sends, Shift+Enter starts a new line. */
function Composer({ label, placeholder, about, focus, voice, pictures, onStop, onSubmit, onVariants, row, className }: ComposerProps) {
  const [text, setText] = useState("")
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (focus) field.current?.focus()
  }, [focus])
  /** What was said joins what is written, and can be corrected before it is sent. */
  const onSpoken = (said: string) => {
    setText((t) => (t.trim() ? `${t.trimEnd()} ${said}` : said))
    field.current?.focus()
  }
  const picker = useRef<HTMLInputElement>(null)
  const { list, dragged } = pictures
  const ready = Boolean(text.trim() || list.length)
  const send = async (how: (text: string) => Promise<boolean>) => {
    if (!(await how(text.trim()))) return
    setText("")
    pictures.clear()
  }
  const submit = () => void (ready && send(onSubmit))
  return (
    <form
      className={cn("flex flex-col rounded-xl border bg-input focus-within:border-ring", className, dragged && "ring-2 ring-ring")}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {list.length > 0 && (
        <ul aria-label="Картинки для Claude" className="flex flex-wrap gap-2 px-3 pt-2.5">
          {list.map((p) => (
            <li key={p.id} className="relative">
              <img src={p.url} alt={p.name} title={p.name} className="h-14 max-w-32 rounded-lg border object-cover" />
              <Button variant="secondary" size="icon-xs" className="absolute -top-1.5 -right-1.5 rounded-full" aria-label={`Убрать ${p.name}`} title="Убрать" onClick={() => pictures.remove(p.id)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className={cn("flex min-w-0", row ? "items-end" : "flex-col")}>
        <Textarea
          ref={field}
          value={text}
          aria-label={label}
          placeholder={dragged ? "Отпустите картинку, и Claude её увидит" : placeholder}
          className={cn("border-0 bg-transparent px-3 pt-2.5", row ? "min-h-10" : "min-h-14")}
          onChange={(e) => setText(e.target.value)}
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
            </span>
          )}
          {!row && <span className="flex-1" />}
          {onVariants && (
            <Button variant="ghost" size="sm" aria-label="Три варианта" title="Три отдельные задачи. Можно без слов: Claude сам предложит, как сделать лучше" onClick={() => send(onVariants)}>
              <Layers2 />
              <span className="@max-[640px]:hidden">Три варианта</span>
            </Button>
          )}
          <input
            ref={picker}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              pictures.add([...e.target.files!])
              // The same file can be picked again.
              e.target.value = ""
            }}
          />
          <Tooltip label="Показать картинку. Её можно и вставить, и перетащить">
            <Button variant="ghost" size="icon-sm" aria-label="Приложить картинку" onClick={() => picker.current?.click()}>
              <ImagePlus />
            </Button>
          </Tooltip>
          {voice && <VoiceButton {...voice} onText={onSpoken} />}
          {onStop ? (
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

type Subject = { id: string; name: string; usages: number }

/** A request about an element of the page that Claude Code turns into code. */
function NewTask({ subject, focus, voice, pictures, send, onSent, row, className }: { subject: Subject; focus: number; voice: VoiceProps | null; pictures: Pictures; send: Send; onSent?(model: Model): void; row?: boolean; className?: string }) {
  const { id, name, usages } = subject
  const ask = async (text: string, variants: boolean) => {
    const next = await send("task-new", { id, text, label: name, variants, pictures: bytesOf(pictures.list) })
    if (next) onSent?.(next)
    return Boolean(next)
  }
  return (
    <Composer
      className={className}
      row={row}
      label="Задача для Claude"
      placeholder="Что изменить?"
      about={name + (usages > 1 ? ` · в ${places(usages)}` : "")}
      focus={focus}
      voice={voice}
      pictures={pictures}
      onSubmit={(text) => ask(text, false)}
      onVariants={(text) => ask(text, true)}
    />
  )
}

function TaskLine({ task: t, model, on, onOpen }: { task: Task; model: Model; on: boolean; onOpen(): void }) {
  // Variants of one request are one line.
  const variants = t.group ? model.tasks.filter((o) => o.group === t.group) : []
  const ready = variants.filter((o) => o.status === "review").length
  const running = variants.some(isWorking) || t.status === "running"
  return (
    <RowButton data-task={t.status} aria-selected={on} size="lg" className="items-start px-2" onClick={onOpen}>
      {running ? <LoaderCircle className="mt-0.5 animate-spin" /> : t.group ? <Layers2 className="mt-0.5" /> : <MessageSquare className="mt-0.5" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-foreground">{t.text}</span>
        <span className="truncate text-xs text-muted-foreground">{t.step || t.label}</span>
      </span>
      {t.group ? <Badge variant={ready ? "custom" : "component"}>{ready ? `Готово ${ready} из ${variants.length}` : "Варианты"}</Badge> : <Badge variant={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>}
    </RowButton>
  )
}

const Said = ({ pictures = [], children }: { pictures?: string[]; children: ReactNode }) => (
  <div className="ml-8 flex flex-col items-end gap-1.5 self-end">
    {pictures.length > 0 && (
      <div className="flex flex-wrap justify-end gap-1.5">
        {pictures.map((name) => (
          <img key={name} src={pictureUrl(name)} alt="Картинка для Claude" className="max-h-28 max-w-56 rounded-xl border object-contain" />
        ))}
      </div>
    )}
    <p className="rounded-xl bg-secondary px-3 py-2 wrap-break-word whitespace-pre-wrap">{children}</p>
  </div>
)

/** One request as a conversation: what was asked, what Claude did and said, what to do with it. */
function Conversation({ task, busy, send, onBack, onDone, tools, alone }: { task: Task; busy: boolean; send: Send; onBack(): void; /** The answer has been dealt with. */ onDone(): void; tools?: ReactNode; /** The other tasks are not in sight, so there is a way back to them. */ alone?: boolean }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => void end.current?.scrollIntoView({ block: "nearest" }), [task.status, task.more.length, task.step])
  const act = async (name: string) => {
    if (await send(name, { id: task.id, group: task.group })) onDone()
  }
  return (
    <>
      <div className={cn("flex h-10 shrink-0 items-center gap-1 px-1.5", !alone && "pl-3.5")}>
        {alone && (
          <Button variant="ghost" size="icon-sm" aria-label="Все задачи" title="Все задачи" onClick={onBack}>
            <ArrowLeft />
          </Button>
        )}
        <span className="min-w-0 truncate font-medium" title={`${task.file}:${task.line}`}>
          {task.variant ? `${task.label}: вариант ${task.variant}` : task.label}
        </span>
        <Badge variant={STATUS[task.status].tone}>{STATUS[task.status].label}</Badge>
        <span className="flex-1" />
        <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={task.status === "review" ? "Отклонить" : "Удалить"} title={task.status === "review" ? "Отклонить" : "Удалить"} onClick={() => act("task-remove")}>
          <Trash2 />
        </Button>
        {tools}
      </div>
      <div data-conversation="" className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-2">
          {[task.text, ...task.more].map((text, i) => (
            <Said key={i} pictures={task.pictures?.[i]}>
              {text}
            </Said>
          ))}
          {isWorking(task) && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 shrink-0 animate-spin text-component" />
              <span className="truncate">{task.step || "Ждёт своей очереди"}</span>
            </p>
          )}
          {task.answer && <p className={cn("wrap-break-word whitespace-pre-wrap select-text", task.status === "failed" && "text-destructive")}>{task.answer}</p>}
          {task.files.map((f) => (
            <DiffFile key={f.file} folded {...f} />
          ))}
          {task.status === "done" && <PanelNote>Изменения приняты и лежат в списке правок.</PanelNote>}
          {task.status === "review" && (
            <Button className="self-start" disabled={busy} onClick={() => act(task.group ? "variant-try" : "task-accept")}>
              <Check />
              Показать на сайте
            </Button>
          )}
          {task.status === "failed" && (
            <Button variant="secondary" className="self-start" onClick={() => send("task-more", { id: task.id })}>
              <RotateCw />
              Повторить
            </Button>
          )}
          <div ref={end} />
        </div>
      </div>
    </>
  )
}

type ChatProps = {
  chat: Chat
  onChange(change: (chat: Chat) => Chat): void
  onGrow(): void
  /** The active area of the window. */
  on: boolean
  model: Model
  busy: boolean
  /** The selected element, or the page when nothing is selected. */
  subject: Subject | null
  opened: string | null
  focus: number
  talking: number
  pictures: Pictures
  send: Send
  say(text: string, bad?: boolean): void
  onOpen(task: Task | null): void
}

/** Everything said to Claude about this site, next to the site itself. */
export function ChatPanel({ chat, onChange, onGrow, on, model, busy, subject, opened, focus, talking, pictures, send, say, onOpen }: ChatProps) {
  const { place, wide } = chat
  const nameOf = useKeyName()
  const voice = model.speech && { speech: model.speech, words: [...new Set(model.insertable.map((c) => c.name))], call: talking, say }
  const box = useRef<HTMLDivElement>(null)
  const task = model.tasks.find((t) => t.id === opened)
  const requests = requestsOf(model.tasks)
  /** Under the site only the field stands, until there is something to read. */
  const [unfolded, setUnfolded] = useState(false)
  useEffect(() => {
    if (opened) setUnfolded(true)
  }, [opened])
  /** The call to the field that ended with folding. A field that appears after it leaves the keyboard to the page. */
  const [answered, setAnswered] = useState(0)
  const call = focus === answered ? 0 : focus
  // Back to the site: it is seen whole again.
  useEffect(() => {
    if (on) return
    setUnfolded(false)
    setAnswered(focus)
  }, [on])
  /** Answers that have been on screen. The others call for attention. */
  const [read, setRead] = useState<string[]>([])
  const mark = (t: Task) => `${t.id}/${t.status}/${t.more.length}`
  const reading = task && unfolded ? mark(task) : ""
  useEffect(() => {
    if (reading) setRead((r) => (r.includes(reading) ? r : [...r, reading]))
  }, [reading])
  /** The keyboard goes back to the page together with the look. */
  const fold = () => {
    setUnfolded(false)
    setAnswered(focus)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  const waiting = requests.some((t) => !t.group && ["review", "answered", "failed"].includes(t.status) && !read.includes(mark(t)))

  const menu = (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Место чата" title="Место чата">
          <Ellipsis />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56">
        <PanelNote className="px-2 py-1">Место чата</PanelNote>
        {PLACES.map(({ id, label }) => (
          <PopoverClose asChild key={id}>
            <RowButton aria-selected={id === place} onClick={() => onChange((c) => ({ ...c, place: id, wide: false }))}>
              {label}
            </RowButton>
          </PopoverClose>
        ))}
        <div className="mt-1.5 border-t pt-1.5">
          <PopoverClose asChild>
            <RowButton onClick={() => onChange((c) => ({ ...c, hidden: true, wide: false }))}>
              <span className="flex-1">Скрыть чат</span>
              <span className="text-xs text-muted-foreground">вернёт {nameOf("claude") || "кнопка наверху"}</span>
            </RowButton>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
  const tools = (
    <>
      {menu}
      {place !== "line" && (
        <Tooltip label={wide ? "Уменьшить" : "Расширить"} command="grow">
          <Button variant="ghost" size="icon-sm" aria-label={wide ? "Уменьшить чат" : "Расширить чат"} onClick={onGrow}>
            {wide ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </Tooltip>
      )}
      <Tooltip label={place === "line" ? "Свернуть" : "Свернуть в строку"}>
        <Button variant="ghost" size="icon-sm" aria-label="Свернуть чат" onClick={() => (place === "line" ? fold() : onChange((c) => ({ ...c, place: "line", wide: false })))}>
          <ChevronDown />
        </Button>
      </Tooltip>
    </>
  )
  // Variants are chosen on the site, which the list would cover.
  const list = requests.map((t) => <TaskLine key={t.id} task={t} model={model} on={Boolean(task) && (t === task || (t.group !== null && t.group === task!.group))} onOpen={() => (onOpen(t), t.group && fold())} />)
  const start = (
    <div className="m-auto flex max-w-sm flex-col items-center gap-1.5 p-4 text-center">
      <p className="font-medium">Что поручить Claude?</p>
      <PanelNote>Выберите элемент на сайте или пишите сразу про всю страницу. Сначала вы увидите результат, потом решите.</PanelNote>
    </div>
  )
  const talk = task && <Conversation key={task.id} task={task} busy={busy} send={send} onBack={() => onOpen(null)} onDone={() => (onOpen(null), fold())} tools={tools} alone={place !== "bottom"} />
  const row = place !== "left"
  const working = Boolean(task && isWorking(task))
  const field = (className: string) =>
    task && (place !== "line" || unfolded) ? (
      <Composer
        key={`${task.id}/more`}
        className={className}
        row={row}
        label="Уточнение"
        placeholder={working ? "Claude работает" : "Что сделать иначе?"}
        focus={call}
        voice={voice}
        pictures={pictures}
        onStop={working ? () => send("task-stop", { id: task.id }) : undefined}
        onSubmit={async (text) => !working && Boolean(await send("task-more", { id: task.id, text, pictures: bytesOf(pictures.list) }))}
      />
    ) : (
      subject && (
        <NewTask
          className={className}
          row={row}
          subject={subject}
          focus={call}
          voice={voice}
          pictures={pictures}
          send={send}
          onSent={(next) => {
            const added = next.tasks.find((t) => !model.tasks.some((o) => o.id === t.id))
            // Variants are tried on the site itself.
            if (added && !added.group) onOpen(added)
          }}
        />
      )
    )

  if (place === "line") {
    return (
      // A strip of its own under the site, so nothing of the site is ever behind the field. What there is to read stands over it only while it is being read.
      <div data-chat="line" className="relative z-20 h-12 shrink-0">
        <div className="absolute bottom-0 left-1/2 flex w-full max-w-2xl -translate-x-1/2 flex-col gap-2">
          {unfolded && (task || requests.length > 0) && (
            <Panel className="max-h-[55vh] shadow-lg">
              {talk ?? (
                <>
                  <header className="flex h-10 shrink-0 items-center gap-1 pr-1.5 pl-3.5">
                    <span className="flex-1 font-medium">Задачи</span>
                    {tools}
                  </header>
                  <div className="min-h-0 overflow-y-auto p-1.5 pt-0">{list}</div>
                </>
              )}
            </Panel>
          )}
          <Panel docked data-on={on || undefined} className="flex-row items-end rounded-xl bg-input p-0.5">
            {requests.length > 0 ? (
              <Tooltip label={unfolded ? "Свернуть" : "Задачи"}>
                <Button variant="ghost" size="sm" className="mb-1.5 gap-1 px-1.5" aria-label={unfolded ? "Свернуть задачи" : "Показать задачи"} onClick={() => (unfolded ? fold() : setUnfolded(true))}>
                  {model.tasks.some(isWorking) ? <LoaderCircle className="animate-spin text-component" /> : <MessageSquare />}
                  <span className={cn("text-xs tabular-nums", waiting && "text-custom")}>{waiting ? "Проверьте" : requests.length}</span>
                </Button>
              </Tooltip>
            ) : (
              <span className="mb-1.5 flex">{menu}</span>
            )}
            {field("min-w-0 flex-1 border-0 bg-transparent")}
          </Panel>
        </div>
      </div>
    )
  }

  const bottom = place === "bottom"
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const own = box.current!.getBoundingClientRect()
    const size = bottom ? own.bottom - e.clientY : e.clientX - own.left
    const most = bottom ? window.innerHeight * 0.7 : box.current!.parentElement!.offsetWidth * 0.6
    const next = Math.round(Math.max(bottom ? MIN_HEIGHT : MIN_WIDTH, Math.min(size, most)))
    onChange((c) => ({ ...c, wide: false, [bottom ? "height" : "width"]: next }))
  }
  const header = (
    <header className="flex h-10 shrink-0 items-center gap-1 pr-1.5 pl-3.5">
      <span className="flex-1 font-medium">{bottom && requests.length ? "Новая задача" : "Claude"}</span>
      {tools}
    </header>
  )
  return (
    <div
      ref={box}
      data-chat={place}
      className={cn("relative flex min-h-0 shrink-0", bottom ? "max-h-7/10 px-2 pb-2" : "max-w-3/5", wide && (bottom ? "h-3/5" : "w-1/2"))}
      style={wide ? undefined : bottom ? { height: chat.height } : { width: chat.width }}
    >
      <div
        role="separator"
        aria-orientation={bottom ? "horizontal" : "vertical"}
        aria-label={bottom ? "Высота чата" : "Ширина чата"}
        className={cn("absolute z-10 rounded-sm hover:bg-secondary", bottom ? "inset-x-5 -top-2 h-2 cursor-row-resize" : "inset-y-3 -right-2 w-2 cursor-col-resize")}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
      />
      <Panel docked data-on={on || undefined} className={cn("flex-1", bottom && "flex-row")}>
        {bottom && requests.length > 0 && (
          <div className="flex w-72 shrink-0 flex-col">
            <header className="flex h-10 shrink-0 items-center gap-1 pr-1.5 pl-3.5">
              <span className="flex-1 font-medium">Задачи</span>
              <Button variant="ghost" size="icon-sm" aria-label="Новая задача" title="Новая задача" disabled={!task} onClick={() => onOpen(null)}>
                <Plus />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5 pt-0">{list}</div>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {talk ?? (
            <>
              {header}
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1.5 pt-0">{!bottom && requests.length ? list : start}</div>
            </>
          )}
          <div className="mx-auto w-full max-w-3xl shrink-0 px-2 pb-2">{field("")}</div>
        </div>
      </Panel>
    </div>
  )
}

const USUAL = "usual"

/** Several answers to one request, tried on right on the site. The one that is on the page when the choice ends stays. */
export function VariantNote({ model, group, busy, send, onCode, onClose }: { model: Model; group: string; busy: boolean; send: Send; onCode(task: Task): void; onClose(): void }) {
  const variants = model.tasks.filter((t) => t.group === group)
  const shown = variants.find((t) => model.edits.some((e) => e.pair === t.id))
  const working = variants.some(isWorking)
  return (
    <CanvasNote data-variants="">
      <span className="max-w-64 truncate" title={shown?.answer || variants[0].text}>
        {shown?.answer || (working ? "Claude готовит варианты" : variants[0].text)}
      </span>
      <Segmented aria-label="Варианты" disabled={busy} className="pointer-events-auto" value={shown?.id ?? USUAL} onValueChange={(id) => send("variant-try", { group, id: id === USUAL ? null : id })}>
        <SegmentedItem value={USUAL} title="Без вариантов (0)">
          Как было
        </SegmentedItem>
        {variants.map((t) => (
          <SegmentedItem key={t.id} value={t.id} disabled={t.status !== "review"} aria-label={`Вариант ${t.variant}`} title={t.status === "review" ? `Вариант ${t.variant} (${t.variant})` : t.step || t.answer || "Ждёт своей очереди"}>
            {isWorking(t) ? <LoaderCircle className="animate-spin" /> : t.status !== "review" && <CircleAlert />}
            {t.variant}
          </SegmentedItem>
        ))}
      </Segmented>
      <Button
        size="sm"
        disabled={!shown || busy}
        onClick={async () => {
          if (await send("variant-keep", { group })) onClose()
        }}
      >
        <Check />
        Оставить
      </Button>
      {shown && (
        <Button variant="ghost" size="icon-sm" aria-label="Код варианта" title="Код варианта" onClick={() => onCode(shown)}>
          <Code />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Убрать все варианты"
        title="Убрать все варианты"
        disabled={busy}
        onClick={async () => {
          if (await send("variant-drop", { group })) onClose()
        }}
      >
        <Trash2 />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Свернуть" title="Свернуть: варианты останутся в задачах" onClick={onClose}>
        <X />
      </Button>
    </CanvasNote>
  )
}
