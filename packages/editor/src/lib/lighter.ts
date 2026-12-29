// A photo from a camera weighs many times more than a page needs. Makes a lighter file of it, or of a part of it, and one of another kind.

/** No screen shows more of a picture than this. */
const MOST = 2560
/** The same picture may stand somewhere else too, and be wider there. */
const LEAST = 800
/** A phone shows a small picture over its whole width, on the densest of screens. */
const PHONE = 1600

/** How many pixels in width keep a picture sharp everywhere, by the width that it takes on this screen. */
export const enough = (shown: number) => Math.round(Math.min(MOST, Math.max(LEAST, shown * 2, Math.min(shown * 4, PHONE))))

/** A drawing of this weight may stay exactly as it is, letter for letter. */
const FAIR = 500 << 10
/** Less than that would not be noticed. */
const WORTH = 0.5
/** A photo from a camera hides more than one that has been made small before. */
const [CAMERA, SMALL] = [0.82, 0.92]
const LARGE = 1 << 20

/** In the pixels of the picture. */
export type Region = { left: number; top: number; width: number; height: number }

const named = (blob: Blob, name: string, end: string) => new File([blob], name.replace(/\.[^.]*$/, "") + end, { type: blob.type })

const made = new Map<string, Promise<File | null>>()
/** Another file with the same picture, for a place of this width. Null when it would hardly be lighter. The weight tells it from what has been under this address before. With `itself` it goes by the same name, and is of the same kind. */
export function lighter({ url, name, bytes, itself = false }: { url: string; name: string; bytes: number; itself?: boolean }, shown: number): Promise<File | null> {
  const key = `${url} ${bytes} ${enough(shown)}`
  const file = made.get(key) ?? make(url, name, shown, itself)
  made.set(key, file)
  file.catch(() => made.delete(key))
  return file
}
async function make(url: string, name: string, shown: number, itself: boolean): Promise<File | null> {
  const from = await (await fetch(url)).blob()
  // A browser that cannot write WebP gives another kind.
  const file = itself ? await recast(from, name, shown) : await draw(from, enough(shown)).then((blob) => (blob.type === "image/webp" ? named(blob, name, ".webp") : null))
  return file && file.size <= from.size * WORTH ? file : null
}

/** A file with a part of a picture, for a place of this width. */
export async function trimmed(file: File, part: Region, shown: number): Promise<File> {
  const blob = await draw(file, enough(shown), part)
  return named(blob, file.name, blob.type === "image/webp" ? ".webp" : ".png")
}

/** What a file with several pictures in it says at its start, by its kind. */
const FRAMES: Record<string, string> = { "image/png": "acTL", "image/webp": "ANIM", "image/avif": "avis" }
/** A drawing is made by its code, and one that moves would stop: of these there is no other file. */
export async function isWhole(file: Blob) {
  const start = new TextDecoder("latin1").decode(await file.slice(0, 1 << 16).arrayBuffer())
  return /svg|gif/.test(file.type) || (file.type in FRAMES && start.includes(FRAMES[file.type]))
}

/** Kinds that a browser makes, by how their names end. */
const KINDS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }
/** The same picture as a file of the kind that this name says, for a place of this width. Null when there can be none. */
export async function recast(from: Blob, name: string, shown: number): Promise<File | null> {
  const type = KINDS[name.split(".").at(-1)!.toLowerCase()]
  if (!type || (await isWhole(from))) return null
  // A photo weighs several times more as a PNG, so there it gets no more than this screen shows.
  const width = type === "image/png" && from.type !== type ? Math.max(LEAST, Math.round(shown * 2)) : enough(shown)
  // A JPEG hides what is behind it, and without paper of its own that would be black.
  const canvas = await paint(from, width, undefined, type === "image/jpeg" ? "white" : undefined)
  const blob = await canvas.convertToBlob({ type, quality: from.size < LARGE ? SMALL : CAMERA })
  return blob.type === type ? new File([blob], name, { type }) : null
}

async function paint(from: Blob, width: number, part?: Region, paper?: string): Promise<OffscreenCanvas> {
  const image = await createImageBitmap(from)
  const { left, top, ...all } = part ?? { left: 0, top: 0, width: image.width, height: image.height }
  const by = Math.min(1, width / all.width)
  const canvas = new OffscreenCanvas(Math.round(all.width * by), Math.round(all.height * by))
  const page = canvas.getContext("2d")!
  if (paper) {
    page.fillStyle = paper
    page.fillRect(0, 0, canvas.width, canvas.height)
  }
  page.imageSmoothingQuality = "high"
  page.drawImage(image, left, top, all.width, all.height, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas
}

async function draw(from: Blob, width: number, part?: Region): Promise<Blob> {
  const canvas = await paint(from, width, part)
  // At full quality nothing is lost, which is what words on a shot of a screen need.
  const exact = from.type === "image/png" ? await canvas.convertToBlob({ type: "image/webp", quality: 1 }) : null
  if (exact && exact.size <= FAIR) return exact
  return canvas.convertToBlob({ type: "image/webp", quality: exact ? 0.9 : from.size < LARGE ? SMALL : CAMERA })
}
