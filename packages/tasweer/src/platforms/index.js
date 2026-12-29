// Kinds of projects that Tasweer opens. Each has a file here that tells how to know such a project and how to start it, and
// asks for all the rest only when it is started: the app for the desktop reads this list too, and it is not to wait for that.
import { flutter } from './flutter.js'
import { vite } from './vite.js'

/**
 * @typedef {object} Platform
 * @property {string} name the editor gets it with the model, and hides what such projects do not have
 * @property {string} fits what has to be in such a project, for the person to read
 * @property {(dir: string) => boolean} isIn whether a folder holds such a project
 * @property {(root: string) => Promise<Found>} check looks whether it can be started, and throws a StartError that tells what is missing. What it finds goes to the two below
 * @property {(root: string, found: Found) => Promise<string>} begin writes tasweer.json when a project is opened for the first time. Returns what to tell the person about the project
 * @property {(root: string, found: Found, how: How) => Promise<string>} start returns the address of the site
 * @property {(root: string) => { name: string, args: string[], dir: string, near?: string[] }} [install] the command that brings what the project needs, and folders where it is looked for before all others. Without one it is the package manager of the project
 * @property {(root: string) => { name: string, args: string[], dir: string, near?: string[] }} [generate] the command that writes the code which git does not keep, because a program makes it out of the other
 * @typedef {Record<string, any>} Found
 * @typedef {object} How
 * @property {boolean} open whether to show the editor in the browser of the person once it is there
 * @property {string} [base] the address that the site is to stand at
 * @property {number} [port] the only port that will do
 * @property {(what: string, patience?: number) => void} doing tells the person what they are waiting for. A start that has said nothing for a minute, or for so many milliseconds, is taken for one that has failed
 */

/** Those that are told by more than others come first: a site of theirs may have the marks of others too. @type {Platform[]} */
export const PLATFORMS = [flutter, vite]

/** What can be opened, in a sentence. */
export const FITS = PLATFORMS.toReversed().map(({ fits }) => fits).join(', ')

/** What kind of project a folder holds. */
export const platformOf = (dir) => PLATFORMS.find((platform) => platform.isIn(dir)) ?? null
