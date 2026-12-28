// Pictures shown to Claude together with a request. They lie beside the drafts, in the folder that git does not see.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { EditError } from './render.js'

export const MOST = 6
const LIMIT = 10 << 20
export const PICTURE = /^[\w-]+\.(png|jpg|gif|webp)$/
export const PICTURE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }

/** By what is in the file: its name and declared type may say anything. */
function kindOf(bytes) {
  const head = bytes.toString('latin1', 0, 12)
  if (head.startsWith('\x89PNG\r\n')) return 'png'
  if (head.startsWith('\xff\xd8\xff')) return 'jpg'
  if (head.startsWith('GIF8')) return 'gif'
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'webp'
  return null
}

export class Pictures {
  /** @param {string} root folder of the project */
  constructor(root) {
    this.dir = path.join(root, '.tasweer/pictures')
  }

  file(name) {
    return path.join(this.dir, name)
  }

  /** Writes what came from the editor. Returns names of the files. */
  keep(list = []) {
    if (!Array.isArray(list) || list.length > MOST) throw new EditError(`Можно приложить не больше ${MOST} картинок.`)
    const read = list.map((data) => {
      const bytes = Buffer.from(String(data), 'base64')
      const kind = kindOf(bytes)
      if (!kind) throw new EditError('Подходят картинки PNG, JPEG, GIF и WebP.')
      if (bytes.length > LIMIT) throw new EditError('Картинка больше 10 МБ.')
      return { bytes, name: `${randomUUID()}.${kind}` }
    })
    if (read.length) fs.mkdirSync(this.dir, { recursive: true })
    for (const { bytes, name } of read) fs.writeFileSync(this.file(name), bytes)
    return read.map((r) => r.name)
  }

  /** Removes the files that no task shows any more. */
  sweep(tasks) {
    if (!fs.existsSync(this.dir)) return
    const used = new Set(tasks.flatMap((t) => t.turns.flatMap((turn) => turn.pictures)))
    for (const name of fs.readdirSync(this.dir)) if (!used.has(name)) fs.rmSync(this.file(name), { force: true })
  }
}
