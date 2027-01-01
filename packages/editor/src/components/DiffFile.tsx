import { cva } from "class-variance-authority"
import { useState } from "react"
import { ChevronRight } from "lucide-react"

import { keptUrl, type FileGone, type FilePatch, type FilePicture, type FileWeight } from "@/lib/api"
import { weightOf } from "@/lib/words"
import { cn } from "@/lib/utils"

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

/** A changed file: its name with the size of the change, and under it the code, or the picture. */
export function DiffFile({ file, folded = false, ...made }: (FilePatch | FilePicture | FileGone | FileWeight) & { folded?: boolean }) {
  const [open, setOpen] = useState(!folded)
  const lines = "patch" in made ? parsePatch(made.patch) : []
  const count = (kind: Line["kind"]) => lines.filter((l) => l.kind === kind).length
  const weight = "picture" in made ? made.picture.bytes : "weight" in made ? made.weight : null
  const hasMore = "patch" in made || "picture" in made
  return (
    <section data-diff="" className="min-w-0 shrink-0 overflow-hidden rounded-lg border">
      <button type="button" disabled={!hasMore} aria-expanded={hasMore ? open : undefined} title={file} className="flex h-8 w-full items-center gap-2 px-2.5 text-left font-mono text-xs text-subtle outline-none not-disabled:hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" onClick={() => setOpen(!open)}>
        <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-90", !hasMore && "invisible")} />
        {/* The end of a path says more than its beginning. */}
        <span className="min-w-0 flex-1 truncate">{file.split("/").slice(-2).join("/")}</span>
        {"gone" in made ? (
          <span className="text-destructive">удалится</span>
        ) : weight !== null ? (
          <span className="text-muted-foreground tabular-nums">{weightOf(weight)}</span>
        ) : (
          <>
            <span className="text-success tabular-nums">+{count("added")}</span>
            <span className="text-destructive tabular-nums">−{count("removed")}</span>
          </>
        )}
      </button>
      {open && "picture" in made && (
        <div className="grid place-items-center border-t p-3">
          <img src={keptUrl(made.picture.kept)} alt={file} className="see-through max-h-48 max-w-full rounded-md object-contain" />
        </div>
      )}
      {open && "patch" in made && <div className="overflow-x-auto border-t py-1.5 font-mono text-xs leading-5">
        {lines.map((line, i) => (
          <div key={i} className={lineVariants({ kind: line.kind })}>
            {line.kind !== "gap" && (
              <>
                <span className="w-10 shrink-0 pr-3 text-right text-muted-foreground tabular-nums select-none">{line.now ?? line.old}</span>
                <span className="pr-4 whitespace-pre">{line.text || " "}</span>
              </>
            )}
          </div>
        ))}
      </div>}
    </section>
  )
}
