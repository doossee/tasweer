// The town that the clock of this computer goes by. An app asks a phone where it is, and here that is the answer.
import fs from 'node:fs'

/** Every Mac and nearly every Linux has this list of time zones, each with its chief town and where that is. */
const LIST = '/usr/share/zoneinfo/zone.tab'
/** `+554521` is 55°45′21″, and `+0373704` is 37°37′04″. */
const PLACE = /^([+-])(\d{2})(\d{2})(\d{2})?([+-])(\d{3})(\d{2})(\d{2})?$/
const degrees = (sign, whole, minutes, seconds = 0) => Math.round((sign === '-' ? -1 : 1) * (Number(whole) + minutes / 60 + seconds / 3600) * 1e4) / 1e4

/**
 * @param {string} [zone] the name of a time zone, `Asia/Tashkent`
 * @param {string} [list]
 * @returns {{ name: string, country: string, latitude: number, longitude: number }}
 */
export function townOf(zone = Intl.DateTimeFormat().resolvedOptions().timeZone, list = LIST) {
  const lines = fs.existsSync(list) ? fs.readFileSync(list, 'utf8').split('\n').map((line) => line.split('\t')) : []
  const [country, place = ''] = lines.find(([, , name]) => name?.trim() === zone) ?? []
  const found = PLACE.exec(place)
  if (!found) return { name: 'London', country: 'GB', latitude: 51.5083, longitude: -0.1253 }
  return { name: zone.split('/').at(-1).replaceAll('_', ' '), country, latitude: degrees(...found.slice(1, 5)), longitude: degrees(...found.slice(5)) }
}
