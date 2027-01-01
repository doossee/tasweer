// The fonts of a whole app: how each of them looks, and which other ones may take its place.
import { useEffect, useReducer } from "react"
import { fontOf } from "tasweer/glyphs"
import { wordsOf } from "tasweer/slug"

import type { FontFound, FontKind, SkinFont } from "@/lib/api"
import { learnFonts } from "@/lib/glyphs"
import { retyped } from "@/lib/search"

export const KINDS: Record<FontKind, string> = { s: "Без засечек", e: "С засечками", h: "Рукописные", m: "Моноширинные", d: "Декоративные" }
/** What a font is called where nobody has chosen one. */
export const OF_PHONE = "Системный"

const plain = (name: string) => name.replaceAll(" ", "")

const LACKS: Record<string, string> = {
  Cyrl: "кириллицы", Latn: "латиницы", Latx: "букв с надстрочными знаками", Viet: "вьетнамских букв", Grek: "греческих букв", Arab: "арабских букв", Hebr: "еврейских букв", Geor: "грузинских букв", Armn: "армянских букв",
  Hani: "иероглифов", Kana: "японских букв", Hang: "корейских букв", Thai: "тайских букв", Deva: "индийских букв",
}
/** What the app says and a font has no letters for: "без кириллицы". Those of its words are drawn with another font. */
export const lackOf = ({ lacks }: Pick<FontFound, "lacks">) => (lacks.length ? `без ${LACKS[lacks.find((one) => LACKS[one]) ?? ""] ?? "некоторых букв"}` : "")

/** A library has a family of its own for each face of a font, and no blanks in its name: `InterTight_500`, `InterTight_regular`. */
const FACE = /_(regular|italic|\d00(italic)?)$/
/** The page tells all families that some words have, and after them what a browser may write them with: `500 14px/1.43 "Inter", Roboto, sans-serif`. */
const familiesIn = (font: string) => font.replace(/^.*?px\/\S+\s+/, "").replace(/(^|,\s*)Roboto, sans-serif$/, "").split(/\s*,\s*/).map((family) => family.replace(/^"|"$/g, "").replace(FACE, ""))
/** Which fonts of an app its words have that the page tells of. That of the phone, which has no name, is the one of all words that have none of the others. */
export function fontsOn(fonts: Pick<SkinFont, "name">[], told: string[]): Set<string> {
  const names = new Map(fonts.map(({ name }) => [plain(name ?? ""), name ?? ""]))
  return new Set(told.flatMap((font) => familiesIn(font).flatMap((family) => (family && names.get(plain(family))) || [])[0] ?? names.get("") ?? []))
}

const squeezed = (words: string[]) => words.join("")
/** Fonts of one kind, or of any, whose name is like what is typed: in the other layout, and the way people say it, «робото». Names that begin so come first. */
export function fontsLike<T extends { name: string; kind: FontKind | null }>(all: T[], typed: string, kind: FontKind | null): T[] {
  const ofKind = kind ? all.filter((one) => one.kind === kind) : all
  const asked = [typed, retyped(typed)].map((text) => squeezed(wordsOf(text))).filter(Boolean)
  if (!asked.length) return ofKind
  const far = ({ name }: T) => {
    const words = wordsOf(name)
    const at = words.findIndex((_, i) => asked.some((one) => squeezed(words.slice(i)).startsWith(one)))
    return at < 0 ? (asked.some((one) => one.length > 2 && squeezed(words).includes(one)) ? words.length : null) : at && 1
  }
  return ofKind
    .map((one) => ({ one, how: far(one) }))
    .filter(({ how }) => how !== null)
    .sort((a, b) => a.how! - b.how!)
    .map(({ one }) => one)
}

/** Drawn beside the name of a font. Every font has these, and they look the same in Russian. */
export const SAMPLE = "Aa"
const sampleOf = (name: string) => `tasweer sample ${plain(name)}`
/** What Google has been asked for. A few letters are a file of a few kilobytes, and all of the font may be megabytes. */
const samples = new Map<string, Promise<boolean>>()
function learnSample(name: string): Promise<boolean> {
  if (!samples.has(name))
    samples.set(name, bring(name).catch(() => {
      samples.delete(name)
      return false
    }))
  return samples.get(name)!
}
async function bring(name: string) {
  const text = [...new Set(name + SAMPLE)].join("")
  const answer = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replaceAll("%20", "+")}&text=${encodeURIComponent(text)}`)
  const address = answer.ok ? (await answer.text()).match(/url\((https:[^)]+)\)/)?.[1] : null
  if (address) document.fonts.add(await new FontFace(sampleOf(name), `url("${address}")`).load())
  return Boolean(address)
}

/** So long a list has to stand still before its names get their letters. */
const STILL = 120
/** What the editor itself writes with, for the same letters as some words of the page have. Those that say nothing of their font have the `main` one of the app. */
export const writtenAs = (font: string, main?: string | null) =>
  [...[...familiesIn(font), main].flatMap((family) => (family ? [`"${fontOf(family)}"`, `"${sampleOf(family)}"`] : [])), "var(--font-sans)"].join(", ")

/** In which letters to write the names of these fonts: their own ones, as soon as the editor has them. Those that an app has files of are its own. */
export function useSamples(fonts: { name: string; isOwn?: boolean }[]): (font: { name: string; isOwn?: boolean }) => string | undefined {
  const [, again] = useReducer((n: number) => n + 1, 0)
  const names = fonts.filter(({ isOwn }) => !isOwn).map(({ name }) => name)
  const hasOwn = fonts.some(({ isOwn }) => isOwn)
  useEffect(() => void (hasOwn && learnFonts().then(again)), [hasOwn])
  useEffect(() => {
    let on = true
    const timer = setTimeout(() => {
      for (const name of names) if (!samples.has(name)) void learnSample(name).then((has) => on && has && again())
    }, STILL)
    return () => {
      on = false
      clearTimeout(timer)
    }
  }, [names.join()])
  return ({ name, isOwn }) => `"${isOwn ? fontOf(name) : sampleOf(name)}"`
}
