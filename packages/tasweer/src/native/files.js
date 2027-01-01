// Files of an app on React Native: a platform may have its own in the place of the one for all. `card.web.tsx` is for the page in a browser alone, and takes the place of `card.tsx` there.

/** How a file of code may end, the one that wins in a browser first. */
export const ENDS = ['ts', 'tsx', 'mjs', 'js', 'jsx', 'json', 'cjs'].flatMap((end) => [`.web.${end}`, `.${end}`])
/** The name that the code calls a file by, whatever platform it is for. */
export const plainly = (file) => file.replace(/\.(web|native|ios|android)(?=\.[cm]?[jt]sx?$)/, '')
const isForWeb = (file) => /\.web\.[cm]?[jt]sx?$/.test(file)
/**
 * Whether phones have a component as well: what stands in a file for the browser may be there only.
 * @param {Map<string, { exports?: Map<string, string> }>} mods
 */
export function isOnPhones(key, mods) {
  const [file, name] = key.split('#')
  if (!isForWeb(file)) return true
  const theirs = [...mods].filter(([one]) => !isForWeb(one) && plainly(one) === plainly(file))
  return theirs.length > 0 && theirs.every(([, { exports }]) => [...(exports?.values() ?? [])].includes(name))
}
