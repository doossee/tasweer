// Tasweer opened in Tasweer. The editor being edited needs a site to show, so the demo is started behind it.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { isRunning, start } from './registry.js'

/** Where packages/editor/vite.config.js looks for the demo. */
const PORT = '5274'

/** @returns {string | null} the demo site, when the folder is Tasweer's own editor */
export function demoOf(root) {
  try {
    const { name } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    const demo = path.resolve(root, '../../apps/demo')
    return name === '@tasweer/editor' && fs.existsSync(demo) ? demo : null
  } catch {
    return null
  }
}

/** Runs until this process ends. Rejects with the reason when the demo cannot be started. */
export async function startDemo(demo) {
  // Another window or `npm run dev:self` may have it running already.
  if (await isRunning({ root: demo, url: `http://localhost:${PORT}/demo/` })) return
  // A home of its own keeps the demo out of this person's list of projects.
  const env = { ...process.env, TASWEER_BASE: '/demo/', TASWEER_PORT: PORT, TASWEER_HOME: path.join(os.tmpdir(), 'tasweer-demo') }
  await start(demo, { env }).ready
}
