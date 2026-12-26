import { cva } from "class-variance-authority"
import { FileDiff } from "lucide-react"

import type { FilePatch } from "@/lib/api"

type Line = { kind: "same" | "added" | "removed" | "gap"; old?: number; now?: number; text: string }

function parsePatch(patch: string): Line[] {
  let old = 0
  let now = 0
  let first = true
  return patch.split("\n").flatMap((raw): Line[] => {
    const hunk = raw.match(/^@@ -(\d+)\S* \+(\d+)/)
    if (hunk) {
      old = Number(hunk[1])
      now = Number(hunk[2])
      const gap = !first
      first = false
      return gap ? [{ kind: "gap", text: "" }] : []
    }
    const text = raw.slice(1)
    if (raw[0] === "+") return [{ kind: "added", now: now++, text }]
    if (raw[0] === "-") return [{ kind: "removed", old: old++, text }]
    if (raw[0] === " ") return [{ kind: "same", old: old++, now: now++, text }]
    return []
  })
}

const lineVariants = cva("flex w-max min-w-full", {
  variants: { kind: { same: "", added: "bg-added", removed: "bg-removed", gap: "my-1 h-px bg-border" } },
})

export function DiffFile({ file, patch }: FilePatch) {
  return (
    <section className="min-w-0 shrink-0 overflow-hidden rounded-xl border">
      <h3 className="flex items-center gap-2 border-b px-3 py-2 font-mono text-xs text-subtle">
        <FileDiff className="size-3.5" />
        {file}
      </h3>
      <div className="overflow-x-auto py-1.5 font-mono text-xs leading-5">
        {parsePatch(patch).map((line, i) => (
          <div key={i} className={lineVariants({ kind: line.kind })}>
            {line.kind !== "gap" && (
              <>
                <span className="w-10 shrink-0 pr-3 text-right text-muted-foreground tabular-nums select-none">{line.now ?? line.old}</span>
                <span className="pr-4 whitespace-pre">{line.text || " "}</span>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
