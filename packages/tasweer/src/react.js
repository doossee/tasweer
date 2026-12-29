// Which files of a project on React hold elements.

/** Their names say so. Those for tests are not of the site. */
export const isMarkup = (file) => /(?<!\.(test|spec|stories))\.[jt]sx$/.test(file)

/** Next lets elements stand in a plain .js as well, and there only the code tells. */
export const hasMarkup = (file, code) => /(?<!\.(test|spec|stories|config))\.[cm]?js$/.test(file) && /<\/[\w.]*\s*>|\/>/.test(code)

/** Both of them, for a file by its path from the project whose code is in the folder `src`. */
export const holdsElements = (file, code, src) => (src === '.' || file.startsWith(`${src}/`)) && (isMarkup(file) || hasMarkup(file, code))
