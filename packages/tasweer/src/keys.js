// Shortcuts that the person has changed. Kept in ~/.tasweer, so they are the same in every project.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const FILE = path.join(process.env.TASWEER_HOME ?? path.join(os.homedir(), '.tasweer'), 'keys.json')

/** What can be written there: a command and its keys, or nothing for a command left without any. */
const clean = (keys) =>
  Object.fromEntries(
    Object.entries(keys && typeof keys === 'object' && !Array.isArray(keys) ? keys : {})
      .filter(([id, key]) => /^[a-z-]{1,30}$/.test(id) && typeof key === 'string' && /^[A-Za-z0-9+]{0,40}$/.test(key))
      .slice(0, 100)
  )

export function readKeys() {
  try {
    return clean(JSON.parse(fs.readFileSync(FILE, 'utf8')))
  } catch {
    return {}
  }
}

export function saveKeys(keys) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
  fs.writeFileSync(FILE, JSON.stringify(clean(keys), null, 2))
}
