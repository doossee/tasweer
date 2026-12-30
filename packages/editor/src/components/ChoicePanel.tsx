import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Check, Code, LoaderCircle } from "lucide-react"
import { RadioGroup } from "radix-ui"

import type { Say, Send } from "@/App"
import { updated } from "@/components/BranchHead"
import { Swatch } from "@/components/ColorField"
import { IconFace } from "@/components/IconSwap"
import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { getPages, versionUrl, type Choice, type Dispute, type Model, type Side } from "@/lib/api"
import { CALLED, capital } from "@/lib/called"
import { aimOf, allTheirs, colorIn, compared, headOf, isHarmless, optionsOf, saidIn, sharedAim, storyOf, titleOf } from "@/lib/disputes"
import type { IconChoice } from "@/lib/icons"
import { point } from "@/lib/pointed"
import { pageName, placeName } from "@/lib/search"
import { cn } from "@/lib/utils"

/** From so many places on it is worth a press to answer for all of them. */
const MANY = 4

type Props = {
  model: Model
  choice: Choice
  /** The page that is open, and whether a block is on it. */
  page: string
  isHere(id: string): boolean
  /** Shows a block on the site. With `here` only when its page is open. */
  onShow(id: string, here?: boolean): void
  resolveColor(name: string): string
  /** The markup of an icon as the site draws it. */
  drawIcon(icon: IconChoice): Promise<string | null>
  send: Send
  say: Say
}

/** What both sides have changed, each in its own way. The site shows what is chosen, and nothing else changes until all of it is. */
export function ChoicePanel({ model, choice, page, isHere, onShow, resolveColor, drawIcon, send, say }: Props) {
  const { about, from, disputes } = choice
  const isUpdate = about === "update"
  /** Pressed, but the server has not said yet what comes of it. */
  const [pressed, setPressed] = useState<Record<string, Side>>({})
  const [deciding, setDeciding] = useState(false)
  const sideOf = (d: Dispute) => pressed[d.key] ?? d.side
  const last = useRef<[string, Side] | null>(null)
  const choose = async (sides: Record<string, Side>) => {
    const [one, ...rest] = Object.entries(sides)
    last.current = rest.length ? null : one
    setPressed((now) => ({ ...now, ...sides }))
    await send("choose", { choices: sides })
    setPressed((now) => Object.fromEntries(Object.entries(now).filter(([key, side]) => sides[key] !== side)))
  }
  // Chosen, it is shown. It may be another block than before, or stand where there was none.
  useEffect(() => {
    const d = disputes.find((d) => d.key === last.current?.[0] && d.side === last.current[1])
    if (!d) return
    last.current = null
    if (d.id && model.elements[d.id]) onShow(d.id, true)
  }, [choice])
  useEffect(() => () => point(null), [])

  /** What can be seen right now comes first, and then nothing changes its place any more. */
  const [first] = useState(() => new Set(disputes.filter((d) => [d.id, d.near].some((id) => id && isHere(id))).map((d) => d.key)))
  const sorted = [...disputes.filter((d) => first.has(d.key)), ...disputes.filter((d) => !first.has(d.key))]
  /** A block is called by what the page shows of it, and keeps that name while another page is open. */
  const titles = useRef(new Map<string, ReturnType<typeof titleOf>>())
  for (const d of disputes) if (!titles.current.has(d.key) || (d.id && isHere(d.id))) titles.current.set(d.key, titleOf(model, d))
  /** Where the blocks of a file are seen. */
  const [pages, setPages] = useState<Record<string, string>>({})
  const files = useMemo(() => new Set(Object.values(model.elements).map(({ file }) => file)), [model.elements])
  const homeOf = (d: Dispute) => (d.kind === "file" ? (files.has(d.file) ? d.file : undefined) : [d.id, d.near].flatMap((id) => (id && !isHere(id) && model.elements[id]?.file) || [])[0])
  const unknown = [...new Set(disputes.flatMap((d) => homeOf(d) ?? []))].filter((file) => !(file in pages)).join("\n")
  useEffect(() => {
    for (const file of unknown.split("\n").filter(Boolean)) getPages(file).then(({ pages: [found = ""] }) => setPages((known) => ({ ...known, [file]: found })), () => {})
  }, [unknown])
  const awayOf = (d: Dispute) => {
    const at = pages[homeOf(d) ?? ""]
    if (!at || at === page) return undefined
    return pageName(at) ? `«${pageName(at)}»` : placeName(at)
  }

  const decide = async () => {
    setDeciding(true)
    const next = await send("decide")
    setDeciding(false)
    if (!next) return
    if (next.clash?.length) return say(`Эти файлы придётся соединить в редакторе кода: ${next.clash.join(", ")}`)
    if (next.choice) return say("Пока вы выбирали, появилось ещё что-то новое. Посмотрите, что осталось")
    say(isUpdate ? updated(next.git, from) : "Готово, правки на своих местах", false, isUpdate && next.git.back ? { label: "Вернуть как было", run: () => void send("git-back") } : undefined)
  }
  /** New things of both sides do no harm to each other: they stay, whatever is said about the rest. */
  const plain = disputes.filter((d) => !isHarmless(d))
  const all = (["mine", "theirs"] as const).find((side) => plain.every((d) => sideOf(d) === side))
  const aim = sharedAim(choice)
  return (
    <>
      <div data-choice={about} className="@container min-h-0 flex-1 overflow-y-auto pb-2">
        <div className="flex flex-col gap-1 px-4 pt-1 pb-3">
          <h3 className="font-medium text-pretty">{headOf(choice)}</h3>
          {aim && <p className="text-pretty text-subtle">{aim}</p>}
          <PanelNote>
            {!isUpdate && "Пока они ждали, код в этих местах поменялся. "}
            Выберите, что оставить: {CALLED.it} сразу покажет, как будет.
            {isUpdate && " Всё остальное соединится само."}
          </PanelNote>
        </div>
        {plain.length >= MANY && (
          <Segmented aria-label="Для всех мест сразу" className="mx-2 mb-2" value={all ?? ""} onValueChange={(side) => choose(Object.fromEntries(plain.map((d) => [d.key, side as Side])))}>
            <SegmentedItem value="mine">Везде ваше</SegmentedItem>
            <SegmentedItem value="theirs">{allTheirs(choice)}</SegmentedItem>
          </Segmented>
        )}
        <div className="grid items-start gap-2 px-2 @2xl:grid-cols-2">
          {sorted.map((d) => (
            <Card key={d.key} model={model} choice={choice} dispute={d} title={titles.current.get(d.key)!} aim={aim ? null : aimOf(d)} away={awayOf(d)} side={sideOf(d)} onChoose={(side) => choose({ [d.key]: side })} onShow={onShow} resolveColor={resolveColor} drawIcon={drawIcon} />
          ))}
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap gap-2 p-2.5">
        <Button variant="secondary" disabled={deciding} title={isUpdate ? "Ветка останется как есть" : "Правки подождут ещё"} onClick={() => send("choose")}>
          Не сейчас
        </Button>
        <Button className="flex-1" disabled={deciding} onClick={decide}>
          {deciding && <LoaderCircle className="animate-spin" />}
          {from ? <span className="truncate">Взять новое из {from}</span> : isUpdate ? "Обновить ветку" : "Готово"}
        </Button>
      </footer>
    </>
  )
}

const Snippet = ({ children }: { children: string }) => <code className="block max-h-40 overflow-hidden font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">{children}</code>

/** A text in which only the words that are new stand out. */
const Words = ({ children, was }: { children: string; was: string }) => compared(children, was).map(({ text, same }, i) => <span key={i} className={cn(same && "text-muted-foreground")}>{text}</span>)

type CardProps = { model: Model; choice: Choice; dispute: Dispute; title: ReturnType<typeof titleOf>; /** What the others have changed it for, when that is not said for all. */ aim: string | null; /** The page it is on, when that is not the open one. */ away?: string; side: Side; onChoose(side: Side): void; onShow(id: string): void } & Pick<Props, "resolveColor" | "drawIcon">

/** One thing in two versions. */
function Card({ model, choice, dispute: d, title, aim, away, side, onChoose, onShow, resolveColor, drawIcon }: CardProps) {
  const [coded, setCoded] = useState(false)
  const shown = d.id && model.elements[d.id] ? d.id : null
  // The block that is pointed at may change under the pointer.
  const over = useRef(false)
  useEffect(() => void (over.current && point(shown)), [shown])
  const story = storyOf(choice, d)
  const before = story || !d.base ? null : saidIn(model, d, "base")
  const was = (d.kind === "text" || d.kind === "lines" || d.phrase) && typeof d.base?.said === "string" ? d.base.said : null
  const options = optionsOf(model, choice, d)
  const codeOf = (side: Side) => (side === "both" ? undefined : d[side]?.code)
  /** Without words of its own a version is told by its code. */
  const isPlain = options.every((o) => o.text !== null)
  const pictured = d.picture && !d.by
  const isLater = d.unseen || (d.kind === "file" && !d.picture && side === (choice.about === "update" ? "theirs" : "mine"))
  const when = d.who && `${d.who.name ?? "Вы"}, ${new Date(d.who.at).toLocaleString("ru", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`
  return (
    <section
      data-dispute={d.kind}
      className="group min-w-0 rounded-xl bg-input p-1.5"
      onPointerEnter={() => {
        over.current = true
        point(shown)
      }}
      onPointerLeave={() => {
        over.current = false
        point(null)
      }}
    >
      <div className="flex items-start gap-1 pb-1 pl-2">
        <div className="min-w-0 flex-1 py-1">
          <h4 className="text-pretty wrap-anywhere" title={d.phrase?.key ?? (d.line ? `${d.file}, строка ${d.line}` : d.file)}>
            {shown ? (
              <button type="button" className="rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onShow(shown)}>
                {title.text}
              </button>
            ) : (
              title.text
            )}
            {title.mark && <span className="ml-1.5 text-xs text-muted-foreground">{title.mark}</span>}
            {away && <span className="text-xs text-muted-foreground"> на странице {away}</span>}
          </h4>
          {(story || before) && <PanelNote className="line-clamp-2 pt-0.5 wrap-anywhere">{story ?? `Раньше: ${before}`}</PanelNote>}
        </div>
        {isPlain && (d.mine?.code || d.theirs?.code) && (
          <Button variant="ghost" size="icon-sm" className="text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-pressed:opacity-100" aria-label="Код обеих версий" title="Код обеих версий" aria-pressed={coded} onClick={() => setCoded(!coded)}>
            <Code />
          </Button>
        )}
      </div>
      <RadioGroup.Root aria-label={title.text} value={side} onValueChange={(next) => onChoose(next as Side)} className={cn("gap-1", pictured ? "grid grid-cols-2" : "flex flex-col")}>
        {options.map((o) => {
          const code = codeOf(o.side)
          const color = o.side === "both" ? null : colorIn(d, o.side)
          const paint = color?.name ? resolveColor(color.name) : color?.value && CSS.supports("color", color.value) ? color.value : null
          return (
            <Option key={o.side} value={o.side} whose={o.whose} title={(o.side === "theirs" && when) || undefined} picture={pictured && o.side !== "both" ? versionUrl(d.key, o.side) : undefined} color={paint || undefined} icon={o.side === "both" ? undefined : d[o.side]?.icon} drawIcon={drawIcon} aim={o.side === "theirs" ? aim : null}>
              {o.text === null ? <Snippet>{code || "Ничего"}</Snippet> : <span className={cn("line-clamp-6", d.kind === "lines" && "whitespace-pre-line")}>{was === null ? o.text : <Words was={was}>{o.text}</Words>}</span>}
              {coded && o.text !== null && code && <span className="mt-1 block text-muted-foreground"><Snippet>{code}</Snippet></span>}
            </Option>
          )
        })}
      </RadioGroup.Root>
      {isLater && <PanelNote className="px-2 pt-1.5 pb-0.5">{`${capital(CALLED.at)} это появится${choice.about === "update" ? " после обновления" : ", когда вы нажмёте «Готово»"}.`}</PanelNote>}
    </section>
  )
}

/** One of the versions. A press puts it on the site at once. */
function Option({ value, whose, title, picture, color, icon, aim, drawIcon, children }: { value: Side; whose: string; title?: string; picture?: string; color?: string; icon?: IconChoice; aim: string | null; children: ReactNode } & Pick<Props, "drawIcon">) {
  const [face, setFace] = useState<string | null>(null)
  useEffect(() => {
    let on = true
    if (icon) drawIcon(icon).then((face) => on && setFace(face), () => {})
    return () => void (on = false)
  }, [icon?.source, icon?.name])
  return (
    <RadioGroup.Item
      value={value}
      title={title}
      className={cn(
        "group/option flex w-full min-w-0 gap-2 rounded-lg px-2 py-1.5 text-left text-subtle transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:bg-secondary data-[state=checked]:text-foreground",
        picture ? "flex-col" : "items-start"
      )}
    >
      {color && <span className="flex h-5 items-center"><Swatch color={color} /></span>}
      {face && <span className="flex h-5 shrink-0 items-center [&_svg]:size-4"><IconFace face={face} /></span>}
      {picture && <img src={picture} alt="" className="max-h-28 w-full rounded-md object-contain" />}
      {(!picture || aim) && (
        <span className={cn("min-w-0 wrap-anywhere", picture ? "order-last" : "flex-1")}>
          {!picture && children}
          {aim && <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{aim}</span>}
        </span>
      )}
      <span className={cn("flex h-5 shrink-0 items-center gap-1 text-xs text-muted-foreground", picture ? "w-full justify-between" : "max-w-32")}>
        <span className="truncate">{whose}</span>
        <Check className="size-3.5 shrink-0 text-foreground opacity-0 group-data-[state=checked]/option:opacity-100" />
      </span>
    </RadioGroup.Item>
  )
}
