const LATIN = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' }

/** A name as a part of an address or of a branch. */
export const slug = (name) =>
  [...name.toLowerCase()].map((c) => LATIN[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'session'

/** The words of a name in plain Latin letters: `Фото ГОР`, `heroImage` and `café-1` too. A Mac keeps й as two signs. */
export const wordsOf = (name) =>
  [...name.normalize('NFC').replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2').toLowerCase()].map((c) => LATIN[c] ?? c).join('').normalize('NFD').replace(/\p{M}/gu, '').split(/[^a-z0-9]+/).filter(Boolean)
