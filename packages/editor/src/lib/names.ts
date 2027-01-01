// What the code names in English, in the words of the person: settings of components, their usual values and the colours of a design system.
import { widgetName } from "@/lib/flutter"

/** What a component may have in it. */
const THINGS: Record<string, string> = {
  title: "Заголовок", heading: "Заголовок", subtitle: "Подзаголовок", sub: "Подзаголовок", eyebrow: "Надзаголовок", label: "Подпись", caption: "Подпись", description: "Описание", text: "Текст", body: "Текст", content: "Текст", quote: "Цитата", question: "Вопрос", answer: "Ответ",
  value: "Значение", hint: "Подсказка", tooltip: "Подсказка", helperText: "Пояснение под полем", placeholder: "Подсказка в поле", message: "Сообщение", alert: "Сообщение", banner: "Сообщение", error: "Ошибка", help: "Пояснение", note: "Примечание", reason: "Причина", info: "Сведения",
  icon: "Иконка", arrow: "Стрелка", image: "Картинка", photo: "Фото", avatar: "Фото", logo: "Логотип", cover: "Обложка", video: "Видео", badge: "Метка", tag: "Метка", button: "Кнопка", cta: "Кнопка", link: "Ссылка", tab: "Вкладка", tabs: "Вкладки", menu: "Меню", table: "Таблица", field: "Поле", header: "Шапка", footer: "Нижняя часть", sidebar: "Боковое меню", search: "Поиск", controls: "Кнопки управления", backButton: "Кнопка назад",
  save: "Кнопка сохранения", submit: "Кнопка отправки", confirm: "Кнопка согласия", cancel: "Кнопка отмены", reset: "Кнопка сброса", close: "Кнопка закрытия",
  border: "Рамка", divider: "Разделитель", shadow: "Тень", fill: "Заливка", loading: "Загрузка", loader: "Значок загрузки", loadingIndicator: "Значок загрузки", spinner: "Значок загрузки", progress: "Прогресс", percent: "Процент", count: "Количество", total: "Итог", number: "Номер", version: "Версия", status: "Статус", state: "Состояние", action: "Действие", section: "Раздел",
  price: "Цена", oldPrice: "Старая цена", discount: "Скидка", amount: "Сумма", currency: "Валюта", unit: "Единица", rating: "Оценка", category: "Категория", code: "Код",
  period: "Период", date: "Дата", time: "Время", hours: "Часы работы", year: "Год", month: "Месяц", day: "День",
  address: "Адрес", city: "Город", phone: "Телефон", email: "Почта", author: "Автор", company: "Компания", lang: "Язык", language: "Язык",
}
const PROPS: Record<string, string> = {
  ...THINGS,
  variant: "Вариант", size: "Размер", tone: "Тон", color: "Цвет", align: "Выравнивание", side: "Сторона", orientation: "Направление", direction: "Направление", position: "Место", placement: "Где открывается", trigger: "Чем открывается", type: "Тип", mode: "Режим", kind: "Вид", layout: "Раскладка", level: "Уровень", theme: "Тема", format: "Формат",
  src: "Адрес картинки", alt: "Описание картинки", href: "Адрес ссылки", url: "Адрес ссылки", to: "Куда ведёт", "aria-label": "Имя для чтения вслух", ariaLabel: "Имя для чтения вслух",
  open: "Открыто", active: "Активно", selected: "Выбрано", checked: "Отмечено", loading: "Загрузка", disabled: "Недоступно", required: "Обязательно", optional: "Необязательно", readOnly: "Только чтение", empty: "Пусто", danger: "Опасное действие",
  enabled: "Включено", visible: "Видно", hidden: "Скрыто", expanded: "Развёрнуто", collapsed: "Свёрнуто", pending: "Ожидание", saving: "Сохраняется", saved: "Сохранено", creating: "Создаётся", editing: "Правится", deleting: "Удаляется", busy: "Занято", failed: "Не получилось", expired: "Истекло", blocked: "Заблокировано", filtered: "С фильтром", auto: "Само", bare: "Без оформления", left: "Слева", right: "Справа", extra: "Дополнительно", meta: "Дополнительно", current: "Сейчас", previous: "Раньше", fallback: "Когда ничего нет",
  stroke: "Цвет линий", strokeWidth: "Толщина линий", width: "Ширина", height: "Высота", minWidth: "Ширина не меньше", maxWidth: "Ширина не больше", minHeight: "Высота не меньше", maxHeight: "Высота не больше",
  gap: "Промежуток", padding: "Отступ внутри", radius: "Скругление", duration: "Длительность", delay: "Задержка", prefix: "Перед значением", suffix: "После значения",
  min: "Не меньше", max: "Не больше", step: "Шаг", rows: "Строк", columns: "Колонок", cols: "Колонок", lines: "Строк", maxLines: "Строк не больше", maxLength: "Букв не больше",
  buttonLabel: "Текст кнопки", buttonText: "Текст кнопки", actionLabel: "Текст кнопки", actionText: "Текст кнопки", ctaLabel: "Текст кнопки", ctaText: "Текст кнопки", buttonHref: "Куда ведёт кнопка", actionHref: "Куда ведёт кнопка", ctaHref: "Куда ведёт кнопка",
  confirmLabel: "Кнопка согласия", confirmText: "Кнопка согласия", okText: "Кнопка согласия", confirmVariant: "Вид кнопки согласия", cancelLabel: "Кнопка отмены", cancelText: "Кнопка отмены",
  submitLabel: "Кнопка отправки", submitText: "Кнопка отправки", saveLabel: "Кнопка сохранения", saveText: "Кнопка сохранения", closeLabel: "Кнопка закрытия",
  emptyMessage: "Текст, когда пусто", emptyText: "Текст, когда пусто", emptyTitle: "Заголовок, когда пусто", loadingMessage: "Текст при загрузке", loadingText: "Текст при загрузке", errorMessage: "Текст ошибки", errorText: "Текст ошибки", searchPlaceholder: "Подсказка в поиске",
  page: "Страница", currentPage: "Страница", pageSize: "Строк на странице", perPage: "Строк на странице", totalPages: "Всего страниц", maxVisiblePages: "Номеров видно не больше", totalItems: "Всего записей", skeletonRows: "Строк при загрузке", sortBy: "Сортировка по", sortDir: "Порядок строк", sortOrder: "Порядок строк",
  mono: "Моноширинный шрифт", bold: "Жирный", italic: "Курсив", underline: "Подчёркнуто", struck: "Зачёркнуто", uppercase: "Заглавными", truncate: "Обрезать длинное", muted: "Приглушённый", accent: "Акцент", highlighted: "Выделено", featured: "Главное", new: "Новое",
  small: "Маленький", large: "Большой", compact: "Компактно", dense: "Компактно", fullWidth: "Во всю ширину", full: "Во всю ширину", block: "Во всю ширину", wide: "Широко", rounded: "Скругление", bordered: "С рамкой", elevated: "С тенью", striped: "Через строку", hoverable: "Отзывается на мышь", sticky: "Не уезжает",
  inline: "В строке", vertical: "В колонку", horizontal: "В ряд", reverse: "В обратном порядке", reversed: "В обратном порядке", inCard: "Внутри карточки", animated: "С движением",
  collapsible: "Сворачивается", closable: "Можно закрыть", dismissible: "Можно закрыть", clearable: "Можно очистить", allowClear: "Можно очистить", searchable: "С поиском", multiple: "Можно несколько", editable: "Можно править", removable: "Можно убрать",
  defaultOpen: "Сразу открыто", defaultValue: "Значение сначала", defaultChecked: "Сразу отмечено", autoFocus: "Сразу готово к вводу", autoPlay: "Начинается само", loop: "По кругу",
  onClick: "Что делает нажатие", onPressed: "Что делает нажатие", onTap: "Что делает нажатие", onLongPress: "Что делает долгое нажатие", onChange: "Что делает изменение", onChanged: "Что делает изменение", onSubmit: "Что делает отправка", onSubmitted: "Что делает отправка",
  // Columns of tables are told these.
  sortable: "Можно сортировать", enableSorting: "Можно сортировать", filterable: "Можно фильтровать", enableHiding: "Можно скрыть", resizable: "Ширина меняется мышью", enableResizing: "Ширина меняется мышью",
  hideBelow: "Скрыть", tableLayout: "Ширина колонок", fixed: "Закрепить", ellipsis: "Обрезать длинное", headerAlign: "Выравнивание заголовка", minSize: "Ширина не меньше", maxSize: "Ширина не больше",
  // Widgets are told these.
  style: "Вид", textStyle: "Вид текста", decoration: "Вид", backgroundColor: "Фон", foregroundColor: "Цвет текста", borderRadius: "Скругление", elevation: "Высота тени", opacity: "Непрозрачность", alignment: "Выравнивание", textAlign: "Выравнивание",
  textColor: "Цвет текста", fillColor: "Заливка", borderColor: "Цвет рамки", borderWidth: "Толщина рамки", iconColor: "Цвет иконки", iconSize: "Размер иконки", buttonSize: "Размер кнопки", fontSize: "Размер текста", obscureText: "Скрывать буквы",
  threeLine: "В три строки", initiallyExpanded: "Сразу развёрнуто", centerTitle: "Заголовок по центру", scrollable: "Прокручивается", labelBehavior: "Подписи", labelVisible: "Показывать метку",
  thickness: "Толщина", indent: "Отступ в начале", endIndent: "Отступ в конце", divisions: "Делений", aspectRatio: "Ширина к высоте", widthFactor: "Доля ширины", heightFactor: "Доля высоты",
  spacing: "Промежуток", runSpacing: "Промежуток между рядами", flex: "Доля места", fit: "Картинка в рамке", crossAxisCount: "Колонок", leading: "В начале", trailing: "В конце", actions: "Кнопки", hintText: "Подсказка в поле", labelText: "Подпись", prefixText: "Перед значением", suffixText: "После значения",
  // Tags of an app on React Native are told these.
  themeColor: "Цвет из темы", lightColor: "Цвет в светлой теме", darkColor: "Цвет в тёмной теме", tintColor: "Цвет значков", placeholderTextColor: "Цвет подсказки", underlayColor: "Фон при нажатии", activeOpacity: "Непрозрачность при нажатии",
  source: "Источник", numberOfLines: "Строк не больше", ellipsizeMode: "Где обрезать", adjustsFontSizeToFit: "Уменьшать, чтобы поместилось", selectable: "Можно выделить", resizeMode: "Картинка в рамке", contentFit: "Картинка в рамке", numColumns: "Колонок",
  multiline: "В несколько строк", secureTextEntry: "Скрывать буквы", keyboardType: "Клавиатура", returnKeyType: "Клавиша ввода", autoCapitalize: "Заглавные сами", autoCorrect: "Исправлять ошибки", accessibilityLabel: "Имя для чтения вслух", accessibilityHint: "Пояснение для чтения вслух",
  onPress: "Что делает нажатие", onChangeText: "Что делает ввод", onSubmitEditing: "Что делает отправка", onValueChange: "Что делает изменение",
}
/** What is said of one of them: `reasonRequired`, `footerAlign`. */
const OF = /^([a-z][a-zA-Z]*?)([A-Z][a-z]+)$/
/** The same words where the thing itself has been named already. */
const AFTER: Record<string, string> = { prefix: "что перед ним", suffix: "что после него", href: "куда ведёт", url: "куда ведёт", alt: "описание", as: "чем сделано" }
/** A switch that puts one of them in: `showIcon`, `withTime`. */
const PUTS = /^(?:show|with|has)(?=[A-Z])/
/** "Иконка" the way it stands after a verb. An adjective goes along with its noun, and what follows them stays. */
const asObject = (words: string) => words.replace(/^((?:\S+(?:ая|яя) )*)(\S+)/, (_, before: string, noun: string) => before.replaceAll("ая ", "ую ").replaceAll("яя ", "юю ") + noun.replace(/а$/, "у").replace(/(?<!м)я$/, "ю"))

const TONES: Record<string, string> = {
  primary: "Главный", secondary: "Второстепенный", accent: "Акцент", muted: "Приглушённый", neutral: "Нейтральный", success: "Успех", warning: "Внимание", danger: "Опасность", destructive: "Опасное действие", error: "Ошибка", info: "Сведения",
}

const VALUES: Record<string, string> = {
  ...TONES,
  true: "Да", false: "Нет",
  default: "Обычный", outline: "Контурный", ghost: "Прозрачный", link: "Как ссылка", solid: "Сплошной", soft: "Мягкий",
  xs: "Очень маленький", sm: "Маленький", md: "Средний", lg: "Большой", xl: "Очень большой", icon: "Под иконку",
  left: "Слева", right: "Справа", top: "Сверху", bottom: "Снизу", start: "В начале", center: "По центру", end: "В конце", horizontal: "В ряд", vertical: "В колонку", none: "Нет", auto: "Авто",
  small: "Маленький", medium: "Средний", large: "Большой", compact: "Компактный", full: "Целиком", short: "Короткий", long: "Длинный", dark: "Тёмный", light: "Светлый", plain: "Простой", subtle: "Едва заметный", text: "Текст", button: "Кнопка", switch: "Переключатель", underline: "Подчёркнутый", filled: "С заливкой", outlined: "Контурный", tonal: "Мягкий", elevated: "С тенью", alwaysShow: "Всегда", alwaysHide: "Никогда", onlyShowSelected: "У выбранного",
  rounded: "Скруглённый", square: "Квадратный", circle: "Круглый", pill: "Капсула", row: "В ряд", column: "В колонку", inline: "В строке", stacked: "Друг под другом", between: "По краям", stretch: "Растянуто", cover: "Заполняет", contain: "Помещается целиком", iconOnly: "Только иконка",
  "email-address": "Для почты", "number-pad": "Для чисел", "decimal-pad": "Для чисел с запятой", "phone-pad": "Для номера телефона",
  asc: "По возрастанию", desc: "По убыванию", always: "Всегда", never: "Никогда", hover: "Под мышкой", click: "По щелчку", single: "Один", multiple: "Несколько", warn: "Внимание", good: "Хорошо", bad: "Плохо", positive: "Хорошо", negative: "Плохо", added: "Добавлено", removed: "Убрано", moved: "Перенесено", create: "Создание", edit: "Правка", view: "Просмотр", active: "Активный", inactive: "Неактивный", loading: "Загрузка", empty: "Пусто",
}

const COLORS: Record<string, string> = {
  ...TONES,
  background: "Фон страницы", foreground: "Основной текст", "muted-foreground": "Приглушённый текст", card: "Карточка", popover: "Всплывающее окно", border: "Линии и рамки", input: "Поле ввода", ring: "Обводка в фокусе",
  // Sites that have no system behind them call theirs so: `--heading`, `--link-hover`.
  bg: "Фон", fg: "Текст", heading: "Заголовки", link: "Ссылки", code: "Код",
  // The theme of Material has these.
  onPrimary: "Текст на главном", primaryContainer: "Главный, мягкий", onPrimaryContainer: "Текст на мягком главном", onSecondary: "Текст на второстепенном", secondaryContainer: "Второстепенный, мягкий", onSecondaryContainer: "Текст на мягком второстепенном",
  tertiary: "Дополнительный", onTertiary: "Текст на дополнительном", tertiaryContainer: "Дополнительный, мягкий", onTertiaryContainer: "Текст на мягком дополнительном", onError: "Текст на ошибке", errorContainer: "Ошибка, мягкий", onErrorContainer: "Текст на мягкой ошибке",
  onSurface: "Основной текст", onSurfaceVariant: "Приглушённый текст", surfaceContainerLowest: "Поверхность 1", surfaceContainerLow: "Поверхность 2", surfaceContainer: "Поверхность 3", surfaceContainerHigh: "Поверхность 4", surfaceContainerHighest: "Поверхность 5",
  outline: "Рамка", outlineVariant: "Линии", inverseSurface: "Обратная поверхность", onInverseSurface: "Текст на обратной поверхности", inversePrimary: "Главный на обратной поверхности",
  onBackground: "Текст страницы", surfaceVariant: "Поверхность, вариант", surfaceBright: "Поверхность, самая светлая", surfaceDim: "Поверхность, самая тёмная", surfaceTint: "Оттенок поверхности", scrim: "Затемнение под окном",
  // It had these before there was a scheme of colours.
  primaryColor: "Главный цвет темы", primaryColorLight: "Главный цвет темы, светлый", primaryColorDark: "Главный цвет темы, тёмный", scaffoldBackgroundColor: "Фон страниц", cardColor: "Фон карточек", canvasColor: "Фон меню", dividerColor: "Разделители",
  hintColor: "Подсказки", disabledColor: "Выключенное", unselectedWidgetColor: "Невыбранное", secondaryHeaderColor: "Шапка таблиц", shadowColor: "Цвет тени", focusColor: "В фокусе", hoverColor: "Под мышкой", highlightColor: "При нажатии", splashColor: "Волна при нажатии", indicatorColor: "Отметка вкладки",
  // The one that all others come out of, and those that an app in the look of an iPhone has.
  seed: "Основа темы", barBackgroundColor: "Фон шапки и меню", primaryContrastingColor: "Текст на главном",
  // FlutterFlow calls them so.
  primaryText: "Основной текст", secondaryText: "Второстепенный текст", primaryBackground: "Фон страниц", secondaryBackground: "Фон карточек",
  // The template of Expo, and the ones that go with it, have these.
  tint: "Акцентный", backgroundElement: "Фон блоков", backgroundSelected: "Фон выбранного", tabIconDefault: "Иконка вкладки", tabIconSelected: "Иконка открытой вкладки", notification: "Отметка о новом", backdrop: "Затемнение под окном",
  ground: "Фон", ink: "Текст", line: "Линии", brand: "Фирменный", alternate: "Другой", divider: "Разделитель", separator: "Разделитель", overlay: "Затемнение", shadow: "Тень", surface: "Поверхность", sidebar: "Боковое меню", chart: "График",
  white: "Белый", black: "Чёрный", transparent: "Прозрачный", current: "Как текст", inherit: "Как вокруг", text: "Текст",
}
/** Those that Material has in stock for any app: `Colors.teal`. */
const HUES: Record<string, string> = {
  red: "Красный", pink: "Розовый", purple: "Фиолетовый", deepPurple: "Тёмно-фиолетовый", indigo: "Индиго", blue: "Синий", lightBlue: "Голубой", cyan: "Лазурный", teal: "Бирюзовый", green: "Зелёный", lightGreen: "Салатовый",
  lime: "Лаймовый", yellow: "Жёлтый", amber: "Янтарный", orange: "Оранжевый", deepOrange: "Тёмно-оранжевый", brown: "Коричневый", grey: "Серый", blueGrey: "Серо-синий",
}
/** Names that sites have for their own colours besides those. */
const TINTS: Record<string, string> = {
  ...HUES,
  gray: "Серый", slate: "Серо-синий", zinc: "Холодный серый", stone: "Тёплый серый", navy: "Тёмно-синий", sky: "Небесный", violet: "Фиалковый", lavender: "Лавандовый", fuchsia: "Фуксия", magenta: "Пурпурный", rose: "Малиновый",
  emerald: "Изумрудный", mint: "Мятный", turquoise: "Бирюзовый", olive: "Оливковый", gold: "Золотой", silver: "Серебряный", bronze: "Бронзовый", coral: "Коралловый", salmon: "Лососёвый", beige: "Бежевый", maroon: "Бордовый",
  axis: "Оси", grid: "Сетка",
}
/** Parts of the theme of Material that are not called like a widget, or have to be told from each other. */
const PARTS: Record<string, string> = {
  elevatedButton: "Кнопка с тенью", filledButton: "Кнопка с заливкой", outlinedButton: "Кнопка с рамкой", textButton: "Кнопка без фона", button: "Кнопка", toggleButtons: "Переключатель", segmentedButton: "Переключатель", menuButton: "Пункт меню",
  inputDecoration: "Поле", icon: "Иконка", primaryIcon: "Иконка", actionIcon: "Иконка", text: "Текст", primaryText: "Текст", textSelection: "Выделенный текст", banner: "Сообщение сверху", progressIndicator: "Загрузка", popupMenu: "Меню", menu: "Меню", menuBar: "Меню", searchView: "Поиск", datePicker: "Выбор даты", timePicker: "Выбор времени",
}
/** Where such a part has a colour. */
const SPOTS: Record<string, string> = {
  color: "фон", backgroundColor: "фон", modalBackgroundColor: "фон", fillColor: "фон", tileColor: "фон", selectedTileColor: "фон выбранного", collapsedBackgroundColor: "фон закрытого", actionBackgroundColor: "фон кнопки", foregroundColor: "текст", textColor: "текст", textStyle: "текст", contentTextStyle: "текст", dataTextStyle: "текст", collapsedTextColor: "текст закрытого",
  titleTextStyle: "заголовок", headingTextStyle: "заголовок", subtitleTextStyle: "подзаголовок", labelStyle: "подпись", labelTextStyle: "подпись", floatingLabelStyle: "подпись сверху", hintStyle: "подсказка", helperStyle: "пояснение", errorStyle: "ошибка", actionTextColor: "кнопка",
  iconColor: "иконка", iconTheme: "иконка", actionsIconTheme: "иконка справа", prefixIconColor: "иконка слева", suffixIconColor: "иконка справа", closeIconColor: "крестик", deleteIconColor: "крестик", collapsedIconColor: "иконка закрытого",
  border: "рамка", side: "рамка", shape: "рамка", borderColor: "рамка", enabledBorder: "рамка", outlineBorder: "рамка", focusedBorder: "рамка в фокусе", errorBorder: "рамка при ошибке", focusedErrorBorder: "рамка при ошибке, в фокусе", disabledBorder: "рамка недоступного", selectedBorderColor: "рамка выбранного",
  shadowColor: "тень", surfaceTintColor: "оттенок", overlayColor: "при нажатии", splashColor: "при нажатии", highlightColor: "при нажатии", hoverColor: "под мышкой", focusColor: "в фокусе", disabledColor: "недоступное", barrierColor: "затемнение", scrimColor: "затемнение", modalBarrierColor: "затемнение",
  selectedColor: "выбранное", selectedItemColor: "выбранный пункт", unselectedItemColor: "другие пункты", selectedIconTheme: "иконка выбранного", unselectedIconTheme: "другие иконки", selectedLabelStyle: "подпись выбранного", selectedLabelTextStyle: "подпись выбранного", unselectedLabelStyle: "другие подписи", unselectedLabelTextStyle: "другие подписи",
  indicatorColor: "отметка выбранного", labelColor: "выбранная вкладка", unselectedLabelColor: "другие вкладки", dividerColor: "линия", thumbColor: "кружок", trackColor: "дорожка", linearTrackColor: "дорожка", circularTrackColor: "дорожка", activeTrackColor: "дорожка", inactiveTrackColor: "остаток дорожки", trackOutlineColor: "рамка дорожки", checkColor: "галочка", dragHandleColor: "ручка",
  cursorColor: "курсор", selectionColor: "фон", selectionHandleColor: "ручки",
}
/** `appBarTheme.backgroundColor` is what the theme of Material says of the bars, and `elevatedButtonTheme.style.foregroundColor` what it says of such buttons. */
function partWords(token: string): string | null {
  const [, part, rest] = token.match(/^([a-z]\w*)Theme\.(.+)$/) ?? []
  if (!part) return null
  const tag = part[0].toUpperCase() + part.slice(1)
  const own = widgetName({ tag, hasElements: true })
  const thing = known(PARTS, part) ?? (own === tag ? null : own)
  const spots = rest.split(".").filter((name) => name !== "style" && name !== "borderSide")
  // Of an icon, a line or a wheel the colour is all there is, and that of a style is the one of its words.
  if (spots.length > 1 && spots.at(-1) === "color") spots.pop()
  if (part === "text" || part === "primaryText") return spots[0] === "displayColor" ? "Текст, крупный" : spots[0] === "bodyColor" ? "Текст" : typeWords(spots[0])
  const isAll = String(spots) === "color" && /^(icon|primaryIcon|divider|progressIndicator)$/.test(part)
  const words = new Set(spots.map((name) => known(SPOTS, name) ?? name))
  return thing && (isAll ? thing : `${thing}: ${[...words].join(", ")}`)
}
/** Whether such a part has it for its words or its icons. */
const OF_INK = /^(text|primaryText|icon|primaryIcon)Theme\.|\.(foregroundColor|textColor|[a-zA-Z]*([sS]tyle|[iI]conTheme|[iI]conColor|[lL]abelColor|ItemColor|TextColor|TextStyle))(\.color)?$/

/** What stands after the name of a colour: `primary-foreground`, `success-bg`, `textSecondary`. */
const SHADES: Record<string, string> = {
  foreground: "текст", fg: "текст", background: "фон", bg: "фон", border: "рамка", ring: "обводка", fill: "заливка", hover: "при наведении", active: "при нажатии", pressed: "при нажатии", focus: "в фокусе", selected: "выбранное", primary: "главный", accent: "акцент",
  success: "успех", warning: "внимание", danger: "опасность", error: "ошибка", info: "сведения", button: "кнопка", banner: "сообщение", alert: "сообщение", icon: "иконка", link: "ссылка", header: "шапка",
  text: "текст", secondary: "второстепенный", muted: "приглушённый", disabled: "недоступный", inactive: "неактивный", dim: "приглушённый", hint: "подсказка", light: "светлый", dark: "тёмный", soft: "мягкий", container: "мягкий",
}

/** Where such corners are, or how large they are. */
const CORNERS: Record<string, string> = {
  xs: "Очень маленькие", sm: "Маленькие", md: "Средние", lg: "Большие", xl: "Очень большие",
  card: "Карточки", control: "Кнопки и поля", button: "Кнопки", input: "Поля", field: "Поля", badge: "Метки", dialog: "Окна", modal: "Окна", popover: "Всплывающие окна", image: "Картинки",
}

const known = (list: Record<string, string>, name: string) => (Object.hasOwn(list, name) ? list[name] : null)

const small = (name: string) => name.charAt(0).toLowerCase() + name.slice(1)
/** What a setting is called, or null when only the developers know that. `isLoading` is the same as `loading`. */
export function propWords(name: string): string | null {
  const said = known(PROPS, name) ?? known(PROPS, small(name.replace(/^is(?=[A-Z])/, "")))
  if (said) return said
  if (PUTS.test(name)) {
    const thing = known(THINGS, small(name.replace(PUTS, "")))
    return thing && `Показать ${asObject(small(thing))}`
  }
  const [, of, what] = name.match(OF) ?? []
  const thing = of && known(THINGS, of)
  const more = thing && (known(AFTER, small(what)) ?? known(PROPS, small(what)))
  return more ? `${thing}: ${small(more)}` : null
}
export const propName = (name: string) => propWords(name) ?? name
/** What something of the data is called, or null when only the developers know that. */
export const thingWords = (name: string) => known(THINGS, name) ?? known(PROPS, name)
/** Colours that the code gives to a tag, or to something in it: `tick={{ fill: '#999' }}`. */
const PAINTS: Record<string, string> = {
  stroke: "Цвет линии", stopColor: "Цвет",
  "tick.fill": "Цвет подписей", "label.fill": "Цвет подписи", "axisLine.stroke": "Линия оси", "tickLine.stroke": "Чёрточки", "cursor.fill": "Полоса под мышкой", "cursor.stroke": "Линия под мышкой",
  "style.color": "Цвет текста", "style.background": "Фон", "style.backgroundColor": "Фон", "style.borderColor": "Цвет рамки",
  // A style of React Native has these.
  borderTopColor: "Рамка сверху", borderRightColor: "Рамка справа", borderBottomColor: "Рамка снизу", borderLeftColor: "Рамка слева", borderStartColor: "Рамка в начале", borderEndColor: "Рамка в конце",
  borderBlockColor: "Рамка сверху и снизу", borderBlockStartColor: "Рамка сверху", borderBlockEndColor: "Рамка снизу", outlineColor: "Обводка", shadowColor: "Тень", textShadowColor: "Тень текста", textDecorationColor: "Подчёркивание", caretColor: "Курсор в поле",
}
export const paintName = (name: string) => known(PAINTS, name) ?? propName(name.split(".").at(-1)!)
/** `icon-sm` is made of two known words, and `number-pad` is one. */
export const valueName = (value: string | number) => {
  const whole = known(VALUES, String(value))
  const words = whole ? [whole] : String(value).split("-").map((part) => known(VALUES, part))
  return words.every(Boolean) ? words.map((word, i) => (i ? word!.toLowerCase() : word)).join(", ") : String(value)
}
/** `hideBelow: "lg"` hides a thing on every screen that is narrower than a laptop. */
const NARROWER: Record<string, string> = { sm: "На телефоне", md: "На маленьком планшете и меньше", lg: "На планшете и меньше", xl: "На ноутбуке и меньше" }
/** Columns are as wide as what stands in them, or as they are told to be. */
const LAID: Record<string, string> = { auto: "По содержимому", fixed: "Как задано" }
/** Some words mean more than one thing, and only the setting tells which. A tag of an app has these. */
const OF_SETTING: Record<string, Record<string, string>> = { tableLayout: LAID, keyboardType: { url: "Для адресов" }, contentFit: { fill: "Растянуто" }, resizeMode: { fill: "Растянуто" } }
/** The same where the setting says what is meant by it. */
export const valueOf = (value: string | number, setting = "") => (/Below$/.test(setting) && NARROWER[value]) || known(Object.hasOwn(OF_SETTING, setting) ? OF_SETTING[setting] : {}, String(value)) || valueName(value)

/** `Colors.grey.shade600` is a step of a hue, and `Colors.black87` a black that so much is seen of. */
function stockWords(token: string): string | null {
  const [, name, accent, step] = token.match(/^Colors\.([a-z][A-Za-z]*?)(Accent)?(?:\.shade)?(\d+)?$/) ?? []
  const hue = known(HUES, name)
  if (hue) return hue + (accent ? ", яркий" : "") + (step ? ` ${step}` : "")
  return step && /^(black|white)$/.test(name) ? `${COLORS[name]} ${step}%` : null
}

/** What makes another colour of a hue: `darkBlue`, `light-gray`. */
const TURNS: Record<string, string> = { light: "Светло", dark: "Тёмно", deep: "Тёмно", pale: "Бледно", bright: "Ярко" }
/** `lightBlue` and `emerald-500`: a hue, and maybe a step of it. */
function tintWords(token: string): string | null {
  const [, name, step] = token.match(/^([a-z][a-zA-Z]*?(?:-[a-z]+)?)(?:[- ]?(\d+))?$/) ?? []
  const [, turn, of] = name?.match(/^(light|dark|deep|pale|bright)-?([a-zA-Z]+)$/) ?? []
  const hue = of && (known(TINTS, small(of)) ?? (/^(white|black)$/i.test(of) ? COLORS[small(of)] : null))
  const tint = known(TINTS, name) ?? (hue ? `${TURNS[turn]}-${small(hue)}` : null)
  return tint && tint + (step ? ` ${step}` : "")
}

/**
 * `AppColors.brand` is a colour by the name that a class has for it, and `AppTheme.colors.brand` or `theme.colors.brand` has it in a part of that. A file may have `kBrandColor` or `BRAND_COLOR` without any class.
 * JavaScript has the steps of a hue one by one: `Colors.gray.100`.
 */
function inClass(token: string): string {
  const own = /^[A-Za-z]\w*\./.test(token) ? token.replace(/^\w+\./, "").replace(/^((colors?|palette)\.)+/, "").replace(/\.shade/, " ").replace(/\.(?=\d+$)/, "")
    : token.replace(/^k([A-Z])(?=\w*Color$)/, (_, first: string) => first.toLowerCase())
  // There is nothing else that `strangeTheme.color` says.
  return own === "color" ? token : /^([A-Z][A-Z\d_]+|[a-z]+(_[a-z\d]+)+)$/.test(own) ? own.toLowerCase().replaceAll("_", "-") : own
}
/** "primary/90", or a colour that is written out: "[#ff5500]". */
export function colorWords(value: string) {
  if (/gradient\(/.test(value)) return "Градиент"
  const [written, opacity] = value.split("/")
  const own = inClass(written)
  // What Flutter calls `primaryColor` is there beside its `primary`. A project has only one of them.
  const plain = own.replace(/(Color|-color)$/, "")
  const token = (own !== written || !known(COLORS, own)) && known(COLORS, plain) ? plain : own.replace(/(?<=[a-z])Color(?=[A-Z])/, "")
  // Dart and JavaScript write such a name as one word: `textPrimary`.
  const [first, ...rest] = /^[a-z]+([A-Z][a-z]+)*\d*$/.test(token) ? token.split(/(?=[A-Z])|(?<=[a-z])(?=\d)/).map((part) => part.toLowerCase()) : token.split(/[-.]/)
  const after = rest.map((part) => (/^\d+$/.test(part) ? ` ${part}` : SHADES[part] && `, ${SHADES[part]}`))
  const under = first === "on" && known(COLORS, small(token.slice(2)))
  // What is no colour by itself may be a thing that has one: `button-border`.
  const of = known(COLORS, first) ?? known(THINGS, first)
  const name = stockWords(written) ?? partWords(written) ?? known(COLORS, token) ?? (under ? `Текст на «${under}»` : of && after.every(Boolean) ? of + after.join("") : (tintWords(token) ?? token.replace(/^\[(.+)\]$/, "$1")))
  return opacity ? `${name} ${opacity}%` : name
}

/** The class or the object that a colour is in: `AppColors.surface`, `theme.surface`. */
const homeOf = (name: string) => name.match(/^(\w+)\./)?.[1]
/**
 * What to call each of these colours. Those that would go by the same words are told apart by where they are, "Поверхность (AppColors)", or else by
 * what the code calls them: `primary` and `primary-color`.
 */
export function wordsAmong(names: string[]) {
  const same = new Map<string, string[]>()
  for (const name of names) same.set(colorWords(name), [...(same.get(colorWords(name)) ?? []), name])
  return (name: string) => {
    const words = colorWords(name)
    const others = (same.get(words) ?? []).filter((one) => one !== name)
    const near = others.filter((one) => homeOf(one) === homeOf(name))
    if (!others.length || (!homeOf(name) && near.every((one) => one.length > name.length))) return words
    return `${words} (${near.length ? rawName(name) : homeOf(name)})`
  }
}

/** `onSurface`, `muted-foreground`, `primaryText` */
export const isInk = (name: string) => (/^[a-z]\w*Theme\./.test(name) ? OF_INK.test(name) : /^on[A-Z]|(^|-)(foreground|fg|text)$|^text[A-Z.-]|[a-z]Text$/.test(inClass(name).replace(/(Color|-color)$/, "")))
/** White may be the ground of a card, and what the words on a button have. Of colours that look the same this is the one meant for words, or for what they stand on. */
export const namesake = (names: string[], ink: boolean): string | undefined => names.find((name) => isInk(name) === ink) ?? names[0]

/** Styles of text in the theme of Material, and which form of an adjective goes with the name. */
const TYPES: Record<string, [name: string, form: 0 | 1]> = { display: ["Вывеска", 1], headline: ["Заголовок страницы", 0], title: ["Заголовок блока", 0], body: ["Текст", 0], label: ["Подпись", 1] }
const LARGE: Record<string, [string, string]> = { Large: ["крупный", "крупная"], Medium: ["средний", "средняя"], Small: ["мелкий", "мелкая"] }
/** `titleLarge` of the theme, or `AppText.title` that the project has made itself. */
export function typeWords(code: string) {
  const own = code.split(".").at(-1)!
  const [, kind, size] = own.match(/^(display|headline|title|body|label)(Large|Medium|Small)$/) ?? []
  if (!kind) return own
  const [name, form] = TYPES[kind]
  return `${name}, ${LARGE[size][form]}`
}

export const cornerName = (name: string) => known(CORNERS, name) ?? (name || "Обычные")

/** A colour of the palette the way a person would call it: `--blue-600` is "blue-600". */
export const rawName = (name: string) => name.replace(/^--(color-)?/, "")

/** For the tooltip of such words: what the code calls it, and what the developers have written about it. */
export const inCode = (said: string, code: string | number, note?: string) => [said !== String(code) && code, note].filter(Boolean).join(": ") || undefined
