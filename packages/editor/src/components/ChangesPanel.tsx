import { useEffect, useState, type ReactNode } from "react"
import { ArrowRight, Check, ChevronRight, GitCommitHorizontal, LoaderCircle, Send as SendIcon, SplitSquareHorizontal, Trash2, X } from "lucide-react"

import type { Say, Send } from "@/App"
import { ChoicePanel } from "@/components/ChoicePanel"
import { DiffFile } from "@/components/DiffFile"
import { stayed, TranslateButton } from "@/components/RestNote"
import { gistOf, SendPanel, SentNote } from "@/components/SendPanel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Swatch } from "@/components/ui/swatch"
import { Tooltip } from "@/components/ui/tooltip"
import { getDiff, type Changes, type CommitTarget, type Diff, type Edit, type Model, type Told } from "@/lib/api"
import { CALLED } from "@/lib/called"
import type { IconChoice } from "@/lib/icons"
import { valueName } from "@/lib/names"
import { placeName } from "@/lib/search"
import { askedBy, turnOf } from "@/lib/skin"
import { cn } from "@/lib/utils"
import { blockOf, calledIn, isHeldUp, isPieceEdit, leftIn, linesOf, lowered, madeIn, plural, seenAt } from "@/lib/words"

type Props = {
  model: Model
  busy: boolean
  /** The page that is open. */
  page: string
  /** Shows the block of an edit on its page. */
  onShow(edit: Edit): void
  /** The same for a block by itself. With `here` only when it is on the page that is open. */
  onBlock(id: string, here?: boolean): void
  isHere(id: string): boolean
  /** A colour of the site by its name. */
  resolveColor(name: string): string
  drawIcon(icon: IconChoice): Promise<string | null>
  /** Takes edits back, or only a part of one. */
  onDrop(uid: string | string[], changes?: Changes): void
  onClear(): void
  onApply(): void
  onCommit(message: string, target: CommitTarget): void
  /** Starts everything that goes before a review. */
  onSend(): void
  /** Claude puts right what the checks have found. */
  onFix(): void
  /** Shows the page as it was, or brings the edits back. */
  onOriginal(): void
  send: Send
  say: Say
}

/** What an edit is about: a block, a component whose look it changes, or the whole app, and the page if it is not the one that is open. */
function aboutOf(model: Model, edit: Edit, page?: string) {
  if (edit.type === "head") return ["title", "icon"].includes(edit.name) ? "Вкладка браузера" : edit.name === "lang" ? "Название и значок" : "Ссылка в сообщении"
  if (isPieceEdit(edit)) return `${edit.name}: ${lowered(edit.piece)}`
  if (askedBy(edit) !== null) return "Всё приложение"
  const { id, key, look } = seenAt(model, edit)
  const { type } = (edit.type === "patch" && edit.like) || edit
  return [
    key ? [model.components[key].name, ...Object.values(look ?? {}).map(valueName)].join(", ") : id ? blockOf(model, id, ["text", "locale", "literal"].includes(type)) : calledIn(edit),
    edit.page && edit.page !== page && placeName(edit.page),
  ].filter(Boolean).join(" · ")
}

/** The edits in words, for the time when they are in the files and their blocks are called otherwise. */
export const retell = (model: Model): Record<string, Told> =>
  Object.fromEntries(
    madeIn(model).flat().map((e) => {
      const lines = linesOf(model, e)
      return [e.uid, { text: lines.map(({ text }) => text).join(", "), mark: lines[0].mark, about: aboutOf(model, e) }]
    })
  )

const Mark = ({ children }: { children?: string }) => (children ? <span className="ml-1.5 text-xs text-muted-foreground">{children}</span> : null)

/** One edit in words, or one phrase in several languages. A press shows its block on the site. */
function EditRow({ model, edits, page, onShow, onDrop }: { edits: Edit[] } & Pick<Props, "model" | "page" | "onShow" | "onDrop">) {
  const [edit] = edits
  const lines = edits.flatMap((e) => linesOf(model, e).map((line) => ({ ...line, uid: e.uid })))
  const about = aboutOf(model, edit, page)
  const turn = turnOf(model.skin, edit)
  const drop = (label: string, icon: ReactNode, uid: string | string[], changes?: Changes) => (
    <Button variant="ghost" size="icon-sm" className="pointer-events-auto text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100" aria-label={label} title={label} onClick={() => onDrop(uid, changes)}>
      {icon}
    </Button>
  )
  return (
    <div data-edit="" className="group relative rounded-lg py-1 pr-1 pl-2 hover:bg-accent">
      {about && <button type="button" aria-label={`Показать ${CALLED.at}: ${lines[0].text}`} className="absolute inset-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" onClick={() => onShow(edit)} />}
      <div className="pointer-events-none relative">
        {lines.map(({ text, back, mark, uid }) => (
          <div key={text + mark} className="flex min-h-7 items-center gap-1">
            <p className={cn("min-w-0 flex-1 py-0.5 wrap-break-word", (edit.present || edit.waits) && "text-muted-foreground")}>
              {text}
              <Mark>{mark}</Mark>
            </p>
            {turn && (
              <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                <Swatch color={turn[0]} />
                <ArrowRight className="size-3" />
                <Swatch color={turn[1]} />
              </span>
            )}
            {/* Without the first words there is nothing that the others would be a translation of. */}
            {lines.length > 1 && (back || uid !== edit.uid) && drop("Убрать только это", <X />, uid, back)}
          </div>
        ))}
        <div className="flex items-center gap-1">
          <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{[edit.present ? "Уже в коде" : edit.waits && "Ждёт решения", about, edit.left && stayed(edit.left)].filter(Boolean).join(" · ")}</p>
          {drop("Убрать правку", <Trash2 />, edits.map((e) => e.uid))}
        </div>
        {edit.stale && !edit.present && !edit.waits && <Badge variant="destructive">{isHeldUp(model, edit) ? "В файле ошибка, правка подождёт" : "Код уже другой, правка не применится"}</Badge>}
      </div>
    </div>
  )
}

/** All that differs from the files on disk: the edits, the code they make, and the ways to keep it. */
export function ChangesPanel({ model, busy, page, onShow, onBlock, isHere, resolveColor, drawIcon, onDrop, onClear, onApply, onCommit, onSend, onFix, onOriginal, send, say }: Props) {
  const session = model.sessions.find((s) => s.id === model.session)
  const { delivery } = model
  /** While the edits are checked one may look at the list again. */
  const [aside, setAside] = useState<string | null>(null)
  const [committing, setCommitting] = useState(false)
  const [diff, setDiff] = useState<Diff | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [target, setTarget] = useState<CommitTarget>("session")
  useEffect(() => {
    getDiff().then(setDiff, () => setDiff({ files: [], dirty: [] }))
  }, [model.edits, model.written])
  const live = model.edits.some((e) => !e.stale)
  const edits = madeIn(model)
  const text = message ?? session?.name ?? ""
  const sent = session?.sent
  const waiting = edits.filter(([e]) => e.waits).length
  const decide = async () => {
    const next = await send("choose", { about: "edits" })
    if (next && !next.choice) say("Выбирать не из чего: этих мест в коде больше нет. Такие правки можно только убрать", true)
  }

  if (model.choice) return <ChoicePanel key={model.choice.about} model={model} choice={model.choice} page={page} isHere={isHere} onShow={onBlock} resolveColor={resolveColor} drawIcon={drawIcon} send={send} say={say} />
  if (delivery && aside !== delivery.key) return <SendPanel key={delivery.id} model={model} delivery={delivery} busy={busy} send={send} say={say} onBack={() => setAside(delivery.key)} onFix={onFix} />
  const isEmpty = !model.edits.length && !model.written.length
  /** Nothing has been edited since then, but the request cannot be merged without the new code. */
  const isLate = session?.status === "sent" && sent?.needs === "sending"
  /** All of it is in the request, or in the branch that has taken it, and nobody has to get it once more. */
  const isThere = !isLate && (session?.status === "sent" || session?.status === "merged")
  const note = sent && <SentNote sent={sent} model={model} isEmpty={isEmpty} busy={busy} onSend={onSend} send={send} say={say} />
  if (isEmpty) return note || <PanelNote className="p-4">Здесь появятся ваши правки и код, который из них получится.</PanelNote>
  return (
    <>
      {note}
      <div className="@container min-h-0 flex-1 overflow-y-auto">
        <div className="grid gap-3 p-2 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="min-w-0">
            <div hidden={!model.edits.length} className="flex items-center gap-1 pb-1 pl-2">
              <PanelNote className="flex-1">{plural(edits.length, "правка", "правки", "правок")}</PanelNote>
              <Tooltip label={model.showOriginal ? "Показать с правками" : "Показать, как было до правок"} command="original">
                <Button variant="ghost" size="icon-sm" aria-label="Показать без правок" aria-pressed={model.showOriginal} disabled={!model.edits.length} onClick={onOriginal}>
                  <SplitSquareHorizontal />
                </Button>
              </Tooltip>
              {edits.length > 1 && (
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onClear}>
                  Убрать все
                </Button>
              )}
            </div>
            {waiting > 0 && (
              <div data-waiting="" className="mb-1 flex items-center gap-2 rounded-lg bg-input py-2 pr-2 pl-3">
                <PanelNote className="flex-1">
                  {plural(waiting, "правка ждёт", "правки ждут", "правок ждут")}: код на {waiting > 1 ? "их местах" : "её месте"} уже другой.
                </PanelNote>
                <Button variant="secondary" size="sm" disabled={busy} onClick={decide}>
                  Решить
                </Button>
              </div>
            )}
            {edits.map((e) => (
              <EditRow key={e[0].uid} model={model} edits={e} page={page} onShow={onShow} onDrop={onDrop} />
            ))}
            {leftIn(model.edits).length > 0 && <TranslateButton model={model} send={send} className="my-1.5 ml-2" />}
            {model.written.length > 0 && <Written model={model} sent={isThere || isLate} />}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            {diff?.files.map((f) => <DiffFile key={f.file} {...f} />)}
          </div>
        </div>
      </div>
      {/* When all of it has been sent, there is nothing left to do here. */}
      <footer hidden={isThere && !live} className="flex shrink-0 flex-col gap-2 p-2.5">
        {model.git.repo ? (
          <>
            <Button variant="ghost" size="sm" className="self-start px-1.5 text-muted-foreground" aria-expanded={committing} onClick={() => setCommitting(!committing)}>
              <ChevronRight className={cn("transition-transform", committing && "rotate-90")} />
              Сделать коммит здесь
            </Button>
            {committing && (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (text.trim()) onCommit(text, target)
                }}
              >
                {diff && diff.dirty.length > 0 && <p className="rounded-lg bg-custom-muted px-3 py-2 text-xs text-custom">В этих файлах есть ваши незакоммиченные правки, они тоже попадут в коммит: {diff.dirty.join(", ")}</p>}
                <Segmented aria-label="Куда коммитить" value={target} onValueChange={(v) => setTarget(v as CommitTarget)}>
                  <SegmentedItem value="session" title={`Ветка ${session?.branch}. Ваши файлы не изменятся.`}>
                    <span className="truncate">Отдельная ветка</span>
                  </SegmentedItem>
                  <SegmentedItem value="current" title="Файлы будут записаны и закоммичены в текущую ветку.">
                    <span className="truncate">{model.git.branch || "Текущая"}</span>
                  </SegmentedItem>
                </Segmented>
                <div className="flex gap-2">
                  <Input className="flex-1" value={text} aria-label="Сообщение коммита" placeholder="Сообщение коммита" onChange={(e) => setMessage(e.target.value)} />
                  <Button type="submit" variant="secondary" disabled={!text.trim() || busy || (!live && !model.written.length)}>
                    <GitCommitHorizontal />
                    Коммит
                  </Button>
                </div>
              </form>
            )}
          </>
        ) : (
          <PanelNote>Папка не под git, коммит недоступен</PanelNote>
        )}
        <Button variant={model.git.server ? "secondary" : "default"} disabled={!live || busy} onClick={onApply}>
          <Check />
          Записать в файлы
        </Button>
        {delivery ? (
          <Button onClick={() => setAside(null)}>
            {delivery.status === "ready" ? <SendIcon /> : <LoaderCircle className={cn(delivery.status !== "failed" && "animate-spin")} />}
            {gistOf(delivery)}
          </Button>
        ) : (
          model.git.server &&
          !isThere && (
            <Button disabled={busy || (!live && !model.written.length)} onClick={onSend}>
              <SendIcon />
              {isLate ? "Отправить ещё раз" : sent && !sent.merged ? "Отправить новые правки" : "Отправить на проверку"}
            </Button>
          )
        )}
      </footer>
    </>
  )
}

/** What is in the files already, and waits for a commit or for those who look at the request. */
function Written({ model: { written, told, git }, sent }: { model: Model; sent: boolean }) {
  const others = written.filter((file) => !told.some((e) => e.file === file))
  return (
    <section data-written="" className="flex flex-col pt-1">
      <PanelNote className="px-2 pb-1">Записано в файлы{sent ? " и отправлено" : git.repo && ", в коммите ещё нет"}</PanelNote>
      {told.map((e) => (
        <div key={e.uid} className="px-2 py-1.5">
          <p className="wrap-break-word">
            {e.text}
            <Mark>{e.mark}</Mark>
          </p>
          <p className="truncate text-xs text-muted-foreground">{e.about}</p>
        </div>
      ))}
      {others.length > 0 && <PanelNote className="px-2 py-1.5 wrap-break-word">{told.length > 0 && "А также "}{others.join(", ")}</PanelNote>}
    </section>
  )
}
