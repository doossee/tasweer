// Which file of the project a picture of the page is. One that the code imports gets an address of its own from Next, with the name of its
// file and a mark of what is in it, `/_next/static/media/leaf.3te-zm1xmppf3.png`, and most come through a service that makes them smaller.
import path from 'node:path'
import { digest } from '../assets.js'
import { decoded, isPicture } from '../sources.js'

const OWN = /\/_next\/static\/(?:[^/]+\/)*media\/([^/]+)\.[\w~-]+(\.\w+)$/

/** A site may want a slash at the end of all its addresses. */
const bare = (address) => address.replace(/\/$/, '')
/**
 * The address of a picture without that of the service: `/_next/image?url=%2Fphoto.png&w=640&q=75`.
 * @param {string} address
 * @param {string} service where it answers, "/_next/image" as a rule
 * @param {string} [name] what it calls the address that it is given
 */
export function withoutService(address, service, name = 'url') {
  const [at, said] = address.split('?')
  return (said && bare(at) === bare(service) && new URLSearchParams(said).get(name)) || address
}

export class Media {
  /** @param {{ files: () => string[], bytes: (file: string) => Buffer | null, ask: (address: string) => Promise<Buffer | null> }} project `files` are those of the project with the ones that the drafts add, and `ask` gets what Next has under an address */
  constructor(project) {
    this.project = project
    /** Addresses that more than one file could stand behind, with the right one. */
    this.told = new Map()
  }

  /** The files that an address may stand for by its name. Null when it is none of these. */
  among(address) {
    const [, stem, end] = decoded(address.split(/[?#]/)[0]).match(OWN) ?? []
    return stem && isPicture(end) ? this.project.files().filter((file) => path.posix.basename(file) === stem + end) : null
  }

  /** The file behind an address of the page, as far as that is known by now. */
  fileAt(address) {
    const found = this.among(address)
    if (!found) return null
    return found.length > 1 ? (found.find((file) => file === this.told.get(address)) ?? null) : (found[0] ?? null)
  }

  /** The page has asked for this address, and will be asked about it next. When several files are called the same, what is in them tells which one it is. */
  async meet(address) {
    const found = this.among(address)
    if (!found || found.length < 2 || this.told.has(address)) return
    this.told.set(address, null)
    const bytes = await this.project.ask(address).catch(() => null)
    const mark = bytes && digest(bytes)
    this.told.set(address, found.find((file) => mark && digest(this.project.bytes(file) ?? Buffer.alloc(0)) === mark) ?? null)
  }
}
