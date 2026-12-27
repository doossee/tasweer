import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-voice-'))
const tool = path.join(home, 'whisper-cli')
// Answers with what it was given, as the real one prints it.
fs.writeFileSync(tool, `#!${process.execPath}\nconst a = process.argv; console.log('\\n [музыка] Замени ' + require('fs').readFileSync(a[a.indexOf('-f') + 1], 'utf8') + '\\n на Button. ' + /Hero/.test(a.at(-1)))`, { mode: 0o755 })
const body = 'model'
const server = http.createServer((_, res) => res.end(body))
await new Promise((resolve) => server.listen(0, resolve))
Object.assign(process.env, { TASWEER_HOME: home, TASWEER_WHISPER: tool, TASWEER_SPEECH_HOST: `http://localhost:${server.address().port}/`, TASWEER_SPEECH_SHA: 'wrong' })
const { getSpeech, recognise, speech } = await import('../src/speech.js')

test('модель скачивается один раз и только целой, а речь становится текстом', async (t) => {
  t.after(() => (server.close(), fs.rmSync(home, { recursive: true })))
  assert.equal(speech().ready, false)
  await assert.rejects(recognise('', []), /не скачана/)
  await assert.rejects(getSpeech(() => {}), /повреждённым/)
  assert.deepEqual(fs.readdirSync(path.join(home, 'speech')), [])
  process.env.TASWEER_SPEECH_SHA = createHash('sha256').update(body).digest('hex')
  await getSpeech(() => {})
  assert.deepEqual({ ready: speech().ready, loaded: speech().loaded }, { ready: true, loaded: null })
  assert.equal(await recognise(Buffer.from('кнопку').toString('base64'), ['Hero']), 'Замени кнопку на Button. true')
})
