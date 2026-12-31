import { useState } from "react"

import { Field, TextField } from "@/components/Field"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import type { ElementInfo, Prop } from "@/lib/api"
import { inCode, propName, propWords, valueName } from "@/lib/names"

/** More switches than this, and those that nobody has touched wait in the list. */
const MANY = 6

type Value = string | number | boolean | null
type Props = {
  el: ElementInfo
  props: Prop[]
  /** Null takes the prop away. */
  onChange(name: string, value: Value): void
}

/** What one copy of a component or a tag can be told. */
export function PropFields({ el, props, onChange }: Props) {
  const [adding, setAdding] = useState<string | null>(null)
  const few = props.filter((p) => p.kind === "flag").length <= MANY
  const isShown = (p: Prop) => p.name in el.props || p.name === adding || p.kind === "choice" || (p.kind === "flag" && few) || p === WANTED
  // What has a name that says something is more likely to be looked for.
  const missing = props.filter((p) => !isShown(p)).sort((a, b) => Number(!propWords(a.name)) - Number(!propWords(b.name)))
  const set = (p: Prop, value: Value) => {
    setAdding(null)
    onChange(p.name, value)
  }
  return (
    <>
      {props.filter(isShown).map((p) => {
        const given = el.props[p.name]
        const label = propName(p.as ?? p.name)
        const title = inCode(label, p.name, p.note)
        if (p.kind === "flag") {
          const usual = p.fallback === true
          return (
            <Field key={p.name} label={label} title={title}>
              <Switch aria-label={label} checked={given === undefined ? usual : given !== false && given !== "false"} onCheckedChange={(on) => set(p, p.optional && on === usual ? null : on)} />
            </Field>
          )
        }
        if (p.kind === "choice")
          return (
            <Field key={p.name} label={label} title={title}>
              <Select value={String(given ?? p.fallback ?? "")} onValueChange={(v) => set(p, p.values!.find((o) => String(o) === v)!)}>
                <SelectTrigger aria-label={label}>Выберите</SelectTrigger>
                <SelectContent>
                  {p.values!.map(String).map((v) => (
                    <SelectItem key={v} value={v} title={inCode(valueName(v), v)}>
                      {valueName(v)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )
        const number = p.kind === "number"
        return (
          <TextField
            key={p.name}
            label={label}
            title={title}
            value={String(given ?? "")}
            placeholder={p === WANTED ? "Что на ней видно" : undefined}
            focus={p.name === adding}
            onLeave={() => setAdding(null)}
            onCommit={(typed) => {
              // Many write a fraction with a comma.
              const v = number ? typed.replace(",", ".") : typed
              if (number && v.trim() && Number.isNaN(Number(v))) return
              set(p, !v.trim() && p.optional ? null : number ? Number(v) : v)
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
              <SelectItem key={p.name} value={p.name} title={inCode(propName(p.name), p.name, p.note)}>
                {propName(p.name)}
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
  const list = known ?? TAGS[el.tag] ?? []
  const isWord = (name: string) => !HIDDEN.includes(name) && !list.some((p) => p.name === name)
  const others = Object.entries(el.props).filter(([name, value]) => typeof value === "string" && isWord(name) && !(DRAWN.test(`${name} ${value}`) && !known))
  return [...list.filter((p) => !p.isLook), ...others.map(([name]) => ({ ...word(name), optional: false }))]
}
