// Pictures that go to the site. Until the edits are written a picture waits beside the drafts, in the
// folder that git does not see, and is called there by what is in it, so the same one is kept once.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { aside } from './aside.js'
import { EditError } from './errors.js'
import { placeless } from './exif.js'
import { wordsOf } from './slug.js'

export const LIMIT = 40 << 20
/** A picture that was put here a moment ago may not have got to its place yet. */
const FRESH = 60 * 60_000
export const KEPT = /^[0-9a-f]{40}\.(png|jpg|gif|webp|avif|svg)$/
/** What may come along with a font of an app, and is kept in the same way: its letters, and the terms that they go under. */
const OF_FONT = /^[0-9a-f]{40}\.(ttf|otf|txt)$/
const isKept = (name) => KEPT.test(name) || OF_FONT.test(name)
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml' }
export const typeOf = (file) => TYPES[path.extname(file).slice(1).toLowerCase()]

export const digest = (bytes) => createHash('sha1').update(bytes).digest('hex')
/** Whether these are the bytes of a kept picture. */
export const isSame = (bytes, kept) => digest(bytes) === kept.slice(0, 40)

/** What a file is by what is in it: its name and declared type may say anything. The second is a kind that browsers do not show. */
export function kindOf(bytes) {
  const head = bytes.toString('latin1', 0, 12)
  if (head.startsWith('\x89PNG\r\n')) return ['png']
  if (head.startsWith('\xff\xd8\xff')) return ['jpg']
  if (head.startsWith('GIF8')) return ['gif']
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return ['webp']
  if (head.slice(4, 8) === 'ftyp') {
    const brands = bytes.toString('latin1', 8, Math.min(bytes.readUInt32BE(0), 64))
    return /avi[fs]/.test(brands) ? ['avif'] : /hei[cxms]|hev[cxms]|mif1|msf1/.test(brands) ? [null, 'HEIC'] : []
  }
  if (/^(II\*\0|MM\0\*)/.test(head)) return [null, 'TIFF']
  if (head.startsWith('8BPS')) return [null, 'PSD']
  if (head.startsWith('BM')) return [null, 'BMP']
  // Before its first tag an SVG may say how it is written, and which program has made it.
  if (/^\uFEFF?(\s|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(\[[\s\S]*?\])?[^>]*>)*<svg[\s>]/i.test(bytes.toString('utf8', 0, 1 << 16))) return ['svg']
  return []
}

/** From here on a picture holds the page back. */
const HEAVY = 1 << 20
const MOVING = { png: 'acTL', webp: 'ANIM', gif: 'NETSCAPE' }
/** Several pictures in one file, shown one after another. */
export const isMoving = (bytes) => {
  const said = MOVING[kindOf(bytes)[0]]
  return Boolean(said) && bytes.subarray(0, 1 << 16).includes(said)
}
/** Whether a picture is worth a lighter file. Drawings are code, and one that moves would stop. */
export const isHeavy = (bytes) => bytes.length >= HEAVY && ['jpg', 'png', 'webp'].includes(kindOf(bytes)[0]) && !isMoving(bytes)

/** macOS opens more kinds of pictures than browsers do, and has a command that turns one into another. */
async function converted(bytes, to) {
  if (process.platform !== 'darwin') return null
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-'))
  try {
    const [from, out] = ['from', `to.${to}`].map((name) => path.join(dir, name))
    fs.writeFileSync(from, bytes)
    await promisify(execFile)('sips', ['-s', 'format', to === 'jpg' ? 'jpeg' : to, ...(to === 'jpg' ? ['-s', 'formatOptions', '90'] : []), from, '--out', out], { timeout: 60_000 })
    return fs.readFileSync(out)
  } catch {
    return null
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

/** The size that an SVG asks for. Without one of its own it takes all the room there is, so the page has to tell it: `own` is false then. */
export function sizeOfSvg(code) {
  const tag = code.match(/<svg\b[^>]*>/i)?.[0] ?? ''
  const attribute = (name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]
  const [width, height] = ['width', 'height'].map((name) => Number(attribute(name)?.match(/^\s*([\d.]+)\s*(px)?\s*$/)?.[1]) || null)
  if (width && height) return { width, height, own: true }
  const [, , w, h] = (attribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  return w > 0 && h > 0 ? { width: Math.round(w), height: Math.round(h), own: false } : null
}

export class Assets {
  /** @param {string} root folder of the project */
  constructor(root) {
    this.root = root
    this.dir = path.join(root, '.tasweer/files')
  }

  file(kept) {
    return path.join(this.dir, kept)
  }

  has(kept) {
    return isKept(kept) && fs.existsSync(this.file(kept))
  }

  read(kept) {
    if (!this.has(kept)) throw new EditError(OF_FONT.test(kept) ? 'Файла шрифта уже нет. Выберите шрифт ещё раз.' : 'Файла картинки уже нет. Выберите её ещё раз.')
    return fs.readFileSync(this.file(kept))
  }

  /** Takes in what came from the editor. Returns the name it is kept under. */
  async keep(data) {
    let bytes = Buffer.from(String(data ?? ''), 'base64')
    if (bytes.length > LIMIT) throw new EditError('Картинка больше 40 МБ. Это слишком много, уменьшите её.')
    let [kind, alien] = kindOf(bytes)
    if (alien) {
      kind = alien === 'HEIC' ? 'jpg' : 'png'
      bytes = await converted(bytes, kind)
      if (!bytes) throw new EditError(`Браузеры не показывают картинки ${alien}. Сохраните её как JPEG или PNG.`)
    }
    if (!kind) throw new EditError('Здесь подойдёт картинка PNG, JPEG, WebP, AVIF, GIF или SVG.')
    bytes = placeless(bytes)
    return { kept: this.put(bytes, kind), bytes: bytes.length, heavy: isHeavy(bytes) }
  }

  /** Lays bytes down as they are. Returns the name they are kept under. */
  put(bytes, kind) {
    const kept = `${digest(bytes)}.${kind.toLowerCase().replace('jpeg', 'jpg')}`
    if (!this.has(kept)) {
      aside(this.root, 'files')
      fs.writeFileSync(this.file(kept), bytes)
    }
    return kept
  }

  /** Removes the pictures that no edits need any more. */
  sweep(used) {
    if (!fs.existsSync(this.dir)) return
    for (const name of fs.readdirSync(this.dir)) {
      if (!used.has(name) && Date.now() - fs.statSync(this.file(name)).mtimeMs > FRESH) fs.rmSync(this.file(name), { force: true })
    }
  }
}

/** Words in the names that cameras, messengers and programs give. A name of nothing else says nothing about the picture. */
const NOISE = new Set(
  ('снимок экрана экран скриншот скрин фото фотография изображение изображения картинка рисунок без названия имени файл копия загрузка от из ' +
    'screenshot screen shot capture cleanshot image images img pic picture pictures photo photos file untitled unnamed noname download downloads copy of from at am pm ' +
    'frame group rectangle ellipse vector mask layer artboard export exported asset temp tmp pasted clipboard whatsapp telegram viber instagram facebook retina').split(' ')
)
const isNoise = (word) => NOISE.has(word) || word.length < 2 || !/\p{L}/u.test(word) || /^\d*x\d*$/.test(word) || /^(img|image|dsc[nf]?|pxl|mvimg|gopr|dji|photo|pic|scan|frame|screenshot)\d+$/.test(word) || /^(?=.*\d)[0-9a-f]{8,}$/.test(word)
/** Whether a name says what is in the picture. */
export const speaks = (stem) => stem.normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).some((word) => !isNoise(word)) && wordsOf(stem).some((word) => word.length > 1)

export const stemOf = (name) => path.posix.basename(name).replace(/\.[^.]*$/, '')
/** The marks of a copy: `hero (1)`, `hero@2x`, `hero copy 2`. */
const bare = (stem) => stem.replace(/\s*\(\d+\)$|@\d+x$|[\s_-]+(copy|копия)(\s*\d+)?$/iu, '')
/** `hero-2` is another `hero`, and the next one is `hero-3`. */
const first = (stem) => stem.replace(/[-_]?\d{1,2}$/, '') || stem

const STYLES = {
  kebab: (words) => words.join('-'),
  snake: (words) => words.join('_'),
  camel: (words) => words.map((word, i) => (i ? word[0].toUpperCase() + word.slice(1) : word)).join(''),
  pascal: (words) => words.map((word) => word[0].toUpperCase() + word.slice(1)).join(''),
}
const styleOf = (stem) => (/[a-z\d]-[a-z\d]/i.test(stem) ? 'kebab' : /[a-z\d]_[a-z\d]/i.test(stem) ? 'snake' : /^[a-z\d]+[A-Z]/.test(stem) ? 'camel' : /^[A-Z][a-z]/.test(stem) ? 'pascal' : null)
/** How the names in a folder are written, or how they are written `first` of all. */
function usual(names, first) {
  const styles = names.map((name) => styleOf(stemOf(name))).filter(Boolean)
  return [...new Set([first, 'kebab', 'snake', 'camel', 'pascal'])].sort((a, b) => styles.filter((s) => s === b).length - styles.filter((s) => s === a).length)[0]
}

/**
 * What a new picture is called in its folder, the way the others there are.
 * @param {{ given?: string, was?: string | null, owner?: string | null, kind: string, beside: string[], taken?: (name: string) => boolean, style?: keyof typeof STYLES }} about
 *   `given` is the name of the person's file. When it says nothing, the new one goes by the picture it takes the place of, or by the component it stands in. `beside` are the pictures of the folder,
 *   and `style` is how names are written where those do not tell
 */
export function nameFor({ given = '', was, owner, kind, beside, taken = () => false, style: plain = 'kebab' }) {
  const old = was && bare(stemOf(was))
  const stem = [bare(stemOf(given)), old && first(old), owner].find((name) => name && speaks(name)) ?? 'picture'
  const style = usual(beside, plain)
  const words = wordsOf(stem)
  while (words.length > 1 && words.join('-').length > 48) words.pop()
  const own = path.extname(given).slice(1).toLowerCase()
  const end = TYPES[own] === TYPES[kind] ? own : kind
  const name = STYLES[style](words)
  // On a Mac `Hero.png` and `hero.png` are one file, and `hero.jpg` beside `hero.png` would only confuse.
  const busy = (one) => beside.some((other) => stemOf(other).toLowerCase() === one.toLowerCase()) || taken(`${one}.${end}`)
  // After work-1, work-2 and work-3 comes work-4.
  const inRow = old && stem === first(old) && stem !== old
  let next = name
  for (let n = 2; busy(next) || (inRow && next === name); n++) next = `${name}${{ kebab: '-', snake: '_' }[style] ?? ''}${n}`
  return `${next}.${end}`
}
