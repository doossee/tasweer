// The letters of a phone. For an app that brings no Roboto of its own Flutter asks Google for the plain one and thickens it by itself where
// bold words are wanted. A phone has every weight of it, and so has the SDK, so the app gets those, without a network too.
import fs from 'node:fs'
import path from 'node:path'

/** The app asks here which letters it has. */
export const LIST = '/assets/FontManifest.json'
/** Beside the files of the app, for that is where Flutter looks for every one that is in the list. */
const PLACE = '__tasweer/letters/'
const ROBOTO = /^Roboto-(Thin|Light|Regular|Medium|Bold|Black)?(Italic)?\.ttf$/
const WEIGHTS = { Thin: 100, Light: 300, Regular: 400, Medium: 500, Bold: 700, Black: 900 }
/** What an iPhone writes with. A Mac has it too, with all the weights in one file. */
const APPLE = [{ name: 'SFNS.ttf', weight: '1 1000' }, { name: 'SFNSItalic.ttf', weight: '1 1000', style: 'italic' }]
const OF_APPLE = ['CupertinoSystemText', 'CupertinoSystemDisplay']

export class Letters {
  /** @param {{ sdk: string, phone: string, system?: string }} about `phone` is the one that the app is shown on, `system` the folder where a Mac has its letters */
  constructor({ sdk, phone, system = '/System/Library/Fonts' }) {
    /** By their names, where they lie on this computer. */
    this.files = new Map()
    this.families = []
    const add = (families, dir, all) => {
      const fonts = all.filter(({ name }) => fs.existsSync(path.join(dir, name)))
      for (const { name } of fonts) this.files.set(name, path.join(dir, name))
      if (fonts.length) this.families.push(...families.map((family) => ({ family, fonts: fonts.map(({ name, ...how }) => ({ asset: PLACE + name, ...how })) })))
    }
    const own = path.join(sdk, 'bin', 'cache', 'artifacts', 'material_fonts')
    const roboto = (fs.existsSync(own) ? fs.readdirSync(own) : []).flatMap((name) => {
      const [is, weight = 'Regular', italic] = ROBOTO.exec(name) ?? []
      return is ? [{ name, weight: WEIGHTS[weight], ...(italic && { style: 'italic' }) }] : []
    })
    add(['Roboto'], own, roboto)
    if (phone === 'iOS') add(OF_APPLE, system, APPLE)
  }

  /** The list of the app's letters with these in it. What the app brings itself stays. */
  among(list) {
    const has = new Set(list.map(({ family }) => family))
    return [...list, ...this.families.filter(({ family }) => !has.has(family))]
  }

  /** The file that is asked for at an address, or null when it is not one of these. */
  at(route) {
    return route.startsWith(`/assets/${PLACE}`) ? (this.files.get(route.slice(`/assets/${PLACE}`.length)) ?? null) : null
  }
}
