import { useEffect, useRef, useState } from "react"
import { LoaderCircle, Mic, Square, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { PanelNote } from "@/components/ui/panel"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { Tooltip } from "@/components/ui/tooltip"
import { getSpeech, type Speech } from "@/lib/api"
import { useVoice } from "@/lib/voice"

export type VoiceButtonProps = {
  speech: Speech
  /** Names of components, to be written as in the code. */
  words: string[]
  /** Counts the presses of its key. */
  call: number
  say(text: string, bad?: boolean): void
  onText(text: string): void
}

const MB = 1_000_000
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

/** Speech in place of typing. The first press offers to download the model that understands it. */
export function VoiceButton({ speech, words, call, say, onText }: VoiceButtonProps) {
  const voice = useVoice(words, onText, (text) => say(text, true))
  const [offering, setOffering] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const recording = voice.state === "recording"
  const loading = speech.loaded !== null

  const press = () => {
    if (recording) return voice.stop()
    if (voice.state !== "idle") return
    if (!speech.ready) return setOffering(true)
    // The keyboard comes along: Enter ends the recording, and Esc drops it.
    button.current?.focus()
    voice.start()
  }
  const answered = useRef(call)
  useEffect(() => {
    if (call === answered.current) return
    answered.current = call
    press()
  }, [call])
  const download = () => getSpeech().catch((e: Error) => say(e.message, true))

  const label = recording ? "Закончить запись" : voice.state === "reading" ? "Распознаю речь" : "Сказать голосом"
  return (
    <Popover open={offering && !speech.ready} onOpenChange={setOffering}>
      <span
        className="flex items-center gap-1"
        onKeyDown={(e) => {
          if (e.key !== "Escape" || voice.state === "idle") return
          e.stopPropagation()
          voice.cancel()
        }}
      >
        {recording && (
          <>
            <span role="timer" className="px-1 text-xs text-destructive tabular-nums">
              {clock(voice.seconds)}
            </span>
            <Tooltip label="Не записывать" keys="Esc">
              <Button variant="ghost" size="icon-sm" aria-label="Отменить запись" onClick={voice.cancel}>
                <X />
              </Button>
            </Tooltip>
          </>
        )}
        <Tooltip label={label} command={recording ? undefined : "voice"} keys="Enter">
          <PopoverAnchor asChild>
            <Button ref={button} data-keep="" variant={recording ? "secondary" : "ghost"} size="icon-sm" aria-label={label} aria-pressed={recording} aria-disabled={voice.state === "reading"} onClick={press}>
              {recording ? <Square className="text-destructive" /> : voice.state === "idle" ? <Mic /> : <LoaderCircle className="animate-spin" />}
            </Button>
          </PopoverAnchor>
        </Tooltip>
      </span>
      <PopoverContent align="end" className="w-72 p-3">
        <p className="font-medium">Диктовка для Claude</p>
        <PanelNote className="my-2">
          Речь распознаётся на этом компьютере, запись никуда не отправляется. Для этого нужно один раз скачать модель, {Math.round(speech.size / MB)} МБ.
        </PanelNote>
        {loading ? (
          <p role="status" className="text-sm tabular-nums">
            Скачиваю: {Math.floor((speech.loaded! / speech.size) * 100)}%. Можно работать дальше.
          </p>
        ) : (
          <Button size="sm" className="w-full" onClick={download}>
            Скачать
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
