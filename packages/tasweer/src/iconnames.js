// The names of icons: those of a set, and what the code and the drawings of a page call the same ones.

/** What is the same for a name and for the file of an icon: `ArrowDown01` and `arrow-down-0-1`. */
export const plainName = (name) => name.toLowerCase().replace(/[^a-z\d]/g, '')
/** Some drawings say themselves what they are: `class="lucide lucide-house"`. */
const TOLD = /^(?:lucide|tabler-icon)-(.+)$/

/**
 * Finds icons of a set by words of a page.
 * @param {Map<object, string[]>} names of each icon
 */
export function byWords(names) {
  const known = new Map([...names].flatMap(([one, all]) => all.map((name) => [plainName(name), one])))
  const find = (name) => known.get(plainName(name)) ?? known.get(`icon${plainName(name)}`)
  return {
    /** Most of the code calls an icon as its set does. */
    calledSo: (all) => [...new Set(all.flatMap((name) => find(name) ?? []))],
    /** What a drawing says of itself. */
    toldBy: (svg) => (svg.match(/^<svg\b[^>]*\sclass="([^"]*)"/)?.[1].split(/\s+/) ?? []).flatMap((word) => word.match(TOLD)?.[1] ?? []),
  }
}
