import { Fragment, useEffect, useState, type KeyboardEvent, type ReactNode } from "react"

import { Textarea } from "@/components/ui/textarea"

/** Names from the code are one long word: `maxVisibleItems`. */
const inParts = (name: string) => name.split(/(?<=[a-z])(?=[A-Z])/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)

/** A labelled line of the inspector. */
export function Field({ label, title, note, children }: { label: string; /** Shown on hover. */ title?: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div data-field={label} title={title} className="grid grid-cols-5 items-center gap-2">
      <div className="col-span-2 min-w-0 wrap-anywhere text-xs text-subtle">
        {inParts(label)}
        {note && <div className="text-muted-foreground">{note}</div>}
      </div>
      <div className="col-span-3 min-w-0">{children}</div>
    </div>
  )
}

type Words = {
  label: string
  value: string
  /** Seen while there are none. */
  placeholder?: string
  /** Takes the keyboard as soon as it appears. */
  focus?: boolean
  /** Left as it was. */
  onLeave?(): void
  /** Cannot be left empty. */
  required?: boolean
  onCommit(value: string): void
}

/**
 * Words of the site. The field grows with them, so all of them are in sight. Saves on Enter or when the field loses
 * focus, so one phrase is one edit. Esc brings back what was there, and then leaves the field.
 */
export function TextInput({ label, value, placeholder, focus, onLeave, required, onCommit }: Words) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  /** Only words that came in several lines may stay in several. */
  const lines = value.includes("\n")
  const commit = () => {
    if (required && !draft.trim()) setDraft(value)
    else if (draft !== value) onCommit(draft)
    else onLeave?.()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !(lines && e.shiftKey)) {
      e.preventDefault()
      commit()
    }
    if (e.key === "Escape") draft === value ? e.currentTarget.blur() : setDraft(value)
  }
  return (
    <Textarea
      rows={1}
      className="block min-h-8"
      autoFocus={focus}
      aria-label={label}
      placeholder={placeholder}
      data-given={draft === value || undefined}
      value={draft}
      onChange={(e) => setDraft(lines ? e.target.value : e.target.value.replace(/\s*\n\s*/g, " "))}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}

export const TextField = ({ title, ...words }: Words & { title?: string }) => (
  <Field label={words.label} title={title}>
    <TextInput {...words} />
  </Field>
)
