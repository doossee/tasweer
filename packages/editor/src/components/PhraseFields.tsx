import { useEffect, useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"

import type { Send } from "@/App"
import { TextField } from "@/components/Field"
import { RestNote } from "@/components/RestNote"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { findPhrases, findWords, type EditInput, type ElementInfo, type Model, type Phrase } from "@/lib/api"
import { useKept } from "@/lib/kept"
import { leftIn, places } from "@/lib/words"

type Props = {
  model: Model
  el: ElementInfo
  /** Texts of the element as they are on screen. */
  shown: string[]
  /** Where the code around it is. */
  files: string[]
  /** Words from all over the page. */
  page: string[]
  send: Send
  onStage(edit: EditInput): void
}

/** Texts that come from translation files: in the language on screen, and in the others when they are asked for. */
export function PhraseFields({ model, el, shown, files, page, send, onStage }: Props) {
  /** `written`: the words are in the code itself, and a double click on the site finds them. */
  const [found, setFound] = useState<{ locale: string | null; phrases: Phrase[]; written?: boolean } | null>(null)
  const [all, setAll] = useKept("languages", false)
  /** Changes with every draft, so the fields follow undo. */
  const version = model.edits.map((e) => e.uid + (e.type === "locale" ? e.value : "")).join()
  const query = JSON.stringify({ keys: el.phrases, texts: shown, files, page, ids: [el.id] })
  useEffect(() => {
    let alive = true
    const ask = async () => {
      const found = await findPhrases(JSON.parse(query))
      const { literals } = found.phrases.length || !shown.length ? { literals: [] } : await findWords({ text: shown[0], keys: el.phrases, files, page })
      if (alive) setFound({ ...found, written: literals.length > 0 })
    }
    ask().catch(() => {})
    return () => {
      alive = false
    }
  }, [query, version])
  if (!found) return null
  const { locale, phrases } = found
  if (!phrases.length)
    return el.dynamicText && shown.length > 0 ? (
      <PanelSection>
        <PanelNote>{found.written ? "Текст собирается в коде. Измените его двойным щелчком на сайте." : "Этот текст приходит из данных. Измените его там, где он задан."}</PanelNote>
      </PanelSection>
    ) : null
  const leftOf = (p: Phrase) => leftIn(model.edits.filter((e) => e.type === "locale" && p.at[e.locale]?.space === e.space && p.at[e.locale].path.join() === e.path.join()))
  const others = [...new Set(phrases.flatMap((p) => Object.keys(p.values)))].filter((l) => l !== locale)
  return (
    <PanelSection data-section="phrases">
      <PanelTitle>Тексты</PanelTitle>
      {phrases.map((p) => (
        <div key={p.key + Object.values(p.at)[0].space} title={p.key} className="flex flex-col gap-1.5">
          {[locale, ...others].map(
            (l) =>
              l && l in p.values && (l === locale || all || !locale || !(locale in p.values)) && <TextField key={l} label={l} value={p.values[l]} onCommit={(value) => onStage({ type: "locale", ...p.at[l], locale: l, value, ids: [el.id], ...(locale && l !== locale && { aside: true }) })} />
          )}
          {p.uses > 1 && <PanelNote>Стоит в {places(p.uses)} и изменится во всех.</PanelNote>}
          <RestNote model={model} left={leftOf(p)} send={send} />
        </div>
      ))}
      {locale && others.length > 0 && (
        <RowButton size="text" className="self-start text-xs text-muted-foreground" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          {all ? "Только этот язык" : `Другие языки: ${others.join(", ")}`}
        </RowButton>
      )}
      {phrases.some((p) => Object.values(p.values).some((v) => /\{/.test(v))) && <PanelNote>Части в фигурных скобках подставляет код.</PanelNote>}
    </PanelSection>
  )
}
