import { Languages, LoaderCircle } from "lucide-react"

import type { Send } from "@/App"
import { Button } from "@/components/ui/button"
import type { Model } from "@/lib/api"
import { cn } from "@/lib/utils"
import { leftIn } from "@/lib/words"

/** What a change of words has not reached: other languages, and the forms for other numbers. */
export const stayed = (left: string[]) => `прежние слова: ${left.join(", ")}`

/** Claude translates all such phrases of the set at once. */
export function TranslateButton({ model, send, quiet, className }: { model: Model; send: Send; quiet?: boolean; className?: string }) {
  const { busy } = model.translation
  return (
    <Button variant={quiet ? "ghost" : "secondary"} size="sm" className={className} disabled={busy} onClick={() => send("translate", {})}>
      {busy ? <LoaderCircle className="animate-spin" /> : !quiet && <Languages />}
      {busy ? "Claude переводит" : "Перевести с Claude"}
    </Button>
  )
}

/** The same in one line: about one phrase, or about all edits when no languages are given. */
export function RestNote({ model, left, className, send }: { model: Model; left?: string[]; className?: string; send: Send }) {
  const rest = left ?? leftIn(model.edits)
  if (!rest.length) return null
  return (
    <div data-rest="" className={cn("flex flex-wrap items-center justify-between text-xs text-muted-foreground", className)}>
      <span className="text-pretty first-letter:uppercase">{stayed(rest)}</span>
      <TranslateButton model={model} send={send} quiet className="-mr-1.5 px-1.5" />
    </div>
  )
}
