import { Languages, LoaderCircle } from "lucide-react"

import type { Send } from "@/App"
import { Button } from "@/components/ui/button"
import type { Model } from "@/lib/api"
import { cn } from "@/lib/utils"
import { leftIn } from "@/lib/words"

/** Languages that a change of words has not reached. */
export const stayed = (left: string[]) => `${left.join(", ")} ${left.length > 1 ? "остались прежними" : "остался прежним"}`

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
  const all = leftIn(model.edits)
  if (!(left ?? all).length) return null
  return (
    <div data-rest="" className={cn("flex flex-wrap items-center justify-between text-xs text-muted-foreground", className)}>
      <span className="text-pretty">{left ? stayed(left) : `На ${all.join(", ")} слова прежние`}</span>
      <TranslateButton model={model} send={send} quiet className="-mr-1.5 px-1.5" />
    </div>
  )
}
