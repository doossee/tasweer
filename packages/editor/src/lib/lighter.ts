// A photo from a camera weighs many times more than a page needs. Makes a lighter file of it, or of a part of it.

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
/** Another file with the same picture, for a place of this width. Null when it would hardly be lighter. The weight tells it from what has been under this address before. */
export function lighter({ url, name, bytes }: { url: string; name: string; bytes: number }, shown: number): Promise<File | null> {
  const width = enough(shown)
  const key = `${url} ${bytes} ${width}`
  const file = made.get(key) ?? make(url, name, width)
  made.set(key, file)
  file.catch(() => made.delete(key))
  return file
}
async function make(url: string, name: string, width: number): Promise<File | null> {
  const from = await (await fetch(url)).blob()
  const blob = await draw(from, width)
  // A browser that cannot write such files gives another kind.
  return blob.type !== "image/webp" || blob.size > from.size * WORTH ? null : named(blob, name, ".webp")
}

/** A file with a part of a picture, for a place of this width. */
export async function trimmed(file: File, part: Region, shown: number): Promise<File> {
  const blob = await draw(file, enough(shown), part)
  return named(blob, file.name, blob.type === "image/webp" ? ".webp" : ".png")
}

async function draw(from: Blob, width: number, part?: Region): Promise<Blob> {
  const image = await createImageBitmap(from)
  const { left, top, ...all } = part ?? { left: 0, top: 0, width: image.width, height: image.height }
  const by = Math.min(1, width / all.width)
  const canvas = new OffscreenCanvas(Math.round(all.width * by), Math.round(all.height * by))
  const page = canvas.getContext("2d")!
  page.imageSmoothingQuality = "high"
  page.drawImage(image, left, top, all.width, all.height, 0, 0, canvas.width, canvas.height)
  image.close()
  // At full quality nothing is lost, which is what words on a shot of a screen need.
  const exact = from.type === "image/png" ? await canvas.convertToBlob({ type: "image/webp", quality: 1 }) : null
  if (exact && exact.size <= FAIR) return exact
  return canvas.convertToBlob({ type: "image/webp", quality: exact ? 0.9 : from.size < LARGE ? SMALL : CAMERA })
}
