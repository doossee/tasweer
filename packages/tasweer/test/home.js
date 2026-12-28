// Tests open projects of their own. They must not get on the list of the person who runs them.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.TASWEER_HOME ??= fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-home-'))
