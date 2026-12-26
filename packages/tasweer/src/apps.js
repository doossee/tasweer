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

/** Folders that hold a Vite app: this one, or the ones below it in a monorepo. */
export function findApps(dir, depth = 0) {
  if (VITE.some((f) => fs.existsSync(path.join(dir, f)))) return [dir]
  if (depth > 3) return []
  return foldersIn(dir).flatMap((e) => findApps(path.join(dir, e.name), depth + 1))
}
