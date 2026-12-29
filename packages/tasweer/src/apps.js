import fs from 'node:fs'
import path from 'node:path'
import { asked } from './packages.js'
import { platformOf } from './platforms/index.js'

const foldersIn = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
  } catch {
    return [] // A folder that may not be read holds nothing for us.
  }
}

const isApp = (dir) => Boolean(platformOf(dir))

/** A monorepo may say in its tasweer.json which of its apps is meant: { "app": "packages/web" }. */
function chosenApp(dir) {
  try {
    const { app } = JSON.parse(fs.readFileSync(path.join(dir, 'tasweer.json'), 'utf8'))
    return app && isApp(path.join(dir, app)) ? path.join(dir, app) : null
  } catch {
    return null
  }
}

/** Folders that hold a project that can be opened: this one, or the ones below it in a monorepo. */
export function findApps(dir, depth = 0) {
  if (isApp(dir)) return [dir]
  const chosen = depth === 0 && chosenApp(dir)
  if (chosen) return [chosen]
  if (depth > 3) return []
  return foldersIn(dir).flatMap((e) => findApps(path.join(dir, e.name), depth + 1))
}

/** What a folder holds when it is no app that can be opened: the person is told so by its name. Null when nothing of it is known. */
export function otherIn(dir) {
  const has = (...names) => names.some((name) => fs.existsSync(path.join(dir, name)))
  const all = asked(dir)
  const name =
    has('pubspec.yaml') ? 'Flutter'
    : 'nuxt' in all ? 'Nuxt'
    : 'next' in all ? 'Next.js'
    : 'react-native' in all ? 'React Native'
    : '@angular/core' in all ? 'Angular'
    : 'astro' in all ? 'Astro'
    : null
  return name && `проект на ${name}, а его Tasweer пока не открывает. Подходят React и Vue 3 с Vite 5 или новее.`
}
