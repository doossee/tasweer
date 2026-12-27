// Speech to text on this computer: whisper.cpp comes with the app, its model is downloaded once when it is first needed.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** The app says where its recogniser is. */
const TOOL = process.env.TASWEER_WHISPER

const HOST = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/'
/** The big one makes far fewer mistakes, but only Apple silicon is quick enough for it. */
const MODEL =
  process.arch === 'arm64'
    ? { file: 'ggml-large-v3-turbo-q5_0.bin', size: 574041195, sha: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' }
    : { file: 'ggml-small-q5_1.bin', size: 190085487, sha: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb' }
const FOLDER = path.join(process.env.TASWEER_HOME ?? path.join(os.homedir(), '.tasweer'), 'speech')
const file = path.join(FOLDER, MODEL.file)

/** A part of the model that is here already, while it is being downloaded. */
let loaded = null

/** @returns {{ ready: boolean, size: number, loaded: number | null } | null} nothing where there is no recogniser */
export const speech = () => (TOOL && fs.existsSync(TOOL) ? { ready: fs.existsSync(file), size: MODEL.size, loaded } : null)

/** @param {() => void} changed called as the download goes on */
export async function getSpeech(changed) {
  if (loaded !== null || fs.existsSync(file)) return
  loaded = 0
  changed()
  const part = `${file}.${process.pid}.part`
  try {
    fs.mkdirSync(FOLDER, { recursive: true })
    const res = await fetch((process.env.TASWEER_SPEECH_HOST ?? HOST) + MODEL.file)
    if (!res.ok) throw new Error(`Сервер ответил ${res.status}.`)
    const hash = createHash('sha256')
    const out = await fs.promises.open(part, 'w')
    try {
      let told = 0
      for await (const chunk of res.body) {
        hash.update(chunk)
        await out.writeFile(chunk)
        loaded += chunk.length
        if (loaded - told < MODEL.size / 100) continue
        told = loaded
        changed()
      }
    } finally {
      await out.close()
    }
    if (hash.digest('hex') !== (process.env.TASWEER_SPEECH_SHA ?? MODEL.sha)) throw new Error('Файл пришёл повреждённым.')
    fs.renameSync(part, file)
  } catch (error) {
    fs.rmSync(part, { force: true })
    throw new Error(`Модель для распознавания речи не скачалась. ${error.cause?.code ?? error.message}`)
  } finally {
    loaded = null
    changed()
  }
}

/**
 * @param {string} audio a WAV file, 16 kHz mono, in base64
 * @param {string[]} words names of the project's components, so that they are written as in the code
 */
export async function recognise(audio, words = []) {
  if (!speech()?.ready) throw new Error('Модель для распознавания речи ещё не скачана.')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-speech-'))
  try {
    const wav = path.join(dir, 'speech.wav')
    fs.writeFileSync(wav, Buffer.from(audio, 'base64'), { mode: 0o600 })
    const prompt = `Правка сайта. ${[...new Set([...words.slice(0, 40), 'Button', 'Card', 'Badge', 'outline', 'primary'])].join(', ')}.`
    const args = ['-m', file, '-f', wav, '-l', 'ru', '-nt', '-np', '-t', String(Math.min(8, os.availableParallelism())), '--prompt', prompt]
    const text = await new Promise((resolve, reject) =>
      execFile(TOOL, args, { timeout: 180_000, maxBuffer: 1 << 22 }, (error, out, log) => (error ? reject(new Error(`Речь не распознана. ${log.trim().split('\n').at(-1) || error.message}`)) : resolve(out)))
    )
    // Sounds that are not words come in brackets.
    return text.replace(/[[(*][^\])*]*[\])*]/g, ' ').replace(/\s+/g, ' ').trim()
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
