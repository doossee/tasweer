#!/usr/bin/env node
// tasweer [folder]        open a project in the editor
// tasweer init [folder]   only look at the project and write tasweer.json
import fs from 'node:fs'
import path from 'node:path'
import { findApps, openedIn, otherIn } from '../src/apps.js'
import { CONFIG } from '../src/config.js'
import { StartError } from '../src/errors.js'
import { adoptProject } from '../src/legacy.js'
import { realOf } from '../src/packages.js'
import { platformOf } from '../src/platforms/index.js'
import { editorOf } from '../src/registry.js'

const args = process.argv.slice(2)
const onlyInit = args[0] === 'init'
const folder = args.filter((a) => !a.startsWith('-'))[onlyInit ? 1 : 0] ?? '.'
class Stop extends Error {}
process.on('uncaughtException', (error) => {
  if (error instanceof Stop) return
  console.error(error)
  process.exit(1)
})
// Whoever started this server is gone: nobody could stop it any more.
if (process.send) process.on('disconnect', () => process.exit())
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit())

const fail = (text, code = null) => {
  console.error(`\n  Tasweer: ${text}\n`)
  // Started from the home screen of another project: the answer goes there.
  if (process.send) process.send({ error: text, code }, () => process.exit(1))
  else process.exit(1)
  throw new Stop()
}

// npm runs scripts from the folder of package.json; INIT_CWD is where the person stands.
const asked = path.resolve(process.env.INIT_CWD || process.cwd(), folder.replace(/^~(?=\/|$)/, process.env.HOME ?? '~'))
if (!fs.existsSync(asked)) fail(`папки ${asked} нет.`)
const apps = findApps(asked)
if (!apps.length) fail(`в ${asked} ${otherIn(asked)}`)
const known = apps.length > 1 ? openedIn(apps) : null
if (apps.length > 1 && !known) fail(`в ${asked} несколько проектов, укажите один:\n${apps.map((a) => `    ${a}`).join('\n')}\n  Чтобы эта папка всегда открывала один из них, положите в неё ${CONFIG} с его местом: { "app": "${path.relative(realOf(asked), apps[0])}" }`)
if (known) console.log(`  В ${asked} несколько проектов, открывается тот, что уже открывали: ${known}`)
const root = known ?? apps[0]
const open = onlyInit ? null : await editorOf(root)
if (open) fail(`проект уже открыт: ${open}\n  Откройте этот адрес или закройте Tasweer там, где он запущен, и повторите.`)

try {
  const platform = platformOf(root)
  const found = await platform.check(root)
  adoptProject(root)
  if (!fs.existsSync(path.join(root, CONFIG))) console.log(await platform.begin(root, found))
  if (!onlyInit) {
    // Configs often count on being started from the project's own folder.
    process.chdir(root)
    const { TASWEER_BASE: base, TASWEER_PORT: port } = process.env
    delete process.env.TASWEER_BASE
    delete process.env.TASWEER_PORT
    const doing = (what, patience) => {
      console.log(`  ${what}`)
      process.send?.({ doing: what, patience })
    }
    const url = await platform.start(root, found, { base, port: port && Number(port), open: !process.env.CI && !process.send, doing })
    process.send?.({ url })
  }
} catch (error) {
  if (!(error instanceof StartError)) throw error
  fail(error.message, error.code)
}
