import fs from 'node:fs'
import path from 'node:path'

const VITE = ['ts', 'mts', 'js', 'mjs', 'cts', 'cjs'].map((ext) => `vite.config.${ext}`)

const foldersIn = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
  } catch {
    return [] // A folder that may not be read holds nothing for us.
  }
}

const isApp = (dir) => VITE.some((f) => fs.existsSync(path.join(dir, f)))

/** A monorepo may say in its tasweer.json which of its apps is meant: { "app": "packages/web" }. */
function chosenApp(dir) {
  try {
    const { app } = JSON.parse(fs.readFileSync(path.join(dir, 'tasweer.json'), 'utf8'))
    return app && isApp(path.join(dir, app)) ? path.join(dir, app) : null
  } catch {
    return null
  }
}

/** Folders that hold a Vite app: this one, or the ones below it in a monorepo. */
export function findApps(dir, depth = 0) {
  if (isApp(dir)) return [dir]
  const chosen = depth === 0 && chosenApp(dir)
  if (chosen) return [chosen]
  if (depth > 3) return []
  return foldersIn(dir).flatMap((e) => findApps(path.join(dir, e.name), depth + 1))
}
