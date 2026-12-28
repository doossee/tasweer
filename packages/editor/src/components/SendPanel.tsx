import { useEffect, useState, type ReactNode } from "react"
import { ArrowLeft, Check, Circle, CircleMinus, ExternalLink, LoaderCircle, Play, RotateCw, Send as SendIcon, Sparkles, SquareX, TriangleAlert, X } from "lucide-react"

import type { Say, Send } from "@/App"
import { ClashNote, useBranch } from "@/components/BranchHead"
import { RestNote } from "@/components/RestNote"
import { Answer } from "@/components/Talk"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PanelNote } from "@/components/ui/panel"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { getLog, openInEditor, type Delivery, type Model, type Sent, type SendStep, type Words } from "@/lib/api"
import { useLive } from "@/lib/live"
import { cn } from "@/lib/utils"

const ICONS = {
  waiting: <Circle className="text-muted-foreground/60" />,
  running: <LoaderCircle className="animate-spin text-component" />,
  ok: <Check className="text-success" />,
  failed: <SquareX className="text-destructive" />,
  off: <CircleMinus className="text-muted-foreground/60" />,
}
/** Commands and the look of Claude can be left out. The rest is needed to send anything. */
const isFree = (step: SendStep) => Boolean(step.command) || step.id === "review"

function StepLine({ step, delivery, send }: { step: SendStep; delivery: Delivery; send: Send }) {
  const live = useLive(step.status === "running" ? `${delivery.id}/${step.id}` : undefined)
  const [log, setLog] = useState<string | null>(null)
  const { id, label, status, note, old, command, seconds } = step
  // What a failed check says is what the person came for.
  useEffect(() => {
    if (status === "failed" && !old && step.said) getLog(id).then((r) => setLog(r.log), () => {})
    else setLog(null)
  }, [status, old, delivery.key])
  const about = old ? "Не проходит и без ваших правок, поэтому не мешает" : note || (status === "running" && live?.step) || (status === "off" && isFree(step) ? "Не запускается" : "") || command
  const turn = (on: boolean) => send("send-step", { id, on, keep: true })
  const hasActions = isFree(step) && delivery.status !== "sending"
  return (
    <div data-step={status} className="group">
      <div className="flex min-h-8 items-center gap-2 rounded-lg px-2 py-1 [&>svg]:size-4 [&>svg]:shrink-0">
        {old ? <SquareX className="text-muted-foreground" /> : ICONS[status]}
        <button type="button" disabled={!step.said} aria-expanded={step.said ? log !== null : undefined} className="min-w-0 flex-1 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => (log === null ? getLog(id).then((r) => setLog(r.log), () => {}) : setLog(null))}>
          <span className={cn("block truncate", ["waiting", "off"].includes(status) && "text-muted-foreground")}>{label}</span>
          {about && <span className={cn("block text-xs text-muted-foreground", note || old ? "text-pretty" : "truncate")}>{about}</span>}
        </button>
        {/* The buttons take the place of the time, so all lines end at one edge. */}
        <span className="grid shrink-0 items-center justify-items-end *:col-start-1 *:row-start-1">
          {seconds !== undefined && status !== "running" && <span className={cn("pr-1 text-xs text-muted-foreground tabular-nums", hasActions && "group-focus-within:opacity-0 group-hover:opacity-0")}>{seconds} с</span>}
          {hasActions && (
            <span className="flex opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
              {["ok", "failed"].includes(status) && (
                <Button variant="ghost" size="icon-sm" aria-label={`Повторить: ${label}`} title="Повторить" onClick={() => send("send-step", { id, on: true })}>
                  <RotateCw />
                </Button>
              )}
              {status === "off" ? (
                <Button variant="ghost" size="icon-sm" aria-label={`Запускать: ${label}`} title="Запускать" onClick={() => turn(true)}>
                  <Play />
                </Button>
              ) : (
                <Button variant="ghost" size="icon-sm" aria-label={`Не запускать: ${label}`} title="Не запускать, и в следующий раз тоже" onClick={() => turn(false)}>
                  <X />
                </Button>
              )}
            </span>
          )}
        </span>
      </div>
      {log !== null && (
        <pre data-log="" className="mx-2 mb-1.5 max-h-56 overflow-y-auto rounded-lg border bg-input px-2.5 py-2 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap select-text" ref={(box) => void box?.scrollTo(0, box.scrollHeight)}>
          {log.split("\n").slice(-200).join("\n")}
        </pre>
      )}
    </div>
  )
}

const Note = ({ children, act }: { children: ReactNode; act?: ReactNode }) => (
  <div className="mx-2 flex items-center gap-2 rounded-lg bg-custom-muted px-3 py-2 text-xs text-pretty text-custom">
    <div className="min-w-0 flex-1 wrap-break-word">{children}</div>
    {act}
  </div>
)

type Props = { model: Model; delivery: Delivery; busy: boolean; send: Send; say: Say; /** Back to the list of edits: everything goes on by itself. */ onBack(): void; onFix(): void }

/** The way of the edits to a review: what is checked, the words of the request, and the button that sends them. */
export function SendPanel({ model, delivery, busy, send, say, onBack, onFix }: Props) {
  const { status, steps, findings, target, passed, task, again, problem, clash, mixed, extra, auto, outdated, fixing } = delivery
  /** What the server does not have yet. */
  const [typed, setTyped] = useState<Partial<Words>>({})
  const fresh = Object.keys(typed).length > 0
  /** The server has the words from then on, for the next try too. */
  const keep = async (name = "send-words", more?: object) => {
    if (await send(name, { words: typed, ...more })) setTyped((now) => (now === typed ? {} : now))
  }
  // The checks may start over while somebody is still typing.
  useEffect(() => void (fresh && keep()), [delivery.key])
  // Another title may be let through.
  const refused = delivery.refused && !fresh
  const going = status === "preparing" || status === "sending"
  const over = status === "failed"
  const value = (name: keyof Words) => typed[name] ?? delivery[name] ?? ""
  const field = (name: keyof Words) => ({
    value: value(name),
    disabled: status === "sending",
    onChange: (e: { target: { value: string } }) => setTyped((t) => ({ ...t, [name]: e.target.value })),
    onBlur: () => fresh && keep(),
  })
  const failed = steps.some((s) => s.status === "failed" && !s.old)
  // What there is to choose takes the place of this panel by itself.
  const { moving, move } = useBranch({ model, send, say, onChanges: () => {} })
  const isBehind = clash.length > 0 && model.git.behind > 0
  const restart = () => send("send-start", { auto })
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
        <div className="flex items-start gap-1 px-1.5">
          <Button variant="ghost" size="icon-sm" aria-label="К списку правок" title="К списку правок" onClick={onBack}>
            <ArrowLeft />
          </Button>
          <div className="min-w-0 flex-1 pt-1">
            <h3 className="font-medium">Отправка на проверку</h3>
            <PanelNote>{task ? "Коммит в ветку, в которой вы работаете" : again ? "Добавится к запросу, который уже открыт" : `Своя ветка и запрос на слияние${target ? ` в ${target}` : ""}`}</PanelNote>
          </div>
        </div>
        <div className="flex flex-col px-1.5">
          {steps.map((step) => (
            <div key={step.id}>
              <StepLine step={step} delivery={delivery} send={send} />
              {step.id === "review" &&
                findings.map((f, i) => (
                  <div key={i} data-finding={f.serious ? "serious" : ""} className="mx-2 mb-1 flex gap-2 rounded-lg border px-2.5 py-2 text-xs">
                    <TriangleAlert className={cn("mt-px size-3.5 shrink-0", f.serious ? "text-destructive" : "text-muted-foreground")} />
                    <div className="min-w-0 flex-1">
                      <Answer>{f.text}</Answer>
                      {f.file && (
                        <button type="button" className="mt-1 block max-w-full truncate font-mono text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" title={f.file} onClick={() => openInEditor(f.file, f.line ?? 1)}>
                          {f.file.split("/").slice(-2).join("/")}
                          {f.line ? `:${f.line}` : ""}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
        {problem && (
          <div role="alert" className="mx-2 rounded-lg bg-removed px-3 py-2 text-xs wrap-break-word whitespace-pre-wrap text-destructive select-text">
            {problem}
            {clash.length > 0 && (
              <ul className="pt-1.5 font-mono wrap-anywhere">
                {clash.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {outdated && !over && (
          <Note
            act={
              <Button size="sm" variant="secondary" disabled={busy || status === "sending"} onClick={restart}>
                Проверить заново
              </Button>
            }
          >
            С начала проверок правки изменились. Уйдёт то, что было проверено.
          </Note>
        )}
        {mixed.length > 0 && <Note>В файлах с правками есть и ваши незаконченные изменения, они тоже уйдут: {mixed.join(", ")}</Note>}
        {!over && <RestNote model={model} send={send} className="px-3.5" />}
        {extra > 0 && <Note>Вместе с правками уйдут и ваши коммиты, которых ещё нет на сервере: {extra}</Note>}
        {!over && (delivery.title || fresh) && (
          <div className="flex flex-col gap-2.5 px-3.5">
            <label className="flex flex-col gap-1 text-xs text-subtle">
              {again || task ? "Название коммита" : "Название"}
              <Input {...field("title")} />
            </label>
            {!again && !task && (
              <>
                <label className="flex flex-col gap-1 text-xs text-subtle">
                  Ветка
                  <Input className="font-mono text-xs" spellCheck={false} {...field("branch")} />
                </label>
                <label className="flex flex-col gap-1 text-xs text-subtle">
                  Описание для коллег
                  {delivery.body === null ? <span className="rounded-lg border bg-input px-2.5 py-2 text-muted-foreground">Появится вместе с результатами проверок</span> : <Textarea className="max-h-80 text-xs leading-5" {...field("body")} />}
                </label>
              </>
            )}
          </div>
        )}
      </div>
      {/* The words would leave the field first, and the button would be off for that moment. */}
      <footer className="flex shrink-0 flex-col gap-2 p-2.5" onMouseDown={(e) => e.preventDefault()}>
        {/* What else goes along has to be seen first. */}
        {status === "preparing" && !failed && !mixed.length && !extra && (
          <label className="flex items-center gap-2 px-1 text-xs text-subtle">
            <span className="flex-1">Отправить сразу, как всё пройдёт</span>
            <Switch checked={auto} onCheckedChange={(on) => send("send-words", { auto: on })} />
          </label>
        )}
        {status === "ready" && failed && (
          <Button disabled={busy || fixing} onClick={onFix}>
            {fixing ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
            {fixing ? "Claude исправляет" : "Исправить с Claude"}
          </Button>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className={cn((over || refused) && "flex-1")} onClick={() => send("send-stop")}>
            {going ? "Остановить" : "Не отправлять"}
          </Button>
          {over && isBehind ? (
            <Button className="flex-1" disabled={busy || moving} onClick={() => move()}>
              {moving && <LoaderCircle className="animate-spin" />}
              Обновить ветку
            </Button>
          ) : over ? (
            <Button className="flex-1" disabled={busy} onClick={restart}>
              <RotateCw />
              Попробовать ещё раз
            </Button>
          ) : (
            <Button variant={passed && !refused ? "default" : "secondary"} className="flex-1" disabled={busy || status !== "ready" || !value("title").trim()} onClick={() => keep("send-go", { anyway: refused })}>
              {status === "sending" ? <LoaderCircle className="animate-spin" /> : <SendIcon />}
              {status === "sending" ? "Отправляю" : refused ? "Отправить без проверки" : passed ? "Отправить" : "Отправить как есть"}
            </Button>
          )}
        </div>
      </footer>
    </>
  )
}

/** Over the list of edits: where they were sent. */
export function SentNote({ sent, model, send, say }: { sent: Sent; model: Model; send: Send; say: Say }) {
  const { moving, clash, move } = useBranch({ model, send, say, onChanges: () => {} })
  const { behind } = model.git
  const time = new Date(sent.at)
  const day = time.toDateString() === new Date().toDateString() ? "" : `${time.toLocaleDateString("ru", { day: "numeric", month: "long" })} `
  return (
    <div data-sent="" className="mx-2 mb-2 flex flex-col gap-2 rounded-lg border px-3 py-2.5">
      <div>
        <p className="font-medium text-pretty">{sent.merged ? `Приняты в ${sent.target}` : sent.made ? "Отправлены на проверку" : "Ветка на сервере"}</p>
        <p className="truncate text-xs text-muted-foreground" title={sent.title}>
          {day}
          {time.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" })} · {sent.title}
        </p>
      </div>
      {clash ? (
        <ClashNote clash={clash} />
      ) : (
        <PanelNote>
          {sent.merged
            ? behind > 0
              ? "Обновите ветку, и эти правки будут уже в коде."
              : "Правки уже в коде."
            : sent.made
              ? "Когда запрос примут и вы обновите ветку, правки сами уйдут из этого набора. Новые добавятся к тому же запросу."
              : "Осталось создать запрос на слияние на странице сервера."}
        </PanelNote>
      )}
      {sent.merged && behind > 0 ? (
        <Button size="sm" className="self-start" disabled={moving} onClick={() => move()}>
          {moving && <LoaderCircle className="animate-spin" />}
          Обновить ветку
        </Button>
      ) : (
        sent.url && (
          <Button asChild size="sm" variant={sent.made ? "secondary" : "default"} className="self-start">
            <a href={sent.url} target="_blank" rel="noreferrer">
              <ExternalLink />
              {sent.made ? "Открыть запрос" : "Создать запрос"}
            </a>
          </Button>
        )
      )}
    </div>
  )
}

/** One line about a delivery, for places that have no room for more. */
export function gistOf({ status, steps, passed, problem, fixing, outdated }: Delivery) {
  if (status === "sending") return "Отправляю"
  if (status === "failed") return "Не вышло отправить"
  if (fixing) return "Claude исправляет"
  if (status === "ready") return problem ? "Не вышло отправить" : outdated ? "Правки изменились" : passed ? "Можно отправлять" : "Есть ошибки"
  const all = steps.filter((s) => s.status !== "off")
  return `Проверки ${all.filter((s) => ["ok", "failed"].includes(s.status)).length} из ${all.length}`
}
