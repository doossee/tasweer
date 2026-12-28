import { ChevronDown, FileCheck, Send as SendIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RowButton } from "@/components/ui/row-button"

type Props = {
  /** There is nobody to send the edits to, or they are on their way already: the button writes them at once. */
  direct: boolean
  target: string | null
  checking: boolean
  disabled: boolean
  /** Everything there is has been sent. */
  sent: boolean
  onApply(): void
  onSend(): void
}

/** What to do with the edits: put them into the files here, or offer them to the others. */
export function ApplyButton({ direct, target, checking, disabled, sent, onApply, onSend }: Props) {
  const label = checking ? "Проверяю" : "Применить"
  if (direct)
    return (
      <Button size="sm" className="ml-1" disabled={disabled} onClick={onApply}>
        {label}
      </Button>
    )
  const way = (name: string, about: string, Icon: LucideIcon, act: () => void, off = false) => (
    <PopoverClose asChild>
      <RowButton size="lg" disabled={off} className="items-start px-2 disabled:opacity-40" onClick={act}>
        <Icon className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-foreground">{name}</span>
          <span className="text-xs text-pretty text-muted-foreground">{about}</span>
        </span>
      </RowButton>
    </PopoverClose>
  )
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant={sent ? "secondary" : "default"} className="ml-1 gap-1 pr-1.5" disabled={disabled}>
          {label}
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        {way("Записать в файлы", "Правки появятся в коде на этом компьютере", FileCheck, onApply)}
        {way("Отправить на проверку", sent ? "Всё уже отправлено" : `Проверки проекта и запрос на слияние${target ? ` в ${target}` : ""}. Ваши файлы не меняются`, SendIcon, onSend, sent)}
      </PopoverContent>
    </Popover>
  )
}
