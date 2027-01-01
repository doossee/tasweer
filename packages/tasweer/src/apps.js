import fs from 'node:fs'
import path from 'node:path'
import { CONFIG } from './config.js'
import { asked, realOf } from './packages.js'
import { FITS, platformOf } from './platforms/index.js'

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
    const { app } = JSON.parse(fs.readFileSync(path.join(dir, CONFIG), 'utf8'))
    return app && isApp(path.join(dir, app)) ? path.join(dir, app) : null
  } catch {
    return null
  }
}

const appsIn = (dir, depth) => (isApp(dir) ? [dir] : depth > 3 ? [] : foldersIn(dir).flatMap((e) => appsIn(path.join(dir, e.name), depth + 1)))

/** Folders that hold a project that can be opened: this one, or the ones below it in a monorepo. */
export function findApps(folder) {
  const dir = realOf(folder)
  const chosen = !isApp(dir) && chosenApp(dir)
  return chosen ? [chosen] : appsIn(dir, 0)
}

/** Of several projects in one folder, the one that has been opened here before, when there is no other such. */
export function openedIn(apps) {
  const known = apps.filter((dir) => fs.existsSync(path.join(dir, CONFIG)))
  return known.length === 1 ? known[0] : null
}

/** What to say of a folder that holds nothing to open: what is in it, as far as that is known, and what would do. */
export function otherIn(dir) {
  const all = asked(dir)
  const what =
    'react-native' in all && !('expo' in all) ? 'проект на React Native без Expo, а такой'
    // Nx says what a site is made of in files of its own.
    : '@angular/core' in all ? 'проект на Angular без файла angular.json, а такой'
    : 'astro' in all ? 'проект на Astro, а его'
    : null
  const found =
    fs.existsSync(path.join(dir, 'pubspec.yaml')) ? 'нет файла lib/main.dart, с которого начинается приложение на Flutter'
    : what ? `${what} Tasweer пока не открывает`
    : 'нет проекта, который Tasweer умеет открывать'
  return `${found}. Подходят ${FITS}.`
}
