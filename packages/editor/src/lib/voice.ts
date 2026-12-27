// Records speech and brings it to the form the recogniser reads.
import { useEffect, useRef, useState } from "react"

import { speechToText } from "@/lib/api"

const RATE = 16_000
/** Longer than this nobody dictates, and a forgotten microphone does not stay on. */
const LONGEST = 180
/** Below this there is only the hum of the room, in which the recogniser would hear words of its own. */
const QUIET = 0.01

export type Voice = { state: "idle" | "asking" | "recording" | "reading"; seconds: number; start(): void; stop(): void; cancel(): void }

const REFUSED = "Нет доступа к микрофону. Включите Tasweer в «Системные настройки» → «Конфиденциальность и безопасность» → «Микрофон»."

/** One WAV file, 16 bits a sample, in base64. */
function wav(samples: Float32Array) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const word = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  word(0, "RIFF")
  view.setUint32(4, 36 + samples.length * 2, true)
  word(8, "WAVEfmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  word(36, "data")
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true))
  const bytes = new Uint8Array(view.buffer)
  let text = ""
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

async function toText(blob: Blob, words: string[]) {
  const context = new OfflineAudioContext(1, 1, RATE)
  const sound = await context.decodeAudioData(await blob.arrayBuffer())
  const samples = sound.getChannelData(0)
  if (!samples.some((s) => Math.abs(s) > QUIET)) throw new Error("Ничего не слышно. Проверьте, какой микрофон выбран.")
  return (await speechToText(wav(samples), words)).text
}

/** @param onText what was said, once it is known */
export function useVoice(words: string[], onText: (text: string) => void, onError: (text: string) => void): Voice {
  const [state, setState] = useState<Voice["state"]>("idle")
  const [seconds, setSeconds] = useState(0)
  const latest = useRef({ words, onText, onError })
  latest.current = { words, onText, onError }
  /** The recording under way. Another object means that this one is not needed any more. */
  const take = useRef<{ recorder?: MediaRecorder; stream?: MediaStream } | null>(null)

  const release = () => take.current?.stream?.getTracks().forEach((t) => t.stop())
  const cancel = () => {
    release()
    take.current = null
    setState("idle")
  }
  const start = async () => {
    const own = (take.current = {} as NonNullable<typeof take.current>)
    setState("asking")
    setSeconds(0)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } })
      if (take.current !== own) return stream.getTracks().forEach((t) => t.stop())
      const recorder = new MediaRecorder(stream)
      Object.assign(own, { stream, recorder })
      const parts: Blob[] = []
      recorder.ondataavailable = (e) => parts.push(e.data)
      recorder.onstop = async () => {
        if (take.current !== own) return
        release()
        setState("reading")
        try {
          const text = await toText(new Blob(parts, { type: recorder.mimeType }), latest.current.words)
          if (take.current !== own) return
          text ? latest.current.onText(text) : latest.current.onError("Слов не слышно. Попробуйте ещё раз.")
        } catch (error) {
          if (take.current === own) latest.current.onError((error as Error).message)
        }
        if (take.current === own) cancel()
      }
      recorder.start()
      setState("recording")
    } catch (error) {
      if (take.current !== own) return
      cancel()
      latest.current.onError((error as Error).name === "NotAllowedError" ? REFUSED : "Микрофон не найден.")
    }
  }
  const stop = () => take.current?.recorder?.state === "recording" && take.current.recorder.stop()

  useEffect(() => {
    if (state !== "recording") return
    const from = Date.now()
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - from) / 1000)
      setSeconds(passed)
      if (passed >= LONGEST) stop()
    }, 250)
    return () => clearInterval(timer)
  }, [state])
  useEffect(() => cancel, [])

  return { state, seconds, start, stop, cancel }
}
