import { AT_ONCE } from 'tasweer/atonce'
import { knowSteps, type MADE, type SizeKind } from 'tasweer/classes'

import type { Away } from './dragged'
import { RETURNED } from './frame'
import type { Seen, SeenBlock } from './asis'
import { turns } from './turns'

/**
 * Where classes are written. `parts` are there when the code picks from several looks: words that stand always, and lists of those that
 * it picks from, with null for one that comes from elsewhere. `picked` says which of them the page shows, and null is one that is not known.
 * `coded` are the classes on the page that come from elsewhere. Where only some properties can be changed, `can` names them, and `busy` those that the code picks itself.
 * `units` tell what new sizes are counted in there, when that is not pixels. `makes` are the parts of a look that a widget around the block will say, and the code gets that with the first change of them.
 */
export type Slot = { target: string; classes: string; parts?: (string | (string | null)[])[]; picked?: (number | null)[]; coded?: string; can?: string[]; busy?: string[]; makes?: (keyof typeof MADE)[]; /** Sides where something in it keeps the room, `pl`, as an icon at the beginning of a field does. */ taken?: string[]; /** Settings of the component that a property goes by: a copy can say it itself, and has to where that is `busy`. */ asks?: Record<string, string[]>; /** Those that the copy on the page does say. */ own?: Record<string, string[]>; units?: Units; /** The empty boxes that are the gaps of a row in an app, where they are not all alike. Null for one that has none. */ boxes?: (string | null)[] }
/** What sizes are counted in, by their kinds: an app may have `16.w`, which grows with the screen. */
export type Units = Partial<Record<SizeKind, string>>

/** While the editor edits itself, it shows the demo site behind a proxy (scripts/self.js). */
const API = import.meta.env.DEV ? '/demo/__tasweer/' : new URL('./', location.href).pathname
/** Where the site being edited starts. */
export const SITE = API.replace('__tasweer/', '')
export const STAGE = `${API}stage`

export type Session = {
  id: string
  name: string
  branch: string
  updated: string
  edits: number
  tasks: number
  /** Claude is busy with one of its tasks. */
  working: boolean
  commit: string | null
  /** Where the edits were sent for a review. */
  sent: Sent | null
  status: 'draft' | 'saved' | 'applied' | 'empty' | 'sent' | 'merged'
}

/**
 * `made`: the request to merge is open, otherwise `url` is where one can be made. `merged`: it is taken.
 * `task`: it is the branch of a task that the person works in, and the edits are in its commits. `held`: how many edits of the set are in it. `needs`: others have changed the same places in the branch that it is for, so no server can merge it. Either the folder has to get the new code first, or the edits only have to be sent once more.
 */
export type Sent = { branch: string; target: string; title: string; url: string | null; made: boolean; at: string; merged: boolean; task: boolean; held: number; needs: 'update' | 'sending' | null }

/** `old`: it fails without the edits too. `said`: there is something to read. */
export type SendStep = { id: string; label: string; command?: string; status: 'waiting' | 'running' | 'ok' | 'failed' | 'off'; seconds?: number; note?: string; old?: boolean; said?: boolean }
export type Finding = { file: string; line: number | null; serious: boolean; text: string }
export type Words = { title: string; branch: string; body: string }
/** Edits on their way to a review. */
export type Delivery = {
  /** Another one with every new try. */
  key: string
  /** The set of edits it comes from. */
  id: string
  status: 'preparing' | 'ready' | 'sending' | 'sent' | 'failed' | 'stopped'
  steps: SendStep[]
  findings: Finding[]
  /** Nothing stands in the way. */
  passed: boolean
  /** A hook of the project has said no to the last press. The next one goes without it when it is made `anyway`. */
  refused: boolean
  title: string
  branch: string
  /** Known when the checks are over: what they said goes into it. */
  body: string | null
  /** The branch the edits are offered to. */
  target: string
  /** They go to the branch the folder is on. */
  task: boolean
  /** They join a request that is open already. */
  again: boolean
  /** It has had to get what is new in the target. */
  renewed: boolean
  /** There is a new commit to name, or a new request. */
  named: boolean
  problem: string
  /** Files that have other code on the server in the same places. */
  clash: string[]
  /** The branch where the person can say what stays in them, when it is not the one that the folder is on. */
  elsewhere: string | null
  /** Files with unfinished changes of the person's own, which come along. */
  mixed: string[]
  /** The person's own commits that come along. */
  extra: number
  /** Goes by itself when everything has passed. */
  auto: boolean
  /** Something has been edited since the checks began. */
  outdated: boolean
  /** Claude is working on what the checks have found. */
  fixing: boolean
}

export type ProjectInfo = { name: string; root: string; url: string | null }
export type OtherProject = { name: string; root: string; url: string; running: boolean }

export type ElementInfo = {
  id: string
  tag: string
  file: string
  line: number
  owner: string | null
  parent: string | null
  /** Blocks with the same list stand side by side; `unit` is the place in it. */
  list: string | null
  unit: number
  /** It can go to another place, together with the condition it is shown on. One of a loop cannot. */
  moves: boolean
  loop: boolean
  props: Record<string, string | number | boolean>
  /** Props whose value is computed in code. */
  dynamic: string[]
  /** Keys of the phrases it takes from translation files. */
  phrases: string[]
  className: Slot | null
  hasClassName: boolean
  /** Classes that it asks for by the names of their sheets, `src/card.module.css#title`. A star is any of them, and with a question mark at the end it is not there at all times. */
  byName?: string[]
  /** What its tag says of its look itself, by the names of CSS. Null for a value that only the running page knows, or for all of it. */
  inline?: Record<string, string | null> | null
  texts: { index: number; value: string }[]
  /** How many things stand in it, with those that only the code knows: `{children}`. */
  units: number
  hasElements: boolean
  dynamicText: boolean
  component: string | null
  /** The class by which this place has a look of its own, apart from all the others. */
  mark?: string
  /** With `asChild` it is what stands in it, and it gives that no look: the trigger of a window. */
  bare?: true
  /** The set of icons that it comes from. */
  icon?: string
  /** It draws something that a file can take the place of. */
  drawing?: true
  /** A library draws it: a chart, or a part of one, where classes do nothing. */
  chart?: 'whole' | 'part'
  /** Whether other blocks are put into it, where its tag does not tell that. */
  takes?: boolean
  /** It is all that there is room for in its place: `actions={<Button />}`, `render: () => <Badge />`, the child of a widget. */
  alone?: boolean
  /** A router shows it: it is a page of the site, and is not to be taken from there. */
  page?: true
  /** The pages of the site are shown in it, whichever of them is open, or it is all of the site: without it nothing would be left. */
  pages?: true
  /** Whether it stands there depends on the page that is open: `{pathname === '/login' && <Note />}`. */
  byPage?: true
  /** It stands in a list, and what is put beside it goes into its own place there: a cell of a table. */
  apart?: true
  /** In a list where something only keeps the blocks apart: an empty box between two of them. `gap` is set for that, and `nth` tells which of the others a block is. */
  gap?: true
  nth?: number
  /** The widgets that are one block with it, from the outside in: what it stands in, and what stands in that only for the sake of how it looks. */
  shells?: string[]
  /** What a widget that Flutter has ready can be told. For those of the project `ComponentInfo` has that. */
  settings?: Prop[]
  /** Small things that it has a place for beside what it says, by `smallName`: the start of a row of a list, the inside of a field, the buttons of a header. */
  spots?: string[]
  /** The button or the row of a list whose words this is, though they are a block of their own: that is what is pulled by them. */
  grip?: string
  /** The one that `grip` tells is nothing without this block, and is copied and removed with it as well. */
  core?: true
}

export type Cva = {
  id: string
  base: Slot | null
  groups: Record<string, Record<string, Slot | null>>
  defaults: Record<string, string>
  /** Read from the props type or from tables of the code: a variant cannot be added to them, and of some the styles are not known. */
  typed?: boolean
  /** Props without a default: the value is always written out. */
  required?: string[]
  /** Groups whose variants are called by a number: `columns={2}`. */
  numbers?: string[]
}

/** What a copy of a component can be told, by its props type. `note` is what the developers have written about it. */
export type Prop = { name: string; kind: 'choice' | 'flag' | 'text' | 'number'; values?: (string | number | boolean)[]; /** A text that is a number when it reads like one. */ numbers?: true; optional: boolean; fallback: string | number | boolean | null; note?: string; /** It is a part of its look, and stands with that. */ isLook?: boolean; /** What it is called here, and its values, when the names alone say something else. */ label?: string; words?: Record<string, string>; /** Another setting that says better what it means: the value of a checkbox is that it is `checked`. */ as?: string }

export type ComponentInfo = {
  key: string
  name: string
  file: string
  line: number
  system: boolean
  exported: boolean
  kind: 'system' | 'reused' | 'single'
  usages: string[]
  cva: Cva | null
  slot: Slot | null
  /** The block that is the look of its own tag, where a framework puts a component into one: in Angular. */
  host?: string
  empty: boolean
  /** False when it drops a className given from outside. */
  takesClass: boolean
  takesChildren: boolean
  props: Prop[]
  /** What stands in a sample for the data that it cannot do without. */
  stubs?: Record<string, unknown>
  /** It is put together in the project, and only shows what it is told: a sample of it can stand on any page. */
  still?: boolean
  /** A widget that can be made in several ways, `Button.small(…)`. The usual one has no name. */
  ways?: string[]
  /** What a widget is told to do when it is pressed. Without that it looks as if nobody could. */
  off?: string
  /** The block that it starts with and hands all that it is told on to. */
  hands?: string
  /** Those deeper in it that it hands all on to as well. */
  passes?: string[]
  /** What it keeps to itself of all that, by name. */
  takes?: string[]
  /** The block in it that wears the classes given from outside, where the one that it starts with has none. */
  face?: string
  /** A whole page, however many ways lead to it. */
  page?: boolean
  /** Pages of the site are shown in it: it is the root of the site, or a layout. */
  frame?: true
  /** Classes of such sheets that stand in its code outside of any tag, and may come to each of them. */
  byName?: string[]
}

/** Something the insert menu offers: a component alone or a family that works together. `isMadeUp` is for a widget that shows data: the code of a new one has some that are nobody's. */
export type Insertable = { key: string; name: string; system: boolean; uses: number; isMadeUp?: true }

type PhraseAt = { space: string; path: string[]; file: string }
/**
 * A text from the translation files, by language. `at` is its place in the files of each one, and `uses` the number of places where other words will show.
 * `forms` are the words for other numbers, where they differ: `like` is one of those numbers.
 */
export type Phrase = { key: string; uses: number; values: Record<string, string>; at: Record<string, PhraseAt>; forms?: { like: number; value: string; at: PhraseAt }[] }

export type FilePatch = { file: string; patch: string }
/** A picture that comes to the project together with the code. */
export type FilePicture = { file: string; picture: { kept: string; bytes: number } }
/** A picture that nothing asks for any more, now that a lighter one stands in its place. */
export type FileGone = { file: string; gone: true }
/** A file that has neither text nor a picture to show, such as the letters of a font, and how heavy it is. */
export type FileWeight = { file: string; weight: number }

/** A message to Claude and what came of it. */
export type Turn = {
  text: string
  /** Nobody has written it: an app still cannot be made, and Tasweer has said so by itself. */
  isOwn?: boolean
  pictures: string[]
  answer: string
  /** Files that were changed, with the number of lines. */
  files: { file: string; added: number; removed: number }[]
  /** Where the changes are now: among the edits on the page, written to the project, or taken back. */
  place: 'page' | 'files' | 'off' | null
}

/** A talk with Claude about one element. */
export type Task = {
  id: string
  /** Nothing when the talk is about the project itself. */
  element: string | null
  /** Of an app that does not come to its first page. */
  about?: 'start'
  file: string
  line: number
  label: string
  /** The first message. */
  text: string
  /** Variants of one request share a group until one of them is chosen. */
  group?: string | null
  variant?: number
  turns: Turn[]
  /** "review" is a variant that is ready to be looked at. */
  status: 'waiting' | 'running' | 'review' | 'answered' | 'done' | 'failed'
  /** What Claude is doing right now. */
  step: string
  /** Why the last message has no answer. */
  problem: string
}

/** What stands around the element that Claude is told about. */
export type Where = {
  page: string
  width: number
  /** Components from the nearest one to the farthest. */
  within: string[]
  /** Which of the same elements, and of how many. */
  nth?: [number, number]
  /** Others that are selected together with it. */
  also?: { id: string; label: string }[]
  /** The one thing of a list that is meant in it, and where the code has it. */
  thing?: { name: string; file: string; line: number; code: string }
  /** A part of the component that no tag of the code shows: what the person sees it as, and what the page calls it. */
  piece?: { name: string; code: string }
}

export type DataSource = { name?: string; url: string; paths?: string[] }

export type Changes = Record<string, string | null>

/** Where a block goes. The id may stand for a block that code produces: then it is next to all of them. */
export type Place = { before: string } | { after: string } | { into: string; first?: boolean }
export const addressOf = (place: Place) => ("into" in place ? place.into : "before" in place ? place.before : place.after)

/**
 * A place between two pieces of a long text that no tag of the code draws, such as an article in Markdown. A piece is known by the words at its end or beginning, or by the address of its picture,
 * and without one the text begins or ends there. `before` and `after` are read around the place, the nearest first.
 */
export type Seam = { prev?: { words?: string; src?: string }; next?: { words?: string; src?: string }; before: string[]; after: string[] }

/** A picture for the site that the server keeps until an edit puts it somewhere: under the name of its file, and in its own size. One that is `heavy` holds the page back, and `file` is where the project has it already. */
export type Photo = { kept: string; name: string; width: number; height: number; bytes: number; heavy: boolean; file?: string; /** A drawing that may stand in a row of words. */ icon?: true; /** The person has it as code, and not as a file. */ written?: true }
/** What the page would do to a picture at a place: `stretch` it as wide as the others there, or keep it within its place, where it is `fluid`. `side` is how high an icon is in a row of words, or a picture in a row of an app, and `room` how wide one may get there. In a grid of an app it `fills` a cell. */
export type PlaceLook = { stretch?: boolean; fluid?: boolean; side?: number; room?: number; fills?: boolean }
/** A picture that the project has. `now`: the page shows it in the place that another one is looked for. */
export type OwnPicture = { file: string; version: string; bytes: number; now?: true }
/** The picture that another one was cut from, so that its frame shows this part of it: shares of what is cut off, in per cent, on the left and at the top. */
export type Whole = Pick<Photo, 'kept' | 'name' | 'width' | 'height'> & { at: { x: number; y: number } }
/**
 * Which picture of the page is meant: by its address there, and by the elements that it comes through, the nearest first. `sheet`: the styles of the site have put it behind an element.
 * In a list it is told from others by its place in the row, or in several rows, and by the words that stand with it. A drawing of the code has no address, and has `lines`: what they say.
 * One that no tag of the code shows, as in an article, is known by what is read `beside` it, the nearest first.
 */
export type Shown = { src: string; ids: string[]; sheet?: true; nth?: [at: number, of: number][]; words?: string; lines?: string; beside?: { before: string[]; after: string[] } }
/** How a drawing of the code is seen on the page: how large it is, what the styles of the site say of its colours and lines, and whether it takes all the room only because nothing says its size. */
export type Standing = { size: [width: number, height: number]; on: { fill?: string; stroke?: string; strokeWidth?: string }; loose: boolean }
/** What an icon is told about its look: `{ size: 18, variant: "Linear" }`. */
export type IconLook = Record<string, string | number | boolean>
/**
 * Where the code says which icon it is: in a tag, or in a value with these names and `words` around it. `by` is the element that is given the value. `was` is nothing for a drawing that is no icon of a set.
 * `sources` are the sets that the place can have one of, where the server knows that.
 */
export type IconPlace = { file: string; line: number; was: string | null; id?: string; way?: string; by?: string; words: string[]; sources?: string[] }
/** Where the code names it. `about` is what the data around says of itself. With `itself` the code does not say what the file is called, and it can only get another picture under its own name. */
export type PhotoPlace = { file: string; line: number | null; name: string | null; about: string | null; itself?: true }

/** A new block: a plain one, or a widget of those that `Model.ready` names. */
export type Block = 'heading' | 'text' | 'row' | 'column' | (string & {})

/** Where the code says a colour: `way` leads to it from an attribute of the tag `id`, or from a name of the file. */
export type PaintPlace = { file: string; id?: string; way: string[]; was: string }
/** A colour that the code has a name for. `code` or `text` is what to write for it, one without a value is a colour of the site, and one of its `own` is said right there, so it can be another one for everybody. */
export type NamedColor = { name: string; value: string | null; code?: string; text?: string; own?: true }
export type NamedColors = { name: string; file: string; way: string[]; colors: NamedColor[] }
/** A colour that a tag may have. `at` is what a part of the page has it by: its number, or what its data says. It is said once for so many `uses`, or in another file that is `shared` with others. */
export type PaintColor = { places: PaintPlace[]; value: string | null; called?: string; set?: number; at?: string; uses?: number; shared?: true }
/** A value that the code may choose for a setting, and where it stands. `at` is what the code tells the case by, like a status. For `uses` and `shared` see `PaintColor`. */
export type Outcome = PaintPlace & { value: string; at: string[]; uses?: number; shared?: true }
/** A gradient has several colours at once, and `part` tells them apart. */
export type Paint = { name: string; part?: number; colors: PaintColor[] }

/** What a block is wrapped in. A `box` gives one block room and a look of its own, where a row has none. */
export type Around = 'row' | 'column' | 'box'

/** `name` is what the block is called in the list of changes, where it may be gone from the page. */
export type EditInput =
  | { type: 'text'; id: string; index: number; value: string }
  | { type: 'prop'; id: string; name: string; value: string | number | boolean | null }
  | { type: 'move'; id: string; last?: string; place: Place; name: string }
  | { type: 'remove'; id: string; name: string; to?: string }
  | { type: 'duplicate'; id: string; /** The end of a row of neighbours. */ last?: string; name: string }
  /** `ids` are the elements that the words come through, the nearest first. `alone`: only that one gets them, and all others get these back. `aside`: a translation is put right, and the other languages have nothing to follow. */
  | { type: 'locale'; space: string; path: string[]; locale: string; value: string; ids?: string[]; alone?: string; aside?: boolean }
  /** `id` is the block that shows the words. */
  | { type: 'literal'; file: string; index: number; was: string; value: string; id?: string }
  /** A thing of a list of the code. `was` is what the code says of it, and `said` what the page calls it. */
  | { type: 'list'; file: string; path: string; index: number; was: string; act: 'move' | 'copy' | 'remove' | 'set'; to?: number; /** The way to another list that it goes to. */ into?: string; /** What it is told, or null when nothing of this any more. */ key?: string; value?: Setting; said: string; name: string; id?: string }
  /** Another colour where the code says one by itself: a name that it has for it, or a `text`. The same goes for any setting that the code chooses, and then `at` is the case that it is chosen for. `name` is the attribute, `by` the block that shows it, `said` what the new one is called, and `also` are other places with the same colour, like the stops of a gradient. */
  | (PaintPlace & { type: 'paint'; name: string; by: string; said?: string; also?: PaintPlace[]; code?: string; text?: string; at?: string[] })
  | { type: 'wrap'; id: string; last?: string; direction: Around; name: string }
  /** One that cannot do without data comes with all that it is `told`, and with the words that go `inside` of it. */
  | { type: 'insert'; place: Place; componentKey: string; told?: Seen['told']; inside?: string; block?: undefined; from?: undefined }
  | { type: 'insert'; place: Place; block: Block; componentKey?: undefined; from?: undefined }
  | { type: 'insert'; place: Place; icon: { name: string; source: string; props: IconLook }; block?: undefined; componentKey?: undefined; from?: undefined }
  /** Another icon of the set `source`. The old one is known by its name, `was`, and by its own set, `from`, where that is another one. `props` are for the place of a drawing that is no icon of a set. */
  | ({ type: 'icon'; was: string | null; name: string; source: string; from?: string; props?: IconLook } & ({ id: string; way?: string } | { file: string; way: string }))
  /** `look` is what the page does to a picture there: it may `stretch` it, and is `fluid` when it keeps pictures from getting wider than their place. */
  | { type: 'insert'; place: Place; pictures: Photo[]; look?: PlaceLook; block?: undefined; componentKey?: undefined; from?: undefined }
  | { type: 'insert'; seam: Seam; pictures: Photo[]; place?: undefined; look?: undefined; block?: undefined; componentKey?: undefined; from?: undefined }
  /** `index` is what the person has chosen when the code names the picture in several places. */
  | (Shown & Photo & { type: 'picture'; index?: number; whole?: Whole; /** The file that gets it and keeps its name. */ itself?: string; drawn?: undefined })
  /** The picture goes from the text of an article. */
  | (Shown & { type: 'picture'; gone: true; index?: number; itself?: undefined; drawn?: undefined })
  /** A file in the place of a drawing that the code holds itself. */
  | (Pick<Shown, 'ids' | 'lines'> & Photo & { type: 'picture'; drawn: Standing })
  /**
   * `alone`: only the state on the page changes, and the others keep what they had of these classes, which are those from before.
   * `room` is how much an app shows inside and outside of a widget that is told none of it, and `fixed` whether what is around one says how wide and how high it is.
   */
  | { type: 'class'; target: string; picked?: Slot['picked']; changes: Changes; alone?: string; room?: Partial<Record<'p' | 'm', Partial<Record<'t' | 'r' | 'b' | 'l', number>>>>; fixed?: { x: boolean; y: boolean } }
  | { type: 'replace'; id: string; componentKey: string; props: Record<string, string | number | boolean | null> }
  | { type: 'variant'; cva: string; group: string; name: string; classes: string }
  /** Another colour of the whole site, or other corners. `name` is what it is called there, and `also` are other places that say the same. */
  | { type: 'token'; file: string; way: string[]; value: string; name: string; /** The name of the theme, when the site has several. */ theme?: string; also?: { file: string; way: string[] }[] }
  /** Another look for a style of text of a whole app. `name` is what its code calls it, and `also` are other places of the same style, for a theme that has one of its own. */
  | { type: 'style'; file: string; way: string[]; changes: Changes; name: string; /** The name of the theme, when only that one gets it. */ theme?: string; also?: { file: string; way: string[] }[] }
  /** Another font for all words of an app that have this one, which is null for the letters of the phone. Where both are the same, only the files come that the project lacks. */
  | { type: 'font'; was: string | null; value: string }
  /** Another name, description, icon or picture of a link for the whole site. A `photo` that is null leaves it without one, `touch` is the same icon for a phone, and `site` the address of the site. */
  | { type: 'head'; name: 'title' | 'description' | 'linkTitle' | 'linkDescription' | 'lang'; value: string }
  | { type: 'head'; name: 'icon'; photo: Photo; touch?: string }
  | { type: 'head'; name: 'image'; photo?: Photo | null; site?: string }
  /** Another look for a part of a component that no tag of the code shows. `name` is the component and `piece` the part, as the person sees them. */
  | { type: 'piece'; name: string; piece: string; id?: string; changes: Record<string, Wish> }
  /** The same for several blocks of the code at once. Those of a kind that need a class for it get one and the same. */
  | { type: 'pieces'; of: { name: string; piece: ''; id: string; changes: Record<string, Wish> }[] }

/** A place that says how a part of a component looks, or could say it. `px` and `text` are for a name of a theme, which may count in another way than the page does. */
export type Way =
  | { to: 'rule'; file: string; selector: string; at?: string[]; nth?: number; /** The line has to win over an important one. */ isImportant?: true }
  | { to: 'new'; selector: string; /** The conditions that it stands in, where it is not for all screens. */ at?: string[]; /** The rule that it goes behind: the last one with these words, or the one that `behind` tells. */ after?: string; behind?: { at: string[]; nth: number }; /** In the same layer as that one. */ isInside?: true; /** Or the one that it goes right before, which is to win over it. */ before?: string; file?: string; /** Which sheet of that file, where it has several. */ sheet?: number; isImportant?: true; /** What a rule in the same words says of it is kept for the time when this one is gone. */ isBeside?: boolean }
  | { to: 'library'; component: string; token: string; px?: number; text?: string | number }
  /** A rule for a block of the code alone. It gets a class for that, and the sign `&` in the selector stands for this class. */
  | { to: 'own'; selector: string; at?: string[]; after?: string; behind?: { at: string[]; nth: number }; isInside?: true; file: string; sheet?: number; /** Words that it cannot go by, as other styles of the page have rules about them. True where some of those cannot be read. */ busy?: string[] | true; isImportant?: true }
  /** The tag of the block itself: `style="gap: 8px"`. */
  | { to: 'style' }
/** What a property is to be: `css` has the lines for it, `util` is the class that means the same, and `color` a colour of the site that goes into the lines. The first of the places that has words for it gets it. */
export type Wish = { css: Record<string, string | null>; util?: string | null; color?: string; /** It is about the left or the right of a text that goes from the right to the left. */ isTurned?: true; ways: Way[] }

/** A rule in a stylesheet of the project. `nth` tells rules with the same selector apart, and `applies` are the classes that it takes from Tailwind. */
export type SheetRule = { file: string; /** Which one of them in this file, where that has several. */ sheet?: number; /** Its classes are names for the code alone, in styles that a component of Vue has in its own file. */ isByName?: true; line: number; selector: string; at: string[]; /** Those conditions and the layers, from the outside in, where it is in any layer. */ around?: string[]; nth: number; says: [name: string, value: string, important?: true][]; applies: string }
/** The theme of a library of components. `global` are its names for all of them, and `said` is what the project says there, with the name of a colour of the site where it goes by those. */
export type Library = { name: string; global: string[]; components: Record<string, string[]>; file: string | null; said: { /** Empty for all of them. */ component: string; token: string; text: string; color?: string; px?: number }[] }
/** Which sheet of a component the rules about its own blocks go to, where there is one, or a place for one. */
export type Room = { sheet: number; /** Its rules are for all of the site. */ isOpen?: true; /** Its classes are names for the code alone. */ isByName?: true } | { isNone: true }
/**
 * `homes` are the stylesheets for all of the site, the main one first: a new rule goes into one of them. `held` tells who has a sheet, by its name: components, by their keys
 * or their files, and `""` for all of the site. `card.ts?1` is the second sheet in the file of a class. `takes` is the other way round, with those alone that a file names itself,
 * and `rooms` tells where in the file of a component the rules about its own blocks go: one that is not in there gets its first styles with them.
 */
export type Sheets = { rules: SheetRule[]; library: Library | null; homes?: string[]; held?: Record<string, string[]>; takes?: Record<string, string[]>; parts?: Record<string, string[]>; rooms?: Record<string, Room>; /** The page is told by the server which file each of its rules is from. */ isSigned?: boolean }

/** Edits the server makes itself: a block that was copied, or came from another file as one of a pair, and code written by Claude. */
type ServerEdit =
  /** `of` is the block that it is a copy of. Without it the block itself has come from there. */
  | { type: 'insert'; place: Place; from: string; of?: string; name: string; block?: undefined; componentKey?: undefined }
  /** `like` is the edit that it stands for since the code around it has become another one, and `joint` what the changes of others have needed to fit in. */
  | { type: 'patch'; name: string; created?: boolean; literal?: { was: string; value: string }; like?: Edit; joint?: boolean }
  | { type: 'asset'; kept: string; name?: string }
  /** Names of a file that a block in another one needs from now on. */
  | { type: 'share'; names: string[]; name: string }
  /** A component `as` like the one of that `name`, for places that are to look different. With each of those goes a `swap`. */
  | { type: 'twin'; name: string; as: string; out?: boolean }
  | { type: 'swap'; id: string; name: string; component: string; importPath: string | null }
  /** A place gives its `component` the class `name`, and the components that have taken none until now take it. */
  | { type: 'wear'; id: string; name: string; component: string }
  | { type: 'lend'; name: string; but?: string[]; holds?: string[] }
  | { type: 'phrase'; id: string; was: string; value: string }
  /** `value` is the address of the picture on the site. */
  | { type: 'head'; name: 'icon' | 'image'; value: string; site?: string }
  /** What has become of another look for a part of a component: lines of a rule, or a name of the theme. With `made` the rule is a new one, and `had` is all that the code says in it. */
  | { type: 'rule'; name: string; piece: string; id?: string; file: string; selector: string; at: string[]; nth: number; made?: true; had?: string | null; after?: string; behind?: { at: string[]; nth: number }; isInside?: true; changes: Record<string, Pick<Wish, 'css' | 'util' | 'isTurned'>> }
  | { type: 'library'; name: string; piece: string; id?: string; key: string; file: string; component: string; token: string; value: string | null; css: Record<string, string | null>; util: string | null }
  /** The same for a block whose own tag says it. */
  | { type: 'inline'; id: string; name: string; piece: string; changes: Record<string, Pick<Wish, 'css' | 'util' | 'isTurned'>> }
  /** A block has got a class, so that a rule can be about it alone. */
  | { type: 'dub'; id: string; name: string; sheet: string; nth?: number; from?: string }

/** `stale`: it changes nothing now. Of those `present` ones are in the code already, and `waits` is set where the person can say what to do with it. `quiet`: it only comes along with another of its pair. `page` is where it was made, `was` holds the classes before an edit of classes, `left` the languages that still say what the phrase said before, `from` the words that a translation was made from, and `picture` the files of pictures that it shows. */
export type Edit = (EditInput | ServerEdit) & { uid: string; /** Counts its later changes. */ v?: number; file: string; stale: boolean; present?: boolean; waits?: boolean; pair?: string; quiet?: boolean; page?: string; was?: string; left?: string[]; from?: string; picture?: { file?: string; files?: string[]; /** The address on the page of the one that was there. */ src?: string; /** What a drawing was called that is code now. */ name?: string; light?: boolean; whole?: Whole; /** Nothing but the part that is seen has changed. */ moved?: boolean; gone?: boolean } }

/** Speech to text on this computer. `loaded` is set while its model is being downloaded. */
export type Speech = { ready: boolean; size: number; loaded: number | null; error?: string }

/** Where a value of the skin is written: the names that lead to it there, and what stands there. */
export type SkinPlace = { file: string; way: string[]; value: string }
/**
 * A colour of the site in one of its themes: the CSS of it, or only the numbers. `of` is the name of the colour in the palette that it points at, and `was` is what it was before the edits.
 * One that Flutter makes itself `isMade`: only the page tells what it is, and `at` is where another one would be written. Where the app says one instead, `free` is the place of that.
 */
export type SkinValue = { color: string; of?: string; was?: string; isMade?: boolean; free?: Pick<SkinPlace, 'file' | 'way'>; at: SkinPlace[] }
/** `prop` is the custom property that the page has it from, and `within` the function that takes its numbers there. Its values go by the theme. One that `isConst` is a name that the code of an app has for a colour, and its theme may go by that. */
export type SkinColor = { name: string; prop: string; within: string | null; values: Record<string, SkinValue>; isConst?: boolean }
/** A style of text of an app in one of its themes. `classes` are what its code says, and one that `isMade` it says nothing of: then it is as Flutter has it. `of` is the constant that it goes by, and `at` is where a change is written. */
export type StyleValue = Pick<Slot, 'classes' | 'units'> & { can: string[]; busy: string[]; of?: string; isMade?: boolean; at: Pick<SkinPlace, 'file' | 'way'>[] }
/** A style of text of a whole app: one of those that Flutter has for a theme, `titleLarge`, or one that the code has a name for. */
export type SkinStyle = { name: string; values: Record<string, StyleValue>; isConst?: boolean }
/** How round some corners of an app are in one of its themes. `classes` is what its code says. One that `isMade` it says nothing of, and `usual` is how round Flutter makes them. One that `isMixed` says different things in different places. */
export type ShapeValue = Pick<Slot, 'classes'> & { can: string[]; busy: string[]; of?: string; usual?: string; isMade?: boolean; isMixed?: boolean; at: Pick<SkinPlace, 'file' | 'way'>[] }
/** Corners of a whole app: those that a part of its theme is for, `cardTheme`, all of its `buttons`, or a size that the code has a name for. `tags` are the widgets that have them, unless they say something else themselves. Buttons are of several kinds, and those are the `parts` of them all: `filledButtonTheme`. */
export type SkinShape = { name: string; tags?: string[]; values: Record<string, ShapeValue>; isConst?: boolean; parts?: SkinShape[] }
/**
 * A font that words of an app have. The one without a name is what a phone has itself, and those that are the `isMain` ones have all words that nobody has chosen another font for. `library` is where the code takes it from, and one that
 * `isLacking` is only named in the code, without any file of it: `isKnown` when Google has those. `bytes` is how heavy its files are, where that is much.
 */
export type SkinFont = { name: string | null; isMain: boolean; library?: string; isLacking?: boolean; isKnown?: boolean; bytes?: number }
/** With serifs or without them, by hand, for code, or only for titles. */
export type FontKind = 's' | 'e' | 'h' | 'm' | 'd'
/** `lacks` are the scripts that the app writes with and the font has no letters for: `Cyrl`. */
export type FontFound = { name: string; kind: FontKind | null; lacks: string[] }
/** The colours of the whole site, and how round its corners are. Those in `raw` are the ones that the others point at. Only an app has `fonts`, `styles` and `shapes`. */
export type Skin = {
  themes: { id: string; name: string }[]
  colors: SkinColor[]
  fonts?: SkinFont[]
  styles?: SkinStyle[]
  shapes?: SkinShape[]
  raw: (SkinPlace & { name: string; was?: string })[]
  corners: (SkinPlace & { name: string; prop: string | null; theme: string; was?: string })[]
}

/** A picture that stands for the site outside of its pages. `file` is null for one from elsewhere. */
export type AboutPicture = { address: string } & (OwnPicture | { file: null })
/** What the site says of itself in a tab of the browser and in a link. A link has words of its own only when they are other ones, `site` is its address if anything tells it, and those in `fixed` its build works out. */
export type About = {
  title: string
  description: string
  /** The language that its code says it is in. */
  lang: string
  /** Which of them are left from the beginning, and nobody has meant them. */
  spare: string[]
  link: { title: string | null; description: string | null }
  icon: AboutPicture | null
  /** `whole`: a message can find it. */
  image: (AboutPicture & { whole: boolean }) | null
  site: string | null
  /** There is an icon for phones too. */
  phone: boolean
  fixed: ('title' | 'description' | 'icon' | 'image')[]
}

export type Git = {
  repo: boolean
  branch: string | null
  /** The branch on the server that this one follows. */
  upstream: string | null
  ahead: number
  behind: number
  /** How many changes there are in what it is behind by: a request that was merged is one, however many commits it has. */
  fresh: number
  /** The branch of the server that this one is for, when it is somebody's task, and how many changes of that one it does not have yet. The task is `over` when all of it is there. */
  base: { name: string; fresh: number; over: boolean } | null
  /** Something that was begun in the folder past Tasweer, in a terminal or a code editor, and has not been finished. An update can be finished `here`, and `from` is the branch that it brings when that is another one. */
  stuck: { here: boolean; from: string | null } | null
  /** Asking the server right now. */
  checking: boolean
  /** The server could not be asked: why, in plain words when they are known, and what git has said to that. */
  failed: { why: string; said: string } | null
  /** The new version needs other packages than those installed. */
  dependencies: boolean
  /** The repository has a server, so edits can be sent to others. */
  server: boolean
  /** The last update can be taken back. */
  back: boolean
}

export type Side = 'mine' | 'theirs' | 'both'
/** A block that a version is made of, by its tag and its first words. What stands in a list of the code has no tag, and only a widget of Flutter tells whether others are in it. */
export type VersionBlock = { tag: string; text: string; hasElements?: boolean }
/** One version of a thing: `said` when it is words or a plain value, `blocks` that it is made of, and its code. */
export type Version = { said?: string | number | boolean; blocks?: VersionBlock[]; /** The icon of a set that it has there. */ icon?: { source: string; name: string }; code: string }
/** A thing that two sides have changed, each in its own way. A version is null where there is nothing. */
export type Dispute = {
  /** The same for as long as the two versions differ. */
  key: string
  kind: 'text' | 'value' | 'class' | 'tag' | 'code' | 'order' | 'gone' | 'added' | 'lines' | 'file'
  /** From the top of the repository. */
  file: string
  line: number | null
  /** What stays, for now. */
  side: Side
  /** Who has removed it. */
  by?: 'mine' | 'theirs'
  /** The page cannot show the choice yet. */
  unseen?: boolean
  /** The block on the page that it is about, or `near`, the closest one around it, while it is not there itself. */
  id: string | null
  near?: string
  /** Names of attributes and properties on the way to it. */
  way?: string[]
  /** What the thing of a list is called that it is a part of. */
  thing?: string
  /** Both versions of the file can be looked at. */
  picture?: boolean
  phrase?: { key: string; locale: string }
  /** Classes by property, only those that differ. */
  changes?: Record<'base' | 'mine' | 'theirs', Changes>
  base: Version | null
  mine: Version | null
  theirs: Version | null
  /** Who has made the other version, without a name when it was the person, and what for. Null when nobody knows. */
  who: { name: string | null; at: string; title: string | null } | null
}
/** What the person has to choose before the branch is brought up to date, or before edits that wait find their places. `from`: it gets what is new in that branch, and not in its own one on the server. */
export type Choice = { about: 'update' | 'edits'; from: string | null; disputes: Dispute[] }
/** `remote` is set for a branch that is not on this computer yet. */
export type Branch = { name: string; remote: string | null }
/** What somebody has done on the server. The person who works here has no name. */
export type Change = { id: string; title: string; name: string | null; at: string }

/** Steps of the design system by kind. A number is pixels, or a number without a unit. */
export type Theme = { /** Every number is a step of spacing. */ any: boolean; /** There are classes for screens up to a width: `max-sm:p-4`. */ max: boolean; /** One class says how wide and how high: `size-4`. */ pair: boolean; /** A class that wins over all others is `mb-0!`, and not `!mb-0`. */ signLast?: boolean; /** The site has Tailwind at all. */ on: boolean; /** So many pixels are one `rem` on the page, where it is not 16. */ rem?: number; /** Nothing on the site makes styles out of classes, so they are not what its look is changed by. */ mute?: boolean; /** A look has nothing but numbers and words: no shares of the block around, no `auto`, and no other look for another screen. */ plain?: boolean; /** Styles of text that have a name, with their sizes, or how they look where only the page knows it. */ typo?: Record<string, number | string>; /** What some of the sizes that have a name are counted in, when that is not pixels. */ units?: Record<string, string>; /** The same for all sizes without a name: a theme for one property of one element has it. */ unit?: string; /** What they are counted in there when they are no shares of the screen. */ usual?: string; /** The side of the screen that a share there is meant of. */ share?: "vw" | "vh" } & Record<'spacing' | 'text' | 'radius' | 'leading' | 'tracking' | 'weight' | 'maxW' | 'shadow' | 'font' | 'screens', Record<string, number | string>>

/** What an edit does, and to what. `mark` is the language of words. */
export type Told = { text: string; mark?: string; about: string }

export type Model = {
  /** The kind of the project, from packages/tasweer/src/platforms. */
  platform: string
  /** The page does not know its icons from the inside, and the server draws them. */
  drawsIcons: boolean
  /** An app that people have on their phones. It is shown as wide as one, until the person chooses another screen. */
  onPhone?: boolean
  elements: Record<string, ElementInfo>
  components: Record<string, ComponentInfo>
  insertable: Insertable[]
  tasks: Task[]
  delivery: Delivery | null
  /** Claude is busy with the words of other languages, or could not do it the last time. */
  translation: { busy: boolean; problem: string }
  data: { url: string | null; writes: boolean; sources: DataSource[] }
  /** Shortcuts the person has changed. */
  keys: Record<string, string>
  speech: Speech | null
  project: ProjectInfo
  session: string | null
  sessions: Session[]
  /** Colours written past the tokens. */
  strays: { id: string; classes: string[] }[]
  custom: { id: string; component: string }[]
  broken: { file: string; message: string }[]
  colors: string[]
  /** The CSS behind each colour token. */
  colorValues: Record<string, string>
  skin: Skin
  /** Null for a site without a page of its own to say it on. */
  about: About | null
  theme: Theme
  /** The sets that the project takes its icons from, the one that is used most first. */
  icons: string[]
  /** The widgets of Flutter that an app can get, by the names of their classes. */
  ready?: string[]
  /** What the last edit put on the page. */
  select?: string | null
  /** The condition that a pasted block was shown on, when nobody knows in its new place what it asks about. */
  left?: string | null
  /** A pasted block shows what the page showed of it when it was copied: its data are not known in its new place. */
  isStill?: boolean
  /** One place has got a look of its own. That of the component `key`, or of a library where that is null, is changed from now on, and only for places with the class `mark` where there is one. */
  alone?: { key: string | null; mark?: string; /** For each block of a component that was copied which one it is in the copy. */ born?: Record<string, string>; /** A component around it that is the same everywhere. */ by?: string } | null
  /** The last edit has changed several places at once. `was` is what a phrase said, or null when one place cannot be told from the others. */
  shared?: { uses: number; was: string | null } | null
  edits: Edit[]
  showOriginal: boolean
  canUndo: boolean
  canRedo: boolean
  git: Git
  /** Files that kept the branch from being updated or changed. */
  clash?: string[]
  /** Both sides have changed the same things, and the page shows what is chosen so far. */
  choice: Choice | null
  /** Files written since the last commit, and the edits that are in them, in words. */
  written: string[]
  told: ({ uid: string; file: string } & Told)[]
  applied?: string[]
  commit?: string
  /** Set when the commit went to the session branch. */
  branch?: string
  commitError?: string
  /** The variant that was chosen. */
  kept?: string | null
}

export type CommitTarget = 'session' | 'current'

export type Diff = { files: (FilePatch | FilePicture | FileGone | FileWeight)[]; dirty: string[] }

type Delta = { number: number; base: number; gone: string[]; files: Record<string, Model['elements']>; components: Model['components'] }

/** The last whole model. Parts that did not change stay the same objects. */
const held = { number: 0, files: {} as Delta['files'], components: {} as Model['components'] }

function unpack({ delta, ...rest }: Omit<Model, 'elements' | 'components'> & { delta: Delta }): Model | null {
  if (delta.base && delta.base !== held.number) return null
  const files = { ...(delta.base ? held.files : {}), ...delta.files }
  const components = { ...(delta.base ? held.components : {}), ...delta.components }
  for (const name of delta.gone) {
    const at = name.indexOf(' ')
    delete (name.startsWith('files') ? files : components)[name.slice(at + 1)]
  }
  Object.assign(held, { number: delta.number, files, components })
  knowSteps(rest.theme)
  return { ...rest, elements: Object.assign({}, ...Object.values(files)), components }
}

const SILENT = "Сервер проекта не отвечает. Возможно, он ещё запускается или остановился."

/** How long the server may be away: it starts anew when a file that its settings are made of has been written. */
const AWAY = 8000

/**
 * A browser has six lines to one server, and some of them stay open for news. An app that gets new code asks for it over the same lines, and an edit waits until
 * the app has it. So what waits for the server anyway leaves the others free. Two are enough to keep it busy without a pause.
 */
const inTurn = turns(2)

async function ask(name: string, init: RequestInit) {
  let since = 0
  const send = () => {
    since ||= Date.now()
    return fetch(API + name, init).catch(() => null)
  }
  do {
    const res = await (AT_ONCE.has(name) ? send() : inTurn(send))
    if (res && (res.status < 502 || res.status > 504)) return res
    await new Promise((done) => setTimeout(done, 250))
  } while (Date.now() - since < AWAY)
  throw new Error(SILENT)
}

async function call<T>(name: string, body?: object): Promise<T> {
  // Asked once more, a change goes by the same number, so it is not made twice.
  const headers = { 'x-tasweer-have': String(held.number), ...(body && { 'content-type': 'application/json', 'x-tasweer-id': `${Date.now()} ${Math.random()}` }) }
  const res = await ask(name, { headers, ...(body && { method: 'POST', body: JSON.stringify(body) }) })
  const data = await res.json().catch(() => ({ error: `Сервер ответил ${res.status}` }))
  if (!res.ok || data.error) throw new Error(data.error)
  if (!data.delta) return data
  const model = unpack(data)
  if (model) return model as T
  // Answers came out of order: ask for everything, but keep what only this answer knows.
  held.number = 0
  const { delta: _, ...own } = data
  return { ...own, ...(await call<Model>('model')) } as T
}

/** Keeps blocks on the server as they are now, to be pasted under this name. */
export const copyBlocks = (ids: string[], clip: string, seen: SeenBlock[]) => call<object>('copy', { ids, clip, seen })
/** Why the drafts would not take this, or null when they would. `clip` is what was copied before, or the blocks as they are now, with what the page shows of them. */
export const findRefusal = (query: { edit: EditInput[] } | { place: Place; clip: string } | { place: Place; clip: string[]; seen: SeenBlock[] }) => call<{ why: string | null }>('fits', query).then(({ why }) => why)
export const lookAtGit = () => call<{ branches: Branch[] }>('git-look', {})
/** What an update would bring, the newest first: from the branch itself, or from another one. */
export const getNews = (from?: string) => call<{ changes: Change[] }>('git-news', { from })
export const getModel = () => call<Model>('model')
export const getDiff = () => call<Diff>('diff')
/** What the stylesheets and the theme of the project say now, with the edits. */
export const getSheets = () => call<Sheets>('sheets', {})
export const getProjects = () => call<{ projects: OtherProject[] }>('projects')
/** `keys` are what the code around the words asks for, `files` is where that code is, and `page` holds words from all over the page: they tell which language it speaks. */
export const findPhrases = (query: { keys: string[]; texts: string[]; files: string[]; page: string[]; ids: string[] }) => call<{ locale: string | null; phrases: Phrase[] }>('phrases', query)
/** A string of the code: `name` is the property or attribute it belongs to, and `was` what it says where the page shows that in other letters, `title.toUpperCase()`. */
export type Literal = { file: string; line: number; name: string | null; index: number; was?: string }
/** Where the code keeps words that a page shows. */
/** `prose`: the words are a piece of a long text, and only by chance the same as others in the code. */
export const findWords = (query: { text: string; keys: string[]; files: string[]; page: string[]; prose?: boolean; before?: string[]; after?: string[] }) => call<{ locale: string | null; phrases: Phrase[]; literals: Literal[]; joined?: boolean }>('words', query)
/**
 * A list of the code. `items` tells which of its things each one on the page is, or -1, and `ordered` is false when the page sorts them by itself.
 * One that is `named` has only its name in the list: what it is the code says somewhere else. `words` is the edit that calls it something else.
 */
export type ThingList = { group: number; file: string; path: string; index: number; ordered: boolean; items: number[]; /** What each of them can be told. */ settings?: Prop[]; things: ListThing[] }
export type Setting = string | number | boolean | null
/** `props` is what it is told in plain values, and `codes` what other code decides there. */
type ListThing = { name: string; was: string; line: number; named?: true; props?: Record<string, string | number | boolean>; codes?: string[]; words?: { type: 'locale'; space: string; path: string[]; locale: string } | { type: 'literal'; file: string; index: number; was: string } }
/** Lists behind what stands side by side around a place, the closest first: `items` holds the words of each thing, and `at` tells which one the place is in, or null when any will do. */
/** `beside`: only those are looked for that the things of this list may go to as well. */
export const findLists = (query: { groups: { items: string[][]; at: number | null }[]; files: string[]; page: string[]; beside?: { file: string; path: string } }) => call<{ lists: ThingList[] }>('lists', query)
/** Fonts that may take the place of one of an app: those that it has files of, and those of Google. The first ones have all the letters that it needs, and are used most. */
export const findFonts = (query: { of: string | null }) => call<{ own: FontFound[]; google: FontFound[] }>('fonts', query)
/** Gets the files of a font, so that the edit that needs them does not keep all others waiting. */
export const keepFont = (name: string) => call<object>('font-keep', { name })
/** Colours that the code gives to a tag by themselves and not in classes, and the names that may stand in their place. */
export const findPaints = (query: { id: string }) => call<{ paints: Paint[]; sets: NamedColors[] }>('paints', query)
/** What settings of a block may come to that the code chooses for it by what the data says. */
export const findOutcomes = (query: { id: string; names: string[] }) => call<{ outcomes: Record<string, Outcome[]> }>('outcomes', query)
/** A press that does nothing else but open something: the handler of a block, with what it has to be told. One that is `given` something is told what has been pressed, a row of a table. */
export type Opener = { id: string; name: string; args?: unknown[]; given?: true }
/** What brings a block to the page that is not there, among what is `seen` on it. One that is not `closed` waits for data and not for a press. */
export const findOpeners = (query: { id: string; seen: string[] }) => call<{ openers: Opener[]; closed: boolean }>('openers', query)
/**
 * What something has to be like, by its type. All things of a `list` and a `set` are of one shape, a `row` has its own for each place and a `thing` for each name,
 * and `call` is a function that gives one back. `one` is a certain value, `words` a function that has the words for a phrase, `block` whatever can be drawn, and
 * `drawing` what draws an icon. Whoever uses the component gives names to a `pick`, one out of several, and to all that is in a `record`: a call that `reads` takes
 * something out of one. Nothing is known of an `other`, but that something has to be there.
 */
export type Shape =
  | { is: 'text' | 'number' | 'flag' | 'date' | 'words' | 'block' | 'drawing' | 'map' | 'pick' | 'other' }
  | { is: 'one'; value: string | number | boolean | null }
  | { is: 'list' | 'set'; of: Shape | null }
  | { is: 'call'; of: Shape | null; reads?: boolean }
  | { is: 'record'; of: Shapes }
  | { is: 'row'; of: (Shape | null)[] }
  | { is: 'thing'; of: Shapes }
export type Shapes = Record<string, Shape & { optional?: boolean }>
/** What components can be told, by the types of their props, or null for one whose types say nothing of that. `parts` are those that are nothing without the whole: an item of a menu. */
export const findShapes = (keys: string[]) => call<{ shapes: Record<string, Shapes | null>; parts: string[] }>('shapes', { keys })
/**
 * Has an app make some looks of one of its components. `number` is that of the code which has them, `lacks` are those that nothing could be made up for, and those that are the `same` look like the first one.
 * Without a number there are none, and without a key nobody wants any more of them.
 */
export const makeSamples = (asked: { key: string | null; cells?: { id: string; props: Record<string, unknown>; way?: string }[]; id?: string | null }) => call<{ number: number | null; lacks?: string[]; same?: string[] }>('samples', asked)
/** Addresses that the site's router knows: "/tenants/:id" among them. With a file, only of the pages that it is seen on, the closest first, and `all` of them beside. */
export const getPages = (file?: string) => call<{ pages: string[]; all: string[] }>('pages', { file })
/** Where the code of the site says something. The pages closest to that place come first, and `ids` are the blocks that say it. */
export type Hit = { text: string; pages: string[]; files: string[]; ids: string[] }
export const searchSite = (query: { text: string; page: string[] }) => call<{ found: Hit[] }>('search', query)
export const openProject = (folder: string) => call<{ url: string }>('project-open', { folder })
export const forgetProject = (root: string) => call<{ projects: OtherProject[] }>('project-forget', { root })
export const getSpeech = () => call<{ speech: Speech }>('speech-get', {})
export const speechToText = (audio: string, words: string[]) => call<{ text: string }>('speech-text', { audio, words })
export const post = (name: string, body: object = {}) => call<Model>(name, body)
/** The code behind one of Claude's answers. */
export const getCode = (id: string, turn: number) => call<{ files: (FilePatch | FilePicture)[] }>('task-code', { id, turn })
/** What a check has printed. */
export const getLog = (id: string) => call<{ log: string }>('send-log', { id })
/** What Claude does and says at the moment, or a check prints, many times a second. */
export type TalkNews = { id: string; step: string; words?: string }
type Listeners = {
  onChange(): void
  onInterface(): void
  onBlocked(request: { method: string; path: string }): void
  onSpeech(speech: Speech): void
  onTalk(news: TalkNews): void
}
export const watch = ({ onChange, onInterface, onBlocked, onSpeech, onTalk }: Listeners) => {
  const events = new EventSource(`${API}events`)
  let isBack = false
  events.onopen = () => {
    if (isBack) {
      // Nobody has told what happened while the line was down.
      onChange()
      window.dispatchEvent(new Event(RETURNED))
    }
    isBack = true
  }
  events.onmessage = onChange
  events.addEventListener('interface', onInterface)
  events.addEventListener('blocked', (e) => onBlocked(JSON.parse(e.data)))
  events.addEventListener('speech', (e) => onSpeech(JSON.parse(e.data)))
  events.addEventListener('talk', (e) => onTalk(JSON.parse(e.data)))
  return () => events.close()
}

/** Where the page finds a picture shown to Claude. */
export const pictureUrl = (name: string) => `${API}picture/${name}`
/** One of two pictures that the person is choosing between. */
export const versionUrl = (key: string, side: 'mine' | 'theirs') => `${API}version/${key}/${side}`
/** Gives the server a picture for the site, in base64. It comes back in a kind that browsers show. */
export const keepPicture = (data: string) => call<Pick<Photo, 'kept' | 'bytes' | 'heavy' | 'icon'>>('picture-keep', { data })
/** A picture of another site, from the first of the addresses that gives it. */
export const fetchPicture = (away: Away) => call<{ name: string; type: string; data: string }>('picture-from', { ...away, agent: navigator.userAgent })
/** Where the page finds it. */
export const keptUrl = (kept: string) => `${API}kept/${kept}`
/** The pictures that the project has, the likeliest first. `src` is the address of the one that is to be replaced. */
export const listPictures = (over?: { src?: string; lines?: string; /** Drawings go first. */ drawn?: boolean } | null) => call<{ pictures: OwnPicture[] }>('picture-list', over?.lines === undefined ? { src: over?.src, drawn: over?.drawn } : { drawn: true })
/** Where the page finds one of them. */
export const ownUrl = ({ file, version }: OwnPicture) => `${API}own/${file.split('/').map(encodeURIComponent).join('/')}?v=${version}`
const asked = ({ src, ids, sheet, nth, words, beside }: Shown) => ({ src, ids, sheet, nth, words, beside })
/** Where the code says which picture this is, or why another one cannot take its place. */
export const findPicture = (one: Shown) => call<{ why: string | null; places: PhotoPlace[] }>('image', one.lines === undefined ? asked(one) : { ids: one.ids, lines: one.lines, drawn: true })
/** Which of these pictures the code names by all of their address. */
export const findNamed = (all: Shown[]) => call<{ named: boolean[] }>('picture-named', { all: all.map(asked) }).then(({ named }) => named)
/** Why this file cannot take the place of a drawing, if it cannot. */
export const fitDrawing = ({ type: _, ...edit }: EditInput & { type: 'picture' }) => call<{ why: string | null }>('image', edit)

/** Where the code says which icon this is. `said` are the words that stand with it on the page and in its data. */
export const findIcon = (asked: { ids: string[]; source: string; names: string[]; said: string[] }) => call<{ places: IconPlace[] }>('icon', asked)
/** A set of icons that the server draws, by all the names of each of them. */
export const openIcons = (source: string) => call<{ all: string[][] | null; used?: string[] }>('icon-set', { source })
export const drawIcons = (source: string, names: string[], look: IconLook) => call<{ drawn: (string | null)[] | null }>('icon-draw', { source, names, look })
/** What a drawing of the page is, in each of the sets that have it. `makers` are the components that it has come through, the nearest first, by what they call themselves and with what they were told. `id` is the place of the tag in the code. */
export const whichIcon = (asked: { sources: string[]; svg: string; makers: { called: string[]; look: IconLook; id?: string }[] }) => call<{ made: { source: string; names: string[]; look: IconLook }[] }>('icon-made', asked)

/** That of a picture from elsewhere is unknown, and it has no file. `heavy` is only one that a lighter one can take the place of, and with `itself` that one has to be called the same. */
export type Weight = { bytes: number | null; file?: string; heavy: boolean; itself?: boolean; /** Several pictures in one file, shown one after another. */ moves?: boolean }
export const weighPictures = (all: string[]) =>
  call<{ weights: Weight[] }>('picture-weigh', { all }).then(({ weights }) => {
    for (const [i, { file }] of weights.entries()) if (file) pictureFiles.set(all[i], file)
    return weights
  })
/** The files of the project behind addresses of its pictures, as far as the server has been asked. A framework may give them others than their own. */
export const pictureFiles = new Map<string, string>()

/** Opens the line in the developer's own editor (built into Vite). */
export const openInEditor = (file: string, line: number) =>
  void fetch(`${SITE}__open-in-editor?file=${encodeURIComponent(`${file}:${line}`)}`)
