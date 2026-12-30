// Which modules of a site the one that runs its code has got. It may be in this process, or in one like the place where the site is going to live.

/** Tells one version of a module from another. */
const stampOf = (mod) => `${mod?.lastHMRTimestamp ?? 0} ${mod?.lastInvalidationTimestamp ?? 0}`
const idOf = (url) => url.replace(/^\/@id\//, '').replace('__x00__', '\0')

/**
 * Whoever runs the code asks before each page whether it still has all of it as it is. Vite says yes as soon as anybody has read the new one,
 * and Astro reads all of a page in search of its styles. So here we remember what has really been given out. Then nobody has to throw away all
 * that there is after each change either: a page on its way would get one half of it from before, and the other from after.
 * @param {import('vite').DevEnvironment} env
 * @param {{ coming: Set<Promise<unknown>>, again: () => void }} told `coming` has the modules that are on their way there, and `again` is called when
 *   all was to be thrown away: the pages may be other ones now
 */
export function handOut(env, { coming, again }) {
  const [{ fetchModule }, { send }] = [env, env.hot]
  const had = new Map()
  const give = async (url, importer, options) => {
    const mod = await env.moduleGraph.getModuleByUrl(idOf(url)).catch(() => null)
    const stamp = stampOf(mod)
    const isOld = Boolean(options?.cached && mod?.transformResult) && had.get(mod.id) !== stamp
    const got = await fetchModule.call(env, url, importer, isOld ? { ...options, cached: false } : options)
    if (got.id) had.set(got.id, stamp)
    return isOld ? { ...got, invalidate: true } : got
  }
  env.fetchModule = (...asked) => {
    const one = give(...asked).finally(() => coming.delete(one))
    coming.add(one)
    return one
  }
  env.hot.send = (...said) => (said[0]?.type === 'full-reload' ? again() : send.apply(env.hot, said))
}
