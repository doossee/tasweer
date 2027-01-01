import { useState } from "react"

import { Field, TextField } from "@/components/Field"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import type { ElementInfo, Prop, Setting } from "@/lib/api"
import { settingsOfPart } from "@/lib/charts"
import { inCode, propName, propWords, valueOf } from "@/lib/names"

/** More switches than this, and those that nobody has touched wait in the list. */
const MANY = 6

const labelOf = (p: Prop) => p.label ?? propName(p.as ?? p.name)
const isKnown = (p: Prop) => Boolean(p.label ?? propWords(p.as ?? p.name))
const wordOf = (p: Prop, value: string) => p.words?.[value] ?? valueOf(value, p.name)

/** Stands for no value of its own in a list. */
const USUAL = "(как обычно)"
type Props = {
  el: Pick<ElementInfo, "props">
  props: Prop[]
  /** Null takes the prop away. */
  onChange(name: string, value: Setting): void
}

/** What one copy of a component or a tag can be told. */
export function PropFields({ el, props, onChange }: Props) {
  const [adding, setAdding] = useState<string | null>(null)
  const few = props.filter((p) => p.kind === "flag").length <= MANY
  const isShown = (p: Prop) => p.name in el.props || p.name === adding || p.kind === "choice" || (p.kind === "flag" && few) || p.label || p === WANTED
  // What has a name that says something is more likely to be looked for.
  const missing = props.filter((p) => !isShown(p)).sort((a, b) => Number(!isKnown(a)) - Number(!isKnown(b)))
  const set = (p: Prop, value: Setting) => {
    setAdding(null)
    onChange(p.name, value)
  }
  return (
    <>
      {props.filter(isShown).map((p) => {
        const given = el.props[p.name]
        const label = labelOf(p)
        const title = inCode(label, p.name, p.note)
        if (p.kind === "flag") {
          const usual = p.fallback === true
          return (
            <Field key={p.name} label={label} title={title}>
              <Switch aria-label={label} checked={given === undefined ? usual : given !== false && given !== "false"} onCheckedChange={(on) => set(p, p.optional && on === usual ? null : on)} />
            </Field>
          )
        }
        if (p.kind === "choice") {
          // One that nobody has to choose can be left again.
          const isLeft = p.optional && p.fallback === null
          return (
            <Field key={p.name} label={label} title={title}>
              <Select value={String(given ?? p.fallback ?? (isLeft ? USUAL : ""))} onValueChange={(v) => set(p, v === USUAL ? null : p.values!.find((o) => String(o) === v)!)}>
                <SelectTrigger aria-label={label}>Выберите</SelectTrigger>
                <SelectContent>
                  {isLeft && <SelectItem value={USUAL}>Как обычно</SelectItem>}
                  {p.values!.map(String).map((v) => (
                    <SelectItem key={v} value={v} title={inCode(wordOf(p, v), v)}>
                      {wordOf(p, v)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )
        }
        const number = p.kind === "number"
        return (
          <TextField
            key={p.name}
            label={label}
            title={title}
            value={String(given ?? "")}
            placeholder={p === WANTED ? "Что на ней видно" : p.label && "Как обычно"}
            focus={p.name === adding}
            onLeave={() => setAdding(null)}
            onCommit={(typed) => {
              // Many write a fraction with a comma.
              const v = number ? typed.replace(",", ".") : typed
              if (number && v.trim() && Number.isNaN(Number(v))) return
              set(p, !v.trim() && p.optional ? null : number || (p.numbers && v.trim() && !Number.isNaN(Number(v))) ? Number(v) : v)
            }}
          />
        )
      })}
      {missing.length > 0 && (
        <Select key={missing.length} onValueChange={setAdding}>
          <SelectTrigger aria-label="Добавить настройку" className="border-dashed bg-transparent">
            Добавить
          </SelectTrigger>
          <SelectContent>
            {missing.map((p) => (
              <SelectItem key={p.name} value={p.name} title={inCode(labelOf(p), p.name, p.note)}>
                {labelOf(p)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </>
  )
}

const word = (name: string): Prop => ({ name, kind: "text", optional: true, fallback: null })
const sign = (name: string): Prop => ({ name, kind: "flag", optional: true, fallback: null })
/** What a picture shows, for those who cannot see it. One that says nothing of that is asked about it. */
const WANTED = word("alt")
/** Apps on React Native had this before, and it counts more there. */
const SAID = "accessibilityLabel"
/** The same for plain tags, where no type tells what there is to say. */
const TAGS: Record<string, Prop[]> = {
  img: [WANTED, word("src")],
  a: [word("href"), word("title")],
  Link: [word("to"), word("title")],
  NavLink: [word("to"), word("title")],
  RouterLink: [word("to"), word("title")],
  NuxtLink: [word("to"), word("title")],
  NuxtLinkLocale: [word("to"), word("title")],
  NuxtImg: [WANTED, word("src")],
  NuxtPicture: [WANTED, word("src")],
  button: [sign("disabled"), word("title"), word("aria-label")],
  input: [word("placeholder"), sign("disabled"), sign("required")],
  textarea: [word("placeholder"), sign("disabled"), sign("required")],
}

/** Words the code hands over as they are, for props that no type tells about. */
const HIDDEN = ["key", "type", "role", "id", "htmlFor", "path", "name", "className"]

/** How a drawing is drawn is no matter of words, and neither is a colour that is none. */
const DRAWN = /^(xmlns|viewBox|preserveAspectRatio|focusable|aria-hidden|d|points|(fill|clip)(Rule|Path)|(fill|stroke) (none|currentColor))( |$)/

export function propsOf(el: ElementInfo, known: Prop[] | undefined): Prop[] {
  if (el.chart) return settingsOfPart(el)
  const list = (known ?? TAGS[el.tag] ?? []).flatMap((p) => (!el.picture || p.name !== WANTED.name ? p : SAID in el.props ? [] : WANTED))
  const isWord = (name: string) => !HIDDEN.includes(name) && !list.some((p) => p.name === name)
  const others = Object.entries(el.props).filter(([name, value]) => typeof value === "string" && isWord(name) && !(DRAWN.test(`${name} ${value}`) && !known))
  return [...list.filter((p) => !p.isLook), ...others.map(([name]) => ({ ...word(name), optional: false }))]
}
