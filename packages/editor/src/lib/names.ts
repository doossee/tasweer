// What the code names in English, in the words of the person: settings of components, their usual values and the colours of a design system.

const PROPS: Record<string, string> = {
  variant: "Вариант", size: "Размер", tone: "Тон", color: "Цвет", align: "Выравнивание", side: "Сторона", orientation: "Направление", type: "Тип",
  title: "Заголовок", subtitle: "Подзаголовок", label: "Подпись", description: "Описание", text: "Текст", value: "Значение", hint: "Подсказка", placeholder: "Подсказка в поле", message: "Сообщение", error: "Ошибка",
  icon: "Иконка", src: "Адрес картинки", alt: "Описание картинки", href: "Адрес ссылки", to: "Куда ведёт", "aria-label": "Имя для чтения вслух",
  open: "Открыто", active: "Активно", selected: "Выбрано", checked: "Отмечено", loading: "Загрузка", disabled: "Недоступно", required: "Обязательно", readOnly: "Только чтение", empty: "Пусто",
  fill: "Заливка", stroke: "Цвет линий", strokeWidth: "Толщина линий", width: "Ширина", height: "Высота", minWidth: "Ширина не меньше", maxWidth: "Ширина не больше", minHeight: "Высота не меньше", maxHeight: "Высота не больше",
  count: "Количество", total: "Всего", percent: "Процент", progress: "Прогресс", danger: "Опасное действие",
  heading: "Заголовок", caption: "Подпись", body: "Текст", content: "Текст", quote: "Цитата", question: "Вопрос", answer: "Ответ", price: "Цена", period: "Период", date: "Дата", time: "Время", hours: "Часы работы",
  address: "Адрес", city: "Город", phone: "Телефон", email: "Почта", author: "Автор", image: "Картинка", photo: "Фото", link: "Ссылка", url: "Ссылка", button: "Кнопка", cta: "Кнопка",
}

const TONES: Record<string, string> = {
  primary: "Главный", secondary: "Второстепенный", accent: "Акцент", muted: "Приглушённый", neutral: "Нейтральный", success: "Успех", warning: "Внимание", danger: "Опасность", destructive: "Опасное действие", error: "Ошибка", info: "Сведения",
}

const VALUES: Record<string, string> = {
  ...TONES,
  default: "Обычный", outline: "Контурный", ghost: "Прозрачный", link: "Как ссылка", solid: "Сплошной", soft: "Мягкий",
  xs: "Очень маленький", sm: "Маленький", md: "Средний", lg: "Большой", xl: "Очень большой", icon: "Под иконку",
  left: "Слева", right: "Справа", top: "Сверху", bottom: "Снизу", start: "В начале", center: "По центру", end: "В конце", horizontal: "В ряд", vertical: "В колонку", none: "Нет", auto: "Авто",
}

const COLORS: Record<string, string> = {
  ...TONES,
  background: "Фон страницы", foreground: "Основной текст", "muted-foreground": "Приглушённый текст", card: "Карточка", popover: "Всплывающее окно", border: "Линии и рамки", input: "Поле ввода", ring: "Обводка в фокусе",
  divider: "Разделитель", overlay: "Затемнение", shadow: "Тень", surface: "Поверхность", sidebar: "Боковое меню", chart: "График",
}
/** What stands after the name of a colour: `primary-foreground`, `success-bg`. */
const SHADES: Record<string, string> = { foreground: "текст", fg: "текст", background: "фон", bg: "фон", border: "рамка", ring: "обводка", fill: "заливка", hover: "при наведении", primary: "главный", accent: "акцент" }

/** Where such corners are, or how large they are. */
const CORNERS: Record<string, string> = {
  xs: "Очень маленькие", sm: "Маленькие", md: "Средние", lg: "Большие", xl: "Очень большие",
  card: "Карточки", control: "Кнопки и поля", button: "Кнопки", input: "Поля", field: "Поля", badge: "Метки", dialog: "Окна", modal: "Окна", popover: "Всплывающие окна", image: "Картинки",
}

const known = (list: Record<string, string>, name: string) => (Object.hasOwn(list, name) ? list[name] : null)

/** `isLoading` is the same as `loading`. */
export const propName = (name: string) => known(PROPS, name.replace(/^is([A-Z])/, (_, first) => first.toLowerCase())) ?? name
/** `icon-sm` is made of two known words. */
export const valueName = (value: string | number) => {
  const words = String(value).split("-").map((part) => known(VALUES, part))
  return words.every(Boolean) ? words.map((word, i) => (i ? word!.toLowerCase() : word)).join(", ") : String(value)
}

/** "primary/90", or a colour that is written out: "[#ff5500]". */
export function colorWords(value: string) {
  const [token, opacity] = value.split("/")
  const [first, ...rest] = token.split("-")
  const after = rest.map((part) => (/^\d+$/.test(part) ? ` ${part}` : SHADES[part] && `, ${SHADES[part]}`))
  const name = known(COLORS, token) ?? (known(COLORS, first) && after.every(Boolean) ? COLORS[first] + after.join("") : token.replace(/^\[(.+)\]$/, "$1"))
  return opacity ? `${name} ${opacity}%` : name
}

export const cornerName = (name: string) => known(CORNERS, name) ?? (name || "Обычные")

/** A colour of the palette the way a person would call it: `--blue-600` is "blue-600". */
export const rawName = (name: string) => name.replace(/^--(color-)?/, "")

/** For the tooltip of such words: what the code calls it, and what the developers have written about it. */
export const inCode = (said: string, code: string | number, note?: string) => [said !== String(code) && code, note].filter(Boolean).join(": ") || undefined
