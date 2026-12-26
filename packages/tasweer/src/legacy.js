// Until version 1.2 the name was spelled "Tasveer". What was kept under it moves over once.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Drafts, sessions and settings of a project. */
export function adoptProject(root) {
  for (const [was, now] of [['.tasveer', '.tasweer'], ['tasveer.json', 'tasweer.json']]) {
    const [from, to] = [path.join(root, was), path.join(root, now)]
    try {
      if (fs.existsSync(from) && !fs.existsSync(to)) fs.renameSync(from, to)
    } catch {} // A folder that cannot be written keeps its old files, and the project still opens.
  }
}

/** A file of the person's own, such as the list of projects. The old one stays for an old version. */
export function adoptFile(from, to) {
  try {
    if (!fs.existsSync(from) || fs.existsSync(to)) return
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.copyFileSync(from, to)
  } catch {}
}

export const oldHome = path.join(os.homedir(), '.tasveer')
