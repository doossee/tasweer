import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react"

import { Input } from "@/components/ui/input"

/** A labelled line of the inspector. */
export function Field({ label, title, note, children }: { label: string; /** Shown on hover. */ title?: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div data-field={label} title={title} className="grid grid-cols-5 items-center gap-2">
      <div className="col-span-2 text-xs text-subtle">
        {label}
        {note && <div className="text-muted-foreground">{note}</div>}
      </div>
      <div className="col-span-3 min-w-0">{children}</div>
    </div>
  )
}

/** Saves on Enter or when the field loses focus, so one phrase is one edit. Esc brings back what was there, and then leaves the field. */
export function TextField({ label, title, value, focus, onLeave, required, onCommit }: { label: string; title?: string; value: string; /** Takes the keyboard as soon as it appears. */ focus?: boolean; /** Left as it was. */ onLeave?(): void; /** Cannot be left empty. */ required?: boolean; onCommit(value: string): void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const commit = () => {
    if (required && !draft.trim()) setDraft(value)
    else if (draft !== value) onCommit(draft)
    else onLeave?.()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") commit()
    if (e.key === "Escape") draft === value ? e.currentTarget.blur() : setDraft(value)
  }
  return (
    <Field label={label} title={title}>
      <Input autoFocus={focus} aria-label={label} data-given={draft === value || undefined} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKeyDown} />
    </Field>
  )
}
