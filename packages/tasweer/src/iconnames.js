// The names of icons: those of a set, and what the code and the drawings of a page call the same ones.

/** What is the same for a name and for the file of an icon: `ArrowDown01` and `arrow-down-0-1`. */
export const plainName = (name) => name.toLowerCase().replace(/[^a-z\d]/g, '')

/** Sets that are nothing but files: `@tabler/icons/outline/cup.svg` is one of `@tabler/icons/outline/*.svg`. Astro makes a component of each. */
export const isFiles = (source) => source.endsWith('/*.svg')
/** The package, the folder in it and the file. */
export const FILE = /^((?:@[^/]+\/)?[^@./~#][^/]*)((?:\/[^/]+)*)\/([^/]+)\.svg$/
/** Where a set of files is: the package and the folder in it. */
export const folderOf = (source) => source.match(FILE).slice(1, 3).map((part) => part.replace(/^\//, ''))
/** What an icon is called by its file. */
export const nameOfFile = (file) => file.replace(/(?:^|[^a-z\d]+)([a-z\d])/gi, (_, letter) => letter.toUpperCase()).replace(/\W/g, '').replace(/^(?![A-Z])/, 'Icon')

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
