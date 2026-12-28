import { useEffect, useState } from "react"

import { TextField } from "@/components/Field"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { findPhrases, type EditInput, type ElementInfo, type Phrase } from "@/lib/api"

type Props = {
  el: ElementInfo
  /** Texts of the element as they are on screen. */
  shown: string[]
  /** Words from all over the page. */
  page: string[]
  /** Changes with every draft, so the fields follow undo. */
  version: string
  onStage(edit: EditInput): void
}

/** Texts that come from translation files, in all languages at once. */
export function PhraseFields({ el, shown, page, version, onStage }: Props) {
  const [found, setFound] = useState<{ locale: string | null; phrases: Phrase[] }>({ locale: null, phrases: [] })
  const query = JSON.stringify({ keys: el.phrases, texts: shown, page })
  useEffect(() => {
    let alive = true
    findPhrases(JSON.parse(query)).then((r) => alive && setFound(r), () => {})
    return () => {
      alive = false
    }
  }, [query, version])
  if (!found.phrases.length) return null
  return (
    <PanelSection data-section="phrases">
      <PanelTitle>Переводы</PanelTitle>
      {found.phrases.map((p) => (
        <div key={p.key + Object.values(p.at)[0].space} className="flex flex-col gap-1.5">
          <PanelNote className="truncate font-mono" title={p.key}>
            {p.key}
          </PanelNote>
          {/* The language that is on screen goes first. */}
          {Object.entries(p.values)
            .sort(([a], [b]) => Number(b === found.locale) - Number(a === found.locale))
            .map(([locale, value]) => (
              <TextField key={locale} label={locale} value={value} onCommit={(v) => onStage({ type: "locale", ...p.at[locale], locale, value: v })} />
            ))}
        </div>
      ))}
      <PanelNote>Фраза изменится везде, где она стоит. Части в фигурных скобках подставляет код.</PanelNote>
    </PanelSection>
  )
}
