import { useSyncExternalStore } from "react"

import en from "@/i18n/en.json"
import ru from "@/i18n/ru.json"

/** The smallest thing that works like i18next, so the demo has texts outside the markup. */
const messages = { ru, en }
export type Language = keyof typeof messages

const listeners = new Set<() => void>()
let language: Language = "ru"

export function setLanguage(next: Language) {
  language = next
  document.documentElement.lang = next
  listeners.forEach((l) => l())
}

export function useTranslation() {
  const lang = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => language
  )
  const t = (key: string, values: Record<string, string> = {}) => {
    const text = key.split(".").reduce<unknown>((at, k) => (at as Record<string, unknown> | undefined)?.[k], messages[lang])
    return String(text ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => values[name] ?? "")
  }
  return { t, language: lang }
}
