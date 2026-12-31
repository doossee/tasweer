import { useEffect, useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"
import { slotsOf } from "tasweer/slots"

import type { Send } from "@/App"
import { TextInput } from "@/components/Field"
import { RestNote } from "@/components/RestNote"
import { PanelNote, PanelSection, PanelTitle } from "@/components/ui/panel"
import { RowButton } from "@/components/ui/row-button"
import { findPhrases, findWords, type EditInput, type ElementInfo, type Model, type Phrase } from "@/lib/api"
import { CALLED } from "@/lib/called"
import { isFlutter } from "@/lib/flutter"
import { useKept } from "@/lib/kept"
import { cn } from "@/lib/utils"
import { leftIn, places } from "@/lib/words"

type Props = {
  model: Model
  el: ElementInfo
  /** The names that the code asks for its texts by. */
  keys: string[]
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
export function PhraseFields({ model, el, keys, shown, files, page, send, onStage }: Props) {
  /** `written`: the words are in the code itself, and a double click on the site finds them. */
  const [found, setFound] = useState<{ locale: string | null; phrases: Phrase[]; written?: boolean } | null>(null)
  const [all, setAll] = useKept("languages", false)
  /** Changes with every draft, so the fields follow undo. */
  const version = model.edits.map((e) => e.uid + (e.type === "locale" ? e.value : "")).join()
  const query = JSON.stringify({ keys, texts: shown, files, page, ids: [el.id] })
  useEffect(() => {
    let alive = true
    const ask = async () => {
      const found = await findPhrases(JSON.parse(query))
      const { literals } = found.phrases.length || !shown.length ? { literals: [] } : await findWords({ text: shown[0], keys, files, page })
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
        <PanelNote>{found.written ? `Этот текст меняется двойным щелчком прямо ${CALLED.at}.` : "Этих слов нет в коде: они приходят из данных. А их вид меняется как обычно."}</PanelNote>
      </PanelSection>
    ) : null
  const leftOf = (p: Phrase) => leftIn(model.edits.filter((e) => e.type === "locale" && p.at[e.locale]?.space === e.space && p.at[e.locale].path.join() === e.path.join()))
  const isRead = (l: string) => !locale || l === locale
  const others = [...new Set(phrases.flatMap((p) => Object.keys(p.values)))].filter((l) => l !== locale)
  // On a site that is somebody's address in the net.
  const slots = phrases.flatMap((p) => Object.values(p.values).flatMap(slotsOf)).filter((slot) => isFlutter(model) || !slot.startsWith("@"))
  return (
    <PanelSection data-section="phrases">
      <PanelTitle>Тексты</PanelTitle>
      {phrases.map((p) => {
        const own = locale && locale in p.values ? [locale] : []
        const languages = own.length && !all ? own : [...own, ...others.filter((l) => l in p.values)]
        const lines = languages.flatMap((locale) => [
          { name: locale, value: p.values[locale], at: { ...p.at[locale], locale, ...(!isRead(locale) && { aside: true }) } },
          ...((isRead(locale) && p.forms) || []).map(({ like, value, at }) => ({ name: `для ${like}`, value, at: { ...at, locale } })),
        ])
        /** The one on the site needs no name when it is alone. */
        const named = lines.length > 1 || !own.length
        return (
          <div key={p.key + Object.values(p.at)[0].space} title={p.key} className="flex flex-col gap-1.5">
            <div className={cn(named && "grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1.5")}>
              {lines.map(({ name, value, at }) => (
                <div key={name} data-field={name} className="contents">
                  {named && <span className="text-xs text-subtle">{name}</span>}
                  <TextInput label={`Текст, ${name}`} value={value} onCommit={(value) => onStage({ type: "locale", ...at, value, ids: [el.id] })} />
                </div>
              ))}
            </div>
            {p.uses > 1 && <PanelNote>Стоит в {places(p.uses)} и изменится во всех.</PanelNote>}
            <RestNote model={model} left={leftOf(p)} send={send} />
          </div>
        )
      })}
      {locale && others.length > 0 && (
        <RowButton size="text" className="self-start text-xs text-muted-foreground" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          {all ? "Только этот язык" : `Другие языки: ${others.join(", ")}`}
        </RowButton>
      )}
      {slots.some((slot) => slot.startsWith("{")) ? <PanelNote>Части в фигурных скобках подставляет код.</PanelNote> : slots[0] && <PanelNote>{slots[0]} подставляет код.</PanelNote>}
    </PanelSection>
  )
}
