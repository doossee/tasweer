// Components that only show what they are told. Nothing else happens when one of them is drawn, so a sample of it can stand on any page.

/** Hooks of React itself, and those for words, colours and the width of the screen. Any other one may ask a server for something, or lead away. */
const QUIET = /^use(State|Memo|Callback|Ref|Id|Context|Reducer|DeferredValue|Transition|Translations?|Intl|Locale|Theme|Token|Breakpoint|MediaQuery)$/
/** What opens another page as soon as it is drawn, or shows whatever the address asks for. */
const LEADS = /^(Navigate|Redirect|Outlet|Routes?|\w*Router(Provider)?)$/

/**
 * @param {Record<string, { system: boolean }>} components
 * @param {(key: string) => Iterable<string>} hooksOf what a component calls itself
 * @param {(key: string) => Iterable<{ tag: string, component?: string | null, isLost?: boolean }>} blocksOf what stands in it. `isLost` for something of the project that is not known
 * @returns {(key: string) => boolean}
 */
export function stillness(components, hooksOf, blocksOf) {
  const known = new Map()
  const isStill = (key) => {
    if (components[key].system) return true
    if (known.has(key)) return known.get(key)
    // One may stand in itself.
    known.set(key, true)
    const isQuiet = [...hooksOf(key)].every((name) => QUIET.test(name))
    known.set(key, isQuiet && [...blocksOf(key)].every(({ tag, component, isLost }) => !isLost && !LEADS.test(tag.split('.').at(-1)) && (!component || isStill(component))))
    return known.get(key)
  }
  return isStill
}
