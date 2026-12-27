// Whether a changed module can be swapped on the running page. In a circle of imports Vite runs
// some of the modules anew: a context made there exists twice, and the page falls apart.

/** What a module makes once and everyone shares. */
const SHARED = /\bcreate(Context|Store|Atom)?\s*[<(]|\batom\s*\(|\bnew QueryClient\b/

const reach = (from, key) => {
  const seen = new Set()
  const queue = [...from[key]]
  while (queue.length) {
    const mod = queue.pop()
    if (seen.has(mod)) continue
    seen.add(mod)
    queue.push(...mod[key])
  }
  return seen
}

/** The modules that take the change in: the module itself, or those that import it. */
const boundaries = (mod, seen = new Set()) => {
  if (seen.has(mod)) return []
  seen.add(mod)
  return mod.isSelfAccepting ? [mod] : [...mod.importers].flatMap((m) => boundaries(m, seen))
}

/** @param {(file: string) => string} read */
export function needsReload(mod, read) {
  return boundaries(mod).some((edge) => {
    const above = reach(edge, 'importers')
    if (!above.has(edge)) return false
    return [...reach(edge, 'importedModules')].some((m) => above.has(m) && m.file && !m.file.includes('/node_modules/') && SHARED.test(read(m.file)))
  })
}
