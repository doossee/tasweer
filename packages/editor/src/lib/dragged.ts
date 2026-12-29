// A picture that is dragged out of another page. The browser tells its address and the code of its tag, and only sometimes gives the file itself.

/** `urls` are where it may be, the best first, and `alt` is what its page says of it. */
export type Away = { urls: string[]; alt: string }

const TAG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/i
const SIGNS: Record<string, string> = { amp: "&", quot: '"', apos: "'", "#39": "'", lt: "<", gt: ">", nbsp: " " }
const attributeOf = (tag: string, name: string) =>
  (tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((value) => value !== undefined) ?? "").replace(/&(amp|quot|apos|#39|lt|gt|nbsp);/g, (_, sign: string) => SIGNS[sign]).trim()

const addressAt = (url: string, base?: string) => {
  try {
    return new URL(url, base).href
  } catch {
    return null
  }
}

/** A page needs no picture that is wider than this, and a smaller one may look blurred. */
const ENOUGH = 2000
/** The file that suits best of those that the page has for its screens. */
function bestOf(srcset: string, src: string): string | null {
  const all = [...srcset.matchAll(/([^\s,]\S*)\s+([\d.]+)([wx])\s*(?:,|$)/g)].map(([, url, size, unit]) => ({ url, size: Number(size) * (unit === "x" ? ENOUGH / 2 : 1) }))
  // Only `src` comes with its whole address. The others stand beside it if one of them turns out to be the same.
  const isBeside = all.some(({ url }) => addressAt(url, src) === src)
  const known = all.filter(({ url }) => isBeside || /^(https?:)?\/\//i.test(url)).sort((a, b) => a.size - b.size)
  const best = known.find(({ size }) => size >= ENOUGH) ?? known.at(-1)
  return best ? addressAt(best.url, src) : null
}

const isPictureName = (url: string) => /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(url.replace(/[?#].*$/, ""))

/** The picture that the data of a drag tells of. Null for a link to a page. Safari gives no code, so whatever its address leads to has to be looked at. */
export function awayIn(html: string, list: string): Away | null {
  const [tag] = html.match(TAG) ?? []
  const link = list.split(/\r?\n/).find((line) => line && !line.startsWith("#")) ?? ""
  if (!tag) return link && (!html || isPictureName(link)) ? { urls: [link], alt: "" } : null
  const src = attributeOf(tag, "src")
  const urls = [bestOf(attributeOf(tag, "srcset"), src), src].filter((url) => url !== null && url !== "")
  return urls.length ? { urls: [...new Set(urls as string[])], alt: attributeOf(tag, "alt") } : null
}
