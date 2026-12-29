/** The page's code reads this key before the site starts, see packages/tasweer/src/states.js. Where the pages are made on a server, that one knows it by a cookie, see front.js. */
const KEY = "tasweer-state"
/** All sites of this computer have the same cookies, whatever port they are at. */
const COOKIE = `${KEY}-${location.port}`

export type PageState = "usual" | "empty" | "error" | "loading"

export const STATES: Record<PageState, { label: string; note: string }> = {
  usual: { label: "Как есть", note: "Данные приходят как обычно" },
  empty: { label: "Пусто", note: "Списки приходят без записей" },
  error: { label: "Ошибка", note: "Сервер отвечает ошибкой" },
  loading: { label: "Загрузка", note: "Ответ не приходит" },
}
export const ORDER = Object.keys(STATES) as PageState[]

export function keepState(state: PageState) {
  if (state === "usual") sessionStorage.removeItem(KEY)
  else sessionStorage.setItem(KEY, state)
  document.cookie = `${COOKIE}=${state === "usual" ? "" : state}; path=/; SameSite=Strict${state === "usual" ? "; max-age=0" : ""}`
}

type Seen = { state: PageState; caught: number; waited?: boolean }

/** Why nothing on the page shows this state. Null when something does, and while the page is still in another one. */
export function whyIdle(doc: Document | undefined, state: PageState): string | null {
  const seen = (doc?.defaultView as (Window & { tasweerState?: Seen }) | null | undefined)?.tasweerState
  if (seen?.state !== state || seen.caught) return null
  return seen.waited
    ? "Сайт показывает эту страницу, только когда данные уже пришли, поэтому загрузку на ней не увидеть"
    : "Эта страница не запрашивает данные по сети, поэтому другого её состояния здесь не показать"
}
