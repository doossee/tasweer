// A photo from a camera weighs many times more than a page needs. Makes a lighter file of it.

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
  const image = await createImageBitmap(from)
  const by = Math.min(1, width / image.width)
  const canvas = new OffscreenCanvas(Math.round(image.width * by), Math.round(image.height * by))
  const page = canvas.getContext("2d")!
  page.imageSmoothingQuality = "high"
  page.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  // At full quality nothing is lost, which is what words on a shot of a screen need.
  const exact = from.type === "image/png" ? await canvas.convertToBlob({ type: "image/webp", quality: 1 }) : null
  const blob = exact && exact.size <= FAIR ? exact : await canvas.convertToBlob({ type: "image/webp", quality: exact ? 0.9 : 0.82 })
  // A browser that cannot write such files gives another kind.
  if (blob.type !== "image/webp" || blob.size > from.size * WORTH) return null
  return new File([blob], `${name.replace(/\.[^.]*$/, "")}.webp`, { type: blob.type })
}
