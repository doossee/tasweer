import { useEffect, useState } from "react"

import { TextField } from "@/components/Field"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { findPhrases, type EditInput, type ElementInfo, type Phrase } from "@/lib/api"

type Props = {
  el: ElementInfo
  /** Texts of the element as they are on screen. */
  shown: string[]
  /** Changes with every draft, so the fields follow undo. */
  version: string
  onStage(edit: EditInput): void
}

/** Texts that come from translation files, in all languages at once. */
export function PhraseFields({ el, shown, version, onStage }: Props) {
  const [found, setFound] = useState<{ locales: string[]; phrases: Phrase[] }>({ locales: [], phrases: [] })
  const query = JSON.stringify({ keys: el.phrases, texts: shown })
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
        <div key={`${p.space} ${p.key}`} className="flex flex-col gap-1.5">
          <PanelNote className="truncate font-mono">{p.key}</PanelNote>
          {Object.entries(p.values).map(([locale, value]) => (
            <TextField key={locale} label={locale} value={value} onCommit={(v) => onStage({ type: "locale", space: p.space, path: p.path, locale, value: v })} />
          ))}
        </div>
      ))}
      <PanelNote>Фраза изменится везде, где она стоит. Части в фигурных скобках подставляет код.</PanelNote>
    </PanelSection>
  )
}
