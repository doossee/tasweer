// What Claude does and says right now. It changes many times a second, so it goes past the model
// and redraws nothing but the lines that show it.
import { useSyncExternalStore } from "react"

import type { TalkNews } from "@/lib/api"

const talks = new Map<string, TalkNews>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function hear(news: TalkNews) {
  talks.set(news.id, { ...talks.get(news.id), ...news })
  listeners.forEach((l) => l())
}

export const useLive = (id: string | undefined) => useSyncExternalStore(subscribe, () => (id ? talks.get(id) : undefined))
