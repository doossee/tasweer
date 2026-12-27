import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-keys-'))
process.env.TASWEER_HOME = path.join(home, 'new')
const { readKeys, saveKeys } = await import('../src/keys.js')

test('keys are kept, and only as keys', () => {
  assert.deepEqual(readKeys(), {})
  saveKeys({ grow: 'Shift+Escape', layers: '', 'Bad id': 'KeyA', check: '<b>', list: 5 })
  assert.deepEqual(readKeys(), { grow: 'Shift+Escape', layers: '' })
  fs.writeFileSync(path.join(home, 'new', 'keys.json'), '[broken')
  assert.deepEqual(readKeys(), {})
  fs.rmSync(home, { recursive: true })
})
