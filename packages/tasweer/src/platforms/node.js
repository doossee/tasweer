// Programs that start others with whatever goes by the name of "node".
import fs from 'node:fs'
import path from 'node:path'
import { aside } from '../aside.js'

/** What is around such a program. The app for the desktop may be the only one here that can be Node. */
export function withNode(root, env) {
  if (!process.versions.electron) return { ...env, PATH: [path.dirname(process.execPath), env.PATH].filter(Boolean).join(path.delimiter) }
  const dir = aside(root, 'bin')
  fs.writeFileSync(path.join(dir, 'node'), `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${JSON.stringify(process.execPath)} "$@"\n`, { mode: 0o755 })
  return { ...env, ELECTRON_RUN_AS_NODE: '1', PATH: [dir, env.PATH].filter(Boolean).join(path.delimiter) }
}
