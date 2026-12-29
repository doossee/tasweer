// The language of a site: what its code says of it, and what its pages are written in.
import type { About } from "@/lib/api"

/** Languages by their codes, as in "Язык сайта: русский". */
export const TONGUES: Record<string, string> = { ru: "русский", uz: "узбекский", kk: "казахский", uk: "украинский", en: "английский" }
/** Letters and words that only one of them has. */
const OWN: [string, RegExp][] = [["uz", /[ўҳ]|\b(uchun|bilan|haqida|yoki|bizning|barcha|kerak)\b|[og][ʻʼ‘’'](?!s\b)(?=[a-z])/gi], ["kk", /[әңұһ]/gi], ["uk", /[їєґ]/gi]]
/** The language that some text is written in, if it is one of these for sure. */
export function tongueOf(text: string): string | null {
  const count = (what: RegExp) => text.match(what)?.length ?? 0
  const all = count(/\p{L}/gu)
  // A name or two of another language are no text in it.
  const own = OWN.find(([, what]) => count(what) > Math.max(2, all / 250))
  return own ? own[0] : count(/[а-яё]/gi) > Math.max(40, all * 0.6) ? "ru" : null
}

/** The language of a page, when its code still says that it is an English one, as every new project does. */
export function misnamed(doc: Document | undefined, { lang }: About): string | null {
  // The code of the site may put another one there as it starts.
  return doc?.body && /^(en\b|$)/i.test(lang) && doc.documentElement.lang === lang ? tongueOf(doc.body.innerText.slice(0, 5000)) : null
}
