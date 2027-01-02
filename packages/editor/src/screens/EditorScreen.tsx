import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { AppWindow, Check, CircleAlert, CircleDashed, Columns2, Component, CornerDownRight, Eraser, Eye, FileDiff, GitBranch, GitPullRequestArrow, ImagePlus, Keyboard, Layers as LayersIcon, LoaderCircle, MessageSquare, Monitor, MousePointer2, PanelLeft, PanelRight, Plus, Redo2, RotateCw, ScanSearch, SlidersHorizontal, Smartphone, Sparkles, SwatchBook, Tablet, Type, Undo2, X, type LucideIcon } from "lucide-react"
import { strongly, tokens } from "tasweer/classes"

import type { Say, Send, ToastAct } from "@/App"
import { AboutPanel } from "@/components/AboutPanel"
import { ApplyButton } from "@/components/ApplyButton"
import { AppSamples } from "@/components/AppSamples"
import { LEFT, useBranch } from "@/components/BranchHead"
import { ChangesPanel, retell } from "@/components/ChangesPanel"
import { CarriedName } from "@/components/CarriedName"
import { ComponentHead } from "@/components/ComponentHead"
import { ComponentStage, StageNote } from "@/components/ComponentStage"
import { DataMenu } from "@/components/DataMenu"
import { DeviceFrame, type Device, type Picking } from "@/components/DeviceFrame"
import { ElementMenu } from "@/components/ElementMenu"
import { HeldSign } from "@/components/HeldSign"
import { KeysPanel } from "@/components/KeysPanel"
import type { IconDoing } from "@/components/IconSwap"
import { InsertMenu, nameOfPiece, type Piece } from "@/components/InsertMenu"
import { Handles } from "@/components/Handles"
import { ComponentInspector, ElementInspector, type Actions } from "@/components/Inspector"
import { Layers } from "@/components/Layers"
import { ComponentList, Findings } from "@/components/LeftPanel"
import { COMING, PageSamples } from "@/components/PageSamples"
import { PictureAim } from "@/components/PictureAim"
import { PictureCheck } from "@/components/PictureCheck"
import { PictureFraming } from "@/components/PictureFraming"
import { PicturePicker } from "@/components/PicturePicker"
import { DressBar, PieceBar } from "@/components/PieceBar"
import type { OwnDoing } from "@/components/OwnFields"
import { PartList, PieceInspector, type DesignDoing } from "@/components/PieceInspector"
import { QuickBar } from "@/components/QuickBar"
import { SelectionBar, SelectionInspector } from "@/components/Selection"
import { gistOf } from "@/components/SendPanel"
import { SessionMenu } from "@/components/SessionMenu"
import { ChatPanel } from "@/components/ChatPanel"
import { UpdateButton } from "@/components/UpdateButton"
import { SidePanel, type TabInfo } from "@/components/SidePanel"
import { SkinPanel } from "@/components/SkinPanel"
import { SiteEdge } from "@/components/SiteEdge"
import { SiteSearch } from "@/components/SiteSearch"
import { StateMenu, StateNote } from "@/components/StateMenu"
import { VariantNote } from "@/components/VariantNote"
import { ViewMenu, type Screen } from "@/components/ViewMenu"
import { ZoomButton } from "@/components/ZoomButton"
import { WidthsDialog } from "@/components/WidthsDialog"
import { Button } from "@/components/ui/button"
import { Menu, MenuContent, MenuTrigger } from "@/components/ui/menu"
import { CanvasNote, PanelNote } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { Segmented, SegmentedItem } from "@/components/ui/segmented"
import { Tooltip } from "@/components/ui/tooltip"
import { addressOf, findRefusal, getPages, openInEditor, SITE, STAGE, type Around, type Changes, type CommitTarget, type ComponentInfo, type Edit, type EditInput, type ElementInfo, type Model, type Place, type Seam, type Shapes, type Skin, type Task, type Where, type Slot } from "@/lib/api"
import { alike, copyAll, inOneBox, moveAll, nameAll, nthIn, nthOf, outermost, removeAll, wrapAll } from "@/lib/blocks"
import { CALLED } from "@/lib/called"
import { hasRules } from "@/lib/cascade"
import { wholeChart } from "@/lib/charts"
import { isBeside, useClip, type Clip, type ThingClip } from "@/lib/clip"
import { copyAround, isAbout, likeOthers, missedBy } from "@/lib/copies"
import { inDesktop, tell, useFrame } from "@/lib/desktop"
import { canReplace } from "@/lib/drawings"
import { lookIn } from "@/lib/dress"
import { addressIn } from "@/lib/frame"
import { useFraming } from "@/lib/framing"
import { useWindow } from "@/lib/heard"
import { commandOf, COMMANDS, isTyping, lettersFor, nameKeys, PRESS, pressOf, useKeyName, type CommandId, type Keys } from "@/lib/keys"
import { faceOf, iconIn, rowOf, sizesIcons, swapsFor, told as toldTo, tryIcon, unsized, useIcon } from "@/lib/icons"
import { useKept } from "@/lib/kept"
import { type Condition, conditionNow, forgetPast, isApp, isFlutter, isHolder, isPiece, mirrorOf, plainTrouble, smallName, spotWords, type Start, WELL } from "@/lib/flutter"
import { codeName, isOfDart } from "@/lib/glyphs"
import { fixedLook, inHand, isStaged, propsIn, rootOf, slotOf } from "@/lib/kinds"
import type { Area, List } from "@/lib/list"
import { CHAT, chosenModel, type Chat } from "@/lib/chat"
import { attend, CLOSED, hide, inSight, show as put, toggle, type Dock, type Tab } from "@/lib/dock"
import { CLOSED as SHUT, groundIn, isForeign, isMade, isTaken, lineOf, lookHome, mayBeMade, placesOf, standsOut, useDesign, wears, type At, type Design, type Open, type PartOf } from "@/lib/design"
import { giveLooks, takeLook, type Taken } from "@/lib/look"
import { bestMatch, samples, type Match } from "@/lib/match"
import { seenOf } from "@/lib/asis"
import { canOffer, findOffers, madeFor } from "@/lib/offers"
import { ASK, aroundAll, bearerOf, blockOf, buttonAround, chainOf, firstWords, HOLDS_PAGES, holdsPages, homeIn, homeOf, homesOf, isBox, isHeld, isInFrame, isOpen, linesOf, neighbours, nextTo, reachable, rectOf, shownBy, step, tagOf, whyFixed, wholeOf, wordsOn, type Tree, type TreeNode } from "@/lib/tree"
import { fileName, holderOf, pictureIn, sourceOf, spotOf, usePhotos, type Goal, type Spot } from "@/lib/photos"
import { askClipboard, canAsk, isOpen as isClipboardOpen, SVG } from "@/lib/pasted"
import { keep, usePictures } from "@/lib/pictures"
import { useOwn, useOwnAll } from "@/lib/own"
import { DISPLAY, fullName, pathTo, pieceAt, pieceBy, WHENS } from "@/lib/pieces"
import { isShown, openersFor, press, startsOf } from "@/lib/openers"
import { useOutcomes } from "@/lib/outcomes"
import { usePaints } from "@/lib/paints"
import { keepPreview, preview } from "@/lib/preview"
import { acting, limitOf, listOf, splitKey, stronger, turnsOf, worksOn } from "@/lib/properties"
import { isAmong, learnPages, learnRoutes, likeness, pageName, pageOf, placeName, saidOn, type Item, type Said } from "@/lib/search"
import { refuse } from "@/lib/refused"
import { shootPage } from "@/lib/shot"
import { withRoom } from "@/lib/sides"
import { askedBy, FONT, IN_SKIN, paintSkin, SkinContext, type Trial } from "@/lib/skin"
import { isGliding, useGlide, useMovingSite } from "@/lib/glide"
import { hasLooks, lackOnScreen, makesSamples, standsApart, useStage, whereToSee, type Look } from "@/lib/stage"
import { calledOf, itemOf, listEdit, nameOfThing, stepsOf, thingAt, useThings } from "@/lib/things"
import { canDetach, canMark, HERE, isWorn, PARTLY, reachIn, sayReach, sharing, SITEWIDE, wayTo } from "@/lib/twins"
import { keepState, ORDER, STATES, type PageState } from "@/lib/states"
import { gist, isOver, isWorking, newsOf, requestsOf } from "@/lib/talks"
import { cn } from "@/lib/utils"
import { written } from "@/lib/variants"
import { hiddenCorners } from "@/lib/corners"
import { contentOf } from "@/lib/written"
import { zoomOut, zoomStep, zoomToSelected } from "@/lib/zoom"
import { isForAll } from "@/lib/ways"
import { checkWidths, problemKey, readWidth, type Problem } from "@/lib/widths"
import { domOf, homeOfPiece, isComponent, isPieceEdit, knowPage, labelAll, labelOf, madeIn, midway, nameOf, partOf, places, plural, quote, seenAt, spreadSaid, timesSeen, type PieceEdit } from "@/lib/words"

const DESKTOP: Device = { id: "main", name: "Компьютер", width: 1280 }
const PHONE: Device = { id: "main", name: "Телефон", width: 390 }
const TABLET: Device = { id: "main", name: "Планшет", width: 768 }
const VIEWS: Record<string, Device[]> = { both: [DESKTOP, { ...PHONE, id: "side" }], desktop: [DESKTOP], tablet: [TABLET], phone: [PHONE] }
type Tool = "select" | "view"

const SCREENS: Screen[] = [
  { value: "desktop", label: "Компьютер", icon: Monitor },
  { value: "tablet", label: "Планшет", icon: Tablet, note: String(TABLET.width) },
  { value: "phone", label: "Телефон", icon: Smartphone, note: String(PHONE.width) },
  { value: "both", label: "Компьютер и телефон", icon: Columns2 },
]
const CAPTION = 28
/** An address as the site knows it. */
const onSite = (path: string) => `/${path.slice(SITE.length)}`
/** What the site is searched for. */
type Sought = { text: string; /** The blocks that say it. */ ids: string[] } | { id: string; /** The component that is to be opened there. */ open?: string; /** The page that it was looked for from. */ from?: string; /** Where to look when it does not come here. */ then?: { pages: string[]; id: string } }
/** Longer than this, a key is held rather than pressed. */
const HOLD = 350
const HINT = 12_000
/** By this time an edit has reached the page. */
const LANDED = 600
/** So long words are waited for on a page that has just been opened, and so long after that they are still wanted. */
const PATIENCE = 5000
/** So often the page is asked whether it shows something new by now. */
const SOON = 60
/** The edits that change words. */
const SAID = ["text", "prop", "literal", "locale"]
/** What would be for all places a moment before one of them is apart. */
const WAIT = "Ещё секунда: этому месту готовится свой вид"
const WANTED = 90_000
/** So many times it is said that a picture let go over the page has become a part of it. */
const TOLD = 3
const READING = "Стили сайта ещё читаются. Попробуйте через секунду"
/** In so many files a page with a component is looked for. */
const FILES = 12
const GAP = 16
/** So close to all the room there is, the site takes all of it. */
const EDGE = 8
/** The width of the site stays as it is for so long after the room for it has last changed. */
const SETTLE = 90

/** Alone in so much room, the computer's screen is so wide. */
const widthIn = (room: number) => Math.max(DESKTOP.width, Math.floor(room))

const ignore = () => {}
const NONE: string[] = []
const NOBODY: HTMLElement[] = []

/** Groups of commands as they are needed, most often first. */
const USEFUL = ["Правка", "Панели", "Режимы", "Области"]
const ICONS: Partial<Record<CommandId, LucideIcon>> = {
  list: PanelLeft, panel: PanelRight, edit: MousePointer2, view: Eye, layers: LayersIcon, props: SlidersHorizontal, claude: MessageSquare,
  changes: FileDiff, skin: SwatchBook, about: AppWindow, check: ScanSearch, system: Component, keys: Keyboard, insert: Plus, undo: Undo2, redo: Redo2, state: CircleDashed,
}

type Props = { model: Model; busy: boolean; start: string | null; list: List; keys: Keys; send: Send; say: Say }

export function EditorScreen({ model, busy, start, list, keys, send, say }: Props) {
  const { root } = model.project
  /** The page that was open last in each project: projects take turns on one address, and work goes on where it was left. */
  const [pages, setPages] = useKept<Record<string, string>>("pages", {})
  const [path, setPath] = useState(() => [start, pages[root]].find((p) => p?.startsWith(SITE) && !p.startsWith("//")) ?? SITE)
  useEffect(() => setPages((p) => ({ ...p, [root]: path })), [path])
  /** One of the usual screens, or a width of the person's own. */
  const [kept, setView] = useKept(model.onPhone ? "phone-view" : "view", model.onPhone ? "phone" : "desktop")
  const view = kept in VIEWS ? kept : String(readWidth(kept) ?? "desktop")
  const [tool, setTool] = useState<Tool>(start ? "select" : "view")
  const [panels, setPanels] = useState(true)
  const { lights, update } = useFrame()
  /** Panels take room from the site, so there are none until one is asked for. */
  const [dock, setDock] = useKept<Dock>("panel", CLOSED)
  const [chat, setChat] = useKept<Chat>("chat", CHAT)
  const seen = (tab: Tab) => panels && inSight(dock, tab)
  const showTab = (tab: Tab) => {
    enter("panel")
    setPanels(true)
    setDock((d) => put(d, tab))
  }
  const toggleTab = (tab: Tab) => {
    enter(seen(tab) ? "site" : "panel")
    setPanels(true)
    setDock((d) => (panels ? toggle(d, tab) : put(d, tab)))
  }
  const docked = panels && dock.open
  const chatting = panels && !chat.hidden
  const [dockDrawn, dockBox] = useGlide<HTMLDivElement>(docked, "right")
  const crowded = docked || (chatting && chat.place === "left")
  useEffect(() => void list.room(crowded), [crowded])
  /** The list and a panel take turns: a panel sends the list away, and the list, when it is asked for, a panel. */
  const yieldToList = () => list.tight && setDock((d) => (d.open ? hide(d) : d))
  const listAsked = useRef(yieldToList)
  listAsked.current = yieldToList
  useEffect(() => {
    // Asked for in the app's menu.
    const onList = () => void listAsked.current()
    window.addEventListener("tasweer-list", onList)
    return () => window.removeEventListener("tasweer-list", onList)
  }, [])
  const enterList = () => {
    if (!list.shown) yieldToList()
    list.enter()
  }
  const toggleList = () => {
    // The window itself knows best whether the list is there: here the word of it comes a little late.
    if (!list.shown) yieldToList()
    list.toggle()
  }
  useEffect(() => void list.bare(!panels), [panels])
  /** Which was used last. The list, when it is used, stands before all of them. */
  const [last, setLast] = useState<Area>("site")
  const area: Area = !panels ? "site" : list.active ? "list" : (last === "panel" && docked) || (last === "chat" && chatting) ? last : "site"
  const enter = (next: Area) => {
    if (next === "list") return enterList()
    if (list.active) list.leave()
    setLast(next)
  }
  /** Gives the active area the room of the others, and takes it back. The site is left alone in the window, a panel or the chat takes about half of it. The list needs no more than it has, so from there the room goes to the site. */
  const grow = (which: Area = area) => {
    if (which === "panel") {
      setChat((c) => (c.place === "left" ? { ...c, wide: false } : c))
      return setDock((d) => ({ ...d, wide: !d.wide }))
    }
    if (which === "chat" && chat.place !== "line") {
      if (chat.place === "left") setDock((d) => ({ ...d, wide: false }))
      return setChat((c) => ({ ...c, wide: !c.wide }))
    }
    enter("site")
    setPanels((on) => !on)
  }
  const togglePanel = () => {
    enter(docked ? "site" : "panel")
    setPanels(true)
    setDock((d) => (docked ? hide(d) : { ...d, open: true }))
  }
  /** The screen that was pressed last: the bar stands there. */
  const [active, setActive] = useState<string | null>(null)
  const [pageState, setPageState] = useState<PageState>(() => {
    keepState("usual")
    return "usual"
  })
  const [greeted, setGreeted] = useKept("greeted", false)
  /** Something has been selected at least once. Until then the button of that mode says its name, and a double click offers it. */
  const [used, setUsed] = useKept("used", greeted)
  const offered = useRef(false)
  /** The hint gives way to the site after a while, and comes back next time until something is selected. */
  const [hinting, setHinting] = useState(true)
  /** How often it has been said what to do in a component that is open. */
  const [taught, setTaught] = useKept("parts-told", 0)
  const [teaching, setTeaching] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setHinting(false), HINT)
    return () => clearTimeout(timer)
  }, [tool])
  /** An element that repeats is on the page several times: `copy` tells which of them was picked. `more` are those that were added to it, and `at` has the copies of them. */
  const [{ id: selected, copy, more, at: moreAt, part: at = null }, setNow] = useState<{ id: string | null; copy: number; more: string[]; at?: Record<string, number>; /** Not a block of the code is selected, but a part of the component that is open. */ part?: At }>({ id: null, copy: 0, more: [] })
  /** What was pressed in the selected element: it may be one thing of a list that is shown there. */
  const [touched, setTouched] = useState<Element | null>(null)
  /** Counts what the person has selected. */
  const turns = useRef(0)
  const setPicked: typeof setNow = useCallback((next) => {
    turns.current++
    setTouched(null)
    setNow(next)
  }, [])
  /** Selects what an answer has brought, unless the person has gone on to another block meanwhile. */
  const follow = (turn: number, id: string | null, copy = 0) => turn === turns.current && setNow({ id, copy, more: [] })
  const setSelected = useCallback((id: string | null, copy = 0) => setPicked({ id, copy, more: [] }), [])
  /** Adds an element to what is selected, or takes it away from there. All its copies are selected with any of them, so a press on another one only goes over to that one. */
  const addSelected = useCallback((id: string, copy = 0) => setPicked((p) => {
    const all = p.id ? [p.id, ...p.more] : []
    const was = { ...p.at, ...(p.id && { [p.id]: p.copy }) }
    const at = { ...was, [id]: copy }
    const [first = null, ...rest] = !all.includes(id) ? [...all, id] : (was[id] ?? 0) === copy ? all.filter((o) => o !== id) : all
    return { id: first, copy: (first && at[first]) || 0, more: rest, at }
  }), [])
  /** The component that is open to have its look changed, or a block of a library. */
  const [open, setOpen] = useState<Open>(SHUT)
  const entered = open.key
  const setEntered = (key: string | null, stage = false, mark?: string) => setOpen(key ? { key, block: null, stage, mark } : SHUT)
  /** The copy of a component that gets a look of its own right where it stands. */
  const [loose, setLoose] = useState<string | null>(null)
  const [cell, setCell] = useState<Look>({})
  const [inserting, setInserting] = useState(false)
  /** Counts the times the chat was asked for: its field takes the keyboard each time. */
  const [asking, setAsking] = useState(0)
  /** Counts the presses of the microphone's key. */
  const [talking, setTalking] = useState(0)
  /** The search is open: what stands in its field at first, and where its middle is. */
  const [searching, setSearching] = useState<{ start: string; middle: number } | null>(null)
  /** Words that are not seen yet, or a block, and the pages that have them: one of those is being opened, or a window of it. */
  const [sought, setSought] = useState<(Sought & { pages: string[]; here: boolean; led: boolean }) | null>(null)
  /** What was typed in the search and is for Claude. */
  const [asked, setAsked] = useState<string | null>(null)
  /** The talk with Claude that goes on. */
  const [opened, setOpened] = useState<string | null>(null)
  /** Answers that have been on screen. The others call for attention. */
  const [read, setRead] = useState(() => model.tasks.map(newsOf))
  // What lies in another set of edits is not news.
  useEffect(() => setRead((r) => [...new Set([...r, ...model.tasks.map(newsOf)])]), [model.session])
  /** What the page has stumbled over. While nothing has been done since an update, it is the update that has broken it, maybe only because it needs packages that are not here yet. */
  const [broken, setBroken] = useState<string | null>(null)
  /** The same, on a page that was asked to show itself without its data. */
  const [helpless, setHelpless] = useState<string | null>(null)
  /** How the app itself is. One that does not come to its first page is stuck at its `start`. */
  const [{ unbuilt, behind, start: launch }, setCondition] = useState<Condition>(WELL)
  /** Where the app does not go on by itself. */
  const stuckAt = launch?.state === "builds" ? null : launch
  const lacks = model.git.back && model.git.dependencies && inDesktop
  /** A file that cannot be read. Its name says more than the words of what has stumbled over it. */
  const flawed = model.broken.find(({ file }) => broken?.includes(file))
  const plain = broken && isFlutter(model) ? plainTrouble(broken) : null
  /** An update that was begun elsewhere has left the marks of git in the code, and there is no page until it is finished. */
  const { stuck } = model.git
  const halfway = useBranch({
    model, send, say, onChanges: () => showTab("changes"),
    onClash: (files) => say(`Эти файлы нужно соединить в редакторе кода: ${files.join(", ")}`, true),
  })
  /** The answer over the chat's line hides so much of the site from below. */
  const [lift, setLift] = useState(0)
  const [checking, setChecking] = useState(false)
  /** What breaks at other widths, and what was about to be done with the edits. */
  const [checked, setProblems] = useState<{ found: Problem[]; then: "apply" | "send"; /** The set of edits that has them. */ session: string | null } | null>(null)
  const problems = checked?.session === model.session ? checked : null
  /** Problems the developer has seen and let through. */
  const accepted = useRef(new Set<string>())
  const [size, setSize] = useState({ width: 0, height: 0 })
  const measured = useRef(false)
  const [allFrames, setFrames] = useState<Record<string, { doc: Document; tree: Tree }>>({})
  // Alone on a large display, the computer's screen takes all the room there is.
  const [wide, setWide] = useState(DESKTOP.width)
  /** So many times more of the site than fits is drawn: it is about to grow smaller, and more of it will be seen. */
  const [taller, setTaller] = useState(1)
  // The site is laid out anew once the panels have come to rest, and until then only its picture grows or shrinks.
  useEffect(() => {
    if (!size.width) return
    const settle = () => setWide(widthIn(size.width))
    if (!measured.current) {
      measured.current = true
      return settle()
    }
    const timer = setTimeout(settle, SETTLE)
    return () => clearTimeout(timer)
  }, [size.width])
  const devices = useMemo<Device[]>(() => (view === "desktop" ? [{ ...DESKTOP, width: wide }] : (VIEWS[view] ?? [{ id: "main", name: "Своя ширина", width: Number(view) }])), [view, wide])
  /** A device that left the screen leaves an empty document behind. */
  const frames = useMemo(() => Object.fromEntries(devices.flatMap(({ id }) => (allFrames[id] ? [[id, allFrames[id]]] : []))), [allFrames, devices])
  /** A colour of the whole site that is being tried on. With every move of the pointer it is another one, so it goes past the state, or the whole window would be drawn anew. */
  const skin = useRef<{ now: Skin; trial: Trial | null }>({ now: model.skin, trial: null })
  skin.current.now = model.skin
  const paintPages = useCallback(() => {
    // An app paints itself, as soon as it has the new code.
    if (isApp) return
    const { now, trial } = skin.current
    for (const { contentDocument } of document.querySelectorAll("iframe")) if (contentDocument) paintSkin(contentDocument, now, trial)
  }, [])
  useLayoutEffect(paintPages, [model.skin, frames])
  const trySkin = useCallback((trial: Trial | null) => {
    skin.current.trial = trial
    paintPages()
  }, [])
  /** The colour that the panel with all of them has to open. */
  const [tone, setTone] = useState<{ name: string } | null>(null)
  const openSkin = (name?: string) => {
    setTone(name ? { name } : null)
    showTab("skin")
  }
  /** The open pages go by the new name and language at once, unless their code has put others there. */
  const named = useRef(model.about)
  useEffect(() => {
    const [was, now] = [named.current, model.about]
    named.current = now
    if (!was || !now) return
    for (const { doc } of Object.values(frames)) {
      if (now.title !== was.title && doc.title === was.title) doc.title = now.title
      if (now.lang !== was.lang && doc.documentElement.lang === was.lang) doc.documentElement.lang = now.lang
    }
  }, [model.about])
  const [matches, setMatches] = useState<Record<string, Match>>({})
  /** The one of two screens that the person works on: what is selected has been pressed there. */
  const barOn = devices.find((d) => d.id === active)?.id ?? devices[0].id
  const frame: { doc: Document; tree: Tree } | undefined = frames[barOn] ?? Object.values(frames)[0]
  const canvas = useRef<HTMLDivElement>(null)
  const lab = useRef<HTMLIFrameElement>(null)

  const component = entered ? (model.components[entered] ?? null) : null
  /** All that the component can look like is shown, instead of the page. */
  const apart = open.stage && standsApart(model, entered) ? component : null
  /** The last thing that a page was looked for, or that has been opened instead. */
  const seeking = useRef(0)
  /** Components that nothing is seen of by themselves. */
  const bare = useRef(new Set<string>())
  /** The samples that the page itself makes for that. */
  const [sampled, setSampled] = useState(COMING)
  /** What they are made after. */
  const nearby = useRef<Element | null>(null)
  const isOwnSample = makesSamples(model)
  /** Where it cannot make any, the component stands on a page of its own. An app has no other page than its own. */
  const staged = (isOwnSample && sampled.state !== "none") || isFlutter(model) || !apart?.system ? null : apart
  /** The page itself, also while the samples of a component lie over it. */
  const ground = useRef<Tree>(undefined)
  if (frame && !frame.tree.samples) ground.current = frame.tree
  const current = selected && model.elements[selected] ? selected : null
  const picks = useMemo(() => (current ? [current, ...more.filter((id) => model.elements[id])] : []), [current, more, model])
  const copies = (current && frame?.tree.byId.get(current)?.filter((n) => n.doms[0]?.isConnected)) || []
  const chosen = copies[copy] ?? copies[0]
  /** How many times it is on the page. */
  const times = copies.filter((n) => !n.of)
  /** The picture that is selected, or that what is selected only frames. */
  const picture = useMemo(() => {
    // A small drawing is an icon where the project has a set to take another one from.
    const draws = (svg: Element) => canReplace(model, frame!.tree, svg, entered) && !(model.icons.length && iconIn([svg]))
    const dom = chosen && !more.length ? pictureIn(chosen, draws) : null
    return dom && spotOf(dom, frame!.tree) ? dom : null
  }, [chosen, more, model, entered])
  const design = useDesign({ model, frame, open, at, chosen, soon: Boolean(chosen && frame && (model.theme.mute || (!more.length && mayBeMade(model, model.elements[chosen.id])))), isAway: Boolean(apart) && sampled.state !== "on" })
  // Whoever opens a component for the first times is told what to press there.
  useEffect(() => {
    if (!design.isOpen || taught >= TOLD) return
    setTaught((n) => n + 1)
    setTeaching(true)
    const timer = setTimeout(() => setTeaching(false), HINT)
    return () => (clearTimeout(timer), setTeaching(false))
  }, [design.isOpen, entered, open.block])
  knowPage(frame?.tree, [chosen, ...more.map((id) => frame?.tree.byId.get(id)?.[moreAt?.[id] ?? 0])].filter((n) => n !== undefined), touched)
  /** The component whose insides are worked with: the one that is open, or else the one that the selected block is a part of. */
  const home = current ? homeOf(model, current, entered) : entered
  const asWhole = (id: string) => wholeOf(model, frame?.tree, id, homeOf(model, id, entered))
  const blocks = useMemo(() => outermost(model, picks, asWhole), [picks, model, frame?.tree, entered])
  const busyTasks = requestsOf(model.tasks).filter((t) => (t.group ? model.tasks.some((o) => o.group === t.group && isWorking(o)) : isWorking(t)))
  /** What the button of a hidden chat counts: work that goes on and answers nobody has read. */
  const calling = busyTasks.length + model.tasks.filter((t) => isOver(t) && !read.includes(newsOf(t))).length
  /** The request whose variants are being tried on. A new one shows itself, an old one is opened from the list. */
  const [choosing, setChoosing] = useState<string | null>(null)
  const groups = [...new Set(model.tasks.flatMap((t) => t.group ?? []))]
  const known = useRef(groups)
  useEffect(() => {
    const added = groups.find((g) => !known.current.includes(g))
    known.current = groups
    if (added) setChoosing(added)
  }, [groups.join()])
  const choice = choosing && groups.includes(choosing) ? choosing : null
  const before = useRef(model.tasks)
  // Claude has finished something. If nobody is looking at that talk, it says so itself.
  useEffect(() => {
    const was = before.current
    before.current = model.tasks
    for (const t of model.tasks) {
      const old = was.find((o) => o.id === t.id)
      if (!old || !isWorking(old) || isWorking(t)) continue
      if (inDesktop) tell("ready")
      const seenNow = t.group ? choosing === t.group : t.id === opened && chatting
      if (seenNow || t.problem.startsWith("Остановлено")) continue
      if (t.group && was.some((o) => o.group === t.group && !isWorking(o))) continue
      if (t.status === "failed") say(`${t.label}: ${gist(t.problem)}`, true, { label: "Открыть", run: () => openTask(t.id) })
      else say(t.group ? `${t.label}: первый вариант готов` : `Claude: ${gist(t.turns.findLast((turn) => turn.answer)?.answer ?? "")}`, false, { label: "Открыть", run: () => (t.group ? setChoosing(t.group) : openTask(t.id)) })
    }
  }, [model.tasks])
  const { delivery } = model
  const session = model.sessions.find((s) => s.id === model.session)
  const sent = session?.sent
  const underway = delivery && (delivery.fixing || ["preparing", "sending"].includes(delivery.status))
  /** The task is done, but the person is still in its branch. */
  const isFinished = Boolean(sent?.merged && sent.task && sent.branch === model.git.branch)
  const way = useRef({ status: delivery?.status, key: delivery?.key, at: sent?.at, needs: sent?.needs, merged: sent?.merged, session: model.session })
  /** Whether something that the person has pressed was under way at the last drawing. What comes right after that is the answer to it, and not news. */
  const answered = useRef(false)
  // The same with the checks and the sending: they go on while the person is busy with something else.
  useEffect(() => {
    const was = way.current
    way.current = { status: delivery?.status, key: delivery?.key, at: sent?.at, needs: sent?.needs, merged: sent?.merged, session: model.session }
    if (was.session !== model.session) return
    const look = { label: "Посмотреть", run: () => showTab("changes") }
    // Others have gone on meanwhile, and nobody else here would tell.
    if (sent && sent.at === was.at && !inSight(dock, "changes")) {
      if (sent.needs === "update" && !was.needs) return say(`В ${sent.target} изменили те же места, что и в ваших правках на проверке`, false, look)
      // An update that has brought them tells about itself.
      if (sent.merged && !was.merged && !answered.current) return say(`Правки приняты в ${sent.target}`, false, look)
    }
    if (sent && sent.at !== was.at) {
      const { url } = sent
      say(sent.made ? "Правки отправлены на проверку" : `Ветка ${sent.branch} отправлена`, false, url ? { label: sent.made ? "Открыть запрос" : "Создать запрос", run: () => window.open(url) } : undefined)
    } else if (delivery && delivery.key === was.key && delivery.status !== was.status && !inSight(dock, "changes")) {
      if (delivery.status === "ready") say(delivery.problem ? "Отправить не получилось" : delivery.passed ? "Проверки прошли, правки можно отправлять" : "Проверки нашли ошибки", Boolean(delivery.problem) || !delivery.passed, look)
      if (delivery.status === "failed") say("Отправить не получилось", true, look)
    } else return
    if (inDesktop) tell("ready")
  }, [delivery?.key, delivery?.status, sent?.at, sent?.needs, sent?.merged, model.session])
  useEffect(() => void (answered.current = busy))
  const { translation } = model
  const translating = useRef(translation.busy)
  useEffect(() => {
    if (translating.current && !translation.busy) say(translation.problem || "Остальные языки переведены", Boolean(translation.problem))
    translating.current = translation.busy
  }, [translation.busy])
  // The chat is about what is selected: another element is another talk.
  const about = model.tasks.find((t) => t.id === opened)?.element
  useEffect(() => {
    if (current && about && current !== about) setOpened(null)
  }, [current])
  /** Outlines would only be in the way of comparing. */
  const sendVariant: Send = (name, body) => {
    setSelected(null)
    return send(name, body)
  }
  const tryVariant = (n: number) => {
    const wanted = model.tasks.find((t) => t.group === choice && t.variant === n)
    if (!busy && (n === 0 || wanted?.status === "review")) sendVariant("variant-try", { group: choice, id: wanted?.id ?? null })
  }
  const scaleIn = (room: number) => Math.min(1, Math.max(1, room - GAP * (devices.length - 1)) / devices.reduce((sum, d) => sum + d.width, 0))
  const scale = scaleIn(size.width)
  /** Where the site takes all the room, a panel beside it is pulled instead. */
  const whole = devices[0].width * scale > size.width - EDGE
  const edges = devices.length > 1 ? [] : (["left", "right"] as const).filter((side) => !whole || !(side === "right" ? docked : chatting && chat.place === "left"))
  const pull = (width: number) => setView(width > size.width - EDGE ? "desktop" : String(readWidth(String(Math.max(1, width)))))

  const leave = () => {
    setEntered(null)
    setSelected(null)
  }
  const isOn = open.key !== null || open.block !== null
  /** What was before each of the components that are open one in the other. `first` is the block that it was opened on. */
  const trail = useRef<{ to: string; open: Open; title: string; id: string | null; copy: number; part: At | null; first?: string; /** Another page, where that was. */ page?: string }[]>([])
  const cameFrom = trail.current.at(-1)?.to === (entered ?? open.block) ? trail.current.at(-1) : undefined
  const stepInto = (to: string, first?: string, page?: string) => {
    if (to === (entered ?? open.block)) return
    trail.current = [...(isOn && cameFrom ? trail.current : []), { to, open, title: design.title, id: current, copy, part: at, first, page }]
  }
  /** One step back: to the component that this one was opened in, or to the page. */
  const goBack = () => {
    if (cameFrom) trail.current = trail.current.slice(0, -1)
    setOpen(cameFrom?.open ?? SHUT)
    if (cameFrom?.page && cameFrom.page !== onSite(path)) return goTo(SITE + cameFrom.page.slice(1))
    if (cameFrom?.part && model.elements[cameFrom.part.id]) setPart(cameFrom.part)
    else setSelected(cameFrom?.id && model.elements[cameFrom.id] ? cameFrom.id : null, cameFrom?.copy)
  }
  /** From where a component stands on the page to all that it can look like, and back. */
  const toStage = (on: boolean) => {
    if (on) {
      nearby.current = (design.scope ?? chosen)?.doms[0] ?? null
      setOpen((now) => ({ ...now, stage: true }))
      return setSelected(null)
    }
    const isOnPage = staged ? frame?.tree.all.some((n) => model.elements[n.id]?.component === entered) : sampled.isOnPage
    isOnPage ? actions.open(entered!, { look: cell }) : void actions.find(entered!)
  }
  const goTo = (next: string) => {
    setPath(next)
    setSelected(null)
  }
  const pickTool = (next: Tool) => {
    setTool(next)
    if (next === "view") {
      leave()
      setCarried(null)
    }
  }
  const checkOn = seen("check")
  const toggleCheck = () => {
    if (!checkOn) work()
    toggleTab("check")
  }

  /** Elements with all their copies, on the screens that a change made on this one is for. */
  const everywhere = (ids: string[]) => {
    const [, most = Infinity] = limitOf(devices.find((d) => d.id === barOn)!.width, model.theme) || []
    return devices.flatMap((d) => (d.width < most && frames[d.id]) || []).flatMap((f) => ids.flatMap((id) => f.tree.byId.get(id) ?? [])).flatMap((n) => n.doms)
  }
  /** The code may dress other copies in another way, and a change of the look is for those that look like this one. `own` is what a copy of the component says itself. */
  const dressed = () =>
    picks.flatMap((id) => {
      const el = model.elements[id]
      const wayOf = (dom: Element | undefined) => el.className?.parts && String(slotOf(model, el, dom)?.picked)
      const pressed = domOf(id)
      const way = wayOf(pressed)
      // The page is asked about the first one, and another copy may have a state of its own.
      return everywhere([id]).filter((dom) => wayOf(dom) === way).toSorted((a, b) => Number(b === pressed) - Number(a === pressed)).map((dom) => ({ dom, own: Object.keys(slotOf(model, el, dom)?.own ?? {}) }))
    })
  const isHere = (id: string) => !frame || frame.tree.byId.has(id)
  const actions: Actions = {
    async stage(edit) {
      const holder = selected && model.elements[selected]?.parent
      const moved = [edit].flat()[0]
      const turn = turns.current
      const edits = [edit].flat()
      const classes = edits.flatMap((e) => (e.type === "class" ? Object.values(e.changes) : [])).filter((cls) => cls !== null)
      let given: Model | null = null
      const give = async (edits: EditInput[]) => {
        // What comes with another icon is about that one, and not about the one that is still there.
        const [first, ...others] = moved.type === "icon" ? edits : edits.flatMap((e) => toldTo(model, withRoom(model, e, domOf), icon))
        // The same said in another way is taken back in one step, unless something else has been done in between.
        const goesOn = given !== null && JSON.stringify(given.edits) === JSON.stringify(latestModel.current.edits)
        const body = { edit: others.length ? [first, ...others] : first, title: titleOf(edit), page: onSite(path), goesOn }
        return (given = await send("edit", body, moved.type === "move" ? entrust(moved.id, `Перенеси этот блок ${placeInWords(moved.place)}, вместе со всем, что ему нужно для работы.`) : undefined))
      }
      const doms = design.dress ? [design.dress.dom] : dressed().map(({ dom }) => dom)
      const { theme } = model
      /** Something else may dress the element too, a library or the block around it, and win over a plain class. */
      const strong = classes.length && theme.on && theme.signLast !== undefined ? edits.map((e) => (e.type === "class" ? { ...e, changes: stronger(e.changes, theme) } : e)) : null
      /** An element has got all that one of the edits gives. Where its code has left out some of that for the sake of other classes, those are what the person has chosen for it. */
      const hasGot = (dom: Element) => edits.some((e) => e.type === "class" && Object.values(e.changes).every((cls) => cls === null || dom.classList.contains(cls)))
      let isTaken = false
      let isStrong = false
      const takeBack = keepPreview(doms, {
        isTaken: () => isTaken,
        isHere: () => !strong || !doms.length || hasRules(doms[0].ownerDocument, classes.map((cls) => [cls, strongly(cls, theme.signLast)])),
        onWeak(dom) {
          if (strong && [dom, doms[0]].some((one) => one && hasGot(one))) isStrong = Boolean(give(strong))
          return isStrong
        },
        onLost: () => {
          if (isStrong) void give(edits)
          say(`Правка записана, но ${CALLED.at} она не видна: этот вид задаёт код`, false, current && classes.length ? entrust(current, `Сделай так, чтобы у этого элемента ${CALLED.at} были видны классы: ${classes.join(" ")}`) : undefined)
        },
      })
      const next = await give(edits)
      isTaken = true
      if (!next) {
        takeBack()
        return null
      }
      // What appeared becomes selected, in a copy the same that was picked; after a removal, the box it was in.
      const last = [edit].flat().at(-1)!
      const source = "id" in last && blocks.find((el) => el.id === last.id)
      if (next.select) follow(turn, source ? nthOf(next, next.select, nthIn(model, source)) : next.select)
      else if (selected && !next.elements[selected]) follow(turn, holder && next.elements[holder] ? holder : null)
      const only = Array.isArray(edit) ? null : edit
      if (only?.type === "insert" && next.select && next.elements[next.select].texts.length) setWriting(next.select)
      if (only?.type === "locale" && next.shared) {
        const { uses, was } = next.shared
        say(`Изменено в ${places(uses)}`, false, was === null ? undefined : { label: "Только здесь", run: () => void actions.stage({ ...only, alone: was }) })
      }
      // The look is for this place alone by now, and what a component says itself is the same wherever it stands.
      const spoken = open.mark && only && SAID.includes(only.type) && !next.shared ? next.edits.findLast((e) => e.type === only.type) : undefined
      const speaker = spoken && "id" in spoken && typeof spoken.id === "string" ? next.elements[spoken.id] : undefined
      const heard = timesSeen(next, speaker?.owner ?? null)
      if (speaker && heard > 1) say(`Слова изменились в ${places(heard)}: у этого места свой только вид`, false, entrust(speaker.id, "Сделай так, чтобы эти слова были другими только в этом месте, а в остальных остались как были."))
      if (only?.type === "class" && !sayOwn([slot, ...(design.dress?.slots ?? [])].find((one) => one?.target === only.target), only.changes)) {
        // Blocks that take their look from the same line of the code change together.
        const where = next.shared ? ` в ${places(next.shared.uses)}` : ""
        const was = only.alone === undefined && slot && isForAll(slot, only.changes) ? next.edits.findLast((e) => e.type === "class" && e.target === only.target)?.was : undefined
        if (was !== undefined) say(`Изменено${where} во всех состояниях`, false, { label: "Только в этом", run: () => void actions.stage({ ...only, alone: was }) })
        else if (where) say(`Изменено${where}`)
      }
      if (only?.type === "class" && !staged && Object.entries(only.changes).some(([key, value]) => key.endsWith("/radius") && value && !value.endsWith("rounded-none"))) setTimeout(() => cornersSeen.current(only.target), LANDED)
      return next
    },
    preview(look, within = (dom) => [dom], keeps = () => false) {
      const kept = new Map<Element, string[]>()
      const doms = dressed().flatMap(({ dom, own }) => within(dom).map((one) => (kept.set(one, own), one)))
      preview(doms, look, (dom, name) => isAbout(kept.get(dom)!, name) || keeps(dom, name))
    },
    open(key, options = {}) {
      const { look, part, dom = touched, stage = false, from, shared = false } = options
      seeking.current++
      setSought(null)
      hush()
      if (frame?.tree.samples && !stage) {
        setOpen((now) => ({ ...now, stage: false }))
        return setAwaited([key, options])
      }
      const shown = frame ? frame.tree.all.filter((n) => n.doms.length && model.elements[n.id]) : []
      const canStand = standsApart(model, key) && !bare.current.has(key)
      const isCopy = (n: TreeNode) => model.elements[n.id].component === key
      const isLikeOthers = (n: TreeNode) => !chainOf(n).some((one) => model.elements[one.id] && isCopy(one) && model.elements[one.id].mark)
      const isForAll = shared && (canStand || shown.some((n) => isCopy(n) && isLikeOthers(n)))
      const meant = isForAll ? shown.filter(isLikeOthers) : shown
      const own = meant.filter((n) => model.elements[n.id].owner === key)
      const copies = isFlutter(model) ? [] : meant.filter((n) => isCopy(n) && !n.of && rectOf([n]))
      const isHere = own.length > 0 || copies.length > 0
      const isApart = stage ? standsApart(model, key) : !isHere && canStand
      // One that is put together of others for some place is seen only there.
      if (!isHere && !isApart && frame && (isFlutter(model) || model.components[key].usages.length)) return void actions.find(key)
      // It starts with the copy that was selected, and in it with what was pressed.
      const hit = dom && !isApart ? blockOf(frame?.tree, dom) : null
      const near = chosen ? copies.filter((n) => chainOf(n).includes(chosen) || chainOf(chosen).includes(n)) : []
      const place = near.find((n) => chainOf(hit).includes(n)) ?? near[0] ?? copies.find((n) => chainOf(hit).includes(n)) ?? copies[0]
      const mark = options.mark ?? (place && !isApart && !isForAll ? wayTo(model, frame!.tree, place, key, cameFrom?.open.key).flatMap((id) => model.elements[id].mark ?? [])[0] : undefined)
      const within = (n: TreeNode) => (place ? chainOf(n).includes(place) : !chosen || chainOf(n).includes(chosen))
      const inside = reachable(model, hit, key)
      const button = inside && buttonAround(model, inside)
      const pressed = lineOf(model, button && own.includes(button) ? button : inside, hit, true)
      const isPart = (n: TreeNode) => isTaken(model, frame!.tree, n, { key, block: null, mark }, design.written)
      const { face } = model.components[key]
      let first = isApart ? undefined : (own.find((n) => n === part) ?? (pressed && within(pressed) ? pressed : null) ?? own.find((n) => within(n) && (face ? n.id === face : isPart(n))) ?? own.find(within) ?? own[0])
      // A box that only holds a button is as large as that, and it is the button that is meant.
      while (first && first !== part && isHolder(first.doms[0], first.id)) {
        const inside = first.children.filter((n) => own.includes(n))
        if (inside.length !== 1) break
        first = inside[0]
      }
      stepInto(key, first?.id, from)
      if (isApart) nearby.current = place?.doms[0] ?? null
      setEntered(key, isApart, mark)
      setCell({ ...model.components[key].cva?.defaults, ...(place && propsIn(model.elements[place.id])), ...look })
      if (tool === "view") setTool("select")
      if (isApart) return setSelected(null)
      const node = first ?? place
      if (node && (node === place || isPart(node))) return pickIn(node, dom, { key, mark })
      setSelected(first?.id ?? null, first && frame!.tree.byId.get(first.id)!.indexOf(first))
    },
    openBlock(id, dom = touched) {
      const node = frame?.tree.byId.get(id)?.[id === current ? copy : 0] ?? frame?.tree.byId.get(id)?.[0]
      if (!node) return
      stepInto(id)
      const { mark } = model.elements[id]
      setOpen({ key: null, block: id, stage: false, mark })
      if (tool === "view") setTool("select")
      pickIn(node, dom, { key: null, mark })
    },
    async find(key) {
      // Nobody knows how an app gets to its pages.
      if (isFlutter(model)) return say(whereToSee(model.components[key]))
      const usages = sharing(model, model.components[key]).map((id) => model.elements[id])
      const files = [...new Set(usages.map((el) => el.file))].slice(0, FILES)
      const turn = ++seeking.current
      const from = onSite(path)
      const found = await Promise.all(files.map(async (file) => ({ file, ...(await getPages(file).catch(() => ({ pages: [], all: [] }))) })))
      // Something else has been asked for since.
      if (turn !== seeking.current) return
      learnRoutes(found.flatMap(({ all }) => all))
      // This page is the nearest, and one that has an address of its own can be opened at once.
      const farOf = ({ pages }: { pages: string[] }) => (isAmong(pages, from) ? 0 : isAmong(pages, pageOf(pages, from)) ? 1 : 2)
      const [best, other] = found.filter(({ pages }) => pages.length).toSorted((one, other) => farOf(one) - farOf(other))
        .map(({ file, pages }) => ({ pages, id: usages.find((el) => el.file === file)!.id }))
      if (best) return seek(best.pages, { id: best.id, open: key, from, then: farOf(best) ? undefined : other })
      say("Не нашлось страницы, на которой он стоит", false, { label: "Поручить Claude", run: () => askClaude(fixedLook(model, model.components[key])?.ask) })
    },
    alone(id) {
      if (!model.elements[id].component) return void detach([id])
      const home = lookHome(model, id)
      if (!home.way.length && isWorn(model, id, chosen?.doms[0])) return letLoose(id)
      void detach([id, ...home.way], home.look)
    },
    swap(id, match) {
      const target = model.components[model.custom.find((c) => c.id === id)!.component]
      actions.stage({ type: "replace", id, componentKey: target.key, props: written(target.cva, match?.props ?? {}) })
    },
    async show(id) {
      const { file, line, owner } = model.elements[id]
      if (frame?.tree.byId.has(id) || isStaged(model, owner)) return reveal(id)
      const turn = ++seeking.current
      const { pages, all } = await getPages(file).catch(() => ({ pages: [], all: [] }))
      if (turn !== seeking.current) return
      learnRoutes(all)
      if (pages.length) seek(pages, { id })
      else if (standsApart(model, owner)) reveal(id)
      else say("Не нашлось страницы, на которой это видно", false, { label: "Открыть код", run: () => openInEditor(file, line) })
    },
    ask: (text) => askClaude(text),
    likeOthers: () => likeOthersHere(),
    resolveColor(token) {
      const doc = Object.values(frames)[0]?.doc
      const style = doc?.defaultView?.getComputedStyle(doc.documentElement)
      // One that is off the system is written out in the class, or the palette of Tailwind has it.
      let value = model.colorValues[token] ?? token.match(/^\[(.+)\]$/)?.[1] ?? style?.getPropertyValue(`--color-${token}`).trim() ?? ""
      for (let i = 0; i < 4 && value.includes("var("); i++) value = value.replace(/var\((--[\w-]+)[^()]*\)/g, (_, name) => style?.getPropertyValue(name).trim() ?? "")
      return value.replace(/^\d+ \d+ \d+$/, "rgb($&)")
    },
  }
  /** What a copy of a component wears is changed at its place. */
  const letLoose = (id: string) => {
    setLoose(id)
    say("Теперь вид меняется только у этой копии")
  }
  /** Gives one place a look of its own, which is changed from there on. `way` leads from it to the component that the look comes from. What was selected stays so. */
  const detach = async ([id, ...inside]: string[], look?: Record<string, string>) => {
    const name = nameOf(model, model.elements[id])
    const ask = `Сделай так, чтобы вид ${name} в этом месте можно было менять отдельно, а во всех остальных местах он остался как есть.`
    const next = await send("detach", { ids: [id], inside, title: here(name), page: onSite(path) }, entrust(id, ask))
    if (!next?.alone) return
    const { key, mark, born, by } = next.alone
    // A class that the place has had before is nothing to take back.
    const uids = next.edits.flatMap(({ uid }) => (model.edits.some((e) => e.uid === uid) ? [] : uid))
    justMade.current = uids.length ? { key, mark, uids, edits: printOf(next.edits) } : undefined
    const nodes = frame?.tree.byId.get(at?.id ?? current ?? "") ?? []
    const near = nodes.filter((n) => chainOf(n).some((one) => one.id === id))
    setComing({ id, key, mark, look, was: isOn ? entered : null, part: at && { ...at, id: born?.[at.id] ?? at.id }, selected: current && (born?.[current] ?? current), copy: Math.max(0, near.indexOf(nodes[at?.copy ?? copy])), until: Date.now() + PATIENCE })
    const { owner } = model.elements[id]
    const around = model.components[by ?? (timesSeen(model, owner) > 1 ? owner! : "")]
    say(around ? `Изменится там, где стоит ${around.name}: в ${places(timesSeen(model, around.key))}. Остальные останутся как есть` : "Теперь меняется только это место. Остальные останутся как есть")
  }
  /** The place on the page of what is open, where a change would be seen in others too. */
  const aloneHere = () => {
    // In an app all that a component is made of is a block of the code, and is selected like any other.
    const scope = isFlutter(model) ? entered && (chosen ?? frame?.tree.all.find((n) => model.elements[n.id]?.component === entered && n.doms[0]?.isConnected)) : design.scope
    if (!frame || open.stage || (open.mark && wearing.length < 2) || frame.tree.samples || !scope) return undefined
    const { block } = open
    if (block) return canMark(model, model.elements[block]) ? () => void detach([block]) : undefined
    if (!canDetach(model, entered)) {
      // The component stands only here, but what it takes from a library looks the same on all of the site.
      const el = model.elements[design.node?.id ?? ""]
      return design.reach?.wide && el && isForeign(el) && canMark(model, el) ? () => void detach([el.id]) : undefined
    }
    const way = wayTo(model, frame.tree, design.node ?? scope, entered!, cameFrom?.open.key)
    if (!way.length) return undefined
    return () => {
      const [dom] = scope.doms
      const pressed = design.piece?.[0] ?? design.node?.doms[0]
      if (way.length > 1 || !isWorn(model, way[0], dom) || (pressed && pressed !== dom)) return void detach(way)
      setEntered(null)
      setSelected(way[0], Math.max(0, frame.tree.byId.get(way[0])?.indexOf(scope) ?? 0))
      letLoose(way[0])
    }
  }
  /** The way from one place to what all the others show. Nothing where none of them can be seen from here. */
  const sharedHere = () => {
    if (!open.mark || !frame || !design.scope) return undefined
    if (!component) return wearing.some((el) => el.mark) ? undefined : () => actions.openBlock(open.block!, design.piece?.[0])
    const { key } = component
    const others = component.usages.filter((id) => !model.elements[id].mark)
    const isThere = others.some((id) => frame.tree.byId.get(id)?.some(({ doms }) => doms.length))
    if (!others.length || (!isThere && !standsApart(model, key))) return undefined
    return () => {
      // What was selected is selected there too. As long as nothing is different yet about this place, it is one of them.
      const alike = frame.tree.byId.get(design.node?.id ?? "")?.filter((n) => n.doms.length && !standsOut(model, n, { key })) ?? []
      const part = alike.find((n) => n === design.node) ?? alike[0]
      const dom = part && at?.path ? pieceBy(at.path, groundIn(model, frame.tree, part, { key }))?.[0] : part?.doms[0]
      actions.open(key, { shared: true, part, dom })
    }
  }
  /** The copy of the open component that is looked at, and what it says itself of its look. */
  const ownHere = () => {
    if (design.mine) return design.mine
    const [dom] = chosen?.doms ?? []
    const place = slot?.own && target ? copyAround(model, target, dom) : null
    return place && { copy: place, own: slot!.own!, dom }
  }
  const likeOthersHere = (properties?: string[]) => {
    const here = ownHere()
    if (here) void actions.stage(likeOthers(model, here.copy, here.own, properties ?? Object.keys(here.own), here.dom))
  }
  /** What this copy says itself does not change with the component, and the change of that `place` is seen on the others. */
  const sayOwn = (place: Slot | null | undefined, changes: Changes) => {
    const missed = place ? missedBy(ownHere()?.own ?? {}, place.classes, changes, design.width, model.theme) : []
    if (!missed.length) return false
    say(`Изменено в компоненте. У этой копии своё: ${listOf(missed, place!)}`, false, { label: "Сделать как в компоненте", run: () => likeOthersHere(missed) })
    return true
  }
  /** Where something is done. A start page without a name of its own says nothing. */
  const here = (what = "") => {
    const at = onSite(path)
    return [apart?.name ?? (at === "/" && what ? pageName(at) : placeName(at)), what].filter(Boolean).join(": ")
  }
  /** What a set of edits is called when this is the first thing done in it. */
  const titleOf = (edit: EditInput | EditInput[]) => {
    const [first] = [edit].flat()
    if (first.type === "text" || first.type === "locale" || first.type === "literal") return here(`«${first.value}»`)
    // A file may be called anything.
    if (first.type === "picture" || ("pictures" in first && first.pictures)) return here("картинка")
    if (first.type === "icon" || "icon" in first) return here("иконка")
    if (first.type === "pieces") return here(labelAll(model, first.of.map(({ id }) => id)))
    if ("name" in first && !["prop", "variant", "paint"].includes(first.type)) return here(first.name)
    const id = "by" in first ? first.by : "id" in first ? first.id! : "target" in first ? first.target : ""
    return here(model.elements[id] && labelOf(model, id))
  }
  /** What cannot be done by hand can be asked of Claude. */
  const entrust = (id: string, text: string): ToastAct => ({
    label: "Поручить Claude",
    async run() {
      const { page, width } = where()
      const next = await send("task-new", { id, text, label: labelOf(model, id), where: { page, width, within: [] }, model: chosenModel() })
      if (next) openTask(next.tasks[0].id)
    },
  })
  const placeInWords = (place: Place) => {
    const at = model.elements[addressOf(place)]
    return `${"into" in place ? "внутрь блока" : "before" in place ? "перед блоком" : "после блока"} ${labelOf(model, at.id)} (${at.file}, строка ${at.line})`
  }
  /** A piece picked before its place, or pictures: a press on the site says where. */
  const [carried, setCarried] = useState<Piece | Clip | { files: File[] } | null>(null)
  const given = carried && "files" in carried ? carried.files : null
  const piece = carried && !("files" in carried) ? carried : null
  /** What is held on its way out of a list, by its name. It goes where the button is let go, and not at all when that is beside the site. */
  const [pulled, setPulled] = useState<string | null>(null)
  const isLeft = useRef(false)
  /** On which other pages it would be seen where it is held now. */
  const [goalSpread, setGoalSpread] = useState<string | null>(null)
  const hold = (name: string) => {
    isLeft.current = false
    setPulled(name)
    const letGo = ({ target }: PointerEvent) => {
      isLeft.current = !(target instanceof Element && target.closest("[data-overlay]"))
      setPulled(null)
      if (isLeft.current) setCarried(null)
    }
    window.addEventListener("pointerup", letGo, { once: true })
  }
  /** It has just been put on the page, and its words are written first. */
  const [writing, setWriting] = useState<string | null>(null)
  useEffect(() => void (writing && current !== writing && setWriting(null)), [current])
  const placeBy = (el: ElementInfo): Place | null => {
    const node = frame?.tree.byId.get(el.id)?.[0]
    if (node && isBox(model, node)) return { into: homeIn(model, frame!.tree, node, home).id }
    const beside = model.elements[asWhole(wholeChart(model, el).id)]
    return beside.list ? { after: beside.id } : null
  }
  /** What the page shows of these blocks: the copies that are selected, or else the first ones. */
  const seenNow = (ids: string[]) => ids.map((id) => seenOf((chosen && chainOf(chosen).find((n) => n.id === id)) ?? frame?.tree.byId.get(id)?.find((n) => n.doms[0]?.isConnected)))
  /** Without a `key` it is a copy of blocks as they are now, and what the clipboard has stays there. */
  const putInto = async (place: Place, piece: Piece | Clip | (Pick<Clip, "ids" | "nth" | "name"> & { key: null })) => {
    if (!("key" in piece)) {
      const isMadeUp = "componentKey" in piece && (Object.keys(piece.told ?? {}).length > 0 || model.insertable.some((one) => one.key === piece.componentKey && one.isMadeUp))
      const next = await actions.stage({ type: "insert", place, ...piece } as EditInput)
      if (next && isMadeUp)
        say("Данные здесь придуманы. Впишите свои двойным нажатием", false, { label: "Связать с данными", run: () => askClaude("Свяжи этот блок с настоящими данными. Сейчас они придуманы и записаны прямо в коде.") })
      return next
    }
    const from = model.elements[piece.ids[0]]
    const turn = turns.current
    const next = await send("paste", { place, clip: piece.key ?? piece.ids, ...(!piece.key && { seen: seenNow(piece.ids) }), name: piece.name, title: here(piece.name), page: where().page }, from && entrust(addressOf(place), `Поставь ${placeInWords(place)} такой же блок, как ${labelOf(model, from.id)} (${from.file}, строка ${from.line}), вместе с данными, которые ему нужны.`))
    if (next?.select) follow(turn, nthOf(next, next.select, piece.nth))
    if (next?.left) say("Блок вставлен без условия, при котором он показывался: здесь его не проверить, поэтому блок виден всегда")
    if (next?.isStill) say("Вставлено с теми данными, что сейчас на экране. Сами они обновляться не будут", false, { label: "Связать с данными", run: () => askClaude(`Свяжи этот блок с настоящими данными, так же как ${labelOf(model, from.id)} (${from.file}, строка ${from.line}).`) })
    return next
  }
  const putDown = async (place: Place | null) => {
    setCarried(null)
    setPulled(null)
    // Refused there, it looks for another place.
    if (place && !(await putInto(place, piece!))) setCarried(piece)
  }
  const tryPiece = (place: Place) => findRefusal("key" in piece! ? { place, clip: piece.key } : { edit: [{ type: "insert", place, ...piece } as EditInput] })
  const tryPicture = (at: { place: Place } | { seam: Seam }) => findRefusal({ edit: [{ type: "insert", ...at, pictures: [] }] })
  /** Selects a part of the component that is open: the one that a dom is in, or the outermost. */
  const pickIn = (node: TreeNode, dom?: Element | null, within: Pick<Open, "key" | "mark"> = { key: entered }) => {
    const { tree } = frame!
    const ground = groundIn(model, tree, node, within)
    const piece = dom?.isConnected && node.doms.some((one) => one.contains(dom)) ? pieceAt(dom, ground) : []
    setPart({ id: node.id, copy: tree.byId.get(node.id)!.indexOf(node), path: within.mark || isMade(model, tree, node, design.written) ? ((piece.length > 0 && pathTo(piece, ground)) || [0]) : null })
  }
  const setPart = (part: At) => setPicked({ id: null, copy: 0, more: [], part })
  /** The component whose samples have been begun with. */
  const begun = useRef<string | null>(null)
  // One without a look of its own has nothing in the panel to begin with, so its first part is selected, as it is on a page.
  useEffect(() => {
    if (!apart) begun.current = null
    if (!apart || (apart.system && !isFlutter(model)) || apart.slot || begun.current === apart.key || current || sampled.state !== "on" || !frame?.tree.samples) return
    if (apart.cva && (apart.cva.base || Object.values(apart.cva.groups).some((looks) => Object.values(looks).some(Boolean)))) return
    const first = frame.tree.all.find((n) => n.doms.length && model.elements[n.id]?.owner === apart.key)
    if (!first) return
    begun.current = apart.key
    if (isTaken(model, frame.tree, first, { key: apart.key, block: null }, design.written)) pickIn(first)
    else setSelected(first.id, frame.tree.byId.get(first.id)!.indexOf(first))
  })
  const select = (id: string | null, options: Picking = {}) => {
    const look = lookIn(options.at)
    if (look) setCell(look)
    if (id && options.way !== undefined && !options.open) return setPart({ id, copy: options.copy ?? 0, path: options.way })
    if (id && options.add) return addSelected(id, options.copy)
    if (!id || !options.open) {
      // A press beside the component that is open leaves it. Among its samples there is nothing else to go to.
      if ((entered || open.block) && !options.stay && !frame?.tree.samples && !(id && entered && isOpen(model, model.elements[id].owner, entered))) setEntered(null)
      setSelected(id, options.copy)
      return setTouched(options.at ?? null)
    }
    const el = model.elements[id]
    if (el.component) actions.open(el.component, { look: propsIn(el), part: options.part, dom: options.at })
    else actions.openBlock(id, options.at)
  }
  const latestSelect = useRef(select)
  useEffect(() => void (latestSelect.current = select))
  const missed = useRef(0)
  const sayMissed = (...words: Parameters<Say>) => {
    missed.current = Date.now()
    say(...words)
  }
  /** That something is not there is of no interest once another thing is looked for. */
  const hush = () => {
    if (Date.now() - missed.current < 2 * PATIENCE) say("")
    missed.current = 0
  }
  /** Pointing at something in a list means working on it, not using the site. */
  const work = () => setTool((t) => (t === "view" ? "select" : t))
  const reveal = (id: string, copy = 0) => {
    work()
    const { owner } = model.elements[id]
    // A part of the design system that this page does not show can still be seen on the stage of its component.
    const isAway = !frame?.tree.byId.has(id) || (frame.tree.samples && owner === entered)
    setEntered(isStaged(model, owner) || (isAway && standsApart(model, owner)) ? owner : null, isAway)
    setSelected(id, copy)
  }

  /** The search stands where the address is, or over the site when there is none. */
  const search = (start = "") => {
    enter("site")
    const { left, width } = (document.querySelector("[data-address]") ?? canvas.current!).getBoundingClientRect()
    setSearching((open) => (open ? null : { start, middle: left + width / 2 }))
  }
  useEffect(() => void (frame && learnPages(frame.doc)), [frame])
  const revealNode = (node: TreeNode) => reveal(node.id, frame!.tree.byId.get(node.id)!.indexOf(node))
  const pickSaid = ({ node }: Said) => revealNode(node)
  /** Opens a page that has it, or one that leads there, and waits until it is seen. */
  const seek = (pages: string[], what: Sought, to = pageOf(pages, onSite(path))) => {
    const here = to === onSite(path)
    hush()
    leave()
    if (!here) goTo(SITE + to.slice(1))
    setSought({ ...what, pages, here, led: !isAmong(pages, to) })
  }
  useEffect(() => {
    // The site opens an address later than it is given one, and tells of its own later than it opens them.
    if (!sought || !frame || ![path, frame.doc.defaultView?.location.pathname ?? ""].every((at) => isAmong(sought.pages, onSite(at)))) return
    if ("id" in sought) {
      const { id, open: key, from } = sought
      if (!(key ? frame.tree.all.some((n) => n.doms.length && model.elements[n.id]?.component === key) : isShown(frame.tree, id))) return
      setSought(null)
      return key ? actions.open(key, { from, shared: !model.elements[id].mark }) : reveal(id)
    }
    const [said] = saidOn(model, frame, likeness(sought.text), 1)
    if (!said) return
    setSought(null)
    pickSaid(said)
  }, [sought, frame, path])
  const latestFrame = useRef(frame)
  latestFrame.current = frame
  // What they stand in is opened for them, one thing after another. Where only the user can do that, they are found by themselves afterwards.
  useEffect(() => {
    if (!sought) return
    const { pages, here, led } = sought
    const key = "id" in sought ? sought.open : undefined
    const what = "id" in sought ? "блок" : "текст"
    const starts = key ? startsOf(model, key) : "id" in sought ? [sought.id] : sought.ids
    const ask = key && fixedLook(model, model.components[key])?.ask
    const tell = ({ openers, closed }: Awaited<ReturnType<typeof openersFor>>) =>
      sayMissed(
        openers.some(({ given }) => given) ? `Этот ${what} открывается нажатием на строку списка, а строк на странице сейчас нет.`
        : closed ? `Этого ${what}а сейчас нет на экране. Откройте окно с ним${tool === "view" ? "" : `: ${PRESS} по кнопке`}.`
        : `Этого ${what}а сейчас нет на странице: он появляется вместе с данными.`,
        false, ask ? { label: "Поручить Claude", run: () => askClaude(ask) } : undefined,
      )
    const pressed = new Set<string>()
    let until = Date.now() + (here ? LANDED : PATIENCE)
    let isOver = false
    const look = async () => {
      const now = latestFrame.current
      const isLanded = now && isAmong(pages, onSite(now.doc.defaultView?.location.pathname ?? ""))
      const found = (isLanded && (await openersFor(model, now.tree, starts).catch(() => null))) || { openers: [], closed: true }
      if (isOver) return
      const next = found.openers.find((one) => !pressed.has(JSON.stringify(one)) && press(latestFrame.current!.tree, one))
      if (next) pressed.add(JSON.stringify(next))
      // A window may ask for its data first.
      if (next) until = Date.now() + PATIENCE
      else if (Date.now() > until) return "id" in sought && sought.then ? seek(sought.then.pages, { id: sought.then.id, open: key, from: sought.from }) : tell(found)
      timer = setTimeout(look, next ? 2 * LANDED : LANDED)
    }
    let timer = led ? setTimeout(() => sayMissed(`Этот ${what} на странице, которая открывается отсюда. Откройте её, и ${what} выделится.`), LANDED) : setTimeout(look, here ? 0 : LANDED)
    const end = setTimeout(() => setSought(null), WANTED)
    return () => {
      isOver = true
      clearTimeout(timer)
      clearTimeout(end)
    }
  }, [sought])
  useEffect(() => void (current && setSought((now) => (now && "id" in now && now.id === current ? now : null))), [current])
  // Those that are put together in the project may show nothing with data that is made up for them, and are looked at where they stand.
  const isBare = apart && !apart.system && !isFlutter(model) && (sampled.lack || sampled.state === "none") ? apart.key : null
  useEffect(() => {
    if (!isBare) return
    bare.current.add(isBare)
    void actions.find(isBare)
  }, [isBare])
  /** What is to be opened on the page, as soon as that is back from behind the samples. */
  const [awaited, setAwaited] = useState<Parameters<Actions["open"]> | null>(null)
  useEffect(() => {
    if (!awaited || frame?.tree.samples) return
    setAwaited(null)
    actions.open(...awaited)
  }, [awaited, frame])

  /** One place has got a look of its own: that is opened as soon as the page shows it. What was selected in the component that it `was` stays so. */
  type Coming = { id: string; key: string | null; mark?: string; look?: Record<string, string>; was: string | null; part: At | null; selected: string | null; copy: number; until: number }
  const [coming, setComing] = useState<Coming | null>(null)
  useEffect(() => {
    if (!coming) return
    const { id, key, mark, look, was, part, selected, copy, until } = coming
    const isThere = () => Boolean(mark ? frame?.doc.querySelector(`.${CSS.escape(mark)}`) : frame?.tree.all.some(({ id, doms }) => doms.length && [model.elements[id]?.component, model.elements[id]?.owner].includes(key)))
    /** A block of a component that is still one for all is on the page with the other places too, and `copy` counts only those of this one. */
    const nthOnPage = (id: string) => {
      const all = (mark && frame?.tree.byId.get(id)) || []
      const own = all.filter((n) => wears(n, mark))
      return own.length ? all.indexOf(own[copy] ?? own[0]) : copy
    }
    const open = () => {
      const last = trail.current.at(-1)
      // It takes the place of what was open, and the way back stays the same.
      if (was && last?.to === was) trail.current = [...trail.current.slice(0, -1), { ...last, to: key ?? id }]
      else if (key === null) stepInto(id)
      if (key === null) {
        setOpen({ key, block: id, stage: false, mark })
        return setPart(part ?? { id, copy: nthOnPage(id), path: [0] })
      }
      if (!was) return actions.open(key, { look, mark })
      setEntered(key, false, mark)
      // A block of the code is for all places, and for one of them it is taken like a part that a library has made.
      if (part || (mark && selected)) setPart({ ...(part ?? { id: selected!, path: [0] }), copy: nthOnPage(part?.id ?? selected!) })
      else setSelected(selected, copy)
    }
    // A class that has come to a tag changes nothing else there, and nobody tells of it.
    const timer = setInterval(() => {
      const isLate = Date.now() > until
      if (!isLate && !isThere()) return
      setComing(null)
      if (!isLate) return open()
      justMade.current = undefined
      // A library that does nothing with the class leaves nothing to go by, and then the code is as it was.
      if (mark) void send("undo").then(() => say(`${nameOf(model, model.elements[id])} не берёт вид от своего места`, false, entrust(id, "Сделай так, чтобы вид в этом месте можно было менять отдельно от остальных.")))
    }, SOON)
    return () => clearInterval(timer)
  }, [coming, frame, model])
  // However a block has been selected in the one place that is open, it is a part of that place: what its code says is for all of them.
  useEffect(() => {
    if (open.mark && chosen && frame && design.holds(frame.tree, chosen)) pickIn(chosen, null, open)
  }, [open.mark, chosen])
  /** The place that has got a look of its own, by which edits, and all the edits of that moment. With `isOlder` there have been others since then. */
  const justMade = useRef<{ key: string | null; mark?: string; uids: string[]; edits: string; isOlder?: boolean }>(undefined)
  const printOf = (edits: Edit[]) => edits.map((e) => `${e.uid} ${e.v ?? 0}`).join()
  useEffect(() => {
    const made = justMade.current
    if (made && printOf(model.edits) !== made.edits) made.isOlder = true
  }, [model])
  // Where nothing has been changed after that, nothing is left behind: there would be an edit that no one sees, and code that does nothing.
  useEffect(() => {
    const made = justMade.current
    if (!made || coming || busy) return
    const isIt = (one: Open) => (made.mark ? one.mark === made.mark : one.key === made.key)
    if ([open, ...(isOn && cameFrom ? trail.current.map((step) => step.open) : [])].some(isIt)) return
    // The last change may still be on its way.
    const timer = setTimeout(() => {
      justMade.current = undefined
      if (printOf(latestModel.current.edits) !== made.edits || busyTasks.length) return
      // What was changed and changed back again is the last step now.
      void (made.isOlder ? send("unstage", { uid: made.uids }) : send("undo"))
    }, LANDED)
    return () => clearTimeout(timer)
  }, [open, coming, busy])
  const wearersOf = (mark: string | undefined) => (mark ? Object.values(model.elements).filter((el) => (tokens(el.className?.classes ?? "") as string[]).includes(mark)) : [])
  /** The blocks of the code that have the class of the place that is open: a copy of it has the same one. */
  const wearing = useMemo(() => wearersOf(open.mark), [open.mark, model])
  /** The class that has been taken back while its place was open. */
  const lost = useRef<string>(undefined)
  useEffect(() => void (lost.current = undefined), [open.key, open.block, open.stage])
  // Without its class there is no such place any more, and with the class it is there again.
  useEffect(() => {
    if (coming) return
    if (open.mark ? wearing.length : !wearersOf(lost.current).length) return
    const mark = open.mark ? undefined : lost.current
    lost.current = open.mark
    setOpen((now) => ({ ...now, mark }))
  }, [open.mark, model])

  /** The part of a component that is to be selected, by its name, once the component is open. */
  const [wanted, setWanted] = useState<string | null>(null)
  useEffect(() => {
    const isWanted = (one: PartOf) => fullName(one) === wanted
    const gone = design.hidden.find(isWanted)
    const part = design.parts.find(isWanted) ?? gone
    if (part) onDesign.pick(part)
    if (gone && part === gone) say(`Эта часть скрыта: ${midway(gone.name)}`, false, { label: "Показать", run: () => latestTurn.current(gone, false) })
    if (part) return setWanted(null)
    const timer = wanted && setTimeout(() => setWanted(null), PATIENCE)
    return () => clearTimeout(timer || undefined)
  }, [wanted, design.parts, design.hidden])
  const showPiece = (e: PieceEdit) => {
    const key = homeOfPiece(model, e)
    const id = e.id && model.elements[e.id] ? e.id : null
    const page = e.page ?? onSite(path)
    setWanted(e.piece)
    if (id && !frame?.tree.byId.has(id) && page !== onSite(path)) return seek([page], { id, ...(key && { open: key }) }, page)
    if (key) return actions.open(key)
    if (id) actions.openBlock(id)
  }
  /** The block of an edit, on the page where it was made. */
  const showEdit = (e: Edit) => {
    if (e.type === "head") return showTab("about")
    if (isPieceEdit(e)) return showPiece(e)
    const asked = askedBy(e)
    if (asked !== null) return openSkin(asked)
    const { id, key, look } = seenAt(model, e)
    if (key) return actions.open(key, { look, stage: true })
    if (id && isShown(frame?.tree, id)) return reveal(id)
    const page = e.page ?? onSite(path)
    if (id) return seek([page], { id }, page)
    if (page !== onSite(path)) goTo(SITE + page.slice(1))
  }

  /** New blocks go into a selected box, or right after any other selected block. */
  const target = current ? model.elements[current] : null
  /** On another page it would go where nobody sees it, and beside the title of a page it would be on all of them: then its place is asked for. */
  const place = target && frame?.tree.byId.has(target.id) && (entered || !isInFrame(model, frame.tree, frame.tree.byId.get(target.id)![0])) ? placeBy(target) : null
  /** Beside a piece of a text there is room only for words, and everything else goes beside the whole text. */
  const placeOfBlock = place && isPiece(model, target!) ? (target!.grip ? placeBy(model.elements[target!.grip]) : null) : place
  const insert = (piece: Piece, isPulled = false) => {
    if (isPulled) {
      hold(nameOfPiece(model, piece))
      return setCarried(piece)
    }
    const row = target ? rowOf(model, chosen, smallName(piece)) : null
    if (row) return void putInto({ into: row, first: true }, "icon" in piece && !isFlutter(model) && sizesIcons(chosen!.doms[0]) ? { icon: { ...piece.icon, props: unsized(piece.icon.props) } } : piece)
    const to = "block" in piece && (piece.block === "text" || piece.block === "heading") ? place : placeOfBlock
    void (to ? putInto(to, piece) : setCarried(piece))
  }
  /** A component that cannot do without data gets made-up ones, if anything is seen of it with them. */
  const insertMade = async (key: string, needs: Shapes | null | Promise<Shapes | null>, isPulled = false, put: (piece: Piece) => void = insert) => {
    const component = model.components[key]
    if (isPulled) hold(component.name)
    const shapes = await needs
    const made = frame && shapes && (await madeFor(frame.doc, component, shapes))
    if (isPulled && isLeft.current) return
    if (made) return (isPulled ? setCarried : put)({ componentKey: key, ...made })
    say(`${component.name} сам по себе ничего не показывает: ему нужны настоящие данные или блок вокруг. Скопируйте его там, где он стоит, и вставьте куда нужно`, false, component.usages.length ? { label: "Показать, где он стоит", run: () => void showCopy(key) } : undefined)
  }
  /** Selects a block of the site that is this component, on its page. */
  const showCopy = (key: string) => {
    const { usages } = model.components[key]
    return actions.show(usages.find((id) => frame?.tree.byId.get(id)?.some((n) => n.doms.length)) ?? usages[0])
  }
  /** One more of a component of the list, or of the one that is open: its place is asked for on the page. */
  const putAnother = (key: string, isPulled = false) => {
    if (isOn) leave()
    if (model.insertable.some((one) => one.key === key)) return isPulled ? insert({ componentKey: key }, true) : setCarried({ componentKey: key })
    void insertMade(key, findOffers(model, key).then(([offer]) => offer?.shapes ?? null, () => null), isPulled, setCarried)
  }

  /** Everything that is selected, or can be: the keys, the menu and the bar all come here. */
  const free = tool === "select" && !staged && !model.showOriginal
  const { thing, things, onThing, onThings, isAsking } = useThings({
    model, frame, touched,
    chosen: picks.length === 1 ? chosen : undefined,
    open: free,
    onTouch(item, by) {
      if (by) setSelected(by.id, frame!.tree.byId.get(by.id)!.indexOf(by))
      setTouched(item)
      if (by) return
      // It may be shown by another copy of the selected element.
      const at = item ? copies.findIndex(({ doms }) => doms.some((dom) => dom.contains(item) || item.contains(dom))) : -1
      if (at >= 0) setNow((now) => ({ ...now, copy: at }))
    },
    onGone: ({ inner, outer }) => (inner ? setTouched(null) : outer ? setSelected(null) : setSelected(target?.parent && model.elements[target.parent] ? target.parent : null)),
    onStage: async (edit) => !busy && (await actions.stage(edit)),
    onStuck: () => say("Для копии нужно изменить сразу несколько мест кода. Это сделает Claude", false, { label: "Поручить Claude", run: () => askClaude("Сделай рядом копию и назови её ") }),
  })
  const paints = usePaints({ model, id: free && picks.length === 1 ? current : null, copies, copy })
  const outcomes = useOutcomes(model, free && picks.length === 1 && chosen ? chosen : null)
  const paste = (from: Clip) => {
    if (!target || !frame?.tree.byId.has(target.id)) return setCarried(from)
    const to = isBeside(from, model, blocks[0]) ? { after: blocks[0].id } : placeOfBlock
    if (to) putInto(to, from)
    else setCarried(from)
  }
  /** A tab or the like is what is selected, and not the block that shows it. */
  const whichThing = thing && (thing.inner || thing.outer) ? { list: `${thing.list.file}#${thing.list.path}` } : null
  /** One that was copied goes right after the selected one of the same list. */
  const pasteThing = ({ list, index, was, name, isCut }: ThingClip) => {
    const all = whichThing?.list === list ? thing!.list.things : []
    const from = all[index]?.was === was ? index : all.findIndex((one) => one.was === was)
    if (from < 0) return say(`${name}: такое вставляется только в тот же ряд, где было скопировано. Выберите в нём соседа и вставьте ещё раз`)
    const to = thing!.index + 1
    if (isCut) onThing.move(from, from < to ? to - 1 : to)
    else onThing.copy(from, to)
  }
  const [look, setTaken] = useState<Taken | null>(null)
  /** The stylesheets that say how blocks look here are on their way. */
  const isReading = Boolean(model.theme.mute) && !design.written
  /** A block that cannot be taken from its place says why. */
  const take = (edits: () => EditInput[], ask: string) => {
    const why = whyFixed(blocks)
    if (!why) return actions.stage(edits())
    locked(why, ask)
  }
  const takeAway = async () => {
    if (blocks.some((el) => holdsPages(model, frame?.tree.byId.get(el.id)?.[0]))) return locked(HOLDS_PAGES, ASK.remove)
    const [el] = blocks
    const undo = (label: string) => ({ label, run: () => void send("undo") })
    const node = blocks.length === 1 ? chainOf(chosen ?? null).find((n) => n.id === el.id) : undefined
    const lines = node && linesOf(chosen!).length ? times.length : 0
    const uses = Math.max(...blocks.map(({ owner }) => timesSeen(model, owner)))
    const why = whyFixed(blocks)
    const tag = node && !lines && !isFlutter(model) && (why || uses > 1) ? tagOf(model, node) : null
    const shared = tag && model.components[model.elements[tag.id].component!]
    const parted = shared && sharing(model, shared).length > 1 ? labelOf(model, tag.id) : parting.current
    // An icon in a variable, say, has no line of its own that could go, and is only taken out of sight.
    const held = why && !tag && node && !isFlutter(model) && !el.loop && !el.page && isHeld(model, node) ? node.doms[0] : undefined
    const slot = held && slotOf(model, el, held)
    const hiding: EditInput | null = slot ? { type: "class", target: slot.target, changes: { [DISPLAY]: "hidden" } } : held && held === own?.dom ? own.editHere({ [DISPLAY]: "hidden" }) : null
    if (hiding) {
      const where = el.owner ? (uses > 1 ? ` в ${places(uses)}` : "") : " везде"
      return void ((await actions.stage(hiding)) && say(`Скрыто${where}: ${midway(labelOf(model, el.id))}${times.length > 1 ? `, здесь их было ${times.length}` : ""}`, false, undo("Показать")))
    }
    const one = thing && target && !thing.own ? { edit: listEdit(thing, target.id, "remove", thing.index), name: gist(calledOf(thing.list.things[thing.index])) } : null
    if (!(await (tag ? actions.stage(removeAll(model, outermost(model, [tag.id], asWhole))) : take(() => removeAll(model, blocks), ASK.remove)))) return
    // Whoever has pressed on one line may have meant only that one.
    if (lines) return say(`Убрано у всех ${lines}: они сделаны по одному образцу`, false, one ? { label: `Убрать только «${one.name}»`, run: async () => void ((await send("undo")) && actions.stage(one.edit)) } : undefined)
    if (parted) return say(`Убрано только отсюда: ${parted}. В остальных местах всё как было`)
    if (uses > 1) say(`Убрано в ${places(uses)}: ${blocks.length > 1 ? plural(blocks.length, "блок", "блока", "блоков") : midway(labelOf(model, el.called))}`, false, undo("Вернуть"))
  }
  /** A part of what is open, in the words that Claude finds it by. */
  const partInCode = () => `«${design.label}»${design.selector && ` (${design.selector})`} в ${design.title}`
  /** It has no line of its own that could be written twice. Whoever presses the key for it is told so. */
  const copyPart = () => {
    if (!at) return
    const away = awayOf()
    if (away === "whole" && !frame?.tree.samples) return leaveWith("duplicate")
    if (away === "block") return void actions.stage(copyAll(model, outermost(model, [at.id], asWhole)))
    say(`Эту часть показывает ${component ? `сам ${component.name}` : "библиотека"}, и отдельно её не скопировать`, false, entrust(at.id, `Добавь рядом ещё одну часть, такую же как ${partInCode()}.`))
  }
  /** What the key for removing does with a part: a block of the component's own code goes out of it, all of what is open goes from the page, and any other part is hidden. */
  const awayOf = (): "block" | "whole" | "hide" => {
    if (design.isWhole) return "whole"
    const el = at && model.elements[at.id]
    const isBlock = !design.piece || design.piece.includes(design.node?.doms[0] as HTMLElement)
    // The code inside of the component is the same for all places, and is left alone where only one of them is meant.
    return el && isBlock && !(open.mark && el.owner === open.key) && !whyFixed([el]) ? "block" : "hide"
  }
  /** The component that is being taken from this place only, and the others of it stay. */
  const parting = useRef<string>(undefined)
  /** What is done to all of what is open is done to its block on the page. */
  const leaveWith = (key: "remove" | "duplicate") => {
    const { scope, title } = design
    const copy = frame!.tree.byId.get(scope!.id)!.indexOf(scope!)
    goBack()
    setSelected(scope!.id, copy)
    setTouched(null)
    early.current = { key, of: scope!.id, until: Date.now() + PATIENCE, parted: component && sharing(model, component).length > 1 ? title : undefined }
  }
  const removePart = async () => {
    const { scope, piece, title } = design
    if (!at || !scope || !frame) return
    if (coming) return say(WAIT)
    const called = design.label || labelOf(model, at.id)
    const part = { ...at, path: at.path ?? [0], name: called, state: "" }
    const isSampled = Boolean(frame.tree.samples)
    if (design.isHidden) return say("Эта часть уже скрыта", false, { label: "Показать", run: () => latestTurn.current(part, false) })
    const away = awayOf()
    if (away === "whole") {
      if (!isSampled) return leaveWith("remove")
      return say(`Здесь стоят варианты ${title}. Убрать его можно там, где он стоит`, false, component?.usages.length ? { label: "Показать на странице", run: () => toStage(false) } : undefined)
    }
    if (away === "block") {
      const all = outermost(model, [at.id], asWhole)
      const uses = all[0].owner === open.key ? seenIn : timesSeen(model, all[0].owner)
      return void ((await actions.stage(removeAll(model, all))) && uses > 1 && say(`Убрано в ${places(uses)}: ${midway(labelOf(model, all[0].called))}`, false, { label: "Вернуть", run: () => void send("undo") }))
    }
    const turned = design.turn(part, true)
    if (!turned) return say("Стилями эту часть не скрыть: её вид задан в коде самого блока", false, entrust(at.id, `Убери ${partInCode()}.`))
    const { here } = turned
    // Those with words or a drawing of their own are other things than this one, and would all be gone with it.
    if (new Set(here.map(contentOf)).size < 2) return turnPart(part, true)
    const thing = isSampled || !piece ? null : await thingAt(model, frame, scope, piece[0])
    const takeOut = async () => {
      const uses = timesSeen(model, model.elements[scope.id]?.owner)
      if (thing && (await actions.stage(thing.edit))) say(`Убрано ${uses > 1 ? `в ${places(uses)}` : "только на этой странице"}: ${midway(thing.name)}`)
    }
    if (thing && piece!.includes(thing.item as HTMLElement)) return takeOut()
    // Where one line of the code repeats them for the data, another one would be hidden by its place as soon as the data change.
    const lineAt = (dom: HTMLElement) => { const line = frame.tree.byDom.get(dom); return line?.doms.includes(dom) ? line.id : null }
    const isRepeated = lineAt(here[0]) !== null && here.every((dom) => lineAt(dom) === lineAt(here[0]))
    if (!thing && !isRepeated && (design.turn(part, true, true)?.here.length ?? Infinity) < here.length) return turnPart(part, true, true)
    say(`«${called}» стоит в ${title} ${plural(here.length, "раз", "раза", "раз")}, и скроются все сразу`, false, [...(thing ? [{ label: `Убрать: ${midway(thing.name)}`, run: () => void takeOut() }] : []), { label: `Скрыть все ${here.length}`, run: () => latestTurn.current(part, true) }])
  }
  const doing = {
    wrap: (direction: Around) => void actions.stage(wrapAll(model, blocks, direction)),
    duplicate: () => void (at && !target ? copyPart() : take(() => copyAll(model, blocks), ASK.copy)),
    remove: () => void (at && !target ? removePart() : takeAway()),
    move(place: Place) {
      if (!blocks.some((el) => el.id === addressOf(place))) void take(() => moveAll(model, blocks, place), ASK.move)
    },
    copyLook() {
      if (!target) return
      if (isReading) return say(READING)
      const taken = takeLook(model, target, chosen?.doms[0], { tree: frame?.tree, written: design.written })
      if (!taken) return say(`Вид «${nameOf(model, target)}» собирается в коде, отсюда его не скопировать`)
      setTaken(taken)
      say(`Вид скопирован: ${taken.name}`)
    },
    pasteLook() {
      if (!look) return say(`Сначала скопируйте вид другого элемента${hint("copy-look")}`)
      if (isReading) return say(READING)
      const { edits, refused } = giveLooks(model, look, picks.map((id) => ({ id, dom: domOf(id) })), { tree: frame?.tree, written: design.written })
      if (edits.length) actions.stage(edits)
      if (refused) say(refused)
      else if (!edits.length) say("Вид уже такой же")
    },
  }

  /** Shows a look on whatever goes by the same as what is meant. */
  const tryOn = ({ tryOn }: Pick<Design, "tryOn">, wanted: Record<string, string> | null) => {
    if (!wanted) return preview([], null)
    const { doms, look, keeps } = tryOn(wanted)
    preview(doms, look, keeps)
  }
  /** Writes another look. What was tried on the page stays there until the code has it. Returns what came of it, or nothing when it was refused. */
  const writeLook = async (edit: EditInput, label: string, claude: ToastAct): Promise<Model | null> => {
    let next: Model | null = null
    const takeBack = keepPreview([], { isTaken: () => next !== null, onLost: () => say(`Правка записана, но ${CALLED.at} она не видна`, false, claude) })
    next = await send("edit", { edit, title: here(label), page: onSite(path) })
    if (!next) takeBack()
    return next
  }
  /** Another look goes where the code says how it is now. */
  const dress = async ({ label, editOf, hold, inWords, refused = "Этот вид задан в коде самого блока, и стилями его не изменить" }: Pick<Design, "label" | "editOf" | "hold" | "inWords"> & { refused?: string }, changes: Changes, within = ""): Promise<Model | null> => {
    const edit = editOf(changes)
    const claude = { label: "Поручить Claude", run: () => askClaude(`Измени вид: ${label}${within}. ${inWords(changes)}`) }
    if (!edit) {
      preview([], null)
      refuse()
      say(refused, false, claude)
      return null
    }
    const isNow = Object.keys(changes).some((key) => !WHENS.includes(splitKey(key).condition))
    hold(changes)
    // What a part looks like only under the mouse is not on the page now.
    if (!isNow) preview([], null)
    const next = await writeLook(edit, label, claude)
    if (!next) hold(null)
    return next
  }

  /** Takes a part off the page, or brings it back. */
  const turnPart = async (part: PartOf, isHiding: boolean, isAlone = false) => {
    if (coming) return say(WAIT)
    const turned = design.turn(part, isHiding, isAlone)
    const claude = { label: "Поручить Claude", run: () => askClaude(`${isHiding ? "Скрой" : "Покажи снова"} «${fullName(part)}» в ${design.title}${open.mark ? `, ${HERE}` : ""}.`) }
    if (!turned) return say(isHiding ? "Стилями эту часть не скрыть" : "Эту часть скрывает не стиль, а сам код", false, claude)
    const { doms, edit, name, display, here: seen } = turned
    const words = isAlone && seen[0] ? firstWords({ doms: [seen[0]] }) : ""
    // What is gone cannot stay selected.
    const isGone = (piece: HTMLElement[]) => doms.some((dom) => dom.contains(piece[0]))
    const next = isHiding && design.piece && isGone(design.piece) ? design.outer.find((piece) => !isGone(piece)) : undefined
    if (next) onDesign.pickPiece(next)
    preview(doms, { display: isHiding ? "none" : display })
    if (!(await writeLook(edit, name, claude))) return
    if (!isHiding) return say("")
    const where = turned.isCommon ? "на всём сайте" : seenIn > 1 ? `в ${places(seenIn)}` : open.mark ? HERE : ""
    say(`${["Скрыто", where].filter(Boolean).join(" ")}: ${midway(name)}${words && ` ${quote(words)}`}${turned.here.length > 1 ? `, здесь их было ${turned.here.length}` : ""}`, false, { label: "Показать", run: () => latestTurn.current(part, false) })
  }
  /** What a message offers is done to the page as it is then. */
  const latestTurn = useRef((part: PartOf, isHiding: boolean) => void turnPart(part, isHiding))
  useEffect(() => void (latestTurn.current = (part, isHiding) => void turnPart(part, isHiding)))

  /** The part of a component that is selected. */
  const onDesign: DesignDoing = {
    pick({ id, copy, path }) {
      if (path) return setPart({ id, copy, path })
      // A part with a tag of its own is no part of the library, so it is worked with outside of this component. The panel that it was picked in stays.
      if (open.block) wasOpen.current = dock
      select(id, { copy })
    },
    pickPiece: (piece) => at && setPart({ ...at, path: design.pathOf(piece) }),
    preview: (look) => tryOn(design, look),
    hide: (part) => void turnPart(part, true),
    show: (part) => void turnPart(part, false),
    async give(changes) {
      if (coming) return say(WAIT)
      const refused = design.mark ? "Библиотека не даёт изменить это только в одном месте" : undefined
      if (await dress({ ...design, refused }, changes, `${component ? ` в ${component.name}` : ""}${open.mark ? `, ${HERE}` : ""}`)) sayOwn(design.look?.slot, changes)
    },
    previewWorn: (property, look) => preview(look ? design.worn(property) : [], look, design.keeps),
    previewIn(slot, key, look) {
      const { condition, property } = splitKey(key)
      const now = acting(slot.classes, [property], design.width, model.theme)
      // What is for another screen or another state is not to be seen now.
      const isNow = worksOn(condition, design.width, model.theme) && (!now || now.condition === condition)
      preview(look && isNow ? design.wearing(slot, property) : [], look, design.keeps)
    },
    wear(property, changes) {
      if (coming) return say(WAIT)
      const slot = design.decider(property)
      if (slot) void actions.stage({ type: "class", target: slot.target, changes })
    },
    ask: (text) => askClaude(text),
    likeOthers: actions.likeOthers,
    resolveColor: actions.resolveColor,
  }

  const finish = (text: string, bad = false) => {
    setSelected(null)
    say(text, bad)
  }
  /** Before the files change, the page is tried at every common width. */
  /** An app of Flutter lays itself out on a canvas, and there is nothing in the page to measure. */
  const hasWidths = !isFlutter(model)
  const check = () => checkWidths(path, frame?.doc).catch(() => [])
  const tryApply = async (then: "apply" | "send" = "apply") => {
    // Colours and corners take no room, so a page is as wide with them as it was.
    if (!hasWidths || model.edits.every((e) => e.stale || e.type === "token" || e.type === "head")) return finishers[then]()
    setChecking(true)
    let found = (await check()).filter((p) => !accepted.current.has(problemKey(p)))
    // The page may have been broken before: only what these edits have caused is worth a stop.
    if (found.length && !model.showOriginal) {
      const original = (on: boolean) => send("original", { on, session: model.session })
      const before = (await original(true)) && new Set((await check()).map(problemKey))
      if (!before || !(await original(false))) return setChecking(false)
      found = found.filter((p) => !before.has(problemKey(p)))
    }
    setChecking(false)
    if (!found.length) return finishers[then]()
    setProblems({ found, then, session: model.session })
  }
  const show = (p: Problem) => {
    setProblems(null)
    setEntered(null)
    setView(String(p.width))
    if (p.id && model.elements[p.id]) reveal(p.id)
  }
  const apply = async () => {
    const next = await send("apply", { session: model.session, said: retell(model) })
    if (next) finish(`Записано: ${plural(next.applied!.length, "файл", "файла", "файлов")}`)
  }
  /** What goes before a review goes on by itself, and the panel shows how far it is. */
  const deliver = async () => {
    showTab("changes")
    await send("send-start", { session: model.session })
  }
  const finishers = { apply, send: deliver }
  /** The talk about what the checks have found is about the whole project, not about an element. */
  const fixChecks = async () => {
    const next = await send("send-fix", { where: { page: path, width: devices[0].width, within: [] }, model: chosenModel() })
    if (next) openTask(next.tasks[0].id)
  }
  /** An app without a first page has nothing on it to talk about. */
  const starter = model.tasks.find((t) => t.about === "start")
  const fixStart = async (start: Pick<Start, "state"> | null) => {
    const next = await send("start-fix", { start, where: { page: path, width: devices[0].width, within: [] }, model: chosenModel() })
    if (next) openTask(next.tasks.find((t) => t.about === "start")!.id)
  }
  const fixButton = (start: Pick<Start, "state"> | null) => (
    <Button size="sm" disabled={busy || Boolean(starter && isWorking(starter))} onClick={() => fixStart(start)}>
      {starter && isWorking(starter) ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
      {starter && isWorking(starter) ? "Claude исправляет" : "Исправить с Claude"}
    </Button>
  )
  const commit = async (message: string, target: CommitTarget) => {
    const next = await send("commit", { message, target, said: retell(model) })
    if (!next) return
    if (next.commitError) finish(`Файлы записаны, но коммит не создан. ${next.commitError}`, true)
    else finish(next.branch ? `Коммит ${next.commit} в ветке ${next.branch}. Ваши файлы не менялись.` : `Коммит ${next.commit} создан`)
  }

  /** One press of B leaves the page as it was before the edits, another brings them back. Held down, it shows the old page only until it is let go. */
  const pressed = useRef({ at: 0, code: "" })
  const compare = (on: boolean) => {
    if (on === model.showOriginal || (on && !model.edits.length)) return
    send("original", { on })
  }
  const onCompareKey = (e: KeyboardEvent) => {
    if (e.type === "keyup") {
      if (e.code !== pressed.current.code) return
      if (Date.now() - pressed.current.at > HOLD) send("original", { on: false })
      pressed.current.code = ""
    } else if (!e.repeat) {
      pressed.current = model.showOriginal ? { at: 0, code: "" } : { at: Date.now(), code: e.code }
      compare(!model.showOriginal)
    }
  }

  /** All that stand in the same box: its blocks, or all that keeps these apart. */
  const selectRow = () => {
    if (!target || !frame || !free) return
    const row = neighbours(model, target).filter((el) => frame.tree.byId.has(el.id) && el.gap === target.gap)
    if (row.length > 1) selectAll([target.id, ...row.map((el) => el.id).filter((id) => id !== target.id)])
  }

  /** What a press has selected is known a moment after it: a key that comes earlier waits for that. */
  const early = useRef<{ key: KeyboardEvent | CommandId; of: string | null; until: number; parted?: string } | null>(null)
  const waits = (key: KeyboardEvent | CommandId) => {
    if (isAsking()) early.current = { key, of: current, until: Date.now() + PATIENCE }
    return isAsking()
  }
  useEffect(() => {
    if (!early.current || isAsking()) return
    const { key, of, until, parted } = early.current
    early.current = null
    if (of !== current || Date.now() > until) return
    parting.current = parted
    typeof key === "string" ? run(key) : onWalk(key)
    parting.current = undefined
  })

  /** Keys that walk over the page and change the order of its blocks. Returns whether the key was one of them. */
  const onWalk = (e: KeyboardEvent) => {
    if (design.piece && tool === "select" && e.code === "Enter" && (!document.activeElement || document.activeElement === document.body)) {
      const [inner] = e.shiftKey ? design.outer : design.inner
      if (inner) onDesign.pickPiece(inner)
      return true
    }
    // A focused button or list has its own use for these keys.
    if (!target || staged || tool === "view" || (document.activeElement && document.activeElement !== document.body)) return false
    const way = e.code === "Enter" ? (e.shiftKey ? "out" : "in") : e.code === "Tab" ? (e.shiftKey ? "previous" : "next") : null
    if (thing?.inner && way && way !== "in") {
      const { back, on } = stepsOf(thing)
      const next = way === "previous" ? back : on
      if (way === "out") onThing.leave()
      else if (next !== null) onThing.pick(next)
      return true
    }
    if (way) {
      const next = chosen && (way === "out" ? outside[0] : step(model, frame.tree, chosen, home, way))
      if (next) pick(next)
      return true
    }
    const back = e.code === "ArrowUp" || e.code === "ArrowLeft"
    if (!back && e.code !== "ArrowDown" && e.code !== "ArrowRight") return false
    if (waits(e)) return true
    if (thing?.own) {
      const steps = stepsOf(thing)
      const to = back ? steps.back : steps.on
      if (!thing.list.ordered) say("Порядок на странице задаёт не этот список, а данные")
      else if (to !== null) onThing.move(thing.index, to)
      return true
    }
    const why = whyFixed(blocks) ?? (inOneBox(blocks) ? null : "Эти блоки стоят в разных местах, вместе их переставляют мышью.")
    if (why) {
      locked(why, ASK.move)
      return true
    }
    const other = nextTo(model, blocks, back)
    if (other && !busy) doing.move(back ? { before: other.id } : { after: other.id })
    return true
  }

  /** Everything a shortcut can do. Returns false when there is nothing to do now, and the key stays free. */
  const run = (id: CommandId): void | false => {
    switch (id) {
      case "search":
        return search()
      case "grow":
        return grow()
      case "list":
        // With only the site on screen, this asks for the list and not for the end of it.
        if (panels) return toggleList()
        setPanels(true)
        return enterList()
      case "panel":
        return togglePanel()
      case "bare":
        return setPanels((on) => !on)
      case "go-list":
        setPanels(true)
        return enterList()
      case "go-site":
        return enter("site")
      case "go-panel":
        return docked ? enter("panel") : togglePanel()
      case "edit":
        return pickTool("select")
      case "view":
        return pickTool("view")
      case "state":
        return staged || isFlutter(model) ? false : nextState()
      case "original":
        return model.edits.length || model.showOriginal ? compare(!model.showOriginal) : false
      case "closer":
      case "farther":
        return staged ? false : zoomStep(barOn, id === "closer")
      case "whole":
        return staged ? false : zoomOut(barOn)
      case "closer-selected":
        return staged ? false : zoomToSelected(barOn)
      case "props":
        return staged ? false : toggleTab("props")
      case "claude":
        return askClaude()
      case "voice":
        if (!model.speech) return false
        if (!chatting) askClaude()
        // The chat has to be there to hear it.
        return void setTimeout(() => setTalking((n) => n + 1))
      case "check":
        return toggleCheck()
      case "skin":
      case "about":
        return can(id) ? toggleTab(id) : false
      case "layers":
      case "changes":
      case "system":
      case "keys":
        return toggleTab(id)
      case "insert":
        if (staged || tool === "view") return false
        setPanels(true)
        return setInserting(true)
      case "duplicate":
        if (waits(id)) return
        return thing?.own ? onThing.copy(thing.index) : target || at ? doing.duplicate() : false
      case "remove":
        if (waits(id)) return
        return thing?.own ? onThing.remove(thing.index) : target || at ? doing.remove() : false
      case "copy-look":
        return target ? doing.copyLook() : false
      case "paste-look":
        return target ? doing.pasteLook() : false
      case "undo":
      case "redo":
        return void send(id)
    }
  }
  /** Whether there is anything for it to do now. The keys that lead from one area to another are of no use in a list. */
  const can = (id: CommandId) => {
    switch (id) {
      case "search":
      case "grow":
      case "go-list":
      case "go-site":
      case "go-panel":
        return false
      case "edit":
        return tool !== "select"
      case "view":
        return tool !== "view"
      // Each of the states has a line of its own there.
      case "state":
        return false
      case "closer":
      case "farther":
      case "whole":
      case "props":
        return !staged
      case "insert":
        return !staged && tool !== "view"
      case "original":
        return model.edits.length > 0
      case "voice":
        return Boolean(model.speech)
      case "about":
        return Boolean(model.about)
      case "remove":
        return target ? !staged : Boolean(at)
      case "closer-selected":
      case "duplicate":
      case "copy-look":
        return Boolean(target) && !staged
      case "paste-look":
        return Boolean(target && look) && !staged
      case "undo":
        return model.canUndo
      case "redo":
        return model.canRedo
    }
    return true
  }
  const onCommand = (e: KeyboardEvent, command: (typeof COMMANDS)[number]) => {
    if (command.id === "original" && model.edits.length) onCompareKey(e)
    else if (e.repeat && command.id !== "undo" && command.id !== "redo") return e.preventDefault()
    else if (run(command.id) === false) return
    e.preventDefault()
  }

  /** While the site is in use the keyboard is its own, except for the few keys that lead back to the tools. `first`: the site has not had the press yet. */
  const onSiteKey = (e: KeyboardEvent, first: boolean) => {
    if (e.type === "keyup") return onCompareKey(e)
    if (e.defaultPrevented || tool !== "view") return
    const press = pressOf(e)
    const command = commandOf(e, keys)
    const taken = lettersFor(e)
    // An open menu takes any letter. The way back goes before it, or nobody could change what the menu says.
    const back = taken === "rows" && command?.id === "edit"
    if (first !== back || (taken && !back && !/^(Shift\+Escape|F\d+)$/.test(press ?? ""))) return
    if (back) e.stopPropagation()
    if (command && "anywhere" in command) onCommand(e, command)
    else if (choice && /^Digit[0-3]$/.test(press ?? "")) {
      tryVariant(Number(press!.at(-1)))
      e.preventDefault()
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (problems || (e.target as HTMLElement).closest("[role=listbox], [role=menu], [data-slot=popover-content], [data-slot=dialog-content]")) return
    const press = pressOf(e)
    const command = commandOf(e, keys)
    // Text that is being typed has its own copy, undo and the rest. Only the areas of the window can still be changed, and the keys looked up.
    const field = (e.target as HTMLElement).closest("input, textarea")
    if (field) {
      // What has been given to the site is taken back there.
      const back = (command?.id === "undo" || command?.id === "redo") && field.matches("[data-given]")
      if (command && (back || command.group === "Области" || command.id === "keys") && !isTyping(e, press)) onCommand(e, command)
      return
    }
    if (command) return onCommand(e, command)
    if (press === "Mod+KeyA") {
      // All the words of the editor itself are of no use to anyone.
      e.preventDefault()
      return selectRow()
    }
    if (onWalk(e)) return e.preventDefault()
    if (choice && /^Digit[0-3]$/.test(press ?? "")) tryVariant(Number(press!.at(-1)))
    if (press !== "Escape") return
    if (model.showOriginal) compare(false)
    else if (thing?.inner) onThing.leave()
    else if (selected && !(entered && selected === cameFrom?.first)) setSelected(null)
    // Among the samples a component is looked at as a whole again first.
    else if (at && open.stage) setSelected(null)
    else if (entered || open.block) goBack()
    else setOpened(null)
  }
  // What has been used last is the active area. The top line and menus belong to none.
  const onTouch = (e: Event) => {
    const at = e.target as HTMLElement
    if (!at.closest) return
    if (at.closest("[data-dock]")) enter("panel")
    else if (at.closest("[data-chat]")) enter("chat")
    else if (at.closest("[data-canvas]")) enter("site")
    else if (at.closest("[data-sidebar]") && !list.active) list.enter()
  }
  const onWindow = (e: Event) => run((e as CustomEvent<{ id: CommandId }>).detail.id)
  useWindow({ keydown: onKey, keyup: onCompareKey, pointerdown: onTouch, focusin: onTouch, "tasweer-key": onWindow })

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => isGliding() || setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  const measure = () => {
    const { clientWidth: width, clientHeight: height } = canvas.current!
    setTaller(1)
    setSize({ width, height })
    setWide(widthIn(width))
  }
  /** While panels come and go, the site keeps its layout, and only its picture moves. It is laid out anew once: at the end, or earlier where a part of it that has not been drawn yet comes into sight. */
  const ahead = useRef<(() => void) | null>(null)
  useMovingSite(canvas, {
    frames(was, now) {
      ahead.current = null
      if (Math.abs(was.left - now.left) < 1 && Math.abs(size.width - now.width) < 1) return null
      const next = scaleIn(now.width)
      const isLaidAnew = view === "desktop" && widthIn(now.width) !== wide
      canvas.current!.style.justifyContent = isLaidAnew ? "flex-start" : ""
      if (isLaidAnew) {
        if (now.width > size.width) ahead.current = measure
        return [{ transform: `translateX(${was.left - now.left}px)` }, { transform: "none" }]
      }
      if (next < scale) ahead.current = () => setTaller(scale / next)
      const from = was.left + was.width / 2 - now.left - now.width / 2
      return [{ transform: `translateX(${from}px) scale(1)` }, { transform: `translateX(0px) scale(${next / scale})` }]
    },
    underway: () => ahead.current?.(),
    rest() {
      canvas.current!.style.justifyContent = ""
      measure()
    },
  })

  // The lab is an unseen frame with every look of the system components, used for comparing.
  const lookalikes = [...new Set(model.custom.map((c) => c.component))]
  const labCells = lookalikes.flatMap((key) => samples(model.components[key]))
  const labKey = labCells.map((c) => c.id).join()
  // It is one more copy of the project, so it loads only when there is something to compare.
  const [compared, setCompared] = useState(false)
  const comparing = labCells.length > 0 && (compared || checkOn || model.custom.some((c) => c.id === current))
  useEffect(() => void (comparing && setCompared(true)), [comparing])
  const { staged: labStaged, drawn: labDrawn } = useStage(lab, [{ title: "", cells: labCells }], comparing)
  const labReady = labStaged === "ready"
  useEffect(() => {
    const frame = Object.values(frames)[0]
    if (!labReady || !frame || !lab.current) return
    // Wait for styles of the latest draft and for colour transitions to settle.
    const timer = setTimeout(() => {
      const found: Record<string, Match> = {}
      for (const c of model.custom) {
        const dom = frame.tree.byId.get(c.id)?.[0]?.doms[0]
        const match = dom?.isConnected && lab.current && bestMatch(dom, model.components[c.component], lab.current.contentDocument!)
        if (match) found[c.id] = match
      }
      setMatches((old) => ({ ...old, ...found }))
    }, 350)
    return () => clearTimeout(timer)
  }, [labReady, labDrawn, labKey, model, frames])

  const pick = (node: TreeNode) => setSelected(node.id, frame.tree.byId.get(node.id)!.indexOf(node))
  const selectAll = ([id, ...more]: string[]) => setPicked({ id, copy: id === selected ? copy : 0, more })
  const { clip, ...clipboard } = useClip({
    model, tree: frame?.tree, blocks, open: free, say,
    thing: whichThing && { ...whichThing, index: thing!.index, was: thing!.list.things[thing!.index].was, name: nameOfThing(thing!, thing!.index) },
    seen: (all) => seenNow(all.map((el) => el.id)),
    onCut: doing.remove, onPaste: paste, onThing: pasteThing,
  })
  const outside = useMemo(() => (chosen ? aroundAll(model, chosen, entered).slice(0, 8) : []), [chosen, model, entered])
  const twins = useMemo(() => (current && frame ? alike(model, frame.tree, current, home) : []), [current, frame?.tree, model, home])
  const shown = chosen ? shownBy(model, frame.tree, chosen, home) : []
  /** Its look comes from a library, and is changed part by part. */
  const made = Boolean(chosen && frame && picks.length === 1 && isMade(model, frame.tree, chosen, design.written))
  /** Its look comes from a stylesheet, and no classes that are known here say it. */
  const own = useOwn({ model, tree: frame?.tree, chosen, written: design.written, isOn: picks.length === 1 && !made })
  /** The same for several that are selected. */
  const several = useOwnAll({ model, tree: frame?.tree, picks, written: design.written, isOn: picks.length > 1 })
  const onSeveral = {
    preview: (look: Look | null) => several && tryOn(several, look),
    async give(given: Changes[]) {
      if (!several) return
      const { edit, left } = several.editOf(given)
      const next = await dress({ label: labelAll(model, several.ids), editOf: () => edit, hold: (changes) => several.hold(changes && given), inWords: several.inWords }, Object.assign({}, ...given))
      if (next && left) say(`У ${left} из ${given.length} выбранных блоков этот вид задан в их коде, они не изменились`)
    },
    ask: (text: string) => askClaude(text),
  }
  /** The block that the person has been told of already that others change together with it. */
  const toldAll = useRef<string | null>(null)
  const onOwn: OwnDoing = {
    preview: (look, within) => own && (look && within ? preview(own.doms.flatMap(within), look) : tryOn(own, look)),
    async give(changes) {
      if (!own) return
      const { isAll, el, setAll, editHere, label } = own
      const [alone, times] = [isAll ? editHere(changes) : null, own.timesFor(changes)]
      const next = await dress({ ...own, refused: own.whyNot(changes) }, changes)
      if (!next || times < 2 || toldAll.current === el.id) return
      toldAll.current = el.id
      say(`Изменено в ${places(times)}`, false, alone ? { label: "Только здесь", run: async () => {
        if (JSON.stringify(latestModel.current.edits) !== JSON.stringify(next.edits)) return say("После этого были другие правки. Отмените их, чтобы изменить только здесь")
        setAll(false)
        if (await send("undo")) await send("edit", { edit: alone, title: here(label), page: onSite(path) })
      } } : undefined)
    },
    likeOthers() {
      const edit = own?.likeOthers()
      if (edit) void send("edit", { edit, title: here(own!.label), page: onSite(path) })
    },
    ask: (text) => askClaude(text),
    resolveColor: actions.resolveColor,
  }
  /** What the selected block is a part of. */
  const part = useMemo(() => (chosen && frame ? partOf(model, frame.tree, chosen) : null), [chosen, frame?.tree, model])
  const spread = useMemo(() => (chosen && frame ? spreadSaid(model, frame.tree, chosen) : null), [chosen, frame?.tree, model])
  /** The copy of a component that it is in. */
  const standsIn = chosen && homesOf(model, chosen, null)[0]?.place
  const files = chosen ? [...new Set(chainOf(chosen).flatMap((n) => model.elements[n.id]?.file ?? []))] : []
  /** The language of a page does not change from one word to the next. */
  const words = useMemo(() => (frame ? wordsOn(frame.doc) : []), [frame?.doc, current])

  /** Corners were rounded, and it may not be seen. */
  const cornersSeen = useRef((_target: string) => {})
  cornersSeen.current = (target) => {
    if (target !== current) return
    const why = hiddenCorners(chosen ? chosen.doms[0] : undefined)
    const give = (changes: Changes) => void actions.stage({ type: "class", target, picked: slot?.picked, changes })
    if (why === "covered") say("Углы скруглены, но их закрывает то, что внутри", false, { label: "Обрезать", run: () => give({ "/overflow": "overflow-hidden" }) })
    if (why === "empty") say("Углы скруглены, но это не видно: у блока нет ни фона, ни рамки", false, { label: "Добавить рамку", run: () => give({ "/borderWidth": "border" }) })
  }

  useEffect(() => {
    if (!current) return
    setGreeted(true)
    setUsed(true)
  }, [current])

  const pickLayer = useCallback((id: string, copy: number, add?: boolean) => {
    work()
    // From the stage of a component it is back to the page.
    setOpen((now) => ((now.stage && !latestMove.current.isAmongSamples()) || now.block ? SHUT : now))
    add ? addSelected(id, copy) : setSelected(id, copy)
    latestMove.current.tellHidden(id)
  }, [])
  const openLayer = useCallback((id: string) => latestSelect.current(id, { open: true }), [])
  /** One of several that are selected takes the others with it. */
  const together = (id: string) => picks.length > 1 && picks.includes(id)
  const movesOf = (id: string, place: Place) => moveAll(model, together(id) ? blocks : outermost(model, [id], asWhole), place)
  const moveBlock = (id: string, place: Place) => (together(id) ? doing.move(place) : actions.stage(movesOf(id, place)))
  const copiesOf = (id: string) => (together(id) ? blocks : outermost(model, [id], asWhole))
  const copyTo = (id: string, place: Place) => {
    const all = copiesOf(id)
    void putInto(place, { key: null, ids: all.map((el) => el.id), nth: nthIn(model, all.at(-1)!), name: nameAll(model, all) })
  }
  const tryMove = (id: string, place: Place, copies?: boolean) => {
    const ids = copies ? copiesOf(id).map((el) => el.id) : []
    return findRefusal(copies ? { place, clip: ids, seen: seenNow(ids) } : { edit: movesOf(id, place) })
  }
  const locked = (message: string, ask: string) => say(message, false, { label: "Поручить Claude", run: () => askClaude(ask) })
  const tellHidden = (id: string) => frame!.tree.byId.has(id) && !isShown(frame!.tree, id) && seek([onSite(path)], { id })
  const isAmongSamples = () => Boolean(frame?.tree.samples)
  const latestMove = useRef({ moveBlock, tryMove, locked, tellHidden, isAmongSamples })
  latestMove.current = { moveBlock, tryMove, locked, tellHidden, isAmongSamples }
  const moveLayer = useCallback((id: string, place: Place) => void latestMove.current.moveBlock(id, place), [])
  const tryLayer = useCallback((id: string, place: Place) => latestMove.current.tryMove(id, place), [])
  const sayLocked = useCallback((message: string, ask: string) => latestMove.current.locked(message, ask), [])

  const onReady = useCallback((device: string, doc: Document, tree: Tree, texts: boolean) => setFrames((f) => (!texts && f[device]?.tree === tree && f[device].doc === doc ? f : { ...f, [device]: { doc, tree } })), [])
  const reload = () => {
    for (const frame of canvas.current!.querySelectorAll("iframe")) {
      const { location } = frame.contentWindow!
      // A page that has not loaded cannot be asked to do it again.
      if (addressIn(frame)) location.reload()
      else location.replace(path)
    }
  }
  /** Only an app keeps things in a place that nobody but Tasweer can clear for it. */
  const startOver = isFlutter(model)
    ? () => {
        forgetPast()
        reload()
        say("Данные приложения удалены, оно начинает как после установки")
      }
    : undefined
  const pickState = (next: PageState) => {
    keepState(next)
    setPageState(next)
    reload()
  }
  /** S goes through all the states and back to the usual page. */
  const nextState = () => pickState(ORDER[(ORDER.indexOf(pageState) + 1) % ORDER.length])

  /** The person looks through things that both sides have changed. A bar and handles at each of them would only be in the way. */
  const choosingNow = Boolean(model.choice) && seen("changes")
  // What was selected to be looked at is let go of with the choice.
  const isChoosing = Boolean(model.choice)
  useEffect(() => (isChoosing ? leave : undefined), [isChoosing])
  /** What is pulled by the mouse is written there. A part of the block that is selected by itself is not the block. */
  const slot = target && picks.length === 1 && !thing?.inner && !thing?.outer && !choosingNow ? slotOf(model, target, chosen?.doms[0]) : null

  /** A component is changed in the properties. Leaving it brings back what stood there before the first one. */
  const wasOpen = useRef<Dock | null>(null)
  const looked = open.block ?? (isStaged(model, entered) || apart ? entered : null)
  // With one copy of it that is changed by itself the work goes on, and nothing on the screen has to move for that.
  const goesOn = loose !== null && loose === current
  useEffect(() => {
    if (looked) {
      wasOpen.current ??= dock
      return showTab("props")
    }
    const was = wasOpen.current
    if (goesOn || !was) return
    wasOpen.current = null
    setDock((d) => (inSight(d, "props") ? { ...was, width: d.width } : d))
  }, [looked, goesOn])

  /** With nothing selected Claude is told about the page: its main part, or whatever holds everything. */
  const page = useMemo(() => {
    if (!frame) return null
    const main = [...frame.tree.byId.values()].flat().find((n) => n.doms[0]?.matches?.("main, [role=main]") && model.elements[n.id])
    let node = main ?? frame.tree.roots[0]
    while (!main && node?.children.length === 1) node = node.children[0]
    return node && model.elements[node.id] ? node.id : null
  }, [frame, model])
  /** What stands around the element: it tells Claude which of several places is meant. */
  const where = (): Where => ({
    page: onSite(path),
    width: devices.find((d) => d.id === barOn)!.width,
    within: current && chosen ? [...new Set(chainOf(chosen).flatMap((n) => model.elements[n.id]?.owner ?? []))].slice(0, 6) : [],
    ...(current && times.length > 1 && !more.length && { nth: [times.indexOf(chosen.of ?? chosen) + 1, times.length] as [number, number] }),
    ...(picks.length > 1 && { also: picks.slice(1).map((id) => ({ id, label: labelOf(model, id) })) }),
    ...(thing && { thing: { name: nameOfThing(thing, thing.index), file: thing.list.file, line: thing.list.things[thing.index].line, code: thing.list.things[thing.index].was } }),
  })
  const core = component && (isStaged(model, entered) || apart) ? rootOf(model, component) : null
  const isOpened = Boolean(at && (design.label || component))
  /** In so many places a change of what is open is seen. */
  const seenIn = open.mark ? wearing.reduce((sum, { owner }) => sum + Math.max(1, timesSeen(model, owner)), 0) : component ? sharing(model, component).length : 1
  const partOfDesign = at && isOpened ? { id: core && model.elements[at.id]?.component ? core.id : at.id, name: [component?.name, design.label].filter(Boolean).join(": "), reach: seenIn > 1 ? `в ${places(seenIn)}` : open.mark ? HERE : null, where: { ...where(), ...(design.label && { piece: { name: design.label, code: design.selector } }) } } : null
  const subject = partOfDesign ? partOfDesign : apart && core ? { id: core.id, name: apart.name, reach: seenIn > 1 ? `в ${places(seenIn)}` : null, where: where() } : current ? { id: current, name: thing?.inner || thing?.outer ? nameOfThing(thing, thing.index) : labelAll(model, picks), reach: (picks.length === 1 && !thing?.inner && part?.reach) || null, where: where() } : page ? { id: page, name: "Вся страница", reach: null, where: where() } : null
  const reachOf = (c: ComponentInfo) => (c.usages.length ? reachIn(model, c.key, c.usages.length > 1 ? sharing(model, c).length : undefined) : "пока нигде не стоит")
  /** Where a change of what is open will be seen. A rule that has nothing of it to go by is for all parts of that kind. Of a block that is known once a part of it is selected. */
  const reachNow = open.mark ? reachIn(model, null, seenIn) : design.reach?.isWhole ? SITEWIDE : component ? reachOf(component) : open.block && frame && design.look ? placesOf(model, frame.tree, open.block) : null
  const ways = { onAlone: aloneHere(), onShared: sharedHere() }
  const askClaude = (text?: string) => {
    enter("chat")
    setPanels(true)
    setChat((c) => ({ ...c, hidden: false }))
    setAsking((n) => n + 1)
    if (text) setAsked(text)
  }
  const pictures = usePictures({ say, onAdded: () => askClaude(), onPaste: (files) => pastePictures(files) })
  const latestUnbend = useRef<(doms: Element[]) => void>(() => {})
  const photos = usePhotos({
    tree: frame?.tree,
    say,
    stage: actions.stage,
    onLighten: (pictures) => send("picture-lighten", { pictures, title: here("картинка"), page: onSite(path) }),
    onTake: (pictures) => send("picture-take", { pictures, title: here("картинка"), page: onSite(path) }),
    onCarry: (files) => setCarried({ files }),
    onUnbend: (dom) => latestUnbend.current([dom]),
    onStuck: (why, over, files) => say(why, false, { label: "Поручить Claude", run: () => askToSwap(files, over) }),
  })
  /** Where a picture of the data comes from, Claude has to find out. It gets the files that are to take its place, if they have been chosen. */
  const askToSwap = (files: File[], over: Spot, tree = frame!.tree) => {
    const node = holderOf(latestModel.current, tree, over.dom, entered)
    setCarried(null)
    if (node) setSelected(node.id, tree.byId.get(node.id)!.indexOf(node))
    // Beside others it is known by its name.
    const others = pictures.list.filter((p) => p.file !== files[0])
    const which = others.length ? `картинку «${files[0]?.name}»` : "эту картинку"
    if (others.length === pictures.list.length) pictures.add(files)
    askClaude(files.length ? `Поставь ${which} вместо старой` : "Замени эту картинку: ")
  }
  /** The page may show another file by now than when it was selected. */
  const swapPicture = () => {
    const over = spotOf(picture!, frame!.tree)
    if (over) photos.swap(over)
  }
  const framing = useFraming({
    model, entered, current, say,
    tree: frames[barOn]?.tree,
    width: devices.find((d) => d.id === barOn)!.width,
    stage: actions.stage,
    photos,
    everywhere: (id) => everywhere([id]),
    ask: (text) => askClaude(text),
  })
  /** The selected picture on the screen that is worked with, to be moved in its frame. */
  const movePicture = () => {
    const node = frames[barOn]?.tree.byId.get(current!)?.[copy]
    void framing.start((node && pictureIn(node)) ?? picture!)
  }
  const revealPicture = (dom: Element) => {
    const node = frame && holderOf(model, frame.tree, dom, null)
    if (node) revealNode(node)
  }
  /** Pictures fill their places without being pulled out of shape. What the code dresses in a way of its own is a matter for Claude. */
  const unbend = (doms: Element[]) => {
    const slots = doms.flatMap((dom) => {
      const holder = holderOf(model, frame!.tree, dom, null)
      const own = frame!.tree.byDom.get(dom)
      return [holder?.doms.includes(dom) ? holder : null, own].flatMap((node) => (node && model.elements[node.id] && slotOf(model, model.elements[node.id], dom)) || []).slice(0, 1)
    })
    const edit = [...new Map(slots.map(({ target, picked }) => [`${target} ${picked}`, { type: "class" as const, target, picked, changes: { "/fit": "object-cover" } }])).values()]
    if (edit.length && model.theme.on) return void send("edit", { edit, title: here("картинка"), page: onSite(path) })
    leave()
    askClaude(`Верни пропорции картинкам, которые страница растягивает: ${[...new Set(doms.map((dom) => fileName(sourceOf(dom)!)))].join(", ")}. Пусть они заполняют своё место, а лишнее обрезается.`)
  }
  latestUnbend.current = unbend
  const icon = useIcon(more.length ? null : chosen, thing?.inner || thing?.outer ? itemOf(thing) : null, model, frame?.tree, entered)
  /** Where another icon is being chosen, and for which block. */
  const [picking, setPicking] = useState<{ id: string | null; at: "bar" | "panel" } | null>(null)
  useEffect(() => void (picking && picking.id !== current && setPicking(null)), [current])
  const drawn = icon && frame?.tree ? spotOf(icon.svg, frame.tree) : null
  const iconDoing: IconDoing | null = icon && {
    icon,
    own: drawn && !isFlutter(model) ? { choose: () => void photos.swap(drawn), put: (file) => void putPictures([file], { over: drawn }, frame!.tree) } : null,
    at: picking?.id === current ? picking.at : null,
    onOpen: (at) => setPicking(at && { id: current, at }),
    async put(choice, places) {
      if (places.length && (await actions.stage(await swapsFor(model, icon, choice, places)))) return setTimeout(() => tryIcon(null, null), LANDED)
      tryIcon(null, null)
      if (!places.length) askClaude(isOfDart(choice.source) ? `Поставь здесь иконку ${codeName(choice)}${icon.source ? ` вместо ${codeName({ source: icon.source, name: icon.names[0] })}` : ""}` : `Поставь здесь иконку ${choice.name} из ${choice.source}${icon.names[0] ? ` вместо ${icon.names[0]}` : ""}`)
    },
  }
  /** The icon itself is selected, and the choice is by it. */
  const askIcon = (svg: Element, tree: Tree) => {
    const node = blockOf(tree, svg)
    if (!node || !model.elements[node.id]) return
    setSelected(node.id, tree.byId.get(node.id)!.indexOf(node))
    setPicking({ id: node.id, at: "bar" })
  }
  const [told, setTold] = useKept("pictures-told", 0)
  const latestModel = useRef(model)
  latestModel.current = model
  /** Pictures have been let go over the page, or put down there by a press. */
  const putPictures = async (coming: File[] | Promise<File[]>, goal: Goal, tree: Tree) => {
    const node = goal.over && holderOf(model, tree, goal.over.dom, entered)
    const turn = turns.current
    const was = new Set(model.edits.map((e) => e.uid))
    setCarried(null)
    const put = await photos.put(coming, goal)
    if (!put) return void (given && setCarried({ files: given }))
    const { model: made, files } = put
    if (node) follow(turn, node.id, tree.byId.get(node.id)!.indexOf(node))
    // Out of the chat it has come here instead of going to Claude.
    const own = pictures.list.filter((p) => files.includes(p.file))
    for (const { id } of own) pictures.remove(id)
    if (given || own.length || put.told || told >= TOLD) return
    setTold(told + 1)
    // It may have been meant for Claude.
    const run = async () => {
      const last = latestModel.current.edits.at(-1)?.uid === made.edits.at(-1)?.uid
      const back = last ? await send("undo") : await send("unstage", { uid: made.edits.map((e) => e.uid).filter((uid) => !was.has(uid)) })
      if (back) pictures.add(files)
    }
    say(files.length > 1 ? `Картинки стоят ${CALLED.at}` : `Картинка стоит ${CALLED.at}`, false, { label: "Отдать Claude", run })
  }
  /** They have no place on the site yet, and look for one. */
  const bringPictures = (coming: File[] | Promise<File[]>) => {
    pickTool("select")
    void photos.put(coming, null)
  }
  const takesPictures = !staged && !model.showOriginal
  /** A picture that comes without a place goes where it is meant: over the selected picture or icon, before the words of a button, and otherwise beside the selected block. One that is `added` leaves the others as they are. */
  const putHere = async (file: File, added = false) => {
    const tree = frame?.tree
    if (tool !== "select" || !tree) return bringPictures([file])
    const photo = await keep(file).catch((error) => void say(error.message, true))
    if (!photo) return
    const doms = thing?.inner ? [itemOf(thing) ?? []].flat() : more.length ? [] : (chosen?.doms ?? [])
    const svg = photo.icon ? iconIn(doms) : null
    const dom = picture ?? (svg && canReplace(model, tree, svg, entered) ? svg : null)
    const over = dom && !added ? spotOf(dom, tree) : null
    const row = photo.icon && target ? rowOf(model, chosen) : null
    const to: Place | null = thing?.inner ? null : row ? { into: row, first: true } : placeOfBlock
    if (over || to) void putPictures([file], over ? { over } : { place: to! }, tree)
    else setCarried({ files: [file] })
  }
  /** What a menu puts on the site: a picture that has been copied elsewhere, or a block. Of blocks it is known without asking the browser, which may ask the person in turn. */
  const pasteAny = async () => {
    if (clip && !(await isClipboardOpen())) return paste(clip)
    const file = await askClipboard().catch((error) => clip ? null : void say(error.message, true))
    if (file) takesPictures ? void putHere(file) : pictures.add([file])
    else if (clip) paste(clip)
    else if (file === null) say("В буфере нет ни блока, ни картинки")
  }
  /** Figma and sites of icons give drawings, and these are parts of a page. Anything else may be a shot of something that Claude is to look at, and the person says when it is not. */
  const pastePictures = (files: File[]) => {
    if (!takesPictures || files.length > 1) return false
    const [file] = files
    if (file.type === SVG) return void putHere(file), true
    if (picture) say("Картинка в чате, и Claude её увидит", false, { label: "Поставить вместо выбранной", run: () => void latestPut.current(file) })
    return false
  }
  const latestPut = useRef(putHere)
  latestPut.current = putHere
  /** The site alone, without a sign of what is selected on it. */
  const shootSite = async () => {
    setSelected(null)
    const shot = await shootPage(canvas.current!, where().width)
    return shot ?? (say("Снимок не получился", true), null)
  }
  const shoot = async () => {
    const shot = await shootPage(canvas.current!, where().width)
    shot ? pictures.add([shot], true) : say("Снимок не получился", true)
  }
  const openTask = (id: string) => {
    askClaude()
    setOpened(id)
  }

  /** What a talk is about is shown together with it. */
  const followTalk = (t: Task) => {
    t.group ? setChoosing(t.group) : setOpened(t.id)
    if (t.element && model.elements[t.element] && t.element !== page) reveal(t.element)
  }
  const openTalk = (t: Task) => {
    if (!t.group) askClaude()
    followTalk(t)
  }

  /** Whoever has made the last edit is asked to put it right. */
  const maker = model.tasks.find((t) => !t.group && t.id === model.edits.at(-1)?.pair?.split("/")[0])
  const repair = async () => {
    const next = await send("task-more", { id: maker!.id, text: `После этой правки страница ${where().page} сломалась. Ошибка: ${broken}. Найди причину и исправь.` })
    if (next) openTask(maker!.id)
  }

  const hint = (id: CommandId) => (keys[id] ? ` (${nameKeys(keys[id])})` : "")
  /** What the search can do besides opening things. */
  const doable = (): Item[] => [
    ...USEFUL.flatMap((group) => COMMANDS.filter((c) => c.group === group && can(c.id))).map((c): Item => ({ id: c.id, label: c.label, words: "words" in c ? c.words : "", keys: nameKeys(keys[c.id]), icon: ICONS[c.id] ?? CornerDownRight, run: () => void run(c.id) })),
    ...SCREENS.filter((s) => s.value !== view).map((s): Item => ({ id: `screen ${s.value}`, label: `Экран: ${s.label.toLowerCase()}`, words: "размер ширина устройство", icon: s.icon, run: () => setView(s.value) })),
    ...ORDER.filter((s) => s !== pageState).map((s): Item => ({ id: `state ${s}`, label: `Состояние: ${STATES[s].label.toLowerCase()}`, words: STATES[s].note, icon: CircleDashed, run: () => pickState(s) })),
    { id: "reload", label: "Обновить страницу", words: "перезагрузить заново", icon: RotateCw, run: reload },
    ...(startOver ? [{ id: "start-over", label: "Очистить данные приложения", words: "удалить сбросить базу файлы настройки кэш память вход выйти установка начать заново", icon: Eraser, run: startOver }] : []),
    ...(model.edits.some((e) => !e.stale) && !busy && !checking
      ? [
          { id: "apply", label: "Применить правки", words: "записать сохранить в код", icon: Check, run: () => void tryApply() },
          ...(model.git.server ? [{ id: "send", label: "Отправить на проверку", words: "запрос слияние merge request pull ветка", icon: GitPullRequestArrow, run: () => void tryApply("send") }] : []),
        ]
      : []),
    ...(!takesPictures ? [] : [{ id: "picture", label: "Вставить картинку", words: "поставить добавить сайт приложение фото изображение логотип файл с компьютера из проекта", icon: ImagePlus, run: () => (pickTool("select"), void photos.pick(placeOfBlock)) }]),
    ...(model.skin.fonts?.length ? [{ id: "font", label: "Шрифт приложения", words: "гарнитура буквы текст font family google fonts", icon: Type, run: () => openSkin(FONT + (model.skin.fonts![0].name ?? "")) }] : []),
    { id: "new", label: "Начать новый набор правок", words: "ветка сначала", icon: Plus, run: () => (leave(), void send("session-new")) },
  ]
  const tabs: Record<Tab, TabInfo> = {
    props: { label: "Свойства", icon: SlidersHorizontal },
    layers: { label: "Слои", icon: LayersIcon },
    changes: { label: "Изменения", icon: FileDiff },
    skin: { label: `${IN_SKIN} ${CALLED.of}`, short: isApp ? "Стили" : undefined, icon: SwatchBook },
    about: { label: "Название и значок", icon: AppWindow, hidden: !model.about },
    check: { label: "Проверка", icon: ScanSearch },
    system: { label: "Компоненты", icon: Component },
    keys: { label: "Клавиши", icon: Keyboard },
  }
  const menu = (
    <ElementMenu
      model={model}
      blocks={blocks}
      outside={outside}
      alike={twins}
      thing={thing}
      onThing={onThing}
      clip={Boolean(clip) || canAsk()}
      look={Boolean(look)}
      part={at && (design.look || design.dress) ? { around: design.outer.map((piece) => ({ name: design.nameOf(piece), pick: () => onDesign.pickPiece(piece) })), code: model.elements[at.id] ? [model.elements[at.id].file, model.elements[at.id].line] : null, onAlone: ways.onAlone, away: awayOf() } : null}
      actions={actions}
      doing={{ ...doing, ...clipboard, paste: () => void pasteAny(), ask: () => askClaude(), whole: onThing.leave, reload, startOver }}
      onSelect={pick}
      onSelectAll={selectAll}
    />
  )
  const pane = (tab: Tab) => {
    switch (tab) {
      case "layers":
        return (
          <Menu>
            <MenuTrigger asChild>
              <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                <Layers model={model} tree={frame?.tree} isStuck={Boolean(stuckAt)} entered={staged ? null : entered} selected={chosen ?? design.node} more={more} onSelect={pickLayer} onOpen={openLayer} onMove={moveLayer} onTry={tryLayer} onLocked={sayLocked} />
              </div>
            </MenuTrigger>
            <MenuContent>{menu}</MenuContent>
          </Menu>
        )
      case "props":
        return (
          <SkinContext value={openSkin}>
            <div data-inspector="" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {staged ? (
                <ComponentInspector model={model} component={staged} look={cell} actions={actions} onSite={null} />
              ) : design.look ? (
                <PieceInspector design={design} model={model} doing={onDesign} reach={sayReach(reachNow ?? HERE, design.reach?.wide)} {...ways} />
              ) : design.isReading ? null : component && !current && (design.isOpen || apart) ? (
                <ComponentInspector model={model} component={component} look={design.dress?.variants ?? cell} actions={actions} onSite={design} reach={sayReach(reachNow ?? HERE)} {...ways} onPreview={onDesign.previewIn} parts={<PartList design={design} doing={onDesign} />} />
              ) : picks.length > 1 ? (
                <SelectionInspector model={model} picks={picks} blocks={blocks} count={picks.length} dom={chosen?.doms[0]} width={devices.find((d) => d.id === barOn)!.width} own={several} isReading={isReading} onOwn={onSeveral} actions={actions} doing={doing} onSelect={setSelected} />
              ) : current ? (
                <ElementInspector key={current} model={model} id={current} block={blocks[0]} made={made} own={own} isReading={!design.written} onOwn={onOwn} free={loose === current} match={matches[current] ?? null} dom={chosen?.doms[0]} copies={times.length} width={devices.find((d) => d.id === barOn)!.width} shown={shown} files={files} page={words} parts={design.isOpen && <PartList design={design} picked={current} doing={onDesign} />} part={entered ? null : part} spread={entered ? null : spread} onCopy={standsIn && (() => revealNode(standsIn))} picture={picture} tree={frame?.tree} icon={iconDoing} paints={paints} outcomes={outcomes} things={things} onThing={onThings} actions={actions} doing={doing} send={send} onSelect={pick} onSwap={swapPicture} onMove={movePicture} onUnbend={() => unbend([picture!])} onLighten={(src, file) => void photos.lighten([{ src, file }])} onTake={() => photos.take([picture!])} />
              ) : (
                <div className="flex flex-col gap-2 p-2">
                  <PanelNote className="p-2">{tool === "view" ? `Включите правку${hint("edit")} и нажмите на элемент ${CALLED.of}.` : `Нажмите на элемент ${CALLED.of}, и здесь будут его свойства.`}</PanelNote>
                  <div>
                    {(model.skin.colors.length > 0 || model.skin.styles?.length || model.skin.shapes?.length) && (
                      <RowButton onClick={() => openSkin()}>
                        <SwatchBook className="text-muted-foreground" />
                        {IN_SKIN} всего {CALLED.of}
                      </RowButton>
                    )}
                    {model.about && (
                      <RowButton onClick={() => showTab("about")}>
                        <AppWindow className="text-muted-foreground" />
                        Название и значок сайта
                      </RowButton>
                    )}
                  </div>
                </div>
              )}
            </div>
          </SkinContext>
        )
      case "changes":
        return (
          <ChangesPanel
            model={model}
            busy={busy || checking}
            page={where().page}
            onShow={showEdit}
            // One that has just been chosen gets to the page a little later.
            onBlock={(id, here) => void (!here ? actions.show(id) : (isHere(id) || id.includes(":+trial:")) && reveal(id))}
            isHere={isHere}
            resolveColor={actions.resolveColor}
            drawIcon={async (icon) => (frame ? faceOf(model, frame.doc, icon) : null)}
            onDrop={(uid, changes) => send("unstage", { uid, changes })}
            onClear={() => send("clear")}
            onApply={() => tryApply()}
            onCommit={commit}
            onSend={() => tryApply("send")}
            onFix={fixChecks}
            onOriginal={() => compare(!model.showOriginal)}
            send={send}
            say={say}
          />
        )
      case "skin":
        return <SkinPanel model={model} page={frame} screens={frames} asked={tone} onTry={trySkin} onChange={(edit) => send("edit", { edit, title: edit.type === "token" ? `Цвета ${CALLED.of}` : edit.type === "font" ? "Шрифт" : edit.changes["/radius"] ? "Скругление" : "Стиль текста" })} onDrop={(uid) => send("unstage", { uid })} onLeave={() => setTone(null)} />
      case "about":
        return (
          <AboutPanel
            model={model}
            doc={frame?.doc}
            pictures={pictures}
            onPick={photos.one}
            onShoot={inDesktop && !staged ? shootSite : undefined}
            onChange={(edit) => send("edit", { edit, title: "Название и значок" })}
            onDrop={(uid) => send("unstage", { uid })}
            onAsk={askClaude}
            say={say}
          />
        )
      case "check":
        return (
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {hasWidths && (
              <Button
                variant="secondary"
                size="sm"
                className="mb-2 w-full"
                disabled={checking}
                onClick={async () => {
                  setChecking(true)
                  const found = await check()
                  setChecking(false)
                  if (found.length) setProblems({ found, then: "apply", session: model.session })
                  else say("Страница держится на всех ширинах: от 320 до 1536")
                }}
              >
                {checking ? "Проверяю ширины" : "Проверить на всех ширинах"}
              </Button>
            )}
            <PictureCheck
              model={model}
              page={frame}
              picture={picture}
              onReveal={revealPicture}
              onLighten={photos.lighten}
              onUnbend={unbend}
              onTake={photos.take}
              onAsk={(text) => {
                leave()
                askClaude(text)
              }}
            />
            <Findings model={model} doc={frame?.doc} matches={matches} selected={current} onReveal={reveal} onAbout={() => showTab("about")} />
          </div>
        )
      case "system":
        return (
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            <ComponentList model={model} tree={ground.current} entered={entered} onOpen={(key) => actions.open(key, { shared: true })} onPull={(key) => putAnother(key, true)} />
          </div>
        )
      case "keys":
        return <KeysPanel own={model.keys} voice={Boolean(model.speech)} send={send} />
    }
  }

  const talk = chatting && (
    <ChatPanel
      chat={chat}
      onChange={setChat}
      onGrow={() => grow("chat")}
      on={area === "chat"}
      model={model}
      busy={busy}
      subject={subject}
      opened={opened}
      focus={asking}
      talking={talking}
      pictures={pictures}
      onShoot={inDesktop && !staged ? shoot : undefined}
      onSite={takesPictures ? bringPictures : undefined}
      read={read}
      onRead={(news) => setRead((r) => (r.includes(news) ? r : [...r, news]))}
      onLift={setLift}
      say={say}
      send={send}
      asked={asked}
      onAsked={() => setAsked(null)}
      onOpen={(t) => (t ? followTalk(t) : setOpened(null))}
    />
  )

  /** Where something new will stand, in words. */
  const goesTo = place && target ? ("into" in place ? `Внутрь: ${labelOf(model, target.id)}` : `После: ${labelOf(model, bearerOf(model, wholeChart(model, target).id))}`) : null
  const small = place && !("into" in place) ? model.elements[rowOf(model, chosen) ?? ""] : undefined
  const plus = useRef<HTMLButtonElement>(null)
  /** What the site is worked with stands beside the chat's line. Without the line it goes to the top, so it is never lost. */
  const low = chatting && chat.place === "line"
  const modeTools = (
    <>
      <Segmented aria-label="Режим" value={tool} onValueChange={(v) => pickTool(v as Tool)}>
        <SegmentedItem value="view" aria-label="Просмотр" title={`Просмотр: ${CALLED.it} работает как обычно${hint("view")}`}>
          <Eye />
          {tool === "view" && <span className="@max-[1024px]:hidden">Просмотр</span>}
        </SegmentedItem>
        <SegmentedItem value="select" aria-label="Правка" title={`Правка${hint("edit")}`}>
          <MousePointer2 />
          {(tool === "select" || !used) && <span className={cn(used && "@max-[1024px]:hidden")}>Правка</span>}
        </SegmentedItem>
      </Segmented>
      {!staged && tool !== "view" && (
        <InsertMenu
          model={model}
          doc={frame?.doc}
          owner={target?.owner ?? null}
          where={goesTo}
          small={small?.spots && `Внутрь: ${labelOf(model, small.id)} (${spotWords(small.spots)})`}
          open={inserting}
          onOpenChange={setInserting}
          onInsert={insert}
          onInsertMade={(key, shapes, isPulled) => void insertMade(key, shapes, isPulled)}
          onFind={(key) => (model.components[key].usages.length ? void showCopy(key) : void insertMade(key, null))}
          onPicture={takesPictures ? () => photos.pick(placeOfBlock) : undefined}
          onPaste={(file) => (takesPictures ? void putHere(file, true) : pictures.add([file]))}
          ref={plus}
        />
      )}
    </>
  )
  const screenTools = (
    <>
      {!isFlutter(model) && (
        <>
          <StateMenu state={pageState} onPick={pickState} />
          <DataMenu model={model} send={send} />
        </>
      )}
      {!staged && <ZoomButton name={barOn} />}
      <ViewMenu screens={SCREENS} value={view} width={devices[0].width} turns={turnsOf(model.theme)} onPick={setView} />
    </>
  )

  return (
    <div className="relative flex h-full min-w-0 flex-1">
      <div className="relative isolate flex min-w-0 flex-1 flex-col">
      {/* The sheet that all of it lies on, with the lines. It is wider than the window, so on the move it has no other edge. */}
      <div aria-hidden data-glide="left" className="pointer-events-none absolute inset-y-0 -left-px -z-10 w-screen border-l bg-background">{panels && <div className="h-11 border-b" />}</div>
      {panels ? (
        <header data-bar="" className="app-drag @container h-11 shrink-0">
          <div className={cn("flex h-full items-center gap-3 px-2 @max-[800px]:gap-1.5", !list.shown && lights && "pl-20")}>
            <div className="app-no-drag flex min-w-0 items-center gap-1">
              {!list.shown && (
                <Tooltip label="Проекты и наборы правок" command="list">
                  <Button data-glide="left" variant="ghost" size="icon-sm" aria-label="Показать список" onClick={toggleList}>
                    <PanelLeft />
                  </Button>
                </Tooltip>
              )}
              <div data-glide="left" className="flex min-w-0 items-center gap-1">
                {/* The list has a button of its own for it. */}
                {!list.shown && update && <UpdateButton small update={update} onPress={() => tell("update")} />}
                <SessionMenu model={model} send={send} say={say} onSwitch={leave} onBare={() => setPanels(false)} onChanges={() => showTab("changes")} />
                {!low && modeTools}
              </div>
            </div>
            <div data-glide="center" className="flex min-w-52 flex-1 justify-center">
              {component || open.block ? (
                <ComponentHead
                  name={design.title || component?.name || ""}
                  reach={design.reach?.wide && !design.reach.isWhole ? PARTLY : reachNow}
                  stage={!open.mark && standsApart(model, entered) && component?.exported && (open.stage ? component.usages.length : hasLooks(component)) ? open.stage : null}
                  onStage={toStage}
                  back={cameFrom?.title || null}
                  onBack={goBack}
                  {...ways}
                  onInsert={component && frame && canOffer(model, component) ? () => putAnother(component.key) : undefined}
                >
                  {!low && !staged && screenTools}
                </ComponentHead>
              ) : (
                <div data-address="" className="app-no-drag flex h-8 w-full max-w-md min-w-0 items-center rounded-lg bg-input px-0.5">
                  <Tooltip label="Обновить страницу">
                    <Button variant="ghost" size="icon-sm" aria-label="Обновить страницу" onClick={reload}>
                      <RotateCw className="size-3.5" />
                    </Button>
                  </Tooltip>
                  <AddressButton path={path} onPress={search} />
                  {!low && screenTools}
                </div>
              )}
            </div>
            <div data-glide="right" className="app-no-drag flex shrink-0 items-center gap-0.5">
              {(model.canUndo || model.canRedo) && (
                <Tooltip label="Отменить" command="undo">
                  <Button variant="ghost" size="icon-sm" aria-label="Отменить" disabled={!model.canUndo || busy} onClick={() => send("undo")}>
                    <Undo2 />
                  </Button>
                </Tooltip>
              )}
              {model.canRedo && (
                <Tooltip label="Вернуть" command="redo">
                  <Button variant="ghost" size="icon-sm" aria-label="Вернуть" disabled={busy} onClick={() => send("redo")}>
                    <Redo2 />
                  </Button>
                </Tooltip>
              )}
              {!chatting && (
                <Tooltip label="Вернуть чат с Claude" command="claude">
                  <Button variant="ghost" size={calling ? "sm" : "icon-sm"} className={cn(calling > 0 && "gap-1 px-1.5")} aria-label="Чат с Claude" onClick={() => askClaude()}>
                    <MessageSquare />
                    {calling > 0 && <span className="text-xs text-component tabular-nums">{calling}</span>}
                  </Button>
                </Tooltip>
              )}
              {(model.edits.length > 0 || model.written.length > 0 || delivery || model.choice || (sent && !sent.merged) || isFinished) && (
                <Tooltip label="Изменения" command="changes">
                  <Button variant="ghost" size="sm" className={cn("ml-1 gap-1.5 px-2 text-xs text-muted-foreground tabular-nums aria-pressed:text-foreground", model.choice ? "text-component" : delivery ? !underway && (delivery.passed ? "text-component" : "text-destructive") : sent?.needs && "text-custom")} aria-label="Изменения" aria-pressed={seen("changes")} onClick={() => toggleTab("changes")}>
                    {underway && !model.choice && <LoaderCircle className="animate-spin text-component" />}
                    {model.choice ? "Ждёт выбора" : delivery ? gistOf(delivery) : session?.status === "sent" ? "На проверке" : session?.status === "merged" ? "Приняты" : model.edits.length ? plural(madeIn(model).length, "правка", "правки", "правок") : model.written.length ? "Записано" : isFinished ? "Приняты" : "На проверке"}
                  </Button>
                </Tooltip>
              )}
              {session?.status === "applied" && model.written.length > 0 && model.git.server && !delivery && !model.choice && (
                <Button size="sm" className="ml-1" disabled={busy || checking} onClick={() => tryApply("send")}>
                  Отправить на проверку
                </Button>
              )}
              {model.edits.length > 0 && (
                <ApplyButton direct={!model.git.server || Boolean(delivery)} target={model.git.branch} checking={checking} disabled={!model.edits.some((e) => !e.stale) || busy || checking || Boolean(model.choice)} sent={session?.status === "merged" || (session?.status === "sent" && sent?.needs !== "sending")} onApply={() => tryApply()} onSend={() => tryApply("send")} />
              )}
              {!docked && (
                <Tooltip label="Панель справа" command="panel">
                  <Button variant="ghost" size="icon-sm" className="ml-0.5" aria-label="Панель справа" aria-pressed={false} onClick={togglePanel}>
                    <PanelRight />
                  </Button>
                </Tooltip>
              )}
            </div>
          </div>
        </header>
      ) : (
        <Tooltip label="Показать панели" command="bare">
          <Button variant="secondary" size="icon" aria-label="Показать панели" className="fixed top-3 right-3 z-30 shadow-lg" onClick={() => setPanels(true)}>
            <Eye />
          </Button>
        </Tooltip>
      )}

      <div className="flex min-h-0 flex-1">
        {chat.place === "left" && talk}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Notes over the site stand above what the chat's line has there, and give way to the sign of a picture that is held. */}
          <div className={cn("relative min-h-0 flex-1", pictures.held && "**:data-[slot=canvas-note]:invisible")} style={{ "--lift": `${lift}px` } as CSSProperties}>
            <div ref={canvas} data-canvas="" className={cn("flex h-full origin-top justify-center gap-4", staged && "invisible")}>
              {size.width > 0 &&
                devices.map((device) => (
                  <DeviceFrame
                    key={device.id}
                    device={device}
                    path={path}
                    model={model}
                    entered={entered}
                    design={design}
                    selected={model.showOriginal ? null : (current ?? at?.id ?? null)}
                    way={at?.path ?? null}
                    copy={at ? at.copy : copy}
                    more={model.showOriginal ? NONE : more}
                    thing={thing}
                    isAsking={isAsking}
                    onThing={onThing}
                    pins={tool === "view" ? [] : busyTasks.flatMap((t) => t.element ?? [])}
                    marks={checkOn && tool !== "view" && !entered}
                    interactive={tool === "view"}
                    height={Math.max(100, size.height - (devices.length > 1 ? CAPTION : 0)) * taller}
                    caption={devices.length > 1}
                    scale={scale}
                    bar={
                      at && (design.look || design.dress?.slots.length) && !design.isHidden && !staged && !model.showOriginal && device.id === barOn && !choosingNow ? (
                        <SkinContext value={openSkin}>
                          {design.look ? <PieceBar key={design.label} design={design} model={model} full={seen("props")} doing={onDesign} onFull={() => toggleTab("props")} /> : <DressBar design={design} model={model} full={seen("props")} doing={onDesign} onFull={() => toggleTab("props")} />}
                        </SkinContext>
                      ) : current && !staged && !model.showOriginal && device.id === barOn && !choosingNow &&
                      (picks.length > 1 ? (
                        <SelectionBar model={model} blocks={blocks} count={picks.length} doing={doing} full={seen("props")} onFull={() => toggleTab("props")} />
                      ) : (
                        <SkinContext value={openSkin}>
                          <QuickBar key={current} model={model} id={current} dom={chosen?.doms[0]} copies={times.length} width={device.width} match={matches[current] ?? null} made={made} own={own} onOwn={onOwn} free={loose === current} full={seen("props")} part={entered ? null : part} spread={entered ? null : spread} thing={thing?.own ? thing : null} onThing={onThing} onWhole={onThing.leave} actions={actions} outside={outside} onSelect={pick} picture={picture} icon={iconDoing} paints={paints} outcomes={outcomes} onSwap={swapPicture} onMove={movePicture} onFull={() => toggleTab("props")} />
                        </SkinContext>
                      ))
                    }
                    alike={own && !model.showOriginal ? own.alike : NOBODY}
                    handles={
                      own && !thing?.inner && !thing?.outer && !choosingNow && !staged && !model.showOriginal && device.id === barOn
                        ? (view) => <Handles key={`${current} ${copy} ${own.isAll}`} view={view} slot={own.slot} theme={own.theme} width={own.width} only={own.only.filter((property) => !own.slot.own?.[property])} onPreview={onOwn.preview} onChange={onOwn.give} />
                        : slot && !staged && !model.showOriginal && device.id === barOn
                        ? (view) => <Handles key={`${current} ${copy}`} view={view} slot={slot} theme={model.theme} width={device.width} only={inHand(model, slot, isComponent(model, target!) && loose !== current, chosen?.doms[0])} onPreview={actions.preview} onChange={(changes) => actions.stage({ type: "class", target: slot.target, picked: slot.picked, changes })} />
                        : undefined
                    }
                    menu={menu}
                    edges={edges.map((side) => (
                      <SiteEdge key={side} side={side} width={device.width} own={!whole} onPull={pull} onReset={() => setView("desktop")} />
                    ))}
                    onSelect={(id, options) => {
                      setActive(device.id)
                      if (id && !model.choice) setDock(attend)
                      select(id, options)
                    }}
                    onStage={(edit) => {
                      if ("value" in edit && edit.value === "") say(`Пустой текст не сохраняется. Чтобы убрать блок, удалите его${hint("remove")}`)
                      else if (edit.type === "move") moveBlock(edit.id, edit.place)
                      else actions.stage(edit)
                    }}
                    carried={piece}
                    pulled={pulled !== null}
                    onWide={setGoalSpread}
                    onPut={putDown}
                    onTry={(id, place, copies) => (id ? tryMove(id, place, copies) : tryPiece(place))}
                    onCopy={copyTo}
                    writing={device.id === barOn ? writing : null}
                    onWriting={() => setWriting(null)}
                    onNavigate={goTo}
                    onReady={onReady}
                    onHealth={device === devices[0] ? (problem, posed, app) => (setBroken(posed ? null : problem), setHelpless(posed ? problem : null), setCondition((was) => conditionNow(was, app))) : ignore}
                    onLocked={locked}
                    onFields={(id, message) => {
                      setSelected(id)
                      showTab("props")
                      say(message)
                    }}
                    onWish={(write) => {
                      if (used || offered.current) return
                      offered.current = true
                      setHinting(false)
                      const edit = () => {
                        write()
                        pickTool("select")
                      }
                      say("Текст меняется в режиме правки", false, { label: "Править", run: edit })
                    }}
                    onKey={onSiteKey}
                    onTouch={() => enter("site")}
                    onHanded={pictures.onEvent}
                    aim={
                      free && framing.now && !pictures.held && framing.now.dom.ownerDocument === frames[device.id]?.doc ? (
                        (view) => <PictureFraming view={view} framing={framing.now!} onPreview={framing.show} onPut={framing.put} onEnd={framing.end} />
                      ) : free && takesPictures && (given || pictures.held || photos.busy) ? (
                        (view) => <PictureAim view={view} pictures={pictures} files={given} busy={photos.busy} onTry={tryPicture} onPut={(files, goal) => putPictures(files, goal, view.tree)} onAsk={(files, over) => askToSwap(files, over, view.tree)} onCancel={() => setCarried(null)} />
                      ) : undefined
                    }
                    onSwap={photos.swap}
                    onMovePicture={(dom) => void framing.start(dom)}
                    onRemovePicture={photos.remove}
                    onIcon={askIcon}
                    question={device.id === barOn ? photos.question : null}
                    on={panels && area === "site"}
                  />
                ))}
            </div>
            {apart && isOwnSample && Object.entries(frames).map(([id, { doc }]) => {
              const about = { doc, model, component: apart, look: cell, near: nearby.current, onChange: id === devices[0].id ? setSampled : ignore }
              return isFlutter(model) ? <AppSamples key={id} {...about} page={ground.current} /> : <PageSamples key={id} {...about} />
            })}
            {(apart?.system || (apart && isFlutter(model))) && !staged && sampled.lack && (
              <StageNote act={apart.usages.length > 0 && !isFlutter(model) && <Button size="sm" onClick={() => toStage(false)}>Показать на странице</Button>}>
                {isFlutter(model) ? lackOnScreen(apart, sampled.lack) : sampled.lack === "data" ? `Отдельно ${apart.name} не показать: ему нужны данные страницы или блок, внутри которого он стоит.` : `Сам по себе ${apart.name} ничего не показывает: он открывается поверх страницы или ждёт её данных.`}
              </StageNote>
            )}
            {staged && <ComponentStage key={staged.key} component={staged} platform={model.platform} look={cell} onPick={setCell} onReady={paintPages} />}
            {comparing && (
              <iframe ref={lab} src={STAGE} data-lab="" tabIndex={-1} aria-hidden="true" title="Образцы для сравнения" className="pointer-events-none invisible absolute top-0 -left-full h-screen w-7xl border-0" />
            )}
            {checking && !staged && (
              <CanvasNote data-checking="" className="py-2 pr-4">
                <LoaderCircle className="size-4 shrink-0 animate-spin text-component" />
                <span>{model.showOriginal ? "Сравниваю со страницей без ваших правок" : "Проверяю, как страница держится на ширинах от 320 до 1536"}</span>
              </CanvasNote>
            )}
            {model.showOriginal && !checking && (
              <CanvasNote data-before="">
                <span>Так было до правок</span>
                <Button size="sm" variant="secondary" onClick={() => compare(false)}>
                  Вернуть правки <kbd className="text-muted-foreground">{nameKeys(keys.original)}</kbd>
                </Button>
              </CanvasNote>
            )}
            {broken && stuck && !staged && (
              <CanvasNote data-stuck="" className={cn("top-4 bottom-auto", !stuck.here && "py-2 pr-4")}>
                <GitBranch className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 truncate">{stuck.here ? "Обновление ветки остановилось на полпути" : "В папке не закончено слияние или перенос коммитов"}</span>
                {stuck.here && (
                  <Button size="sm" title={LEFT} disabled={busy || Boolean(halfway.moving)} onClick={() => halfway.move({ from: stuck.from ?? undefined })}>
                    {halfway.moving && <LoaderCircle className="animate-spin" />}
                    Закончить
                  </Button>
                )}
              </CanvasNote>
            )}
            {broken && unbuilt && !stuck && !staged && !checking && (
              <CanvasNote data-unbuilt="" className={cn("bottom-auto w-max gap-3 py-2 whitespace-normal", unbuilt === "error" ? "pr-2" : "pr-4", model.git.back ? "top-18" : "top-4")}>
                <CircleAlert className="size-4 shrink-0 text-destructive" />
                <span className="max-w-120 min-w-0" title={broken}>
                  Приложение не собирается, поэтому на экране прежний код. <span className="line-clamp-3 text-muted-foreground">{broken}</span>
                </span>
                {unbuilt === "error" && fixButton({ state: "unbuilt" })}
              </CanvasNote>
            )}
            {behind && !broken && !model.showOriginal && !staged && !checking && (
              <CanvasNote data-behind="" className={cn("bottom-auto", model.git.back ? "top-18" : "top-4")}>
                <span>Это окно открыто до правки. Откройте его заново, чтобы её увидеть.</span>
                <Button size="sm" onClick={() => mirrorOf(frame?.doc)?.reopen()}>
                  {behind === "opens" ? "Открыть заново" : "Закрыть окно"}
                </Button>
              </CanvasNote>
            )}
            {stuckAt && !unbuilt && !stuck && !model.git.back && !model.showOriginal && !staged && !checking && (
              <CanvasNote data-unstarted="" className="top-4 bottom-auto w-max gap-3 py-2 pr-2 whitespace-normal">
                <CircleAlert className="size-4 shrink-0 text-destructive" />
                <span className="max-w-104 min-w-0" title={broken ?? undefined}>
                  {stuckAt.state === "unbuilt" ? "Приложение не собирается, поэтому показать его пока нельзя. " : stuckAt.state === "waits" ? "Первого экрана приложения всё нет. Похоже, оно ждёт ответа сервера или того, что есть только на телефоне." : "Приложение останавливается до первого экрана. "}
                  {broken && <span className="line-clamp-3 text-muted-foreground">{plain ?? broken}</span>}
                </span>
                {model.edits.length > 0 && (
                  <Button size="sm" variant="secondary" disabled={busy || !model.canUndo} onClick={() => send("undo")}>
                    Вернуть как было
                  </Button>
                )}
                {stuckAt.hasPast && (
                  <Button size="sm" variant="secondary" title="Базы, файлы и настройки, которые приложение сохранило здесь раньше. Оно начнёт как после установки." onClick={startOver}>
                    Очистить данные
                  </Button>
                )}
                {!stuckAt.isLack && fixButton(stuckAt)}
              </CanvasNote>
            )}
            {broken && !unbuilt && !stuck && !(stuckAt && !model.git.back) && (model.edits.length > 0 || model.git.back) && !model.showOriginal && !staged && !checking && (
              // The word about the update is still up there, so the note leaves it its place.
              <CanvasNote data-broken="" className={cn("bottom-auto", model.git.back ? "top-18" : "top-4")}>
                <CircleAlert className="size-4 shrink-0 text-destructive" />
                <span className="max-w-120 min-w-0 truncate" title={broken}>
                  После {model.git.back ? "обновления" : "правки"} страница сломалась{flawed ? `: ошибка в ${flawed.file.split("/").at(-1)}` : plain ? `. ${plain}` : `: ${broken}`}
                </span>
                {lacks && (
                  <Button size="sm" onClick={() => tell("install")}>
                    Установить зависимости
                  </Button>
                )}
                <Button size="sm" variant={lacks ? "secondary" : "default"} disabled={busy || !(model.git.back || model.canUndo)} onClick={() => send(model.git.back ? "git-back" : "undo")}>
                  Вернуть как было
                </Button>
                {maker && !isWorking(maker) && !model.git.back && (
                  <Button size="sm" variant="secondary" disabled={busy} onClick={repair}>
                    Исправить с Claude
                  </Button>
                )}
              </CanvasNote>
            )}
            {(piece || pulled) && !staged && <CarriedName name={pulled ?? ("key" in piece! ? piece.name : nameOfPiece(model, piece!))} note={goalSpread ?? undefined} />}
            {carried && !staged && (
              <CanvasNote data-carried="">
                <span>
                  {piece ? `Куда вставить ${"key" in piece ? piece.name : `«${nameOfPiece(model, piece)}»`}? ${pulled ? "Отпустите" : "Нажмите"} там, где появится синяя линия.` : "Куда поставить картинку? Нажмите между блоками или на другую картинку, чтобы её заменить."}
                </span>
                <Button size="sm" variant="secondary" onClick={() => setCarried(null)}>
                  Отмена
                </Button>
              </CanvasNote>
            )}
            {choice && !carried && !model.showOriginal && !staged && (
              <VariantNote
                model={model}
                group={choice}
                busy={busy}
                send={sendVariant}
                onCode={(t) => openTask(t.id)}
                // The talk goes on with the chosen one.
                onKept={openTask}
                onClose={() => setChoosing(null)}
              />
            )}
            {pageState !== "usual" && !choice && !carried && !model.showOriginal && !staged && <StateNote state={pageState} doc={frame?.doc} problem={helpless} onBack={() => pickState("usual")} />}
            <HeldSign
              pictures={pictures}
              viewing={!free}
              onSite={takesPictures ? bringPictures : undefined}
              onStay={() => pickTool("select")}
            />
            {panels && teaching && design.title && !choice && !carried && !pictures.held && !model.showOriginal && (
              <CanvasNote data-parts-hint="">
                <span>
                  Нажмите на любую часть{component ? ` ${design.title}` : ""} и измените её. {model.onPhone ? "" : "Esc вернёт назад."}
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="Понятно" onClick={() => (setTeaching(false), setTaught(TOLD))}>
                  <X />
                </Button>
              </CanvasNote>
            )}
            {panels && hinting && !greeted && !choice && !carried && !pictures.held && pageState === "usual" && !model.showOriginal && !staged && !design.isOpen && !launch && frame && (
              <CanvasNote>
                <span>{tool === "view" ? keys.edit ? `Это просмотр: ${CALLED.it} работает как обычно. Клавиша ${nameKeys(keys.edit)} включает правку.` : `Это просмотр: ${CALLED.it} работает как обычно. Правка включается рядом со строкой чата.` : "Нажмите на любой элемент, чтобы изменить его. Двойное нажатие правит текст."}</span>
                <Button variant="ghost" size="icon-sm" aria-label="Понятно" onClick={() => setGreeted(true)}>
                  <X />
                </Button>
              </CanvasNote>
            )}
          </div>
          {low && (
            <div data-tools="" className="@container relative isolate z-20 px-2.5 py-2">
              {/* Hides what of the site is drawn below its place while it moves. */}
              <div aria-hidden data-glide="left" className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-screen border-t bg-background" />
              {/* Both sides are given the same room, whatever stands in them, so the field is in the middle. */}
              <div className="grid grid-cols-[minmax(var(--side-tools),1fr)_minmax(0,42rem)_minmax(var(--side-tools),1fr)] items-center gap-2 [--side-tools:11.5rem] @max-[1024px]:[--side-tools:7.5rem] @max-[540px]:grid-cols-2">
                <div data-glide="left" className="flex items-center gap-1">{modeTools}</div>
                <div data-glide="center" className="min-w-0 @max-[540px]:order-first @max-[540px]:col-span-2">{talk}</div>
                <div data-glide="right" className="flex items-center justify-end gap-0.5">{!staged && screenTools}</div>
              </div>
            </div>
          )}
        </div>
      </div>
      {chat.place === "bottom" && talk}
      </div>
      {dockDrawn && (
        <SidePanel box={dockBox} dock={dock} on={area === "panel"} onGrow={() => grow("panel")} onHide={togglePanel} tabs={tabs} onChange={setDock} onOpen={(tab) => (tab === "check" ? toggleCheck() : showTab(tab))}>
          {pane}
        </SidePanel>
      )}

      {searching && (
        <SiteSearch
          model={model}
          {...searching}
          frame={frame}
          path={onSite(path)}
          words={words}
          actions={doable()}
          onWidth={(width) => setView(String(width))}
          onPage={(page) => {
            setEntered(null)
            goTo(SITE + page.slice(1))
          }}
          onComponent={(key) => actions.open(key)}
          onSession={(id) => {
            leave()
            send("session-open", { id })
          }}
          onTalk={openTalk}
          onSaid={pickSaid}
          onSeek={(pages, text, ids) => seek(pages, { text, ids })}
          onAsk={askClaude}
          onClose={() => setSearching(null)}
        />
      )}
      {photos.choice && (
        <PicturePicker
          choice={photos.choice}
          trees={devices.flatMap((d) => frames[d.id]?.tree ?? [])}
          plus={plus}
          note={photos.choice.near ? "Картинки, которые уже есть в проекте" : photos.choice.over ? "Наведите на картинку, чтобы примерить её" : (goesTo ?? "Выберите картинку, потом место на сайте")}
          say={say}
        />
      )}
      {problems && (
        <WidthsDialog
          problems={problems.found}
          then={problems.then}
          onClose={() => setProblems(null)}
          onShow={show}
          onGo={() => {
            for (const p of problems.found) accepted.current.add(problemKey(p))
            setProblems(null)
            finishers[problems.then]()
          }}
        />
      )}
    </div>
  )
}

/** The address of the site. A press opens the search, where another page is picked or typed. */
function AddressButton({ path, onPress }: { path: string; onPress(shown: string): void }) {
  const nameOf = useKeyName()
  const shown = onSite(path)
  return (
    <button type="button" data-slot="address" aria-label="Адрес и поиск" title={`Страницы, действия и тексты ${CALLED.of}`} className="group flex h-7 min-w-16 flex-1 cursor-text items-center gap-2 rounded-md px-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onPress(shown)}>
      <span className="min-w-0 flex-1 truncate text-left font-mono text-xs">{shown}</span>
      <kbd className="font-sans text-xs text-muted-foreground opacity-60 group-hover:opacity-100 @max-[800px]:hidden">{nameOf("search")}</kbd>
    </button>
  )
}
