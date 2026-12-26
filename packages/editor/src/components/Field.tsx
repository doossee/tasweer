import type { ReactNode } from "react"
import { useEffect, useState } from "react"

import { Input } from "@/components/ui/input"

/** A labelled line of the inspector. */
export function Field({ label, note, children }: { label: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div data-field={label} className="grid grid-cols-5 items-center gap-2">
      <div className="col-span-2 text-xs text-subtle">
        {label}
        {note && <div className="text-muted-foreground">{note}</div>}
      </div>
      <div className="col-span-3 min-w-0">{children}</div>
    </div>
  )
}

/** Saves on Enter or when the field loses focus, so one phrase is one edit. */
export function TextField({ label, value, onCommit }: { label: string; value: string; onCommit(value: string): void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const commit = () => {
    if (draft !== value) onCommit(draft)
  }
  return (
    <Field label={label}>
      <Input aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
    </Field>
  )
}
