// An app of Flutter paints on one canvas. Its page in Tasweer has an element for each widget of the project, out of sight: in the same place, with the same
// words and look. What keeps them there is packages/tasweer/src/flutter/app/mirror.js.

import type { ElementInfo, Model } from './api'

export const isFlutter = ({ platform }: Pick<Model, 'platform'>) => platform === 'flutter'
/** A page of the editor has one project, and says from the start of which kind that is. */
export const isApp = globalThis.document?.documentElement?.dataset.platform === 'flutter'
/** The address by which the page asks for a file of the project. All those of an app are in one folder there. */
export const fileUrl = (file: string) => `${isApp ? '/assets' : ''}/${file}`

/** An element that stands for something on the canvas, and the widgets that it is, the outer ones first. */
type Stand = Element & { tasweer?: string[] }

/** All colours that an app has painted its page with, and the fonts of the words there. Bars and switches of Flutter itself have no element of their own. */
export type Seen = { grounds: string[]; inks: string[]; lines: string[]; fonts: string[] }

type Mirror = {
  /** Shows another page of the app, as if its address had been written by hand. */
  go(path: string): void
  /** Lays a paragraph over the canvas, for its words to be written there, and the canvas shows each letter at once. What it returns ends that. */
  lift(dom: Element): (isSaved: boolean) => void
  /** A picture of what the app has painted in the place of an element, to stand right over it. */
  photo(dom: Element): HTMLCanvasElement
  /** Shows the app in its dark theme, or in its light one, also when its `themeMode` says another. Null leaves it to the app. One that gives only the theme it has chosen stays as it is. */
  dark(is: boolean | null): void
  readonly isDark: boolean | null
  seen: Seen
  /** What the app shows a block with. Null where it cannot say that, or where that is too much for the code of a page. */
  told(dom: Element, id: string): SeenWidget | null
  /** Closes the menu that is open, when what has been pressed is not in it. */
  leave(dom: Element | null, at: { x: number; y: number }): void
  /** Why the page does not show the code as it is, or what has failed in it. */
  problem: string | null
  /** The app cannot be made with the code as it is now, so the page still shows the one before. No edit does that: one that would is refused. */
  unbuilt: Condition['unbuilt']
  /** How the app gets to its first page. Null once it is there, or while the last one before a new start is still to be seen. */
  start: Start | null
  /** A window over the page was opened before the last edit of what is in it, and cannot show it. It can be opened again, or only be closed. */
  behind: Behind | null
  reopen(): void
  /** Has the app show samples of a component over its page, or its page again. */
  sample(spec: SampleSpec | null): void
  /** What has come of them, as soon as all are there: those that lack something, and those of which nothing is seen. */
  readonly samples: { version: number; lacks: string[]; blanks: string[] } | null
}
/** `number` is that of the code which has them, `paper` what they are to stand on, and `width` is how wide the component is where it stands. */
export type SampleSpec = { number: number; rows: { title: string; cells: { id: string; label: string; look: string }[] }[]; paper: number | null; width: number | null }
/** A widget as it is drawn: all that it `has` been told, by the names of its own fields, and what the functions among that have `built`. The editor only hands it on, see packages/tasweer/src/dart/spell.js. */
export type SeenWidget = { is: 'widget'; id: string | null; of: string; has: Record<string, unknown>; built?: SeenWidget[] }
export type Behind = 'opens' | 'closes'
/**
 * An app `comes`, or it has `failed` before its first page over the `problem`, or it only `waits` for what does not come. One that is `unbuilt` could not be made with the code that is there, and it `builds` when
 * that is being tried once more. `files` are the places of the project that have led to the problem, and `said` is what the app has written down so far. One that `hasPast` has been open here before and has kept
 * something, and may stumble over that. Of a problem that `isLack` only the person can be rid: a package is missing, or a file.
 */
export type Start = { state: 'comes' | 'builds' | 'failed' | 'waits' | 'unbuilt'; problem: string | null; isLack?: boolean; files: string[]; said: string[]; hasPast?: boolean }
/** How an app gets to its page, as long as it is on its way there. */
export type Wait = 'comes' | 'builds'
export const comingOf = (mirror: Mirror | null): Wait | null => {
  const state = mirror?.start?.state
  return state === 'comes' || state === 'builds' ? state : null
}
/** How an app is, beside its page. One that is `unbuilt` shows an older code: what the code of now lacks somebody has to bring, or there is an `error` in it. */
export type Condition = { unbuilt: 'lack' | 'error' | null; behind: Behind | null; start: Start | null }
export const WELL: Condition = { unbuilt: null, behind: null, start: null }
/** The condition that the page has told of, or the one before when nothing in it is new. A site tells of none. */
export const conditionNow = (was: Condition, told: Condition | null = null): Condition => {
  const now = told ?? WELL
  return was.unbuilt === now.unbuilt && was.behind === now.behind && was.start === now.start ? was : now
}
/** When its page opens the next time, the app begins as if it had just been installed: its databases, files and settings are gone. See packages/tasweer/src/flutter/app/phone.js. */
export const forgetPast = () => sessionStorage.setItem('tasweer-forget', 'on')
export const mirrorOf = (doc: Document | null | undefined) => (doc?.defaultView as { tasweerMirror?: Mirror } | null | undefined)?.tasweerMirror ?? null

/** Whether the app is in its dark theme now, as it says itself, and an empty text before it has said that. */
export const brightnessOn = (doc: Document) => doc.documentElement.style.getPropertyValue('--tasweer-brightness') as 'light' | 'dark' | ''
/** The same on every open page. One that has been told so already is left alone. */
export const turnDark = (is: boolean | null) => {
  for (const { contentDocument } of document.querySelectorAll('iframe')) {
    const mirror = mirrorOf(contentDocument)
    if (mirror && mirror.isDark !== is) mirror.dark(is)
  }
}

/** Where these elements are. */
export const mirrorRoot = (doc: Document) => (mirrorOf(doc) ? doc.getElementById('tasweer-mirror') : null)
export const widgetsAt = (dom: Element) => (dom as Stand).tasweer ?? []

/** Whether the page only stands for what is painted on the canvas. */
export const isMirrored = (dom: Element) => Boolean(mirrorRoot(dom.ownerDocument)?.contains(dom))
/** Whether it is no block by itself there: the words of a badge lie in a box of theirs, and both are one block. */
export const isUnnamed = (dom: Element) => isMirrored(dom) && !widgetsAt(dom).length

let meant = new Set<string>()
/** Tells which widgets are picked. Several of them may share one box of the page. */
export const mean = (ids: string[]) => void (meant = new Set(ids))
/** What each property of a look is where there is none of it. */
const NONE: Record<string, [names: RegExp, none: string]> = {
  bg: [/^backgroundColor$/, 'rgba(0, 0, 0, 0)'], radius: [/^border\w*Radius$/, '0px'], shadow: [/^boxShadow$/, 'none'],
  borderWidth: [/^border\w*Width$/, '0px'], borderColor: [/^border\w*Color$/, 'rgba(0, 0, 0, 0)'], p: [/^padding/, '0px'], m: [/^margin/, '0px'],
}
/** A copy of a widget looks like what in it wears what it is told. A box that only holds that inside of the copy shares its place on the page, and not its look: those properties. */
function lentTo(dom: Stand, style: CSSStyleDeclaration, isMeant: (id: string) => boolean) {
  const lent = style.getPropertyValue('--lent')
  const at = lent ? Math.max(...dom.tasweer!.map((id, i) => (isMeant(id) ? i : -1))) : -1
  return lent.split(' ').map((one) => one.split('/')).flatMap(([property, last]) => (Number(last) < at ? property : []))
}
/** Whether a widget shows the look of what is in it, and has none itself. The room around a copy of it is no look. */
export const isHolder = (dom: Element, id: string) => Boolean((dom as Stand).tasweer) && lentTo(dom, dom.ownerDocument.defaultView!.getComputedStyle(dom), (one) => one === id).some((property) => property !== 'm')

const placed = new WeakMap<Element, CSSStyleDeclaration>()
/** The look of such an element. Each of them is put in its place by hand, so the page says that all of them float, and only the app knows which of them really do. */
export function placedLook(dom: Element, style: CSSStyleDeclaration): CSSStyleDeclaration {
  if (!(dom as Stand).tasweer) return style
  let look = placed.get(dom)
  if (!look) {
    look = new Proxy(style, {
      get(style, name) {
        if (name === 'position') return style.getPropertyValue('--tasweer-place') || 'static'
        const lent = typeof name === 'string' && Object.values(NONE).some(([names]) => names.test(name)) ? lentTo(dom, style, (id) => meant.has(id)).find((property) => NONE[property]?.[0].test(name)) : undefined
        if (lent) return NONE[lent][1]
        const value = Reflect.get(style, name, style)
        return typeof value === 'function' ? value.bind(style) : value
      },
    })
    placed.set(dom, look)
  }
  return look
}

const isWide = (side: string) => side === 'width'
/** What goes wrong while a page is drawn, by the words that Flutter has for it. */
const FAULTS: [said: RegExp, plain: string | ((...found: string[]) => string)][] = [
  [/children have non-zero flex but incoming (width|height)/, (side) => (isWide(side) ? 'Ряду не задана ширина, а блоки в нём её делят.' : 'Колонке не задана высота, а блоки в ней её делят.')],
  [/viewport was given unbounded (width|height)/, (side) => `Списку не задана ${isWide(side) ? 'ширина' : 'высота'}.`],
  [/InputDecorator.+cannot have an unbounded width/, 'Полю ввода не задана ширина.'],
  [/forces an infinite (width|height)|given an infinite size/, (side) => `Блоку некуда растянуться${side ? (isWide(side) ? ' в ширину' : ' в высоту') : ''}.`],
  [/(Leading|Trailing) widget consumes the entire tile/, (end) => `Блок в ${end === 'Leading' ? 'начале' : 'конце'} строки занял её целиком.`],
  [/exactly one item with \[Dropdown/, 'В списке выбора нет выбранного пункта, или таких два.'],
  [/length property .+ does not match the number of/, 'Вкладок и страниц под ними не поровну.'],
  [/No TabController for/, 'Вкладки не связаны со страницами под ними.'],
  [/selectedIndex < \w+\.length/, 'Открыт пункт меню, которого больше нет.'],
  [/isSelected\.length must be equal/, 'Кнопок и отметок о нажатии не поровну.'],
  [/irregular row lengths/, 'В строках таблицы не поровну ячеек.'],
  [/No (?:Material|Scaffold) widget(?: ancestor)? found/, 'Этот блок может стоять только внутри страницы.'],
  [/Duplicate keys found|used the same GlobalKey/, 'У двух блоков один и тот же ключ.'],
  [/multiple heroes that share the same tag/, 'У двух блоков одинаковая метка плавного перехода.'],
  [/Incorrect use of ParentDataWidget/, 'Блок делит место с другими там, где это не действует.'],
  [/correct Provider<(.+?)> above|does not contain an? (?:repository of type )?([^\s.]+)/, (one, other) => `Блоку нужны данные ${one ?? other}, а здесь их нет.`],
  [/RangeError|IndexError/, 'Код берёт из списка то, чего в нём нет.'],
  [/Unexpected null value|Null check operator|type 'Null' is not a subtype/, 'Коду не хватает значения, которое он ждал.'],
]

/** What an app has stumbled over at its start or on a page, in plain words, or null when its own words have to do. */
export function plainTrouble(problem: string): string | null {
  if (/DefaultFirebaseOptions have not been configured|FirebaseOptions cannot be null|\[core\/no-app\]/.test(problem)) return 'Firebase в этом проекте настроен только для телефона.'
  const [, file] = /Unable to load asset: "?([^"\n]+?)"?(?:\.?\n|\.?$)/.exec(problem) ?? []
  if (file) return `В проекте нет файла ${file}, а приложению он нужен.`
  const [, lack] = /^Unsupported operation: (.+)/.exec(problem) ?? []
  if (lack) return `Приложению нужно то, чего в браузере нет: ${lack}`
  if (/Failed to fetch|SocketException|Connection (refused|timed out)|connection error/i.test(problem)) {
    const [host] = /https?:\/\/[^/\s,]+/.exec(problem) ?? []
    return `Приложение не дождалось ответа сервера${host ? ` ${host}` : ''}.`
  }
  for (const [said, plain] of FAULTS) {
    const found = said.exec(problem)
    if (found) return typeof plain === 'string' ? plain : plain(...found.slice(1))
  }
  return null
}

/** What a person would call a widget, by the class that makes it. */
const WIDGETS: Record<string, string> = {
  Row: 'Ряд', Column: 'Колонка', Flex: 'Ряд', Wrap: 'Ряд с переносом', OverflowBar: 'Ряд с переносом', Stack: 'Слои', IndexedStack: 'Слои', Table: 'Таблица', DataTable: 'Таблица',
  Container: 'Блок', AnimatedContainer: 'Блок', DecoratedBox: 'Блок', ColoredBox: 'Блок', Material: 'Блок', Ink: 'Блок', SizedBox: 'Блок', ConstrainedBox: 'Блок', FractionallySizedBox: 'Блок', AspectRatio: 'Блок с пропорциями',
  Padding: 'Блок с отступом', AnimatedPadding: 'Блок с отступом', SliverPadding: 'Блок с отступом', SafeArea: 'Блок с отступом', Center: 'Блок по центру', Align: 'Блок у края', AnimatedAlign: 'Блок у края',
  ClipRRect: 'Скруглённая рамка', ClipOval: 'Круглая рамка', ClipRect: 'Рамка', Opacity: 'Полупрозрачный блок', AnimatedOpacity: 'Полупрозрачный блок',
  Spacer: 'Пустое место', Gap: 'Промежуток', Divider: 'Линия', VerticalDivider: 'Линия',
  Text: 'Текст', SelectableText: 'Текст', RichText: 'Текст', AutoSizeText: 'Текст', TextSpan: 'Фрагмент текста', Icon: 'Иконка', ImageIcon: 'Иконка', Image: 'Картинка', FadeInImage: 'Картинка', SvgPicture: 'Картинка', CachedNetworkImage: 'Картинка', ExtendedImage: 'Картинка', CircleAvatar: 'Аватар', Placeholder: 'Место под картинку', CustomPaint: 'Рисунок',
  ListView: 'Список', ReorderableListView: 'Список', AnimatedList: 'Список', SliverList: 'Список', PageView: 'Страницы', GridView: 'Сетка', SliverGrid: 'Сетка', SingleChildScrollView: 'Прокрутка', CustomScrollView: 'Прокрутка', NestedScrollView: 'Прокрутка', Scrollbar: 'Прокрутка', RefreshIndicator: 'Прокрутка',
  Scaffold: 'Страница', CupertinoPageScaffold: 'Страница', CupertinoTabScaffold: 'Страница', AppBar: 'Шапка', SliverAppBar: 'Шапка', CupertinoNavigationBar: 'Шапка', CupertinoSliverNavigationBar: 'Шапка', BottomAppBar: 'Нижняя панель',
  BottomNavigationBar: 'Нижнее меню', NavigationBar: 'Нижнее меню', CupertinoTabBar: 'Нижнее меню', NavigationRail: 'Боковое меню', Drawer: 'Боковая панель', NavigationDrawer: 'Боковая панель', NavigationDestination: 'Пункт меню', TabBar: 'Вкладки', Tab: 'Вкладка', TabBarView: 'Страницы вкладок', DefaultTabController: 'Вкладки',
  FilledButton: 'Кнопка', ElevatedButton: 'Кнопка', OutlinedButton: 'Кнопка', TextButton: 'Кнопка', CupertinoButton: 'Кнопка', FloatingActionButton: 'Плавающая кнопка', IconButton: 'Кнопка с иконкой', BackButton: 'Кнопка назад', CloseButton: 'Кнопка закрытия', SegmentedButton: 'Переключатель', PopupMenuButton: 'Меню', MenuAnchor: 'Меню',
  InkWell: 'Нажимаемый блок', GestureDetector: 'Нажимаемый блок', InkResponse: 'Нажимаемый блок', Dismissible: 'Смахиваемая строка', Tooltip: 'Подсказка', Hero: 'Плавный переход',
  TextField: 'Поле', TextFormField: 'Поле', CupertinoTextField: 'Поле', SearchBar: 'Поиск', CupertinoSearchTextField: 'Поиск', DropdownButton: 'Список выбора', DropdownButtonFormField: 'Список выбора', DropdownMenu: 'Список выбора', Autocomplete: 'Поле с подсказками', Form: 'Форма',
  Checkbox: 'Галочка', CheckboxListTile: 'Строка с галочкой', Switch: 'Выключатель', CupertinoSwitch: 'Выключатель', SwitchListTile: 'Строка с выключателем', Radio: 'Кружок выбора', RadioListTile: 'Строка с выбором', Slider: 'Ползунок', RangeSlider: 'Ползунок', CupertinoSlider: 'Ползунок',
  Card: 'Карточка', ListTile: 'Строка списка', CupertinoListTile: 'Строка списка', ExpansionTile: 'Аккордеон', ExpansionPanelList: 'Аккордеон', Chip: 'Метка', ActionChip: 'Метка', FilterChip: 'Метка', ChoiceChip: 'Метка', InputChip: 'Метка', Badge: 'Метка', Stepper: 'Шаги',
  AlertDialog: 'Окно', SimpleDialog: 'Окно', Dialog: 'Окно', CupertinoAlertDialog: 'Окно', BottomSheet: 'Нижнее окно', SnackBar: 'Сообщение', MaterialBanner: 'Сообщение', CircularProgressIndicator: 'Загрузка', LinearProgressIndicator: 'Полоса загрузки', CupertinoActivityIndicator: 'Загрузка',
  MaterialApp: 'Приложение', CupertinoApp: 'Приложение', WidgetsApp: 'Приложение', Theme: 'Тема', SliverToBoxAdapter: 'Часть страницы', SliverFillRemaining: 'Часть страницы',
}
/** Whether it is a button that holds whatever it is given. One with a place for an icon has got one there. */
export const isButton = ({ tag }: Pick<ElementInfo, 'tag'>) => WIDGETS[tag] === 'Кнопка' || tag === 'CupertinoButton.filled'
/** A row of a list shows several things that are pressed by themselves, while a button is pressed as one. */
export const isTile = ({ tag }: Pick<ElementInfo, 'tag'>) => /Tile$/.test(tag.split('.')[0])
/** A text may be made of several pieces, and each of those is chosen at once, as a link in a paragraph is. */
export const isText = ({ tag }: Pick<ElementInfo, 'tag'>) => WIDGETS[tag.split('.')[0]] === 'Текст'
/** Such a piece is no widget, and stands only among others of its kind. @param what a widget of the page, or blocks that were copied: see `Clip` */
export const isPiece = (model: Pick<Model, 'platform'>, what: object) => isFlutter(model) && ('kinds' in what ? String(what.kinds) === 'TextSpan' : 'tag' in what && what.tag === 'TextSpan' && !('component' in what && what.component))
/** What the places in `ElementInfo.spots` are for goes by the class of a widget, whatever way it is made, and an icon of any set by `icon`. @param what a widget of the page, or a new one */
export function smallName(what: object): string | null {
  if ('icon' in what && !('tag' in what)) return 'icon'
  const name = 'tag' in what ? String(what.tag).split('.')[0] : 'block' in what ? String(what.block) : null
  return name && /Icon$/.test(name) ? 'icon' : name
}
/** Some of what has a place of its own in a widget, in the words of a person: the rest is like that. */
export const spotWords = (spots: string[]) =>
  [['icon', 'иконка'], ['text', 'текст'], ['IconButton', 'кнопка с иконкой'], ['Checkbox', 'галочка'], ['CupertinoSwitch', 'выключатель']].flatMap(([name, words]) => (spots.includes(name) ? [words] : [])).slice(0, 4).join(', ')
/** These say no more than where something stands. */
const PLACERS = /^(Animated)?(Padding|Center|Align)$/
/** The name of a widget that is not one of the project. `ListView.builder` is a list like any other. What stands around it in the code belongs to it: a column in a card is that card, and what is in the middle of a painted box is the box. */
export function widgetName({ tag, hasElements, shells = [] }: Pick<ElementInfo, 'tag' | 'hasElements' | 'shells'>) {
  const [own, ...around] = [tag, ...shells].map((one) => one.split('.')[0])
  const name = around.includes('Card') ? 'Card' : (PLACERS.test(own) && around.find((one) => WIDGETS[one] === WIDGETS.Container)) || own
  // Many apps have it between blocks instead of a gap.
  if (name === 'SizedBox' && !hasElements) return 'Промежуток'
  return Object.hasOwn(WIDGETS, name) ? WIDGETS[name] : /[a-z]Icon$/.test(name) ? WIDGETS.Icon : tag
}
/** What a new widget is called that Flutter has ready: `Model.ready`. */
export const readyName = (tag: string) => widgetName({ tag, hasElements: true })
